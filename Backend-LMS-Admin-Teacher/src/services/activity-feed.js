const { sql, pool } = require('../config/database');
const { listStudentActivityLogs, getStudentManagementPool } = require('./student-auth');

const MAX_ACTIVITY_ITEMS = 200;

// Merges employee activity, student activity (MySQL), and terminal admin job events in parallel into one feed.
// Admins see all records; teachers see only teacher-scoped employee and job events.
async function getActivityFeed(role, limit = 100) {
  const safeLimit = Math.max(1, Math.min(MAX_ACTIVITY_ITEMS, Number(limit) || 100));
  const employeePromise = pool.request().input('role', sql.VarChar(20), role).input('limit', sql.Int, safeLimit)
    .query(`SELECT TOP (@limit)
      a.activity_id, a.activity_type, a.description, a.created_at,
      a.employee_npk, COALESCE(e.fullname, a.employee_name, a.employee_npk) AS actor_name, COALESCE(e.role, 'system') AS actor_role,
      'employee' AS activity_source
    FROM dbo.activity_logs a
    LEFT JOIN dbo.employee_accounts e ON e.employee_npk=a.employee_npk
    WHERE @role='admin' OR e.role='teacher'
    ORDER BY a.created_at DESC, a.activity_id DESC`);

  const studentPromise = listStudentActivityLogs(safeLimit).catch((error) => {
    // Keep the employee activity feed available during a temporary Student DB outage.
    console.warn('[activity-feed] Student activity source unavailable:', error.message);
    return [];
  });

  const jobPromise = pool
    .request()
    .input('role', sql.VarChar(20), role)
    .input('limit', sql.Int, safeLimit)
    .query(
      `SELECT TOP (@limit)
        e.event_id, e.job_id, e.item_no, e.item_label, e.item_status, e.message, e.created_at,
        j.job_type, j.created_by AS employee_npk, j.created_by_role,
        COALESCE(emp.fullname, j.created_by) AS actor_name
      FROM dbo.lms_admin_job_events e
      JOIN dbo.lms_admin_jobs j ON j.job_id = e.job_id
      LEFT JOIN dbo.employee_accounts emp ON emp.employee_npk = j.created_by
      WHERE (@role = 'admin' OR j.created_by_role = 'teacher')
        AND e.item_status IN ('completed', 'failed', 'stopped')
      ORDER BY e.created_at DESC, e.event_id DESC`
    )
    .catch((error) => {
      console.warn('[activity-feed] Job activity source unavailable:', error.message);
      return { recordset: [] };
    });

  const [employeeResult, studentRows, jobResult] = await Promise.all([employeePromise, studentPromise, jobPromise]);

  const jobTypeMap = {
    demo_account_email: 'Email Akun Demo',
    users: 'Kelola Pengguna',
    records_delete: 'Hapus Data Massal',
    enrollments_decision: 'Persetujuan Course',
    notifications_broadcast: 'Notifikasi Broadcast',
    backup_restore: 'Pemulihan Data Backup',
  };
  const jobStatusMeta = {
    failed: { label: 'Gagal', activityType: 'Job Gagal' },
    stopped: { label: 'Dihentikan', activityType: 'Job Dihentikan' },
  };
  const jobRows = (jobResult?.recordset || []).map((row) => {
    const meta = jobStatusMeta[row.item_status] || { label: 'Berhasil', activityType: 'Job Berhasil' };
    const jobTypeLabel = jobTypeMap[row.job_type] || row.job_type || 'Antrean';
    const detailMsg = row.message ? `: ${row.message}` : '';
    return {
      activity_id: `job-event-${row.event_id}`,
      activity_type: meta.activityType,
      description: `Antrean #${row.job_id} (${jobTypeLabel}) · Item ${row.item_label} ${meta.label}${detailMsg}`,
      created_at: row.created_at,
      employee_npk: row.employee_npk,
      actor_name: row.actor_name || 'System',
      actor_role: row.created_by_role || 'admin',
      activity_source: 'job',
      job_id: row.job_id,
      job_type: row.job_type,
      item_no: row.item_no,
      item_label: row.item_label,
      item_status: row.item_status,
      message: row.message,
    };
  });

  const items = [
    ...employeeResult.recordset.map((row) => ({
      ...row,
      activity_id: `employee-${row.activity_id}`,
      activity_source: 'employee',
    })),
    ...studentRows.map((row) => ({
      ...row,
      activity_id: `student-${row.activity_id}`,
      activity_source: 'student',
    })),
    ...jobRows,
  ];
  items.sort((left, right) => {
    const timeDelta = new Date(right.created_at).getTime() - new Date(left.created_at).getTime();
    if (timeDelta) return timeDelta;
    return String(right.activity_id).localeCompare(String(left.activity_id), undefined, { numeric: true });
  });
  return items.slice(0, safeLimit);
}

// Creates a typed HTTP error without duplicating status assignment boilerplate.
function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// Deletes a single activity feed entry across SQL Server (employee/job-event) or MySQL (student).
async function deleteActivityLogEntry(rawId, deps = {}) {
  const idText = String(rawId || '').trim();
  const match = /^(employee|student|job-event)-(\d+)$/.exec(idText);
  if (!match) throw createHttpError(400, 'ID log aktivitas tidak valid.');

  const source = match[1];
  const numericId = Number(match[2]);
  if (!Number.isSafeInteger(numericId) || numericId <= 0) {
    throw createHttpError(400, 'ID log aktivitas tidak valid.');
  }

  const mssqlPool = deps.pool || pool;
  const studentPoolFn = deps.getStudentManagementPool || getStudentManagementPool;

  if (source === 'employee') {
    const res = await mssqlPool
      .request()
      .input('id', sql.BigInt, numericId)
      .query('DELETE FROM dbo.activity_logs WHERE activity_id = @id');
    if (!res.rowsAffected?.[0]) throw createHttpError(404, 'Catatan aktivitas tidak ditemukan.');
    return { deleted: true, activity_id: idText, source };
  }

  if (source === 'job-event') {
    const res = await mssqlPool
      .request()
      .input('id', sql.BigInt, numericId)
      .query(
        "DELETE FROM dbo.lms_admin_job_events WHERE event_id = @id AND item_status IN ('completed', 'failed', 'stopped')"
      );
    if (!res.rowsAffected?.[0]) throw createHttpError(404, 'Catatan antrean tidak ditemukan atau masih berjalan.');
    return { deleted: true, activity_id: idText, source };
  }

  const studentPool = studentPoolFn();
  const [mysqlRes] = await studentPool.query('DELETE FROM activity_logs WHERE activity_id = ?', [numericId]);
  if (!mysqlRes?.affectedRows) throw createHttpError(404, 'Catatan aktivitas student tidak ditemukan.');
  return { deleted: true, activity_id: idText, source };
}

// Clears recorded activity logs across employee logs, student logs, and terminal job events.
async function clearActivityFeed(deps = {}) {
  const mssqlPool = deps.pool || pool;
  const studentPoolFn = deps.getStudentManagementPool || getStudentManagementPool;

  const employeeRes = await mssqlPool.request().query('DELETE FROM dbo.activity_logs');
  const jobRes = await mssqlPool
    .request()
    .query("DELETE FROM dbo.lms_admin_job_events WHERE item_status IN ('completed', 'failed', 'stopped')");

  let studentDeleted = 0;
  try {
    const studentPool = studentPoolFn();
    const [mysqlRes] = await studentPool.query('DELETE FROM activity_logs');
    studentDeleted = Number(mysqlRes?.affectedRows || 0);
  } catch (error) {
    console.warn('[activity-feed] Student activity cleanup skipped:', error.message);
  }

  return {
    cleared: true,
    counts: {
      employee: Number(employeeRes.rowsAffected?.[0] || 0),
      jobEvents: Number(jobRes.rowsAffected?.[0] || 0),
      student: studentDeleted,
    },
  };
}

module.exports = { getActivityFeed, deleteActivityLogEntry, clearActivityFeed };
