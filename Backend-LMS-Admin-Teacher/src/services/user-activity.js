const { z } = require('zod');
const { sql, pool } = require('../config/database');
const { getStudentManagementPool } = require('./student-auth');

const MAX_TIMELINE_ITEMS = 400;
const SOURCE_LIMIT = 200;

const JOB_TYPE_LABELS = {
  demo_account_email: 'Email Akun Demo',
  users: 'Kelola Pengguna',
  records_delete: 'Hapus Data Massal',
  enrollments_decision: 'Persetujuan Course',
  notifications_broadcast: 'Notifikasi Broadcast',
  backup_restore: 'Pemulihan Data Backup',
  video_hls_transcode: 'Transcode Video HLS',
};

const MATERIAL_TYPE_LABELS = {
  video: 'Video',
  pdf: 'PDF',
  ppt: 'Presentasi',
  link: 'Tautan',
  text: 'Teks',
  scorm: 'SCORM',
};

const QUIZ_TYPE_LABELS = {
  pre_test: 'Pre-Test',
  post_test: 'Post-Test',
  module_quiz: 'Kuis Modul',
  quiz: 'Quiz',
};

function createHttpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function toTimestamp(value) {
  if (!value) return 0;
  const ts = new Date(value).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

function toIsoOrNull(value) {
  const ts = toTimestamp(value);
  return ts > 0 ? new Date(ts).toISOString() : null;
}

function pickLatestIso(...values) {
  let bestTs = 0;
  let bestIso = null;
  for (const val of values) {
    const ts = toTimestamp(val);
    if (ts > bestTs) {
      bestTs = ts;
      bestIso = new Date(ts).toISOString();
    }
  }
  return bestIso;
}

function parseJsonSafe(raw, fallback = null) {
  if (raw == null) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch (error) {
    console.warn('[user-activity] Skipping malformed JSON metadata:', error.message);
    return fallback;
  }
}

function formatDurationSeconds(totalSeconds) {
  const sec = Math.max(0, Math.round(Number(totalSeconds) || 0));
  if (sec < 60) return `${sec} detik`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins < 60) return rem > 0 ? `${mins} menit ${rem} detik` : `${mins} menit`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours} jam ${remMins} menit` : `${hours} jam`;
}

function shortDeviceLabel(userAgent) {
  const ua = String(userAgent || '').trim();
  if (!ua) return 'Perangkat tidak diketahui';
  if (/edg/i.test(ua)) return 'Microsoft Edge';
  if (/chrome|crios/i.test(ua)) return 'Google Chrome';
  if (/firefox|fxios/i.test(ua)) return 'Mozilla Firefox';
  if (/safari/i.test(ua) && !/chrome/i.test(ua)) return 'Safari';
  if (/curl/i.test(ua)) return 'cURL / CLI';
  return ua.slice(0, 60);
}

function extractVerbLabel(verbId) {
  const raw = String(verbId || '').trim();
  if (!raw) return 'interacted';
  const parts = raw.split(/[#/]/).filter(Boolean);
  return parts.at(-1) || raw;
}

function safeQuery(promise, label, fallback) {
  return promise.catch((error) => {
    console.warn(`[user-activity] ${label} unavailable:`, error.message);
    return fallback;
  });
}

function queryMssqlSafe(mssqlPool, sqlText, label, npk = null) {
  const req = mssqlPool.request();
  if (npk !== null) req.input('npk', sql.VarChar(50), npk);
  return safeQuery(req.query(sqlText), label, { recordset: [] });
}

function mapForumSectionItems(forumThreads, forumReplies) {
  const threads = forumThreads.map((r) => ({
    id: `t-${r.thread_id}`,
    kind: 'thread',
    course_code: r.course_code || '',
    title: r.title || 'Diskusi',
    excerpt: String(r.body || '').slice(0, 180),
    created_at: toIsoOrNull(r.created_at),
  }));
  const replies = forumReplies.map((r) => ({
    id: `r-${r.reply_id}`,
    kind: 'reply',
    course_code: '',
    title: `Balasan Thread #${r.thread_id}`,
    excerpt: String(r.body || '').slice(0, 180),
    created_at: toIsoOrNull(r.created_at),
  }));
  return [...threads, ...replies].sort((a, b) => toTimestamp(b.created_at) - toTimestamp(a.created_at));
}

function makeMap(rows, keyField) {
  const map = new Map();
  for (const row of rows || []) {
    const key = String(row[keyField] || '').trim();
    if (key) map.set(key, row);
  }
  return map;
}

async function fetchEmployeeDirectoryAggregates(mssqlPool) {
  const [
    empRes,
    actRes,
    courseRes,
    subRes,
    revRes,
    forumRes,
    jobRes,
    sessionRes,
    notifRes,
  ] = await Promise.all([
    mssqlPool.request().query(`
      SELECT employee_npk, fullname, email, role, status, department, position, plant, avatar_path, created_at, updated_at
      FROM dbo.employee_accounts WITH (NOLOCK)
    `),
    queryMssqlSafe(mssqlPool, `SELECT employee_npk, COUNT(*) AS cnt, MAX(created_at) AS last_at FROM dbo.activity_logs WITH (NOLOCK) WHERE employee_npk IS NOT NULL GROUP BY employee_npk`, 'employee activity_logs agg'),
    queryMssqlSafe(mssqlPool, `SELECT npk, COUNT(*) AS course_cnt, MAX(ts) AS last_at FROM (
        SELECT created_by AS npk, updated_at AS ts FROM dbo.courses WITH (NOLOCK) WHERE status='active' AND created_by IS NOT NULL
        UNION ALL SELECT assigned_trainer_npk AS npk, updated_at AS ts FROM dbo.courses WITH (NOLOCK) WHERE status='active' AND assigned_trainer_npk IS NOT NULL
        UNION ALL SELECT reviewer_npk AS npk, reviewed_at AS ts FROM dbo.courses WITH (NOLOCK) WHERE status='active' AND reviewer_npk IS NOT NULL AND reviewed_at IS NOT NULL
      ) x GROUP BY npk`, 'employee courses agg'),
    queryMssqlSafe(mssqlPool, `SELECT submitted_by AS npk, COUNT(*) AS cnt, MAX(updated_at) AS last_at FROM dbo.material_submissions WITH (NOLOCK) WHERE submitted_by IS NOT NULL GROUP BY submitted_by`, 'employee submissions agg'),
    queryMssqlSafe(mssqlPool, `SELECT reviewer_npk AS npk, COUNT(*) AS cnt, MAX(reviewed_at) AS last_at FROM dbo.material_submissions WITH (NOLOCK) WHERE reviewer_npk IS NOT NULL AND reviewed_at IS NOT NULL GROUP BY reviewer_npk`, 'employee reviews agg'),
    queryMssqlSafe(mssqlPool, `SELECT npk, COUNT(*) AS cnt, MAX(ts) AS last_at FROM (
        SELECT author_npk AS npk, created_at AS ts FROM dbo.forum_threads WITH (NOLOCK) WHERE author_npk IS NOT NULL
        UNION ALL SELECT author_npk AS npk, created_at AS ts FROM dbo.forum_replies WITH (NOLOCK) WHERE author_npk IS NOT NULL
        UNION ALL SELECT author_npk AS npk, created_at AS ts FROM dbo.forum_likes WITH (NOLOCK) WHERE author_npk IS NOT NULL
      ) f GROUP BY npk`, 'forum agg'),
    queryMssqlSafe(mssqlPool, `SELECT created_by AS npk, COUNT(*) AS cnt, MAX(created_at) AS last_at FROM dbo.lms_admin_jobs WITH (NOLOCK) WHERE created_by IS NOT NULL GROUP BY created_by`, 'jobs agg'),
    queryMssqlSafe(mssqlPool, `SELECT employee_npk AS npk, COUNT(*) AS cnt, MAX(COALESCE(last_used_at, created_at)) AS last_at FROM dbo.auth_refresh_sessions WITH (NOLOCK) WHERE employee_npk IS NOT NULL GROUP BY employee_npk`, 'sessions agg'),
    queryMssqlSafe(mssqlPool, `SELECT sender_npk AS npk, COUNT(*) AS cnt, MAX(created_at) AS last_at FROM dbo.lms_notifications WITH (NOLOCK) WHERE sender_npk IS NOT NULL GROUP BY sender_npk`, 'notifications agg'),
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

    const totalActivities = logCount + submissionCount + reviewCount + forumCount + jobCount + sessionCount + notifCount;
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

  const [
    stuRes,
    actRes,
    enrollRes,
    matRes,
    quizRes,
    sesRes,
    certRes,
    chatRes,
  ] = await Promise.all([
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

    const totalActivities = logCount + totalCourses + materialsOpened + examAttempts + certCount + chatCount + forumCount;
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
  const scopedEmployees = viewerRole === 'admin'
    ? employees
    : employees.filter((emp) => emp.npk === viewerNpk);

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

  const departments = [...new Set(allScoped.map((u) => u.department).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'id'));

  const search = String(options.search || '').trim().toLowerCase();
  const roleFilter = String(options.role || 'all').trim().toLowerCase();
  const statusFilter = String(options.status || 'all').trim().toLowerCase();
  const deptFilter = String(options.department || 'all').trim().toLowerCase();
  const sortKey = String(options.sort || 'recent').trim().toLowerCase();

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

function mapActivityLogEvents(actRows, fallbackDesc, sourceLabel) {
  return actRows.map((row) => {
    const typeText = String(row.activity_type || '').toLowerCase();
    return {
      id: `act-${row.activity_id}`,
      category: typeText.includes('login') ? 'auth' : 'system',
      source: 'activity_logs',
      action_type: row.activity_type || 'activity',
      title: row.activity_type || fallbackDesc,
      description: row.description || fallbackDesc,
      status: 'info',
      occurred_at: toIsoOrNull(row.created_at),
      meta: { source_label: sourceLabel },
    };
  });
}

function mapForumEvents(forumThreads, forumReplies, includeExcerpt = false) {
  const threadEvents = forumThreads.map((row) => {
    const meta = { course_code: row.course_code, session_code: row.session_code };
    if (includeExcerpt) meta.excerpt = String(row.body || '').slice(0, 200);
    return {
      id: `fth-${row.thread_id}`,
      category: 'forum',
      source: 'forum_threads',
      action_type: 'forum_thread_created',
      title: 'Membuat Thread Diskusi',
      description: `[${row.course_code || 'Forum'}] ${row.title || 'Diskusi'}`,
      status: 'info',
      occurred_at: toIsoOrNull(row.created_at),
      meta,
    };
  });
  const replyEvents = forumReplies.map((row) => {
    const meta = { thread_id: row.thread_id };
    if (includeExcerpt) meta.excerpt = String(row.body || '').slice(0, 240);
    return {
      id: `frp-${row.reply_id}`,
      category: 'forum',
      source: 'forum_replies',
      action_type: 'forum_reply_created',
      title: 'Membalas Diskusi Forum',
      description: String(row.body || '').slice(0, 180) || 'Balasan diskusi tercatat.',
      status: 'info',
      occurred_at: toIsoOrNull(row.created_at),
      meta,
    };
  });
  return [...threadEvents, ...replyEvents];
}

function resolveEnrollmentRequestStatus(status) {
  if (status === 'approved') return 'completed';
  if (status === 'rejected') return 'failed';
  return 'pending';
}

function mapOneEnrollmentEvents(row) {
  const events = [];
  const courseLabel = row.course_code ? `${row.course_code} — ${row.title}` : row.title;
  if (row.created_at) {
    events.push({
      id: `enroll-create-${row.enrollment_id}`,
      category: 'course',
      source: 'course_enrollments',
      action_type: 'course_enrolled',
      title: 'Terdaftar di Course',
      description: `Terdaftar pada course ${courseLabel}.`,
      status: 'info',
      occurred_at: toIsoOrNull(row.created_at),
      meta: { course_code: row.course_code, course_title: row.title, category: row.category },
    });
  }
  if (row.opened_at) {
    const pct = Math.round(Number(row.progress || 0));
    events.push({
      id: `enroll-open-${row.enrollment_id}`,
      category: 'course',
      source: 'course_enrollments',
      action_type: 'course_opened',
      title: 'Membuka Course',
      description: `Membuka halaman course ${courseLabel} (Progres: ${pct}%).`,
      status: row.enrollment_status === 'completed' ? 'completed' : 'in_progress',
      occurred_at: toIsoOrNull(row.opened_at),
      meta: { course_code: row.course_code, progress: Number(row.progress || 0), score: row.score },
    });
  }
  if (row.completed_at) {
    const scoreSuffix = row.score != null ? ` dengan nilai akhir ${row.score}` : '';
    events.push({
      id: `enroll-done-${row.enrollment_id}`,
      category: 'course',
      source: 'course_enrollments',
      action_type: 'course_completed',
      title: 'Menyelesaikan Course',
      description: `Menyelesaikan course ${courseLabel}${scoreSuffix}.`,
      status: 'completed',
      occurred_at: toIsoOrNull(row.completed_at),
      meta: { course_code: row.course_code, score: row.score, quiz_score: row.quiz_score, feedback: row.grade_feedback },
    });
  }
  const gradedDiff = row.graded_at && (!row.completed_at || toTimestamp(row.graded_at) !== toTimestamp(row.completed_at));
  if (gradedDiff) {
    const feedbackPart = row.grade_feedback ? ` (${row.grade_feedback})` : '';
    events.push({
      id: `enroll-graded-${row.enrollment_id}`,
      category: 'exam',
      source: 'course_enrollments',
      action_type: 'course_graded',
      title: 'Nilai Course Diperbarui',
      description: `Nilai course ${courseLabel}: ${row.score ?? '-'}${feedbackPart}`.trim(),
      status: Number(row.score || 0) >= 75 ? 'completed' : 'warning',
      occurred_at: toIsoOrNull(row.graded_at),
      meta: { course_code: row.course_code, score: row.score, quiz_score: row.quiz_score, feedback: row.grade_feedback },
    });
  }
  return events;
}

function mapOneRequestEvent(row) {
  const courseLabel = row.course_code ? `${row.course_code} — ${row.title}` : `Course #${row.course_id}`;
  const notePart = row.request_note ? ` — Catatan: ${row.request_note}` : '';
  const actionLabel = row.request_type === 'unenroll' ? 'Batal Course' : 'Daftar Course';
  return {
    id: `req-${row.request_id}`,
    category: 'course',
    source: 'course_enrollment_requests',
    action_type: `enrollment_${row.status || 'pending'}`,
    title: `Pengajuan ${actionLabel}`,
    description: `Status: ${row.status || 'pending'} untuk ${courseLabel}${notePart}`,
    status: resolveEnrollmentRequestStatus(row.status),
    occurred_at: toIsoOrNull(row.decided_at || row.requested_at),
    meta: { course_code: row.course_code, decision_by: row.decision_by_npk, decision_note: row.decision_note },
  };
}

function mapStudentEnrollmentEvents(enrollRows, requestRows) {
  return [
    ...enrollRows.flatMap(mapOneEnrollmentEvents),
    ...requestRows.map(mapOneRequestEvent),
  ];
}

function mapStudentMaterialEvents(matRows) {
  const events = [];
  for (const row of matRows) {
    const matType = MATERIAL_TYPE_LABELS[row.material_type] || row.material_type || 'Materi';
    const courseLabel = row.course_code || 'Course';
    const durationText = formatDurationSeconds(row.reading_seconds);
    const sessionPart = row.session_title ? ` / ${row.session_title}` : '';
    if (row.opened_at) {
      events.push({
        id: `mat-open-${row.progress_id}`,
        category: 'material',
        source: 'material_progress',
        action_type: 'material_opened',
        title: `Membuka Materi (${matType})`,
        description: `${row.material_title || 'Materi'} · ${courseLabel}${sessionPart} (Durasi baca: ${durationText})`,
        status: row.progress_status === 'completed' ? 'completed' : 'in_progress',
        occurred_at: toIsoOrNull(row.opened_at),
        meta: {
          course_code: row.course_code,
          material_type: row.material_type,
          reading_seconds: Number(row.reading_seconds || 0),
          progress_status: row.progress_status,
        },
      });
    }
    if (row.completed_at) {
      events.push({
        id: `mat-done-${row.progress_id}`,
        category: 'material',
        source: 'material_progress',
        action_type: 'material_completed',
        title: `Menyelesaikan Materi (${matType})`,
        description: `${row.material_title || 'Materi'} · ${courseLabel} — selesai setelah ${durationText}.`,
        status: 'completed',
        occurred_at: toIsoOrNull(row.completed_at),
        meta: {
          course_code: row.course_code,
          material_type: row.material_type,
          reading_seconds: Number(row.reading_seconds || 0),
        },
      });
    }
  }
  return events;
}

function mapOneQuizSessionEvent(row) {
  const qLabel = QUIZ_TYPE_LABELS[row.quiz_type] || 'Ujian / Quiz';
  const violationCount = Number(row.violation_count || 0);
  const parsedLogs = parseJsonSafe(row.violation_logs, []);
  const violationBadge = violationCount > 0 ? ` (${violationCount} Pelanggaran)` : '';
  const coursePart = row.course_code ? ` · ${row.course_code}` : '';
  const violationText = violationCount > 0 ? `, terdeteksi ${violationCount} pelanggaran proctoring.` : '.';
  let sessionStatus = 'in_progress';
  if (violationCount > 0) sessionStatus = 'warning';
  else if (row.status === 'submitted') sessionStatus = 'completed';
  return {
    id: `qses-${row.session_token}`,
    category: 'exam',
    source: 'course_quiz_attempt_sessions',
    action_type: violationCount > 0 ? 'quiz_violation' : 'quiz_started',
    title: `Memulai ${qLabel}${violationBadge}`,
    description: `${row.quiz_title || qLabel}${coursePart} — Status sesi: ${row.status || 'active'}${violationText}`,
    status: sessionStatus,
    occurred_at: toIsoOrNull(row.started_at || row.created_at),
    meta: {
      quiz_title: row.quiz_title,
      quiz_type: row.quiz_type,
      course_code: row.course_code,
      violation_count: violationCount,
      violation_logs: Array.isArray(parsedLogs) ? parsedLogs : [],
      expires_at: toIsoOrNull(row.expires_at),
    },
  };
}

function mapOneQuizAttemptEvent(row) {
  const qLabel = QUIZ_TYPE_LABELS[row.quiz_type] || 'Ujian / Quiz';
  const passing = Number(row.passing_score ?? 75);
  const passed = Number(row.score || 0) >= passing;
  const autoLabel = row.is_auto_submit ? ' [Auto-Submit]' : '';
  const vCount = Number(row.violation_count || 0);
  const coursePart = row.course_code ? ` · ${row.course_code}` : '';
  const vSuffix = vCount > 0 ? `, ${vCount} pelanggaran` : '';
  return {
    id: `qatt-${row.attempt_id}`,
    category: 'exam',
    source: 'course_quiz_attempts',
    action_type: 'quiz_submitted',
    title: `Submit ${qLabel}${autoLabel}`,
    description: `${row.quiz_title || qLabel}${coursePart} — Skor: ${row.score} (${row.correct_count}/${row.total_questions} benar, KKM ${passing})${vSuffix}`,
    status: passed ? 'completed' : 'failed',
    occurred_at: toIsoOrNull(row.submitted_at),
    meta: {
      quiz_title: row.quiz_title,
      quiz_type: row.quiz_type,
      course_code: row.course_code,
      score: Number(row.score || 0),
      passing_score: passing,
      correct_count: Number(row.correct_count || 0),
      total_questions: Number(row.total_questions || 0),
      is_auto_submit: Boolean(row.is_auto_submit),
      violation_count: vCount,
      score_released: Boolean(row.score_released),
      released_by: row.released_by,
      grader_feedback: row.grader_feedback,
    },
  };
}

function mapStudentExamEvents(sessionRows, attemptRows) {
  return [
    ...sessionRows.map(mapOneQuizSessionEvent),
    ...attemptRows.map(mapOneQuizAttemptEvent),
  ];
}

function mapStudentStandardsAndSocialEvents(scormRows, xapiRows, certRows, chatRows) {
  const events = [];
  for (const row of scormRows) {
    const pkgTitle = row.package_title || `Paket #${row.package_id}`;
    const lessonStatus = String(row.lesson_status || '').toLowerCase();
    events.push({
      id: `scorm-${row.attempt_id}`,
      category: 'scorm',
      source: 'scorm_attempts',
      action_type: 'scorm_progress',
      title: `Interaksi SCORM: ${pkgTitle}`,
      description: `Status: ${row.lesson_status || '-'} · Skor: ${row.score_raw ?? '-'} / ${row.score_max ?? 100} · Waktu: ${row.total_time || '-'}`,
      status: lessonStatus === 'passed' || lessonStatus === 'completed' ? 'completed' : 'in_progress',
      occurred_at: toIsoOrNull(row.updated_at),
      meta: { lesson_status: row.lesson_status, score_raw: row.score_raw, score_max: row.score_max, total_time: row.total_time },
    });
  }
  for (const row of xapiRows) {
    const verb = extractVerbLabel(row.verb_id);
    const result = parseJsonSafe(row.result_json, {});
    const scorePart = result?.score?.raw != null ? ` · Skor: ${result.score.raw}` : '';
    let xapiStatus = 'info';
    if (result?.success === false) xapiStatus = 'failed';
    else if (result?.completion) xapiStatus = 'completed';
    events.push({
      id: `xapi-${row.statement_id}`,
      category: 'scorm',
      source: 'xapi_statements',
      action_type: `xapi_${verb}`,
      title: `xAPI: ${verb}`,
      description: `Objek: ${row.object_id || '-'}${scorePart}`,
      status: xapiStatus,
      occurred_at: toIsoOrNull(row.recorded_at),
      meta: { verb_id: row.verb_id, object_id: row.object_id, result },
    });
  }
  for (const row of certRows) {
    events.push({
      id: `cert-${row.certificate_id}`,
      category: 'certificate',
      source: 'student_certificates',
      action_type: 'certificate_issued',
      title: 'Sertifikat Diterbitkan',
      description: `${row.certificate_no || '-'} · ${row.course_title || row.title || 'Sertifikat'}`,
      status: 'completed',
      occurred_at: toIsoOrNull(row.issued_at),
      meta: { certificate_no: row.certificate_no, award_type: row.award_type, issued_by_name: row.issued_by_name, expires_at: toIsoOrNull(row.expires_at) },
    });
  }
  for (const row of chatRows) {
    events.push({
      id: `chat-${row.message_id}`,
      category: 'chat',
      source: 'support_chat_messages',
      action_type: 'support_chat_message',
      title: row.sender_role === 'student' ? 'Mengirim Pesan Live Chat' : 'Balasan Live Chat Admin',
      description: String(row.message_text || '').slice(0, 200) || 'Pesan chat bantuan.',
      status: 'info',
      occurred_at: toIsoOrNull(row.created_at),
      meta: { sender_name: row.sender_name, sender_role: row.sender_role, is_read: Boolean(row.is_read) },
    });
  }
  return events;
}

function buildStudentTimelineEvents({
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
}) {
  return [
    ...mapActivityLogEvents(actRows, 'Aktivitas tercatat pada portal student.', 'Log Aktivitas Student'),
    ...mapStudentEnrollmentEvents(enrollRows, requestRows),
    ...mapStudentMaterialEvents(matRows),
    ...mapStudentExamEvents(sessionRows, attemptRows),
    ...mapStudentStandardsAndSocialEvents(scormRows, xapiRows, certRows, chatRows),
    ...mapForumEvents(forumThreads, forumReplies, true),
  ];
}

function resolveSubmissionStatus(status) {
  if (status === 'published' || status === 'approved') return 'completed';
  if (status === 'rejected') return 'failed';
  return 'pending';
}

function resolveJobEventStatus(status) {
  if (status === 'completed') return 'completed';
  if (status === 'failed' || status === 'completed_with_errors') return 'failed';
  if (status === 'stopped' || status === 'cancelled') return 'warning';
  return 'in_progress';
}

function mapOneStaffSessionEvent(row) {
  const reasonSuffix = row.revoked_reason ? ` (${row.revoked_reason})` : '';
  return {
    id: `auth-${row.session_id}`,
    category: 'auth',
    source: 'auth_refresh_sessions',
    action_type: row.revoked_at ? 'session_revoked' : 'session_login',
    title: row.revoked_at ? 'Sesi Login Berakhir / Logout' : 'Login / Sesi Aktif',
    description: `${shortDeviceLabel(row.user_agent)} · IP ${row.ip_address || '-'}${reasonSuffix}`,
    status: row.revoked_at ? 'neutral' : 'completed',
    occurred_at: toIsoOrNull(row.last_used_at || row.created_at),
    meta: { ip_address: row.ip_address, user_agent: row.user_agent, created_at: toIsoOrNull(row.created_at), revoked_at: toIsoOrNull(row.revoked_at), revoked_reason: row.revoked_reason },
  };
}

function mapOneStaffCourseEvent(row) {
  return {
    id: `crs-${row.course_id}`,
    category: 'course',
    source: 'courses',
    action_type: `course_${row.review_status || 'draft'}`,
    title: `Course: ${row.course_code || row.title}`,
    description: `${row.title} — Status review: ${row.review_status || 'draft'} (${row.category || '-'})`,
    status: row.review_status === 'published' ? 'completed' : 'info',
    occurred_at: toIsoOrNull(row.published_at || row.reviewed_at || row.updated_at || row.created_at),
    meta: { course_code: row.course_code, review_status: row.review_status, category: row.category },
  };
}

function mapOneSubmissionEvent(row) {
  const matLabel = MATERIAL_TYPE_LABELS[row.material_type] || row.material_type || 'Materi';
  return {
    id: `sub-${row.submission_id}`,
    category: 'material',
    source: 'material_submissions',
    action_type: 'material_submitted',
    title: `Mengajukan Materi: ${row.title}`,
    description: `${row.course_code || 'Course'} — Status: ${row.status || 'pending'} (${matLabel})`,
    status: resolveSubmissionStatus(row.status),
    occurred_at: toIsoOrNull(row.updated_at || row.created_at),
    meta: { course_code: row.course_code, material_type: row.material_type, reviewer_comment: row.reviewer_comment, admin_comment: row.admin_comment },
  };
}

function mapOneReviewEvent(row) {
  const commentSuffix = row.reviewer_comment ? ` — ${row.reviewer_comment}` : '';
  return {
    id: `rev-${row.submission_id}`,
    category: 'material',
    source: 'material_submissions',
    action_type: 'material_reviewed',
    title: `Mereview Materi: ${row.title}`,
    description: `Keputusan: ${row.status || '-'}${commentSuffix}`,
    status: row.status === 'rejected' ? 'failed' : 'completed',
    occurred_at: toIsoOrNull(row.reviewed_at || row.updated_at),
    meta: { course_code: row.course_code, submitter_name: row.submitter_name, reviewer_comment: row.reviewer_comment },
  };
}

function mapStaffCoreEvents(sessionRows, courseRows, submissionRows, reviewRows) {
  return [
    ...sessionRows.map(mapOneStaffSessionEvent),
    ...courseRows.map(mapOneStaffCourseEvent),
    ...submissionRows.map(mapOneSubmissionEvent),
    ...reviewRows.map(mapOneReviewEvent),
  ];
}

function mapStaffOpsEvents(jobRows, notifRows, certIssuedRows, roleAuditRows, enrollDecisionRows, gradeReleaseRows, chatRows) {
  const events = [];
  for (const row of jobRows) {
    const jobLabel = JOB_TYPE_LABELS[row.job_type] || row.job_type || 'Job';
    events.push({
      id: `job-${row.job_id}`,
      category: 'job',
      source: 'lms_admin_jobs',
      action_type: `job_${row.job_type || 'run'}`,
      title: `Antrean #${row.job_id}: ${jobLabel}`,
      description: `Status: ${row.status} · Diproses: ${row.processed_items || 0}/${row.total_items || 0} (Berhasil: ${row.success_count || 0}, Gagal: ${row.failure_count || 0})`,
      status: resolveJobEventStatus(row.status),
      occurred_at: toIsoOrNull(row.finished_at || row.started_at || row.created_at),
      meta: { job_id: row.job_id, job_type: row.job_type, status: row.status, success_count: row.success_count, failure_count: row.failure_count },
    });
  }
  for (const row of notifRows) {
    const recipientSuffix = row.recipient_npk ? ` (${row.recipient_npk})` : ' (Broadcast)';
    events.push({
      id: `ntf-${row.notification_id}`,
      category: 'notification',
      source: 'lms_notifications',
      action_type: 'notification_sent',
      title: `Kirim Notifikasi: ${row.title}`,
      description: `Kategori: ${row.category || '-'} · Audiens: ${row.audience_role || '-'}${recipientSuffix}`,
      status: 'info',
      occurred_at: toIsoOrNull(row.created_at),
      meta: { category: row.category, priority: row.priority, audience_role: row.audience_role, recipient_npk: row.recipient_npk },
    });
  }
  for (const row of certIssuedRows) {
    events.push({
      id: `cert-iss-${row.certificate_id}`,
      category: 'certificate',
      source: 'student_certificates',
      action_type: 'certificate_issued_by_staff',
      title: `Menerbitkan Sertifikat: ${row.certificate_no || '-'}`,
      description: `Untuk ${row.student_name || row.student_npk} (${row.student_npk}) — ${row.course_title || row.title}`,
      status: 'completed',
      occurred_at: toIsoOrNull(row.issued_at),
      meta: { student_npk: row.student_npk, student_name: row.student_name, course_title: row.course_title },
    });
  }
  for (const row of roleAuditRows) {
    events.push({
      id: `raud-${row.audit_id}`,
      category: 'system',
      source: 'lms_role_audit_logs',
      action_type: 'role_permission_updated',
      title: `Ubah Hak Akses Role: ${row.role_key}`,
      description: row.summary || 'Perubahan konfigurasi izin role.',
      status: 'warning',
      occurred_at: toIsoOrNull(row.created_at),
      meta: { role_key: row.role_key },
    });
  }
  for (const row of enrollDecisionRows) {
    events.push({
      id: `edec-${row.request_id}`,
      category: 'course',
      source: 'course_enrollment_requests',
      action_type: `enrollment_${row.status}`,
      title: `Keputusan Enrollment: ${row.status}`,
      description: `${row.student_npk || ''} ${row.student_name || ''} · ${row.course_code || row.title || ''}`.trim(),
      status: row.status === 'approved' ? 'completed' : 'failed',
      occurred_at: toIsoOrNull(row.decided_at || row.requested_at),
      meta: { decision_note: row.decision_note, course_code: row.course_code },
    });
  }
  for (const row of gradeReleaseRows) {
    events.push({
      id: `grel-${row.attempt_id}`,
      category: 'exam',
      source: 'course_quiz_attempts',
      action_type: 'grade_released',
      title: 'Publikasi Nilai Ujian',
      description: `${row.student_npk || ''} · ${row.quiz_title || 'Quiz'} (${row.course_code || '-'}) — Skor: ${row.score}`,
      status: 'completed',
      occurred_at: toIsoOrNull(row.released_at),
      meta: { student_npk: row.student_npk, score: row.score, course_code: row.course_code },
    });
  }
  for (const row of chatRows) {
    events.push({
      id: `chat-${row.message_id}`,
      category: 'chat',
      source: 'support_chat_messages',
      action_type: 'support_chat_reply',
      title: `Balas Live Chat: ${row.student_name || row.student_npk}`,
      description: String(row.message_text || '').slice(0, 180),
      status: 'info',
      occurred_at: toIsoOrNull(row.created_at),
      meta: { student_npk: row.student_npk },
    });
  }
  return events;
}

function buildStaffTimelineEvents({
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
}) {
  return [
    ...mapActivityLogEvents(actRows, 'Aktivitas staff tercatat.', 'Log Aktivitas Staff'),
    ...mapStaffCoreEvents(sessionRows, courseRows, submissionRows, reviewRows),
    ...mapStaffOpsEvents(jobRows, notifRows, certIssuedRows, roleAuditRows, enrollDecisionRows, gradeReleaseRows, chatRows),
    ...mapForumEvents(forumThreads, forumReplies, false),
  ];
}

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
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 sa.attempt_id, sa.package_id, sp.title AS package_title, sa.lesson_status, sa.score_raw, sa.score_max, sa.total_time, sa.updated_at FROM dbo.scorm_attempts sa WITH (NOLOCK) LEFT JOIN dbo.scorm_packages sp WITH (NOLOCK) ON sp.package_id = sa.package_id WHERE sa.student_npk = @npk ORDER BY sa.updated_at DESC`, 'student detail scorm_attempts', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 statement_id, verb_id, object_id, course_id, result_json, recorded_at FROM dbo.xapi_statements WITH (NOLOCK) WHERE actor_npk = @npk ORDER BY recorded_at DESC`, 'student detail xapi_statements', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 thread_id, course_code, session_code, title, body, created_at FROM dbo.forum_threads WITH (NOLOCK) WHERE author_npk = @npk ORDER BY created_at DESC`, 'student detail forum_threads', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 reply_id, thread_id, body, created_at FROM dbo.forum_replies WITH (NOLOCK) WHERE author_npk = @npk ORDER BY created_at DESC`, 'student detail forum_replies', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 certificate_id, certificate_no, course_title, title, award_type, issued_by_name, issued_at, expires_at FROM dbo.student_certificates WITH (NOLOCK) WHERE student_npk = @npk ORDER BY issued_at DESC`, 'student detail certificates', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 message_id, sender_name, sender_role, message_text, is_read, created_at FROM dbo.support_chat_messages WITH (NOLOCK) WHERE student_npk = @npk ORDER BY created_at DESC`, 'student detail support_chat', npk),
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
    queryMssqlSafe(mssqlPool, `SELECT TOP ${SOURCE_LIMIT} activity_id, activity_type, description, created_at FROM dbo.activity_logs WITH (NOLOCK) WHERE employee_npk = @npk ORDER BY created_at DESC`, 'staff detail activity_logs', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 session_id, user_role, ip_address, user_agent, created_at, last_used_at, revoked_at, revoked_reason, expires_at FROM dbo.auth_refresh_sessions WITH (NOLOCK) WHERE employee_npk = @npk ORDER BY COALESCE(last_used_at, created_at) DESC`, 'staff detail auth_sessions', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 course_id, course_code, title, category, review_status, status, created_at, updated_at, reviewed_at, published_at FROM dbo.courses WITH (NOLOCK) WHERE status = 'active' AND (created_by = @npk OR assigned_trainer_npk = @npk OR reviewer_npk = @npk OR published_by = @npk) ORDER BY updated_at DESC`, 'staff detail courses', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 ms.submission_id, ms.title, ms.material_type, ms.status, ms.reviewer_comment, ms.admin_comment, ms.created_at, ms.updated_at, c.course_code FROM dbo.material_submissions ms WITH (NOLOCK) LEFT JOIN dbo.course_sessions s WITH (NOLOCK) ON s.session_id = ms.session_id LEFT JOIN dbo.courses c WITH (NOLOCK) ON c.course_id = s.course_id WHERE ms.submitted_by = @npk ORDER BY ms.updated_at DESC`, 'staff detail submissions', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 ms.submission_id, ms.title, ms.material_type, ms.status, ms.submitter_name, ms.reviewer_comment, ms.reviewed_at, ms.updated_at, c.course_code FROM dbo.material_submissions ms WITH (NOLOCK) LEFT JOIN dbo.course_sessions s WITH (NOLOCK) ON s.session_id = ms.session_id LEFT JOIN dbo.courses c WITH (NOLOCK) ON c.course_id = s.course_id WHERE ms.reviewer_npk = @npk AND ms.reviewed_at IS NOT NULL ORDER BY ms.reviewed_at DESC`, 'staff detail reviews', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 job_id, job_type, status, total_items, processed_items, success_count, failure_count, created_at, started_at, finished_at FROM dbo.lms_admin_jobs WITH (NOLOCK) WHERE created_by = @npk ORDER BY created_at DESC`, 'staff detail jobs', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 notification_id, title, category, priority, audience_role, recipient_npk, created_at FROM dbo.lms_notifications WITH (NOLOCK) WHERE sender_npk = @npk ORDER BY created_at DESC`, 'staff detail notifications', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 certificate_id, certificate_no, course_title, title, student_npk, student_name, issued_at FROM dbo.student_certificates WITH (NOLOCK) WHERE issued_by_npk = @npk ORDER BY issued_at DESC`, 'staff detail certificates issued', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 thread_id, course_code, session_code, title, body, created_at FROM dbo.forum_threads WITH (NOLOCK) WHERE author_npk = @npk ORDER BY created_at DESC`, 'staff detail forum threads', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 reply_id, thread_id, body, created_at FROM dbo.forum_replies WITH (NOLOCK) WHERE author_npk = @npk ORDER BY created_at DESC`, 'staff detail forum replies', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 audit_id, role_key, summary, created_at FROM dbo.lms_role_audit_logs WITH (NOLOCK) WHERE changed_by = @npk ORDER BY created_at DESC`, 'staff detail role audit', npk),
    queryMssqlSafe(mssqlPool, `SELECT TOP 100 message_id, student_npk, student_name, message_text, created_at FROM dbo.support_chat_messages WITH (NOLOCK) WHERE sender_npk = @npk ORDER BY created_at DESC`, 'staff detail support chat', npk),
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
      submissions: [...submissionRows.map((r) => ({
        id: `sub-${r.submission_id}`,
        role_action: 'Pengajuan',
        course_code: r.course_code || '',
        title: r.title || '',
        material_type: r.material_type || '',
        status: r.status || 'pending',
        note: r.reviewer_comment || r.admin_comment || '',
        occurred_at: toIsoOrNull(r.updated_at || r.created_at),
      })), ...reviewRows.map((r) => ({
        id: `rev-${r.submission_id}`,
        role_action: 'Review',
        course_code: r.course_code || '',
        title: r.title || '',
        material_type: r.material_type || '',
        status: r.status || 'reviewed',
        note: r.reviewer_comment || '',
        occurred_at: toIsoOrNull(r.reviewed_at || r.updated_at),
      }))].sort((a, b) => toTimestamp(b.occurred_at) - toTimestamp(a.occurred_at)),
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
    throw createHttpError(403, 'FORBIDDEN_ACTIVITY_SCOPE', 'Anda hanya dapat melihat detail aktivitas akun Student atau akun Anda sendiri.');
  }

  const empRes = await mssqlPool.request()
    .input('npk', sql.VarChar(50), npk)
    .query(`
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
  listUserActivityDirectory,
  getUserActivityDetail,
};
