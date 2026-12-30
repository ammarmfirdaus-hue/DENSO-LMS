const bcrypt = require('bcrypt');
const { z } = require('zod');
const { sql, pool } = require('../../config/database');
const { requirePermission } = require('../../middleware/auth');
const {
  createStudentAccount,
  updateStudentAccount,
  getStudentAccountState,
  deleteStudentAccount,
  getStudentAccountForPromotion,
  promoteStudentAccountToTeacherShadow,
  getStudentManagementPool,
} = require('../../services/student-auth');
const { enrollStudentInAllScopeCourses } = require('../../services/course-enrollments');
const { transferReviewerTasks } = require('../../services/review-transfer');
const { preserveAndDeleteStudentAccount, snapshotEmployeeBeforeDelete } = require('../../services/account-delete');
const { resetLearnerStatsCache } = require('../../services/learner-stats');
const { revokeAllStaffSessions } = require('../../services/auth-sessions');
const { uploadLimiter } = require('../../middleware/rate-limit');
const { courseCoverUpload } = require('../../middleware/forum-upload');
const { saveAccountAvatar, deleteAccountAvatar } = require('../../services/media/avatar');
const {
  userUpdateSchema,
  userCreateSchema,
  ensureNpkAvailableAcrossDbs,
  cascadeStudentNpkInSqlServer,
  renameEmployeeAccountTx,
  sendCredentialsEmail,
} = require('./helpers');

const USERS_MANAGE_PERM = 'users.manage';

async function deleteEmployeeInsideTx(tx, npkValue, req) {
  const target = await new sql.Request(tx)
    .input('npk', sql.VarChar(50), npkValue)
    .query(`SELECT role,status FROM dbo.employee_accounts WITH (UPDLOCK,ROWLOCK) WHERE employee_npk=@npk`);
  if (!target.recordset.length) {
    return { error: { status: 404, code: 'USER_NOT_FOUND', message: 'Pengguna tidak ditemukan.' } };
  }
  const { role, status } = target.recordset[0];
  if (role === 'admin' && status === 'active') {
    const admins = await new sql.Request(tx).query(
      `SELECT COUNT(*) AS total FROM dbo.employee_accounts WITH (UPDLOCK,ROWLOCK) WHERE role='admin' AND status='active'`
    );
    if (admins.recordset[0].total <= 1) {
      return { error: { status: 409, code: 'LAST_ADMIN', message: 'Admin aktif terakhir tidak dapat dinonaktifkan.' } };
    }
  }
  if (role === 'reviewer') {
    const transferErr = await resolveReviewerWorkOnDelete(tx, npkValue, req);
    if (transferErr) return { error: transferErr };
  }
  const delRes = await new sql.Request(tx)
    .input('npk', sql.VarChar(50), npkValue)
    .query(`DELETE FROM dbo.employee_accounts OUTPUT DELETED.fullname WHERE employee_npk=@npk`);
  const deletedName = delRes?.recordset?.[0]?.fullname || npkValue;
  await snapshotEmployeeBeforeDelete(tx, npkValue, deletedName).catch(() => {});
  return { role };
}

// Handles student account update + cross-DB NPK cascade.
async function handleStudentUpdate(req, res, npk, targetNpk, isRenamingNpk, data) {
  const studentState = data.sendEmail ? await getStudentAccountState(npk) : null;
  if (data.sendEmail && studentState?.status !== 'active') {
    return res.status(400).json({
      error: {
        code: 'EMAIL_REQUIRES_ACTIVE_ACCOUNT',
        message: 'Email data akun hanya dapat dikirim untuk akun aktif.',
      },
    });
  }
  if (data.sendEmail && !data.password && !studentState?.hasPassword) {
    return res.status(400).json({
      error: {
        code: 'PASSWORD_REQUIRED',
        message: 'Akun belum memiliki kata sandi. Isi kata sandi baru sebelum mengirim email.',
      },
    });
  }
  const hash = data.password ? await bcrypt.hash(data.password, 10) : null;
  const updated = await updateStudentAccount(npk, {
    newNpk: targetNpk,
    fullname: data.fullname,
    email: data.email,
    status: data.status,
    passwordHash: hash,
    department: data.department,
    position: data.position,
    phoneNumber: data.phoneNumber,
    birthDate: data.birthDate,
    birthPlace: data.birthPlace,
    plant: data.plant,
  });
  if (!updated)
    return res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'Pengguna Student tidak ditemukan.' } });
  if (isRenamingNpk) await cascadeStudentNpkInSqlServer(npk, targetNpk);
  const email = data.sendEmail
    ? await sendCredentialsEmail({ ...data, npk: targetNpk, role: 'student' })
    : { sent: false };
  return res.json({
    user: {
      employee_npk: updated.npk,
      fullname: data.fullname,
      email: data.email,
      role: 'student',
      status: data.status,
      department: updated.department,
      position: updated.position,
      phone_number: updated.phone_number,
      avatar_path: updated.avatar_path,
    },
    email,
  });
}

// Handles promoting an existing MySQL student into an employee teacher account with compensating rollback.
async function handleStudentPromotion(req, res, npk, data) {
  const student = await getStudentAccountForPromotion(npk);
  if (!student)
    return res
      .status(404)
      .json({ error: { code: 'USER_NOT_FOUND', message: 'Akun Student tidak ditemukan untuk dipromosikan.' } });
  if (data.sendEmail && !data.password) {
    return res.status(400).json({
      error: {
        code: 'PASSWORD_REQUIRED',
        message: 'Isi kata sandi baru agar email kredensial Teacher berisi kata sandi yang dapat digunakan.',
      },
    });
  }
  const passwordHash = data.password ? await bcrypt.hash(data.password, 10) : student.password_hash;
  const tx = new sql.Transaction(pool);
  await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  try {
    const insert = await new sql.Request(tx)
      .input('npk', sql.VarChar(50), npk)
      .input('name', sql.NVarChar(150), data.fullname)
      .input('email', sql.NVarChar(254), data.email)
      .input('hash', sql.VarChar(255), passwordHash)
      .input('status', sql.VarChar(20), data.status)
      .input('dept', sql.NVarChar(100), (data.department ?? student.department) || null)
      .input('pos', sql.NVarChar(100), (data.position ?? student.position_name) || null)
      .input('phone', sql.VarChar(30), (data.phoneNumber ?? student.phone_number) || null)
      .input('avatar', sql.NVarChar(500), student.avatar_path || null)
      .query(`INSERT INTO dbo.employee_accounts(employee_npk,fullname,email,password_hash,role,status,department,position,phone_number,avatar_path)
        OUTPUT INSERTED.employee_npk,INSERTED.fullname,INSERTED.email,INSERTED.role,INSERTED.status,INSERTED.department,INSERTED.position,INSERTED.phone_number,INSERTED.avatar_path
        VALUES(@npk,@name,@email,@hash,'teacher',@status,@dept,@pos,@phone,@avatar)`);
    await tx.commit();
    const converted = await promoteStudentAccountToTeacherShadow(npk, {
      fullname: data.fullname,
      email: data.email,
      passwordHash,
      status: data.status,
    });
    if (!converted) {
      await pool
        .request()
        .input('npk', sql.VarChar(50), npk)
        .query(`DELETE FROM dbo.employee_accounts WHERE employee_npk=@npk AND role='teacher'`);
      return res.status(409).json({
        error: {
          code: 'PROMOTION_CONFLICT',
          message:
            'Akun Student berubah saat promosi berlangsung. Tidak ada role yang diubah; muat ulang data lalu coba kembali.',
        },
      });
    }
    const email = data.sendEmail ? await sendCredentialsEmail({ ...data, npk, role: 'teacher' }) : { sent: false };
    return res.json({ user: insert.recordset[0], email, promotedFrom: 'student' });
  } catch (error) {
    await tx.rollback().catch(() => {});
    await pool
      .request()
      .input('npk', sql.VarChar(50), npk)
      .query(`DELETE FROM dbo.employee_accounts WHERE employee_npk=@npk AND role='teacher'`)
      .catch(() => {});
    throw error;
  }
}

function validateUserPutAccess(req, npkValue, data) {
  if (req.user.role === 'teacher' && data.role !== 'student') {
    return { status: 403, code: 'TEACHER_USER_SCOPE', message: 'Teacher hanya dapat mengubah data akun Student.' };
  }
  if (req.user.role === 'teacher' && data.sendEmail) {
    return {
      status: 403,
      code: 'TEACHER_EMAIL_FORBIDDEN',
      message: 'Pengiriman data kredensial hanya dapat dilakukan Admin.',
    };
  }
  if (data.sendEmail && data.status !== 'active') {
    return {
      status: 400,
      code: 'EMAIL_REQUIRES_ACTIVE_ACCOUNT',
      message: 'Email data akun hanya dapat dikirim untuk akun aktif.',
    };
  }
  if (npkValue === req.user.sub && (data.status !== 'active' || data.role !== 'admin')) {
    return {
      status: 409,
      code: 'CANNOT_DISABLE_SELF',
      message: 'Anda tidak dapat menonaktifkan atau mengubah role akun yang sedang digunakan.',
    };
  }
  const targetNpk = data.newNpk?.trim() || npkValue;
  const isRenamingNpk = targetNpk !== npkValue;
  if (isRenamingNpk && req.user.role !== 'admin') {
    return { status: 403, code: 'ADMIN_ONLY_NPK_EDIT', message: 'Hanya Admin yang dapat mengubah NPK akun.' };
  }
  return { targetNpk, isRenamingNpk };
}

async function checkEmployeeTransitionGuards(npkValue, previous, data) {
  if (data.sendEmail && !data.password && !previous.password_hash) {
    return {
      status: 400,
      code: 'PASSWORD_REQUIRED',
      message: 'Akun belum memiliki kata sandi. Isi kata sandi baru sebelum mengirim email.',
    };
  }
  if (
    previous.role === 'reviewer' &&
    previous.status === 'active' &&
    (data.role !== 'reviewer' || data.status !== 'active')
  ) {
    const pending = await pool
      .request()
      .input('npk', sql.VarChar(50), npkValue)
      .query(
        `SELECT TOP 1 1 AS has_pending FROM dbo.material_submissions WHERE reviewer_npk=@npk AND status='pending_review'`
      );
    if (pending.recordset.length) {
      if (!data.targetReviewerNpk) {
        return {
          status: 409,
          code: 'REVIEWER_HAS_PENDING_WORK',
          message:
            'Reviewer masih memiliki materi yang menunggu review. Selesaikan atau alihkan tugas tersebut terlebih dahulu.',
        };
      }
      await transferReviewerTasks({ sourceNpk: npkValue, targetReviewerNpk: data.targetReviewerNpk, pool });
    }
  }
  if (
    previous.role === 'admin' &&
    previous.status === 'active' &&
    (data.role !== 'admin' || data.status !== 'active')
  ) {
    const admins = await pool
      .request()
      .query(`SELECT COUNT(*) AS total FROM dbo.employee_accounts WHERE role='admin' AND status='active'`);
    if (admins.recordset[0].total <= 1) {
      return { status: 409, code: 'LAST_ADMIN', message: 'Role atau status Admin aktif terakhir tidak dapat diubah.' };
    }
  }
  return null;
}

async function persistUpdatedEmployee(npkValue, targetNpk, isRenamingNpk, data, hash) {
  if (isRenamingNpk) {
    const tx = new sql.Transaction(pool);
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    let user;
    try {
      user = await renameEmployeeAccountTx(tx, npkValue, targetNpk, {
        fullname: data.fullname,
        email: data.email,
        role: data.role,
        status: data.status,
        department: data.department,
        position: data.position,
        phoneNumber: data.phoneNumber,
        passwordHash: hash,
      });
      await tx.commit();
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
    const mPool = getStudentManagementPool();
    if (mPool) {
      await mPool
        .execute("UPDATE student_accounts SET npk=? WHERE npk=? AND account_type='teacher_shadow'", [
          targetNpk,
          npkValue,
        ])
        .catch(() => {});
      await mPool
        .execute('UPDATE course_quizzes SET created_by=? WHERE created_by=?', [targetNpk, npkValue])
        .catch(() => {});
      await mPool
        .execute('UPDATE course_quizzes SET updated_by=? WHERE updated_by=?', [targetNpk, npkValue])
        .catch(() => {});
    }
    return user;
  }

  const result = await pool
    .request()
    .input('npk', sql.VarChar(50), npkValue)
    .input('name', sql.NVarChar(150), data.fullname)
    .input('email', sql.NVarChar(254), data.email)
    .input('role', sql.VarChar(20), data.role)
    .input('status', sql.VarChar(20), data.status)
    .input('hasDept', sql.Bit, data.department !== undefined)
    .input('dept', sql.NVarChar(100), data.department ? data.department : null)
    .input('hasPos', sql.Bit, data.position !== undefined)
    .input('pos', sql.NVarChar(100), data.position ? data.position : null)
    .input('hasPhone', sql.Bit, data.phoneNumber !== undefined)
    .input('phone', sql.VarChar(30), data.phoneNumber ? data.phoneNumber : null)
    .input('hasBirthDate', sql.Bit, data.birthDate !== undefined)
    .input('birthDate', sql.Date, data.birthDate ? data.birthDate : null)
    .input('hasBirthPlace', sql.Bit, data.birthPlace !== undefined)
    .input('birthPlace', sql.NVarChar(120), data.birthPlace ? data.birthPlace : null)
    .input('hasPlant', sql.Bit, data.plant !== undefined)
    .input('plant', sql.NVarChar(80), data.plant ? data.plant : null)
    .input('hasPassword', sql.Bit, Boolean(hash))
    .input('hash', sql.VarChar(255), hash)
    .query(`UPDATE dbo.employee_accounts SET fullname=@name, email=@email, role=@role, status=@status,
      department=CASE WHEN @hasDept=1 THEN @dept ELSE department END, position=CASE WHEN @hasPos=1 THEN @pos ELSE position END,
      phone_number=CASE WHEN @hasPhone=1 THEN @phone ELSE phone_number END, birth_date=CASE WHEN @hasBirthDate=1 THEN @birthDate ELSE birth_date END,
      birth_place=CASE WHEN @hasBirthPlace=1 THEN @birthPlace ELSE birth_place END, plant=CASE WHEN @hasPlant=1 THEN @plant ELSE plant END,
      password_hash=CASE WHEN @hasPassword=1 THEN @hash ELSE password_hash END, updated_at=SYSUTCDATETIME()
      OUTPUT INSERTED.employee_npk,INSERTED.fullname,INSERTED.email,INSERTED.role,INSERTED.status,INSERTED.department,INSERTED.position,INSERTED.phone_number,INSERTED.avatar_path
      WHERE employee_npk=@npk;`);
  return result.recordset[0];
}

async function resolveReviewerWorkOnDelete(tx, npkValue, req) {
  const pendingSub = await new sql.Request(tx)
    .input('npk', sql.VarChar(50), npkValue)
    .query(
      `SELECT TOP 1 1 AS has_pending FROM dbo.material_submissions WHERE reviewer_npk=@npk AND status='pending_review'`
    );
  let hasPendingCourse = false;
  if (!pendingSub.recordset.length) {
    const pendingCourse = await new sql.Request(tx)
      .input('npk', sql.VarChar(50), npkValue)
      .query(
        `SELECT TOP 1 1 AS has_pending FROM dbo.courses WHERE reviewer_npk=@npk AND review_status IN ('pending_review','pending_admin')`
      )
      .catch(() => ({ recordset: [] }));
    hasPendingCourse = pendingCourse.recordset.length > 0;
  }
  if (!pendingSub.recordset.length && !hasPendingCourse) return null;
  const targetReviewerNpk = (req.body?.targetReviewerNpk || req.query?.targetReviewerNpk || '').toString().trim();
  if (!targetReviewerNpk) {
    return {
      status: 409,
      code: 'REVIEWER_HAS_PENDING_WORK',
      message:
        'Reviewer masih memiliki materi atau course yang menunggu review. Selesaikan atau alihkan tugas tersebut terlebih dahulu.',
    };
  }
  await transferReviewerTasks({ sourceNpk: npkValue, targetReviewerNpk, tx });
  return null;
}

async function processEmployeePutUpdate(req, res, npkStr, targetNpk, isRenamingNpk, data) {
  const current = await pool
    .request()
    .input('npk', sql.VarChar(50), npkStr)
    .query(`SELECT role,status,password_hash FROM dbo.employee_accounts WHERE employee_npk=@npk`);
  const previous = current.recordset[0];
  if (!previous && req.user.role === 'admin' && data.role === 'teacher') {
    return await handleStudentPromotion(req, res, npkStr, data);
  }
  if (!previous)
    return res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'Pengguna tidak ditemukan.' } });
  const guardErr = await checkEmployeeTransitionGuards(npkStr, previous, data);
  if (guardErr) return res.status(guardErr.status).json({ error: { code: guardErr.code, message: guardErr.message } });

  const hash = data.password ? await bcrypt.hash(data.password, 10) : null;
  const user = await persistUpdatedEmployee(npkStr, targetNpk, isRenamingNpk, data, hash);
  if (!user) return res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'Pengguna tidak ditemukan.' } });
  if (hash || data.status !== 'active' || data.role !== previous.role || isRenamingNpk) {
    await revokeAllStaffSessions(npkStr, 'admin_account_update');
  }
  const email = data.sendEmail ? await sendCredentialsEmail({ ...data, npk: targetNpk }) : { sent: false };
  return res.json({ user, email, renamedNpk: isRenamingNpk ? { from: npkStr, to: targetNpk } : undefined });
}

// Registers user creation, editing, deletion, and avatar upload/delete endpoints.
function registerUserMutationRoutes(router) {
  router.put('/:npk', requirePermission(USERS_MANAGE_PERM), async (req, res, next) => {
    const npk = z.string().trim().min(1).max(50).safeParse(req.params.npk);
    const parsed = userUpdateSchema.safeParse(req.body);
    if (!npk.success || !parsed.success)
      return res.status(400).json({
        error: { code: 'INVALID_INPUT', message: 'Data akun tidak valid. Kata sandi baru minimal 12 karakter.' },
      });
    const data = parsed.data;
    const accessCheck = validateUserPutAccess(req, npk.data, data);
    if (accessCheck.status)
      return res.status(accessCheck.status).json({ error: { code: accessCheck.code, message: accessCheck.message } });
    const { targetNpk, isRenamingNpk } = accessCheck;

    try {
      if (isRenamingNpk) await ensureNpkAvailableAcrossDbs(targetNpk, npk.data);
      if (data.role === 'student') return await handleStudentUpdate(req, res, npk.data, targetNpk, isRenamingNpk, data);
      return await processEmployeePutUpdate(req, res, npk.data, targetNpk, isRenamingNpk, data);
    } catch (error) {
      if (error.number === 2627 || error.number === 2601 || error.code === 'ER_DUP_ENTRY') error.status = 409;
      next(error);
    }
  });

  router.delete('/:npk', requirePermission(USERS_MANAGE_PERM), async (req, res, next) => {
    const npk = z.string().trim().min(1).max(50).safeParse(req.params.npk);
    if (!npk.success) return res.status(400).json({ error: { code: 'INVALID_NPK', message: 'NPK tidak valid.' } });
    if (npk.data === req.user.sub)
      return res.status(409).json({
        error: { code: 'CANNOT_DISABLE_SELF', message: 'Anda tidak dapat menghapus akun yang sedang digunakan.' },
      });
    try {
      if (await deleteStudentAccount(npk.data)) return res.json({ deleted: true, deactivated: false });
      if (req.user.role === 'teacher')
        return res.status(404).json({ error: { code: 'STUDENT_NOT_FOUND', message: 'Akun Student tidak ditemukan.' } });
      const tx = new sql.Transaction(pool);
      await tx.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
      try {
        const outcome = await deleteEmployeeInsideTx(tx, npk.data, req);
        if (outcome.error) {
          await tx.rollback();
          return res
            .status(outcome.error.status)
            .json({ error: { code: outcome.error.code, message: outcome.error.message } });
        }
        await tx.commit();
        const mPool = typeof getStudentManagementPool === 'function' ? getStudentManagementPool() : null;
        if (outcome.role === 'teacher' && mPool) {
          await preserveAndDeleteStudentAccount(npk.data, {
            studentPool: mPool,
            mssqlPool: null,
            accountTypes: ['teacher_shadow', 'student'],
          }).catch(() => {});
        }
        await deleteAccountAvatar({ npk: npk.data, isStudent: false }).catch(() => {});
        await revokeAllStaffSessions(npk.data, 'account_deleted');
        resetLearnerStatsCache();
        res.json({ deleted: true, deactivated: false });
      } catch (error) {
        await tx.rollback().catch(() => {});
        throw error;
      }
    } catch (error) {
      if (error.number === 547 || error.code === 'ER_ROW_IS_REFERENCED_2') {
        return res.status(409).json({
          error: {
            code: 'USER_HAS_HISTORY',
            message: 'Akun memiliki riwayat atau data terkait. Gunakan Nonaktifkan agar data tersebut tetap tersimpan.',
          },
        });
      }
      next(error);
    }
  });

  router.post('/', requirePermission(USERS_MANAGE_PERM), async (req, res, next) => {
    if (req.user.role !== 'admin')
      return res
        .status(403)
        .json({ error: { code: 'FORBIDDEN', message: 'Hanya Admin yang dapat membuat akun pengguna baru.' } });
    const parsed = userCreateSchema.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ error: { code: 'INVALID_INPUT', message: 'Data akun tidak valid; kata sandi minimal 12 karakter.' } });
    try {
      const data = parsed.data;
      const hash = await bcrypt.hash(data.password, 10);
      if (data.role === 'student') {
        await createStudentAccount({
          npk: data.npk,
          fullname: data.fullname,
          email: data.email,
          passwordHash: hash,
          department: data.department,
          position: data.position,
          phoneNumber: data.phoneNumber,
          birthDate: data.birthDate,
          birthPlace: data.birthPlace,
          plant: data.plant,
        });
        await enrollStudentInAllScopeCourses(data.npk).catch(() => {});
        const email = data.sendEmail ? await sendCredentialsEmail(data) : { sent: false };
        return res.status(201).json({
          user: {
            npk: data.npk,
            fullname: data.fullname,
            email: data.email,
            role: 'student',
            status: 'active',
            department: data.department || '',
            position: data.position || '',
            phone_number: data.phoneNumber || '',
            birth_date: data.birthDate || null,
            birth_place: data.birthPlace || '',
            plant: data.plant || '',
          },
          email,
        });
      }
      await pool
        .request()
        .input('npk', sql.VarChar(50), data.npk)
        .input('name', sql.NVarChar(150), data.fullname)
        .input('email', sql.NVarChar(254), data.email)
        .input('hash', sql.VarChar(255), hash)
        .input('role', sql.VarChar(20), data.role)
        .input('dept', sql.NVarChar(100), data.department || null)
        .input('pos', sql.NVarChar(100), data.position || null)
        .input('phone', sql.VarChar(30), data.phoneNumber || null)
        .input('birthDate', sql.Date, data.birthDate || null)
        .input('birthPlace', sql.NVarChar(120), data.birthPlace || null)
        .input('plant', sql.NVarChar(80), data.plant || null)
        .query(`INSERT INTO dbo.employee_accounts(employee_npk,fullname,email,password_hash,role,department,position,phone_number,birth_date,birth_place,plant)
                VALUES(@npk,@name,@email,@hash,@role,@dept,@pos,@phone,@birthDate,@birthPlace,@plant)`);
      const email = data.sendEmail ? await sendCredentialsEmail(data) : { sent: false };
      res.status(201).json({
        user: {
          npk: data.npk,
          fullname: data.fullname,
          email: data.email,
          role: data.role,
          birth_date: data.birthDate || null,
          birth_place: data.birthPlace || '',
          plant: data.plant || '',
        },
        email,
      });
    } catch (error) {
      if (error.number === 2627 || error.number === 2601 || error.code === 'ER_DUP_ENTRY') error.status = 409;
      next(error);
    }
  });

  router.post(
    '/:npk/avatar',
    requirePermission(USERS_MANAGE_PERM),
    uploadLimiter,
    courseCoverUpload.single('image'),
    async (req, res, next) => {
      const npk = z.string().trim().min(1).max(50).safeParse(req.params.npk);
      if (!npk.success) return res.status(400).json({ error: { code: 'INVALID_NPK', message: 'NPK tidak valid.' } });
      try {
        const studentState = await getStudentAccountState(npk.data);
        const isStudent = Boolean(studentState);
        if (!isStudent && req.user.role === 'teacher') {
          return res.status(403).json({
            error: { code: 'TEACHER_USER_SCOPE', message: 'Teacher hanya dapat mengubah foto profil akun Student.' },
          });
        }
        const avatarPath = await saveAccountAvatar({ npk: npk.data, isStudent, file: req.file });
        res.status(201).json({ avatarPath });
      } catch (error) {
        next(error);
      }
    }
  );

  router.delete('/:npk/avatar', requirePermission(USERS_MANAGE_PERM), async (req, res, next) => {
    const npk = z.string().trim().min(1).max(50).safeParse(req.params.npk);
    if (!npk.success) return res.status(400).json({ error: { code: 'INVALID_NPK', message: 'NPK tidak valid.' } });
    try {
      const studentState = await getStudentAccountState(npk.data);
      const isStudent = Boolean(studentState);
      if (!isStudent && req.user.role === 'teacher') {
        return res.status(403).json({
          error: { code: 'TEACHER_USER_SCOPE', message: 'Teacher hanya dapat menghapus foto profil akun Student.' },
        });
      }
      await deleteAccountAvatar({ npk: npk.data, isStudent });
      res.json({ deleted: true });
    } catch (error) {
      next(error);
    }
  });
}

module.exports = { registerUserMutationRoutes };
