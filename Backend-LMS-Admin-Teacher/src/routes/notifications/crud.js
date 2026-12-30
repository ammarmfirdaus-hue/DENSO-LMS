const { z } = require('zod');
const { sql, pool } = require('../../config/database');
const { requirePermission, allowRoles } = require('../../middleware/auth');
const { listStudentAccounts } = require('../../services/student-auth');
const { publishNotificationEvent } = require('../../services/events/notification-events');
const {
  processExpiringCertificates,
  processMandatoryCourseReminders,
} = require('../../services/jobs/recertification-job');
const { buildPaginationMeta } = require('../../middleware/pagination');
const { trustedWriteOrigin } = require('./helpers');

const NOTIFICATIONS_VIEW_PERM = 'notifications.view';
const MEMBERS_CACHE_TTL_MS = 20_000;
const membersCache = new Map();

function isTestRuntime() {
  return process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID !== undefined;
}

// Registers notification listing, unread count, member lookup, read receipts, and soft-delete tombstones.
function registerNotificationCrudRoutes(router) {
  router.post('/run-reminders', allowRoles('admin'), trustedWriteOrigin, async (_req, res, next) => {
    try {
      const [certificates, mandatoryCourses] = await Promise.all([
        processExpiringCertificates(),
        processMandatoryCourseReminders(),
      ]);
      return res.json({
        ok: true,
        certificates,
        mandatoryCourses,
        message: `Pengingat selesai: ${mandatoryCourses.notified || 0} course wajib, ${certificates.notified || 0} sertifikat kedaluwarsa.`,
      });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/unread-count', requirePermission(NOTIFICATIONS_VIEW_PERM), async (req, res, next) => {
    try {
      const result = await pool
        .request()
        .input('role', sql.VarChar(20), req.user.role)
        .input('npk', sql.VarChar(50), req.user.sub)
        .query(`SELECT COUNT_BIG(*) AS unread_count FROM dbo.lms_notifications n WITH (NOLOCK)
          WHERE n.audience_role=@role AND (n.recipient_npk IS NULL OR n.recipient_npk=@npk)
            AND NOT EXISTS (SELECT 1 FROM dbo.lms_notification_reads r WITH (NOLOCK) WHERE r.notification_id=n.notification_id AND r.recipient_role=@role AND r.recipient_npk=@npk)
            AND NOT EXISTS (SELECT 1 FROM dbo.lms_notification_deletes d WITH (NOLOCK) WHERE d.notification_id=n.notification_id AND d.recipient_role=@role AND d.recipient_npk=@npk)`);
      res.set('Cache-Control', 'private, no-store');
      res.json({ unreadCount: Number(result.recordset[0]?.unread_count || 0) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/members', requirePermission('notifications.send'), async (req, res, next) => {
    try {
      const roleKey = req.user.role === 'teacher' ? 'teacher' : 'admin';
      if (!isTestRuntime()) {
        const cached = membersCache.get(roleKey);
        if (cached && cached.expiresAt > Date.now()) {
          return res.json({ members: cached.members });
        }
      }
      const studentsPromise = listStudentAccounts().catch(() => []);
      const employeesPromise =
        roleKey === 'teacher'
          ? Promise.resolve({ recordset: [] })
          : pool
              .request()
              .query(
                `SELECT employee_npk, fullname, email, role, department FROM dbo.employee_accounts WHERE status = 'active' ORDER BY fullname ASC`
              );

      const [students, employeesResult] = await Promise.all([studentsPromise, employeesPromise]);
      const activeStudents = (students || [])
        .filter((s) => s.status === 'active')
        .map((s) => ({
          npk: String(s.employee_npk || s.npk),
          name: s.fullname || s.name || s.employee_npk,
          email: s.email || null,
          role: 'student',
          department: s.department || 'Student',
        }));
      if (roleKey === 'teacher') {
        if (!isTestRuntime())
          membersCache.set(roleKey, { members: activeStudents, expiresAt: Date.now() + MEMBERS_CACHE_TTL_MS });
        return res.json({ members: activeStudents });
      }

      const defaultDeptByRole = { admin: 'Administrator', teacher: 'Instructor' };
      const employees = (employeesResult.recordset || []).map((e) => ({
        npk: String(e.employee_npk),
        name: e.fullname,
        email: e.email || null,
        role: e.role,
        department: e.department || defaultDeptByRole[e.role] || 'Employee',
      }));
      const members = [...employees, ...activeStudents];
      if (!isTestRuntime()) membersCache.set(roleKey, { members, expiresAt: Date.now() + MEMBERS_CACHE_TTL_MS });
      res.json({ members });
    } catch (error) {
      next(error);
    }
  });

  router.get('/', requirePermission(NOTIFICATIONS_VIEW_PERM), async (req, res, next) => {
    const parsed = z.coerce
      .number()
      .int()
      .min(1)
      .max(500)
      .default(50)
      .safeParse(req.query.limit ?? 50);
    if (!parsed.success)
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Batas notifikasi tidak valid.' } });
    const limit = req.pagination?.enabled ? req.pagination.limit : parsed.data;
    const pageNum = req.pagination?.enabled ? req.pagination.page : 1;
    const offset = (pageNum - 1) * limit;
    try {
      const singleQuery = await pool
        .request()
        .input('role', sql.VarChar(20), req.user.role)
        .input('npk', sql.VarChar(50), req.user.sub)
        .input('offset', sql.Int, offset)
        .input('limit', sql.Int, limit).query(`
          SELECT n.notification_id, n.title, n.message, n.category, n.priority,
              n.sender_npk, n.sender_name, n.sender_role, n.created_at, n.image_url,
              CAST(ISNULL(n.show_popup, 0) AS BIT) AS show_popup,
              CAST(CASE WHEN r.notification_id IS NULL THEN 0 ELSE 1 END AS BIT) AS is_read
          FROM dbo.lms_notifications n WITH (NOLOCK)
          LEFT JOIN dbo.lms_notification_reads r WITH (NOLOCK)
            ON r.notification_id = n.notification_id AND r.recipient_role = @role AND r.recipient_npk = @npk
          WHERE n.audience_role = @role AND (n.recipient_npk IS NULL OR n.recipient_npk = @npk)
            AND NOT EXISTS (SELECT 1 FROM dbo.lms_notification_deletes d WITH (NOLOCK) WHERE d.notification_id = n.notification_id AND d.recipient_role = @role AND d.recipient_npk = @npk)
          ORDER BY n.created_at DESC, n.notification_id DESC
          OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;

          SELECT
            COUNT_BIG(*) AS total_count,
            SUM(CASE WHEN r.notification_id IS NULL THEN 1 ELSE 0 END) AS unread_count
          FROM dbo.lms_notifications n WITH (NOLOCK)
          LEFT JOIN dbo.lms_notification_reads r WITH (NOLOCK)
            ON r.notification_id = n.notification_id AND r.recipient_role = @role AND r.recipient_npk = @npk
          WHERE n.audience_role = @role AND (n.recipient_npk IS NULL OR n.recipient_npk = @npk)
            AND NOT EXISTS (SELECT 1 FROM dbo.lms_notification_deletes d WITH (NOLOCK) WHERE d.notification_id = n.notification_id AND d.recipient_role = @role AND d.recipient_npk = @npk);
        `);
      const items = singleQuery.recordsets[0] || [];
      const counts = singleQuery.recordsets[1]?.[0] || {};
      const totalCount = counts.total_count === undefined ? items.length : Number(counts.total_count);
      const unreadCount = Number(counts.unread_count || 0);
      res.set('Cache-Control', 'private, no-store');
      const pagination = req.pagination?.enabled ? buildPaginationMeta(req, totalCount, pageNum) : null;
      res.json({ notifications: items, unreadCount, pagination });
    } catch (error) {
      next(error);
    }
  });

  router.post('/read-all', requirePermission(NOTIFICATIONS_VIEW_PERM), trustedWriteOrigin, async (req, res, next) => {
    try {
      await pool.request().input('role', sql.VarChar(20), req.user.role).input('npk', sql.VarChar(50), req.user.sub)
        .query(`MERGE dbo.lms_notification_reads WITH (HOLDLOCK) AS target
          USING (SELECT n.notification_id,@role AS recipient_role,@npk AS recipient_npk
            FROM dbo.lms_notifications n
            WHERE n.audience_role=@role AND (n.recipient_npk IS NULL OR n.recipient_npk=@npk)
              AND NOT EXISTS (SELECT 1 FROM dbo.lms_notification_deletes d WHERE d.notification_id=n.notification_id AND d.recipient_role=@role AND d.recipient_npk=@npk)) AS source
          ON target.notification_id=source.notification_id AND target.recipient_role=source.recipient_role AND target.recipient_npk=source.recipient_npk
          WHEN NOT MATCHED THEN INSERT(notification_id,recipient_role,recipient_npk) VALUES(source.notification_id,source.recipient_role,source.recipient_npk);`);
      publishNotificationEvent({ roles: [req.user.role], recipientNpk: req.user.sub });
      res.json({ read: true });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:id/read', requirePermission(NOTIFICATIONS_VIEW_PERM), trustedWriteOrigin, async (req, res, next) => {
    const id = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).safeParse(req.params.id);
    if (!id.success)
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'ID notifikasi tidak valid.' } });
    try {
      const result = await pool
        .request()
        .input('id', sql.BigInt, id.data)
        .input('role', sql.VarChar(20), req.user.role)
        .input('npk', sql.VarChar(50), req.user.sub)
        .query(`IF NOT EXISTS(SELECT 1 FROM dbo.lms_notifications n WHERE n.notification_id=@id AND n.audience_role=@role AND (n.recipient_npk IS NULL OR n.recipient_npk=@npk)
            AND NOT EXISTS (SELECT 1 FROM dbo.lms_notification_deletes d WHERE d.notification_id=n.notification_id AND d.recipient_role=@role AND d.recipient_npk=@npk))
          SELECT CAST(0 AS BIT) AS available;
        ELSE BEGIN
          MERGE dbo.lms_notification_reads WITH (HOLDLOCK) AS target
          USING (SELECT @id AS notification_id,@role AS recipient_role,@npk AS recipient_npk) AS source
            ON target.notification_id=source.notification_id AND target.recipient_role=source.recipient_role AND target.recipient_npk=source.recipient_npk
          WHEN NOT MATCHED THEN INSERT(notification_id,recipient_role,recipient_npk) VALUES(source.notification_id,source.recipient_role,source.recipient_npk);
          SELECT CAST(1 AS BIT) AS available;
        END`);
      if (!result.recordset[0]?.available)
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Notifikasi tidak ditemukan.' } });
      publishNotificationEvent({ roles: [req.user.role], recipientNpk: req.user.sub });
      res.json({ read: true });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/', requirePermission(NOTIFICATIONS_VIEW_PERM), trustedWriteOrigin, async (req, res, next) => {
    try {
      await pool.request().input('role', sql.VarChar(20), req.user.role).input('npk', sql.VarChar(50), req.user.sub)
        .query(`MERGE dbo.lms_notification_deletes WITH (HOLDLOCK) AS target
          USING (SELECT n.notification_id, @role AS recipient_role, @npk AS recipient_npk
            FROM dbo.lms_notifications n WHERE n.audience_role = @role AND (n.recipient_npk IS NULL OR n.recipient_npk = @npk)) AS source
          ON target.notification_id = source.notification_id AND target.recipient_role = source.recipient_role AND target.recipient_npk = source.recipient_npk
          WHEN NOT MATCHED THEN INSERT (notification_id, recipient_role, recipient_npk) VALUES (source.notification_id, source.recipient_role, source.recipient_npk);`);
      publishNotificationEvent({ roles: [req.user.role], recipientNpk: req.user.sub });
      res.json({ deleted: true });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:id', requirePermission(NOTIFICATIONS_VIEW_PERM), trustedWriteOrigin, async (req, res, next) => {
    const id = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).safeParse(req.params.id);
    if (!id.success)
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'ID notifikasi tidak valid.' } });
    try {
      const result = await pool
        .request()
        .input('id', sql.BigInt, id.data)
        .input('role', sql.VarChar(20), req.user.role)
        .input('npk', sql.VarChar(50), req.user.sub)
        .query(`IF NOT EXISTS (SELECT 1 FROM dbo.lms_notifications n WHERE n.notification_id = @id AND n.audience_role = @role AND (n.recipient_npk IS NULL OR n.recipient_npk = @npk)
            AND NOT EXISTS (SELECT 1 FROM dbo.lms_notification_deletes d WHERE d.notification_id = n.notification_id AND d.recipient_role = @role AND d.recipient_npk = @npk))
          SELECT CAST(0 AS BIT) AS available;
        ELSE BEGIN
          MERGE dbo.lms_notification_deletes WITH (HOLDLOCK) AS target
          USING (SELECT @id AS notification_id, @role AS recipient_role, @npk AS recipient_npk) AS source
          ON target.notification_id = source.notification_id AND target.recipient_role = source.recipient_role AND target.recipient_npk = source.recipient_npk
          WHEN NOT MATCHED THEN INSERT (notification_id, recipient_role, recipient_npk) VALUES (source.notification_id, source.recipient_role, source.recipient_npk);
          SELECT CAST(1 AS BIT) AS available;
        END`);
      if (!result.recordset[0]?.available)
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Notifikasi tidak ditemukan.' } });
      publishNotificationEvent({ roles: [req.user.role], recipientNpk: req.user.sub });
      res.json({ deleted: true });
    } catch (error) {
      next(error);
    }
  });
}

module.exports = { registerNotificationCrudRoutes };
