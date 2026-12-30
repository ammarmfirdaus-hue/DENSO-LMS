const bcrypt = require('bcrypt');
const mysql = require('mysql2/promise');
const crypto = require('node:crypto');
const env = require('../config/env');
const { buildStudentDbConfig } = require('../config/student-db');
const { comparePassword, hashPassword } = require('./security/bcrypt-pool');

let pool;
let managementPool;
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('DLS-invalid-account-password', 12);

const STUDENT_POOL_MAX = Math.max(25, Number(process.env.STUDENT_DB_POOL_MAX) || 40);

// Separate MySQL pool for student login/auth checks; disabled when STUDENT_AUTH_ENABLED !== 'true'.
function getStudentPool() {
  if (env.STUDENT_AUTH_ENABLED !== 'true') return null;
  pool ||= mysql.createPool(
    buildStudentDbConfig(env, {
      waitForConnections: true,
      connectionLimit: STUDENT_POOL_MAX,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
    })
  );
  return pool;
}

function getStudentManagementPool() {
  // A blank password is supported only by local development setups that use
  // passwordless MySQL. config/env.js enforces a strong password in production.
  managementPool ||= mysql.createPool(
    buildStudentDbConfig(env, {
      waitForConnections: true,
      connectionLimit: STUDENT_POOL_MAX,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
    })
  );
  return managementPool;
}

// Verifies student credentials against MySQL with constant-time dummy hash check for unknown accounts.
async function authenticateStudent(npk, password) {
  const studentPool = getStudentPool();
  if (!studentPool) return null;

  const [rows] = await studentPool.execute(
    `SELECT student_id,npk,fullname,email,password_hash,status
     FROM student_accounts WHERE account_type='student' AND (npk=? OR email=?) LIMIT 1`,
    [npk, npk]
  );
  const student = rows[0];
  const passwordMatches = await comparePassword(password, student?.password_hash || DUMMY_PASSWORD_HASH);
  if (student?.status !== 'active' || !passwordMatches) return null;

  return {
    employee_npk: student.npk,
    fullname: student.fullname,
    email: student.email,
    role: 'student',
    student_id: Number(student.student_id),
  };
}

// Confirms the student (or teacher_shadow study-mode) account is still active in MySQL.
async function isStudentSessionActive({ studentId, npk, mode = '', sourceRole = '' }) {
  const safeStudentId = Number(studentId);
  if (!Number.isSafeInteger(safeStudentId) || safeStudentId < 1 || !String(npk || '').trim()) return false;
  const isTeacherMode = mode === 'teacher_student' && sourceRole === 'teacher';
  if ((mode || sourceRole) && !isTeacherMode) return false;
  const accountType = isTeacherMode ? 'teacher_shadow' : 'student';
  const [rows] = await getStudentManagementPool().execute(
    "SELECT 1 FROM student_accounts WHERE student_id=? AND npk=? AND account_type=? AND status='active' LIMIT 1",
    [safeStudentId, String(npk), accountType]
  );
  return rows.length > 0;
}

async function studentHasCourseAccess(studentId, courseCode, accountType = 'student') {
  const studentPool = getStudentPool();
  if (
    !studentPool ||
    !['student', 'teacher_shadow'].includes(accountType) ||
    !Number.isSafeInteger(Number(studentId)) ||
    Number(studentId) < 1
  )
    return false;
  const [rows] = await studentPool.execute(
    `SELECT 1 FROM student_accounts s
     JOIN course_enrollments e ON e.student_id=s.student_id
     JOIN courses c ON c.course_id=e.course_id
     WHERE s.student_id=? AND s.account_type=? AND c.course_code=? AND s.status='active'
       AND c.status='active' AND e.enrollment_status IN ('active','completed') LIMIT 1`,
    [Number(studentId), accountType, courseCode]
  );
  return rows.length > 0;
}

async function studentHasSessionAccess(studentId, courseCode, sessionCode, accountType = 'student') {
  const studentPool = getStudentPool();
  if (
    !studentPool ||
    !['student', 'teacher_shadow'].includes(accountType) ||
    !Number.isSafeInteger(Number(studentId)) ||
    Number(studentId) < 1
  )
    return false;
  const [rows] = await studentPool.execute(
    `SELECT 1 FROM student_accounts s
     JOIN course_enrollments e ON e.student_id=s.student_id
     JOIN courses c ON c.course_id=e.course_id
     JOIN course_sessions cs ON cs.course_id=c.course_id
     WHERE s.student_id=? AND s.account_type=? AND c.course_code=? AND s.status='active' AND c.status='active'
       AND e.enrollment_status IN ('active','completed') AND cs.status='active'
       AND (CAST(cs.source_session_id AS CHAR)=? OR CAST(cs.session_id AS CHAR)=?) LIMIT 1`,
    [Number(studentId), accountType, courseCode, sessionCode, sessionCode]
  );
  return rows.length > 0;
}

async function getStudentIdentity(studentId) {
  const studentPool = getStudentPool();
  if (!studentPool || !Number.isSafeInteger(Number(studentId)) || Number(studentId) < 1) return null;
  const [rows] = await studentPool.execute(
    "SELECT npk,fullname FROM student_accounts WHERE student_id=? AND status='active' LIMIT 1",
    [Number(studentId)]
  );
  return rows[0] || null;
}

async function listStudentActivityLogs(limit = 100) {
  const studentPool = getStudentManagementPool();
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 100));
  const [rows] = await studentPool.query(
    `SELECT a.activity_id, a.activity_type, a.description, a.created_at,
        COALESCE(s.npk, a.student_npk) AS employee_npk,
        COALESCE(s.fullname, a.student_name, a.student_npk) AS actor_name,
        'student' AS actor_role
     FROM activity_logs a
     LEFT JOIN student_accounts s ON s.student_id=a.student_id
     WHERE s.student_id IS NULL OR s.account_type='student'
     ORDER BY a.created_at DESC, a.activity_id DESC
     LIMIT ${safeLimit}`
  );
  return rows;
}

async function listActiveStudentRecipients(limit = 5001) {
  const studentPool = getStudentPool();
  if (!studentPool) {
    const error = new Error('Layanan database Student belum dikonfigurasi untuk mengirim email.');
    error.status = 503;
    throw error;
  }
  const safeLimit = Math.max(1, Math.min(5001, Number(limit) || 5001));
  const [rows] = await studentPool.query(
    `SELECT npk,fullname,email FROM student_accounts
     WHERE account_type='student' AND status='active' AND email IS NOT NULL AND TRIM(email)<>''
     ORDER BY student_id LIMIT ${safeLimit}`
  );
  return rows;
}

async function getActiveStudentRecipient(npk) {
  const studentPool = getStudentPool();
  if (!studentPool) {
    const error = new Error('Layanan database Student belum dikonfigurasi untuk mengirim notifikasi terarah.');
    error.status = 503;
    throw error;
  }
  const [rows] = await studentPool.execute(
    "SELECT npk,fullname,email FROM student_accounts WHERE npk=? AND account_type='student' AND status='active' LIMIT 1",
    [String(npk)]
  );
  return rows[0] || null;
}

async function createStudentAccount({
  npk,
  fullname,
  email,
  passwordHash,
  status = 'active',
  department = null,
  position = null,
  phoneNumber = null,
  birthDate = null,
  birthPlace = null,
  plant = null,
}) {
  if (env.NODE_ENV === 'production' && !env.STUDENT_DB_PASSWORD) {
    const error = new Error('Kredensial database Student belum dikonfigurasi.');
    error.status = 503;
    throw error;
  }
  const activePool = getStudentManagementPool();
  const [insRes] = await activePool.execute(
    `INSERT INTO student_accounts(npk,fullname,email,password_hash,status,department,position_name,phone_number,birth_date,birth_place,plant) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
    [
      npk,
      fullname,
      email,
      passwordHash,
      status,
      department || null,
      position || null,
      phoneNumber || null,
      birthDate || null,
      birthPlace || null,
      plant || null,
    ]
  );
  const insertedId = Number(insRes?.insertId || 0);
  if (insertedId > 0) {
    const { reattachOrphanedStudentHistory } = require('./account-delete');
    await reattachOrphanedStudentHistory(activePool, insertedId, npk).catch(() => {});
  }
  return { studentId: insertedId || null };
}

async function listStudentAccounts() {
  const [rows] = await getStudentManagementPool().query(
    `SELECT npk AS employee_npk,fullname,email,'student' AS role,status,department,position_name AS position,phone_number,birth_date,birth_place,plant,avatar_path,created_at
     FROM student_accounts WHERE account_type='student' ORDER BY created_at DESC, student_id DESC`
  );
  return rows;
}

// Updates a student account; throws 409 NPK_EXISTS on NPK collision and preserves omitted optional profile fields.
async function updateStudentAccount(
  npk,
  { newNpk, fullname, email, status, passwordHash, department, position, phoneNumber, birthDate, birthPlace, plant }
) {
  const pool = getStudentManagementPool();
  const [existing] = await pool.execute(
    "SELECT student_id, npk, department, position_name, phone_number, birth_date, birth_place, plant, avatar_path FROM student_accounts WHERE npk=? AND account_type='student' LIMIT 1",
    [npk]
  );
  if (!existing.length) return null;
  const targetNpk = newNpk && newNpk !== npk ? newNpk : npk;
  if (targetNpk !== npk) {
    const [dup] = await pool.execute('SELECT student_id FROM student_accounts WHERE npk=? LIMIT 1', [targetNpk]);
    if (dup.length) {
      const err = new Error(`NPK ${targetNpk} sudah digunakan oleh akun lain.`);
      err.status = 409;
      err.code = 'NPK_EXISTS';
      throw err;
    }
  }
  const nextDept = department !== undefined ? department || null : existing[0].department;
  const nextPos = position !== undefined ? position || null : existing[0].position_name;
  const nextPhone = phoneNumber !== undefined ? phoneNumber || null : existing[0].phone_number;
  const nextBirthDate = birthDate !== undefined ? birthDate || null : existing[0].birth_date;
  const nextBirthPlace = birthPlace !== undefined ? birthPlace || null : existing[0].birth_place;
  const nextPlant = plant !== undefined ? plant || null : existing[0].plant;
  await pool.execute(
    `UPDATE student_accounts SET npk=?,fullname=?,email=?,status=?,department=?,position_name=?,phone_number=?,birth_date=?,birth_place=?,plant=?,
     password_hash=COALESCE(?,password_hash),updated_at=CURRENT_TIMESTAMP WHERE student_id=?`,
    [
      targetNpk,
      fullname,
      email,
      status,
      nextDept,
      nextPos,
      nextPhone,
      nextBirthDate,
      nextBirthPlace,
      nextPlant,
      passwordHash,
      existing[0].student_id,
    ]
  );
  return {
    npk: targetNpk,
    department: nextDept,
    position: nextPos,
    phone_number: nextPhone,
    birth_date: nextBirthDate,
    birth_place: nextBirthPlace,
    plant: nextPlant,
    avatar_path: existing[0].avatar_path || null,
  };
}

async function getStudentAccountState(npk) {
  const [rows] = await getStudentManagementPool().execute(
    "SELECT status,password_hash,fullname,email FROM student_accounts WHERE npk=? AND account_type='student' LIMIT 1",
    [npk]
  );
  return rows[0]
    ? {
        status: rows[0].status,
        hasPassword: Boolean(rows[0].password_hash),
        fullname: rows[0].fullname,
        email: rows[0].email,
        role: 'student',
      }
    : null;
}

async function deactivateStudentAccount(npk) {
  const [result] = await getStudentManagementPool().execute(
    `UPDATE student_accounts SET status='inactive',updated_at=CURRENT_TIMESTAMP WHERE npk=? AND account_type='student'`,
    [npk]
  );
  return result.affectedRows > 0;
}

// Hard-deletes a student account while preserving historical grades, quiz attempts, activity logs, and certificates.
// Falls back to transactional history-detach + delete on FK conflicts in MySQL, and preserves USER_HAS_HISTORY for execute-only mocks.
async function deleteStudentAccount(npk) {
  const activePool = getStudentManagementPool();
  try {
    const [result] = await activePool.execute("DELETE FROM student_accounts WHERE npk=? AND account_type='student'", [
      npk,
    ]);
    return Number(result?.affectedRows || 0) > 0;
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.errno === 1451) {
      if (typeof activePool?.getConnection === 'function') {
        const { preserveAndDeleteStudentAccount } = require('./account-delete');
        const { pool: mssqlPool } = require('../config/database');
        const outcome = await preserveAndDeleteStudentAccount(npk, {
          studentPool: activePool,
          mssqlPool,
          accountTypes: ['student'],
        });
        if (outcome && typeof outcome === 'object') return Boolean(outcome.deleted);
      }
      const blocked = new Error(
        'Akun Student memiliki riwayat course, progres, atau aktivitas. Gunakan Nonaktifkan agar riwayat tetap tersimpan.'
      );
      blocked.code = 'USER_HAS_HISTORY';
      throw blocked;
    }
    throw error;
  }
}

async function getStudentAccountForPromotion(npk) {
  const [rows] = await getStudentManagementPool().execute(
    "SELECT student_id,npk,fullname,email,password_hash,status,department,position_name,phone_number,avatar_path FROM student_accounts WHERE npk=? AND account_type='student' LIMIT 1",
    [npk]
  );
  return rows[0] || null;
}

// Converts a student account to teacher_shadow inside a transaction (FOR UPDATE) when promoting to Teacher.
async function promoteStudentAccountToTeacherShadow(npk, { fullname, email, passwordHash, status }) {
  const connection = await getStudentManagementPool().getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT student_id,account_type FROM student_accounts WHERE npk=? FOR UPDATE',
      [npk]
    );
    if (!rows.length || rows[0].account_type !== 'student') {
      await connection.rollback();
      return false;
    }
    await connection.execute(
      `UPDATE student_accounts SET account_type='teacher_shadow',fullname=?,email=?,password_hash=?,status=?,updated_at=CURRENT_TIMESTAMP
       WHERE student_id=?`,
      [fullname, email, passwordHash, status, rows[0].student_id]
    );
    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

// Provisions or refreshes the teacher_shadow account used when a teacher previews the Student portal.
// Rejects unpromoted student accounts sharing the same NPK with 409 STUDENT_PROMOTION_REQUIRED.
async function ensureTeacherShadowAccount({ npk, fullname, email: teacherEmail, department, position, phoneNumber }) {
  const connection = await getStudentManagementPool().getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT student_id,account_type,status,email,department,position_name,phone_number FROM student_accounts WHERE npk=? FOR UPDATE',
      [npk]
    );
    const stableId = crypto.createHash('sha256').update(String(npk).toLowerCase()).digest('hex').slice(0, 32);
    const resolvedEmail = String(teacherEmail || '').trim() || `teacher-${stableId}@teacher-shadow.invalid`;
    const resolvedDept = String(department || '').trim() || null;
    const resolvedPos = String(position || '').trim() || null;
    const resolvedPhone = String(phoneNumber || '').trim() || null;
    if (rows.length) {
      if (rows[0].account_type !== 'teacher_shadow') {
        await connection.rollback();
        const error = new Error(
          'Akun Student dengan NPK ini perlu dipromosikan melalui Kelola Pengguna terlebih dahulu.'
        );
        error.status = 409;
        error.code = 'STUDENT_PROMOTION_REQUIRED';
        throw error;
      }
      if (rows[0].status !== 'active') {
        await connection.rollback();
        const error = new Error(
          'Akun belajar teacher tidak aktif pada database Student. Hubungi Admin untuk menyinkronkan akun.'
        );
        error.status = 403;
        error.code = 'TEACHER_SHADOW_INACTIVE';
        throw error;
      }
      await connection.execute(
        `UPDATE student_accounts SET fullname=?,
         email=COALESCE(NULLIF(?,''), email),
         department=COALESCE(?, department),
         position_name=COALESCE(?, position_name),
         phone_number=COALESCE(?, phone_number),
         updated_at=CURRENT_TIMESTAMP WHERE student_id=?`,
        [fullname, String(teacherEmail || '').trim(), resolvedDept, resolvedPos, resolvedPhone, rows[0].student_id]
      );
      await connection.commit();
      return Number(rows[0].student_id);
    }
    const passwordHash = await hashPassword(crypto.randomBytes(48).toString('base64url'), 12);
    const [result] = await connection.execute(
      `INSERT INTO student_accounts(npk,fullname,email,password_hash,status,account_type,department,position_name,phone_number)
       VALUES(?,?,?,?,'active','teacher_shadow',?,?,?)`,
      [npk, fullname, resolvedEmail, passwordHash, resolvedDept, resolvedPos, resolvedPhone]
    );
    await connection.commit();
    return Number(result.insertId);
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally {
    connection.release();
  }
}

async function closeStudentAuthPool() {
  const pools = [pool, managementPool].filter(Boolean);
  pool = null;
  managementPool = null;
  await Promise.all(pools.map((activePool) => activePool.end()));
}

module.exports = {
  authenticateStudent,
  isStudentSessionActive,
  studentHasCourseAccess,
  studentHasSessionAccess,
  getStudentIdentity,
  listStudentActivityLogs,
  listActiveStudentRecipients,
  getActiveStudentRecipient,
  createStudentAccount,
  listStudentAccounts,
  updateStudentAccount,
  getStudentAccountState,
  deactivateStudentAccount,
  deleteStudentAccount,
  getStudentAccountForPromotion,
  promoteStudentAccountToTeacherShadow,
  ensureTeacherShadowAccount,
  getStudentManagementPool,
  closeStudentAuthPool,
};
