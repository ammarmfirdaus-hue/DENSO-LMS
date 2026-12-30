const { sql } = require('../config/database');
const { deleteAccountAvatar } = require('./media/avatar');
const { resetLearnerStatsCache } = require('./learner-stats');

async function fetchDeletedStudentSnapshotRow(conn, cleanNpk, accountTypes) {
  const typePlaceholders = accountTypes.map(() => '?').join(',');
  const [foundRows] = await conn.execute(
    `SELECT student_id, npk, fullname, department, position_name, avatar_path
     FROM student_accounts WHERE npk=? AND account_type IN (${typePlaceholders}) LIMIT 1 FOR UPDATE`,
    [cleanNpk, ...accountTypes]
  );
  if (!Array.isArray(foundRows)) return { outcome: null };
  if (!foundRows.length) return { outcome: false };
  if (!Number(foundRows[0]?.student_id) || !foundRows[0]?.npk) return { outcome: null };
  return { student: foundRows[0] };
}

async function openStudentDeleteConnection(studentPool) {
  if (!studentPool || typeof studentPool.getConnection !== 'function') return null;
  try {
    const conn = await studentPool.getConnection();
    return conn && typeof conn.beginTransaction === 'function' ? conn : null;
  } catch {
    return null;
  }
}

// Cleans empty auto-enrollment scaffolding, snapshots student identity onto historical records,
// and hard-deletes the student_accounts row inside a MySQL transaction while preserving MSSQL certificates & snapshots.
async function preserveAndDeleteStudentAccount(
  npk,
  { studentPool, mssqlPool = null, accountTypes = ['student'] } = {}
) {
  const cleanNpk = String(npk || '').trim();
  if (!cleanNpk) return null;
  const conn = await openStudentDeleteConnection(studentPool);
  if (!conn) return null;

  let student = null;
  let preservedCount = 0;

  try {
    await conn.beginTransaction();
    const lookup = await fetchDeletedStudentSnapshotRow(conn, cleanNpk, accountTypes);
    if (!lookup.student) {
      await conn.rollback().catch(() => {});
      return lookup.outcome;
    }
    student = lookup.student;
    const studentId = student.student_id;
    const studentName = String(student.fullname || cleanNpk).slice(0, 150);
    const studentDept = student.department ? String(student.department).slice(0, 100) : null;
    const studentPos = student.position_name ? String(student.position_name).slice(0, 100) : null;

    // 1. Delete empty auto-enrolled/unstarted scaffolding rows so dummy accounts leave clean history.
    await conn.execute(
      `DELETE FROM course_enrollments
       WHERE student_id=? AND enrollment_status='active'
         AND COALESCE(progress, 0)=0 AND opened_at IS NULL AND score IS NULL AND quiz_score IS NULL AND completed_at IS NULL`,
      [studentId]
    );
    await conn.execute(
      `DELETE FROM material_progress
       WHERE student_id=? AND progress_status='not_started' AND opened_at IS NULL AND completed_at IS NULL`,
      [studentId]
    );
    await conn.execute(`DELETE FROM course_enrollment_requests WHERE student_id=? AND status='pending'`, [studentId]);
    await conn.execute('DELETE FROM student_notification_preferences WHERE student_id=?', [studentId]).catch(() => {});

    // 2. Preserve remaining meaningful academic, quiz, enrollment decision, and activity history with snapshot identity.
    const [enrUpd] = await conn.execute(
      `UPDATE course_enrollments
       SET student_npk=COALESCE(student_npk, ?), student_name=COALESCE(student_name, ?), student_id=NULL
       WHERE student_id=?`,
      [cleanNpk, studentName, studentId]
    );
    const [mpUpd] = await conn.execute(
      `UPDATE material_progress SET student_npk=COALESCE(student_npk, ?), student_id=NULL WHERE student_id=?`,
      [cleanNpk, studentId]
    );
    const [qaUpd] = await conn.execute(
      `UPDATE course_quiz_attempts
       SET student_npk=COALESCE(student_npk, ?), student_name=COALESCE(student_name, ?),
           student_department=COALESCE(student_department, ?), student_position=COALESCE(student_position, ?),
           student_id=NULL
       WHERE student_id=?`,
      [cleanNpk, studentName, studentDept, studentPos, studentId]
    );
    await conn.execute(
      `UPDATE course_enrollment_requests
       SET student_npk=COALESCE(student_npk, ?), student_name=COALESCE(student_name, ?), student_id=NULL
       WHERE student_id=?`,
      [cleanNpk, studentName, studentId]
    );
    const [actUpd] = await conn.execute(
      `UPDATE activity_logs
       SET student_npk=COALESCE(student_npk, ?), student_name=COALESCE(student_name, ?), student_id=NULL
       WHERE student_id=?`,
      [cleanNpk, studentName, studentId]
    );

    preservedCount =
      Number(enrUpd?.affectedRows || 0) +
      Number(mpUpd?.affectedRows || 0) +
      Number(qaUpd?.affectedRows || 0) +
      Number(actUpd?.affectedRows || 0);

    // 3. Physically delete the student account row (cascades 2FA OTPs and in-flight quiz sessions).
    const [delRes] = await conn.execute('DELETE FROM student_accounts WHERE student_id=?', [studentId]);
    await conn.commit();
    if (!delRes?.affectedRows) return false;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    if (typeof conn.release === 'function') conn.release();
  }

  async function snapshotStudentIntoMssql(mssqlPool, cleanNpk, student) {
    if (!mssqlPool || !student) return;
    const studentName = String(student.fullname || cleanNpk).slice(0, 150);
    const studentDept = student.department ? String(student.department).slice(0, 100) : null;
    const studentPos = student.position_name ? String(student.position_name).slice(0, 100) : null;
    try {
      await mssqlPool
        .request()
        .input('npk', sql.VarChar(50), cleanNpk)
        .input('name', sql.NVarChar(150), studentName)
        .input('dept', sql.NVarChar(100), studentDept)
        .input('pos', sql.NVarChar(100), studentPos).query(`
        IF COL_LENGTH(N'dbo.student_progress_snapshots', N'student_name') IS NOT NULL
        BEGIN
          UPDATE dbo.student_progress_snapshots
          SET student_name = COALESCE(student_name, @name),
              student_department = COALESCE(student_department, @dept),
              student_position = COALESCE(student_position, @pos)
          WHERE student_npk = @npk
            AND (COALESCE(progress, 0) > 0 OR enrollment_status = 'completed' OR score IS NOT NULL OR quiz_score IS NOT NULL OR graded_at IS NOT NULL);
        END;
        DELETE FROM dbo.student_progress_snapshots
        WHERE student_npk = @npk
          AND COALESCE(progress, 0) = 0 AND enrollment_status = 'active'
          AND score IS NULL AND quiz_score IS NULL AND graded_at IS NULL;
        DELETE FROM dbo.course_target_students WHERE student_npk = @npk;
        IF OBJECT_ID(N'dbo.push_subscriptions', N'U') IS NOT NULL
          DELETE FROM dbo.push_subscriptions WHERE user_npk = @npk AND user_role = 'student';
      `);
    } catch (syncErr) {
      console.warn('[account-delete] MSSQL snapshot cleanup warning:', syncErr.message);
    }
  }

  await snapshotStudentIntoMssql(mssqlPool, cleanNpk, student);

  await deleteAccountAvatar({ npk: cleanNpk, isStudent: true }).catch(() => {});
  resetLearnerStatsCache();
  return { deleted: true, preservedCount };
}

// Reconnects orphaned MySQL historical rows (enrollments, material progress, quiz attempts, requests, activity logs)
// when a previously deleted student NPK is re-created or restored from backup.
async function reattachOrphanedStudentHistory(conn, studentId, npk) {
  const cleanId = Number(studentId);
  const cleanNpk = String(npk || '').trim();
  if (!conn || !Number.isSafeInteger(cleanId) || cleanId < 1 || !cleanNpk) return { reattached: 0 };

  const [enr] = await conn.execute(
    `UPDATE IGNORE course_enrollments SET student_id = ? WHERE student_id IS NULL AND student_npk = ?`,
    [cleanId, cleanNpk]
  );
  const [mp] = await conn.execute(
    `UPDATE IGNORE material_progress SET student_id = ? WHERE student_id IS NULL AND student_npk = ?`,
    [cleanId, cleanNpk]
  );
  const [qa] = await conn.execute(
    `UPDATE course_quiz_attempts SET student_id = ? WHERE student_id IS NULL AND student_npk = ?`,
    [cleanId, cleanNpk]
  );
  const [req] = await conn.execute(
    `UPDATE IGNORE course_enrollment_requests SET student_id = ? WHERE student_id IS NULL AND student_npk = ?`,
    [cleanId, cleanNpk]
  );
  const [act] = await conn.execute(
    `UPDATE activity_logs SET student_id = ? WHERE student_id IS NULL AND student_npk = ?`,
    [cleanId, cleanNpk]
  );

  resetLearnerStatsCache();
  return {
    reattached:
      Number(enr?.affectedRows || 0) +
      Number(mp?.affectedRows || 0) +
      Number(qa?.affectedRows || 0) +
      Number(req?.affectedRows || 0) +
      Number(act?.affectedRows || 0),
  };
}

// Preserves employee fullname snapshots in SQL Server before deleting dbo.employee_accounts row.
async function snapshotEmployeeBeforeDelete(txOrPool, npk, fallbackName = null) {
  const req = typeof txOrPool?.request === 'function' ? txOrPool.request() : new sql.Request(txOrPool);
  const cleanFallback = fallbackName ? String(fallbackName).trim().slice(0, 150) : cleanSafeNpk(npk);
  await req.input('npk', sql.VarChar(50), npk).input('fallbackName', sql.NVarChar(150), cleanFallback).query(`
      DECLARE @name NVARCHAR(150) = @fallbackName;
      SELECT TOP 1 @name = COALESCE(NULLIF(LTRIM(RTRIM(fullname)), N''), @fallbackName)
      FROM dbo.employee_accounts WHERE employee_npk = @npk;

      IF COL_LENGTH(N'dbo.courses', N'created_by_name') IS NOT NULL
      BEGIN
        UPDATE dbo.courses SET created_by_name = COALESCE(created_by_name, @name) WHERE created_by = @npk;
        UPDATE dbo.courses SET assigned_trainer_npk = NULL, assigned_trainer_name = COALESCE(assigned_trainer_name, @name) WHERE assigned_trainer_npk = @npk;
        UPDATE dbo.courses SET reviewer_npk = NULL, reviewer_name = COALESCE(reviewer_name, @name) WHERE reviewer_npk = @npk;
      END
      ELSE
      BEGIN
        UPDATE dbo.courses SET assigned_trainer_npk = NULL WHERE assigned_trainer_npk = @npk;
        UPDATE dbo.courses SET reviewer_npk = NULL WHERE reviewer_npk = @npk;
      END;

      IF COL_LENGTH(N'dbo.material_submissions', N'submitter_name') IS NOT NULL
      BEGIN
        UPDATE dbo.material_submissions SET submitter_name = COALESCE(submitter_name, @name) WHERE submitted_by = @npk;
        UPDATE dbo.material_submissions SET reviewer_name = COALESCE(reviewer_name, @name) WHERE reviewer_npk = @npk;
      END;

      IF COL_LENGTH(N'dbo.student_progress_snapshots', N'graded_by_name') IS NOT NULL
        UPDATE dbo.student_progress_snapshots SET graded_by_name = COALESCE(graded_by_name, @name) WHERE graded_by = @npk;

      IF COL_LENGTH(N'dbo.activity_logs', N'employee_name') IS NOT NULL
        UPDATE dbo.activity_logs SET employee_name = COALESCE(employee_name, @name) WHERE employee_npk = @npk;

      IF OBJECT_ID(N'dbo.push_subscriptions', N'U') IS NOT NULL
        DELETE FROM dbo.push_subscriptions WHERE user_npk = @npk AND user_role <> 'student';
    `);
}

function cleanSafeNpk(npk) {
  return (
    String(npk || '')
      .trim()
      .slice(0, 50) || 'UNKNOWN'
  );
}

module.exports = {
  preserveAndDeleteStudentAccount,
  snapshotEmployeeBeforeDelete,
  reattachOrphanedStudentHistory,
};
