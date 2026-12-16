const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { sql, pool } = require('../config/database');
const { authenticate, requirePermission } = require('../middleware/auth');
const { paginateCollection } = require('../middleware/pagination');
const { createStudentAccount, listStudentAccounts, updateStudentAccount, getStudentAccountState, deleteStudentAccount,
  getStudentAccountForPromotion, promoteStudentAccountToTeacherShadow, getStudentManagementPool } = require('../services/student-auth');
const { enrollStudentInAllScopeCourses } = require('../services/course-enrollments');
const { sendAccountCredentials } = require('../services/account-mail');
const { transferReviewerTasks } = require('../services/review-transfer');
const { uploadLimiter } = require('../middleware/rate-limit');
const { courseCoverUpload } = require('../middleware/forum-upload');
const { saveAccountAvatar, deleteAccountAvatar } = require('../services/avatar');

const router = express.Router();
router.use(authenticate);
router.get('/', requirePermission('users.view'), async (req, res, next) => {
  try {
    const students = await listStudentAccounts();
    const employees = (await pool.request().query(`
          SELECT 
            ea.employee_npk,
            ea.fullname,
            ea.email,
            ea.role,
            ea.status,
            ea.department,
            ea.position,
            ea.phone_number,
            ea.birth_date,
            ea.birth_place,
            ea.plant,
            ea.avatar_path,
            ea.created_at,
            ISNULL((SELECT COUNT(*) FROM dbo.material_submissions ms WHERE ms.reviewer_npk = ea.employee_npk), 0) AS total_reviews,
            ISNULL((SELECT COUNT(*) FROM dbo.material_submissions ms WHERE ms.reviewer_npk = ea.employee_npk AND ms.status = 'pending_review'), 0) AS active_reviews
          FROM dbo.employee_accounts ea
        `)).recordset;
    const combined = [...employees, ...students].sort((a, b) => {
      const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
      if (timeB !== timeA) return timeB - timeA;
      return String(b.employee_npk || '').localeCompare(String(a.employee_npk || ''), undefined, { numeric: true });
    });
    const page = paginateCollection(req, combined);
    res.json({ users: page.data, ...(page.pagination ? { pagination: page.pagination } : {}) });
  } catch (error) { next(error); }
});

router.get('/:npk/detail', requirePermission('users.view'), async (req, res, next) => {
  const npk = z.string().trim().min(1).max(50).safeParse(req.params.npk);
  if (!npk.success) return res.status(400).json({ error: { code: 'INVALID_NPK', message: 'NPK tidak valid.' } });
  try {
    const mPool = getStudentManagementPool();
    if (mPool) {
      const [stuRows] = await mPool.execute(
        `SELECT student_id, npk AS employee_npk, fullname, email, 'student' AS role, status, department,
                position_name AS position, phone_number, birth_date, birth_place, plant, avatar_path, created_at, updated_at
         FROM student_accounts WHERE npk=? AND account_type='student' LIMIT 1`,
        [npk.data]
      );
      if (stuRows.length) {
        const stu = stuRows[0];
        const [enrollRows] = await mPool.execute(
          `SELECT c.course_code, c.title, c.category, e.progress, e.enrollment_status, e.score, e.quiz_score, e.completed_at, e.updated_at
           FROM course_enrollments e
           JOIN courses c ON c.course_id = e.course_id
           WHERE e.student_id = ?
           ORDER BY e.updated_at DESC, c.title ASC`,
          [stu.student_id]
        );
        const [actRows] = await mPool.execute(
          `SELECT activity_id, activity_type, description, created_at
           FROM activity_logs WHERE student_id = ?
           ORDER BY created_at DESC LIMIT 8`,
          [stu.student_id]
        );
        const certRes = await pool.request()
          .input('npk', sql.VarChar(50), npk.data)
          .query(`SELECT COUNT(*) AS total FROM dbo.student_certificates WHERE student_npk = @npk`);
        const totalCourses = enrollRows.length;
        const completedCourses = enrollRows.filter(r => r.enrollment_status === 'completed').length;
        const avgProgress = totalCourses
          ? Math.round(enrollRows.reduce((sum, r) => sum + Number(r.progress || 0), 0) / totalCourses)
          : 0;
        const scored = enrollRows.filter(r => r.score !== null && r.score !== undefined);
        const avgScore = scored.length
          ? Number((scored.reduce((sum, r) => sum + Number(r.score), 0) / scored.length).toFixed(1))
          : null;
        return res.json({
          user: {
            ...stu,
            profileComplete: Boolean(stu.fullname && stu.email && stu.department && stu.position && stu.phone_number)
          },
          stats: {
            totalCourses,
            completedCourses,
            avgProgress,
            avgScore,
            certificatesCount: Number(certRes.recordset[0]?.total || 0)
          },
          courses: enrollRows,
          activities: actRows
        });
      }
    }

    if (req.user.role === 'teacher') {
      return res.status(403).json({ error: { code: 'TEACHER_USER_SCOPE', message: 'Teacher hanya dapat melihat detail akun Student.' } });
    }

    const empRes = await pool.request()
      .input('npk', sql.VarChar(50), npk.data)
      .query(`
        SELECT ea.employee_npk, ea.fullname, ea.email, ea.role, ea.status, ea.department,
               ea.position, ea.phone_number, ea.birth_date, ea.birth_place, ea.plant, ea.avatar_path, ea.created_at, ea.updated_at
        FROM dbo.employee_accounts ea
        WHERE ea.employee_npk = @npk
      `);
    const emp = empRes.recordset[0];
    if (!emp) return res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'Pengguna tidak ditemukan.' } });

    let courses = [];
    if (emp.role === 'reviewer') {
      const revCourses = await pool.request()
        .input('npk', sql.VarChar(50), npk.data)
        .query(`
          SELECT TOP 12 course_code, title, category, review_status, reviewed_at, updated_at
          FROM dbo.courses
          WHERE reviewer_npk = @npk
          ORDER BY updated_at DESC
        `);
      courses = revCourses.recordset;
    } else {
      const staffCourses = await pool.request()
        .input('npk', sql.VarChar(50), npk.data)
        .query(`
          SELECT TOP 12 course_code, title, category, review_status, status, updated_at
          FROM dbo.courses
          WHERE assigned_trainer_npk = @npk OR created_by = @npk
          ORDER BY updated_at DESC
        `);
      courses = staffCourses.recordset;
    }

    const actRes = await pool.request()
      .input('npk', sql.VarChar(50), npk.data)
      .query(`
        SELECT TOP 8 activity_id, activity_type, description, created_at
        FROM dbo.activity_logs
        WHERE employee_npk = @npk
        ORDER BY created_at DESC
      `);

    const publishedCourses = courses.filter(c => (c.review_status || 'draft') === 'published').length;
    const pendingCourses = courses.filter(c => c.review_status === 'pending_review').length;

    return res.json({
      user: {
        ...emp,
        profileComplete: Boolean(emp.fullname && emp.email && emp.department && emp.position && emp.phone_number)
      },
      stats: {
        totalCourses: courses.length,
        publishedCourses,
        pendingCourses,
        activitiesCount: actRes.recordset.length
      },
      courses,
      activities: actRes.recordset
    });
  } catch (error) { next(error); }
});

const userUpdateSchema = z.object({
  newNpk: z.string().trim().min(1).max(50).regex(/^[A-Za-z0-9._-]+$/).optional(),
  fullname: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(254),
  role: z.enum(['student', 'admin', 'teacher', 'reviewer']),
  status: z.enum(['active', 'inactive']),
  password: z.preprocess(
    (v) => (v === null || v === undefined ? '' : String(v).trim()),
    z.union([z.literal(''), z.string().min(12).max(200)])
  ).optional().default(''),
  department: z.string().trim().max(100).optional(),
  position: z.string().trim().max(100).optional(),
  phoneNumber: z.string().trim().max(30).optional(),
  birthDate: z.string().trim().max(20).optional().nullable(),
  birthPlace: z.string().trim().max(120).optional().nullable(),
  plant: z.string().trim().max(80).optional().nullable(),
  sendEmail: z.boolean().optional().default(false),
  targetReviewerNpk: z.string().trim().min(1).max(50).optional()
}).strict();

async function ensureNpkAvailableAcrossDbs(candidateNpk, currentNpk) {
  if (!candidateNpk || candidateNpk === currentNpk) return;
  const empDup = await pool.request().input('npk', sql.VarChar(50), candidateNpk)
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
    ['dbo.forum_likes', 'user_npk']
  ];
  for (const [table, col] of updates) {
    await pool.request()
      .input('oldNpk', sql.VarChar(50), oldNpk)
      .input('newNpk', sql.VarChar(50), newNpk)
      .query(`IF OBJECT_ID(N'${table}', N'U') IS NOT NULL AND COL_LENGTH(N'${table}', N'${col}') IS NOT NULL
              UPDATE ${table} SET ${col}=@newNpk WHERE ${col}=@oldNpk;`).catch(() => {});
  }
}

async function renameEmployeeAccountTx(tx, oldNpk, newNpk, nextValues) {
  const prevRes = await new sql.Request(tx).input('oldNpk', sql.VarChar(50), oldNpk)
    .query(`SELECT employee_npk, fullname, email, password_hash, role, status, department, position, phone_number, avatar_path, created_at
            FROM dbo.employee_accounts WHERE employee_npk=@oldNpk`);
  const prev = prevRes.recordset[0];
  if (!prev) return null;

  const tempEmail = `__renaming__${oldNpk}_${Date.now()}@tmp.local`.slice(0, 254);
  await new sql.Request(tx).input('oldNpk', sql.VarChar(50), oldNpk).input('tempEmail', sql.NVarChar(254), tempEmail)
    .query('UPDATE dbo.employee_accounts SET email=@tempEmail WHERE employee_npk=@oldNpk');

  const inserted = await new sql.Request(tx)
    .input('newNpk', sql.VarChar(50), newNpk)
    .input('name', sql.NVarChar(150), nextValues.fullname)
    .input('email', sql.NVarChar(254), nextValues.email)
    .input('hash', sql.VarChar(255), nextValues.passwordHash || prev.password_hash)
    .input('role', sql.VarChar(20), nextValues.role)
    .input('status', sql.VarChar(20), nextValues.status)
    .input('dept', sql.NVarChar(100), nextValues.department !== undefined ? (nextValues.department || null) : prev.department)
    .input('pos', sql.NVarChar(100), nextValues.position !== undefined ? (nextValues.position || null) : prev.position)
    .input('phone', sql.VarChar(30), nextValues.phoneNumber !== undefined ? (nextValues.phoneNumber || null) : prev.phone_number)
    .input('avatar', sql.NVarChar(500), prev.avatar_path || null)
    .input('createdAt', sql.DateTime2, prev.created_at)
    .query(`INSERT INTO dbo.employee_accounts(employee_npk,fullname,email,password_hash,role,status,department,position,phone_number,avatar_path,created_at,updated_at)
            OUTPUT INSERTED.employee_npk,INSERTED.fullname,INSERTED.email,INSERTED.role,INSERTED.status,INSERTED.department,INSERTED.position,INSERTED.phone_number,INSERTED.avatar_path
            VALUES(@newNpk,@name,@email,@hash,@role,@status,@dept,@pos,@phone,@avatar,@createdAt,SYSUTCDATETIME())`);

  const childRefs = [
    ['dbo.courses', 'created_by'],
    ['dbo.courses', 'updated_by'],
    ['dbo.courses', 'assigned_trainer_npk'],
    ['dbo.courses', 'reviewer_npk'],
    ['dbo.courses', 'published_by'],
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
    ['dbo.support_chat_messages', 'sender_npk']
  ];
  for (const [table, col] of childRefs) {
    await new sql.Request(tx)
      .input('oldNpk', sql.VarChar(50), oldNpk)
      .input('newNpk', sql.VarChar(50), newNpk)
      .query(`IF OBJECT_ID(N'${table}', N'U') IS NOT NULL AND COL_LENGTH(N'${table}', N'${col}') IS NOT NULL
              UPDATE ${table} SET ${col}=@newNpk WHERE ${col}=@oldNpk;`);
  }

  await new sql.Request(tx).input('oldNpk', sql.VarChar(50), oldNpk)
    .query('DELETE FROM dbo.employee_accounts WHERE employee_npk=@oldNpk');

  return inserted.recordset[0];
}

router.put('/:npk', requirePermission('users.manage'), async (req, res, next) => {
  const npk = z.string().trim().min(1).max(50).safeParse(req.params.npk);
  const parsed = userUpdateSchema.safeParse(req.body);
  if (!npk.success || !parsed.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Data akun tidak valid. Kata sandi baru minimal 12 karakter.' } });
  const data = parsed.data;
  if (req.user.role === 'teacher' && data.role !== 'student') return res.status(403).json({ error: { code: 'TEACHER_USER_SCOPE', message: 'Teacher hanya dapat mengubah data akun Student.' } });
  if (req.user.role === 'teacher' && data.sendEmail) return res.status(403).json({ error: { code: 'TEACHER_EMAIL_FORBIDDEN', message: 'Pengiriman data kredensial hanya dapat dilakukan Admin.' } });
  if (data.sendEmail && data.status !== 'active') return res.status(400).json({ error: { code: 'EMAIL_REQUIRES_ACTIVE_ACCOUNT', message: 'Email data akun hanya dapat dikirim untuk akun aktif.' } });
  if (npk.data === req.user.sub && (data.status !== 'active' || data.role !== 'admin')) {
    return res.status(409).json({ error: { code: 'CANNOT_DISABLE_SELF', message: 'Anda tidak dapat menonaktifkan atau mengubah role akun yang sedang digunakan.' } });
  }
  const targetNpk = (data.newNpk && data.newNpk.trim()) ? data.newNpk.trim() : npk.data;
  const isRenamingNpk = targetNpk !== npk.data;
  if (isRenamingNpk && req.user.role !== 'admin') {
    return res.status(403).json({ error: { code: 'ADMIN_ONLY_NPK_EDIT', message: 'Hanya Admin yang dapat mengubah NPK akun.' } });
  }
  try {
    if (isRenamingNpk) {
      await ensureNpkAvailableAcrossDbs(targetNpk, npk.data);
    }
    if (data.role === 'student') {
      const studentState = data.sendEmail ? await getStudentAccountState(npk.data) : null;
      if (data.sendEmail && studentState?.status !== 'active') return res.status(400).json({ error: { code: 'EMAIL_REQUIRES_ACTIVE_ACCOUNT', message: 'Email data akun hanya dapat dikirim untuk akun aktif.' } });
      if (data.sendEmail && !data.password && !studentState?.hasPassword) {
        return res.status(400).json({ error: { code: 'PASSWORD_REQUIRED', message: 'Akun belum memiliki kata sandi. Isi kata sandi baru sebelum mengirim email.' } });
      }
      const hash = data.password ? await bcrypt.hash(data.password, 12) : null;
      const updated = await updateStudentAccount(npk.data, {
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
        plant: data.plant
      });
      if (!updated) return res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'Pengguna Student tidak ditemukan.' } });
      if (isRenamingNpk) {
        await cascadeStudentNpkInSqlServer(npk.data, targetNpk);
      }
      const email = data.sendEmail ? await sendCredentialsEmail({ ...data, npk: targetNpk, role: 'student' }) : { sent: false };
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
          avatar_path: updated.avatar_path
        },
        email
      });
    }
    const current = await pool.request().input('npk', sql.VarChar(50), npk.data)
      .query(`SELECT role,status,password_hash FROM dbo.employee_accounts WHERE employee_npk=@npk`);
    const previous = current.recordset[0];
    if (!previous && req.user.role === 'admin' && data.role === 'teacher') {
      const student = await getStudentAccountForPromotion(npk.data);
      if (!student) return res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'Akun Student tidak ditemukan untuk dipromosikan.' } });
      if (data.sendEmail && !data.password) return res.status(400).json({ error: { code: 'PASSWORD_REQUIRED', message: 'Isi kata sandi baru agar email kredensial Teacher berisi kata sandi yang dapat digunakan.' } });
      const passwordHash = data.password ? await bcrypt.hash(data.password, 12) : student.password_hash;
      const tx = new sql.Transaction(pool);
      await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
      try {
        const insert = await new sql.Request(tx).input('npk', sql.VarChar(50), npk.data)
          .input('name', sql.NVarChar(150), data.fullname).input('email', sql.NVarChar(254), data.email)
          .input('hash', sql.VarChar(255), passwordHash).input('status', sql.VarChar(20), data.status)
          .input('dept', sql.NVarChar(100), (data.department ?? student.department) || null)
          .input('pos', sql.NVarChar(100), (data.position ?? student.position_name) || null)
          .input('phone', sql.VarChar(30), (data.phoneNumber ?? student.phone_number) || null)
          .input('avatar', sql.NVarChar(500), student.avatar_path || null)
          .query(`INSERT INTO dbo.employee_accounts(employee_npk,fullname,email,password_hash,role,status,department,position,phone_number,avatar_path)
            OUTPUT INSERTED.employee_npk,INSERTED.fullname,INSERTED.email,INSERTED.role,INSERTED.status,INSERTED.department,INSERTED.position,INSERTED.phone_number,INSERTED.avatar_path
            VALUES(@npk,@name,@email,@hash,'teacher',@status,@dept,@pos,@phone,@avatar)`);
        await tx.commit();
        const converted = await promoteStudentAccountToTeacherShadow(npk.data, {
          fullname: data.fullname, email: data.email, passwordHash, status: data.status
        });
        if (!converted) {
          await pool.request().input('npk', sql.VarChar(50), npk.data)
            .query(`DELETE FROM dbo.employee_accounts WHERE employee_npk=@npk AND role='teacher'`);
          return res.status(409).json({ error: { code: 'PROMOTION_CONFLICT', message: 'Akun Student berubah saat promosi berlangsung. Tidak ada role yang diubah; muat ulang data lalu coba kembali.' } });
        }
        const user = insert.recordset[0];
        const email = data.sendEmail ? await sendCredentialsEmail({ ...data, npk: npk.data, role: 'teacher' }) : { sent: false };
        return res.json({ user, email, promotedFrom: 'student' });
      } catch (error) {
        await tx.rollback().catch(() => {});
        // The two databases do not share a transaction. Compensate the SQL Server
        // insert if the MySQL identity conversion failed after the insert committed.
        await pool.request().input('npk', sql.VarChar(50), npk.data)
          .query(`DELETE FROM dbo.employee_accounts WHERE employee_npk=@npk AND role='teacher'`)
          .catch(() => {});
        throw error;
      }
    }
    if (!previous) return res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'Pengguna tidak ditemukan.' } });
    if (data.sendEmail && !data.password && !previous.password_hash) return res.status(400).json({ error: { code: 'PASSWORD_REQUIRED', message: 'Akun belum memiliki kata sandi. Isi kata sandi baru sebelum mengirim email.' } });
    if (previous.role === 'reviewer' && previous.status === 'active' && (data.role !== 'reviewer' || data.status !== 'active')) {
      const pending = await pool.request().input('npk', sql.VarChar(50), npk.data)
        .query(`SELECT TOP 1 1 AS has_pending FROM dbo.material_submissions WHERE reviewer_npk=@npk AND status='pending_review'`);
      if (pending.recordset.length) {
        if (!data.targetReviewerNpk) {
          return res.status(409).json({ error: { code: 'REVIEWER_HAS_PENDING_WORK', message: 'Reviewer masih memiliki materi yang menunggu review. Selesaikan atau alihkan tugas tersebut terlebih dahulu.' } });
        }
        await transferReviewerTasks({
          sourceNpk: npk.data,
          targetReviewerNpk: data.targetReviewerNpk,
          pool
        });
      }
    }
    if (previous.role === 'admin' && previous.status === 'active' && (data.role !== 'admin' || data.status !== 'active')) {
      const admins = await pool.request().query(`SELECT COUNT(*) AS total FROM dbo.employee_accounts WHERE role='admin' AND status='active'`);
      if (admins.recordset[0].total <= 1) return res.status(409).json({ error: { code: 'LAST_ADMIN', message: 'Role atau status Admin aktif terakhir tidak dapat diubah.' } });
    }
    const hash = data.password ? await bcrypt.hash(data.password, 12) : null;
    let user;
    if (isRenamingNpk) {
      const tx = new sql.Transaction(pool);
      await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
      try {
        user = await renameEmployeeAccountTx(tx, npk.data, targetNpk, {
          fullname: data.fullname,
          email: data.email,
          role: data.role,
          status: data.status,
          department: data.department,
          position: data.position,
          phoneNumber: data.phoneNumber,
          passwordHash: hash
        });
        await tx.commit();
      } catch (err) {
        await tx.rollback().catch(() => {});
        throw err;
      }
      const mPool = getStudentManagementPool();
      if (mPool) {
        await mPool.execute("UPDATE student_accounts SET npk=? WHERE npk=? AND account_type='teacher_shadow'", [targetNpk, npk.data]).catch(() => {});
        await mPool.execute('UPDATE course_quizzes SET created_by=? WHERE created_by=?', [targetNpk, npk.data]).catch(() => {});
        await mPool.execute('UPDATE course_quizzes SET updated_by=? WHERE updated_by=?', [targetNpk, npk.data]).catch(() => {});
      }
    } else {
      const result = await pool.request().input('npk', sql.VarChar(50), npk.data)
        .input('name', sql.NVarChar(150), data.fullname).input('email', sql.NVarChar(254), data.email)
        .input('role', sql.VarChar(20), data.role).input('status', sql.VarChar(20), data.status)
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
        .input('hasPassword', sql.Bit, Boolean(hash)).input('hash', sql.VarChar(255), hash)
        .query(`UPDATE dbo.employee_accounts SET
          fullname=@name,
          email=@email,
          role=@role,
          status=@status,
          department=CASE WHEN @hasDept=1 THEN @dept ELSE department END,
          position=CASE WHEN @hasPos=1 THEN @pos ELSE position END,
          phone_number=CASE WHEN @hasPhone=1 THEN @phone ELSE phone_number END,
          birth_date=CASE WHEN @hasBirthDate=1 THEN @birthDate ELSE birth_date END,
          birth_place=CASE WHEN @hasBirthPlace=1 THEN @birthPlace ELSE birth_place END,
          plant=CASE WHEN @hasPlant=1 THEN @plant ELSE plant END,
          password_hash=CASE WHEN @hasPassword=1 THEN @hash ELSE password_hash END,
          updated_at=SYSUTCDATETIME()
          OUTPUT INSERTED.employee_npk,INSERTED.fullname,INSERTED.email,INSERTED.role,INSERTED.status,INSERTED.department,INSERTED.position,INSERTED.phone_number,INSERTED.avatar_path
          WHERE employee_npk=@npk;`);
      user = result.recordset[0];
    }
    if (!user) return res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'Pengguna tidak ditemukan.' } });
    const email = data.sendEmail ? await sendCredentialsEmail({ ...data, npk: targetNpk }) : { sent: false };
    res.json({ user, email, renamedNpk: isRenamingNpk ? { from: npk.data, to: targetNpk } : undefined });
  } catch (error) {
    if (error.number === 2627 || error.number === 2601 || error.code === 'ER_DUP_ENTRY') error.status = 409;
    next(error);
  }
});

// Permanently remove accounts only when their history/relations do not block deletion.
router.delete('/:npk', requirePermission('users.manage'), async (req, res, next) => {
  const npk = z.string().trim().min(1).max(50).safeParse(req.params.npk);
  if (!npk.success) return res.status(400).json({ error: { code: 'INVALID_NPK', message: 'NPK tidak valid.' } });
  if (npk.data === req.user.sub) return res.status(409).json({ error: { code: 'CANNOT_DISABLE_SELF', message: 'Anda tidak dapat menghapus akun yang sedang digunakan.' } });
  try {
    if (await deleteStudentAccount(npk.data)) return res.json({ deleted: true, deactivated: false });
    if (req.user.role === 'teacher') return res.status(404).json({ error: { code: 'STUDENT_NOT_FOUND', message: 'Akun Student tidak ditemukan.' } });
    const tx = new sql.Transaction(pool);
    await tx.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
    try {
      const request = new sql.Request(tx).input('npk', sql.VarChar(50), npk.data);
      const target = await request.query(`SELECT role,status FROM dbo.employee_accounts WITH (UPDLOCK,ROWLOCK) WHERE employee_npk=@npk`);
      if (!target.recordset.length) { await tx.rollback(); return res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'Pengguna tidak ditemukan.' } }); }
      if (target.recordset[0].role === 'admin' && target.recordset[0].status === 'active') {
        const admins = await new sql.Request(tx).query(`SELECT COUNT(*) AS total FROM dbo.employee_accounts WITH (UPDLOCK,ROWLOCK) WHERE role='admin' AND status='active'`);
        if (admins.recordset[0].total <= 1) { await tx.rollback(); return res.status(409).json({ error: { code: 'LAST_ADMIN', message: 'Admin aktif terakhir tidak dapat dinonaktifkan.' } }); }
      }
      if (target.recordset[0].role === 'reviewer') {
        const pending = await new sql.Request(tx).input('npk', sql.VarChar(50), npk.data)
          .query(`SELECT TOP 1 1 AS has_pending FROM dbo.material_submissions WHERE reviewer_npk=@npk AND status='pending_review'`);
        if (pending.recordset.length) {
          const targetReviewerNpk = (req.body?.targetReviewerNpk || req.query?.targetReviewerNpk || '').toString().trim();
          if (!targetReviewerNpk) {
            await tx.rollback();
            return res.status(409).json({ error: { code: 'REVIEWER_HAS_PENDING_WORK', message: 'Reviewer masih memiliki materi yang menunggu review. Selesaikan atau alihkan tugas tersebut terlebih dahulu.' } });
          }
          await transferReviewerTasks({
            sourceNpk: npk.data,
            targetReviewerNpk,
            tx
          });
        }
      }
      await new sql.Request(tx).input('npk', sql.VarChar(50), npk.data)
        .query(`DELETE FROM dbo.employee_accounts WHERE employee_npk=@npk`);
      await tx.commit();
      res.json({ deleted: true, deactivated: false });
    } catch (error) { await tx.rollback().catch(() => {}); throw error; }
  } catch (error) {
    if (error.number === 547 || error.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(409).json({ error: { code: 'USER_HAS_HISTORY', message: 'Akun memiliki riwayat atau data terkait. Gunakan Nonaktifkan agar data tersebut tetap tersimpan.' } });
    }
    next(error);
  }
});

router.post('/', requirePermission('users.manage'), async (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Hanya Admin yang dapat membuat akun pengguna baru.' } });
  }
  const parsed = z.object({
    npk: z.string().trim().min(1).max(50),
    fullname: z.string().trim().min(2).max(150),
    email: z.string().trim().email().max(254),
    password: z.string().min(12).max(200),
    role: z.enum(['student', 'admin', 'teacher', 'reviewer']),
    department: z.string().trim().max(100).optional().default(''),
    position: z.string().trim().max(100).optional().default(''),
    phoneNumber: z.string().trim().max(30).optional().default(''),
    birthDate: z.string().trim().max(20).optional().default(''),
    birthPlace: z.string().trim().max(120).optional().default(''),
    plant: z.string().trim().max(80).optional().default(''),
    sendEmail: z.boolean().optional().default(false)
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Data akun tidak valid; kata sandi minimal 12 karakter.' } });
  try {
    const data = parsed.data;
    const hash = await bcrypt.hash(data.password, 12);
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
        plant: data.plant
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
          plant: data.plant || ''
        },
        email
      });
    }
    await pool.request().input('npk', sql.VarChar(50), data.npk).input('name', sql.NVarChar(150), data.fullname)
      .input('email', sql.NVarChar(254), data.email).input('hash', sql.VarChar(255), hash).input('role', sql.VarChar(20), data.role)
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
        plant: data.plant || ''
      },
      email
    });
  } catch (error) { if (error.number === 2627 || error.number === 2601 || error.code === 'ER_DUP_ENTRY') error.status = 409; next(error); }
});

router.post('/:npk/avatar', requirePermission('users.manage'), uploadLimiter, courseCoverUpload.single('image'), async (req, res, next) => {
  const npk = z.string().trim().min(1).max(50).safeParse(req.params.npk);
  if (!npk.success) return res.status(400).json({ error: { code: 'INVALID_NPK', message: 'NPK tidak valid.' } });
  try {
    const studentState = await getStudentAccountState(npk.data);
    const isStudent = Boolean(studentState);
    if (!isStudent && req.user.role === 'teacher') {
      return res.status(403).json({ error: { code: 'TEACHER_USER_SCOPE', message: 'Teacher hanya dapat mengubah foto profil akun Student.' } });
    }
    const avatarPath = await saveAccountAvatar({ npk: npk.data, isStudent, file: req.file });
    res.status(201).json({ avatarPath });
  } catch (error) { next(error); }
});

router.delete('/:npk/avatar', requirePermission('users.manage'), async (req, res, next) => {
  const npk = z.string().trim().min(1).max(50).safeParse(req.params.npk);
  if (!npk.success) return res.status(400).json({ error: { code: 'INVALID_NPK', message: 'NPK tidak valid.' } });
  try {
    const studentState = await getStudentAccountState(npk.data);
    const isStudent = Boolean(studentState);
    if (!isStudent && req.user.role === 'teacher') {
      return res.status(403).json({ error: { code: 'TEACHER_USER_SCOPE', message: 'Teacher hanya dapat menghapus foto profil akun Student.' } });
    }
    await deleteAccountAvatar({ npk: npk.data, isStudent });
    res.json({ deleted: true });
  } catch (error) { next(error); }
});

async function sendCredentialsEmail(data) {
  try {
    await sendAccountCredentials({ to: data.email, fullname: data.fullname, npk: data.npk, password: data.password, role: data.role });
    return { sent: true };
  } catch (error) {
    console.error('Account email delivery failed:', error.code || 'SMTP_ERROR');
    return { sent: false, reason: error.code === 'EMAIL_NOT_CONFIGURED' ? 'SMTP belum dikonfigurasi.' : 'Email gagal dikirim. Periksa konfigurasi SMTP.' };
  }
}

module.exports = router;
