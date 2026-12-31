const { z } = require('zod');
const { requirePermission } = require('../../middleware/auth');
const {
  db,
  studentAuth,
  trustedWriteOrigin,
  identitySchema,
  gradeSchema,
  releaseSchema,
  bulkStudentReleaseSchema,
  syncReleasedPostTestEnrollment,
  notifyStudentGradePublished,
  guardReleaseAttemptRows,
  resolveAuthorizedGradeContext,
} = require('./helpers');

// Loads active courses owned by or visible to the authenticated staff member.
async function loadAccessibleCourseMap(user) {
  const accessRes = await db.pool
    .request()
    .input('isAdmin', db.sql.Bit, user.role !== 'teacher')
    .input('teacher', db.sql.VarChar(50), user.sub).query(`SELECT c.course_id, c.course_code, c.title
      FROM dbo.courses c
      WHERE c.status='active' AND (@isAdmin=1 OR c.created_by=@teacher OR c.assigned_trainer_npk=@teacher)`);
  return new Map(accessRes.recordset.map((c) => [c.course_code, c]));
}

function validateReleaseInputs(body) {
  const parsed = releaseSchema.safeParse(body);
  if (!parsed.success) {
    return { error: { status: 400, code: 'INVALID_INPUT', message: 'Pilih course dan target student yang valid.' } };
  }
  const { courseScope, courseCode, courseCodes, mode, studentNpks, attemptId, forceResend } = parsed.data;
  const requestedCodes = Array.from(
    new Set([...(courseCode ? [courseCode] : []), ...(Array.isArray(courseCodes) ? courseCodes : [])])
  );
  if (courseScope !== 'all_courses' && requestedCodes.length === 0) {
    return {
      error: { status: 400, code: 'INVALID_INPUT', message: 'Pilih minimal satu course atau pilih mode Semua Course.' },
    };
  }
  const cleanStudentNpks = Array.from(
    new Set((Array.isArray(studentNpks) ? studentNpks : []).map((s) => String(s).trim()).filter(Boolean))
  );
  if (mode === 'selected' && cleanStudentNpks.length === 0 && !attemptId) {
    return {
      error: { status: 400, code: 'INVALID_INPUT', message: 'Pilih minimal satu student untuk publikasi nilai.' },
    };
  }
  return { courseScope, requestedCodes, mode, cleanStudentNpks, attemptId, forceResend };
}

function buildReleaseFilterSql({ attemptId, mode, cleanStudentNpks, targetCourseCodes }) {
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
  filterSql += ` AND (
    SELECT COUNT(DISTINCT q2.quiz_id) FROM course_quizzes q2
    WHERE q2.course_id = q.course_id AND q2.status <> 'inactive'
      AND EXISTS (SELECT 1 FROM course_quiz_questions qq2 WHERE qq2.quiz_id = q2.quiz_id)
  ) > 0 AND (
    SELECT COUNT(DISTINCT a2.quiz_id) FROM course_quiz_attempts a2
    JOIN course_quizzes q3 ON q3.quiz_id = a2.quiz_id
    WHERE a2.student_id = a.student_id AND q3.course_id = q.course_id AND q3.status <> 'inactive'
      AND EXISTS (SELECT 1 FROM course_quiz_questions qq3 WHERE qq3.quiz_id = q3.quiz_id)
  ) >= (
    SELECT COUNT(DISTINCT q4.quiz_id) FROM course_quizzes q4
    WHERE q4.course_id = q.course_id AND q4.status <> 'inactive'
      AND EXISTS (SELECT 1 FROM course_quiz_questions qq4 WHERE qq4.quiz_id = q4.quiz_id)
  )`;
  return { filterSql, params };
}

async function computeManualMapAndCheckWeights(studentPool, rows) {
  const matchedCourseCodes = Array.from(new Set(rows.map((r) => r.course_code)));
  const matchedCoursePh = matchedCourseCodes.map(() => '?').join(',');
  const [quizWeightChecks] = await studentPool.execute(
    `
    SELECT q.quiz_id, c.course_code, q.title AS quiz_title,
      COUNT(qq.question_id) AS q_count, COALESCE(SUM(qq.points), 0) AS total_points
    FROM course_quizzes q
    JOIN courses c ON c.course_id = q.course_id
    LEFT JOIN course_quiz_questions qq ON qq.quiz_id = q.quiz_id
    WHERE c.course_code IN (${matchedCoursePh}) AND q.status <> 'inactive'
    GROUP BY q.quiz_id, c.course_code, q.title HAVING q_count > 0
  `,
    matchedCourseCodes
  );
  const invalidWeightList = quizWeightChecks.filter((q) => Math.abs(Number(q.total_points || 0) - 100) > 0.01);
  if (invalidWeightList.length > 0) {
    const sample = invalidWeightList
      .slice(0, 3)
      .map((q) => `${q.course_code} — ${q.quiz_title} (${Number(q.total_points || 0)} poin)`)
      .join('; ');
    return {
      weightError: {
        code: 'INVALID_QUIZ_TOTAL_POINTS',
        message: `Publikasi dibatalkan: total bobot soal evaluasi harus tepat 100 poin (${sample}).`,
      },
    };
  }
  const matchedQuizIds = Array.from(new Set(rows.map((r) => r.quiz_id)));
  const quizIdPh = matchedQuizIds.map(() => '?').join(',');
  const [manualQList] = await studentPool.execute(
    `SELECT quiz_id, question_id FROM course_quiz_questions WHERE quiz_id IN (${quizIdPh}) AND question_type <> 'pg'`,
    matchedQuizIds
  );
  const manualByQuiz = new Map();
  for (const mq of manualQList) {
    if (!manualByQuiz.has(mq.quiz_id)) manualByQuiz.set(mq.quiz_id, []);
    manualByQuiz.get(mq.quiz_id).push(String(mq.question_id));
  }
  return { manualByQuiz };
}

async function syncAndNotifyStudentCourses({ studentPool, byKey, courseTitleResolver, actor, feedbackOverride }) {
  await Promise.all(
    Array.from(byKey.values(), async (stuAttempts) => {
      const npk = stuAttempts[0].student_npk;
      const cCode = stuAttempts[0].course_code;
      const cTitle = courseTitleResolver(cCode);
      const postTest = stuAttempts.find((a) => a.quiz_type === 'post_test' || Number(a.session_id || 0) === 0);
      if (postTest) {
        await syncReleasedPostTestEnrollment({
          studentPool,
          npk,
          courseCode: cCode,
          studentId: postTest.student_id,
          courseId: postTest.course_id,
          score: postTest.score,
          passingScore: postTest.passing_score,
          feedback: feedbackOverride || postTest.grader_feedback,
          actorNpk: actor.sub,
        });
      }
      await notifyStudentGradePublished({
        studentPool,
        studentNpk: npk,
        courseTitle: cTitle,
        courseCode: cCode,
        fallbackSummary: stuAttempts,
        actor,
      }).catch((err) => console.error('Grade release notification failed:', err.message));
    })
  );
}

function buildUpdateQuestionScores(inputData, qRows) {
  let finalScore = Number(inputData.score ?? 0);
  if (!inputData.questionResults || Object.keys(inputData.questionResults).length === 0) {
    return {
      finalScore,
      qScoresJson: inputData.questionScores ? JSON.stringify({ ...inputData.questionScores }) : null,
      computedCorrectCount: null,
    };
  }
  const qScoresMap = {};
  let computedSum = 0;
  let correctCnt = 0;
  for (const qRow of qRows) {
    const qKey = String(qRow.question_id);
    if (Object.hasOwn(inputData.questionResults, qKey)) {
      const ok = Boolean(inputData.questionResults[qKey]);
      const pts = ok ? Number(qRow.points ?? 0) : 0;
      qScoresMap[qKey] = Number(pts.toFixed(2));
      computedSum += pts;
      if (ok) correctCnt += 1;
    }
  }
  finalScore = Math.min(100, Number(computedSum.toFixed(2)));
  return { finalScore, qScoresJson: JSON.stringify(qScoresMap), computedCorrectCount: correctCnt };
}

// Registers evaluation grading and score release endpoints.
function registerGradeReleaseRoutes(router) {
  router.post('/release', requirePermission('grades.edit'), trustedWriteOrigin, async (req, res, next) => {
    const validated = validateReleaseInputs(req.body);
    if (validated.error) {
      return res
        .status(validated.error.status)
        .json({ error: { code: validated.error.code, message: validated.error.message } });
    }
    const { courseScope, requestedCodes, mode, cleanStudentNpks, attemptId, forceResend } = validated;

    try {
      const accessibleMap = await loadAccessibleCourseMap(req.user);
      if (courseScope !== 'all_courses') {
        const unauthorizedCodes = requestedCodes.filter((code) => !accessibleMap.has(code));
        if (unauthorizedCodes.length > 0) {
          return res.status(404).json({
            error: {
              code: 'NOT_FOUND',
              message: `Kursus ${unauthorizedCodes.join(', ')} tidak ditemukan atau di luar akses Anda.`,
            },
          });
        }
      }
      const targetCourses =
        courseScope === 'all_courses'
          ? Array.from(accessibleMap.values())
          : requestedCodes.map((code) => accessibleMap.get(code)).filter(Boolean);
      if (!targetCourses.length) {
        return res
          .status(404)
          .json({ error: { code: 'NOT_FOUND', message: 'Kursus tidak ditemukan atau di luar akses Anda.' } });
      }

      const studentPool = studentAuth.getStudentManagementPool();
      if (!studentPool) {
        return res
          .status(503)
          .json({ error: { code: 'STUDENT_DB_UNAVAILABLE', message: 'Database student belum tersedia.' } });
      }

      const targetCourseCodes = targetCourses.map((c) => c.course_code);
      const courseTitleMap = new Map(targetCourses.map((c) => [c.course_code, c.title || c.course_code]));
      const coursePlaceholders = targetCourseCodes.map(() => '?').join(',');
      const { filterSql, params } = buildReleaseFilterSql({ attemptId, mode, cleanStudentNpks, targetCourseCodes });

      const [rows] = await studentPool.execute(
        `
        SELECT a.attempt_id, a.quiz_id, a.student_id, a.score, a.grader_feedback, a.question_scores,
          COALESCE(a.score_released, 0) AS score_released,
          COALESCE(s.npk, a.student_npk) AS student_npk,
          COALESCE(s.fullname, a.student_name, a.student_npk) AS student_name,
          c.course_code, q.course_id, q.quiz_type, q.session_id, q.title AS quiz_title, q.passing_score, cs.session_category
        FROM course_quiz_attempts a
        JOIN course_quizzes q ON q.quiz_id = a.quiz_id
        JOIN courses c ON c.course_id = q.course_id
        LEFT JOIN student_accounts s ON s.student_id = a.student_id
        JOIN course_enrollments e ON (e.student_id = a.student_id OR (a.student_id IS NULL AND e.student_id IS NULL AND e.student_npk = a.student_npk)) AND e.course_id = q.course_id
        LEFT JOIN course_sessions cs ON cs.course_id = q.course_id AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
        WHERE c.course_code IN (${coursePlaceholders}) ${filterSql}
        ORDER BY a.attempt_id ASC
      `,
        params
      );

      if (!rows.length) {
        return res.status(404).json({
          error: {
            code: 'NO_ATTEMPTS',
            message:
              'Belum ada student yang memenuhi syarat publikasi nilai (progres materi 100% dan seluruh evaluasi Pretest/Quiz/Post Test sudah dikerjakan).',
          },
        });
      }

      const checkRes = await computeManualMapAndCheckWeights(studentPool, rows);
      if (checkRes.weightError) return res.status(422).json({ error: checkRes.weightError });
      if (
        !guardReleaseAttemptRows(res, {
          rows,
          manualByQuiz: checkRes.manualByQuiz,
          forceResend,
          includeStudentName: true,
          alreadyReleasedMessage:
            'Seluruh nilai evaluasi pada course dan student terpilih sudah dipublikasikan sebelumnya.',
        })
      )
        return;

      const attemptIds = rows.map((r) => r.attempt_id);
      const idPlaceholders = attemptIds.map(() => '?').join(',');
      await studentPool.execute(
        `UPDATE course_quiz_attempts SET score_released = 1, released_at = COALESCE(released_at, UTC_TIMESTAMP()), released_by = ?
         WHERE attempt_id IN (${idPlaceholders})`,
        [req.user.sub, ...attemptIds]
      );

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

      await syncAndNotifyStudentCourses({
        studentPool,
        byKey: byStudentCourse,
        courseTitleResolver: (cCode) => courseTitleMap.get(cCode) || cCode,
        actor: req.user,
      });

      res.json({
        released: true,
        releasedAttempts: attemptIds.length,
        releasedStudents: uniqueStudents.size,
        releasedCourses: uniqueCourses.size,
      });
    } catch (error) {
      next(error);
    }
  });

  router.patch(
    '/:npk/:courseCode/quiz-attempts/:attemptId',
    requirePermission('grades.edit'),
    trustedWriteOrigin,
    async (req, res, next) => {
      const identity = identitySchema.safeParse(req.params);
      const attemptId = z.coerce.number().int().positive().safeParse(req.params.attemptId);
      const input = gradeSchema.safeParse(req.body);
      if (!identity.success || !attemptId.success || !input.success) {
        return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Nilai harus antara 0 dan 100.' } });
      }
      try {
        const ctx = await resolveAuthorizedGradeContext({ params: req.params, user: req.user }, res);
        if (!ctx) return;
        const { courseAccessRow, studentPool } = ctx;
        const courseTitle = courseAccessRow.title || identity.data.courseCode;

        const [attRows] = await studentPool.execute(
          `
        SELECT a.attempt_id, a.quiz_id, a.student_id, COALESCE(a.score_released, 0) AS score_released,
          q.course_id, q.quiz_type, q.session_id, q.title AS quiz_title, q.passing_score, cs.session_category
        FROM course_quiz_attempts a
        JOIN course_quizzes q ON q.quiz_id = a.quiz_id
        LEFT JOIN student_accounts s ON s.student_id = a.student_id
        JOIN courses c ON c.course_id = q.course_id
        LEFT JOIN course_sessions cs ON cs.course_id = q.course_id AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
        WHERE a.attempt_id = ? AND COALESCE(s.npk, a.student_npk) = ? AND c.course_code = ? LIMIT 1
      `,
          [attemptId.data, identity.data.npk, identity.data.courseCode]
        );
        if (!attRows.length) {
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Percobaan quiz tidak ditemukan.' } });
        }

        const att = attRows[0];
        const shouldRelease = Boolean(input.data.releaseScore);
        const qRows =
          input.data.questionResults && Object.keys(input.data.questionResults).length > 0
            ? (
                await studentPool.execute('SELECT question_id, points FROM course_quiz_questions WHERE quiz_id = ?', [
                  att.quiz_id,
                ])
              )[0]
            : [];
        const { finalScore, qScoresJson, computedCorrectCount } = buildUpdateQuestionScores(input.data, qRows);

        await studentPool.execute(
          shouldRelease
            ? `UPDATE course_quiz_attempts SET score=?, correct_count=COALESCE(?, correct_count), question_scores=COALESCE(?, question_scores), grader_feedback=?,
               score_released=1, released_at=COALESCE(released_at, UTC_TIMESTAMP()), released_by=? WHERE attempt_id=?`
            : `UPDATE course_quiz_attempts SET score=?, correct_count=COALESCE(?, correct_count), question_scores=COALESCE(?, question_scores), grader_feedback=? WHERE attempt_id=?`,
          shouldRelease
            ? [finalScore, computedCorrectCount, qScoresJson, input.data.feedback || null, req.user.sub, att.attempt_id]
            : [finalScore, computedCorrectCount, qScoresJson, input.data.feedback || null, att.attempt_id]
        );

        const isPostTest = att.quiz_type === 'post_test' || Number(att.session_id || 0) === 0;
        const isNowReleased = shouldRelease || Boolean(Number(att.score_released || 0));
        if (isPostTest && isNowReleased) {
          await syncReleasedPostTestEnrollment({
            studentPool,
            npk: identity.data.npk,
            courseCode: identity.data.courseCode,
            studentId: att.student_id,
            courseId: att.course_id,
            score: finalScore,
            passingScore: att.passing_score,
            feedback: input.data.feedback,
            actorNpk: req.user.sub,
          });
        } else if (!isPostTest && isNowReleased) {
          await db.pool
            .request()
            .input('npk', db.sql.VarChar(50), identity.data.npk)
            .input('courseCode', db.sql.VarChar(30), identity.data.courseCode)
            .input('score', db.sql.Decimal(5, 2), finalScore)
            .input('feedback', db.sql.NVarChar(1000), input.data.feedback || null)
            .input('by', db.sql.VarChar(50), req.user.sub)
            .query(`UPDATE dbo.student_progress_snapshots SET score=@score, grade_feedback=COALESCE(@feedback, grade_feedback),
              graded_by=@by, graded_at=SYSUTCDATETIME(), synced_at=SYSUTCDATETIME()
            WHERE student_npk=@npk AND course_code=@courseCode`);
        }

        if (shouldRelease) {
          await notifyStudentGradePublished({
            studentPool,
            studentNpk: identity.data.npk,
            courseTitle,
            courseCode: identity.data.courseCode,
            fallbackSummary: [{ ...att, score: finalScore }],
            actor: req.user,
          }).catch((err) => console.error('Grade release notification failed:', err.message));
        }

        res.json({ updated: true, score: finalScore, attemptId: att.attempt_id, released: shouldRelease });
      } catch (error) {
        next(error);
      }
    }
  );

  router.post('/:npk/bulk-release', requirePermission('grades.edit'), trustedWriteOrigin, async (req, res, next) => {
    const idParsed = identitySchema.pick({ npk: true }).safeParse({ npk: req.params.npk });
    if (!idParsed.success)
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'NPK student tidak valid.' } });
    const parsed = bulkStudentReleaseSchema.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ error: { code: 'INVALID_INPUT', message: 'Pilih minimal satu ujian untuk dipublikasikan.' } });
    const uniqueAttemptIds = Array.from(new Set(parsed.data.attemptIds));
    const { feedback, forceResend } = parsed.data;

    try {
      const accessibleMap = await loadAccessibleCourseMap(req.user);
      if (!accessibleMap.size) {
        return res
          .status(404)
          .json({ error: { code: 'NOT_FOUND', message: 'Tidak ada course yang berada dalam akses Anda.' } });
      }
      const studentPool = studentAuth.getStudentManagementPool();
      if (!studentPool) {
        return res
          .status(503)
          .json({ error: { code: 'STUDENT_DB_UNAVAILABLE', message: 'Database student belum tersedia.' } });
      }

      const courseCodes = Array.from(accessibleMap.keys());
      const cPh = courseCodes.map(() => '?').join(',');
      const aPh = uniqueAttemptIds.map(() => '?').join(',');
      const [rows] = await studentPool.execute(
        `
        SELECT a.attempt_id, a.quiz_id, a.student_id, a.score, a.grader_feedback, a.question_scores,
          COALESCE(a.score_released, 0) AS score_released,
          COALESCE(s.npk, a.student_npk) AS student_npk,
          COALESCE(s.fullname, a.student_name, a.student_npk) AS student_name,
          c.course_code, q.course_id, q.quiz_type, q.session_id, q.title AS quiz_title, q.passing_score, cs.session_category
        FROM course_quiz_attempts a
        JOIN course_quizzes q ON q.quiz_id = a.quiz_id
        JOIN courses c ON c.course_id = q.course_id
        LEFT JOIN student_accounts s ON s.student_id = a.student_id
        LEFT JOIN course_sessions cs ON cs.course_id = q.course_id AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
        WHERE COALESCE(s.npk, a.student_npk) = ? AND a.attempt_id IN (${aPh}) AND c.course_code IN (${cPh})
        ORDER BY a.attempt_id ASC
      `,
        [idParsed.data.npk, ...uniqueAttemptIds, ...courseCodes]
      );
      if (rows.length !== uniqueAttemptIds.length) {
        return res
          .status(404)
          .json({ error: { code: 'NOT_FOUND', message: 'Sebagian ujian tidak ditemukan atau di luar akses Anda.' } });
      }

      const checkRes = await computeManualMapAndCheckWeights(studentPool, rows);
      if (checkRes.weightError) return res.status(422).json({ error: checkRes.weightError });
      if (
        !guardReleaseAttemptRows(res, {
          rows,
          manualByQuiz: checkRes.manualByQuiz,
          forceResend,
          includeStudentName: false,
          alreadyReleasedMessage: 'Semua ujian yang dicentang sudah berstatus Dipublikasikan sebelumnya.',
        })
      )
        return;

      await studentPool.execute(
        `UPDATE course_quiz_attempts SET score_released = 1, released_at = COALESCE(released_at, UTC_TIMESTAMP()), released_by = ?,
           grader_feedback = COALESCE(NULLIF(?, ''), grader_feedback) WHERE attempt_id IN (${aPh})`,
        [req.user.sub, feedback || '', ...uniqueAttemptIds]
      );

      const byCourse = new Map();
      for (const r of rows) {
        if (!byCourse.has(r.course_code)) byCourse.set(r.course_code, []);
        byCourse.get(r.course_code).push(r);
      }

      await syncAndNotifyStudentCourses({
        studentPool,
        byKey: byCourse,
        courseTitleResolver: (cCode) => accessibleMap.get(cCode)?.title || cCode,
        actor: req.user,
        feedbackOverride: feedback,
      });

      res.json({ released: true, releasedAttempts: rows.length, releasedCourses: byCourse.size });
    } catch (error) {
      next(error);
    }
  });
}

module.exports = { registerGradeReleaseRoutes };
