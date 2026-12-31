const { requirePermission } = require('../../middleware/auth');
const { paginateCollection } = require('../../middleware/pagination');
const { isMailConfigured } = require('../../services/mail/notification-mail');
const { publishNotificationEvent } = require('../../services/events/notification-events');
const {
  db,
  studentAuth,
  trustedWriteOrigin,
  queueStudentGradeSync,
  identitySchema,
  gradeSchema,
  notificationSchema,
  parseJsonMap,
  bindIdentity,
  resolveAuthorizedGradeContext,
} = require('./helpers');

function buildScopedFilterSql(npks, codes, prefix) {
  const parts = [];
  const params = [];
  if (npks.length) {
    const npkIn = npks.map(() => '?').join(',');
    parts.push(`COALESCE(s.npk, ${prefix}.student_npk) IN (${npkIn})`);
    params.push(...npks);
  }
  if (codes.length) {
    const codeIn = codes.map(() => '?').join(',');
    parts.push(`c.course_code IN (${codeIn})`);
    params.push(...codes);
  }
  return { where: parts.length ? `WHERE ${parts.join(' AND ')}` : '', params };
}

function indexCourseQuizWeights(telemetry, quizWeightRows) {
  for (const qr of quizWeightRows) {
    telemetry.courseQuizCountMap.set(qr.course_code, (telemetry.courseQuizCountMap.get(qr.course_code) || 0) + 1);
    if (Math.abs(Number(qr.total_points || 0) - 100) > 0.01) {
      telemetry.courseInvalidWeightMap.set(
        qr.course_code,
        (telemetry.courseInvalidWeightMap.get(qr.course_code) || 0) + 1
      );
    }
  }
}

function buildManualQuestionsMap(manualQRows) {
  const manualIdsByQuiz = new Map();
  for (const mq of manualQRows) {
    if (!manualIdsByQuiz.has(mq.quiz_id)) manualIdsByQuiz.set(mq.quiz_id, []);
    manualIdsByQuiz.get(mq.quiz_id).push(String(mq.question_id));
  }
  return manualIdsByQuiz;
}

function countUngradedManualQuestions(manualIds, questionScores) {
  if (!manualIds.length) return 0;
  const parsedScores = parseJsonMap(questionScores);
  return manualIds.filter((qId) => {
    const hasVal = parsedScores && Object.hasOwn(parsedScores, qId);
    return !hasVal || parsedScores[qId] === null || parsedScores[qId] === '';
  }).length;
}

function indexAttemptTelemetry(telemetry, quizWeightRows, manualQRows, attDetailRows) {
  indexCourseQuizWeights(telemetry, quizWeightRows);
  const manualIdsByQuiz = buildManualQuestionsMap(manualQRows);

  for (const ad of attDetailRows) {
    const mapKey = `${ad.npk}::${ad.course_code}`;
    if (ad.quiz_status !== 'inactive') {
      if (!telemetry.distinctAttemptedQuizMap.has(mapKey)) telemetry.distinctAttemptedQuizMap.set(mapKey, new Set());
      telemetry.distinctAttemptedQuizMap.get(mapKey).add(ad.quiz_id);
    }
    const ungradedInAtt = countUngradedManualQuestions(manualIdsByQuiz.get(ad.quiz_id) || [], ad.question_scores);
    if (ungradedInAtt > 0) {
      telemetry.ungradedManualMap.set(mapKey, (telemetry.ungradedManualMap.get(mapKey) || 0) + ungradedInAtt);
    }
    if (Number(ad.score_released || 0) === 0 || ungradedInAtt > 0) {
      telemetry.pendingOverallMap.set(mapKey, (telemetry.pendingOverallMap.get(mapKey) || 0) + 1);
    }
  }
}

async function queryTelemetrySqlBundle(studentPool, npks, codes) {
  const npkIn = npks.length ? npks.map(() => '?').join(',') : '';
  const codeIn = codes.length ? codes.map(() => '?').join(',') : '';
  const runSql = (sqlText, params = []) => {
    if (typeof studentPool.query === 'function') {
      return params.length ? studentPool.query(sqlText, params) : studentPool.query(sqlText);
    }
    return studentPool.execute(sqlText, params);
  };
  const stuSql = npks.length
    ? `SELECT npk,fullname,department,position_name,avatar_path FROM student_accounts WHERE npk IN (${npkIn})`
    : 'SELECT npk,fullname,department,position_name,avatar_path FROM student_accounts';
  const quizSql = codes.length
    ? `SELECT c.course_code,q.passing_score FROM course_quizzes q JOIN courses c ON c.course_id=q.course_id WHERE c.course_code IN (${codeIn})`
    : 'SELECT c.course_code,q.passing_score FROM course_quizzes q JOIN courses c ON c.course_id=q.course_id';
  const codeClause = codes.length ? ` AND c.course_code IN (${codeIn})` : '';
  const quizWeightSql = `
    SELECT q.quiz_id, c.course_code, COUNT(qq.question_id) AS q_count, COALESCE(SUM(qq.points), 0) AS total_points
    FROM course_quizzes q
    JOIN courses c ON c.course_id = q.course_id
    LEFT JOIN course_quiz_questions qq ON qq.quiz_id = q.quiz_id
    WHERE q.status <> 'inactive'${codeClause}
    GROUP BY q.quiz_id, c.course_code
    HAVING q_count > 0
  `;
  const attScope = buildScopedFilterSql(npks, codes, 'a');
  const enrollScope = buildScopedFilterSql(npks, codes, 'e');

  return Promise.all([
    runSql(stuSql, npks),
    runSql(quizSql, codes),
    runSql(quizWeightSql, codes),
    runSql(`SELECT quiz_id, question_id FROM course_quiz_questions WHERE question_type <> 'pg'`),
    runSql(
      `
      SELECT COALESCE(s.npk, a.student_npk) AS npk, c.course_code, a.quiz_id, q.status AS quiz_status, a.question_scores,
        COALESCE(a.score_released, 0) AS score_released
      FROM course_quiz_attempts a
      JOIN course_quizzes q ON q.quiz_id = a.quiz_id
      JOIN courses c ON c.course_id = q.course_id
      LEFT JOIN student_accounts s ON s.student_id = a.student_id
      ${attScope.where}
    `,
      attScope.params
    ),
    runSql(
      `
      SELECT COALESCE(s.npk, a.student_npk) AS npk, c.course_code,
        MAX(a.student_name) AS archived_student_name,
        MAX(a.student_department) AS archived_department,
        MAX(a.student_position) AS archived_position,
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
      LEFT JOIN student_accounts s ON s.student_id = a.student_id
      ${attScope.where}
      GROUP BY COALESCE(s.npk, a.student_npk), c.course_code
    `,
      attScope.params
    ),
    runSql(
      `
      SELECT COALESCE(s.npk, e.student_npk) AS npk, c.course_code, e.opened_at, e.created_at AS enrolled_at, e.completed_at, e.updated_at AS enrollment_updated_at,
        (SELECT MIN(COALESCE(mp.opened_at, mp.last_active_at, mp.updated_at))
         FROM material_progress mp
         JOIN course_materials cm ON cm.material_id = mp.material_id
         JOIN course_sessions cs ON cs.session_id = cm.session_id
         WHERE (mp.student_id = e.student_id OR (e.student_id IS NULL AND mp.student_npk = e.student_npk)) AND cs.course_id = e.course_id
           AND mp.progress_status IN ('in_progress', 'completed')) AS first_material_opened_at,
        (SELECT MAX(COALESCE(mp.completed_at, mp.updated_at, mp.last_active_at, mp.opened_at))
         FROM material_progress mp
         JOIN course_materials cm ON cm.material_id = mp.material_id
         JOIN course_sessions cs ON cs.session_id = cm.session_id
         WHERE (mp.student_id = e.student_id OR (e.student_id IS NULL AND mp.student_npk = e.student_npk)) AND cs.course_id = e.course_id
           AND mp.progress_status IN ('in_progress', 'completed')) AS latest_material_progress_at
      FROM course_enrollments e
      LEFT JOIN student_accounts s ON s.student_id = e.student_id
      JOIN courses c ON c.course_id = e.course_id
      ${enrollScope.where}
    `,
      enrollScope.params
    ),
  ]);
}

// Loads auxiliary student enrollment, quiz pass thresholds, and evaluation telemetry from Student MySQL, scoped to active rows.
async function loadStudentMysqlTelemetry(studentPool, scope = {}) {
  const telemetry = {
    studentMap: new Map(),
    passingMap: new Map(),
    courseQuizCountMap: new Map(),
    courseInvalidWeightMap: new Map(),
    enrollmentTimeMap: new Map(),
    attemptReleaseMap: new Map(),
    ungradedManualMap: new Map(),
    pendingOverallMap: new Map(),
    distinctAttemptedQuizMap: new Map(),
  };
  if (!studentPool) return telemetry;

  const npks = [...new Set((scope.studentNpks || []).map((v) => String(v || '').trim()).filter(Boolean))];
  const codes = [...new Set((scope.courseCodes || []).map((v) => String(v || '').trim()).filter(Boolean))];

  try {
    const [[stuRows], [quizRows], [quizWeightRows], [manualQRows], [attDetailRows], [attSummaryRows], [enrollRows]] =
      await queryTelemetrySqlBundle(studentPool, npks, codes);

    telemetry.studentMap = new Map(stuRows.map((s) => [s.npk, s]));
    telemetry.passingMap = new Map(quizRows.map((q) => [q.course_code, Number(q.passing_score ?? 75)]));
    indexAttemptTelemetry(telemetry, quizWeightRows, manualQRows, attDetailRows);

    telemetry.attemptReleaseMap = new Map(
      attSummaryRows.map((r) => [
        `${r.npk}::${r.course_code}`,
        {
          archived_student_name: r.archived_student_name || null,
          archived_department: r.archived_department || null,
          archived_position: r.archived_position || null,
          total_attempts: Number(r.total_attempts || 0),
          released_attempts: Number(r.released_attempts || 0),
          pending_release_attempts: Number(r.pending_release_attempts || 0),
          auto_submit_count: Number(r.auto_submit_count || 0),
          max_violation_count: Number(r.max_violation_count || 0),
          total_correct_answers: Number(r.total_correct_answers || 0),
          total_attempt_questions: Number(r.total_attempt_questions || 0),
          avg_released_score:
            r.avg_released_score !== null && r.avg_released_score !== undefined ? Number(r.avg_released_score) : null,
          avg_raw_score: r.avg_raw_score !== null && r.avg_raw_score !== undefined ? Number(r.avg_raw_score) : null,
          latest_submitted_at: r.latest_submitted_at || null,
        },
      ])
    );

    telemetry.enrollmentTimeMap = new Map(
      enrollRows.map((r) => [
        `${r.npk}::${r.course_code}`,
        {
          course_opened_at: r.opened_at || r.first_material_opened_at || null,
          enrolled_at: r.enrolled_at || null,
          completed_at: r.completed_at || null,
          enrollment_updated_at: r.enrollment_updated_at || null,
          latest_material_progress_at: r.latest_material_progress_at || null,
        },
      ])
    );
  } catch {
    /* fall back to SQL Server snapshot fields if MySQL unreachable */
  }

  return telemetry;
}

// Registers grade summary list, direct score edits, notifications, and per-course material progress routes.
function registerGradeSummaryRoutes(router) {
  router.get('/', requirePermission('grades.view'), async (req, res, next) => {
    try {
      const request = db.pool
        .request()
        .input('isAdmin', db.sql.Bit, req.user.role !== 'teacher')
        .input('teacher', db.sql.VarChar(50), req.user.sub);
      const npk = String(req.query.npk || '').trim();
      const course = String(req.query.course || '').trim();
      const category = String(req.query.category || '').trim();
      let filter = '';
      if (npk) {
        request.input('npk', db.sql.VarChar(50), npk);
        filter += ' AND p.student_npk=@npk';
      }
      if (course) {
        request.input('course', db.sql.VarChar(30), course);
        filter += ' AND p.course_code=@course';
      }
      if (['Wajib', 'Pilihan'].includes(category)) {
        request.input('category', db.sql.VarChar(20), category);
        filter += ' AND c.category=@category';
      }
      const result =
        await request.query(`SELECT TOP 500 p.student_npk,p.student_name,p.student_department,p.student_position,p.course_code,c.title AS course_title,c.category,
        COALESCE(NULLIF(LTRIM(RTRIM(c.assigned_trainer_npk)), ''), c.created_by) AS teacher_npk,
        COALESCE(trainer.fullname, c.assigned_trainer_name, creator.fullname, c.created_by_name, c.assigned_trainer_npk, c.created_by, '') AS teacher_name,
        p.progress,p.enrollment_status,p.score,p.quiz_score,p.grade_feedback,p.graded_by,p.graded_at,p.source_updated_at,p.synced_at
        FROM dbo.student_progress_snapshots p
        LEFT JOIN dbo.courses c ON c.course_code=p.course_code
        LEFT JOIN dbo.employee_accounts trainer ON trainer.employee_npk=c.assigned_trainer_npk
        LEFT JOIN dbo.employee_accounts creator ON creator.employee_npk=c.created_by
        WHERE (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher) ${filter}
        ORDER BY p.source_updated_at DESC,p.student_npk,p.course_code`);

      const studentPool = studentAuth.getStudentManagementPool();
      const telemetry = await loadStudentMysqlTelemetry(result.recordset.length ? studentPool : null, {
        studentNpks: result.recordset.map((r) => r.student_npk),
        courseCodes: result.recordset.map((r) => r.course_code),
      });

      const enriched = result.recordset
        .map((row) => {
          const rowKey = `${row.student_npk}::${row.course_code}`;
          const stu = telemetry.studentMap.get(row.student_npk);
          const timing = telemetry.enrollmentTimeMap.get(rowKey);
          const relInfo = telemetry.attemptReleaseMap.get(rowKey) || {
            total_attempts: 0,
            released_attempts: 0,
            pending_release_attempts: 0,
          };
          const passingScore = telemetry.passingMap.get(row.course_code) ?? 75;
          let effectiveScore = null;
          if (row.quiz_score !== null && row.quiz_score !== undefined) {
            effectiveScore = Number(row.quiz_score);
          } else if (row.score !== null && row.score !== undefined) {
            effectiveScore = Number(row.score);
          }
          let passStatus = 'not_taken';
          if (effectiveScore !== null) {
            passStatus = effectiveScore >= passingScore ? 'passed' : 'failed';
          }
          const latestCandidates = [
            relInfo.latest_submitted_at,
            timing?.latest_material_progress_at,
            timing?.completed_at,
            row.graded_at,
            timing?.enrollment_updated_at,
            row.source_updated_at,
          ].filter(Boolean);
          const latestActivityAt = latestCandidates.reduce((best, ts) => {
            const d = new Date(ts);
            if (Number.isNaN(d.getTime())) return best;
            if (!best || d.getTime() > new Date(best).getTime()) return d.toISOString();
            return best;
          }, null);

          const totalCourseQuizzes = telemetry.courseQuizCountMap.get(row.course_code) || 0;
          const distinctAttemptedQuizzes = telemetry.distinctAttemptedQuizMap.get(rowKey)?.size || 0;
          const readyForRelease =
            Number(row.progress || 0) >= 100 &&
            totalCourseQuizzes > 0 &&
            distinctAttemptedQuizzes >= totalCourseQuizzes;

          return {
            ...row,
            category: row.category || 'Wajib',
            teacher_npk: row.teacher_npk || '',
            teacher_name: row.teacher_name || row.teacher_npk || '',
            student_name: stu?.fullname || row.student_name || relInfo.archived_student_name || row.student_npk,
            department: stu?.department || row.student_department || relInfo.archived_department || '',
            position: stu?.position_name || row.student_position || relInfo.archived_position || '',
            student_avatar: stu?.avatar_path || null,
            account_deleted: !stu,
            course_opened_at: timing?.course_opened_at || null,
            enrolled_at: timing?.enrolled_at || null,
            completed_at: timing?.completed_at || null,
            latest_submitted_at: relInfo.latest_submitted_at || null,
            latest_material_progress_at: timing?.latest_material_progress_at || null,
            latest_activity_at: latestActivityAt,
            total_course_quizzes: totalCourseQuizzes,
            distinct_attempted_quizzes: distinctAttemptedQuizzes,
            invalid_weight_quiz_count: telemetry.courseInvalidWeightMap.get(row.course_code) || 0,
            ungraded_manual_count: telemetry.ungradedManualMap.get(rowKey) || 0,
            pending_overall_count: telemetry.pendingOverallMap.get(rowKey) || 0,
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
            pass_status: passStatus,
          };
        })
        .sort((a, b) => {
          const ta = a.latest_activity_at ? new Date(a.latest_activity_at).getTime() : 0;
          const tb = b.latest_activity_at ? new Date(b.latest_activity_at).getTime() : 0;
          if (tb !== ta) return tb - ta;
          return String(a.student_npk).localeCompare(String(b.student_npk));
        });

      const page = paginateCollection(req, enriched);
      res.json({
        grades: page.data,
        source: 'student-mysql-sync',
        ...(page.pagination ? { pagination: page.pagination } : {}),
      });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:npk/:courseCode', requirePermission('grades.edit'), trustedWriteOrigin, async (req, res, next) => {
    const identity = identitySchema.safeParse(req.params);
    const grade = gradeSchema.safeParse(req.body);
    if (!identity.success || !grade.success)
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Nilai harus antara 0 dan 100.' } });
    try {
      const request = bindIdentity(db.pool.request(), identity.data.npk, identity.data.courseCode, req.user)
        .input('score', db.sql.Decimal(5, 2), grade.data.score)
        .input('feedback', db.sql.NVarChar(1000), grade.data.feedback || null)
        .input('gradedBy', db.sql.VarChar(50), req.user.sub);
      const result = await request.query(`UPDATE p SET score=@score,grade_feedback=@feedback,
          graded_by=@gradedBy,graded_at=SYSUTCDATETIME(),synced_at=SYSUTCDATETIME()
        FROM dbo.student_progress_snapshots p JOIN dbo.courses c ON c.course_code=p.course_code
        WHERE p.student_npk=@npk AND p.course_code=@courseCode
          AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher);
        SELECT @@ROWCOUNT AS affected;`);
      if (!result.recordset[0]?.affected)
        return res.status(404).json({
          error: { code: 'NOT_FOUND', message: 'Data nilai tidak ditemukan atau course di luar akses Anda.' },
        });
      queueStudentGradeSync(identity.data.npk, identity.data.courseCode);
      res.json({ saved: true, score: grade.data.score });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:npk/:courseCode', requirePermission('grades.edit'), trustedWriteOrigin, async (req, res, next) => {
    const identity = identitySchema.safeParse(req.params);
    if (!identity.success)
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Identitas nilai tidak valid.' } });
    try {
      const result = await db.pool
        .request()
        .input('npk', db.sql.VarChar(50), identity.data.npk)
        .input('courseCode', db.sql.VarChar(30), identity.data.courseCode)
        .input('isAdmin', db.sql.Bit, req.user.role !== 'teacher')
        .input('teacher', db.sql.VarChar(50), req.user.sub)
        .query(`UPDATE p SET score=NULL,grade_feedback=NULL,graded_by=NULL,graded_at=NULL,synced_at=SYSUTCDATETIME()
          FROM dbo.student_progress_snapshots p
          JOIN dbo.courses c ON c.course_code=p.course_code
          WHERE p.student_npk=@npk AND p.course_code=@courseCode
            AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher);
          SELECT @@ROWCOUNT AS affected;`);
      if (!result.recordset[0]?.affected)
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Data nilai tidak ditemukan.' } });
      queueStudentGradeSync(identity.data.npk, identity.data.courseCode);
      res.json({ deleted: true });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/:npk/:courseCode/notify',
    requirePermission('grades.edit'),
    trustedWriteOrigin,
    async (req, res, next) => {
      const identity = identitySchema.safeParse(req.params);
      const notification = notificationSchema.safeParse(req.body);
      if (!identity.success || !notification.success)
        return res
          .status(400)
          .json({ error: { code: 'INVALID_INPUT', message: 'Lengkapi judul dan pesan notifikasi.' } });
      if (notification.data.sendEmail && !isMailConfigured())
        return res.status(503).json({ error: { code: 'EMAIL_UNAVAILABLE', message: 'SMTP belum dikonfigurasi.' } });
      try {
        const recipient = await studentAuth.getActiveStudentRecipient(identity.data.npk);
        if (!recipient)
          return res
            .status(404)
            .json({ error: { code: 'STUDENT_NOT_FOUND', message: 'Student aktif tidak ditemukan.' } });
        if (notification.data.sendEmail && !recipient.email)
          return res
            .status(422)
            .json({ error: { code: 'EMAIL_MISSING', message: 'Student belum memiliki alamat email.' } });
        const access = await bindIdentity(db.pool.request(), identity.data.npk, identity.data.courseCode, req.user)
          .query(`SELECT TOP 1 p.score,c.title AS course_title FROM dbo.student_progress_snapshots p
          JOIN dbo.courses c ON c.course_code=p.course_code
          WHERE p.student_npk=@npk AND p.course_code=@courseCode
            AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher)`);
        if (!access.recordset.length)
          return res
            .status(404)
            .json({ error: { code: 'NOT_FOUND', message: 'Kursus tidak ditemukan atau di luar akses Anda.' } });

        const transaction = new db.sql.Transaction(db.pool);
        await transaction.begin();
        let notificationId;
        try {
          const created = await new db.sql.Request(transaction)
            .input('npk', db.sql.VarChar(50), identity.data.npk)
            .input('title', db.sql.NVarChar(180), notification.data.title)
            .input('message', db.sql.NVarChar(2000), notification.data.message)
            .input('senderNpk', db.sql.VarChar(50), req.user.sub)
            .input('senderRole', db.sql.VarChar(20), req.user.role)
            .input('senderName', db.sql.NVarChar(150), String(req.user.name || req.user.sub).slice(0, 150))
            .input('email', db.sql.Bit, notification.data.sendEmail)
            .query(`INSERT INTO dbo.lms_notifications(audience_role,recipient_npk,title,message,category,priority,sender_npk,sender_role,sender_name,email_requested)
            OUTPUT INSERTED.notification_id VALUES('student',@npk,@title,@message,'assessment','normal',@senderNpk,@senderRole,@senderName,@email)`);
          notificationId = created.recordset[0].notification_id;
          if (notification.data.sendEmail) {
            await new db.sql.Request(transaction)
              .input('id', db.sql.BigInt, notificationId)
              .input('email', db.sql.NVarChar(254), recipient.email)
              .input('name', db.sql.NVarChar(150), String(recipient.fullname || recipient.npk).slice(0, 150))
              .query(
                `INSERT INTO dbo.lms_notification_email_outbox(notification_id,recipient_email,recipient_name) VALUES(@id,@email,@name)`
              );
          }
          await transaction.commit();
        } catch (error) {
          await transaction.rollback().catch(() => {});
          throw error;
        }

        publishNotificationEvent({ roles: ['student'], recipientNpk: identity.data.npk, type: 'notification_created' });
        res.status(201).json({ sent: true, emailQueued: notification.data.sendEmail ? 1 : 0, notificationId });
      } catch (error) {
        next(error);
      }
    }
  );

  router.get('/:npk/:courseCode/materials', requirePermission('grades.view'), async (req, res, next) => {
    try {
      const ctx = await resolveAuthorizedGradeContext(req, res);
      if (!ctx) return;
      const { identity: validatedIdentity, studentPool } = ctx;
      const [enrollRows] = await studentPool.execute(
        `
        SELECT e.enrollment_id, e.student_id, e.course_id, e.progress, e.enrollment_status,
          e.opened_at, e.created_at AS enrolled_at, e.completed_at, e.score, e.quiz_score, e.graded_at,
          COALESCE(s.npk, e.student_npk) AS npk, COALESCE(s.fullname, e.student_name, e.student_npk) AS fullname,
          s.department, s.position_name,
          c.course_code, c.title AS course_title, c.category
        FROM course_enrollments e
        LEFT JOIN student_accounts s ON s.student_id = e.student_id
        JOIN courses c ON c.course_id = e.course_id
        WHERE COALESCE(s.npk, e.student_npk) = ? AND c.course_code = ?
        LIMIT 1
      `,
        [validatedIdentity.npk, validatedIdentity.courseCode]
      );
      if (!enrollRows.length) {
        return res
          .status(404)
          .json({ error: { code: 'NOT_FOUND', message: 'Data enrollment student pada kursus ini tidak ditemukan.' } });
      }

      const enrollment = enrollRows[0];
      const [matRows] = await studentPool.execute(
        `
        SELECT cs.session_id, cs.title AS session_title, cs.sort_order AS session_sort,
          cm.material_id, cm.title AS material_title, cm.material_type,
          COALESCE(cm.min_read_minutes, 1) AS min_read_minutes, cm.sort_order AS material_sort,
          COALESCE(mp.progress_status, 'not_started') AS progress_status,
          COALESCE(mp.reading_seconds, 0) AS reading_seconds,
          COALESCE(mp.opened_at, CASE WHEN mp.progress_status IN ('in_progress', 'completed') THEN COALESCE(mp.last_active_at, mp.updated_at, mp.completed_at) ELSE NULL END) AS opened_at,
          mp.completed_at, mp.last_active_at, mp.updated_at
        FROM course_sessions cs
        JOIN course_materials cm ON cm.session_id = cs.session_id AND cm.is_active = 1
        LEFT JOIN material_progress mp ON mp.material_id = cm.material_id
          AND ((? IS NOT NULL AND mp.student_id = ?) OR (? IS NULL AND mp.student_npk = ?))
        WHERE cs.course_id = ? AND cs.status = 'active'
        ORDER BY cs.sort_order ASC, cs.session_id ASC, cm.sort_order ASC, cm.material_id ASC
      `,
        [enrollment.student_id, enrollment.student_id, enrollment.student_id, enrollment.npk, enrollment.course_id]
      );

      const firstMatOpened = matRows.reduce((earliest, m) => {
        if (!m.opened_at) return earliest;
        if (!earliest || new Date(m.opened_at) < new Date(earliest)) return m.opened_at;
        return earliest;
      }, null);

      const summary = {
        totalMaterials: matRows.length,
        completedMaterials: matRows.filter((m) => m.progress_status === 'completed').length,
        inProgressMaterials: matRows.filter((m) => m.progress_status === 'in_progress').length,
        notStartedMaterials: matRows.filter((m) => m.progress_status === 'not_started').length,
      };
      res.json({
        enrollment: { ...enrollment, course_opened_at: enrollment.opened_at || firstMatOpened || null },
        materials: matRows,
        summary,
      });
    } catch (error) {
      next(error);
    }
  });
}

module.exports = { registerGradeSummaryRoutes };
