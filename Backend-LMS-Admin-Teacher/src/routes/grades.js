const express = require('express');
const { z } = require('zod');
const { sql, pool } = require('../config/database');
const { authenticate, requirePermission } = require('../middleware/auth');
const { paginateCollection } = require('../middleware/pagination');
const { getActiveStudentRecipient, getStudentManagementPool } = require('../services/student-auth');
const { isMailConfigured } = require('../services/notification-mail');
const { publishNotificationEvent } = require('../services/notification-events');
const { syncStudentGradeNow } = require('../services/student-sync');
const env = require('../config/env');

const router = express.Router();
router.use(authenticate);

function queueStudentGradeSync(npk, courseCode) {
  syncStudentGradeNow(npk, courseCode).catch(error => console.error('Student grade sync failed:', error.message));
}

const { isAllowedOrigin } = require('../middleware/trusted-origin');

function trustedWriteOrigin(req, res, next) {
  if (!isAllowedOrigin(req, [env.FRONTEND_ORIGIN, env.STUDENT_APP_URL])) return res.status(403).json({ error: { code: 'UNTRUSTED_ORIGIN', message: 'Permintaan nilai ditolak.' } });
  next();
}

const identitySchema = z.object({
  npk: z.string().trim().min(1).max(50).regex(/^[A-Za-z0-9._-]+$/),
  courseCode: z.string().trim().min(1).max(30).regex(/^[A-Za-z0-9._-]+$/)
});
const gradeSchema = z.object({
  score: z.coerce.number().min(0).max(100).optional(),
  feedback: z.string().trim().max(1000).default(''),
  questionScores: z.record(z.string(), z.coerce.number().min(0).max(100)).optional(),
  questionResults: z.record(z.string(), z.boolean()).optional(),
  releaseScore: z.boolean().optional().default(false)
}).strict();
const releaseSchema = z.object({
  courseScope: z.enum(['single', 'selected_courses', 'all_courses']).optional().default('selected_courses'),
  courseCode: z.string().trim().max(30).regex(/^[A-Za-z0-9._-]*$/).optional().default(''),
  courseCodes: z.array(z.string().trim().min(1).max(30).regex(/^[A-Za-z0-9._-]+$/)).max(200).optional().default([]),
  mode: z.enum(['selected', 'all']).default('all'),
  studentNpks: z.array(z.string().trim().min(1).max(50)).max(500).optional().default([]),
  attemptId: z.coerce.number().int().positive().optional()
}).strict();
const notificationSchema = z.object({
  title: z.string().trim().min(3).max(180).regex(/^[^\r\n\0]+$/),
  message: z.string().trim().min(1).max(2000),
  sendEmail: z.boolean().default(false)
}).strict();

function bindIdentity(request, npk, courseCode, user) {
  return request.input('npk', sql.VarChar(50), npk)
    .input('courseCode', sql.VarChar(30), courseCode)
    .input('isAdmin', sql.Bit, user.role !== 'teacher')
    .input('teacher', sql.VarChar(50), user.sub);
}

router.get('/', requirePermission('grades.view'), async (req, res, next) => {
  try {
    const request = pool.request().input('isAdmin', sql.Bit, req.user.role !== 'teacher')
      .input('teacher', sql.VarChar(50), req.user.sub);
    const npk = String(req.query.npk || '').trim();
    const course = String(req.query.course || '').trim();
    const category = String(req.query.category || '').trim();
    let filter = '';
    if (npk) { request.input('npk', sql.VarChar(50), npk); filter += ' AND p.student_npk=@npk'; }
    if (course) { request.input('course', sql.VarChar(30), course); filter += ' AND p.course_code=@course'; }
    if (['Wajib', 'Pilihan'].includes(category)) {
      request.input('category', sql.VarChar(20), category);
      filter += ' AND c.category=@category';
    }
    const result = await request.query(`SELECT TOP 500 p.student_npk,p.course_code,c.title AS course_title,c.category,
      COALESCE(NULLIF(LTRIM(RTRIM(c.assigned_trainer_npk)), ''), c.created_by) AS teacher_npk,
      COALESCE(trainer.fullname, creator.fullname, c.assigned_trainer_npk, c.created_by, '') AS teacher_name,
      p.progress,p.enrollment_status,p.score,p.quiz_score,p.grade_feedback,p.graded_by,p.graded_at,p.source_updated_at,p.synced_at
      FROM dbo.student_progress_snapshots p
      LEFT JOIN dbo.courses c ON c.course_code=p.course_code
      LEFT JOIN dbo.employee_accounts trainer ON trainer.employee_npk=c.assigned_trainer_npk
      LEFT JOIN dbo.employee_accounts creator ON creator.employee_npk=c.created_by
      WHERE (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher) ${filter}
      ORDER BY p.source_updated_at DESC,p.student_npk,p.course_code`);

    let studentMap = new Map();
    let passingMap = new Map();
    let courseQuizCountMap = new Map();
    let enrollmentTimeMap = new Map();
    let attemptReleaseMap = new Map();
    const studentPool = getStudentManagementPool();
    if (studentPool && result.recordset.length) {
      try {
        const [stuRows] = await studentPool.query('SELECT npk,fullname,department,position_name,avatar_path FROM student_accounts');
        studentMap = new Map(stuRows.map(s => [s.npk, s]));
        const [quizRows] = await studentPool.query('SELECT c.course_code,q.passing_score FROM course_quizzes q JOIN courses c ON c.course_id=q.course_id');
        passingMap = new Map(quizRows.map(q => [q.course_code, Number(q.passing_score ?? 75)]));
        const [quizCountRows] = await studentPool.query(`
          SELECT c.course_code, COUNT(DISTINCT q.quiz_id) AS total_quizzes
          FROM course_quizzes q
          JOIN courses c ON c.course_id = q.course_id
          WHERE q.status <> 'inactive'
            AND EXISTS (SELECT 1 FROM course_quiz_questions qq WHERE qq.quiz_id = q.quiz_id)
          GROUP BY c.course_code
        `);
        courseQuizCountMap = new Map(quizCountRows.map(q => [q.course_code, Number(q.total_quizzes || 0)]));
        const [attSummaryRows] = await studentPool.query(`
          SELECT s.npk, c.course_code,
            COUNT(a.attempt_id) AS total_attempts,
            SUM(CASE WHEN COALESCE(a.score_released, 0) = 1 THEN 1 ELSE 0 END) AS released_attempts,
            SUM(CASE WHEN COALESCE(a.score_released, 0) = 0 THEN 1 ELSE 0 END) AS pending_release_attempts,
            MAX(a.submitted_at) AS latest_submitted_at
          FROM course_quiz_attempts a
          JOIN course_quizzes q ON q.quiz_id = a.quiz_id
          JOIN courses c ON c.course_id = q.course_id
          JOIN student_accounts s ON s.student_id = a.student_id
          GROUP BY s.npk, c.course_code
        `);
        attemptReleaseMap = new Map(
          attSummaryRows.map(r => [`${r.npk}::${r.course_code}`, {
            total_attempts: Number(r.total_attempts || 0),
            released_attempts: Number(r.released_attempts || 0),
            pending_release_attempts: Number(r.pending_release_attempts || 0),
            latest_submitted_at: r.latest_submitted_at || null
          }])
        );
        const [enrollRows] = await studentPool.query(`
          SELECT s.npk, c.course_code, e.opened_at, e.created_at AS enrolled_at, e.completed_at, e.updated_at AS enrollment_updated_at,
            (SELECT MIN(COALESCE(mp.opened_at, mp.last_active_at, mp.updated_at))
             FROM material_progress mp
             JOIN course_materials cm ON cm.material_id = mp.material_id
             JOIN course_sessions cs ON cs.session_id = cm.session_id
             WHERE mp.student_id = e.student_id AND cs.course_id = e.course_id
               AND mp.progress_status IN ('in_progress', 'completed')) AS first_material_opened_at,
            (SELECT MAX(COALESCE(mp.completed_at, mp.updated_at, mp.last_active_at, mp.opened_at))
             FROM material_progress mp
             JOIN course_materials cm ON cm.material_id = mp.material_id
             JOIN course_sessions cs ON cs.session_id = cm.session_id
             WHERE mp.student_id = e.student_id AND cs.course_id = e.course_id
               AND mp.progress_status IN ('in_progress', 'completed')) AS latest_material_progress_at
          FROM course_enrollments e
          JOIN student_accounts s ON s.student_id = e.student_id
          JOIN courses c ON c.course_id = e.course_id
        `);
        enrollmentTimeMap = new Map(
          enrollRows.map(r => [`${r.npk}::${r.course_code}`, {
            course_opened_at: r.opened_at || r.first_material_opened_at || null,
            enrolled_at: r.enrolled_at || null,
            completed_at: r.completed_at || null,
            enrollment_updated_at: r.enrollment_updated_at || null,
            latest_material_progress_at: r.latest_material_progress_at || null
          }])
        );
      } catch {}
    }

    const enriched = result.recordset.map(row => {
      const stu = studentMap.get(row.student_npk);
      const timing = enrollmentTimeMap.get(`${row.student_npk}::${row.course_code}`);
      const relInfo = attemptReleaseMap.get(`${row.student_npk}::${row.course_code}`) || {
        total_attempts: 0,
        released_attempts: 0,
        pending_release_attempts: 0
      };
      const passingScore = passingMap.get(row.course_code) ?? 75;
      const effectiveScore = row.quiz_score !== null && row.quiz_score !== undefined
        ? Number(row.quiz_score)
        : (row.score !== null && row.score !== undefined ? Number(row.score) : null);
      const passStatus = effectiveScore === null
        ? 'not_taken'
        : (effectiveScore >= passingScore ? 'passed' : 'failed');
      const latestCandidates = [
        relInfo.latest_submitted_at,
        timing?.latest_material_progress_at,
        timing?.completed_at,
        row.graded_at,
        timing?.enrollment_updated_at,
        row.source_updated_at
      ].filter(Boolean);
      const latestActivityAt = latestCandidates.reduce((best, ts) => {
        const d = new Date(ts);
        if (Number.isNaN(d.getTime())) return best;
        if (!best || d.getTime() > new Date(best).getTime()) return d.toISOString();
        return best;
      }, null);

      const totalCourseQuizzes = courseQuizCountMap.get(row.course_code) || 0;
      const readyForRelease = Number(row.progress || 0) >= 100 && totalCourseQuizzes > 0 && relInfo.total_attempts >= totalCourseQuizzes;

      return {
        ...row,
        category: row.category || 'Wajib',
        teacher_npk: row.teacher_npk || '',
        teacher_name: row.teacher_name || row.teacher_npk || '',
        student_name: stu?.fullname || row.student_npk,
        department: stu?.department || '',
        position: stu?.position_name || '',
        student_avatar: stu?.avatar_path || null,
        course_opened_at: timing?.course_opened_at || null,
        enrolled_at: timing?.enrolled_at || null,
        completed_at: timing?.completed_at || null,
        latest_submitted_at: relInfo.latest_submitted_at || null,
        latest_material_progress_at: timing?.latest_material_progress_at || null,
        latest_activity_at: latestActivityAt,
        total_course_quizzes: totalCourseQuizzes,
        total_attempts: relInfo.total_attempts,
        released_attempts: relInfo.released_attempts,
        pending_release_attempts: relInfo.pending_release_attempts,
        ready_for_release: readyForRelease,
        passing_score: passingScore,
        pass_status: passStatus
      };
    }).sort((a, b) => {
      const ta = a.latest_activity_at ? new Date(a.latest_activity_at).getTime() : 0;
      const tb = b.latest_activity_at ? new Date(b.latest_activity_at).getTime() : 0;
      if (tb !== ta) return tb - ta;
      return String(a.student_npk).localeCompare(String(b.student_npk));
    });

    const page = paginateCollection(req, enriched);
    res.json({ grades: page.data, source: 'student-mysql-sync', ...(page.pagination ? { pagination: page.pagination } : {}) });
  } catch (error) { next(error); }
});

router.patch('/:npk/:courseCode', requirePermission('grades.edit'), trustedWriteOrigin, async (req, res, next) => {
  const identity = identitySchema.safeParse(req.params);
  const grade = gradeSchema.safeParse(req.body);
  if (!identity.success || !grade.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Nilai harus antara 0 dan 100.' } });
  try {
    const request = bindIdentity(pool.request(), identity.data.npk, identity.data.courseCode, req.user)
      .input('score', sql.Decimal(5, 2), grade.data.score)
      .input('feedback', sql.NVarChar(1000), grade.data.feedback || null)
      .input('gradedBy', sql.VarChar(50), req.user.sub);
    const result = await request.query(`UPDATE p SET score=@score,grade_feedback=@feedback,
        graded_by=@gradedBy,graded_at=SYSUTCDATETIME(),synced_at=SYSUTCDATETIME()
      FROM dbo.student_progress_snapshots p JOIN dbo.courses c ON c.course_code=p.course_code
      WHERE p.student_npk=@npk AND p.course_code=@courseCode
        AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher);
      SELECT @@ROWCOUNT AS affected;`);
    if (!result.recordset[0]?.affected) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Data nilai tidak ditemukan atau course di luar akses Anda.' } });
    queueStudentGradeSync(identity.data.npk, identity.data.courseCode);
    res.json({ saved: true, score: grade.data.score });
  } catch (error) { next(error); }
});

router.delete('/:npk/:courseCode', requirePermission('grades.edit'), trustedWriteOrigin, async (req, res, next) => {
  const identity = identitySchema.safeParse(req.params);
  if (!identity.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Identitas nilai tidak valid.' } });
  try {
    const result = await pool.request().input('npk', sql.VarChar(50), identity.data.npk)
      .input('courseCode', sql.VarChar(30), identity.data.courseCode)
      .input('isAdmin', sql.Bit, req.user.role !== 'teacher')
      .input('teacher', sql.VarChar(50), req.user.sub)
      .query(`UPDATE p SET score=NULL,grade_feedback=NULL,graded_by=NULL,graded_at=NULL,synced_at=SYSUTCDATETIME()
        FROM dbo.student_progress_snapshots p
        JOIN dbo.courses c ON c.course_code=p.course_code
        WHERE p.student_npk=@npk AND p.course_code=@courseCode
          AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher);
        SELECT @@ROWCOUNT AS affected;`);
    if (!result.recordset[0]?.affected) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Data nilai tidak ditemukan.' } });
    queueStudentGradeSync(identity.data.npk, identity.data.courseCode);
    res.json({ deleted: true });
  } catch (error) { next(error); }
});

router.post('/:npk/:courseCode/notify', requirePermission('grades.edit'), trustedWriteOrigin, async (req, res, next) => {
  const identity = identitySchema.safeParse(req.params);
  const notification = notificationSchema.safeParse(req.body);
  if (!identity.success || !notification.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Lengkapi judul dan pesan notifikasi.' } });
  if (notification.data.sendEmail && !isMailConfigured()) return res.status(503).json({ error: { code: 'EMAIL_UNAVAILABLE', message: 'SMTP belum dikonfigurasi.' } });
  try {
    const recipient = await getActiveStudentRecipient(identity.data.npk);
    if (!recipient) return res.status(404).json({ error: { code: 'STUDENT_NOT_FOUND', message: 'Student aktif tidak ditemukan.' } });
    if (notification.data.sendEmail && !recipient.email) return res.status(422).json({ error: { code: 'EMAIL_MISSING', message: 'Student belum memiliki alamat email.' } });
    const access = await bindIdentity(pool.request(), identity.data.npk, identity.data.courseCode, req.user)
      .query(`SELECT TOP 1 p.score,c.title AS course_title FROM dbo.student_progress_snapshots p
        JOIN dbo.courses c ON c.course_code=p.course_code
        WHERE p.student_npk=@npk AND p.course_code=@courseCode
          AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher)`);
    if (!access.recordset.length) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan atau di luar akses Anda.' } });

    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    let notificationId;
    try {
      const created = await new sql.Request(transaction)
        .input('npk', sql.VarChar(50), identity.data.npk)
        .input('title', sql.NVarChar(180), notification.data.title)
        .input('message', sql.NVarChar(2000), notification.data.message)
        .input('senderNpk', sql.VarChar(50), req.user.sub)
        .input('senderRole', sql.VarChar(20), req.user.role)
        .input('senderName', sql.NVarChar(150), String(req.user.name || req.user.sub).slice(0, 150))
        .input('email', sql.Bit, notification.data.sendEmail)
        .query(`INSERT INTO dbo.lms_notifications(audience_role,recipient_npk,title,message,category,priority,sender_npk,sender_role,sender_name,email_requested)
          OUTPUT INSERTED.notification_id VALUES('student',@npk,@title,@message,'assessment','normal',@senderNpk,@senderRole,@senderName,@email)`);
      notificationId = created.recordset[0].notification_id;
      if (notification.data.sendEmail) {
        await new sql.Request(transaction).input('id', sql.BigInt, notificationId)
          .input('email', sql.NVarChar(254), recipient.email)
          .input('name', sql.NVarChar(150), String(recipient.fullname || recipient.npk).slice(0, 150))
          .query(`INSERT INTO dbo.lms_notification_email_outbox(notification_id,recipient_email,recipient_name) VALUES(@id,@email,@name)`);
      }
      await transaction.commit();
    } catch (error) { await transaction.rollback().catch(() => {}); throw error; }

    publishNotificationEvent({ roles: ['student'], recipientNpk: identity.data.npk, type: 'notification_created' });
    res.status(201).json({ sent: true, emailQueued: notification.data.sendEmail ? 1 : 0, notificationId });
  } catch (error) { next(error); }
});

router.get('/:npk/:courseCode/materials', requirePermission('grades.view'), async (req, res, next) => {
  const identity = identitySchema.safeParse(req.params);
  if (!identity.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Parameter NPK atau kode course tidak valid.' } });
  try {
    const access = await bindIdentity(pool.request(), identity.data.npk, identity.data.courseCode, req.user)
      .query(`SELECT TOP 1 c.course_id, c.course_code, c.title, c.category
        FROM dbo.courses c
        WHERE c.course_code=@courseCode
          AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher)`);
    if (!access.recordset.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan atau di luar akses Anda.' } });
    }

    const studentPool = getStudentManagementPool();
    if (!studentPool) {
      return res.status(503).json({ error: { code: 'STUDENT_DB_UNAVAILABLE', message: 'Database student belum tersedia.' } });
    }

    const [enrollRows] = await studentPool.execute(`
      SELECT e.enrollment_id, e.student_id, e.course_id, e.progress, e.enrollment_status,
        e.opened_at, e.created_at AS enrolled_at, e.completed_at, e.score, e.quiz_score, e.graded_at,
        s.npk, s.fullname, s.department, s.position_name,
        c.course_code, c.title AS course_title, c.category
      FROM course_enrollments e
      JOIN student_accounts s ON s.student_id = e.student_id
      JOIN courses c ON c.course_id = e.course_id
      WHERE s.npk = ? AND c.course_code = ?
      LIMIT 1
    `, [identity.data.npk, identity.data.courseCode]);

    if (!enrollRows.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Data enrollment student pada course ini tidak ditemukan.' } });
    }

    const enrollment = enrollRows[0];
    const [matRows] = await studentPool.execute(`
      SELECT
        cs.session_id,
        cs.title AS session_title,
        cs.sort_order AS session_sort,
        cm.material_id,
        cm.title AS material_title,
        cm.material_type,
        COALESCE(cm.min_read_minutes, 1) AS min_read_minutes,
        cm.sort_order AS material_sort,
        COALESCE(mp.progress_status, 'not_started') AS progress_status,
        COALESCE(mp.reading_seconds, 0) AS reading_seconds,
        COALESCE(mp.opened_at, CASE WHEN mp.progress_status IN ('in_progress', 'completed') THEN COALESCE(mp.last_active_at, mp.updated_at, mp.completed_at) ELSE NULL END) AS opened_at,
        mp.completed_at,
        mp.last_active_at,
        mp.updated_at
      FROM course_sessions cs
      JOIN course_materials cm ON cm.session_id = cs.session_id AND cm.is_active = 1
      LEFT JOIN material_progress mp ON mp.material_id = cm.material_id AND mp.student_id = ?
      WHERE cs.course_id = ? AND cs.status = 'active'
      ORDER BY cs.sort_order ASC, cs.session_id ASC, cm.sort_order ASC, cm.material_id ASC
    `, [enrollment.student_id, enrollment.course_id]);

    const firstMatOpened = matRows.reduce((earliest, m) => {
      if (!m.opened_at) return earliest;
      if (!earliest || new Date(m.opened_at) < new Date(earliest)) return m.opened_at;
      return earliest;
    }, null);

    const summary = {
      totalMaterials: matRows.length,
      completedMaterials: matRows.filter(m => m.progress_status === 'completed').length,
      inProgressMaterials: matRows.filter(m => m.progress_status === 'in_progress').length,
      notStartedMaterials: matRows.filter(m => m.progress_status === 'not_started').length
    };

    res.json({
      enrollment: {
        ...enrollment,
        course_opened_at: enrollment.opened_at || firstMatOpened || null
      },
      materials: matRows,
      summary
    });
  } catch (error) { next(error); }
});

const ANSWER_FILE_REGEX = /^qa_\d+_\d+_[0-9a-f]{16}\.(pdf|png|jpg|jpeg|gif|webp|doc|docx|xls|xlsx|ppt|pptx)$/i;
const ANSWER_MIME_MAP = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
};

router.get('/answer-file/:filename', requirePermission('grades.view'), async (req, res, next) => {
  const filename = String(req.params.filename || '').trim();
  if (!ANSWER_FILE_REGEX.test(filename)) return res.sendStatus(404);
  const candidates = [
    `http://denso-lms-student:8082/uploads/quiz-answers/${encodeURIComponent(filename)}`,
    `http://student:8082/uploads/quiz-answers/${encodeURIComponent(filename)}`,
    `${String(env.STUDENT_APP_URL || '').replace(/\/+$/, '')}/uploads/quiz-answers/${encodeURIComponent(filename)}`,
    `http://denso-lms-student:80/uploads/quiz-answers/${encodeURIComponent(filename)}`,
    `http://student:80/uploads/quiz-answers/${encodeURIComponent(filename)}`
  ].filter(Boolean);
  for (const url of candidates) {
    try {
      const upstream = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!upstream.ok) continue;
      const buf = Buffer.from(await upstream.arrayBuffer());
      const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase();
      res.set({
        'Content-Type': ANSWER_MIME_MAP[ext] || upstream.headers.get('content-type') || 'application/octet-stream',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff'
      });
      return res.send(buf);
    } catch {
      // try next candidate
    }
  }
  return res.status(404).json({ error: { code: 'FILE_NOT_FOUND', message: 'File jawaban student tidak ditemukan.' } });
});

router.get('/:npk/:courseCode/quiz-answers', requirePermission('grades.view'), async (req, res, next) => {
  const identity = identitySchema.safeParse(req.params);
  if (!identity.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Parameter NPK atau kode course tidak valid.' } });
  try {
    const access = await bindIdentity(pool.request(), identity.data.npk, identity.data.courseCode, req.user)
      .query(`SELECT TOP 1 c.course_id, c.course_code, c.title, c.category
        FROM dbo.courses c
        WHERE c.course_code=@courseCode
          AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher)`);
    if (!access.recordset.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan atau di luar akses Anda.' } });
    }
    const studentPool = getStudentManagementPool();
    if (!studentPool) {
      return res.status(503).json({ error: { code: 'STUDENT_DB_UNAVAILABLE', message: 'Database student belum tersedia.' } });
    }

    const [stuRows] = await studentPool.execute(
      'SELECT student_id, npk, fullname, department, position_name FROM student_accounts WHERE npk=? LIMIT 1',
      [identity.data.npk]
    );
    const [courseRows] = await studentPool.execute(
      'SELECT course_id, course_code, title, category FROM courses WHERE course_code=? LIMIT 1',
      [identity.data.courseCode]
    );
    if (!stuRows.length || !courseRows.length) {
      return res.json({ student: stuRows[0] || null, course: access.recordset[0], attempts: [] });
    }

    const student = stuRows[0];
    const mysqlCourse = courseRows[0];
    const [attemptRows] = await studentPool.execute(`
      SELECT a.attempt_id, a.quiz_id, a.score, COALESCE(a.score_released, 0) AS score_released,
        a.released_at, a.released_by, a.correct_count, a.total_questions, a.answers,
        a.question_scores, a.grader_feedback, a.submitted_at,
        q.quiz_type, q.session_id, q.title AS quiz_title, q.passing_score,
        cs.title AS session_title, cs.session_category
      FROM course_quiz_attempts a
      JOIN course_quizzes q ON q.quiz_id = a.quiz_id
      LEFT JOIN course_sessions cs ON cs.course_id = q.course_id AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
      WHERE a.student_id = ? AND q.course_id = ?
      ORDER BY a.submitted_at DESC, a.attempt_id DESC
    `, [student.student_id, mysqlCourse.course_id]);

    const attempts = [];
    for (const att of attemptRows) {
      const [qRows] = await studentPool.execute(
        `SELECT question_id, question_type, question_text, image_path, options, correct_option, answer_key, points, sort_order
         FROM course_quiz_questions WHERE quiz_id=? ORDER BY sort_order ASC, question_id ASC`,
        [att.quiz_id]
      );
      let parsedAnswers = {};
      try {
        parsedAnswers = typeof att.answers === 'string' ? JSON.parse(att.answers) : (att.answers || {});
      } catch {}
      let parsedQuestionScores = {};
      try {
        parsedQuestionScores = typeof att.question_scores === 'string' ? JSON.parse(att.question_scores) : (att.question_scores || {});
      } catch {}

      let totalMaxPoints = 0;
      const questions = qRows.map((q) => {
        const qType = q.question_type || 'pg';
        const maxPts = Number(q.points ?? 10);
        totalMaxPoints += maxPts;
        let opts = [];
        try {
          opts = typeof q.options === 'string' ? JSON.parse(q.options) : (q.options || []);
        } catch {}
        const rawAns = parsedAnswers[String(q.question_id)];
        let studentAnswer = null;
        let isCorrect = null;

        if (qType === 'pg') {
          const selIdx = typeof rawAns === 'object' && rawAns !== null ? Number(rawAns.value) : (rawAns !== undefined && rawAns !== null ? Number(rawAns) : null);
          studentAnswer = {
            type: 'pg',
            selectedIndex: Number.isFinite(selIdx) ? selIdx : null,
            selectedText: Number.isFinite(selIdx) && Array.isArray(opts) ? (opts[selIdx] ?? null) : null
          };
          isCorrect = Number.isFinite(selIdx) ? selIdx === Number(q.correct_option) : false;
        } else if (qType === 'essay') {
          const txt = typeof rawAns === 'object' && rawAns !== null ? String(rawAns.text || '') : String(rawAns || '');
          studentAnswer = { type: 'essay', text: txt };
        } else if (qType === 'file_upload') {
          const fileObj = typeof rawAns === 'object' && rawAns !== null ? rawAns : {};
          const fp = String(fileObj.file_path || '');
          studentAnswer = {
            type: 'file_upload',
            filePath: fp || null,
            originalName: fileObj.original_name || fp || null,
            mimeType: fileObj.mime_type || null,
            size: Number(fileObj.size || 0),
            fileUrl: fp && ANSWER_FILE_REGEX.test(fp) ? `/grades/answer-file/${encodeURIComponent(fp)}` : null
          };
        }

        const hasExplicitSaved = Object.prototype.hasOwnProperty.call(parsedQuestionScores, String(q.question_id))
          && parsedQuestionScores[String(q.question_id)] !== null
          && parsedQuestionScores[String(q.question_id)] !== '';
        const savedQScore = hasExplicitSaved ? Number(parsedQuestionScores[String(q.question_id)]) : null;
        const awardedScore = hasExplicitSaved
          ? savedQScore
          : (qType === 'pg' ? (isCorrect ? maxPts : 0) : null);
        if (qType !== 'pg' && hasExplicitSaved) {
          isCorrect = savedQScore > 0;
        }

        return {
          question_id: q.question_id,
          question_type: qType,
          question_text: q.question_text,
          image_path: q.image_path || null,
          options: Array.isArray(opts) ? opts : [],
          correct_option: Number(q.correct_option ?? 0),
          answer_key: q.answer_key || null,
          points: maxPts,
          awarded_score: awardedScore,
          student_answer: studentAnswer,
          is_correct: isCorrect
        };
      });

      attempts.push({
        attempt_id: att.attempt_id,
        quiz_id: att.quiz_id,
        quiz_type: att.quiz_type || 'post_test',
        session_id: Number(att.session_id || 0),
        session_title: att.session_title || null,
        session_category: att.session_category || null,
        quiz_title: att.quiz_title,
        passing_score: Number(att.passing_score ?? 75),
        score: Number(att.score ?? 0),
        score_released: Boolean(Number(att.score_released || 0)),
        released_at: att.released_at || null,
        released_by: att.released_by || null,
        grader_feedback: att.grader_feedback || null,
        total_max_points: Number(totalMaxPoints.toFixed(2)),
        correct_count: Number(att.correct_count ?? 0),
        total_questions: Number(att.total_questions ?? questions.length),
        submitted_at: att.submitted_at,
        has_manual_questions: questions.some((q) => q.question_type !== 'pg'),
        questions
      });
    }

    res.json({ student, course: mysqlCourse, attempts });
  } catch (error) { next(error); }
});

async function notifyStudentGradePublished({ studentNpk, courseTitle, courseCode, attemptsSummary, actor }) {
  const lines = (attemptsSummary || []).map((item) => {
    const label = item.session_category === 'pretest'
      ? 'Pretest'
      : (item.quiz_type === 'module_quiz' ? 'Quiz Modul' : 'Post Test');
    const statusText = Number(item.score) >= Number(item.passing_score ?? 75) ? 'Lulus KKM' : 'Belum Mencapai KKM';
    return `• ${label} (${item.quiz_title}): ${Number(item.score).toFixed(2)} / 100 (${statusText})`;
  });
  const title = `Nilai Course Telah Dipublikasi: ${courseTitle}`.slice(0, 180);
  const message = [
    `Halo, nilai evaluasi Anda pada course "${courseTitle}" (${courseCode}) telah dikoreksi dan dipublikasikan oleh ${actor.name || actor.sub}.`,
    lines.length ? '\nRincian Nilai:\n' + lines.join('\n') : '',
    '\nSilakan buka menu Detail Riwayat / Nilai untuk melihat rincian lengkap skor Pretest, Quiz Modul, dan Post Test Anda.'
  ].filter(Boolean).join('\n').slice(0, 2000);

  await pool.request()
    .input('npk', sql.VarChar(50), studentNpk)
    .input('title', sql.NVarChar(180), title)
    .input('message', sql.NVarChar(2000), message)
    .input('senderNpk', sql.VarChar(50), actor.sub)
    .input('senderRole', sql.VarChar(20), actor.role)
    .input('senderName', sql.NVarChar(150), String(actor.name || actor.sub).slice(0, 150))
    .query(`INSERT INTO dbo.lms_notifications(audience_role,recipient_npk,title,message,category,priority,sender_npk,sender_role,sender_name,email_requested,show_popup)
      VALUES('student',@npk,@title,@message,'assessment','important',@senderNpk,@senderRole,@senderName,0,1)`);

  publishNotificationEvent({ roles: ['student'], recipientNpk: studentNpk, type: 'notification_created' });
}

router.post('/release', requirePermission('grades.edit'), trustedWriteOrigin, async (req, res, next) => {
  const parsed = releaseSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih course dan target student yang valid.' } });
  }
  const { courseScope, courseCode, courseCodes, mode, studentNpks, attemptId } = parsed.data;
  const requestedCodes = Array.from(
    new Set([
      ...(courseCode ? [courseCode] : []),
      ...(Array.isArray(courseCodes) ? courseCodes : [])
    ])
  );
  if (courseScope !== 'all_courses' && requestedCodes.length === 0) {
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih minimal satu course atau pilih mode Semua Course.' } });
  }
  if (mode === 'selected' && (!studentNpks || studentNpks.length === 0) && !attemptId) {
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih minimal satu student untuk publikasi nilai.' } });
  }
  try {
    const accessRes = await pool.request()
      .input('isAdmin', sql.Bit, req.user.role !== 'teacher')
      .input('teacher', sql.VarChar(50), req.user.sub)
      .query(`SELECT c.course_id, c.course_code, c.title
        FROM dbo.courses c
        WHERE c.status='active' AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher)`);
    const accessibleMap = new Map(accessRes.recordset.map(c => [c.course_code, c]));
    const targetCourses = courseScope === 'all_courses'
      ? Array.from(accessibleMap.values())
      : requestedCodes.map(code => accessibleMap.get(code)).filter(Boolean);

    if (!targetCourses.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan atau di luar akses Anda.' } });
    }
    const targetCourseCodes = targetCourses.map(c => c.course_code);
    const courseTitleMap = new Map(targetCourses.map(c => [c.course_code, c.title || c.course_code]));
    const studentPool = getStudentManagementPool();
    if (!studentPool) {
      return res.status(503).json({ error: { code: 'STUDENT_DB_UNAVAILABLE', message: 'Database student belum tersedia.' } });
    }

    const coursePlaceholders = targetCourseCodes.map(() => '?').join(',');
    const params = [...targetCourseCodes];
    let filterSql = ' AND COALESCE(e.progress, 0) >= 100';
    if (attemptId) {
      filterSql += ' AND a.attempt_id = ?';
      params.push(attemptId);
    } else if (mode === 'selected' && studentNpks.length > 0) {
      const ph = studentNpks.map(() => '?').join(',');
      filterSql += ` AND s.npk IN (${ph})`;
      params.push(...studentNpks);
    }
    // Wajib seluruh evaluasi aktif (Pretest, Quiz Modul, Post Test) pada course sudah dikerjakan oleh student
    filterSql += ` AND (
      SELECT COUNT(DISTINCT q2.quiz_id)
      FROM course_quizzes q2
      WHERE q2.course_id = q.course_id AND q2.status <> 'inactive'
        AND EXISTS (SELECT 1 FROM course_quiz_questions qq2 WHERE qq2.quiz_id = q2.quiz_id)
    ) > 0 AND (
      SELECT COUNT(DISTINCT a2.quiz_id)
      FROM course_quiz_attempts a2
      JOIN course_quizzes q3 ON q3.quiz_id = a2.quiz_id
      WHERE a2.student_id = a.student_id AND q3.course_id = q.course_id AND q3.status <> 'inactive'
        AND EXISTS (SELECT 1 FROM course_quiz_questions qq3 WHERE qq3.quiz_id = q3.quiz_id)
    ) >= (
      SELECT COUNT(DISTINCT q4.quiz_id)
      FROM course_quizzes q4
      WHERE q4.course_id = q.course_id AND q4.status <> 'inactive'
        AND EXISTS (SELECT 1 FROM course_quiz_questions qq4 WHERE qq4.quiz_id = q4.quiz_id)
    )`;

    const [rows] = await studentPool.execute(`
      SELECT a.attempt_id, a.student_id, a.score, a.grader_feedback, COALESCE(a.score_released, 0) AS score_released,
        s.npk AS student_npk, c.course_code, q.course_id, q.quiz_type, q.session_id, q.title AS quiz_title, q.passing_score,
        cs.session_category
      FROM course_quiz_attempts a
      JOIN course_quizzes q ON q.quiz_id = a.quiz_id
      JOIN courses c ON c.course_id = q.course_id
      JOIN student_accounts s ON s.student_id = a.student_id
      JOIN course_enrollments e ON e.student_id = a.student_id AND e.course_id = q.course_id
      LEFT JOIN course_sessions cs ON cs.course_id = q.course_id AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
      WHERE c.course_code IN (${coursePlaceholders}) ${filterSql}
      ORDER BY a.attempt_id ASC
    `, params);

    if (!rows.length) {
      return res.status(404).json({
        error: {
          code: 'NO_ATTEMPTS',
          message: 'Belum ada student yang memenuhi syarat publikasi nilai (progres materi 100% dan seluruh evaluasi Pretest/Quiz/Post Test sudah dikerjakan).'
        }
      });
    }

    const attemptIds = rows.map(r => r.attempt_id);
    const idPlaceholders = attemptIds.map(() => '?').join(',');
    await studentPool.execute(
      `UPDATE course_quiz_attempts
       SET score_released = 1, released_at = COALESCE(released_at, UTC_TIMESTAMP()), released_by = ?
       WHERE attempt_id IN (${idPlaceholders})`,
      [req.user.sub, ...attemptIds]
    );

    // Group by (student_npk, course_code) so each student gets enrollment sync + 1 clean notification per course
    const byStudentCourse = new Map();
    const uniqueStudents = new Set();
    const uniqueCourses = new Set();
    for (const r of rows) {
      uniqueStudents.add(r.student_npk);
      uniqueCourses.add(r.course_code);
      const key = `${r.student_npk}::${r.course_code}`;
      if (!byStudentCourse.has(key)) byStudentCourse.set(key, []);
      byStudentCourse.get(key).push(r);
    }

    for (const [, stuAttempts] of byStudentCourse.entries()) {
      const npk = stuAttempts[0].student_npk;
      const cCode = stuAttempts[0].course_code;
      const cTitle = courseTitleMap.get(cCode) || cCode;
      const postTest = stuAttempts.find(a => a.quiz_type === 'post_test' || Number(a.session_id || 0) === 0);
      if (postTest) {
        const ptScore = Number(postTest.score ?? 0);
        const passed = ptScore >= Number(postTest.passing_score ?? 75);
        if (passed) {
          await studentPool.execute(
            `UPDATE course_enrollments
             SET quiz_score=?, score=?, grade_feedback=COALESCE(?, grade_feedback),
                 graded_at=UTC_TIMESTAMP(), enrollment_status='completed', progress=100,
                 completed_at=COALESCE(completed_at, UTC_TIMESTAMP())
             WHERE student_id=? AND course_id=?`,
            [ptScore, ptScore, postTest.grader_feedback || null, postTest.student_id, postTest.course_id]
          );
        } else {
          await studentPool.execute(
            `UPDATE course_enrollments
             SET quiz_score=?, score=?, grade_feedback=COALESCE(?, grade_feedback), graded_at=UTC_TIMESTAMP()
             WHERE student_id=? AND course_id=?`,
            [ptScore, ptScore, postTest.grader_feedback || null, postTest.student_id, postTest.course_id]
          );
        }
        await pool.request()
          .input('npk', sql.VarChar(50), npk)
          .input('courseCode', sql.VarChar(30), cCode)
          .input('score', sql.Decimal(5, 2), ptScore)
          .input('feedback', sql.NVarChar(1000), postTest.grader_feedback || null)
          .input('by', sql.VarChar(50), req.user.sub)
          .input('passed', sql.Bit, passed ? 1 : 0)
          .query(`UPDATE dbo.student_progress_snapshots
            SET quiz_score=@score, score=@score, grade_feedback=COALESCE(@feedback, grade_feedback),
                graded_by=@by, graded_at=SYSUTCDATETIME(), synced_at=SYSUTCDATETIME(),
                enrollment_status=CASE WHEN @passed=1 THEN 'completed' ELSE enrollment_status END,
                progress=CASE WHEN @passed=1 THEN 100 ELSE progress END
            WHERE student_npk=@npk AND course_code=@courseCode`);
      }

      const [allReleased] = await studentPool.execute(`
        SELECT a.score, q.quiz_type, q.session_id, q.title AS quiz_title, q.passing_score, cs.session_category
        FROM course_quiz_attempts a
        JOIN course_quizzes q ON q.quiz_id = a.quiz_id
        JOIN courses c ON c.course_id = q.course_id
        JOIN student_accounts s ON s.student_id = a.student_id
        LEFT JOIN course_sessions cs ON cs.course_id = q.course_id AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
        WHERE s.npk = ? AND c.course_code = ? AND COALESCE(a.score_released, 0) = 1
        ORDER BY FIELD(COALESCE(cs.session_category, IF(q.quiz_type='post_test','posttest','modul')), 'pretest', 'modul', 'module', 'posttest'), a.attempt_id ASC
      `, [npk, cCode]);

      await notifyStudentGradePublished({
        studentNpk: npk,
        courseTitle: cTitle,
        courseCode: cCode,
        attemptsSummary: allReleased.length ? allReleased : stuAttempts,
        actor: req.user
      }).catch((err) => console.error('Grade release notification failed:', err.message));
    }

    res.json({
      released: true,
      releasedAttempts: attemptIds.length,
      releasedStudents: uniqueStudents.size,
      releasedCourses: uniqueCourses.size
    });
  } catch (error) { next(error); }
});

router.patch('/:npk/:courseCode/quiz-attempts/:attemptId', requirePermission('grades.edit'), trustedWriteOrigin, async (req, res, next) => {
  const identity = identitySchema.safeParse(req.params);
  const attemptId = z.coerce.number().int().positive().safeParse(req.params.attemptId);
  const input = gradeSchema.safeParse(req.body);
  if (!identity.success || !attemptId.success || !input.success) {
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Nilai harus antara 0 dan 100.' } });
  }
  try {
    const access = await bindIdentity(pool.request(), identity.data.npk, identity.data.courseCode, req.user)
      .query(`SELECT TOP 1 c.course_id, c.course_code, c.title FROM dbo.courses c
        WHERE c.course_code=@courseCode AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher)`);
    if (!access.recordset.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan atau di luar akses Anda.' } });
    }
    const courseTitle = access.recordset[0].title || identity.data.courseCode;
    const studentPool = getStudentManagementPool();
    if (!studentPool) {
      return res.status(503).json({ error: { code: 'STUDENT_DB_UNAVAILABLE', message: 'Database student belum tersedia.' } });
    }

    const [attRows] = await studentPool.execute(`
      SELECT a.attempt_id, a.quiz_id, a.student_id, COALESCE(a.score_released, 0) AS score_released,
        q.course_id, q.quiz_type, q.session_id, q.title AS quiz_title, q.passing_score,
        cs.session_category
      FROM course_quiz_attempts a
      JOIN course_quizzes q ON q.quiz_id = a.quiz_id
      JOIN student_accounts s ON s.student_id = a.student_id
      JOIN courses c ON c.course_id = q.course_id
      LEFT JOIN course_sessions cs ON cs.course_id = q.course_id AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
      WHERE a.attempt_id = ? AND s.npk = ? AND c.course_code = ?
      LIMIT 1
    `, [attemptId.data, identity.data.npk, identity.data.courseCode]);
    if (!attRows.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Percobaan quiz tidak ditemukan.' } });
    }
    const att = attRows[0];
    const shouldRelease = Boolean(input.data.releaseScore);
    let finalScore = Number(input.data.score ?? 0);
    let qScoresMap = input.data.questionScores ? { ...input.data.questionScores } : null;

    if (input.data.questionResults && Object.keys(input.data.questionResults).length > 0) {
      const [qRows] = await studentPool.execute(
        'SELECT question_id, points FROM course_quiz_questions WHERE quiz_id = ?',
        [att.quiz_id]
      );
      qScoresMap = {};
      let computedSum = 0;
      for (const qRow of qRows) {
        const qKey = String(qRow.question_id);
        if (Object.prototype.hasOwnProperty.call(input.data.questionResults, qKey)) {
          const ok = Boolean(input.data.questionResults[qKey]);
          const pts = ok ? Number(qRow.points ?? 0) : 0;
          qScoresMap[qKey] = Number(pts.toFixed(2));
          computedSum += pts;
        }
      }
      finalScore = Math.min(100, Number(computedSum.toFixed(2)));
    }
    const qScoresJson = qScoresMap ? JSON.stringify(qScoresMap) : null;

    if (shouldRelease) {
      await studentPool.execute(
        `UPDATE course_quiz_attempts
         SET score=?, question_scores=COALESCE(?, question_scores), grader_feedback=?,
             score_released=1, released_at=COALESCE(released_at, UTC_TIMESTAMP()), released_by=?
         WHERE attempt_id=?`,
        [finalScore, qScoresJson, input.data.feedback || null, req.user.sub, att.attempt_id]
      );
    } else {
      await studentPool.execute(
        `UPDATE course_quiz_attempts
         SET score=?, question_scores=COALESCE(?, question_scores), grader_feedback=?
         WHERE attempt_id=?`,
        [finalScore, qScoresJson, input.data.feedback || null, att.attempt_id]
      );
    }

    const isPostTest = att.quiz_type === 'post_test' || Number(att.session_id || 0) === 0;
    const isNowReleased = shouldRelease || Boolean(Number(att.score_released || 0));
    if (isPostTest && isNowReleased) {
      const passed = finalScore >= Number(att.passing_score ?? 75);
      if (passed) {
        await studentPool.execute(
          `UPDATE course_enrollments SET quiz_score=?, score=?, grade_feedback=COALESCE(?, grade_feedback),
             graded_at=UTC_TIMESTAMP(), enrollment_status='completed', progress=100, completed_at=COALESCE(completed_at, UTC_TIMESTAMP())
           WHERE student_id=? AND course_id=?`,
          [finalScore, finalScore, input.data.feedback || null, att.student_id, att.course_id]
        );
      } else {
        await studentPool.execute(
          `UPDATE course_enrollments SET quiz_score=?, score=?, grade_feedback=COALESCE(?, grade_feedback), graded_at=UTC_TIMESTAMP()
           WHERE student_id=? AND course_id=?`,
          [finalScore, finalScore, input.data.feedback || null, att.student_id, att.course_id]
        );
      }
      await pool.request()
        .input('npk', sql.VarChar(50), identity.data.npk)
        .input('courseCode', sql.VarChar(30), identity.data.courseCode)
        .input('score', sql.Decimal(5, 2), finalScore)
        .input('feedback', sql.NVarChar(1000), input.data.feedback || null)
        .input('by', sql.VarChar(50), req.user.sub)
        .input('passed', sql.Bit, passed ? 1 : 0)
        .query(`UPDATE dbo.student_progress_snapshots
          SET quiz_score=@score, score=@score, grade_feedback=COALESCE(@feedback, grade_feedback),
              graded_by=@by, graded_at=SYSUTCDATETIME(), synced_at=SYSUTCDATETIME(),
              enrollment_status=CASE WHEN @passed=1 THEN 'completed' ELSE enrollment_status END,
              progress=CASE WHEN @passed=1 THEN 100 ELSE progress END
          WHERE student_npk=@npk AND course_code=@courseCode`);
    } else if (!isPostTest && isNowReleased) {
      await pool.request()
        .input('npk', sql.VarChar(50), identity.data.npk)
        .input('courseCode', sql.VarChar(30), identity.data.courseCode)
        .input('score', sql.Decimal(5, 2), finalScore)
        .input('feedback', sql.NVarChar(1000), input.data.feedback || null)
        .input('by', sql.VarChar(50), req.user.sub)
        .query(`UPDATE dbo.student_progress_snapshots
          SET score=@score, grade_feedback=COALESCE(@feedback, grade_feedback),
              graded_by=@by, graded_at=SYSUTCDATETIME(), synced_at=SYSUTCDATETIME()
          WHERE student_npk=@npk AND course_code=@courseCode`);
    }

    if (shouldRelease) {
      const [allReleased] = await studentPool.execute(`
        SELECT a.score, q.quiz_type, q.session_id, q.title AS quiz_title, q.passing_score, cs.session_category
        FROM course_quiz_attempts a
        JOIN course_quizzes q ON q.quiz_id = a.quiz_id
        JOIN courses c ON c.course_id = q.course_id
        JOIN student_accounts s ON s.student_id = a.student_id
        LEFT JOIN course_sessions cs ON cs.course_id = q.course_id AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
        WHERE s.npk = ? AND c.course_code = ? AND COALESCE(a.score_released, 0) = 1
        ORDER BY FIELD(COALESCE(cs.session_category, IF(q.quiz_type='post_test','posttest','modul')), 'pretest', 'modul', 'module', 'posttest'), a.attempt_id ASC
      `, [identity.data.npk, identity.data.courseCode]);

      await notifyStudentGradePublished({
        studentNpk: identity.data.npk,
        courseTitle,
        courseCode: identity.data.courseCode,
        attemptsSummary: allReleased.length ? allReleased : [{ ...att, score: finalScore }],
        actor: req.user
      }).catch((err) => console.error('Grade release notification failed:', err.message));
    }

    res.json({ updated: true, score: finalScore, attemptId: att.attempt_id, released: shouldRelease });
  } catch (error) { next(error); }
});

module.exports = router;
