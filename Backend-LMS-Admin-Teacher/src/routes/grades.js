const crypto = require('node:crypto');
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
  attemptId: z.coerce.number().int().positive().optional(),
  forceResend: z.boolean().optional().default(false)
}).strict();
const bulkStudentReleaseSchema = z.object({
  attemptIds: z.array(z.coerce.number().int().positive()).min(1).max(200),
  feedback: z.string().trim().max(1000).optional().default(''),
  forceResend: z.boolean().optional().default(false)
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
    let courseInvalidWeightMap = new Map();
    let enrollmentTimeMap = new Map();
    let attemptReleaseMap = new Map();
    let ungradedManualMap = new Map();
    let pendingOverallMap = new Map();
    let distinctAttemptedQuizMap = new Map();
    const studentPool = getStudentManagementPool();
    if (studentPool && result.recordset.length) {
      try {
        const [stuRows] = await studentPool.query('SELECT npk,fullname,department,position_name,avatar_path FROM student_accounts');
        studentMap = new Map(stuRows.map(s => [s.npk, s]));
        const [quizRows] = await studentPool.query('SELECT c.course_code,q.passing_score FROM course_quizzes q JOIN courses c ON c.course_id=q.course_id');
        passingMap = new Map(quizRows.map(q => [q.course_code, Number(q.passing_score ?? 75)]));
        const [quizWeightRows] = await studentPool.query(`
          SELECT q.quiz_id, c.course_code, COUNT(qq.question_id) AS q_count, COALESCE(SUM(qq.points), 0) AS total_points
          FROM course_quizzes q
          JOIN courses c ON c.course_id = q.course_id
          LEFT JOIN course_quiz_questions qq ON qq.quiz_id = q.quiz_id
          WHERE q.status <> 'inactive'
          GROUP BY q.quiz_id, c.course_code
          HAVING q_count > 0
        `);
        for (const qr of quizWeightRows) {
          courseQuizCountMap.set(qr.course_code, (courseQuizCountMap.get(qr.course_code) || 0) + 1);
          if (Math.abs(Number(qr.total_points || 0) - 100) > 0.01) {
            courseInvalidWeightMap.set(qr.course_code, (courseInvalidWeightMap.get(qr.course_code) || 0) + 1);
          }
        }
        const [manualQRows] = await studentPool.query(`
          SELECT quiz_id, question_id
          FROM course_quiz_questions
          WHERE question_type <> 'pg'
        `);
        const manualIdsByQuiz = new Map();
        for (const mq of manualQRows) {
          if (!manualIdsByQuiz.has(mq.quiz_id)) manualIdsByQuiz.set(mq.quiz_id, []);
          manualIdsByQuiz.get(mq.quiz_id).push(String(mq.question_id));
        }
        const [attDetailRows] = await studentPool.query(`
          SELECT s.npk, c.course_code, a.quiz_id, q.status AS quiz_status, a.question_scores,
            COALESCE(a.score_released, 0) AS score_released
          FROM course_quiz_attempts a
          JOIN course_quizzes q ON q.quiz_id = a.quiz_id
          JOIN courses c ON c.course_id = q.course_id
          JOIN student_accounts s ON s.student_id = a.student_id
        `);
        for (const ad of attDetailRows) {
          const mapKey = `${ad.npk}::${ad.course_code}`;
          if (ad.quiz_status !== 'inactive') {
            if (!distinctAttemptedQuizMap.has(mapKey)) distinctAttemptedQuizMap.set(mapKey, new Set());
            distinctAttemptedQuizMap.get(mapKey).add(ad.quiz_id);
          }
          const manualIds = manualIdsByQuiz.get(ad.quiz_id) || [];
          let ungradedInAtt = 0;
          if (manualIds.length) {
            let parsedScores = {};
            try {
              parsedScores = typeof ad.question_scores === 'string'
                ? JSON.parse(ad.question_scores)
                : (ad.question_scores || {});
            } catch {
              parsedScores = {};
            }
            for (const qId of manualIds) {
              const hasVal = parsedScores && Object.prototype.hasOwnProperty.call(parsedScores, qId)
                && parsedScores[qId] !== null && parsedScores[qId] !== '';
              if (!hasVal) ungradedInAtt += 1;
            }
            if (ungradedInAtt > 0) {
              ungradedManualMap.set(mapKey, (ungradedManualMap.get(mapKey) || 0) + ungradedInAtt);
            }
          }
          if (Number(ad.score_released || 0) === 0 || ungradedInAtt > 0) {
            pendingOverallMap.set(mapKey, (pendingOverallMap.get(mapKey) || 0) + 1);
          }
        }
        const [attSummaryRows] = await studentPool.query(`
          SELECT s.npk, c.course_code,
            COUNT(a.attempt_id) AS total_attempts,
            SUM(CASE WHEN COALESCE(a.score_released, 0) = 1 THEN 1 ELSE 0 END) AS released_attempts,
            SUM(CASE WHEN COALESCE(a.score_released, 0) = 0 THEN 1 ELSE 0 END) AS pending_release_attempts,
            SUM(CASE WHEN COALESCE(a.is_auto_submit, 0) = 1 THEN 1 ELSE 0 END) AS auto_submit_count,
            MAX(COALESCE(a.violation_count, 0)) AS max_violation_count,
            SUM(COALESCE(a.correct_count, 0)) AS total_correct_answers,
            SUM(COALESCE(a.total_questions, 0)) AS total_attempt_questions,
            ROUND(AVG(CASE WHEN COALESCE(a.score_released, 0) = 1 THEN a.score ELSE NULL END), 2) AS avg_released_score,
            ROUND(AVG(a.score), 2) AS avg_raw_score,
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
            auto_submit_count: Number(r.auto_submit_count || 0),
            max_violation_count: Number(r.max_violation_count || 0),
            total_correct_answers: Number(r.total_correct_answers || 0),
            total_attempt_questions: Number(r.total_attempt_questions || 0),
            avg_released_score: r.avg_released_score !== null && r.avg_released_score !== undefined ? Number(r.avg_released_score) : null,
            avg_raw_score: r.avg_raw_score !== null && r.avg_raw_score !== undefined ? Number(r.avg_raw_score) : null,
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

      const rowKey = `${row.student_npk}::${row.course_code}`;
      const totalCourseQuizzes = courseQuizCountMap.get(row.course_code) || 0;
      const distinctAttemptedQuizzes = distinctAttemptedQuizMap.get(rowKey)?.size || 0;
      const invalidWeightQuizCount = courseInvalidWeightMap.get(row.course_code) || 0;
      const ungradedManualCount = ungradedManualMap.get(rowKey) || 0;
      const pendingOverallCount = pendingOverallMap.get(rowKey) || 0;
      const readyForRelease = Number(row.progress || 0) >= 100 && totalCourseQuizzes > 0 && distinctAttemptedQuizzes >= totalCourseQuizzes;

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
        distinct_attempted_quizzes: distinctAttemptedQuizzes,
        invalid_weight_quiz_count: invalidWeightQuizCount,
        ungraded_manual_count: ungradedManualCount,
        pending_overall_count: pendingOverallCount,
        total_attempts: relInfo.total_attempts,
        released_attempts: relInfo.released_attempts,
        pending_release_attempts: relInfo.pending_release_attempts,
        auto_submit_count: relInfo.auto_submit_count || 0,
        max_violation_count: relInfo.max_violation_count || 0,
        total_correct_answers: relInfo.total_correct_answers || 0,
        total_attempt_questions: relInfo.total_attempt_questions || 0,
        avg_released_score: relInfo.avg_released_score ?? null,
        avg_raw_score: relInfo.avg_raw_score ?? null,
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
  if (req.user?.role === 'teacher') {
    const match = filename.match(/^qa_(\d+)_(\d+)_/i);
    const questionId = match ? Number(match[2]) : 0;
    const mPool = getStudentManagementPool();
    if (!mPool || !questionId) return res.sendStatus(403);
    const [qRows] = await mPool.execute(
      'SELECT c.course_code FROM course_quiz_questions q JOIN course_quizzes qz ON qz.quiz_id = q.quiz_id JOIN courses c ON c.course_id = qz.course_id WHERE q.question_id = ? LIMIT 1',
      [questionId]
    );
    const courseCode = qRows[0]?.course_code;
    if (!courseCode) return res.sendStatus(404);
    const owns = await pool.request()
      .input('code', sql.VarChar(30), String(courseCode))
      .input('teacher', sql.VarChar(50), String(req.user.sub || ''))
      .query('SELECT TOP 1 1 AS ok FROM dbo.courses WHERE course_code=@code AND (created_by=@teacher OR assigned_trainer_npk=@teacher)');
    if (!owns.recordset[0]) return res.sendStatus(403);
  }
  const proxySig = crypto.createHmac('sha256', String(env.JWT_SECRET || '')).update(`answer-file:${filename}`).digest('hex');
  const candidates = [
    `http://denso-lms-student:8082/uploads/quiz-answers/${encodeURIComponent(filename)}`,
    `http://student:8082/uploads/quiz-answers/${encodeURIComponent(filename)}`,
    `${String(env.STUDENT_APP_URL || '').replace(/\/+$/, '')}/uploads/quiz-answers/${encodeURIComponent(filename)}`,
    `http://denso-lms-student:80/uploads/quiz-answers/${encodeURIComponent(filename)}`,
    `http://student:80/uploads/quiz-answers/${encodeURIComponent(filename)}`
  ].filter(Boolean);
  for (const url of candidates) {
    try {
      const upstream = await fetch(url, {
        headers: { 'X-Internal-Proxy-Key': proxySig },
        signal: AbortSignal.timeout(8000)
      });
      if (!upstream.ok) continue;
      const buf = Buffer.from(await upstream.arrayBuffer());
      const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase();
      res.set({
        'Content-Type': ANSWER_MIME_MAP[ext] || upstream.headers.get('content-type') || 'application/octet-stream',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Cache-Control': 'private, max-age=31536000, immutable',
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
        a.released_at, a.released_by, a.correct_count, a.total_questions,
        COALESCE(a.is_auto_submit, 0) AS is_auto_submit, COALESCE(a.violation_count, 0) AS violation_count,
        a.answers, a.question_scores, a.grader_feedback, a.submitted_at,
        q.quiz_type, q.session_id, q.title AS quiz_title, q.passing_score, COALESCE(q.max_tab_violations, 3) AS max_tab_violations,
        cs.title AS session_title, cs.session_category,
        (SELECT sess.violation_logs FROM course_quiz_attempt_sessions sess
         WHERE sess.quiz_id = a.quiz_id AND sess.student_id = a.student_id
         ORDER BY sess.started_at DESC LIMIT 1) AS session_violation_logs,
        (SELECT sess.violation_count FROM course_quiz_attempt_sessions sess
         WHERE sess.quiz_id = a.quiz_id AND sess.student_id = a.student_id
         ORDER BY sess.started_at DESC LIMIT 1) AS session_violation_count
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
          const rawVal = typeof rawAns === 'object' && rawAns !== null ? rawAns.value : rawAns;
          const hasSelection = rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== '';
          const parsedNum = hasSelection ? Number(rawVal) : NaN;
          const selIdx = Number.isInteger(parsedNum) && parsedNum >= 0 ? parsedNum : null;
          studentAnswer = {
            type: 'pg',
            selectedIndex: selIdx,
            selectedText: selIdx !== null && Array.isArray(opts) ? (opts[selIdx] ?? null) : null
          };
          isCorrect = selIdx !== null ? selIdx === Number(q.correct_option) : false;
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

      let parsedViolationLogs = [];
      try {
        parsedViolationLogs = typeof att.session_violation_logs === 'string'
          ? JSON.parse(att.session_violation_logs)
          : (att.session_violation_logs || []);
        if (!Array.isArray(parsedViolationLogs)) parsedViolationLogs = [];
      } catch {
        parsedViolationLogs = [];
      }
      const effViolCount = Math.max(Number(att.violation_count || 0), Number(att.session_violation_count || 0));
      const isAutoSub = Boolean(Number(att.is_auto_submit || 0)) || effViolCount > Number(att.max_tab_violations ?? 3);

      attempts.push({
        attempt_id: att.attempt_id,
        quiz_id: att.quiz_id,
        quiz_type: att.quiz_type || 'post_test',
        session_id: Number(att.session_id || 0),
        session_title: att.session_title || null,
        session_category: att.session_category || null,
        quiz_title: att.quiz_title,
        passing_score: Number(att.passing_score ?? 75),
        max_tab_violations: Number(att.max_tab_violations ?? 3),
        score: Number(att.score ?? 0),
        score_released: Boolean(Number(att.score_released || 0)),
        released_at: att.released_at || null,
        released_by: att.released_by || null,
        grader_feedback: att.grader_feedback || null,
        total_max_points: Number(totalMaxPoints.toFixed(2)),
        correct_count: Number(att.correct_count ?? 0),
        total_questions: Number(att.total_questions ?? questions.length),
        is_auto_submit: isAutoSub,
        violation_count: effViolCount,
        violation_logs: parsedViolationLogs,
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
  const { courseScope, courseCode, courseCodes, mode, studentNpks, attemptId, forceResend } = parsed.data;
  const requestedCodes = Array.from(
    new Set([
      ...(courseCode ? [courseCode] : []),
      ...(Array.isArray(courseCodes) ? courseCodes : [])
    ])
  );
  if (courseScope !== 'all_courses' && requestedCodes.length === 0) {
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih minimal satu course atau pilih mode Semua Course.' } });
  }
  const cleanStudentNpks = Array.from(new Set((Array.isArray(studentNpks) ? studentNpks : []).map(s => String(s).trim()).filter(Boolean)));
  if (mode === 'selected' && cleanStudentNpks.length === 0 && !attemptId) {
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
    if (courseScope !== 'all_courses') {
      const unauthorizedCodes = requestedCodes.filter(code => !accessibleMap.has(code));
      if (unauthorizedCodes.length > 0) {
        return res.status(404).json({
          error: {
            code: 'NOT_FOUND',
            message: `Course ${unauthorizedCodes.join(', ')} tidak ditemukan atau di luar akses Anda.`
          }
        });
      }
    }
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
    } else if (mode === 'selected' && cleanStudentNpks.length > 0) {
      const ph = cleanStudentNpks.map(() => '?').join(',');
      filterSql += ` AND s.npk IN (${ph})`;
      params.push(...cleanStudentNpks);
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
      SELECT a.attempt_id, a.quiz_id, a.student_id, a.score, a.grader_feedback, a.question_scores,
        COALESCE(a.score_released, 0) AS score_released,
        s.npk AS student_npk, s.fullname AS student_name, c.course_code, q.course_id, q.quiz_type,
        q.session_id, q.title AS quiz_title, q.passing_score, cs.session_category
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

    // Validasi 1: Setiap evaluasi aktif pada course target harus memiliki total bobot soal = 100 poin
    const matchedCourseCodes = Array.from(new Set(rows.map(r => r.course_code)));
    const matchedCoursePh = matchedCourseCodes.map(() => '?').join(',');
    const [quizWeightChecks] = await studentPool.execute(`
      SELECT q.quiz_id, c.course_code, q.title AS quiz_title,
        COUNT(qq.question_id) AS q_count, COALESCE(SUM(qq.points), 0) AS total_points
      FROM course_quizzes q
      JOIN courses c ON c.course_id = q.course_id
      LEFT JOIN course_quiz_questions qq ON qq.quiz_id = q.quiz_id
      WHERE c.course_code IN (${matchedCoursePh}) AND q.status <> 'inactive'
      GROUP BY q.quiz_id, c.course_code, q.title
      HAVING q_count > 0
    `, matchedCourseCodes);
    const invalidWeightList = quizWeightChecks.filter(q => Math.abs(Number(q.total_points || 0) - 100) > 0.01);
    if (invalidWeightList.length > 0) {
      const sample = invalidWeightList.slice(0, 3).map(q => `${q.course_code} — ${q.quiz_title} (${Number(q.total_points || 0)} poin)`).join('; ');
      return res.status(422).json({
        error: {
          code: 'INVALID_QUIZ_TOTAL_POINTS',
          message: `Publikasi dibatalkan: total bobot soal evaluasi harus tepat 100 poin (${sample}).`
        }
      });
    }

    // Validasi 2: Semua soal manual (Essay / Upload File) pada evaluasi target wajib sudah dikoreksi (Benar / Salah)
    const matchedQuizIds = Array.from(new Set(rows.map(r => r.quiz_id)));
    const quizIdPh = matchedQuizIds.map(() => '?').join(',');
    const [manualQList] = await studentPool.execute(`
      SELECT quiz_id, question_id
      FROM course_quiz_questions
      WHERE quiz_id IN (${quizIdPh}) AND question_type <> 'pg'
    `, matchedQuizIds);
    const manualByQuiz = new Map();
    for (const mq of manualQList) {
      if (!manualByQuiz.has(mq.quiz_id)) manualByQuiz.set(mq.quiz_id, []);
      manualByQuiz.get(mq.quiz_id).push(String(mq.question_id));
    }
    const ungradedBlockers = [];
    for (const r of rows) {
      const reqManualIds = manualByQuiz.get(r.quiz_id) || [];
      if (!reqManualIds.length) continue;
      let parsedQScores = {};
      try {
        parsedQScores = typeof r.question_scores === 'string' ? JSON.parse(r.question_scores) : (r.question_scores || {});
      } catch {
        parsedQScores = {};
      }
      const missingCount = reqManualIds.filter(qId => {
        const hasVal = parsedQScores && Object.prototype.hasOwnProperty.call(parsedQScores, qId)
          && parsedQScores[qId] !== null && parsedQScores[qId] !== '';
        return !hasVal;
      }).length;
      if (missingCount > 0) {
        ungradedBlockers.push(`${r.student_name || r.student_npk} (${r.student_npk}) · ${r.course_code} — ${r.quiz_title} (${missingCount} soal Essay/Upload belum dikoreksi)`);
      }
    }
    if (ungradedBlockers.length > 0) {
      return res.status(422).json({
        error: {
          code: 'UNGRADED_MANUAL_QUESTIONS',
          message: `Publikasi ditahan karena masih ada soal Essay / Upload File yang belum dikoreksi: ${ungradedBlockers.slice(0, 3).join('; ')}${ungradedBlockers.length > 3 ? ` (+${ungradedBlockers.length - 3} lainnya)` : ''}.`
        }
      });
    }

    // Validasi 3: Cegah publikasi ulang tidak disengaja jika semua evaluasi sudah berstatus Dipublikasikan
    const pendingRows = rows.filter(r => Number(r.score_released || 0) === 0);
    if (pendingRows.length === 0 && !forceResend) {
      return res.status(409).json({
        error: {
          code: 'ALL_ALREADY_RELEASED',
          message: 'Seluruh nilai evaluasi pada course dan student terpilih sudah dipublikasikan sebelumnya.'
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

    let computedCorrectCount = null;
    if (input.data.questionResults && Object.keys(input.data.questionResults).length > 0) {
      const [qRows] = await studentPool.execute(
        'SELECT question_id, points FROM course_quiz_questions WHERE quiz_id = ?',
        [att.quiz_id]
      );
      qScoresMap = {};
      let computedSum = 0;
      let correctCnt = 0;
      for (const qRow of qRows) {
        const qKey = String(qRow.question_id);
        if (Object.prototype.hasOwnProperty.call(input.data.questionResults, qKey)) {
          const ok = Boolean(input.data.questionResults[qKey]);
          const pts = ok ? Number(qRow.points ?? 0) : 0;
          qScoresMap[qKey] = Number(pts.toFixed(2));
          computedSum += pts;
          if (ok) correctCnt += 1;
        }
      }
      finalScore = Math.min(100, Number(computedSum.toFixed(2)));
      computedCorrectCount = correctCnt;
    }
    const qScoresJson = qScoresMap ? JSON.stringify(qScoresMap) : null;

    if (shouldRelease) {
      await studentPool.execute(
        `UPDATE course_quiz_attempts
         SET score=?, correct_count=COALESCE(?, correct_count), question_scores=COALESCE(?, question_scores), grader_feedback=?,
             score_released=1, released_at=COALESCE(released_at, UTC_TIMESTAMP()), released_by=?
         WHERE attempt_id=?`,
        [finalScore, computedCorrectCount, qScoresJson, input.data.feedback || null, req.user.sub, att.attempt_id]
      );
    } else {
      await studentPool.execute(
        `UPDATE course_quiz_attempts
         SET score=?, correct_count=COALESCE(?, correct_count), question_scores=COALESCE(?, question_scores), grader_feedback=?
         WHERE attempt_id=?`,
        [finalScore, computedCorrectCount, qScoresJson, input.data.feedback || null, att.attempt_id]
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

router.get('/:npk/all-quiz-attempts', requirePermission('grades.view'), async (req, res, next) => {
  const idParsed = identitySchema.pick({ npk: true }).safeParse({ npk: req.params.npk });
  if (!idParsed.success) {
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'NPK student tidak valid.' } });
  }
  try {
    const accessRes = await pool.request()
      .input('isAdmin', sql.Bit, req.user.role !== 'teacher')
      .input('teacher', sql.VarChar(50), req.user.sub)
      .query(`SELECT c.course_id, c.course_code, c.title, c.category
        FROM dbo.courses c
        WHERE c.status='active' AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher)`);
    const accessibleCourses = accessRes.recordset || [];
    const accessibleMap = new Map(accessibleCourses.map(c => [c.course_code, c]));

    const studentPool = getStudentManagementPool();
    if (!studentPool) {
      return res.status(503).json({ error: { code: 'STUDENT_DB_UNAVAILABLE', message: 'Database student belum tersedia.' } });
    }
    const [stuRows] = await studentPool.execute(
      'SELECT student_id, npk, fullname, department, position_name FROM student_accounts WHERE npk=? LIMIT 1',
      [idParsed.data.npk]
    );
    if (!stuRows.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Akun student tidak ditemukan.' } });
    }
    const student = stuRows[0];
    if (!accessibleCourses.length) {
      return res.json({ student, attempts: [] });
    }
    const courseCodes = accessibleCourses.map(c => c.course_code);
    const coursePh = courseCodes.map(() => '?').join(',');

    const [attRows] = await studentPool.execute(`
      SELECT a.attempt_id, a.quiz_id, a.score, a.correct_count, a.total_questions, a.answers, a.question_scores,
        a.grader_feedback, COALESCE(a.score_released, 0) AS score_released, a.released_at, a.released_by,
        COALESCE(a.is_auto_submit, 0) AS is_auto_submit, COALESCE(a.violation_count, 0) AS violation_count,
        a.submitted_at,
        q.quiz_type, q.session_id, q.title AS quiz_title, q.passing_score, q.max_tab_violations,
        c.course_id, c.course_code, c.title AS mysql_course_title, c.category,
        COALESCE(e.progress, 0) AS course_progress, e.enrollment_status,
        cs.title AS session_title, cs.session_category,
        (
          SELECT s2.violation_count
          FROM course_quiz_attempt_sessions s2
          WHERE s2.quiz_id = a.quiz_id AND s2.student_id = a.student_id
          ORDER BY s2.started_at DESC
          LIMIT 1
        ) AS session_violation_count
      FROM course_quiz_attempts a
      JOIN course_quizzes q ON q.quiz_id = a.quiz_id
      JOIN courses c ON c.course_id = q.course_id
      LEFT JOIN course_enrollments e ON e.student_id = a.student_id AND e.course_id = q.course_id
      LEFT JOIN course_sessions cs ON cs.course_id = q.course_id AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
      WHERE a.student_id = ? AND c.course_code IN (${coursePh}) AND q.status <> 'inactive'
      ORDER BY a.submitted_at DESC, a.attempt_id DESC
    `, [student.student_id, ...courseCodes]);

    if (!attRows.length) {
      return res.json({ student, attempts: [] });
    }

    const quizIds = Array.from(new Set(attRows.map(a => a.quiz_id)));
    const qPh = quizIds.map(() => '?').join(',');
    const [qRows] = await studentPool.execute(`
      SELECT quiz_id, question_id, question_type, points, correct_option
      FROM course_quiz_questions
      WHERE quiz_id IN (${qPh})
      ORDER BY sort_order ASC, question_id ASC
    `, quizIds);

    const questionsByQuiz = new Map();
    for (const q of qRows) {
      if (!questionsByQuiz.has(q.quiz_id)) questionsByQuiz.set(q.quiz_id, []);
      questionsByQuiz.get(q.quiz_id).push(q);
    }

    const attempts = attRows.map((att) => {
      const qList = questionsByQuiz.get(att.quiz_id) || [];
      let parsedAnswers = {};
      try {
        parsedAnswers = typeof att.answers === 'string' ? JSON.parse(att.answers) : (att.answers || {});
      } catch {}
      let parsedScores = {};
      try {
        parsedScores = typeof att.question_scores === 'string' ? JSON.parse(att.question_scores) : (att.question_scores || {});
      } catch {}

      let totalMaxPoints = 0;
      let manualCount = 0;
      let ungradedManualCount = 0;
      let accurateCorrectCount = 0;

      for (const q of qList) {
        const qType = q.question_type || 'pg';
        const pts = Number(q.points ?? 0);
        totalMaxPoints += pts;
        const qKey = String(q.question_id);
        const hasSaved = parsedScores && Object.prototype.hasOwnProperty.call(parsedScores, qKey)
          && parsedScores[qKey] !== null && parsedScores[qKey] !== '';

        if (qType === 'pg') {
          const rawAns = parsedAnswers[qKey];
          const rawVal = typeof rawAns === 'object' && rawAns !== null ? rawAns.value : rawAns;
          const hasSelection = rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== '';
          const parsedNum = hasSelection ? Number(rawVal) : NaN;
          const selIdx = Number.isInteger(parsedNum) && parsedNum >= 0 ? parsedNum : null;
          if (selIdx !== null && selIdx === Number(q.correct_option)) {
            accurateCorrectCount += 1;
          }
        } else {
          manualCount += 1;
          if (!hasSaved) {
            ungradedManualCount += 1;
          } else if (Number(parsedScores[qKey]) > 0) {
            accurateCorrectCount += 1;
          }
        }
      }

      const effViolCount = Math.max(Number(att.violation_count || 0), Number(att.session_violation_count || 0));
      const maxViol = Number(att.max_tab_violations ?? 3);
      const isAutoSub = Boolean(Number(att.is_auto_submit || 0)) || effViolCount > maxViol;
      const sqlCourse = accessibleMap.get(att.course_code);
      const examLabel = att.session_category === 'pretest'
        ? 'Pretest'
        : (att.quiz_type === 'post_test' || Number(att.session_id || 0) === 0 ? 'Post Test' : 'Quiz Modul');

      return {
        attempt_id: att.attempt_id,
        quiz_id: att.quiz_id,
        course_code: att.course_code,
        course_title: sqlCourse?.title || att.mysql_course_title || att.course_code,
        category: sqlCourse?.category || att.category || 'Wajib',
        course_progress: Number(att.course_progress || 0),
        enrollment_status: att.enrollment_status || 'enrolled',
        quiz_type: att.quiz_type || 'post_test',
        session_category: att.session_category || null,
        session_title: att.session_title || null,
        exam_label: examLabel,
        quiz_title: att.quiz_title,
        passing_score: Number(att.passing_score ?? 75),
        score: Number(att.score ?? 0),
        score_released: Boolean(Number(att.score_released || 0)),
        released_at: att.released_at || null,
        grader_feedback: att.grader_feedback || '',
        correct_count: accurateCorrectCount,
        total_questions: qList.length || Number(att.total_questions || 0),
        total_max_points: Number(totalMaxPoints.toFixed(2)),
        invalid_weight: qList.length > 0 && Math.abs(totalMaxPoints - 100) > 0.01,
        has_manual_questions: manualCount > 0,
        manual_question_count: manualCount,
        ungraded_manual_count: ungradedManualCount,
        is_auto_submit: isAutoSub,
        violation_count: effViolCount,
        max_tab_violations: maxViol,
        submitted_at: att.submitted_at
      };
    });

    res.json({ student, attempts });
  } catch (error) { next(error); }
});

router.post('/:npk/bulk-release', requirePermission('grades.edit'), trustedWriteOrigin, async (req, res, next) => {
  const idParsed = identitySchema.pick({ npk: true }).safeParse({ npk: req.params.npk });
  if (!idParsed.success) {
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'NPK student tidak valid.' } });
  }
  const parsed = bulkStudentReleaseSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih minimal satu ujian untuk dipublikasikan.' } });
  }
  const uniqueAttemptIds = Array.from(new Set(parsed.data.attemptIds));
  const { feedback, forceResend } = parsed.data;

  try {
    const accessRes = await pool.request()
      .input('isAdmin', sql.Bit, req.user.role !== 'teacher')
      .input('teacher', sql.VarChar(50), req.user.sub)
      .query(`SELECT c.course_id, c.course_code, c.title
        FROM dbo.courses c
        WHERE c.status='active' AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher)`);
    const accessibleMap = new Map(accessRes.recordset.map(c => [c.course_code, c]));
    if (!accessibleMap.size) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Tidak ada course yang berada dalam akses Anda.' } });
    }

    const studentPool = getStudentManagementPool();
    if (!studentPool) {
      return res.status(503).json({ error: { code: 'STUDENT_DB_UNAVAILABLE', message: 'Database student belum tersedia.' } });
    }

    const courseCodes = Array.from(accessibleMap.keys());
    const cPh = courseCodes.map(() => '?').join(',');
    const aPh = uniqueAttemptIds.map(() => '?').join(',');

    const [rows] = await studentPool.execute(`
      SELECT a.attempt_id, a.quiz_id, a.student_id, a.score, a.grader_feedback, a.question_scores,
        COALESCE(a.score_released, 0) AS score_released,
        s.npk AS student_npk, s.fullname AS student_name, c.course_code, q.course_id, q.quiz_type,
        q.session_id, q.title AS quiz_title, q.passing_score, cs.session_category
      FROM course_quiz_attempts a
      JOIN course_quizzes q ON q.quiz_id = a.quiz_id
      JOIN courses c ON c.course_id = q.course_id
      JOIN student_accounts s ON s.student_id = a.student_id
      LEFT JOIN course_sessions cs ON cs.course_id = q.course_id AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
      WHERE s.npk = ? AND a.attempt_id IN (${aPh}) AND c.course_code IN (${cPh})
      ORDER BY a.attempt_id ASC
    `, [idParsed.data.npk, ...uniqueAttemptIds, ...courseCodes]);

    if (rows.length !== uniqueAttemptIds.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sebagian ujian tidak ditemukan atau di luar akses Anda.' } });
    }

    const quizIds = Array.from(new Set(rows.map(r => r.quiz_id)));
    const qPh = quizIds.map(() => '?').join(',');
    const [qRows] = await studentPool.execute(`
      SELECT quiz_id, question_id, question_type, points
      FROM course_quiz_questions
      WHERE quiz_id IN (${qPh})
    `, quizIds);

    const pointsByQuiz = new Map();
    const manualByQuiz = new Map();
    for (const q of qRows) {
      pointsByQuiz.set(q.quiz_id, (pointsByQuiz.get(q.quiz_id) || 0) + Number(q.points ?? 0));
      if ((q.question_type || 'pg') !== 'pg') {
        if (!manualByQuiz.has(q.quiz_id)) manualByQuiz.set(q.quiz_id, []);
        manualByQuiz.get(q.quiz_id).push(String(q.question_id));
      }
    }

    const invalidWeight = rows.filter(r => Math.abs((pointsByQuiz.get(r.quiz_id) || 0) - 100) > 0.01);
    if (invalidWeight.length > 0) {
      const sample = invalidWeight.slice(0, 3).map(r => `${r.course_code} — ${r.quiz_title} (${pointsByQuiz.get(r.quiz_id) || 0} poin)`).join('; ');
      return res.status(422).json({
        error: {
          code: 'INVALID_QUIZ_TOTAL_POINTS',
          message: `Publikasi dibatalkan: total bobot soal evaluasi harus tepat 100 poin (${sample}).`
        }
      });
    }

    const ungradedBlockers = [];
    for (const r of rows) {
      const reqManualIds = manualByQuiz.get(r.quiz_id) || [];
      if (!reqManualIds.length) continue;
      let parsedQScores = {};
      try {
        parsedQScores = typeof r.question_scores === 'string' ? JSON.parse(r.question_scores) : (r.question_scores || {});
      } catch {
        parsedQScores = {};
      }
      const missingCount = reqManualIds.filter(qId => {
        const hasVal = parsedQScores && Object.prototype.hasOwnProperty.call(parsedQScores, qId)
          && parsedQScores[qId] !== null && parsedQScores[qId] !== '';
        return !hasVal;
      }).length;
      if (missingCount > 0) {
        ungradedBlockers.push(`${r.course_code} — ${r.quiz_title} (${missingCount} soal Essay/Upload belum dikoreksi)`);
      }
    }
    if (ungradedBlockers.length > 0) {
      return res.status(422).json({
        error: {
          code: 'UNGRADED_MANUAL_QUESTIONS',
          message: `Publikasi ditahan karena masih ada soal Essay / Upload File yang belum dikoreksi: ${ungradedBlockers.slice(0, 3).join('; ')}${ungradedBlockers.length > 3 ? ` (+${ungradedBlockers.length - 3} lainnya)` : ''}.`
        }
      });
    }

    const pendingRows = rows.filter(r => Number(r.score_released || 0) === 0);
    if (pendingRows.length === 0 && !forceResend) {
      return res.status(409).json({
        error: {
          code: 'ALL_ALREADY_RELEASED',
          message: 'Semua ujian yang dicentang sudah berstatus Dipublikasikan sebelumnya.'
        }
      });
    }

    await studentPool.execute(
      `UPDATE course_quiz_attempts
       SET score_released = 1,
           released_at = COALESCE(released_at, UTC_TIMESTAMP()),
           released_by = ?,
           grader_feedback = COALESCE(NULLIF(?, ''), grader_feedback)
       WHERE attempt_id IN (${aPh})`,
      [req.user.sub, feedback || '', ...uniqueAttemptIds]
    );

    const byCourse = new Map();
    for (const r of rows) {
      if (!byCourse.has(r.course_code)) byCourse.set(r.course_code, []);
      byCourse.get(r.course_code).push(r);
    }

    for (const [cCode, cAttempts] of byCourse.entries()) {
      const cTitle = accessibleMap.get(cCode)?.title || cCode;
      const postTest = cAttempts.find(a => a.quiz_type === 'post_test' || Number(a.session_id || 0) === 0);
      if (postTest) {
        const ptScore = Number(postTest.score ?? 0);
        const passed = ptScore >= Number(postTest.passing_score ?? 75);
        const effFeedback = feedback || postTest.grader_feedback || null;
        if (passed) {
          await studentPool.execute(
            `UPDATE course_enrollments
             SET quiz_score=?, score=?, grade_feedback=COALESCE(?, grade_feedback),
                 graded_at=UTC_TIMESTAMP(), enrollment_status='completed', progress=100,
                 completed_at=COALESCE(completed_at, UTC_TIMESTAMP())
             WHERE student_id=? AND course_id=?`,
            [ptScore, ptScore, effFeedback, postTest.student_id, postTest.course_id]
          );
        } else {
          await studentPool.execute(
            `UPDATE course_enrollments
             SET quiz_score=?, score=?, grade_feedback=COALESCE(?, grade_feedback), graded_at=UTC_TIMESTAMP()
             WHERE student_id=? AND course_id=?`,
            [ptScore, ptScore, effFeedback, postTest.student_id, postTest.course_id]
          );
        }
        await pool.request()
          .input('npk', sql.VarChar(50), idParsed.data.npk)
          .input('courseCode', sql.VarChar(30), cCode)
          .input('score', sql.Decimal(5, 2), ptScore)
          .input('feedback', sql.NVarChar(1000), effFeedback)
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
      `, [idParsed.data.npk, cCode]);

      await notifyStudentGradePublished({
        studentNpk: idParsed.data.npk,
        courseTitle: cTitle,
        courseCode: cCode,
        attemptsSummary: allReleased.length ? allReleased : cAttempts,
        actor: req.user
      }).catch((err) => console.error('Grade release notification failed:', err.message));
    }

    res.json({
      released: true,
      releasedAttempts: rows.length,
      releasedCourses: byCourse.size
    });
  } catch (error) { next(error); }
});

module.exports = router;
