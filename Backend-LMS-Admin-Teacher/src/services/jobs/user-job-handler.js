const { sql, pool } = require('../../config/database');
const { hashPassword } = require('../security/bcrypt-pool');
const {
  createStudentAccount,
  updateStudentAccount,
  getStudentAccountState,
  deactivateStudentAccount,
  deleteStudentAccount,
  getStudentManagementPool,
} = require('../student-auth');
const { preserveAndDeleteStudentAccount, snapshotEmployeeBeforeDelete } = require('../account-delete');
const { deleteAccountAvatar } = require('../media/avatar');
const { resetLearnerStatsCache } = require('../learner-stats');
const { enrollStudentInAllScopeCourses } = require('../course-enrollments');
const { sendAccountCredentials } = require('../mail/account-mail');

function optionalTrimmed(value, maxLen) {
  if (value === undefined || value === null) return undefined;
  const s = String(value).trim();
  return maxLen ? s.slice(0, maxLen) : s;
}

// Lazy require breaks circular dependency with review-transfer.js.
function getTransferReviewerTasks() {
  return require('../review-transfer').transferReviewerTasks;
}

// Soft-deactivates an employee inside a transaction while preventing deactivation of the last active admin.
async function deactivateEmployeeWithHistory(npk) {
  const tx = new sql.Transaction(pool);
  await tx.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
  try {
    const target = await new sql.Request(tx)
      .input('npk', sql.VarChar(50), npk)
      .query(`SELECT role,status FROM dbo.employee_accounts WITH (UPDLOCK,ROWLOCK) WHERE employee_npk=@npk`);
    if (!target.recordset.length) throw new Error('Pengguna tidak ditemukan.');
    const { role, status } = target.recordset[0];
    if (role === 'admin' && status === 'active') {
      const admins = await new sql.Request(tx).query(
        `SELECT COUNT(*) AS total FROM dbo.employee_accounts WITH (UPDLOCK,ROWLOCK) WHERE role='admin' AND status='active'`
      );
      if (admins.recordset[0].total <= 1) throw new Error('Admin aktif terakhir tidak dapat dinonaktifkan.');
    }
    await new sql.Request(tx)
      .input('npk', sql.VarChar(50), npk)
      .query(`UPDATE dbo.employee_accounts SET status='inactive',updated_at=SYSUTCDATETIME() WHERE employee_npk=@npk`);
    await tx.commit();
  } catch (error) {
    await tx.rollback().catch(() => {});
    throw error;
  }
}

// Registers the bulk user job handler supporting email (password reset + send), deactivate, delete, and upsert.
async function handleUserEmailJobItem(item, npk) {
  if (!item.password || item.password.length < 12) {
    throw new Error(
      'Isi kata sandi baru minimal 12 karakter agar email memuat kata sandi yang dapat langsung digunakan.'
    );
  }
  const passwordHash = await hashPassword(item.password, 10);
  let account;
  if (item.role === 'student') account = await getStudentAccountState(npk);
  else {
    const result = await pool
      .request()
      .input('npk', sql.VarChar(50), npk)
      .query(`SELECT fullname,email,role,status FROM dbo.employee_accounts WHERE employee_npk=@npk`);
    account = result.recordset[0] || null;
  }
  if (account?.status !== 'active') throw new Error('Akun aktif tidak ditemukan.');
  if (account.role !== item.role) throw new Error('Role akun berubah. Muat ulang daftar pengguna lalu coba lagi.');
  if (!account.email) throw new Error('Akun belum memiliki alamat email.');
  if (item.role === 'student') {
    const updated = await updateStudentAccount(npk, {
      fullname: account.fullname,
      email: account.email,
      status: 'active',
      passwordHash,
    });
    if (!updated) throw new Error('Akun Student tidak ditemukan saat memperbarui kata sandi.');
  } else {
    const updated = await pool
      .request()
      .input('npk', sql.VarChar(50), npk)
      .input('role', sql.VarChar(20), account.role)
      .input('hash', sql.VarChar(255), passwordHash)
      .query(`UPDATE dbo.employee_accounts SET password_hash=@hash,updated_at=SYSUTCDATETIME()
        WHERE employee_npk=@npk AND role=@role AND status='active'`);
    if (updated.rowsAffected?.[0] === 0) throw new Error('Akun berubah atau nonaktif sebelum kata sandi diperbarui.');
  }
  await sendAccountCredentials({
    to: account.email,
    fullname: account.fullname,
    npk,
    password: item.password,
    role: account.role,
  });
  return 'Kata sandi diperbarui; NPK dan kata sandi baru terkirim ke email.';
}

async function handleStudentRemovalJobItem(npk, isDelete) {
  if (!isDelete) {
    if (await deactivateStudentAccount(npk)) {
      resetLearnerStatsCache();
      return 'Akun Student dinonaktifkan.';
    }
    throw new Error('Akun Student tidak ditemukan.');
  }
  try {
    if (await deleteStudentAccount(npk)) {
      resetLearnerStatsCache();
      return 'Akun Student dihapus permanen; riwayat pembelajaran, nilai, dan sertifikat tetap tersimpan.';
    }
    throw new Error('Akun Student tidak ditemukan.');
  } catch (error) {
    if (error.code !== 'USER_HAS_HISTORY') throw error;
    await deactivateStudentAccount(npk);
    resetLearnerStatsCache();
    return 'Penghapusan permanen dilewati karena akun memiliki riwayat; akun Student dinonaktifkan dan riwayat tetap tersimpan.';
  }
}

async function transferReviewerTasksForRemovalJob(tx, npk, item, isDelete) {
  const pendingSub = await new sql.Request(tx)
    .input('npk', sql.VarChar(50), npk)
    .query(
      `SELECT TOP 1 1 AS has_pending FROM dbo.material_submissions WHERE reviewer_npk=@npk AND status='pending_review'`
    );
  let hasPendingCourse = false;
  if (!pendingSub.recordset.length) {
    const pendingCourse = await new sql.Request(tx)
      .input('npk', sql.VarChar(50), npk)
      .query(
        `SELECT TOP 1 1 AS has_pending FROM dbo.courses WHERE reviewer_npk=@npk AND review_status IN ('pending_review','pending_admin')`
      )
      .catch(() => ({ recordset: [] }));
    hasPendingCourse = pendingCourse.recordset.length > 0;
  }
  if (!pendingSub.recordset.length && !hasPendingCourse) return;
  if (!item.targetReviewerNpk) {
    await tx.rollback();
    throw new Error(
      isDelete
        ? 'Reviewer memiliki materi yang masih menunggu review. Selesaikan atau alihkan tugasnya terlebih dahulu.'
        : 'Reviewer memiliki materi yang masih menunggu review. Alihkan tugasnya terlebih dahulu.'
    );
  }
  const transferReviewerTasks = getTransferReviewerTasks();
  await transferReviewerTasks({ sourceNpk: npk, targetReviewerNpk: item.targetReviewerNpk, tx });
}

async function executeEmployeeRemovalTx(tx, item, npk, isDelete) {
  const target = await new sql.Request(tx)
    .input('npk', sql.VarChar(50), npk)
    .query(`SELECT role,status FROM dbo.employee_accounts WITH (UPDLOCK,ROWLOCK) WHERE employee_npk=@npk`);
  if (!target.recordset.length) {
    await tx.rollback();
    throw new Error(isDelete ? 'Pengguna tidak ditemukan.' : 'Pengguna tidak ditemukan atau sudah tidak aktif.');
  }
  const { role, status } = target.recordset[0];
  if (role === 'admin' && status === 'active') {
    const admins = await new sql.Request(tx).query(
      `SELECT COUNT(*) AS total FROM dbo.employee_accounts WITH (UPDLOCK,ROWLOCK) WHERE role='admin' AND status='active'`
    );
    if (admins.recordset[0].total <= 1) {
      await tx.rollback();
      throw new Error(
        isDelete ? 'Admin aktif terakhir tidak dapat dihapus.' : 'Admin aktif terakhir tidak dapat dinonaktifkan.'
      );
    }
  }
  if (role === 'reviewer') await transferReviewerTasksForRemovalJob(tx, npk, item, isDelete);

  const delRes = await new sql.Request(tx)
    .input('npk', sql.VarChar(50), npk)
    .query(
      isDelete
        ? `DELETE FROM dbo.employee_accounts OUTPUT DELETED.fullname WHERE employee_npk=@npk`
        : `UPDATE dbo.employee_accounts SET status='inactive',updated_at=SYSUTCDATETIME() WHERE employee_npk=@npk`
    );
  if (isDelete) {
    const deletedName = delRes?.recordset?.[0]?.fullname || item.fullname || npk;
    await snapshotEmployeeBeforeDelete(tx, npk, deletedName).catch(() => {});
  }
  return role;
}

async function handleUserRemovalJobItem(item, npk, context) {
  const isDelete = item.action === 'delete';
  if (npk === context.ownerNpk) throw new Error('Akun yang sedang digunakan tidak dapat dihapus.');
  if (item.role === 'student') return handleStudentRemovalJobItem(npk, isDelete);

  const tx = new sql.Transaction(pool);
  await tx.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
  try {
    const role = await executeEmployeeRemovalTx(tx, item, npk, isDelete);
    await tx.commit();
    if (isDelete) {
      const mPool = typeof getStudentManagementPool === 'function' ? getStudentManagementPool() : null;
      if (role === 'teacher' && mPool) {
        await preserveAndDeleteStudentAccount(npk, {
          studentPool: mPool,
          mssqlPool: null,
          accountTypes: ['teacher_shadow', 'student'],
        }).catch(() => {});
      }
      await deleteAccountAvatar({ npk, isStudent: false }).catch(() => {});
      resetLearnerStatsCache();
    }
    return isDelete
      ? 'Akun dihapus permanen; riwayat dan data terkait tetap tersimpan.'
      : 'Akun dinonaktifkan; riwayat tetap disimpan.';
  } catch (error) {
    await tx.rollback().catch(() => {});
    if (isDelete && error.number === 547) {
      await deactivateEmployeeWithHistory(npk);
      return 'Penghapusan permanen dilewati karena akun memiliki riwayat; akun dinonaktifkan dan riwayat tetap tersimpan.';
    }
    throw error;
  }
}

function resolveUpsertBirthParams(birthDate, birthPlace, plant) {
  return {
    birthDateVal: birthDate || null,
    birthPlaceVal: birthPlace || null,
    plantVal: plant || null,
  };
}

async function upsertEmployeeJobRecord(npk, data, passwordHash, profileFields) {
  const { department, position, phoneNumber, birthDate, birthPlace, plant } = profileFields;
  const { birthDateVal, birthPlaceVal, plantVal } = resolveUpsertBirthParams(birthDate, birthPlace, plant);
  const current = await pool
    .request()
    .input('npk', sql.VarChar(50), npk)
    .query(`SELECT employee_npk,role,status,password_hash FROM dbo.employee_accounts WHERE employee_npk=@npk`);
  if (!current.recordset.length) {
    if (!passwordHash) throw new Error('Akun baru wajib memiliki password minimal 12 karakter.');
    await pool
      .request()
      .input('npk', sql.VarChar(50), npk)
      .input('name', sql.NVarChar(150), data.fullname)
      .input('email', sql.NVarChar(254), data.email)
      .input('hash', sql.VarChar(255), passwordHash)
      .input('role', sql.VarChar(20), data.role)
      .input('status', sql.VarChar(20), data.status)
      .input('dept', sql.NVarChar(100), department || null)
      .input('pos', sql.NVarChar(100), position || null)
      .input('phone', sql.VarChar(30), phoneNumber || null)
      .input('birthDate', sql.Date, birthDateVal)
      .input('birthPlace', sql.NVarChar(120), birthPlaceVal)
      .input('plant', sql.NVarChar(80), plantVal)
      .query(`INSERT INTO dbo.employee_accounts(employee_npk,fullname,email,password_hash,role,status,department,position,phone_number,birth_date,birth_place,plant)
        VALUES(@npk,@name,@email,@hash,@role,@status,@dept,@pos,@phone,@birthDate,@birthPlace,@plant)`);
    return;
  }

  const previous = current.recordset[0];
  if (data.sendEmail && !data.password && !previous.password_hash)
    throw new Error('Akun belum memiliki kata sandi. Isi kata sandi baru sebelum mengirim email.');
  if (
    previous.role === 'reviewer' &&
    previous.status === 'active' &&
    (data.role !== 'reviewer' || data.status !== 'active')
  ) {
    const pending = await pool
      .request()
      .input('npk', sql.VarChar(50), npk)
      .query(
        `SELECT TOP 1 1 AS has_pending FROM dbo.material_submissions WHERE reviewer_npk=@npk AND status='pending_review'`
      );
    if (pending.recordset.length) throw new Error('Reviewer memiliki materi yang masih menunggu review.');
  }
  if (
    previous.role === 'admin' &&
    previous.status === 'active' &&
    (data.role !== 'admin' || data.status !== 'active')
  ) {
    const admins = await pool
      .request()
      .query(`SELECT COUNT(*) AS total FROM dbo.employee_accounts WHERE role='admin' AND status='active'`);
    if (admins.recordset[0].total <= 1)
      throw new Error('Admin aktif terakhir tidak dapat dinonaktifkan atau diubah rolenya.');
  }
  await pool
    .request()
    .input('npk', sql.VarChar(50), npk)
    .input('name', sql.NVarChar(150), data.fullname)
    .input('email', sql.NVarChar(254), data.email)
    .input('role', sql.VarChar(20), data.role)
    .input('status', sql.VarChar(20), data.status)
    .input('hasDept', sql.Bit, department !== undefined)
    .input('dept', sql.NVarChar(100), department || null)
    .input('hasPos', sql.Bit, position !== undefined)
    .input('pos', sql.NVarChar(100), position || null)
    .input('hasPhone', sql.Bit, phoneNumber !== undefined)
    .input('phone', sql.VarChar(30), phoneNumber || null)
    .input('hasBirthDate', sql.Bit, birthDate !== undefined)
    .input('birthDate', sql.Date, birthDateVal)
    .input('hasBirthPlace', sql.Bit, birthPlace !== undefined)
    .input('birthPlace', sql.NVarChar(120), birthPlaceVal)
    .input('hasPlant', sql.Bit, plant !== undefined)
    .input('plant', sql.NVarChar(80), plantVal)
    .input('hasPassword', sql.Bit, Boolean(passwordHash))
    .input('hash', sql.VarChar(255), passwordHash)
    .query(`UPDATE dbo.employee_accounts SET fullname=@name,email=@email,role=@role,status=@status,
      department=CASE WHEN @hasDept=1 THEN @dept ELSE department END,
      position=CASE WHEN @hasPos=1 THEN @pos ELSE position END,
      phone_number=CASE WHEN @hasPhone=1 THEN @phone ELSE phone_number END,
      birth_date=CASE WHEN @hasBirthDate=1 THEN @birthDate ELSE birth_date END,
      birth_place=CASE WHEN @hasBirthPlace=1 THEN @birthPlace ELSE birth_place END,
      plant=CASE WHEN @hasPlant=1 THEN @plant ELSE plant END,
      password_hash=CASE WHEN @hasPassword=1 THEN @hash ELSE password_hash END,updated_at=SYSUTCDATETIME() WHERE employee_npk=@npk`);
}

function validateUserUpsertPayload(data, npk, context) {
  if (npk === context.ownerNpk && (data.status !== 'active' || data.role !== 'admin')) {
    throw new Error('Anda tidak dapat menonaktifkan atau mengubah role akun yang sedang digunakan.');
  }
  if (!data.sendEmail) return;
  if (data.status !== 'active') throw new Error('Email data akun hanya dapat dikirim untuk akun aktif.');
  if (!data.password || data.password.length < 12) {
    throw new Error(
      'Isi kata sandi baru minimal 12 karakter agar email memuat kata sandi yang dapat langsung digunakan.'
    );
  }
}

function buildUserJobProfileFields(data) {
  const rawBirthDate = optionalTrimmed(data.birthDate, 20);
  return {
    department: optionalTrimmed(data.department, 100),
    position: optionalTrimmed(data.position, 100),
    phoneNumber: optionalTrimmed(data.phoneNumber, 30),
    birthPlace: optionalTrimmed(data.birthPlace, 120),
    birthDate: rawBirthDate === '' ? null : rawBirthDate,
    plant: optionalTrimmed(data.plant, 80),
  };
}

async function upsertStudentJobRecord(npk, data, passwordHash, profileFields) {
  const studentState = await getStudentAccountState(npk);
  if (!studentState?.hasPassword && !passwordHash) {
    throw new Error('Akun baru atau akun tanpa kata sandi wajib memiliki password minimal 12 karakter.');
  }
  const updated = await updateStudentAccount(npk, {
    fullname: data.fullname,
    email: data.email,
    status: data.status,
    passwordHash,
    ...profileFields,
  });
  if (updated) return;
  await createStudentAccount({
    npk,
    fullname: data.fullname,
    email: data.email,
    passwordHash,
    status: data.status,
    department: profileFields.department || '',
    position: profileFields.position || '',
    phoneNumber: profileFields.phoneNumber || '',
    birthDate: profileFields.birthDate || null,
    birthPlace: profileFields.birthPlace || '',
    plant: profileFields.plant || '',
  });
  if (data.status === 'active') await enrollStudentInAllScopeCourses(npk).catch(() => {});
}

async function handleUserUpsertJobItem(data, npk, context) {
  validateUserUpsertPayload(data, npk, context);
  const passwordHash = data.password ? await hashPassword(data.password, 10) : null;
  const profileFields = buildUserJobProfileFields(data);

  if (data.role === 'student') {
    await upsertStudentJobRecord(npk, data, passwordHash, profileFields);
  } else {
    await upsertEmployeeJobRecord(npk, data, passwordHash, profileFields);
  }
  if (data.sendEmail)
    await sendAccountCredentials({
      to: data.email,
      fullname: data.fullname,
      npk,
      password: data.password,
      role: data.role,
    });
  return data.sendEmail ? 'Akun disimpan dan email terkirim.' : 'Akun berhasil disimpan.';
}

// Protects the acting admin's own account, the last active admin, and reviewers with pending tasks (unless reassigned).
function registerUserJobHandler(register) {
  register('users', async (item, context) => {
    const npk = String(item.npk || '').trim();
    if (item.action === 'email') return handleUserEmailJobItem(item, npk);
    if (item.action === 'deactivate' || item.action === 'delete') return handleUserRemovalJobItem(item, npk, context);
    if (item.action !== 'upsert') throw new Error('Operasi pengguna tidak didukung.');
    return handleUserUpsertJobItem(item, npk, context);
  });
}

module.exports = { registerUserJobHandler };
