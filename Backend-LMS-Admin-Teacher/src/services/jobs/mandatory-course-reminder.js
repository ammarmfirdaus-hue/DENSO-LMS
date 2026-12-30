const { sql, pool } = require('../../config/database');
const { getStudentManagementPool } = require('../student-auth');
const { publishNotificationEvent } = require('../events/notification-events');
const { logAppEvent } = require('../app-logger');

const DEFAULT_MIN_ENROLL_DAYS = 3;
const DEFAULT_COOLDOWN_DAYS = 7;

async function notifySingleMandatoryCourse(row, cooldownDays) {
  const npk = String(row.student_npk || '').trim();
  const courseCode = String(row.course_code || '').trim();
  const courseTitle = String(row.course_title || courseCode).trim();
  if (!npk || !courseCode) return 0;
  const title = `Pengingat Course Wajib: ${courseCode} - ${courseTitle}`.slice(0, 180);

  try {
    const existing = await pool
      .request()
      .input('npk', sql.VarChar(50), npk)
      .input('titlePrefix', sql.NVarChar(180), `Pengingat Course Wajib: ${courseCode}%`)
      .input('days', sql.Int, cooldownDays).query(`
        SELECT TOP 1 notification_id
        FROM dbo.lms_notifications WITH (NOLOCK)
        WHERE audience_role = 'student'
          AND recipient_npk = @npk
          AND category = 'course'
          AND title LIKE @titlePrefix
          AND created_at >= DATEADD(day, -@days, SYSUTCDATETIME())
      `);
    if (existing.recordset?.length) return 0;

    const progress = Math.max(0, Math.min(100, Math.round(Number(row.progress_percent || 0))));
    const message =
      `Anda belum menyelesaikan course wajib "${courseTitle}" (${courseCode}). Progres saat ini: ${progress}%. Segera lanjutkan pembelajaran hingga 100% agar sertifikat dapat diterbitkan.`.slice(
        0,
        2000
      );

    await pool
      .request()
      .input('npk', sql.VarChar(50), npk)
      .input('title', sql.NVarChar(180), title)
      .input('msg', sql.NVarChar(2000), message).query(`
        INSERT INTO dbo.lms_notifications(audience_role, recipient_npk, title, message, category, priority, sender_npk, sender_role, sender_name, show_popup)
        VALUES('student', @npk, @title, @msg, 'course', 'normal', 'SYSTEM', 'admin', 'DENSO LMS Otomatis', 0)
      `);
    publishNotificationEvent({ roles: ['student'], recipientNpk: npk, type: 'notification_created', showPopup: false });
    return 1;
  } catch {
    return 0;
  }
}

// Finds active students with incomplete mandatory courses and dispatches cooldown-guarded in-app reminders.
async function processMandatoryCourseReminders({
  minEnrollDays = DEFAULT_MIN_ENROLL_DAYS,
  cooldownDays = DEFAULT_COOLDOWN_DAYS,
} = {}) {
  if (!pool?.connected) return { processed: 0, notified: 0 };
  const studentPool = typeof getStudentManagementPool === 'function' ? getStudentManagementPool() : null;
  if (!studentPool) return { processed: 0, notified: 0 };

  const safeMinDays = Math.max(0, Number(minEnrollDays) || 0);
  const safeCooldown = Math.max(1, Number(cooldownDays) || DEFAULT_COOLDOWN_DAYS);

  let rows = [];
  try {
    const [result] = await studentPool.query(
      `SELECT
         s.npk AS student_npk,
         c.course_code,
         c.title AS course_title,
         COALESCE(e.progress, 0) AS progress_percent
       FROM course_enrollments e
       JOIN student_accounts s ON s.student_id = e.student_id
       JOIN courses c ON c.course_id = e.course_id
       WHERE s.account_type = 'student'
         AND s.status = 'active'
         AND c.status = 'active'
         AND LOWER(COALESCE(c.category, '')) IN ('wajib', 'mandatory')
         AND e.enrollment_status = 'active'
         AND COALESCE(e.progress, 0) < 100
         AND e.created_at <= DATE_SUB(NOW(), INTERVAL ? DAY)
       ORDER BY e.created_at ASC
       LIMIT 100`,
      [safeMinDays]
    );
    rows = Array.isArray(result) ? result : [];
  } catch {
    return { processed: 0, notified: 0 };
  }

  const outcomes = await Promise.all(rows.map((row) => notifySingleMandatoryCourse(row, safeCooldown)));
  const notified = outcomes.reduce((sum, val) => sum + val, 0);
  if (notified > 0) {
    logAppEvent({
      level: 'INFO',
      action: 'COURSE_REMINDER',
      resource: 'NOTIFICATIONS',
      message: `Sent ${notified} mandatory course reminder(s)`,
    });
  }
  return { processed: rows.length, notified };
}

module.exports = { processMandatoryCourseReminders };
