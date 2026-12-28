const express = require('express');
const { sql, pool } = require('../config/database');
const { authenticate, requirePermission } = require('../middleware/auth');
const { createTrustedOriginGuard } = require('../middleware/trusted-origin');
const { paginateCollection } = require('../middleware/pagination');
const { getActivityFeed, deleteActivityLogEntry, clearActivityFeed } = require('../services/activity-feed');

const trustedWriteOrigin = createTrustedOriginGuard('Permintaan aktivitas ditolak.');

// Restricts destructive log-cleanup routes strictly to Admin operators without duplicating role checks.
function requireAdminOperator(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({
      error: { code: 'FORBIDDEN', message: 'Hanya Admin yang dapat menghapus log aktivitas.' }
    });
  }
  return next();
}
const { getDashboardAnalytics } = require('../services/dashboard-analytics');
const { encodePublicId } = require('../services/public-route-id');
const { attachSseHeartbeatAndExpiry } = require('../services/static-media');
const { DEFAULT_LEARNER_STATS, loadCourseLearnerStatsMap } = require('../services/learner-stats');
const { getStudentManagementPool } = require('../services/student-auth');

const router = express.Router();
router.use(authenticate);

const formatBadgeCount = (n) => (n > 99 ? '99+' : n);

async function fetchUnreadNotifBadge(role, npk) {
  try {
    const notifRes = await pool.request()
      .input('role', sql.VarChar(20), role)
      .input('npk', sql.VarChar(50), npk)
      .query(`SELECT COUNT_BIG(*) AS count FROM dbo.lms_notifications n WITH (NOLOCK)
        WHERE n.audience_role=@role AND (n.recipient_npk IS NULL OR n.recipient_npk=@npk)
          AND NOT EXISTS (
            SELECT 1 FROM dbo.lms_notification_reads r WITH (NOLOCK)
            WHERE r.notification_id=n.notification_id AND r.recipient_role=@role AND r.recipient_npk=@npk
          )
          AND NOT EXISTS (
            SELECT 1 FROM dbo.lms_notification_deletes d WITH (NOLOCK)
            WHERE d.notification_id=n.notification_id AND d.recipient_role=@role AND d.recipient_npk=@npk
          )`);
    const count = Number(notifRes.recordset[0]?.count || 0);
    return count > 0 ? formatBadgeCount(count) : null;
  } catch { return null; }
}

async function fetchPendingCourseBadge(role, npk) {
  try {
    if (role === 'admin') {
      const crsRes = await pool.request()
        .query(`SELECT COUNT_BIG(*) AS count FROM dbo.courses WITH (NOLOCK) WHERE status='active' AND review_status = 'pending_admin'`);
      const count = Number(crsRes.recordset[0]?.count || 0);
      return count > 0 ? formatBadgeCount(count) : null;
    }
    if (role === 'reviewer') {
      const crsRes = await pool.request()
        .input('npk', sql.VarChar(50), npk)
        .query(`SELECT COUNT_BIG(*) AS count FROM dbo.courses WITH (NOLOCK) WHERE status='active' AND review_status = 'pending_review' AND reviewer_npk = @npk`);
      const count = Number(crsRes.recordset[0]?.count || 0);
      return count > 0 ? formatBadgeCount(count) : null;
    }
    return null;
  } catch { return null; }
}

async function fetchPendingEnrollmentBadge() {
  try {
    const studentPool = getStudentManagementPool();
    if (!studentPool) return null;
    const [enrollRows] = await studentPool.execute("SELECT COUNT(*) AS count FROM course_enrollment_requests WHERE status = 'pending'");
    const count = Number(enrollRows[0]?.count || 0);
    return count > 0 ? formatBadgeCount(count) : null;
  } catch { return null; }
}

async function fetchSupportChatBadge(role) {
  try {
    if (role !== 'admin') return null;
    const chatRes = await pool.request()
      .query(`SELECT COUNT_BIG(*) AS count FROM dbo.support_chat_messages WITH (NOLOCK) WHERE sender_role = 'student' AND is_read = 0`);
    return Number(chatRes.recordset[0]?.count || 0) > 0 ? 'NEW' : null;
  } catch { return null; }
}

// Returns per-menu unread/pending counters; each source fails independently so partial outages still return badges.
router.get('/menu-badges', async (req, res, next) => {
  try {
    const role = req.user.role;
    const npk = req.user.sub;
    const [notifications, courses, enrollments, supportChat] = await Promise.all([
      fetchUnreadNotifBadge(role, npk),
      fetchPendingCourseBadge(role, npk),
      fetchPendingEnrollmentBadge(),
      fetchSupportChatBadge(role)
    ]);

    const badges = {};
    if (notifications) badges.notifications = notifications;
    if (courses) badges.courses = courses;
    if (enrollments) badges.enrollments = enrollments;
    if (supportChat) badges['support-chat'] = supportChat;

    res.set('Cache-Control', 'private, no-store');
    res.json({ badges });
  } catch (error) {
    next(error);
  }
});

router.get('/analytics', requirePermission('dashboard.view'), async (req, res, next) => {
  try {
    const scopeUser = req.user.role === 'teacher' ? req.user : { ...req.user, role: 'admin' };
    const analytics = await getDashboardAnalytics({ user: scopeUser, days: req.query.days });
    res.set('Cache-Control', 'private, no-store');
    res.json(analytics);
  } catch (error) { next(error); }
});

router.get('/summary', requirePermission('dashboard.view'), async (req, res, next) => {
  try {
    const isWideReader = req.user.role !== 'teacher';
    const result = await pool.request().input('isAdmin', sql.Bit, isWideReader).input('npk', sql.VarChar(50), req.user.sub)
      .query(`SELECT (SELECT COUNT_BIG(*) FROM dbo.courses c WHERE c.status = 'active' AND (@isAdmin=1 OR c.created_by=@npk OR c.assigned_trainer_npk=@npk)) AS active_courses,
                     CASE WHEN @isAdmin=1 THEN (SELECT COUNT_BIG(*) FROM dbo.employee_accounts WHERE status='active')
                       ELSE (SELECT COUNT_BIG(DISTINCT p.student_npk) FROM dbo.student_progress_snapshots p
                         JOIN dbo.courses c ON c.course_code=p.course_code WHERE c.created_by=@npk OR c.assigned_trainer_npk=@npk) END AS active_employees,
                     (SELECT COUNT_BIG(*) FROM dbo.course_sessions s JOIN dbo.courses c ON c.course_id=s.course_id
                       WHERE s.status='active' AND (@isAdmin=1 OR c.created_by=@npk OR c.assigned_trainer_npk=@npk)) AS active_sessions`);
    res.json({ summary: result.recordset[0] });
  } catch (error) { next(error); }
});

// Lists accessible courses enriched with live enrollment progress counts from Student MySQL.
router.get('/courses', requirePermission('courses.view'), async (_req, res, next) => {
  try {
    const isWideReader = _req.user.role !== 'teacher';
    const request = pool.request().input('isAdmin', sql.Bit, isWideReader).input('npk', sql.VarChar(50), _req.user.sub);
    const result = await request.query(`SELECT c.course_id, c.course_code, c.title, c.description, c.category, c.enrollment_scope,
      c.review_status, c.reviewer_npk, rev.fullname AS reviewer_name, c.reviewer_comment, c.admin_comment,
      c.reviewed_at, c.published_at, c.thumbnail_path, c.assigned_trainer_npk,
      trainer.fullname AS assigned_trainer_name,
      c.status, c.created_at, c.updated_at,
      COUNT(DISTINCT s.session_id) AS session_count,
      COUNT(DISTINCT m.material_id) AS material_count,
      (SELECT COUNT(*) FROM dbo.course_target_students ts WHERE ts.course_id = c.course_id) AS target_student_count
      FROM dbo.courses c
      LEFT JOIN dbo.course_sessions s ON s.course_id = c.course_id
      LEFT JOIN dbo.course_materials m ON m.session_id = s.session_id
      LEFT JOIN dbo.employee_accounts trainer ON trainer.employee_npk = c.assigned_trainer_npk
      LEFT JOIN dbo.employee_accounts rev ON rev.employee_npk = c.reviewer_npk
      WHERE c.status = 'active' AND (@isAdmin=1 OR c.created_by=@npk OR c.assigned_trainer_npk=@npk)
      GROUP BY c.course_id, c.course_code, c.title, c.description, c.category, c.enrollment_scope,
        c.review_status, c.reviewer_npk, rev.fullname, c.reviewer_comment, c.admin_comment,
        c.reviewed_at, c.published_at, c.thumbnail_path, c.assigned_trainer_npk, trainer.fullname, c.status, c.created_at, c.updated_at
      ORDER BY c.created_at DESC, c.course_id DESC`);
    const learnerStatsByCode = await loadCourseLearnerStatsMap(
      result.recordset.map(c => c.course_code),
      'dashboard/courses'
    );

    const page = paginateCollection(_req, result.recordset.map(course => {
      const st = learnerStatsByCode.get(String(course.course_code)) || DEFAULT_LEARNER_STATS;
      return {
        ...course,
        ...st,
        review_status: course.review_status || 'draft',
        enrollment_scope: course.enrollment_scope || 'all',
        public_id: encodePublicId('course', course.course_id)
      };
    }));
    res.json({ courses: page.data, ...(page.pagination ? { pagination: page.pagination } : {}) });
  } catch (error) { next(error); }
});

const activeActivityStreams = new Map();
// SSE feed polling getActivityFeed every 4s (max 5 concurrent streams per user, expires with JWT).
router.get('/activity/events', requirePermission('activity.view'), async (req, res, next) => {
  const streamKey = `${req.user.role}:${req.user.sub}`;
  const current = activeActivityStreams.get(streamKey) || 0;
  if (current >= 5) return res.status(429).json({ error: { code: 'STREAM_LIMIT', message: 'Batas koneksi aktivitas realtime tercapai.' } });
  try {
    const initial = await getActivityFeed(req.user.role, 1);
    let lastActivityKey = initial[0]?.activity_id || '';
    activeActivityStreams.set(streamKey, current + 1);
    res.status(200).set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.flushHeaders?.();
    res.write('event: ready\ndata: {}\n\n');

    let checking = false;
    const poll = async () => {
      if (checking || res.writableEnded) return;
      checking = true;
      try {
        const latest = (await getActivityFeed(req.user.role, 1))[0];
        if (latest && latest.activity_id !== lastActivityKey) {
          lastActivityKey = latest.activity_id;
          res.write(`id: ${latest.activity_id}\nevent: activity\ndata: ${JSON.stringify(latest)}\n\n`);
        }
      } catch (error) {
        console.warn('[activity-feed] Realtime check failed:', error.message);
      } finally { checking = false; }
    };
    const pollTimer = setInterval(poll, 4000);
    attachSseHeartbeatAndExpiry(req, res, {
      streamKey,
      activeStreams: activeActivityStreams,
      onClose: () => clearInterval(pollTimer)
    });
  } catch (error) { next(error); }
});

router.get('/activity', requirePermission('activity.view'), async (_req, res, next) => {
  try {
    const activities = await getActivityFeed(_req.user.role, 100);
    const page = paginateCollection(_req, activities);
    res.set('Cache-Control', 'private, no-store');
    res.json({ activities: page.data, ...(page.pagination ? { pagination: page.pagination } : {}) });
  } catch (error) { next(error); }
});

router.delete('/activity', requireAdminOperator, requirePermission('activity.view'), trustedWriteOrigin, async (_req, res, next) => {
  try {
    const result = await clearActivityFeed();
    res.json({ message: 'Seluruh riwayat log aktivitas berhasil dihapus.', ...result });
  } catch (error) { next(error); }
});

router.delete('/activity/:id', requireAdminOperator, requirePermission('activity.view'), trustedWriteOrigin, async (req, res, next) => {
  try {
    const result = await deleteActivityLogEntry(req.params.id);
    res.json({ message: 'Log aktivitas berhasil dihapus.', ...result });
  } catch (error) { next(error); }
});

module.exports = router;
