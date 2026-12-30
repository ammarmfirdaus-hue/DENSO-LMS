// Sends automated reminders for expiring certificates and runs mandatory course checks.
const { sql, pool } = require('../../config/database');
const { publishNotificationEvent } = require('../events/notification-events');
const { logAppEvent } = require('../app-logger');
const { processMandatoryCourseReminders } = require('./mandatory-course-reminder');

const DEFAULT_RECERT_WINDOW_DAYS = 30;
const DEFAULT_INTERVAL_MS = 6 * 60 * 60 * 1000;

async function notifySingleExpiringCert(row) {
  try {
    const expiredAlready = new Date(row.expires_at).getTime() <= Date.now();
    const expStr = new Date(row.expires_at).toISOString().slice(0, 10);
    const title = expiredAlready
      ? `Masa Berlaku Sertifikat Berakhir: ${row.title}`
      : `Pengingat Re-sertifikasi: ${row.title}`;
    const message = expiredAlready
      ? `Sertifikat "${row.title}" telah kedaluwarsa per ${expStr}. Silakan ikuti pelatihan ulang untuk memperbarui sertifikasi Anda.`
      : `Sertifikat "${row.title}" akan kedaluwarsa pada ${expStr}. Segera jadwalkan re-sertifikasi Anda.`;

    await pool
      .request()
      .input('npk', sql.VarChar(50), String(row.student_npk))
      .input('title', sql.NVarChar(180), title.slice(0, 180))
      .input('msg', sql.NVarChar(2000), message.slice(0, 2000)).query(`
        INSERT INTO dbo.lms_notifications(audience_role, recipient_npk, title, message, category, priority, sender_npk, sender_role, sender_name, show_popup)
        VALUES('student', @npk, @title, @msg, 'course', 'important', 'SYSTEM', 'admin', 'DENSO LMS Otomatis', 1)
      `);
    await pool
      .request()
      .input('cid', sql.BigInt, row.certificate_id)
      .query('UPDATE dbo.student_certificates SET recert_notified_at = SYSUTCDATETIME() WHERE certificate_id = @cid');
    publishNotificationEvent({
      roles: ['student'],
      recipientNpk: String(row.student_npk),
      type: 'notification_created',
      showPopup: true,
    });
    return 1;
  } catch {
    return 0;
  }
}

async function processExpiringCertificates(windowDays = DEFAULT_RECERT_WINDOW_DAYS) {
  if (!pool?.connected) return { processed: 0 };
  const result = await pool
    .request()
    .input('days', sql.Int, Math.max(1, Number(windowDays) || DEFAULT_RECERT_WINDOW_DAYS)).query(`
      SELECT TOP 100 sc.certificate_id, sc.student_npk, sc.student_name, sc.title, sc.course_id,
             sc.course_title, sc.expires_at, c.recertify_course_id
      FROM dbo.student_certificates sc
      LEFT JOIN dbo.courses c ON c.course_id = sc.course_id
      WHERE sc.expires_at IS NOT NULL
        AND sc.recert_notified_at IS NULL
        AND sc.expires_at <= DATEADD(day, @days, SYSUTCDATETIME())
      ORDER BY sc.expires_at ASC
    `);

  const rows = result.recordset || [];
  const outcomes = await Promise.all(rows.map((row) => notifySingleExpiringCert(row)));
  const notified = outcomes.reduce((sum, n) => sum + n, 0);
  if (notified > 0) {
    logAppEvent({
      level: 'INFO',
      action: 'RECERTIFICATION',
      resource: 'CERTIFICATES',
      message: `Sent ${notified} re-certification reminder(s)`,
    });
  }
  return { processed: rows.length, notified };
}

function startRecertificationWorker(intervalMs = DEFAULT_INTERVAL_MS) {
  if (process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID !== undefined) return () => {};
  const runOnce = () => {
    void processExpiringCertificates().catch(() => {});
    void processMandatoryCourseReminders().catch(() => {});
  };
  const initialTimer = setTimeout(runOnce, 45_000);
  initialTimer.unref?.();
  const loopTimer = setInterval(runOnce, intervalMs);
  loopTimer.unref?.();
  return () => {
    clearTimeout(initialTimer);
    clearInterval(loopTimer);
  };
}

module.exports = { processExpiringCertificates, processMandatoryCourseReminders, startRecertificationWorker };
