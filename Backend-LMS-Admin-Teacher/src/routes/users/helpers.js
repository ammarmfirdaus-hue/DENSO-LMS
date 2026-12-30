const { z } = require('zod');
const { sql, pool } = require('../../config/database');
const { getStudentManagementPool } = require('../../services/student-auth');
const { sendAccountCredentials } = require('../../services/mail/account-mail');

const trimPasswordInput = (v) => {
  if (v === null || v === undefined) return '';
  return typeof v === 'string' || typeof v === 'number' ? String(v).trim() : v;
};

const userUpdateSchema = z
  .object({
    newNpk: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[A-Za-z0-9._-]+$/)
      .optional(),
    fullname: z.string().trim().min(2).max(150),
    email: z.string().trim().pipe(z.email().max(254)),
    role: z.enum(['student', 'admin', 'teacher', 'reviewer']),
    status: z.enum(['active', 'inactive']),
    password: z
      .preprocess(trimPasswordInput, z.union([z.literal(''), z.string().min(12).max(200)]))
      .optional()
      .default(''),
    department: z.string().trim().max(100).optional(),
    position: z.string().trim().max(100).optional(),
    phoneNumber: z.string().trim().max(30).optional(),
    birthDate: z.string().trim().max(20).optional().nullable(),
    birthPlace: z.string().trim().max(120).optional().nullable(),
    plant: z.string().trim().max(80).optional().nullable(),
    sendEmail: z.boolean().optional().default(false),
    targetReviewerNpk: z.string().trim().min(1).max(50).optional(),
  })
  .strict();

const userCreateSchema = z.object({
  npk: z.string().trim().min(1).max(50),
  fullname: z.string().trim().min(2).max(150),
  email: z.string().trim().pipe(z.email().max(254)),
  password: z.string().min(12).max(200),
  role: z.enum(['student', 'admin', 'teacher', 'reviewer']),
  department: z.string().trim().max(100).optional().default(''),
  position: z.string().trim().max(100).optional().default(''),
  phoneNumber: z.string().trim().max(30).optional().default(''),
  birthDate: z.string().trim().max(20).optional().default(''),
  birthPlace: z.string().trim().max(120).optional().default(''),
  plant: z.string().trim().max(80).optional().default(''),
  sendEmail: z.boolean().optional().default(false),
});

// Ensures a candidate NPK does not already exist in either SQL Server or Student MySQL before renaming.
async function ensureNpkAvailableAcrossDbs(candidateNpk, currentNpk) {
  if (!candidateNpk || candidateNpk === currentNpk) return;
  const empDup = await pool
    .request()
    .input('npk', sql.VarChar(50), candidateNpk)
    .query('SELECT TOP 1 1 AS exists_flag FROM dbo.employee_accounts WHERE employee_npk=@npk');
  if (empDup.recordset.length) {
    const err = new Error(`NPK ${candidateNpk} sudah digunakan oleh akun Staff/Admin/Teacher/Reviewer.`);
    err.status = 409;
    err.code = 'NPK_EXISTS';
    throw err;
  }
  const mPool = getStudentManagementPool();
  if (mPool) {
    const [stuDup] = await mPool.execute('SELECT student_id FROM student_accounts WHERE npk=? LIMIT 1', [candidateNpk]);
    if (stuDup.length) {
      const err = new Error(`NPK ${candidateNpk} sudah digunakan oleh akun Student.`);
      err.status = 409;
      err.code = 'NPK_EXISTS';
      throw err;
    }
  }
}

// Updates denormalized student NPK references across SQL Server tables after a MySQL student NPK rename.
async function cascadeStudentNpkInSqlServer(oldNpk, newNpk) {
  if (!oldNpk || !newNpk || oldNpk === newNpk) return;
  const updates = [
    ['dbo.student_progress_snapshots', 'student_npk'],
    ['dbo.course_target_students', 'student_npk'],
    ['dbo.student_certificates', 'student_npk'],
    ['dbo.support_chat_threads', 'student_npk'],
    ['dbo.support_chat_messages', 'sender_npk'],
    ['dbo.lms_notifications', 'recipient_npk'],
    ['dbo.lms_notification_reads', 'recipient_npk'],
    ['dbo.lms_notification_deletes', 'recipient_npk'],
    ['dbo.forum_threads', 'author_npk'],
    ['dbo.forum_replies', 'author_npk'],
    ['dbo.forum_likes', 'user_npk'],
  ];
  await Promise.all(
    updates.map(([table, col]) =>
      pool
        .request()
        .input('oldNpk', sql.VarChar(50), oldNpk)
        .input('newNpk', sql.VarChar(50), newNpk)
        .query(
          `IF OBJECT_ID(N'${table}', N'U') IS NOT NULL AND COL_LENGTH(N'${table}', N'${col}') IS NOT NULL
            UPDATE ${table} SET ${col}=@newNpk WHERE ${col}=@oldNpk;`
        )
        .catch(() => {})
    )
  );
}

// Renames an employee primary key by cloning under the new NPK, swapping email temporarily, and repointing references.
async function renameEmployeeAccountTx(tx, oldNpk, newNpk, nextValues) {
  const prevRes = await new sql.Request(tx).input('oldNpk', sql.VarChar(50), oldNpk)
    .query(`SELECT employee_npk, fullname, email, password_hash, role, status, department, position, phone_number, avatar_path, created_at
            FROM dbo.employee_accounts WHERE employee_npk=@oldNpk`);
  const prev = prevRes.recordset[0];
  if (!prev) return null;

  const tempEmail = `__renaming__${oldNpk}_${Date.now()}@tmp.local`.slice(0, 254);
  await new sql.Request(tx)
    .input('oldNpk', sql.VarChar(50), oldNpk)
    .input('tempEmail', sql.NVarChar(254), tempEmail)
    .query('UPDATE dbo.employee_accounts SET email=@tempEmail WHERE employee_npk=@oldNpk');

  const inserted = await new sql.Request(tx)
    .input('newNpk', sql.VarChar(50), newNpk)
    .input('name', sql.NVarChar(150), nextValues.fullname)
    .input('email', sql.NVarChar(254), nextValues.email)
    .input('hash', sql.VarChar(255), nextValues.passwordHash || prev.password_hash)
    .input('role', sql.VarChar(20), nextValues.role)
    .input('status', sql.VarChar(20), nextValues.status)
    .input(
      'dept',
      sql.NVarChar(100),
      nextValues.department !== undefined ? nextValues.department || null : prev.department
    )
    .input('pos', sql.NVarChar(100), nextValues.position !== undefined ? nextValues.position || null : prev.position)
    .input(
      'phone',
      sql.VarChar(30),
      nextValues.phoneNumber !== undefined ? nextValues.phoneNumber || null : prev.phone_number
    )
    .input('avatar', sql.NVarChar(500), prev.avatar_path || null)
    .input('createdAt', sql.DateTime2, prev.created_at)
    .query(`INSERT INTO dbo.employee_accounts(employee_npk,fullname,email,password_hash,role,status,department,position,phone_number,avatar_path,created_at,updated_at)
            OUTPUT INSERTED.employee_npk,INSERTED.fullname,INSERTED.email,INSERTED.role,INSERTED.status,INSERTED.department,INSERTED.position,INSERTED.phone_number,INSERTED.avatar_path
            VALUES(@newNpk,@name,@email,@hash,@role,@status,@dept,@pos,@phone,@avatar,@createdAt,SYSUTCDATETIME())`);

  const COURSES_TABLE = 'dbo.courses';
  const childRefs = [
    [COURSES_TABLE, 'created_by'],
    [COURSES_TABLE, 'updated_by'],
    [COURSES_TABLE, 'assigned_trainer_npk'],
    [COURSES_TABLE, 'reviewer_npk'],
    [COURSES_TABLE, 'published_by'],
    ['dbo.activity_logs', 'employee_npk'],
    ['dbo.student_progress_snapshots', 'graded_by'],
    ['dbo.material_submissions', 'submitted_by'],
    ['dbo.material_submissions', 'reviewer_npk'],
    ['dbo.material_review_links', 'reviewer_npk'],
    ['dbo.course_review_links', 'reviewer_npk'],
    ['dbo.lms_admin_jobs', 'created_by'],
    ['dbo.lms_notifications', 'sender_npk'],
    ['dbo.lms_notifications', 'recipient_npk'],
    ['dbo.lms_notification_reads', 'recipient_npk'],
    ['dbo.lms_notification_deletes', 'recipient_npk'],
    ['dbo.forum_threads', 'author_npk'],
    ['dbo.forum_replies', 'author_npk'],
    ['dbo.forum_likes', 'user_npk'],
    ['dbo.support_chat_messages', 'sender_npk'],
  ];
  const childRefSql = childRefs
    .map(
      ([table, col]) =>
        `IF OBJECT_ID(N'${table}', N'U') IS NOT NULL AND COL_LENGTH(N'${table}', N'${col}') IS NOT NULL UPDATE ${table} SET ${col}=@newNpk WHERE ${col}=@oldNpk;`
    )
    .join('\n');
  await new sql.Request(tx)
    .input('oldNpk', sql.VarChar(50), oldNpk)
    .input('newNpk', sql.VarChar(50), newNpk)
    .query(childRefSql);

  await new sql.Request(tx)
    .input('oldNpk', sql.VarChar(50), oldNpk)
    .query('DELETE FROM dbo.employee_accounts WHERE employee_npk=@oldNpk');

  return inserted.recordset[0];
}

// Best-effort credential email dispatch returning status without failing the account mutation on SMTP error.
async function sendCredentialsEmail(data) {
  try {
    await sendAccountCredentials({
      to: data.email,
      fullname: data.fullname,
      npk: data.npk,
      password: data.password,
      role: data.role,
    });
    return { sent: true };
  } catch (error) {
    console.error('Account email delivery failed:', error.code || 'SMTP_ERROR');
    return {
      sent: false,
      reason:
        error.code === 'EMAIL_NOT_CONFIGURED'
          ? 'SMTP belum dikonfigurasi.'
          : 'Email gagal dikirim. Periksa konfigurasi SMTP.',
    };
  }
}

module.exports = {
  userUpdateSchema,
  userCreateSchema,
  ensureNpkAvailableAcrossDbs,
  cascadeStudentNpkInSqlServer,
  renameEmployeeAccountTx,
  sendCredentialsEmail,
};
