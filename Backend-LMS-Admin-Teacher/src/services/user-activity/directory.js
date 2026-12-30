const { pool } = require('../../config/database');
const { getStudentManagementPool } = require('../student-auth');
const { toTimestamp, toIsoOrNull, pickLatestIso, safeQuery, queryMssqlSafe, makeMap } = require('./helpers');

async function fetchEmployeeDirectoryAggregates(mssqlPool) {
  const [empRes, actRes, courseRes, subRes, revRes, forumRes, jobRes, sessionRes, notifRes] = await Promise.all([
    mssqlPool.request().query(`
      SELECT employee_npk, fullname, email, role, status, department, position, plant, avatar_path, created_at, updated_at
      FROM dbo.employee_accounts WITH (NOLOCK)
    `),
    queryMssqlSafe(
      mssqlPool,
      `SELECT employee_npk, COUNT(*) AS cnt, MAX(created_at) AS last_at FROM dbo.activity_logs WITH (NOLOCK) WHERE employee_npk IS NOT NULL GROUP BY employee_npk`,
      'employee activity_logs agg'
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT npk, COUNT(*) AS course_cnt, MAX(ts) AS last_at FROM (
        SELECT created_by AS npk, updated_at AS ts FROM dbo.courses WITH (NOLOCK) WHERE status='active' AND created_by IS NOT NULL
        UNION ALL SELECT assigned_trainer_npk AS npk, updated_at AS ts FROM dbo.courses WITH (NOLOCK) WHERE status='active' AND assigned_trainer_npk IS NOT NULL
        UNION ALL SELECT reviewer_npk AS npk, reviewed_at AS ts FROM dbo.courses WITH (NOLOCK) WHERE status='active' AND reviewer_npk IS NOT NULL AND reviewed_at IS NOT NULL
      ) x GROUP BY npk`,
      'employee courses agg'
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT submitted_by AS npk, COUNT(*) AS cnt, MAX(updated_at) AS last_at FROM dbo.material_submissions WITH (NOLOCK) WHERE submitted_by IS NOT NULL GROUP BY submitted_by`,
      'employee submissions agg'
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT reviewer_npk AS npk, COUNT(*) AS cnt, MAX(reviewed_at) AS last_at FROM dbo.material_submissions WITH (NOLOCK) WHERE reviewer_npk IS NOT NULL AND reviewed_at IS NOT NULL GROUP BY reviewer_npk`,
      'employee reviews agg'
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT npk, COUNT(*) AS cnt, MAX(ts) AS last_at FROM (
        SELECT author_npk AS npk, created_at AS ts FROM dbo.forum_threads WITH (NOLOCK) WHERE author_npk IS NOT NULL
        UNION ALL SELECT author_npk AS npk, created_at AS ts FROM dbo.forum_replies WITH (NOLOCK) WHERE author_npk IS NOT NULL
        UNION ALL SELECT author_npk AS npk, created_at AS ts FROM dbo.forum_likes WITH (NOLOCK) WHERE author_npk IS NOT NULL
      ) f GROUP BY npk`,
      'forum agg'
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT created_by AS npk, COUNT(*) AS cnt, MAX(created_at) AS last_at FROM dbo.lms_admin_jobs WITH (NOLOCK) WHERE created_by IS NOT NULL GROUP BY created_by`,
      'jobs agg'
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT employee_npk AS npk, COUNT(*) AS cnt, MAX(COALESCE(last_used_at, created_at)) AS last_at FROM dbo.auth_refresh_sessions WITH (NOLOCK) WHERE employee_npk IS NOT NULL GROUP BY employee_npk`,
      'sessions agg'
    ),
    queryMssqlSafe(
      mssqlPool,
      `SELECT sender_npk AS npk, COUNT(*) AS cnt, MAX(created_at) AS last_at FROM dbo.lms_notifications WITH (NOLOCK) WHERE sender_npk IS NOT NULL GROUP BY sender_npk`,
      'notifications agg'
    ),
  ]);

  const actMap = makeMap(actRes.recordset, 'employee_npk');
  const courseMap = makeMap(courseRes.recordset, 'npk');
  const subMap = makeMap(subRes.recordset, 'npk');
  const revMap = makeMap(revRes.recordset, 'npk');
  const forumMap = makeMap(forumRes.recordset, 'npk');
  const jobMap = makeMap(jobRes.recordset, 'npk');
  const sessionMap = makeMap(sessionRes.recordset, 'npk');
  const notifMap = makeMap(notifRes.recordset, 'npk');

  const users = (empRes.recordset || []).map((emp) => {
    const npk = String(emp.employee_npk || '').trim();
    const act = actMap.get(npk);
    const crs = courseMap.get(npk);
    const sub = subMap.get(npk);
    const rev = revMap.get(npk);
    const frm = forumMap.get(npk);
    const job = jobMap.get(npk);
    const ses = sessionMap.get(npk);
    const ntf = notifMap.get(npk);

    const logCount = Number(act?.cnt || 0);
    const courseCount = Number(crs?.course_cnt || 0);
    const submissionCount = Number(sub?.cnt || 0);
    const reviewCount = Number(rev?.cnt || 0);
    const forumCount = Number(frm?.cnt || 0);
    const jobCount = Number(job?.cnt || 0);
    const sessionCount = Number(ses?.cnt || 0);
    const notifCount = Number(ntf?.cnt || 0);

    const totalActivities =
      logCount + submissionCount + reviewCount + forumCount + jobCount + sessionCount + notifCount;
    const lastActivityAt = pickLatestIso(
      act?.last_at,
      crs?.last_at,
      sub?.last_at,
      rev?.last_at,
      frm?.last_at,
      job?.last_at,
      ses?.last_at,
      ntf?.last_at,
      emp.updated_at
    );

    return {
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
      last_activity_at: lastActivityAt,
      metrics: {
        total_activities: totalActivities,
        audit_logs: logCount,
        courses_count: courseCount,
        submissions_count: submissionCount,
        reviews_count: reviewCount,
        exam_attempts: 0,
        materials_opened: 0,
        violations_count: 0,
        certificates_count: 0,
        forum_count: forumCount,
        jobs_count: jobCount,
        sessions_count: sessionCount,
        notifications_sent: notifCount,
      },
    };
  });

  return { users, forumMap };
}

async function fetchStudentDirectoryAggregates(mssqlPool, mPool, forumMap) {
  if (!mPool) return [];

  const [stuRes, actRes, enrollRes, matRes, quizRes, sesRes, certRes, chatRes] = await Promise.all([
    safeQuery(
      mPool.query(`
        SELECT student_id, npk, fullname, email, status, department, position_name, plant, avatar_path, created_at, updated_at
        FROM student_accounts
        WHERE account_type = 'student'
      `),
      'student_accounts list',
      [[]]
    ),
    safeQuery(
      mPool.query(`
        SELECT s.npk AS npk, COUNT(*) AS cnt, MAX(a.created_at) AS last_at
        FROM activity_logs a
        JOIN student_accounts s ON s.student_id = a.student_id
        GROUP BY s.npk
      `),
      'student activity_logs agg',
      [[]]
    ),
    safeQuery(
      mPool.query(`
        SELECT s.npk AS npk,
               COUNT(*) AS total_courses,
               SUM(CASE WHEN e.enrollment_status = 'completed' THEN 1 ELSE 0 END) AS completed_courses,
               AVG(e.progress) AS avg_progress,
               MAX(GREATEST(COALESCE(e.updated_at, e.created_at), COALESCE(e.opened_at, e.created_at))) AS last_at
        FROM course_enrollments e
        JOIN student_accounts s ON s.student_id = e.student_id
        GROUP BY s.npk
      `),
      'student enrollments agg',
      [[]]
    ),
    safeQuery(
      mPool.query(`
        SELECT s.npk AS npk,
               COUNT(*) AS total_opened,
               SUM(CASE WHEN mp.progress_status = 'completed' THEN 1 ELSE 0 END) AS completed_materials,
               SUM(COALESCE(mp.reading_seconds, 0)) AS total_reading_seconds,
               MAX(GREATEST(COALESCE(mp.last_active_at, mp.updated_at), COALESCE(mp.opened_at, mp.updated_at))) AS last_at
        FROM material_progress mp
        JOIN student_accounts s ON s.student_id = mp.student_id
        GROUP BY s.npk
      `),
      'student material_progress agg',
      [[]]
    ),
    safeQuery(
      mPool.query(`
        SELECT s.npk AS npk,
               COUNT(*) AS attempts,
               AVG(qa.score) AS avg_score,
               SUM(COALESCE(qa.violation_count, 0)) AS attempt_violations,
               MAX(qa.submitted_at) AS last_at
        FROM course_quiz_attempts qa
        JOIN student_accounts s ON s.student_id = qa.student_id
        GROUP BY s.npk
      `),
      'student quiz_attempts agg',
      [[]]
    ),
    safeQuery(
      mPool.query(`
        SELECT s.npk AS npk,
               COUNT(*) AS quiz_sessions,
               SUM(COALESCE(qs.violation_count, 0)) AS session_violations,
               MAX(qs.started_at) AS last_at
        FROM course_quiz_attempt_sessions qs
        JOIN student_accounts s ON s.student_id = qs.student_id
        GROUP BY s.npk
      `),
      'student quiz_sessions agg',
      [[]]
    ),
    safeQuery(
      mssqlPool.request().query(`
        SELECT student_npk AS npk, COUNT(*) AS cnt, MAX(issued_at) AS last_at
        FROM dbo.student_certificates WITH (NOLOCK)
        WHERE student_npk IS NOT NULL
        GROUP BY student_npk
      `),
      'student_certificates agg',
      { recordset: [] }
    ),
    safeQuery(
      mssqlPool.request().query(`
        SELECT student_npk AS npk, COUNT(*) AS cnt, MAX(created_at) AS last_at
        FROM dbo.support_chat_messages WITH (NOLOCK)
        WHERE student_npk IS NOT NULL AND sender_role = 'student'
        GROUP BY student_npk
      `),
      'support_chat agg',
      { recordset: [] }
    ),
  ]);

  const actMap = makeMap(actRes[0], 'npk');
  const enrollMap = makeMap(enrollRes[0], 'npk');
  const matMap = makeMap(matRes[0], 'npk');
  const quizMap = makeMap(quizRes[0], 'npk');
  const sesMap = makeMap(sesRes[0], 'npk');
  const certMap = makeMap(certRes.recordset, 'npk');
  const chatMap = makeMap(chatRes.recordset, 'npk');

  return (stuRes[0] || []).map((stu) => {
    const npk = String(stu.npk || '').trim();
    const act = actMap.get(npk);
    const enr = enrollMap.get(npk);
    const mat = matMap.get(npk);
    const qz = quizMap.get(npk);
    const qs = sesMap.get(npk);
    const crt = certMap.get(npk);
    const cht = chatMap.get(npk);
    const frm = forumMap.get(npk);

    const logCount = Number(act?.cnt || 0);
    const totalCourses = Number(enr?.total_courses || 0);
    const completedCourses = Number(enr?.completed_courses || 0);
    const materialsOpened = Number(mat?.total_opened || 0);
    const materialsCompleted = Number(mat?.completed_materials || 0);
    const examAttempts = Number(qz?.attempts || 0);
    const violationsCount = Math.max(Number(qz?.attempt_violations || 0), Number(qs?.session_violations || 0));
    const certCount = Number(crt?.cnt || 0);
    const chatCount = Number(cht?.cnt || 0);
    const forumCount = Number(frm?.cnt || 0);
    const avgScore = qz?.avg_score != null ? Number(Number(qz.avg_score).toFixed(1)) : null;

    const totalActivities =
      logCount + totalCourses + materialsOpened + examAttempts + certCount + chatCount + forumCount;
    const lastActivityAt = pickLatestIso(
      act?.last_at,
      enr?.last_at,
      mat?.last_at,
      qz?.last_at,
      qs?.last_at,
      crt?.last_at,
      cht?.last_at,
      frm?.last_at,
      stu.updated_at
    );

    return {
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
      last_activity_at: lastActivityAt,
      metrics: {
        total_activities: totalActivities,
        audit_logs: logCount,
        courses_count: totalCourses,
        completed_courses: completedCourses,
        avg_progress: enr?.avg_progress != null ? Math.round(Number(enr.avg_progress)) : 0,
        materials_opened: materialsOpened,
        materials_completed: materialsCompleted,
        reading_seconds: Number(mat?.total_reading_seconds || 0),
        exam_attempts: examAttempts,
        avg_score: avgScore,
        violations_count: violationsCount,
        certificates_count: certCount,
        forum_count: forumCount,
        chat_count: chatCount,
        jobs_count: 0,
        sessions_count: 0,
        reviews_count: 0,
        submissions_count: 0,
      },
    };
  });
}

function compareUsers(a, b, sortKey) {
  if (sortKey === 'activities_desc') {
    const diff = (b.metrics.total_activities || 0) - (a.metrics.total_activities || 0);
    if (diff !== 0) return diff;
  } else if (sortKey === 'name_asc') {
    const cmp = String(a.fullname || '').localeCompare(String(b.fullname || ''), 'id');
    if (cmp !== 0) return cmp;
  } else if (sortKey === 'npk_asc') {
    const cmp = String(a.npk || '').localeCompare(String(b.npk || ''), undefined, { numeric: true });
    if (cmp !== 0) return cmp;
  } else if (sortKey === 'violations_desc') {
    const diff = (b.metrics.violations_count || 0) - (a.metrics.violations_count || 0);
    if (diff !== 0) return diff;
  }
  const timeDiff = toTimestamp(b.last_activity_at) - toTimestamp(a.last_activity_at);
  if (timeDiff !== 0) return timeDiff;
  return String(a.npk || '').localeCompare(String(b.npk || ''), undefined, { numeric: true });
}

// Lists all users accessible to the caller enriched with cross-DB activity telemetry counters.
async function listUserActivityDirectory(viewer, options = {}, deps = {}) {
  const mssqlPool = deps.pool || pool;
  const studentPoolFn = deps.getStudentManagementPool || getStudentManagementPool;
  const mPool = studentPoolFn();

  const { users: employees, forumMap } = await fetchEmployeeDirectoryAggregates(mssqlPool);
  const students = await fetchStudentDirectoryAggregates(mssqlPool, mPool, forumMap);

  const viewerRole = String(viewer?.role || '').toLowerCase();
  const viewerNpk = String(viewer?.sub || '').trim();
  const scopedEmployees = viewerRole === 'admin' ? employees : employees.filter((emp) => emp.npk === viewerNpk);

  const allScoped = [...students, ...scopedEmployees];
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const summary = {
    total_users: allScoped.length,
    total_students: students.length,
    total_teachers: scopedEmployees.filter((u) => u.role === 'teacher').length,
    total_reviewers: scopedEmployees.filter((u) => u.role === 'reviewer').length,
    total_admins: scopedEmployees.filter((u) => u.role === 'admin').length,
    total_staff: scopedEmployees.length,
    active_7d: allScoped.filter((u) => toTimestamp(u.last_activity_at) >= sevenDaysAgo).length,
    total_violations: allScoped.reduce((sum, u) => sum + Number(u.metrics.violations_count || 0), 0),
  };

  const departments = [...new Set(allScoped.map((u) => u.department).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'id')
  );

  const search = String(options.search || '')
    .trim()
    .toLowerCase();
  const roleFilter = String(options.role || 'all')
    .trim()
    .toLowerCase();
  const statusFilter = String(options.status || 'all')
    .trim()
    .toLowerCase();
  const deptFilter = String(options.department || 'all')
    .trim()
    .toLowerCase();
  const sortKey = String(options.sort || 'recent')
    .trim()
    .toLowerCase();

  const filtered = allScoped.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (statusFilter !== 'all' && u.status !== statusFilter) return false;
    if (deptFilter !== 'all' && String(u.department || '').toLowerCase() !== deptFilter) return false;
    if (!search) return true;
    const haystack = [u.npk, u.fullname, u.email, u.department, u.position, u.plant, u.role]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(search);
  });

  filtered.sort((a, b) => compareUsers(a, b, sortKey));

  const page = Math.max(1, Number.parseInt(options.page, 10) || 1);
  const limit = Math.max(1, Math.min(200, Number.parseInt(options.limit, 10) || 15));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;

  return {
    users: filtered.slice(start, start + limit),
    summary,
    departments,
    pagination: {
      page: safePage,
      limit,
      total,
      totalPages,
      hasMore: safePage < totalPages,
    },
  };
}

module.exports = {
  fetchEmployeeDirectoryAggregates,
  fetchStudentDirectoryAggregates,
  compareUsers,
  listUserActivityDirectory,
};
