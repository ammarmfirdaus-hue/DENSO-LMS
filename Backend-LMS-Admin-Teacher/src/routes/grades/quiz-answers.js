const crypto = require('node:crypto');
const env = require('../../config/env');
const { requirePermission } = require('../../middleware/auth');
const {
  db,
  studentAuth,
  identitySchema,
  ANSWER_FILE_REGEX,
  ANSWER_MIME_MAP,
  parseJsonMap,
  resolveAuthorizedGradeContext,
} = require('./helpers');

function decodePgAnswer(q, rawAns, opts) {
  const rawVal = typeof rawAns === 'object' && rawAns !== null ? rawAns.value : rawAns;
  const hasSelection = rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== '';
  const parsedNum = hasSelection ? Number(rawVal) : Number.NaN;
  const selIdx = Number.isInteger(parsedNum) && parsedNum >= 0 ? parsedNum : null;
  const selectedText = selIdx !== null && Array.isArray(opts) ? (opts[selIdx] ?? null) : null;
  return {
    studentAnswer: { type: 'pg', selectedIndex: selIdx, selectedText },
    isCorrect: selIdx !== null && selIdx === Number(q.correct_option),
  };
}

function decodeStudentAnswerByType(q, rawAns, opts) {
  const qType = q.question_type || 'pg';
  if (qType === 'pg') return decodePgAnswer(q, rawAns, opts);
  if (qType === 'essay') {
    const txt = typeof rawAns === 'object' && rawAns !== null ? String(rawAns.text || '') : String(rawAns || '');
    return { studentAnswer: { type: 'essay', text: txt }, isCorrect: null };
  }
  if (qType === 'file_upload') {
    const fileObj = typeof rawAns === 'object' && rawAns !== null ? rawAns : {};
    const fp = String(fileObj.file_path || '');
    return {
      studentAnswer: {
        type: 'file_upload',
        filePath: fp || null,
        originalName: fileObj.original_name || fp || null,
        mimeType: fileObj.mime_type || null,
        size: Number(fileObj.size || 0),
        fileUrl: fp && ANSWER_FILE_REGEX.test(fp) ? `/grades/answer-file/${encodeURIComponent(fp)}` : null,
      },
      isCorrect: null,
    };
  }
  return { studentAnswer: null, isCorrect: null };
}

function resolveAwardedScore(qType, hasExplicitSaved, savedQScore, isCorrect, maxPts) {
  if (hasExplicitSaved) return savedQScore;
  if (qType !== 'pg') return null;
  return isCorrect ? maxPts : 0;
}

// Formats PG selection and accuracy metrics for a single question.
function decodeQuestionAnswer({ q, rawAns, parsedQuestionScores }) {
  const qType = q.question_type || 'pg';
  const maxPts = Number(q.points ?? 10);
  const opts = parseJsonMap(q.options);
  const decoded = decodeStudentAnswerByType(q, rawAns, opts);
  let isCorrect = decoded.isCorrect;

  const qKey = String(q.question_id);
  const hasExplicitSaved =
    Object.hasOwn(parsedQuestionScores || {}, qKey) &&
    parsedQuestionScores[qKey] !== null &&
    parsedQuestionScores[qKey] !== '';
  const savedQScore = hasExplicitSaved ? Number(parsedQuestionScores[qKey]) : null;
  const awardedScore = resolveAwardedScore(qType, hasExplicitSaved, savedQScore, isCorrect, maxPts);
  if (qType !== 'pg' && hasExplicitSaved) isCorrect = savedQScore > 0;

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
    student_answer: decoded.studentAnswer,
    is_correct: isCorrect,
  };
}

async function authorizeTeacherAnswerFile(filename, teacherNpk) {
  const match = /^qa_(\d+)_(\d+)_/i.exec(filename);
  const questionId = match ? Number(match[2]) : 0;
  const mPool = studentAuth.getStudentManagementPool();
  if (!mPool || !questionId) return 403;
  const [qRows] = await mPool.execute(
    'SELECT c.course_code FROM course_quiz_questions q JOIN course_quizzes qz ON qz.quiz_id = q.quiz_id JOIN courses c ON c.course_id = qz.course_id WHERE q.question_id = ? LIMIT 1',
    [questionId]
  );
  const courseCode = qRows[0]?.course_code;
  if (!courseCode) return 404;
  const owns = await db.pool
    .request()
    .input('code', db.sql.VarChar(30), String(courseCode))
    .input('teacher', db.sql.VarChar(50), String(teacherNpk || ''))
    .query(
      'SELECT TOP 1 1 AS ok FROM dbo.courses WHERE course_code=@code AND (created_by=@teacher OR assigned_trainer_npk=@teacher)'
    );
  return owns.recordset[0] ? 200 : 403;
}

function computeAttemptQuestionStats(qList, parsedAnswers, parsedScores) {
  let totalMaxPoints = 0;
  let manualCount = 0;
  let ungradedManualCount = 0;
  let accurateCorrectCount = 0;

  for (const q of qList) {
    const qType = q.question_type || 'pg';
    totalMaxPoints += Number(q.points ?? 0);
    const qKey = String(q.question_id);
    if (qType === 'pg') {
      const { isCorrect } = decodePgAnswer(q, parsedAnswers[qKey], null);
      if (isCorrect) accurateCorrectCount += 1;
      continue;
    }
    manualCount += 1;
    const hasSaved =
      parsedScores && Object.hasOwn(parsedScores, qKey) && parsedScores[qKey] !== null && parsedScores[qKey] !== '';
    if (!hasSaved) ungradedManualCount += 1;
    else if (Number(parsedScores[qKey]) > 0) accurateCorrectCount += 1;
  }
  return { totalMaxPoints, manualCount, ungradedManualCount, accurateCorrectCount };
}

function resolveExamLabel(att) {
  if (att.session_category === 'pretest') return 'Pretest';
  const isPostTest = att.quiz_type === 'post_test' || Number(att.session_id || 0) === 0;
  return isPostTest ? 'Post Test' : 'Quiz Modul';
}

function formatAttemptSummaryRow(att, qList, accessibleMap) {
  const parsedAnswers = parseJsonMap(att.answers);
  const parsedScores = parseJsonMap(att.question_scores);
  const { totalMaxPoints, manualCount, ungradedManualCount, accurateCorrectCount } = computeAttemptQuestionStats(
    qList,
    parsedAnswers,
    parsedScores
  );

  const effViolCount = Math.max(Number(att.violation_count || 0), Number(att.session_violation_count || 0));
  const maxViol = Number(att.max_tab_violations ?? 3);
  const sqlCourse = accessibleMap.get(att.course_code);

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
    exam_label: resolveExamLabel(att),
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
    is_auto_submit: Boolean(Number(att.is_auto_submit || 0)) || effViolCount > maxViol,
    violation_count: effViolCount,
    max_tab_violations: maxViol,
    submitted_at: att.submitted_at,
  };
}

// Registers student answer file proxying and quiz attempt inspection routes.
function registerGradeQuizAnswerRoutes(router) {
  router.get('/answer-file/:filename', requirePermission('grades.view'), async (req, res, _next) => {
    const filename = String(req.params.filename || '').trim();
    if (!ANSWER_FILE_REGEX.test(filename)) return res.sendStatus(404);
    if (req.user?.role === 'teacher') {
      const status = await authorizeTeacherAnswerFile(filename, req.user.sub);
      if (status !== 200) return res.sendStatus(status);
    }

    const proxySig = crypto
      .createHmac('sha256', String(env.JWT_SECRET || ''))
      .update(`answer-file:${filename}`)
      .digest('hex');
    let normalizedBase = String(env.STUDENT_APP_URL || '');
    while (normalizedBase.endsWith('/')) normalizedBase = normalizedBase.slice(0, -1);
    const candidates = [
      `http://denso-lms-student:8082/uploads/quiz-answers/${encodeURIComponent(filename)}`,
      `http://student:8082/uploads/quiz-answers/${encodeURIComponent(filename)}`,
      normalizedBase ? `${normalizedBase}/uploads/quiz-answers/${encodeURIComponent(filename)}` : '',
      `http://denso-lms-student:80/uploads/quiz-answers/${encodeURIComponent(filename)}`,
      `http://student:80/uploads/quiz-answers/${encodeURIComponent(filename)}`,
    ].filter(Boolean);

    for (const url of candidates) {
      try {
        const upstream = await fetch(url, {
          headers: { 'X-Internal-Proxy-Key': proxySig },
          signal: AbortSignal.timeout(8000),
        });
        if (!upstream.ok) continue;
        const buf = Buffer.from(await upstream.arrayBuffer());
        const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase();
        res.set({
          'Content-Type': ANSWER_MIME_MAP[ext] || upstream.headers.get('content-type') || 'application/octet-stream',
          'Cross-Origin-Resource-Policy': 'cross-origin',
          'Cache-Control': 'private, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        });
        return res.send(buf);
      } catch {
        // try next upstream candidate
      }
    }
    return res
      .status(404)
      .json({ error: { code: 'FILE_NOT_FOUND', message: 'File jawaban student tidak ditemukan.' } });
  });

  router.get('/:npk/:courseCode/quiz-answers', requirePermission('grades.view'), async (req, res, next) => {
    try {
      const ctx = await resolveAuthorizedGradeContext(req, res);
      if (!ctx) return;
      const { identity: validatedIdentity, courseAccessRow, studentPool } = ctx;
      const [stuRows] = await studentPool.execute(
        'SELECT student_id, npk, fullname, department, position_name FROM student_accounts WHERE npk=? LIMIT 1',
        [validatedIdentity.npk]
      );
      const [courseRows] = await studentPool.execute(
        'SELECT course_id, course_code, title, category FROM courses WHERE course_code=? LIMIT 1',
        [validatedIdentity.courseCode]
      );
      if (!courseRows.length) {
        return res.json({ student: stuRows[0] || null, course: courseAccessRow, attempts: [] });
      }

      const activeStudent = stuRows[0] || null;
      const mysqlCourse = courseRows[0];
      const [attemptRows] = await studentPool.execute(
        `
        SELECT a.attempt_id, a.quiz_id, a.score, COALESCE(a.score_released, 0) AS score_released,
          a.released_at, a.released_by, a.correct_count, a.total_questions,
          a.student_npk, a.student_name, a.student_department, a.student_position,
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
        LEFT JOIN student_accounts s ON s.student_id = a.student_id
        LEFT JOIN course_sessions cs ON cs.course_id = q.course_id AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
        WHERE COALESCE(s.npk, a.student_npk) = ? AND q.course_id = ?
        ORDER BY a.submitted_at DESC, a.attempt_id DESC
      `,
        [validatedIdentity.npk, mysqlCourse.course_id]
      );
      const student =
        activeStudent ||
        (attemptRows.length
          ? {
              student_id: null,
              npk: validatedIdentity.npk,
              fullname: attemptRows[0].student_name || validatedIdentity.npk,
              department: attemptRows[0].student_department || '',
              position_name: attemptRows[0].student_position || '',
            }
          : null);

      const attemptQuizIds = [...new Set(attemptRows.map((a) => a.quiz_id).filter(Boolean))];
      const questionsByQuiz = new Map();
      await Promise.all(
        attemptQuizIds.map(async (quizId) => {
          const [qRows] = await studentPool.execute(
            'SELECT question_id, question_type, question_text, image_path, options, correct_option, answer_key, points, sort_order FROM course_quiz_questions WHERE quiz_id=? ORDER BY sort_order ASC, question_id ASC',
            [quizId]
          );
          questionsByQuiz.set(quizId, qRows);
        })
      );

      const attempts = [];
      for (const att of attemptRows) {
        const qRows = questionsByQuiz.get(att.quiz_id) || [];
        const parsedAnswers = parseJsonMap(att.answers);
        const parsedQuestionScores = parseJsonMap(att.question_scores);

        let totalMaxPoints = 0;
        const questions = qRows.map((q) => {
          totalMaxPoints += Number(q.points ?? 10);
          return decodeQuestionAnswer({ q, rawAns: parsedAnswers[String(q.question_id)], parsedQuestionScores });
        });

        const parsedLogsRaw = parseJsonMap(att.session_violation_logs);
        const parsedViolationLogs = Array.isArray(parsedLogsRaw) ? parsedLogsRaw : [];
        const effViolCount = Math.max(Number(att.violation_count || 0), Number(att.session_violation_count || 0));
        const isAutoSub =
          Boolean(Number(att.is_auto_submit || 0)) || effViolCount > Number(att.max_tab_violations ?? 3);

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
          questions,
        });
      }

      res.json({ student, course: mysqlCourse, attempts });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:npk/all-quiz-attempts', requirePermission('grades.view'), async (req, res, next) => {
    const idParsed = identitySchema.pick({ npk: true }).safeParse({ npk: req.params.npk });
    if (!idParsed.success) {
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'NPK student tidak valid.' } });
    }
    try {
      const accessRes = await db.pool
        .request()
        .input('isAdmin', db.sql.Bit, req.user.role !== 'teacher')
        .input('teacher', db.sql.VarChar(50), req.user.sub)
        .query(`SELECT c.course_id, c.course_code, c.title, c.category
          FROM dbo.courses c
          WHERE c.status='active' AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher)`);
      const accessibleCourses = accessRes.recordset || [];
      const accessibleMap = new Map(accessibleCourses.map((c) => [c.course_code, c]));

      const studentPool = studentAuth.getStudentManagementPool();
      if (!studentPool) {
        return res
          .status(503)
          .json({ error: { code: 'STUDENT_DB_UNAVAILABLE', message: 'Database student belum tersedia.' } });
      }
      const [stuRows] = await studentPool.execute(
        'SELECT student_id, npk, fullname, department, position_name FROM student_accounts WHERE npk=? LIMIT 1',
        [idParsed.data.npk]
      );
      let student = stuRows[0] || null;
      if (!accessibleCourses.length) {
        if (!student)
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Akun student tidak ditemukan.' } });
        return res.json({ student, attempts: [] });
      }

      const courseCodes = accessibleCourses.map((c) => c.course_code);
      const coursePh = courseCodes.map(() => '?').join(',');
      const [attRows] = await studentPool.execute(
        `
        SELECT a.attempt_id, a.quiz_id, a.score, a.correct_count, a.total_questions, a.answers, a.question_scores,
          a.student_npk, a.student_name, a.student_department, a.student_position,
          a.grader_feedback, COALESCE(a.score_released, 0) AS score_released, a.released_at, a.released_by,
          COALESCE(a.is_auto_submit, 0) AS is_auto_submit, COALESCE(a.violation_count, 0) AS violation_count,
          a.submitted_at, q.quiz_type, q.session_id, q.title AS quiz_title, q.passing_score, q.max_tab_violations,
          c.course_id, c.course_code, c.title AS mysql_course_title, c.category,
          COALESCE(e.progress, 0) AS course_progress, e.enrollment_status,
          cs.title AS session_title, cs.session_category,
          (SELECT s2.violation_count FROM course_quiz_attempt_sessions s2
           WHERE s2.quiz_id = a.quiz_id AND s2.student_id = a.student_id ORDER BY s2.started_at DESC LIMIT 1) AS session_violation_count
        FROM course_quiz_attempts a
        JOIN course_quizzes q ON q.quiz_id = a.quiz_id
        JOIN courses c ON c.course_id = q.course_id
        LEFT JOIN student_accounts s ON s.student_id = a.student_id
        LEFT JOIN course_enrollments e ON (e.student_id = a.student_id OR (e.student_id IS NULL AND e.student_npk = a.student_npk)) AND e.course_id = q.course_id
        LEFT JOIN course_sessions cs ON cs.course_id = q.course_id AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
        WHERE COALESCE(s.npk, a.student_npk) = ? AND c.course_code IN (${coursePh}) AND q.status <> 'inactive'
        ORDER BY a.submitted_at DESC, a.attempt_id DESC
      `,
        [idParsed.data.npk, ...courseCodes]
      );
      if (!student) {
        if (!attRows.length)
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Akun student tidak ditemukan.' } });
        student = {
          student_id: null,
          npk: idParsed.data.npk,
          fullname: attRows[0].student_name || idParsed.data.npk,
          department: attRows[0].student_department || '',
          position_name: attRows[0].student_position || '',
        };
      }
      if (!attRows.length) return res.json({ student, attempts: [] });

      const quizIds = Array.from(new Set(attRows.map((a) => a.quiz_id)));
      const qPh = quizIds.map(() => '?').join(',');
      const [qRows] = await studentPool.execute(
        `
        SELECT quiz_id, question_id, question_type, points, correct_option
        FROM course_quiz_questions WHERE quiz_id IN (${qPh}) ORDER BY sort_order ASC, question_id ASC
      `,
        quizIds
      );

      const questionsByQuiz = new Map();
      for (const q of qRows) {
        if (!questionsByQuiz.has(q.quiz_id)) questionsByQuiz.set(q.quiz_id, []);
        questionsByQuiz.get(q.quiz_id).push(q);
      }

      const attempts = attRows.map((att) =>
        formatAttemptSummaryRow(att, questionsByQuiz.get(att.quiz_id) || [], accessibleMap)
      );

      res.json({ student, attempts });
    } catch (error) {
      next(error);
    }
  });
}

module.exports = { registerGradeQuizAnswerRoutes };
