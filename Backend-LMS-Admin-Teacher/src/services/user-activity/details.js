const { z } = require('zod');
const { sql, pool } = require('../../config/database');
const { getStudentManagementPool } = require('../student-auth');
const {
  MAX_TIMELINE_ITEMS,
  SOURCE_LIMIT,
  JOB_TYPE_LABELS,
  createHttpError,
  toTimestamp,
  toIsoOrNull,
  parseJsonSafe,
  shortDeviceLabel,
  safeQuery,
  queryMssqlSafe,
  mapForumSectionItems,
} = require('./helpers');
const { buildStudentTimelineEvents } = require('./student-events');
const { buildStaffTimelineEvents } = require('./staff-events');

async function fetchStudentFullDetail(mssqlPool, mPool, stu) {
  const npk = String(stu.npk);
  const studentId = Number(stu.student_id);

  const [
    actRes,
    enrollRes,
    reqRes,
    matRes,
    attemptRes,
    sessionRes,
    scormRes,
    xapiRes,
    forumThreadsRes,
    forumRepliesRes,
    certRes,
    chatRes,
  ] = await Promise.all([
    safeQuery(
      mPool.execute(
        `SELECT activity_id, activity_type, description, created_at
         FROM activity_logs
         WHERE student_id = ?
         ORDER BY created_at DESC LIMIT ${SOURCE_LIMIT}`,
        [studentId]
      ),
      'student detail activity_logs',
      [[]]
    ),
    safeQuery(
      mPool.execute(
        `SELECT e.enrollment_id, c.course_id, c.course_code, c.title, c.category,
                e.progress, e.score, e.quiz_score, e.grade_feedback, e.graded_at,
                e.enrollment_status, e.opened_at, e.completed_at, e.created_at, e.updated_at
         FROM course_enrollments e
         JOIN courses c ON c.course_id = e.course_id
         WHERE e.student_id = ?
         ORDER BY COALESCE(e.updated_at, e.created_at) DESC LIMIT ${SOURCE_LIMIT}`,
        [studentId]
      ),
      'student detail enrollments',
      [[]]
    ),
    safeQuery(
      mPool.execute(
        `SELECT r.request_id, r.course_id, c.course_code, c.title, r.request_type,
                r.request_note, r.status, r.decision_by_npk, r.decision_note,
                r.requested_at, r.decided_at
         FROM course_enrollment_requests r
         LEFT JOIN courses c ON c.course_id = r.course_id
         WHERE r.student_id = ?
         ORDER BY COALESCE(r.decided_at, r.requested_at) DESC LIMIT 100`,
        [studentId]
      ),
      'student detail enrollment requests',
      [[]]
    ),
    safeQuery(
      mPool.execute(
        `SELECT mp.progress_id, mp.material_id, mp.progress_status, mp.opened_at,
                mp.reading_seconds, mp.last_active_at, mp.completed_at, mp.updated_at,
                m.title AS material_title, m.material_type, m.min_read_minutes,
                s.title AS session_title, c.course_code, c.title AS course_title
         FROM material_progress mp
         LEFT JOIN course_materials m ON m.material_id = mp.material_id
         LEFT JOIN course_sessions s ON s.session_id = m.session_id
         LEFT JOIN courses c ON c.course_id = s.course_id
         WHERE mp.student_id = ?
         ORDER BY GREATEST(COALESCE(mp.last_active_at, mp.updated_at), COALESCE(mp.opened_at, mp.updated_at)) DESC
         LIMIT ${SOURCE_LIMIT}`,
        [studentId]
      ),
      'student detail material_progress',
      [[]]
    ),
    safeQuery(
      mPool.execute(
        `SELECT qa.attempt_id, qa.quiz_id, qa.score, qa.score_released, qa.released_at, qa.released_by,
                qa.correct_count, qa.total_questions, qa.is_auto_submit, qa.violation_count,
                qa.grader_feedback, qa.submitted_at,
                q.title AS quiz_title, q.quiz_type, q.passing_score, q.duration_seconds, q.max_tab_violations,
                c.course_code, c.title AS course_title
         FROM course_quiz_attempts qa
         LEFT JOIN course_quizzes q ON q.quiz_id = qa.quiz_id
         LEFT JOIN courses c ON c.course_id = q.course_id
         WHERE qa.student_id = ?
         ORDER BY qa.submitted_at DESC LIMIT ${SOURCE_LIMIT}`,
        [studentId]
      ),
      'student detail quiz_attempts',
      [[]]
    ),
    safeQuery(
      mPool.execute(
        `SELECT qs.session_token, qs.quiz_id, qs.started_at, qs.expires_at, qs.status,
                qs.violation_count, qs.violation_logs, qs.created_at,
                q.title AS quiz_title, q.quiz_type, q.max_tab_violations,
                c.course_code, c.title AS course_title
         FROM course_quiz_attempt_sessions qs
         LEFT JOIN course_quizzes q ON q.quiz_id = qs.quiz_id
         LEFT JOIN courses c ON c.course_id = q.course_id
         WHERE qs.student_id = ?
         ORDER BY COALESCE(qs.started_at, qs.created_at) DESC LIMIT ${SOURCE_LIMIT}`,
        [studentId]
      ),
      'student detail quiz_sessions',
      [[]]
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 sa.attempt_id, sa.package_id, sp.title AS package_title, sa.lesson_status, sa.score_raw, sa.score_max, sa.total_time, sa.updated_at FROM dbo.scorm_attempts sa WITH (NOLOCK) LEFT JOIN dbo.scorm_packages sp WITH (NOLOCK) ON sp.package_id = sa.package_id WHERE sa.student_npk = @npk ORDER BY sa.updated_at DESC`,
      'student detail scorm_attempts',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 statement_id, verb_id, object_id, course_id, result_json, recorded_at FROM dbo.xapi_statements WITH (NOLOCK) WHERE actor_npk = @npk ORDER BY recorded_at DESC`,
      'student detail xapi_statements',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 thread_id, course_code, session_code, title, body, created_at FROM dbo.forum_threads WITH (NOLOCK) WHERE author_npk = @npk ORDER BY created_at DESC`,
      'student detail forum_threads',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 reply_id, thread_id, body, created_at FROM dbo.forum_replies WITH (NOLOCK) WHERE author_npk = @npk ORDER BY created_at DESC`,
      'student detail forum_replies',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 certificate_id, certificate_no, course_title, title, award_type, issued_by_name, issued_at, expires_at FROM dbo.student_certificates WITH (NOLOCK) WHERE student_npk = @npk ORDER BY issued_at DESC`,
      'student detail certificates',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 message_id, sender_name, sender_role, message_text, is_read, created_at FROM dbo.support_chat_messages WITH (NOLOCK) WHERE student_npk = @npk ORDER BY created_at DESC`,
      'student detail support_chat',
      npk
    ),
  ]);

  const actRows = actRes[0] || [];
  const enrollRows = enrollRes[0] || [];
  const requestRows = reqRes[0] || [];
  const matRows = matRes[0] || [];
  const attemptRows = attemptRes[0] || [];
  const sessionRows = sessionRes[0] || [];
  const scormRows = scormRes.recordset || [];
  const xapiRows = xapiRes.recordset || [];
  const forumThreads = forumThreadsRes.recordset || [];
  const forumReplies = forumRepliesRes.recordset || [];
  const certRows = certRes.recordset || [];
  const chatRows = chatRes.recordset || [];

  const timeline = buildStudentTimelineEvents({
    actRows,
    enrollRows,
    requestRows,
    matRows,
    attemptRows,
    sessionRows,
    scormRows,
    xapiRows,
    forumThreads,
    forumReplies,
    certRows,
    chatRows,
  })
    .filter((ev) => Boolean(ev.occurred_at))
    .sort((a, b) => toTimestamp(b.occurred_at) - toTimestamp(a.occurred_at))
    .slice(0, MAX_TIMELINE_ITEMS);

  const avgScore = attemptRows.length
    ? Number((attemptRows.reduce((sum, r) => sum + Number(r.score || 0), 0) / attemptRows.length).toFixed(1))
    : null;
  const totalReadingSeconds = matRows.reduce((sum, r) => sum + Number(r.reading_seconds || 0), 0);
  const violationsCount = Math.max(
    attemptRows.reduce((sum, r) => sum + Number(r.violation_count || 0), 0),
    sessionRows.reduce((sum, r) => sum + Number(r.violation_count || 0), 0)
  );

  return {
    user: {
      npk,
      fullname: stu.fullname || npk,
      email: stu.email || '',
      role: 'student',
      status: stu.status || 'active',
      department: stu.department || '',
      position: stu.position_name || '',
      plant: stu.plant || '',
      avatar_path: stu.avatar_path || null,
      created_at: toIsoOrNull(stu.created_at),
      last_activity_at: timeline[0]?.occurred_at || toIsoOrNull(stu.updated_at),
    },
    kind: 'student',
    stats: {
      total_events: timeline.length,
      total_courses: enrollRows.length,
      completed_courses: enrollRows.filter((r) => r.enrollment_status === 'completed').length,
      materials_opened: matRows.length,
      materials_completed: matRows.filter((r) => r.progress_status === 'completed').length,
      total_reading_seconds: totalReadingSeconds,
      exam_attempts: attemptRows.length,
      exam_sessions: sessionRows.length,
      avg_score: avgScore,
      violations_count: violationsCount,
      certificates_count: certRows.length,
      forum_count: forumThreads.length + forumReplies.length,
      chat_count: chatRows.length,
    },
    timeline,
    sections: {
      exams: {
        attempts: attemptRows.map((r) => ({
          attempt_id: r.attempt_id,
          quiz_title: r.quiz_title || 'Quiz',
          quiz_type: r.quiz_type || 'quiz',
          course_code: r.course_code || '',
          course_title: r.course_title || '',
          score: Number(r.score || 0),
          passing_score: Number(r.passing_score ?? 75),
          correct_count: Number(r.correct_count || 0),
          total_questions: Number(r.total_questions || 0),
          is_auto_submit: Boolean(r.is_auto_submit),
          violation_count: Number(r.violation_count || 0),
          score_released: Boolean(r.score_released),
          grader_feedback: r.grader_feedback || '',
          submitted_at: toIsoOrNull(r.submitted_at),
        })),
        sessions: sessionRows.map((r) => ({
          session_token: String(r.session_token || '').slice(0, 12),
          quiz_title: r.quiz_title || 'Quiz',
          quiz_type: r.quiz_type || 'quiz',
          course_code: r.course_code || '',
          status: r.status || 'active',
          violation_count: Number(r.violation_count || 0),
          violation_logs: parseJsonSafe(r.violation_logs, []),
          started_at: toIsoOrNull(r.started_at || r.created_at),
          expires_at: toIsoOrNull(r.expires_at),
        })),
      },
      courses: enrollRows.map((r) => ({
        enrollment_id: r.enrollment_id,
        course_code: r.course_code || '',
        title: r.title || '',
        category: r.category || '',
        enrollment_status: r.enrollment_status || 'active',
        progress: Number(r.progress || 0),
        score: r.score != null ? Number(r.score) : null,
        quiz_score: r.quiz_score != null ? Number(r.quiz_score) : null,
        grade_feedback: r.grade_feedback || '',
        opened_at: toIsoOrNull(r.opened_at),
        completed_at: toIsoOrNull(r.completed_at),
        updated_at: toIsoOrNull(r.updated_at),
      })),
      materials: matRows.map((r) => ({
        progress_id: r.progress_id,
        course_code: r.course_code || '',
        session_title: r.session_title || '',
        material_title: r.material_title || 'Materi',
        material_type: r.material_type || '',
        progress_status: r.progress_status || 'not_started',
        reading_seconds: Number(r.reading_seconds || 0),
        opened_at: toIsoOrNull(r.opened_at),
        last_active_at: toIsoOrNull(r.last_active_at || r.updated_at),
        completed_at: toIsoOrNull(r.completed_at),
      })),
      certificates: certRows.map((r) => ({
        certificate_id: r.certificate_id,
        certificate_no: r.certificate_no || '',
        course_title: r.course_title || r.title || '',
        award_type: r.award_type || 'course',
        issued_by_name: r.issued_by_name || '',
        issued_at: toIsoOrNull(r.issued_at),
        expires_at: toIsoOrNull(r.expires_at),
      })),
      requests: requestRows.map((r) => ({
        request_id: r.request_id,
        course_code: r.course_code || '',
        title: r.title || '',
        request_type: r.request_type || 'enroll',
        status: r.status || 'pending',
        decision_by_npk: r.decision_by_npk || '',
        decision_note: r.decision_note || '',
        requested_at: toIsoOrNull(r.requested_at),
        decided_at: toIsoOrNull(r.decided_at),
      })),
      scorm: scormRows.map((r) => ({
        attempt_id: r.attempt_id,
        package_title: r.package_title || `Paket #${r.package_id}`,
        lesson_status: r.lesson_status || '',
        score_raw: r.score_raw,
        score_max: r.score_max,
        total_time: r.total_time || '',
        updated_at: toIsoOrNull(r.updated_at),
      })),
      forum: mapForumSectionItems(forumThreads, forumReplies),
    },
  };
}

async function fetchStaffFullDetail(mssqlPool, mPool, emp) {
  const npk = String(emp.employee_npk);
  const [
    actRes,
    sessionRes,
    courseRes,
    subRes,
    revRes,
    jobRes,
    notifRes,
    certIssuedRes,
    forumThreadsRes,
    forumRepliesRes,
    roleAuditRes,
    chatRes,
    enrollDecisionRes,
    gradeReleaseRes,
  ] = await Promise.all([
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP ${SOURCE_LIMIT} activity_id, activity_type, description, created_at FROM dbo.activity_logs WITH (NOLOCK) WHERE employee_npk = @npk ORDER BY created_at DESC`,
      'staff detail activity_logs',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 session_id, user_role, ip_address, user_agent, created_at, last_used_at, revoked_at, revoked_reason, expires_at FROM dbo.auth_refresh_sessions WITH (NOLOCK) WHERE employee_npk = @npk ORDER BY COALESCE(last_used_at, created_at) DESC`,
      'staff detail auth_sessions',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 course_id, course_code, title, category, review_status, status, created_at, updated_at, reviewed_at, published_at FROM dbo.courses WITH (NOLOCK) WHERE status = 'active' AND (created_by = @npk OR assigned_trainer_npk = @npk OR reviewer_npk = @npk OR published_by = @npk) ORDER BY updated_at DESC`,
      'staff detail courses',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 ms.submission_id, ms.title, ms.material_type, ms.status, ms.reviewer_comment, ms.admin_comment, ms.created_at, ms.updated_at, c.course_code FROM dbo.material_submissions ms WITH (NOLOCK) LEFT JOIN dbo.course_sessions s WITH (NOLOCK) ON s.session_id = ms.session_id LEFT JOIN dbo.courses c WITH (NOLOCK) ON c.course_id = s.course_id WHERE ms.submitted_by = @npk ORDER BY ms.updated_at DESC`,
      'staff detail submissions',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 ms.submission_id, ms.title, ms.material_type, ms.status, ms.submitter_name, ms.reviewer_comment, ms.reviewed_at, ms.updated_at, c.course_code FROM dbo.material_submissions ms WITH (NOLOCK) LEFT JOIN dbo.course_sessions s WITH (NOLOCK) ON s.session_id = ms.session_id LEFT JOIN dbo.courses c WITH (NOLOCK) ON c.course_id = s.course_id WHERE ms.reviewer_npk = @npk AND ms.reviewed_at IS NOT NULL ORDER BY ms.reviewed_at DESC`,
      'staff detail reviews',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 job_id, job_type, status, total_items, processed_items, success_count, failure_count, created_at, started_at, finished_at FROM dbo.lms_admin_jobs WITH (NOLOCK) WHERE created_by = @npk ORDER BY created_at DESC`,
      'staff detail jobs',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 notification_id, title, category, priority, audience_role, recipient_npk, created_at FROM dbo.lms_notifications WITH (NOLOCK) WHERE sender_npk = @npk ORDER BY created_at DESC`,
      'staff detail notifications',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 certificate_id, certificate_no, course_title, title, student_npk, student_name, issued_at FROM dbo.student_certificates WITH (NOLOCK) WHERE issued_by_npk = @npk ORDER BY issued_at DESC`,
      'staff detail certificates issued',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 thread_id, course_code, session_code, title, body, created_at FROM dbo.forum_threads WITH (NOLOCK) WHERE author_npk = @npk ORDER BY created_at DESC`,
      'staff detail forum threads',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 reply_id, thread_id, body, created_at FROM dbo.forum_replies WITH (NOLOCK) WHERE author_npk = @npk ORDER BY created_at DESC`,
      'staff detail forum replies',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 audit_id, role_key, summary, created_at FROM dbo.lms_role_audit_logs WITH (NOLOCK) WHERE changed_by = @npk ORDER BY created_at DESC`,
      'staff detail role audit',
      npk
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT TOP 100 message_id, student_npk, student_name, message_text, created_at FROM dbo.support_chat_messages WITH (NOLOCK) WHERE sender_npk = @npk ORDER BY created_at DESC`,
      'staff detail support chat',
      npk
    ),
    mPool
      ? safeQuery(
          mPool.execute(
            `SELECT r.request_id, s.npk AS student_npk, s.fullname AS student_name, r.status, r.decision_note, r.requested_at, r.decided_at,
                    c.course_code, c.title
             FROM course_enrollment_requests r
             LEFT JOIN student_accounts s ON s.student_id = r.student_id
             LEFT JOIN courses c ON c.course_id = r.course_id
             WHERE r.decision_by_npk = ?
             ORDER BY COALESCE(r.decided_at, r.requested_at) DESC LIMIT 100`,
            [npk]
          ),
          'staff detail enrollment decisions',
          [[]]
        )
      : Promise.resolve([[]]),
    mPool
      ? safeQuery(
          mPool.execute(
            `SELECT qa.attempt_id, s.npk AS student_npk, qa.score, qa.released_at,
                    q.title AS quiz_title, c.course_code
             FROM course_quiz_attempts qa
             LEFT JOIN student_accounts s ON s.student_id = qa.student_id
             LEFT JOIN course_quizzes q ON q.quiz_id = qa.quiz_id
             LEFT JOIN courses c ON c.course_id = q.course_id
             WHERE qa.released_by = ? AND qa.released_at IS NOT NULL
             ORDER BY qa.released_at DESC LIMIT 100`,
            [npk]
          ),
          'staff detail grade releases',
          [[]]
        )
      : Promise.resolve([[]]),
  ]);

  const actRows = actRes.recordset || [];
  const sessionRows = sessionRes.recordset || [];
  const courseRows = courseRes.recordset || [];
  const submissionRows = subRes.recordset || [];
  const reviewRows = revRes.recordset || [];
  const jobRows = jobRes.recordset || [];
  const notifRows = notifRes.recordset || [];
  const certIssuedRows = certIssuedRes.recordset || [];
  const forumThreads = forumThreadsRes.recordset || [];
  const forumReplies = forumRepliesRes.recordset || [];
  const roleAuditRows = roleAuditRes.recordset || [];
  const chatRows = chatRes.recordset || [];
  const enrollDecisionRows = enrollDecisionRes[0] || [];
  const gradeReleaseRows = gradeReleaseRes[0] || [];

  const timeline = buildStaffTimelineEvents({
    actRows,
    sessionRows,
    courseRows,
    submissionRows,
    reviewRows,
    jobRows,
    notifRows,
    certIssuedRows,
    forumThreads,
    forumReplies,
    roleAuditRows,
    enrollDecisionRows,
    gradeReleaseRows,
    chatRows,
  })
    .filter((ev) => Boolean(ev.occurred_at))
    .sort((a, b) => toTimestamp(b.occurred_at) - toTimestamp(a.occurred_at))
    .slice(0, MAX_TIMELINE_ITEMS);

  return {
    user: {
      npk,
      fullname: emp.fullname || npk,
      email: emp.email || '',
      role: emp.role || 'teacher',
      status: emp.status || 'active',
      department: emp.department || '',
      position: emp.position || '',
      plant: emp.plant || '',
      avatar_path: emp.avatar_path || null,
      created_at: toIsoOrNull(emp.created_at),
      last_activity_at: timeline[0]?.occurred_at || toIsoOrNull(emp.updated_at),
    },
    kind: 'staff',
    stats: {
      total_events: timeline.length,
      courses_count: courseRows.length,
      published_courses: courseRows.filter((c) => c.review_status === 'published').length,
      submissions_count: submissionRows.length,
      reviews_count: reviewRows.length,
      sessions_count: sessionRows.length,
      jobs_count: jobRows.length,
      notifications_sent: notifRows.length,
      certificates_issued: certIssuedRows.length,
      forum_count: forumThreads.length + forumReplies.length,
      grade_releases: gradeReleaseRows.length,
    },
    timeline,
    sections: {
      courses: courseRows.map((r) => ({
        course_id: r.course_id,
        course_code: r.course_code || '',
        title: r.title || '',
        category: r.category || '',
        review_status: r.review_status || 'draft',
        updated_at: toIsoOrNull(r.updated_at || r.created_at),
        published_at: toIsoOrNull(r.published_at),
      })),
      submissions: [
        ...submissionRows.map((r) => ({
          id: `sub-${r.submission_id}`,
          role_action: 'Pengajuan',
          course_code: r.course_code || '',
          title: r.title || '',
          material_type: r.material_type || '',
          status: r.status || 'pending',
          note: r.reviewer_comment || r.admin_comment || '',
          occurred_at: toIsoOrNull(r.updated_at || r.created_at),
        })),
        ...reviewRows.map((r) => ({
          id: `rev-${r.submission_id}`,
          role_action: 'Review',
          course_code: r.course_code || '',
          title: r.title || '',
          material_type: r.material_type || '',
          status: r.status || 'reviewed',
          note: r.reviewer_comment || '',
          occurred_at: toIsoOrNull(r.reviewed_at || r.updated_at),
        })),
      ].sort((a, b) => toTimestamp(b.occurred_at) - toTimestamp(a.occurred_at)),
      sessions: sessionRows.map((r) => ({
        session_id: r.session_id,
        ip_address: r.ip_address || '',
        device: shortDeviceLabel(r.user_agent),
        user_agent: r.user_agent || '',
        created_at: toIsoOrNull(r.created_at),
        last_used_at: toIsoOrNull(r.last_used_at || r.created_at),
        revoked_at: toIsoOrNull(r.revoked_at),
        revoked_reason: r.revoked_reason || '',
      })),
      jobs: jobRows.map((r) => ({
        job_id: r.job_id,
        job_type: JOB_TYPE_LABELS[r.job_type] || r.job_type || 'Job',
        status: r.status || '',
        total_items: Number(r.total_items || 0),
        processed_items: Number(r.processed_items || 0),
        success_count: Number(r.success_count || 0),
        failure_count: Number(r.failure_count || 0),
        created_at: toIsoOrNull(r.created_at),
        finished_at: toIsoOrNull(r.finished_at),
      })),
      notifications: notifRows.map((r) => ({
        notification_id: r.notification_id,
        title: r.title || '',
        category: r.category || '',
        priority: r.priority || '',
        audience_role: r.audience_role || '',
        recipient_npk: r.recipient_npk || '',
        created_at: toIsoOrNull(r.created_at),
      })),
      forum: mapForumSectionItems(forumThreads, forumReplies),
    },
  };
}

// Loads the complete cross-database activity profile & timeline for one Student or Staff user.
async function getUserActivityDetail(viewer, rawNpk, deps = {}) {
  const parsed = z.string().trim().min(1).max(50).safeParse(rawNpk);
  if (!parsed.success) {
    throw createHttpError(400, 'INVALID_NPK', 'NPK pengguna tidak valid.');
  }
  const npk = parsed.data;
  const mssqlPool = deps.pool || pool;
  const studentPoolFn = deps.getStudentManagementPool || getStudentManagementPool;
  const mPool = studentPoolFn();

  if (mPool) {
    const [stuRows] = await safeQuery(
      mPool.execute(
        `SELECT student_id, npk, fullname, email, status, department, position_name, plant, avatar_path, created_at, updated_at
         FROM student_accounts WHERE npk = ? AND account_type = 'student' LIMIT 1`,
        [npk]
      ),
      'student lookup',
      [[]]
    );
    if (stuRows && stuRows.length > 0) {
      return fetchStudentFullDetail(mssqlPool, mPool, stuRows[0]);
    }
  }

  const viewerRole = String(viewer?.role || '').toLowerCase();
  const viewerNpk = String(viewer?.sub || '').trim();
  if (viewerRole !== 'admin' && viewerNpk !== npk) {
    throw createHttpError(
      403,
      'FORBIDDEN_ACTIVITY_SCOPE',
      'Anda hanya dapat melihat detail aktivitas akun Student atau akun Anda sendiri.'
    );
  }

  const empRes = await mssqlPool.request().input('npk', sql.VarChar(50), npk).query(`
      SELECT employee_npk, fullname, email, role, status, department, position, plant, avatar_path, created_at, updated_at
      FROM dbo.employee_accounts WITH (NOLOCK)
      WHERE employee_npk = @npk
    `);
  const emp = empRes.recordset?.[0];
  if (!emp) {
    throw createHttpError(404, 'USER_NOT_FOUND', 'Pengguna tidak ditemukan.');
  }

  return fetchStaffFullDetail(mssqlPool, mPool, emp);
}

module.exports = {
  fetchStudentFullDetail,
  fetchStaffFullDetail,
  getUserActivityDetail,
};
