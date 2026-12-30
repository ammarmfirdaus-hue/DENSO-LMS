const mysql = require('mysql2/promise');
const { sql, pool } = require('../config/database');
const env = require('../config/env');
const { buildStudentDbConfig } = require('../config/student-db');
const { getApiBaseUrl } = require('./system-settings');

let studentPool;
let running = false;
let inFlightPromise = null;
let lastSyncAt = null;
let lastSyncError = null;

async function runSequential(items, fn, index = 0) {
  if (index >= items.length) return;
  await fn(items[index]);
  await runSequential(items, fn, index + 1);
}

function trimTrailingSlashes(raw) {
  let text = String(raw || '');
  while (text.endsWith('/')) {
    text = text.slice(0, -1);
  }
  return text;
}

// Resolves a relative thumbnail path against the configured public API base URL for the Student portal.
function resolveStudentThumbnailUrl(thumbnailPath, publicApiUrl) {
  const value = String(thumbnailPath || '').trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  const base = trimTrailingSlashes(publicApiUrl);
  const normalizedPath = value.startsWith('/') ? value : `/${value}`;
  return `${base}${normalizedPath}`;
}

async function syncCoursesToMysql(mysqlConn, mssqlCourses, publicApiUrl) {
  const upsertCourse = `INSERT INTO courses(course_code,title,description,category,target_division,enrollment_scope,thumbnail_path,status,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE title=VALUES(title),description=VALUES(description),
    category=VALUES(category),target_division=VALUES(target_division),enrollment_scope=VALUES(enrollment_scope),thumbnail_path=VALUES(thumbnail_path),status=VALUES(status),updated_at=VALUES(updated_at)`;
  await runSequential(mssqlCourses.recordset, async (course) => {
    const thumbnailUrl = resolveStudentThumbnailUrl(course.thumbnail_path, publicApiUrl);
    const isPublished = course.status === 'active' && (course.review_status || 'draft') === 'published';
    const scope = course.enrollment_scope === 'specific' ? 'specific' : 'all';
    const resolvedCategory = ['Wajib', 'Pilihan'].includes(course.category) ? course.category : 'Wajib';
    const resolvedDivision =
      resolvedCategory === 'Wajib' && course.target_division ? String(course.target_division).trim() : null;
    await mysqlConn.execute(upsertCourse, [
      course.course_code,
      course.title,
      course.description || '',
      resolvedCategory,
      resolvedDivision,
      scope,
      thumbnailUrl,
      isPublished ? 'active' : 'inactive',
      course.updated_at,
    ]);
    if (course.validity_days != null) {
      await mysqlConn
        .execute('UPDATE courses SET validity_days=? WHERE course_code=?', [course.validity_days, course.course_code])
        .catch(() => {});
    }
  });
  const [courseRows] = await mysqlConn.query(
    'SELECT course_id,course_code,status,enrollment_scope,category FROM courses'
  );
  const courseIds = new Map(courseRows.map((course) => [course.course_code, course.course_id]));
  // Sync normalized target_department_id FK only on rows where it actually changed
  await mysqlConn
    .query(
      `UPDATE courses c LEFT JOIN departments d ON d.name = c.target_division
     SET c.target_department_id = d.department_id
     WHERE NOT (c.target_department_id <=> d.department_id)`
    )
    .catch(() => {});
  // Diff-sync normalized course_prerequisites junction table by course_code (never raw SQL Server IDs)
  const prereqRes = await pool.request().query(`
    SELECT c.course_code, p.course_code AS prereq_code
    FROM dbo.course_prerequisites cp
    JOIN dbo.courses c ON c.course_id = cp.course_id
    JOIN dbo.courses p ON p.course_id = cp.prerequisite_course_id
  `);
  const desiredPairs = new Map();
  for (const pair of prereqRes.recordset) {
    const cid = courseIds.get(pair.course_code);
    const pid = courseIds.get(pair.prereq_code);
    if (cid && pid && cid !== pid) desiredPairs.set(`${cid}:${pid}`, [cid, pid]);
  }
  const [existingPrereqs] = await mysqlConn.query('SELECT course_id, prerequisite_course_id FROM course_prerequisites');
  const existingKeys = new Set();
  const staleRows = [];
  for (const row of existingPrereqs) {
    const key = `${row.course_id}:${row.prerequisite_course_id}`;
    existingKeys.add(key);
    if (!desiredPairs.has(key)) staleRows.push(row);
  }
  await runSequential(staleRows, async (row) => {
    await mysqlConn.execute('DELETE FROM course_prerequisites WHERE course_id=? AND prerequisite_course_id=?', [
      row.course_id,
      row.prerequisite_course_id,
    ]);
  });
  await runSequential(Array.from(desiredPairs.entries()), async ([key, [cid, pid]]) => {
    if (!existingKeys.has(key)) {
      await mysqlConn.execute(
        'INSERT IGNORE INTO course_prerequisites (course_id, prerequisite_course_id) VALUES (?, ?)',
        [cid, pid]
      );
    }
  });
  const sourceCourseCodes = mssqlCourses.recordset.map((course) => course.course_code);
  if (sourceCourseCodes.length) {
    await mysqlConn.execute(
      `UPDATE courses SET status='inactive' WHERE course_code NOT IN (${sourceCourseCodes.map(() => '?').join(',')})`,
      sourceCourseCodes
    );
  } else {
    await mysqlConn.execute("UPDATE courses SET status='inactive'");
  }
  return courseIds;
}

async function enrollTargetBatches(mysqlConn, mysqlCourseId, npks, offset = 0) {
  if (offset >= npks.length) return;
  const batch = npks.slice(offset, offset + 200);
  const ph = batch.map(() => '?').join(',');
  await mysqlConn.execute(
    `INSERT IGNORE INTO course_enrollments(student_id, course_id, progress, enrollment_status)
     SELECT student_id, ?, 0, 'active' FROM student_accounts WHERE account_type='student' AND status='active' AND npk IN (${ph})`,
    [mysqlCourseId, ...batch]
  );
  await enrollTargetBatches(mysqlConn, mysqlCourseId, npks, offset + 200);
}

async function autoEnrollPublishedCourses(mysqlConn, mssqlCourses, courseIds) {
  await runSequential(mssqlCourses.recordset, async (course) => {
    const isPublished = course.status === 'active' && (course.review_status || 'draft') === 'published';
    const mysqlCourseId = courseIds.get(course.course_code);
    if (!isPublished || !mysqlCourseId) return;
    const scope = course.enrollment_scope === 'specific' ? 'specific' : 'all';
    if (scope === 'all') {
      if (course.category === 'Pilihan' || course.category === 'Opsional') return;
      await mysqlConn.execute(
        `INSERT IGNORE INTO course_enrollments(student_id, course_id, progress, enrollment_status)
         SELECT student_id, ?, 0, 'active' FROM student_accounts WHERE account_type='student' AND status='active'`,
        [mysqlCourseId]
      );
      return;
    }
    const targetsRes = await pool
      .request()
      .input('cid', sql.BigInt, course.course_id)
      .query('SELECT student_npk FROM dbo.course_target_students WHERE course_id=@cid');
    const npks = targetsRes.recordset.map((r) => r.student_npk).filter(Boolean);
    await enrollTargetBatches(mysqlConn, mysqlCourseId, npks, 0);
  });
}

async function syncSessionsListToMysql(mysqlConn, courseIds) {
  const sessionsToSync = await pool.request()
    .query(`SELECT s.session_id AS source_session_id,s.title,s.session_category,s.sort_order,s.status,c.course_code
    FROM dbo.course_sessions s JOIN dbo.courses c ON c.course_id=s.course_id ORDER BY c.course_code,s.sort_order,s.session_id`);
  await runSequential(sessionsToSync.recordset, async (session) => {
    const courseId = courseIds.get(session.course_code);
    if (!courseId) return;
    const category = ['pretest', 'modul', 'posttest'].includes(session.session_category)
      ? session.session_category
      : 'modul';
    const [existingBySource] = await mysqlConn.execute(
      'SELECT session_id FROM course_sessions WHERE source_session_id=? LIMIT 1',
      [session.source_session_id]
    );
    if (existingBySource.length === 0) {
      await mysqlConn.execute(
        `UPDATE course_sessions
         SET source_session_id=?, session_category=?, sort_order=?, status=?
         WHERE course_id=? AND title=? AND source_session_id IS NULL
         ORDER BY session_id ASC LIMIT 1`,
        [
          session.source_session_id,
          category,
          session.sort_order,
          session.status === 'active' ? 'active' : 'inactive',
          courseId,
          session.title,
        ]
      );
    }
    await mysqlConn.execute(
      `INSERT INTO course_sessions(source_session_id,course_id,title,session_category,sort_order,status)
      VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE course_id=VALUES(course_id),title=VALUES(title),session_category=VALUES(session_category),sort_order=VALUES(sort_order),status=VALUES(status)`,
      [
        session.source_session_id,
        courseId,
        session.title,
        category,
        session.sort_order,
        session.status === 'active' ? 'active' : 'inactive',
      ]
    );
  });
}

async function deactivateRemovedMaterials(mysqlConn, removedSourceIds, offset = 0) {
  if (offset >= removedSourceIds.length) return;
  const batch = removedSourceIds.slice(offset, offset + 500);
  await mysqlConn.execute(
    `UPDATE course_materials SET is_active=0 WHERE source_material_id IN (${batch.map(() => '?').join(',')})`,
    batch
  );
  await deactivateRemovedMaterials(mysqlConn, removedSourceIds, offset + 500);
}

async function syncSessionsAndMaterialsToMysql(mysqlConn, courseIds, publicApiUrl) {
  await syncSessionsListToMysql(mysqlConn, courseIds);

  const [sessionRows] = await mysqlConn.query('SELECT session_id,source_session_id FROM course_sessions');
  const sessionIds = new Map(sessionRows.map((session) => [String(session.source_session_id), session.session_id]));
  const publishedMaterials = await pool.request()
    .query(`SELECT s.session_id AS source_session_id,s.title AS session_title,
      s.sort_order AS session_sort,s.status AS session_status,c.course_code,m.material_id AS source_material_id,m.title AS material_title,
      m.material_type,ISNULL(m.min_read_minutes, 1) AS min_read_minutes,m.content,m.file_path,m.hls_manifest_path,m.sort_order AS material_sort
    FROM dbo.course_sessions s JOIN dbo.courses c ON c.course_id=s.course_id
    JOIN dbo.course_materials m ON m.session_id=s.session_id ORDER BY c.course_code,s.sort_order,s.session_id,m.sort_order,m.material_id`);
  const currentMaterials = publishedMaterials.recordset.filter(
    (row) => courseIds.has(row.course_code) && sessionIds.has(String(row.source_session_id))
  );
  const currentSourceIds = new Set(currentMaterials.map((row) => String(row.source_material_id)));

  const [activeStudentMaterials] = await mysqlConn.query(
    'SELECT source_material_id FROM course_materials WHERE source_material_id IS NOT NULL AND is_active=1'
  );
  const removedSourceIds = activeStudentMaterials
    .map((row) => String(row.source_material_id))
    .filter((sourceId) => !currentSourceIds.has(sourceId));
  await deactivateRemovedMaterials(mysqlConn, removedSourceIds, 0);
  await runSequential(currentMaterials, async (row) => {
    const studentSessionId = sessionIds.get(String(row.source_session_id));
    const fileUrl = row.file_path ? `${publicApiUrl}/material-workflow/published/${row.source_material_id}/file` : null;
    const [existingMatBySource] = await mysqlConn.execute(
      'SELECT material_id FROM course_materials WHERE source_material_id=? LIMIT 1',
      [row.source_material_id]
    );
    if (existingMatBySource.length === 0) {
      await mysqlConn.execute(
        `UPDATE course_materials
         SET source_material_id=?, material_type=?, min_read_minutes=?, content=?, file_path=?, sort_order=?, is_active=1
         WHERE session_id=? AND title=? AND source_material_id IS NULL
         ORDER BY material_id ASC LIMIT 1`,
        [
          row.source_material_id,
          row.material_type,
          Number(row.min_read_minutes ?? 1),
          row.content,
          fileUrl,
          row.material_sort,
          studentSessionId,
          row.material_title,
        ]
      );
    }
    await mysqlConn.execute(
      `INSERT INTO course_materials(source_material_id,session_id,title,material_type,min_read_minutes,content,file_path,sort_order,is_active)
      VALUES(?,?,?,?,?,?,?,?,1) ON DUPLICATE KEY UPDATE session_id=VALUES(session_id),title=VALUES(title),material_type=VALUES(material_type),
      min_read_minutes=VALUES(min_read_minutes),content=VALUES(content),file_path=VALUES(file_path),sort_order=VALUES(sort_order),is_active=1`,
      [
        row.source_material_id,
        studentSessionId,
        row.material_title,
        row.material_type,
        Number(row.min_read_minutes ?? 1),
        row.content,
        fileUrl,
        row.material_sort,
      ]
    );
    if (row.hls_manifest_path) {
      const hlsUrl = publicApiUrl ? `${publicApiUrl}${row.hls_manifest_path}` : row.hls_manifest_path;
      await mysqlConn
        .execute('UPDATE course_materials SET hls_manifest_path=? WHERE source_material_id=?', [
          hlsUrl,
          row.source_material_id,
        ])
        .catch(() => {});
    }
  });
}

async function writeOrgUnitsTransaction(conn, deptsRows, posRows, plantRows) {
  const deptIdMap = new Map();
  await runSequential(deptsRows, async (d) => {
    const [res] = await conn.execute('INSERT INTO departments (name, is_active) VALUES (?, ?)', [
      d.name,
      Number(Boolean(d.is_active)),
    ]);
    deptIdMap.set(d.name, res.insertId);
  });
  await runSequential(posRows, async (p) => {
    const mysqlDeptId = p.dept_name ? deptIdMap.get(p.dept_name) || null : null;
    await conn.execute('INSERT INTO positions (department_id, name, is_active) VALUES (?, ?, ?)', [
      mysqlDeptId,
      p.name,
      Number(Boolean(p.is_active)),
    ]);
  });
  const [plantTable] = await conn.query("SHOW TABLES LIKE 'plants'");
  if (!plantTable.length) return;
  await conn.query('DELETE FROM plants');
  await runSequential(plantRows, async (pl) => {
    await conn.execute('INSERT INTO plants (name, is_active) VALUES (?, ?)', [pl.name, Number(Boolean(pl.is_active))]);
  });
}

// Runs one bidirectional sync cycle: pushes courses, auto-enrollments, sessions, and materials to MySQL,
// pulls student progress snapshots into SQL Server, then pushes admin-edited grades back to MySQL.
async function syncOnce() {
  if (!studentPool) return;
  const lockConn = await studentPool.getConnection();
  let hasLock = false;
  try {
    const [lockRows] = await lockConn.query("SELECT GET_LOCK('dls_student_sync', 0) AS acquired");
    hasLock = Number(lockRows?.[0]?.acquired || 0) === 1;
    if (!hasLock) return;
    await runSyncOnceLocked();
  } finally {
    if (hasLock) {
      await lockConn.query("SELECT RELEASE_LOCK('dls_student_sync')").catch(() => {});
    }
    lockConn.release();
  }
}

async function runSyncOnceLocked() {
  if (!studentPool) return;
  const publicApiUrl = trimTrailingSlashes(getApiBaseUrl() || env.STUDENT_PUBLIC_API_URL || '');
  const mssqlCourses = await pool
    .request()
    .query(
      `SELECT course_id,course_code,title,description,category,target_division,enrollment_scope,thumbnail_path,validity_days,recertify_course_id,status,review_status,updated_at FROM dbo.courses`
    );
  const mysqlConn = await studentPool.getConnection();
  try {
    await mysqlConn.beginTransaction();
    const courseIds = await syncCoursesToMysql(mysqlConn, mssqlCourses, publicApiUrl);
    await autoEnrollPublishedCourses(mysqlConn, mssqlCourses, courseIds);
    await syncSessionsAndMaterialsToMysql(mysqlConn, courseIds, publicApiUrl);
    await mysqlConn.commit();
  } catch (error) {
    await mysqlConn.rollback();
    throw error;
  } finally {
    mysqlConn.release();
  }

  const [rows] =
    await studentPool.execute(`SELECT s.npk AS student_npk,c.course_code,e.progress,e.enrollment_status,e.quiz_score,e.updated_at
    FROM course_enrollments e JOIN student_accounts s ON s.student_id=e.student_id
    JOIN courses c ON c.course_id=e.course_id`);
  await Promise.all(
    rows.map((row) =>
      pool
        .request()
        .input('npk', sql.VarChar(50), row.student_npk)
        .input('code', sql.VarChar(30), row.course_code)
        .input('progress', sql.TinyInt, row.progress)
        .input('status', sql.VarChar(20), row.enrollment_status)
        .input('updated', sql.DateTime2, row.updated_at)
        .input('quizScore', sql.Decimal(5, 2), row.quiz_score).query(`MERGE dbo.student_progress_snapshots AS target
      USING (SELECT @npk AS student_npk,@code AS course_code) AS source
      ON target.student_npk=source.student_npk AND target.course_code=source.course_code
      WHEN MATCHED AND target.source_updated_at<=@updated THEN UPDATE SET progress=@progress,enrollment_status=@status,quiz_score=@quizScore,source_updated_at=@updated,synced_at=SYSUTCDATETIME()
      WHEN NOT MATCHED THEN INSERT(student_npk,course_code,progress,enrollment_status,quiz_score,source_updated_at) VALUES(@npk,@code,@progress,@status,@quizScore,@updated);`)
    )
  );

  const courseGrades = await pool.request().query(`SELECT student_npk,course_code,score,grade_feedback,graded_at
    FROM dbo.student_progress_snapshots`);
  await Promise.all(
    courseGrades.recordset.map((grade) =>
      studentPool.execute(
        `UPDATE course_enrollments e
    JOIN student_accounts s ON s.student_id=e.student_id
    JOIN courses c ON c.course_id=e.course_id
    SET e.score=?,e.grade_feedback=?,e.graded_at=?
    WHERE s.npk=? AND c.course_code=?
      AND NOT (e.score <=> ? AND e.grade_feedback <=> ? AND e.graded_at <=> ?)`,
        [
          grade.score,
          grade.grade_feedback,
          grade.graded_at,
          grade.student_npk,
          grade.course_code,
          grade.score,
          grade.grade_feedback,
          grade.graded_at,
        ]
      )
    )
  );
}

// Starts the periodic SQL Server <-> MySQL sync loop and returns an async shutdown callback.
async function startStudentSync() {
  // In local development, MySQL installations sometimes use a dedicated
  // passwordless account. Production rejects this in config/env.js.
  studentPool = mysql.createPool(buildStudentDbConfig(env, { connectionLimit: 8, queueLimit: 0 }));
  try {
    await studentPool.query('SELECT 1');
  } catch (error) {
    await studentPool.end().catch(() => {});
    studentPool = undefined;
    throw error;
  }
  running = env.STUDENT_SYNC_ENABLED === 'true';
  const syncNow = async () => {
    if (!running || inFlightPromise) return false;
    inFlightPromise = (async () => {
      try {
        await syncOnce();
        lastSyncAt = new Date().toISOString();
        lastSyncError = null;
        return true;
      } catch (error) {
        lastSyncError = error.message;
        throw error;
      } finally {
        inFlightPromise = null;
      }
    })();
    return inFlightPromise;
  };
  const tick = async () => {
    try {
      await syncNow();
    } catch (error) {
      console.error('Student database sync failed:', error.message);
    }
  };
  if (running) await tick();
  const timer = running ? setInterval(tick, env.STUDENT_SYNC_INTERVAL_MS) : null;
  return async () => {
    running = false;
    clearInterval(timer);
    if (inFlightPromise) await inFlightPromise.catch(() => {});
    await studentPool.end();
  };
}

// Triggers an immediate single-flight sync (e.g. right after publishing a material).
async function syncStudentNow() {
  if (!studentPool || inFlightPromise) return false;
  inFlightPromise = (async () => {
    try {
      await syncOnce();
      lastSyncAt = new Date().toISOString();
      lastSyncError = null;
      return true;
    } catch (error) {
      lastSyncError = error.message;
      throw error;
    } finally {
      inFlightPromise = null;
    }
  })();
  return inFlightPromise;
}

function getStudentSyncStatus() {
  return { connected: Boolean(studentPool), running, inFlight: Boolean(inFlightPromise), lastSyncAt, lastSyncError };
}

/** Push one edited grade to Student immediately, even when periodic catalog sync is off. */
async function syncStudentGradeNow(studentNpk, courseCode) {
  let connection;
  let shouldClose = false;
  try {
    if (studentPool) {
      connection = studentPool;
    } else {
      connection = await mysql.createConnection(buildStudentDbConfig(env));
      shouldClose = true;
    }
    const gradesResult = await pool
      .request()
      .input('npk', sql.VarChar(50), studentNpk)
      .input('code', sql.VarChar(30), courseCode)
      .query(`SELECT score,grade_feedback,graded_at FROM dbo.student_progress_snapshots
        WHERE student_npk=@npk AND course_code=@code`);
    if (!gradesResult.recordset.length) return false;
    const grade = gradesResult.recordset[0];
    const [result] = await connection.execute(
      `UPDATE course_enrollments e
      JOIN student_accounts s ON s.student_id=e.student_id
      JOIN courses c ON c.course_id=e.course_id
      SET e.score=?,e.grade_feedback=?,e.graded_at=?
      WHERE s.npk=? AND c.course_code=?`,
      [grade.score, grade.grade_feedback, grade.graded_at, studentNpk, courseCode]
    );
    return result.affectedRows > 0;
  } finally {
    if (shouldClose && connection) await connection.end().catch(() => {});
  }
}

// Soft-deactivates a published material in Student MySQL when removed from the Admin/Teacher LMS.
async function deleteStudentMaterial(sourceMaterialId) {
  if (!studentPool || env.STUDENT_SYNC_ENABLED !== 'true') return false;
  try {
    await studentPool.execute('UPDATE course_materials SET is_active=0 WHERE source_material_id = ?', [
      Number(sourceMaterialId),
    ]);
    return true;
  } catch (err) {
    console.error('Failed to delete student material from MySQL:', err.message);
    return false;
  }
}

// Mirrors departments, positions, and plants from SQL Server to Student MySQL inside a transaction.
async function syncOrgUnitsToStudent() {
  if (!studentPool || env.STUDENT_SYNC_ENABLED !== 'true') return false;
  const [deptsRes, posRes, plantsRes] = await Promise.all([
    pool.request().query('SELECT department_id, name, is_active FROM dbo.departments ORDER BY department_id ASC'),
    pool.request().query(`SELECT p.position_id, p.name, p.is_active, d.name AS dept_name
      FROM dbo.positions p LEFT JOIN dbo.departments d ON d.department_id = p.department_id
      ORDER BY p.position_id ASC`),
    pool.request().query(`IF OBJECT_ID(N'dbo.plants', N'U') IS NOT NULL
      SELECT plant_id, name, is_active FROM dbo.plants ORDER BY name ASC
    ELSE
      SELECT TOP 0 CAST(0 AS INT) AS plant_id, CAST('' AS NVARCHAR(80)) AS name, CAST(1 AS BIT) AS is_active`),
  ]);
  const conn = await studentPool.getConnection();
  let hasLock = false;
  try {
    const [lockRows] = await conn.query("SELECT GET_LOCK('dls_student_sync', 5) AS acquired");
    hasLock = Number(lockRows?.[0]?.acquired || 0) === 1;
    await conn.beginTransaction();
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    try {
      await conn.query('DELETE FROM positions');
      await conn.query('DELETE FROM departments');
      await writeOrgUnitsTransaction(conn, deptsRes.recordset, posRes.recordset, plantsRes.recordset);
      // Re-link normalized org FKs so regenerated IDs never orphan student_accounts or courses
      await conn.query(
        `UPDATE student_accounts s
         LEFT JOIN departments d ON d.name = s.department
         LEFT JOIN plants pl ON pl.name = s.plant
         SET s.department_id = d.department_id, s.plant_id = pl.plant_id`
      );
      await conn.query(
        `UPDATE student_accounts s
         LEFT JOIN positions p ON p.name = s.position_name AND (p.department_id = s.department_id OR p.department_id IS NULL)
         SET s.position_id = p.position_id`
      );
      await conn.query(
        `UPDATE courses c
         LEFT JOIN departments d ON d.name = c.target_division
         SET c.target_department_id = d.department_id`
      );
    } finally {
      await conn.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => {});
    }
    await conn.commit();
    return true;
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('Failed to sync org units to MySQL:', err.message);
    return false;
  } finally {
    if (hasLock) await conn.query("SELECT RELEASE_LOCK('dls_student_sync')").catch(() => {});
    conn.release();
  }
}

module.exports = {
  startStudentSync,
  syncStudentNow,
  syncStudentGradeNow,
  deleteStudentMaterial,
  syncOrgUnitsToStudent,
  getStudentSyncStatus,
  resolveStudentThumbnailUrl,
};
