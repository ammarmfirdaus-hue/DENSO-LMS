const express = require('express');
const { sql, pool } = require('../config/database');
const { authenticate, requirePermission } = require('../middleware/auth');
const { paginateCollection } = require('../middleware/pagination');
const { getActivityFeed } = require('../services/activity-feed');
const { getDashboardAnalytics } = require('../services/dashboard-analytics');
const { encodePublicId } = require('../services/public-route-id');
const { getStudentManagementPool } = require('../services/student-auth');

const router = express.Router();
router.use(authenticate);

router.get('/menu-badges', async (req, res, next) => {
  try {
    const role = req.user.role;
    const npk = req.user.sub;
    const isAdmin = role === 'admin';
    const isReviewer = role === 'reviewer';

    const badges = {};

    // 1. Notifikasi belum dibaca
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
      const notifCount = Number(notifRes.recordset[0]?.count || 0);
      if (notifCount > 0) badges['notifications'] = notifCount > 99 ? '99+' : notifCount;
    } catch {}

    // 2. Course menunggu persetujuan / review (Admin: pending_admin, Reviewer: pending_review)
    try {
      if (isAdmin) {
        const crsRes = await pool.request()
          .query(`SELECT COUNT_BIG(*) AS count FROM dbo.courses WITH (NOLOCK) WHERE status='active' AND review_status = 'pending_admin'`);
        const crsCount = Number(crsRes.recordset[0]?.count || 0);
        if (crsCount > 0) badges['courses'] = crsCount > 99 ? '99+' : crsCount;
      } else if (isReviewer) {
        const crsRes = await pool.request()
          .input('npk', sql.VarChar(50), npk)
          .query(`SELECT COUNT_BIG(*) AS count FROM dbo.courses WITH (NOLOCK) WHERE status='active' AND review_status = 'pending_review' AND reviewer_npk = @npk`);
        const crsCount = Number(crsRes.recordset[0]?.count || 0);
        if (crsCount > 0) badges['courses'] = crsCount > 99 ? '99+' : crsCount;
      }
    } catch {}

    // 3. Persetujuan Course / Enrollment menunggu keputusan
    try {
      const studentPool = getStudentManagementPool();
      if (studentPool) {
        const [enrollRows] = await studentPool.execute(
          "SELECT COUNT(*) AS count FROM course_enrollment_requests WHERE status = 'pending'"
        );
        const enrollCount = Number(enrollRows[0]?.count || 0);
        if (enrollCount > 0) badges['enrollments'] = enrollCount > 99 ? '99+' : enrollCount;
      }
    } catch {}

    // 4. Pusat Bantuan (Chat belum terbaca dari student, khusus Admin)
    try {
      if (isAdmin) {
        const chatRes = await pool.request()
          .query(`SELECT COUNT_BIG(*) AS count FROM dbo.support_chat_messages WITH (NOLOCK) WHERE sender_role = 'student' AND is_read = 0`);
        const chatCount = Number(chatRes.recordset[0]?.count || 0);
        if (chatCount > 0) badges['support-chat'] = 'NEW';
      }
    } catch {}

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
    let learnerStatsByCode = new Map();
    try {
      const courseCodes = result.recordset.map(c => c.course_code).filter(Boolean);
      if (courseCodes.length > 0) {
        const studentPool = getStudentManagementPool();
        if (studentPool) {
          const placeholders = courseCodes.map(() => '?').join(',');
          const [statRows] = await studentPool.execute(
            `SELECT c.course_code,
                    COUNT(*) AS enrolled_students,
                    SUM(CASE WHEN e.enrollment_status = 'completed' THEN 1 ELSE 0 END) AS completed_students,
                    SUM(CASE
                      WHEN e.enrollment_status = 'active' AND (
                        COALESCE(e.progress, 0) > 0
                        OR e.opened_at IS NOT NULL
                        OR EXISTS (
                          SELECT 1 FROM material_progress mp
                          JOIN course_materials m ON m.material_id = mp.material_id AND m.is_active = 1
                          JOIN course_sessions cs ON cs.session_id = m.session_id AND cs.status = 'active'
                          WHERE cs.course_id = c.course_id AND mp.student_id = e.student_id
                            AND mp.progress_status IN ('in_progress', 'completed')
                        )
                        OR EXISTS (
                          SELECT 1 FROM course_quiz_attempts qa
                          JOIN course_quizzes q ON q.quiz_id = qa.quiz_id
                          WHERE q.course_id = c.course_id AND qa.student_id = e.student_id
                        )
                      ) THEN 1 ELSE 0 END) AS in_progress_students
             FROM course_enrollments e
             JOIN courses c ON c.course_id = e.course_id
             JOIN student_accounts s ON s.student_id = e.student_id AND s.status = 'active'
             WHERE e.enrollment_status IN ('active', 'completed')
               AND c.course_code IN (${placeholders})
             GROUP BY c.course_code`,
            courseCodes
          );
          for (const r of statRows) {
            const enrolled = Number(r.enrolled_students || 0);
            const completed = Number(r.completed_students || 0);
            const inProgress = Number(r.in_progress_students || 0);
            learnerStatsByCode.set(String(r.course_code), {
              enrolled_students: enrolled,
              in_progress_students: inProgress,
              completed_students: completed,
              not_started_students: Math.max(0, enrolled - completed - inProgress)
            });
          }
        }
      }
    } catch (statErr) {
      console.error('Failed to load learner stats for dashboard/courses:', statErr.message);
    }

    const page = paginateCollection(_req, result.recordset.map(course => {
      const st = learnerStatsByCode.get(String(course.course_code)) || {
        enrolled_students: 0,
        in_progress_students: 0,
        completed_students: 0,
        not_started_students: 0
      };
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
    const heartbeat = setInterval(() => {
      if (req.user?.exp && Date.now() >= Number(req.user.exp) * 1000) {
        res.end();
        return;
      }
      res.write(': keep-alive\n\n');
    }, 25000);
    const rawRemainingMs = ((Number(req.user.exp) || Math.floor(Date.now() / 1000) + 8 * 60 * 60) * 1000) - Date.now();
    const remainingSessionMs = Math.min(2_147_483_647, Math.max(1000, rawRemainingMs));
    const expiry = setTimeout(() => res.end(), remainingSessionMs);
    res.on('close', () => {
      clearInterval(pollTimer);
      clearInterval(heartbeat);
      clearTimeout(expiry);
      const nextCount = Math.max(0, (activeActivityStreams.get(streamKey) || 1) - 1);
      if (nextCount) activeActivityStreams.set(streamKey, nextCount);
      else activeActivityStreams.delete(streamKey);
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

module.exports = router;
