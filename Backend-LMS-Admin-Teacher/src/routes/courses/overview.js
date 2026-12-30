const { sql, pool } = require('../../config/database');
const { encodePublicId } = require('../../utils/public-route-id');
const { getQuizStore } = require('../../services/quiz-store');
const { getStudentManagementPool } = require('../../services/student-auth');
const { getActiveLearnersForCourse } = require('./helpers');

async function loadOverviewTargetStudents(courseId) {
  const targetRes = await pool
    .request()
    .input('id', sql.BigInt, courseId)
    .query('SELECT student_npk, created_at FROM dbo.course_target_students WHERE course_id=@id ORDER BY id');
  const targetStudents = targetRes.recordset.map((r) => ({ npk: r.student_npk, fullname: r.student_npk }));
  const studentPool = getStudentManagementPool();
  if (!studentPool || !targetStudents.length) return targetStudents;
  try {
    const npks = targetStudents.map((t) => t.npk);
    const [stuRows] = await studentPool.query(
      `SELECT npk,fullname,department FROM student_accounts WHERE npk IN (${npks.map(() => '?').join(',')})`,
      npks
    );
    const map = new Map(stuRows.map((s) => [s.npk, s]));
    return targetStudents.map((t) => ({
      npk: t.npk,
      fullname: map.get(t.npk)?.fullname || t.npk,
      department: map.get(t.npk)?.department || '',
    }));
  } catch {
    return targetStudents;
  }
}

async function loadOverviewQuizzes(courseCode, sessions, hideDrafts) {
  let quiz = null;
  const moduleQuizzes = {};
  try {
    const store = getQuizStore();
    const [quizRows] = await store.execute(
      `SELECT q.quiz_id,q.session_id,q.quiz_type,q.title,q.description,q.passing_score,q.max_tab_violations,q.status,q.updated_at
       FROM course_quizzes q JOIN courses c ON c.course_id=q.course_id WHERE c.course_code=?`,
      [courseCode]
    );
    const visibleSessionIds = new Set(sessions.map((s) => String(s.session_id)));
    const quizIds = quizRows.map((qz) => qz.quiz_id).filter(Boolean);
    const questionsByQuiz = new Map();
    if (quizIds.length) {
      const ph = quizIds.map(() => '?').join(',');
      const [allQuestions] = await store.execute(
        `SELECT quiz_id,question_id,question_type,question_text AS text,image_path,options,correct_option,answer_key,points,sort_order
         FROM course_quiz_questions WHERE quiz_id IN (${ph}) ORDER BY quiz_id,sort_order,question_id`,
        quizIds
      );
      for (const q of allQuestions) {
        if (!questionsByQuiz.has(q.quiz_id)) questionsByQuiz.set(q.quiz_id, []);
        questionsByQuiz.get(q.quiz_id).push(q);
      }
    }
    for (const qz of quizRows) {
      const questions = questionsByQuiz.get(qz.quiz_id) || [];
      const formatted = {
        ...qz,
        passing_score: Number(qz.passing_score ?? 75),
        max_tab_violations: Number(qz.max_tab_violations ?? 3),
        total_points: Number(questions.reduce((acc, q) => acc + Number(q.points ?? 0), 0).toFixed(2)),
        questions: questions.map((q) => ({
          ...q,
          question_type: q.question_type || 'pg',
          image_path: q.image_path || null,
          options: typeof q.options === 'string' ? JSON.parse(q.options) : q.options || [],
          correct_option: Number(q.correct_option ?? 0),
          answer_key: q.answer_key || null,
          points: Number(q.points ?? 10),
        })),
      };
      if (qz.quiz_type === 'module_quiz' && Number(qz.session_id) > 0) {
        if (!hideDrafts || visibleSessionIds.has(String(qz.session_id))) {
          moduleQuizzes[String(qz.session_id)] = formatted;
        }
      } else if (!quiz) {
        quiz = formatted;
      }
    }
  } catch (err) {
    console.warn('Overview quiz load skipped:', err?.message || err);
  }
  return { quiz, moduleQuizzes };
}

async function loadLatestReviewEmailDelivery(courseId) {
  try {
    const linkRes = await pool.request().input('id', sql.BigInt, courseId).query(`
      SELECT TOP 1 l.link_id, l.reviewer_npk, rev.fullname AS reviewer_name,
        COALESCE(l.recipient_email, rev.email) AS recipient_email,
        l.email_delivery_status, l.email_message_id, l.email_smtp_response,
        l.email_mx_hosts, l.email_error, l.email_sent_at, l.used_at, l.expires_at, l.created_at
      FROM dbo.course_review_links l
      LEFT JOIN dbo.employee_accounts rev ON rev.employee_npk = l.reviewer_npk
      WHERE l.course_id = @id
      ORDER BY l.link_id DESC
    `);
    const latest = linkRes.recordset[0];
    if (!latest) return null;
    return {
      linkId: latest.link_id,
      reviewerNpk: latest.reviewer_npk,
      reviewerName: latest.reviewer_name || null,
      recipientEmail: latest.recipient_email || null,
      status: latest.used_at ? 'opened' : latest.email_delivery_status || 'unknown',
      rawStatus: latest.email_delivery_status || null,
      messageId: latest.email_message_id || null,
      smtpResponse: latest.email_smtp_response || null,
      mxHosts: latest.email_mx_hosts
        ? String(latest.email_mx_hosts)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
      error: latest.email_error || null,
      sentAt: latest.email_sent_at || latest.created_at || null,
      usedAt: latest.used_at || null,
      expiresAt: latest.expires_at || null,
    };
  } catch {
    return null;
  }
}

// Loads the complete course payload (metadata, sessions, materials, target students, quizzes, learners, email status).
async function loadCourseOverview(
  courseId,
  { includeSubmissions = true, user = null, excludeDraftSessions = null } = {}
) {
  const hideDrafts = excludeDraftSessions ?? user?.role === 'reviewer';
  const courseResult = await pool.request().input('id', sql.BigInt, courseId)
    .query(`SELECT c.course_id,c.course_code,c.title,c.description,c.category,c.target_division,c.target_department_id,c.enrollment_scope,
      c.validity_days,c.recertify_course_id,
      c.review_status,c.reviewer_npk,c.reviewer_comment,c.admin_comment,c.reviewed_at,c.published_at,
      c.thumbnail_path,c.status,c.created_at,c.updated_at,
      c.created_by,c.updated_by,
      c.assigned_trainer_npk,COALESCE(trainer.fullname, c.assigned_trainer_name, c.assigned_trainer_npk) AS assigned_trainer_name,
      COALESCE(creator.fullname, c.created_by_name, c.created_by) AS created_by_name,creator.role AS created_by_role,
      updater.fullname AS submitted_by_name,updater.role AS submitted_by_role,
      COALESCE(rev.fullname, c.reviewer_name, c.reviewer_npk) AS reviewer_name
      FROM dbo.courses c
      LEFT JOIN dbo.employee_accounts trainer ON trainer.employee_npk=c.assigned_trainer_npk
      LEFT JOIN dbo.employee_accounts rev ON rev.employee_npk=c.reviewer_npk
      LEFT JOIN dbo.employee_accounts updater ON updater.employee_npk=c.updated_by
      LEFT JOIN dbo.employee_accounts creator ON creator.employee_npk=c.created_by
      WHERE c.course_id=@id`);
  const course = courseResult.recordset[0];
  if (!course) return null;
  course.id = course.course_id;
  course.public_id = encodePublicId('course', course.course_id);
  course.review_status = course.review_status || 'draft';
  course.enrollment_scope = course.enrollment_scope || 'all';
  const prereqRes = await pool
    .request()
    .input('cid', sql.BigInt, courseId)
    .query(
      'SELECT prerequisite_course_id FROM dbo.course_prerequisites WHERE course_id=@cid ORDER BY prerequisite_course_id'
    );
  course.prerequisite_course_ids = prereqRes.recordset.map((r) => Number(r.prerequisite_course_id));

  const draftClause = hideDrafts ? "AND status='active'" : '';
  const draftSessionJoinClause = hideDrafts ? "AND s.status='active'" : '';
  const [sessionsResult, materialResult] = await Promise.all([
    pool.request().input('id', sql.BigInt, courseId)
      .query(`SELECT session_id,title,session_category,sort_order,status,created_at FROM dbo.course_sessions
        WHERE course_id=@id ${draftClause}
        ORDER BY CASE session_category WHEN 'pretest' THEN 1 WHEN 'modul' THEN 2 WHEN 'posttest' THEN 3 ELSE 2 END, sort_order, session_id`),
    pool.request().input('id', sql.BigInt, courseId)
      .query(`SELECT m.material_id,m.session_id,m.title,m.material_type,m.content,m.file_path,
        ISNULL(m.min_read_minutes, 1) AS min_read_minutes,
        COALESCE(m.original_file_name, ms.original_file_name) AS original_file_name,m.sort_order,m.created_at
        FROM dbo.course_materials m JOIN dbo.course_sessions s ON s.session_id=m.session_id
        LEFT JOIN dbo.material_submissions ms ON ms.published_material_id=m.material_id AND ms.status='published'
        WHERE s.course_id=@id ${draftSessionJoinClause}
        ORDER BY s.sort_order,s.session_id,m.sort_order,m.material_id`),
  ]);

  const sessions = sessionsResult.recordset.map((session) => ({
    ...session,
    materials: materialResult.recordset
      .filter((material) => material.session_id === session.session_id)
      .map((material) => ({
        material_id: material.material_id,
        title: material.title,
        material_type: material.material_type,
        min_read_minutes: Number(material.min_read_minutes ?? 1),
        content: material.content,
        sort_order: material.sort_order,
        created_at: material.created_at,
        original_file_name: material.original_file_name || null,
        fileUrl: material.file_path ? `/material-workflow/published/${material.material_id}/file` : null,
      })),
  }));

  const [targetStudents, { quiz, moduleQuizzes }, emailDelivery] = await Promise.all([
    loadOverviewTargetStudents(courseId),
    loadOverviewQuizzes(course.course_code, sessions, hideDrafts),
    loadLatestReviewEmailDelivery(courseId),
  ]);

  let submissions = [];
  if (includeSubmissions && user) {
    const submissionsResult = await pool
      .request()
      .input('id', sql.BigInt, courseId)
      .input('npk', sql.VarChar(50), user.sub)
      .input('isAdmin', sql.Bit, user.role === 'admin')
      .query(`SELECT ms.submission_id,ms.session_id,ms.title,ms.material_type,ms.content,ms.original_file_name,
        ms.status,ms.submitted_by,COALESCE(submitter.fullname, ms.submitter_name, ms.submitted_by) AS submitter_name,ms.reviewer_npk,COALESCE(reviewer.fullname, ms.reviewer_name, ms.reviewer_npk) AS reviewer_name,
        ms.reviewer_comment,ms.admin_comment,ms.created_at,ms.published_material_id
        FROM dbo.material_submissions ms JOIN dbo.course_sessions s ON s.session_id=ms.session_id
        LEFT JOIN dbo.employee_accounts submitter ON submitter.employee_npk=ms.submitted_by
        LEFT JOIN dbo.employee_accounts reviewer ON reviewer.employee_npk=ms.reviewer_npk
        WHERE s.course_id=@id AND (@isAdmin=1 OR ms.submitted_by=@npk) ORDER BY ms.created_at DESC`);
    submissions = submissionsResult.recordset;
  }

  let activeLearnersCount = 0;
  try {
    const activeInfo = await getActiveLearnersForCourse(course.course_code);
    activeLearnersCount = activeInfo.count;
  } catch (err) {
    console.warn('Active learners lookup skipped:', err?.message || err);
  }

  return {
    course: { ...course, active_learners_count: activeLearnersCount },
    sessions,
    targetStudents,
    quiz,
    moduleQuizzes,
    submissions,
    emailDelivery,
  };
}

// Creates or updates the course's Post Test in MySQL inline during course create/edit.
async function upsertCourseQuizInline(courseRow, quizData, actorNpk) {
  if (!quizData || !Array.isArray(quizData.questions) || quizData.questions.length === 0) return null;
  const store = getQuizStore();
  const isPublished = (courseRow.review_status || 'draft') === 'published';
  await store.execute(
    `INSERT INTO courses(course_code,title,description,category,target_division,enrollment_scope,status)
     VALUES(?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE title=VALUES(title),description=VALUES(description),category=VALUES(category),target_division=VALUES(target_division),enrollment_scope=VALUES(enrollment_scope)`,
    [
      courseRow.course_code,
      courseRow.title,
      courseRow.description || '',
      ['Wajib', 'Pilihan'].includes(courseRow.category) ? courseRow.category : 'Wajib',
      courseRow.target_division || null,
      courseRow.enrollment_scope === 'specific' ? 'specific' : 'all',
      isPublished ? 'active' : 'inactive',
    ]
  );
  const [cRows] = await store.execute('SELECT course_id FROM courses WHERE course_code=? LIMIT 1', [
    courseRow.course_code,
  ]);
  if (!cRows.length) return null;

  const conn = await store.getConnection();
  try {
    await conn.beginTransaction();
    const [existing] = await conn.execute(
      "SELECT quiz_id FROM course_quizzes WHERE course_id=? AND quiz_type='post_test' AND session_id=0 FOR UPDATE",
      [cRows[0].course_id]
    );
    let quizId;
    if (existing.length) {
      quizId = existing[0].quiz_id;
      await conn.execute(
        'UPDATE course_quizzes SET title=?,description=?,passing_score=?,max_tab_violations=?,status=?,updated_by=? WHERE quiz_id=?',
        [
          quizData.title,
          quizData.description || null,
          quizData.passingScore ?? 75,
          Number(quizData.maxTabViolations ?? 3),
          quizData.status || 'published',
          actorNpk,
          quizId,
        ]
      );
      await conn.execute('DELETE FROM course_quiz_questions WHERE quiz_id=?', [quizId]);
    } else {
      const [created] = await conn.execute(
        "INSERT INTO course_quizzes(course_id,session_id,quiz_type,title,description,passing_score,max_tab_violations,status,created_by,updated_by) VALUES(?,0,'post_test',?,?,?,?,?,?,?)",
        [
          cRows[0].course_id,
          quizData.title,
          quizData.description || null,
          quizData.passingScore ?? 75,
          Number(quizData.maxTabViolations ?? 3),
          quizData.status || 'published',
          actorNpk,
          actorNpk,
        ]
      );
      quizId = created.insertId;
    }
    await conn.execute('UPDATE course_quizzes SET max_tab_violations=?,updated_by=? WHERE course_id=?', [
      Number(quizData.maxTabViolations ?? 3),
      actorNpk,
      cRows[0].course_id,
    ]);
    const questionValues = [];
    const questionParams = [];
    for (const [idx, q] of quizData.questions.entries()) {
      const qType = q.questionType || 'pg';
      const qPoints = Number(q.points ?? 10);
      questionValues.push('(?,?,?,?,?,?,?,?,?)');
      questionParams.push(
        quizId,
        qType,
        q.text,
        q.imagePath || null,
        JSON.stringify(qType === 'pg' ? q.options || [] : []),
        qType === 'pg' ? (q.correctOption ?? 0) : 0,
        q.answerKey || null,
        qPoints,
        idx + 1
      );
    }
    if (questionValues.length) {
      await conn.execute(
        `INSERT INTO course_quiz_questions(quiz_id,question_type,question_text,image_path,options,correct_option,answer_key,points,sort_order) VALUES ${questionValues.join(',')}`,
        questionParams
      );
    }
    await conn.commit();
    return quizId;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  loadCourseOverview,
  upsertCourseQuizInline,
};
