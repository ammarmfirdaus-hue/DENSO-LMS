const { z } = require('zod');
const db = require('../../config/database');
const studentAuth = require('../../services/student-auth');
const { createTrustedOriginGuard } = require('../../middleware/trusted-origin');
const { publishNotificationEvent } = require('../../services/events/notification-events');
const { syncStudentGradeNow } = require('../../services/student-sync');

const trustedWriteOrigin = createTrustedOriginGuard('Permintaan nilai ditolak.');

// Fire-and-forget sync of an updated grade snapshot to Student MySQL.
function queueStudentGradeSync(npk, courseCode) {
  syncStudentGradeNow(npk, courseCode).catch((error) => console.error('Student grade sync failed:', error.message));
}

const identitySchema = z.object({
  npk: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[A-Za-z0-9._-]+$/),
  courseCode: z
    .string()
    .trim()
    .min(1)
    .max(30)
    .regex(/^[A-Za-z0-9._-]+$/),
});

const gradeSchema = z
  .object({
    score: z.coerce.number().min(0).max(100).optional(),
    feedback: z.string().trim().max(1000).default(''),
    questionScores: z.record(z.string(), z.coerce.number().min(0).max(100)).optional(),
    questionResults: z.record(z.string(), z.boolean()).optional(),
    releaseScore: z.boolean().optional().default(false),
  })
  .strict();

const releaseSchema = z
  .object({
    courseScope: z.enum(['single', 'selected_courses', 'all_courses']).optional().default('selected_courses'),
    courseCode: z
      .string()
      .trim()
      .max(30)
      .regex(/^[A-Za-z0-9._-]*$/)
      .optional()
      .default(''),
    courseCodes: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(30)
          .regex(/^[A-Za-z0-9._-]+$/)
      )
      .max(200)
      .optional()
      .default([]),
    mode: z.enum(['selected', 'all']).default('all'),
    studentNpks: z.array(z.string().trim().min(1).max(50)).max(500).optional().default([]),
    attemptId: z.coerce.number().int().positive().optional(),
    forceResend: z.boolean().optional().default(false),
  })
  .strict();

const bulkStudentReleaseSchema = z
  .object({
    attemptIds: z.array(z.coerce.number().int().positive()).min(1).max(200),
    feedback: z.string().trim().max(1000).optional().default(''),
    forceResend: z.boolean().optional().default(false),
  })
  .strict();

const notificationSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3)
      .max(180)
      .regex(/^[^\r\n\0]+$/),
    message: z.string().trim().min(1).max(2000),
    sendEmail: z.boolean().default(false),
  })
  .strict();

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
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

// Safely parses a JSON object or returns an empty map on invalid/null input.
function parseJsonMap(raw) {
  if (!raw) return {};
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return {};
  }
}

// Binds student/course identifiers and teacher ownership scope to a SQL Server request.
function bindIdentity(request, npk, courseCode, user) {
  return request
    .input('npk', db.sql.VarChar(50), npk)
    .input('courseCode', db.sql.VarChar(30), courseCode)
    .input('isAdmin', db.sql.Bit, user.role !== 'teacher')
    .input('teacher', db.sql.VarChar(50), user.sub);
}

// Collects human-readable blockers when manual questions remain ungraded on release attempts.
function collectUngradedBlockers(rows, manualByQuiz, includeStudentName = false) {
  const blockers = [];
  for (const r of rows) {
    const reqManualIds = manualByQuiz.get(r.quiz_id) || [];
    if (!reqManualIds.length) continue;
    const parsedQScores = parseJsonMap(r.question_scores);
    const missingCount = reqManualIds.filter((qId) => {
      const hasVal =
        parsedQScores && Object.hasOwn(parsedQScores, qId) && parsedQScores[qId] !== null && parsedQScores[qId] !== '';
      return !hasVal;
    }).length;
    if (missingCount > 0) {
      const prefix = includeStudentName ? `${r.student_name || r.student_npk} (${r.student_npk}) · ` : '';
      blockers.push(`${prefix}${r.course_code} — ${r.quiz_title} (${missingCount} soal Essay/Upload belum dikoreksi)`);
    }
  }
  return blockers;
}

// Syncs a released post-test score into MySQL course_enrollments and SQL Server progress snapshots.
async function syncReleasedPostTestEnrollment({
  studentPool,
  npk,
  courseCode,
  studentId,
  courseId,
  score,
  passingScore,
  feedback,
  actorNpk,
}) {
  const ptScore = Number(score ?? 0);
  const passed = ptScore >= Number(passingScore ?? 75);
  const effFeedback = feedback || null;

  if (passed) {
    await studentPool.execute(
      `UPDATE course_enrollments
       SET quiz_score=?, score=?, grade_feedback=COALESCE(?, grade_feedback),
           graded_at=UTC_TIMESTAMP(), enrollment_status='completed', progress=100,
           completed_at=COALESCE(completed_at, UTC_TIMESTAMP())
       WHERE student_id=? AND course_id=?`,
      [ptScore, ptScore, effFeedback, studentId, courseId]
    );
  } else {
    await studentPool.execute(
      `UPDATE course_enrollments
       SET quiz_score=?, score=?, grade_feedback=COALESCE(?, grade_feedback), graded_at=UTC_TIMESTAMP()
       WHERE student_id=? AND course_id=?`,
      [ptScore, ptScore, effFeedback, studentId, courseId]
    );
  }

  await db.pool
    .request()
    .input('npk', db.sql.VarChar(50), npk)
    .input('courseCode', db.sql.VarChar(30), courseCode)
    .input('score', db.sql.Decimal(5, 2), ptScore)
    .input('feedback', db.sql.NVarChar(1000), effFeedback)
    .input('by', db.sql.VarChar(50), actorNpk)
    .input('passed', db.sql.Bit, passed ? 1 : 0).query(`UPDATE dbo.student_progress_snapshots
      SET quiz_score=@score, score=@score, grade_feedback=COALESCE(@feedback, grade_feedback),
          graded_by=@by, graded_at=SYSUTCDATETIME(), synced_at=SYSUTCDATETIME(),
          enrollment_status=CASE WHEN @passed=1 THEN 'completed' ELSE enrollment_status END,
          progress=CASE WHEN @passed=1 THEN 100 ELSE progress END
      WHERE student_npk=@npk AND course_code=@courseCode`);
}

// Queries all released evaluations for a student+course and fires an in-app popup notification.
async function notifyStudentGradePublished({
  studentPool,
  studentNpk,
  courseTitle,
  courseCode,
  fallbackSummary,
  actor,
}) {
  const [allReleased] = await studentPool.execute(
    `
    SELECT a.score, q.quiz_type, q.session_id, q.title AS quiz_title, q.passing_score, cs.session_category
    FROM course_quiz_attempts a
    JOIN course_quizzes q ON q.quiz_id = a.quiz_id
    JOIN courses c ON c.course_id = q.course_id
    LEFT JOIN student_accounts s ON s.student_id = a.student_id
    LEFT JOIN course_sessions cs ON cs.course_id = q.course_id AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
    WHERE COALESCE(s.npk, a.student_npk) = ? AND c.course_code = ? AND COALESCE(a.score_released, 0) = 1
    ORDER BY FIELD(COALESCE(cs.session_category, IF(q.quiz_type='post_test','posttest','modul')), 'pretest', 'modul', 'module', 'posttest'), a.attempt_id ASC
  `,
    [studentNpk, courseCode]
  );

  const attemptsSummary = allReleased.length ? allReleased : fallbackSummary;
  const lines = (attemptsSummary || []).map((item) => {
    let label = 'Post Test';
    if (item.session_category === 'pretest') label = 'Pretest';
    else if (item.quiz_type === 'module_quiz') label = 'Quiz Modul';
    const statusText = Number(item.score) >= Number(item.passing_score ?? 75) ? 'Lulus KKM' : 'Belum Mencapai KKM';
    return `• ${label} (${item.quiz_title}): ${Number(item.score).toFixed(2)} / 100 (${statusText})`;
  });
  const title = `Nilai Course Telah Dipublikasi: ${courseTitle}`.slice(0, 180);
  const message = [
    `Halo, nilai evaluasi Anda pada course "${courseTitle}" (${courseCode}) telah dikoreksi dan dipublikasikan oleh ${actor.name || actor.sub}.`,
    lines.length ? '\nRincian Nilai:\n' + lines.join('\n') : '',
    '\nSilakan buka menu Detail Riwayat / Nilai untuk melihat rincian lengkap skor Pretest, Quiz Modul, dan Post Test Anda.',
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 2000);

  await db.pool
    .request()
    .input('npk', db.sql.VarChar(50), studentNpk)
    .input('title', db.sql.NVarChar(180), title)
    .input('message', db.sql.NVarChar(2000), message)
    .input('senderNpk', db.sql.VarChar(50), actor.sub)
    .input('senderRole', db.sql.VarChar(20), actor.role)
    .input('senderName', db.sql.NVarChar(150), String(actor.name || actor.sub).slice(0, 150))
    .query(`INSERT INTO dbo.lms_notifications(audience_role,recipient_npk,title,message,category,priority,sender_npk,sender_role,sender_name,email_requested,show_popup)
      VALUES('student',@npk,@title,@message,'assessment','important',@senderNpk,@senderRole,@senderName,0,1)`);

  publishNotificationEvent({ roles: ['student'], recipientNpk: studentNpk, type: 'notification_created' });
}

// Validates student NPK + course code ownership and opens Student MySQL pool for grade/answer queries.
async function resolveAuthorizedGradeContext(req, res) {
  const identity = identitySchema.safeParse(req.params);
  if (!identity.success) {
    res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Parameter NPK atau kode course tidak valid.' } });
    return null;
  }
  const access = await bindIdentity(db.pool.request(), identity.data.npk, identity.data.courseCode, req.user)
    .query(`SELECT TOP 1 c.course_id, c.course_code, c.title, c.category
      FROM dbo.courses c
      WHERE c.course_code=@courseCode
        AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher)`);
  if (!access.recordset.length) {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan atau di luar akses Anda.' } });
    return null;
  }
  const studentPool = studentAuth.getStudentManagementPool();
  if (!studentPool) {
    res.status(503).json({ error: { code: 'STUDENT_DB_UNAVAILABLE', message: 'Database student belum tersedia.' } });
    return null;
  }
  return { identity: identity.data, courseAccessRow: access.recordset[0], studentPool };
}

// Enforces manual essay/upload grading completion and duplicate-release guards before publishing scores.
function guardReleaseAttemptRows(res, { rows, manualByQuiz, forceResend, includeStudentName, alreadyReleasedMessage }) {
  const ungradedBlockers = collectUngradedBlockers(rows, manualByQuiz, includeStudentName);
  if (ungradedBlockers.length > 0) {
    const extraCount = ungradedBlockers.length > 3 ? ` (+${ungradedBlockers.length - 3} lainnya)` : '';
    res.status(422).json({
      error: {
        code: 'UNGRADED_MANUAL_QUESTIONS',
        message: `Publikasi ditahan karena masih ada soal Essay / Upload File yang belum dikoreksi: ${ungradedBlockers.slice(0, 3).join('; ')}${extraCount}.`,
      },
    });
    return false;
  }
  if (rows.every((r) => Number(r.score_released || 0) === 1) && !forceResend) {
    res.status(409).json({
      error: { code: 'ALL_ALREADY_RELEASED', message: alreadyReleasedMessage },
    });
    return false;
  }
  return true;
}

module.exports = {
  db,
  studentAuth,
  trustedWriteOrigin,
  queueStudentGradeSync,
  identitySchema,
  gradeSchema,
  releaseSchema,
  bulkStudentReleaseSchema,
  notificationSchema,
  ANSWER_FILE_REGEX,
  ANSWER_MIME_MAP,
  parseJsonMap,
  bindIdentity,
  collectUngradedBlockers,
  syncReleasedPostTestEnrollment,
  notifyStudentGradePublished,
  resolveAuthorizedGradeContext,
  guardReleaseAttemptRows,
};
