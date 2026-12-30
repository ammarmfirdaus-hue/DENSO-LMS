'use strict';

const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
const env = require('../../src/config/env');
const { sql, pool } = require('../../src/config/database');
const { uploadDirectory } = require('../../src/middleware/material-upload');
const { staff, students, buildCoursesWithMaterials } = require('./data/catalog');
const { seedOrgUnits } = require('./OrgUnitSeeder');
const { seedCertificates } = require('./CertificateSeeder');
const { seedEngagement } = require('./EngagementSeeder');

const coverDirectory = path.resolve(__dirname, '../../uploads/courses');
const avatarAssetDir = path.resolve(__dirname, 'assets/avatars');
const avatarUploadDir = path.resolve(__dirname, '../../uploads/avatars');

// Copies versioned seed avatar WebP files into uploads/avatars and returns the NPK -> avatar_path map.
function syncSeedAvatars() {
  const manifestPath = path.join(avatarAssetDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) return {};
  fs.mkdirSync(avatarUploadDir, { recursive: true });
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  for (const avatarPath of Object.values(manifest)) {
    const filename = path.basename(String(avatarPath));
    const src = path.join(avatarAssetDir, filename);
    const dst = path.join(avatarUploadDir, filename);
    if (fs.existsSync(src)) fs.copyFileSync(src, dst);
  }
  return manifest;
}

async function clearOperationalTables(transaction) {
  await transaction.request().query(`
    IF OBJECT_ID(N'dbo.student_certificates', N'U') IS NOT NULL DELETE FROM dbo.student_certificates;
    IF OBJECT_ID(N'dbo.support_chat_messages', N'U') IS NOT NULL DELETE FROM dbo.support_chat_messages;
    IF OBJECT_ID(N'dbo.support_admin_presence', N'U') IS NOT NULL DELETE FROM dbo.support_admin_presence;
    IF OBJECT_ID(N'dbo.lms_notification_deletes', N'U') IS NOT NULL DELETE FROM dbo.lms_notification_deletes;
    IF OBJECT_ID(N'dbo.lms_notification_reads', N'U') IS NOT NULL DELETE FROM dbo.lms_notification_reads;
    IF OBJECT_ID(N'dbo.lms_notification_email_outbox', N'U') IS NOT NULL DELETE FROM dbo.lms_notification_email_outbox;
    IF OBJECT_ID(N'dbo.lms_notifications', N'U') IS NOT NULL DELETE FROM dbo.lms_notifications;
    IF OBJECT_ID(N'dbo.lms_admin_job_events', N'U') IS NOT NULL DELETE FROM dbo.lms_admin_job_events;
    IF OBJECT_ID(N'dbo.lms_admin_jobs', N'U') IS NOT NULL DELETE FROM dbo.lms_admin_jobs;
    IF OBJECT_ID(N'dbo.forum_likes', N'U') IS NOT NULL DELETE FROM dbo.forum_likes;
    IF OBJECT_ID(N'dbo.forum_replies', N'U') IS NOT NULL DELETE FROM dbo.forum_replies;
    IF OBJECT_ID(N'dbo.forum_threads', N'U') IS NOT NULL DELETE FROM dbo.forum_threads;
    IF OBJECT_ID(N'dbo.forum_session_settings', N'U') IS NOT NULL DELETE FROM dbo.forum_session_settings;
    IF OBJECT_ID(N'dbo.material_review_links', N'U') IS NOT NULL DELETE FROM dbo.material_review_links;
    IF OBJECT_ID(N'dbo.material_submissions', N'U') IS NOT NULL DELETE FROM dbo.material_submissions;
    IF OBJECT_ID(N'dbo.course_review_links', N'U') IS NOT NULL DELETE FROM dbo.course_review_links;
    IF OBJECT_ID(N'dbo.course_target_students', N'U') IS NOT NULL DELETE FROM dbo.course_target_students;
    IF OBJECT_ID(N'dbo.course_prerequisites', N'U') IS NOT NULL DELETE FROM dbo.course_prerequisites;
    IF OBJECT_ID(N'dbo.scorm_attempts', N'U') IS NOT NULL DELETE FROM dbo.scorm_attempts;
    IF OBJECT_ID(N'dbo.scorm_packages', N'U') IS NOT NULL DELETE FROM dbo.scorm_packages;
    IF OBJECT_ID(N'dbo.xapi_statements', N'U') IS NOT NULL DELETE FROM dbo.xapi_statements;
    IF OBJECT_ID(N'dbo.course_materials', N'U') IS NOT NULL DELETE FROM dbo.course_materials;
    IF OBJECT_ID(N'dbo.course_sessions', N'U') IS NOT NULL DELETE FROM dbo.course_sessions;
    IF OBJECT_ID(N'dbo.student_progress_snapshots', N'U') IS NOT NULL DELETE FROM dbo.student_progress_snapshots;
    IF OBJECT_ID(N'dbo.courses', N'U') IS NOT NULL
    BEGIN
      UPDATE dbo.courses SET recertify_course_id = NULL WHERE recertify_course_id IS NOT NULL;
      DELETE FROM dbo.courses;
    END;
    IF OBJECT_ID(N'dbo.activity_logs', N'U') IS NOT NULL DELETE FROM dbo.activity_logs;
    IF OBJECT_ID(N'dbo.dashboard_daily_snapshots', N'U') IS NOT NULL DELETE FROM dbo.dashboard_daily_snapshots;
    IF OBJECT_ID(N'dbo.auth_refresh_sessions', N'U') IS NOT NULL DELETE FROM dbo.auth_refresh_sessions;
    IF OBJECT_ID(N'dbo.staff_2fa_email_otps', N'U') IS NOT NULL DELETE FROM dbo.staff_2fa_email_otps;
    DELETE FROM dbo.employee_accounts;
    IF OBJECT_ID(N'dbo.positions', N'U') IS NOT NULL DELETE FROM dbo.positions;
    IF OBJECT_ID(N'dbo.departments', N'U') IS NOT NULL DELETE FROM dbo.departments;
    IF OBJECT_ID(N'dbo.plants', N'U') IS NOT NULL DELETE FROM dbo.plants;
  `);
}

// Reads live Student MySQL enrollments so MSSQL snapshots, certificates, and chat stay 100% aligned.
async function fetchStudentMysqlState() {
  if (!process.env.STUDENT_DB_USER) return { enrollments: [], studentIdMap: new Map() };
  let conn;
  try {
    conn = await mysql.createConnection({
      host: process.env.STUDENT_DB_HOST || '127.0.0.1',
      port: Number(process.env.STUDENT_DB_PORT || 3306),
      database: process.env.STUDENT_DB_NAME || 'dls_student',
      user: process.env.STUDENT_DB_USER,
      password: process.env.STUDENT_DB_PASSWORD || ''
    });
    const [stuRows] = await conn.query('SELECT student_id, npk, fullname FROM student_accounts');
    const studentIdMap = new Map(stuRows.map((r) => [String(r.npk), Number(r.student_id)]));
    const [enrRows] = await conn.query(`
      SELECT s.student_id, s.npk, s.fullname, c.course_code, c.title AS course_title,
             e.progress, e.enrollment_status, e.score, e.quiz_score, e.grade_feedback, e.graded_at, e.completed_at, e.updated_at
      FROM course_enrollments e
      JOIN student_accounts s ON s.student_id = e.student_id
      JOIN courses c ON c.course_id = e.course_id
    `);
    return { enrollments: enrRows, studentIdMap };
  } catch (err) {
    console.warn(`WARN     admin  could not read Student MySQL (${err.message}); falling back to empty snapshots.`);
    return { enrollments: [], studentIdMap: new Map() };
  } finally {
    if (conn) await conn.end().catch(() => {});
  }
}

async function seedStaffAccounts(transaction, sharedHash, avatarMap) {
  for (const member of staff) {
    const hash = sharedHash || (await bcrypt.hash(member.birthDate, 12));
    const avatarPath = member.avatarPath || avatarMap[member.npk] || null;
    await transaction
      .request()
      .input('npk', sql.VarChar(50), member.npk)
      .input('name', sql.NVarChar(150), member.name)
      .input('email', sql.NVarChar(254), member.email)
      .input('hash', sql.VarChar(255), hash)
      .input('role', sql.VarChar(20), member.role)
      .input('department', sql.NVarChar(100), member.department)
      .input('position', sql.NVarChar(100), member.position)
      .input('phone', sql.VarChar(30), member.phone)
      .input('birthDate', sql.Date, member.birthDate)
      .input('birthPlace', sql.NVarChar(120), member.birthPlace)
      .input('plant', sql.NVarChar(80), member.plant)
      .input('avatarPath', sql.NVarChar(500), avatarPath)
      .query(`
        INSERT INTO dbo.employee_accounts(employee_npk,fullname,email,password_hash,role,department,position,phone_number,birth_date,birth_place,plant,avatar_path,status)
        VALUES(@npk,@name,@email,@hash,@role,@department,@position,@phone,@birthDate,@birthPlace,@plant,@avatarPath,'active');
      `);
  }
}

async function seedTargetStudents(transaction, courseId, course) {
  if (course.scope !== 'specific' || !Array.isArray(course.targetStudents)) return;
  for (const studentNpk of course.targetStudents) {
    await transaction
      .request()
      .input('cid', sql.BigInt, courseId)
      .input('npk', sql.VarChar(50), studentNpk)
      .input('addedBy', sql.VarChar(50), '100001')
      .query('INSERT INTO dbo.course_target_students(course_id,student_npk,added_by) VALUES(@cid,@npk,@addedBy);');
  }
}

async function seedCourseSessionsAndMaterials(transaction, courseId, course, sessionIdsByCourse) {
  let sessionCount = 0;
  let materialCount = 0;
  for (let sIdx = 0; sIdx < course.sessions.length; sIdx += 1) {
    const sess = course.sessions[sIdx];
    const sCreated = await transaction
      .request()
      .input('cid', sql.BigInt, courseId)
      .input('title', sql.NVarChar(200), sess.title)
      .input('cat', sql.VarChar(30), sess.category)
      .input('sort', sql.Int, sIdx + 1)
      .query(`
        INSERT INTO dbo.course_sessions(course_id,title,session_category,sort_order,status)
        OUTPUT INSERTED.session_id
        VALUES(@cid,@title,@cat,@sort,'active');
      `);
    const sessionId = sCreated.recordset[0].session_id;
    sessionIdsByCourse[course.code].push({ sessionId, title: sess.title, category: sess.category });
    sessionCount += 1;

    for (let mIdx = 0; mIdx < sess.materials.length; mIdx += 1) {
      const mat = sess.materials[mIdx];
      await transaction
        .request()
        .input('sid', sql.BigInt, sessionId)
        .input('title', sql.NVarChar(200), mat.title)
        .input('type', sql.VarChar(20), mat.type)
        .input('content', sql.NVarChar(sql.MAX), mat.content)
        .input('filePath', sql.NVarChar(500), mat.filePath || null)
        .input('origName', sql.NVarChar(255), mat.originalFileName || null)
        .input('sort', sql.Int, mIdx + 1)
        .query(`
          INSERT INTO dbo.course_materials(session_id,title,material_type,content,file_path,original_file_name,sort_order)
          VALUES(@sid,@title,@type,@content,@filePath,@origName,@sort);
        `);
      materialCount += 1;
    }
  }
  return { sessionCount, materialCount };
}

async function seedCoursesAndMaterials(transaction, courses) {
  const sessionIdsByCourse = {};
  const courseIdMap = new Map();
  let totalMaterials = 0;
  let totalSessions = 0;

  for (const course of courses) {
    const isPublished = course.reviewStatus === 'published';
    const created = await transaction
      .request()
      .input('code', sql.VarChar(30), course.code)
      .input('title', sql.NVarChar(200), course.title)
      .input('description', sql.NVarChar(4000), course.summary)
      .input('category', sql.VarChar(20), course.category)
      .input('targetDiv', sql.NVarChar(120), course.targetDivision || null)
      .input('scope', sql.VarChar(20), course.scope)
      .input('thumbnail', sql.NVarChar(500), course.thumbnailPath || null)
      .input('reviewStatus', sql.VarChar(30), course.reviewStatus)
      .input('reviewer', sql.VarChar(50), course.reviewerNpk || null)
      .input('publishedBy', sql.VarChar(50), isPublished ? '100001' : null)
      .input('admin', sql.VarChar(50), '100001')
      .input('trainer', sql.VarChar(50), course.trainerNpk)
      .query(`
        INSERT INTO dbo.courses(
          course_code,title,description,category,target_division,enrollment_scope,thumbnail_path,status,
          review_status,reviewer_npk,published_by,published_at,created_by,updated_by,assigned_trainer_npk
        )
        OUTPUT INSERTED.course_id
        VALUES(
          @code,@title,@description,@category,@targetDiv,@scope,@thumbnail,'active',
          @reviewStatus,@reviewer,@publishedBy,CASE WHEN @publishedBy IS NULL THEN NULL ELSE SYSUTCDATETIME() END,
          @admin,@admin,@trainer
        );
      `);
    const courseId = created.recordset[0].course_id;
    courseIdMap.set(course.code, courseId);
    sessionIdsByCourse[course.code] = [];

    await seedTargetStudents(transaction, courseId, course);
    const counts = await seedCourseSessionsAndMaterials(transaction, courseId, course, sessionIdsByCourse);
    totalSessions += counts.sessionCount;
    totalMaterials += counts.materialCount;
  }

  return { sessionIdsByCourse, courseIdMap, totalMaterials, totalSessions };
}

async function insertStudentProgressSnapshot(transaction, row) {
  const progress = Number(row.progress || 0);
  await transaction
    .request()
    .input('npk', sql.VarChar(50), String(row.npk))
    .input('code', sql.VarChar(30), row.course_code)
    .input('progress', sql.Decimal(5, 2), progress)
    .input('status', sql.VarChar(20), row.enrollment_status || 'active')
    .input('score', sql.Decimal(5, 2), row.score !== null ? Number(row.score) : null)
    .input('quizScore', sql.Decimal(5, 2), row.quiz_score !== null ? Number(row.quiz_score) : null)
    .input('feedback', sql.NVarChar(1000), row.grade_feedback || null)
    .input('gradedBy', sql.VarChar(50), row.graded_at ? '300002' : null)
    .input('gradedAt', sql.DateTime2, row.graded_at ? new Date(row.graded_at) : null)
    .input('updatedAt', sql.DateTime2, row.updated_at ? new Date(row.updated_at) : new Date())
    .query(`
      INSERT INTO dbo.student_progress_snapshots(
        student_npk,course_code,progress,enrollment_status,score,quiz_score,grade_feedback,graded_by,graded_at,source_updated_at
      )
      VALUES(@npk,@code,@progress,@status,@score,@quizScore,@feedback,@gradedBy,@gradedAt,@updatedAt);
    `);
}

async function mirrorEnrollmentSnapshots(transaction, enrollments) {
  let completedEnrollments = 0;
  let progressSum = 0;
  const quizScores = [];
  for (const row of enrollments) {
    progressSum += Number(row.progress || 0);
    if (row.enrollment_status === 'completed') completedEnrollments += 1;
    if (row.quiz_score !== null && row.quiz_score !== undefined) quizScores.push(Number(row.quiz_score));
    await insertStudentProgressSnapshot(transaction, row);
  }
  return { completedEnrollments, progressSum, quizScores };
}

async function runAdminDatabaseSeeder() {
  if (/(^|[_-])(prod|production|live)([_-]|$)/i.test(env.DB_NAME)) {
    throw new Error(`Refusing to seed production-like database '${env.DB_NAME}'.`);
  }

  const seedPassword = process.env.SEED_DEMO_PASSWORD || '';
  const sharedHash = seedPassword ? await bcrypt.hash(seedPassword, 12) : null;
  const courses = await buildCoursesWithMaterials(uploadDirectory, coverDirectory);
  const avatarMap = syncSeedAvatars();
  const { enrollments, studentIdMap } = await fetchStudentMysqlState();

  await pool.connect();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    await clearOperationalTables(transaction);
    await seedOrgUnits(transaction, sql);
    await seedStaffAccounts(transaction, sharedHash, avatarMap);

    const { sessionIdsByCourse, courseIdMap, totalMaterials, totalSessions } = await seedCoursesAndMaterials(transaction, courses);
    const { completedEnrollments, progressSum, quizScores } = await mirrorEnrollmentSnapshots(transaction, enrollments);

    // 4. Certificates for verified 100% completed courses
    const eligibleCompleted = enrollments.filter(
      (r) => Number(r.progress || 0) >= 100 && r.enrollment_status === 'completed'
    );
    const issuedCertificates = await seedCertificates(transaction, sql, {
      uploadDir: uploadDirectory,
      completedEnrollments: eligibleCompleted,
      courseIdMap
    });

    // 5. Forum threads/replies/likes, Notifications, Support Chat, Activity Logs & 14-day Snapshots
    const avgProgress = enrollments.length ? progressSum / enrollments.length : 0;
    const avgQuizScore = quizScores.length ? quizScores.reduce((a, b) => a + b, 0) / quizScores.length : 0;
    const publishedCourses = courses.filter((c) => c.reviewStatus === 'published').length;

    const { threadCount, replyCount } = await seedEngagement(transaction, sql, {
      sessionIdsByCourse,
      studentIdMap,
      stats: {
        publishedCourses,
        staffCount: staff.length,
        studentCount: students.length,
        sessionCount: totalSessions,
        materialCount: totalMaterials,
        completedEnrollments,
        avgProgress,
        avgQuizScore
      }
    });

    await transaction.request().query(`
      UPDATE e SET e.department_id = d.department_id, e.plant_id = pl.plant_id
      FROM dbo.employee_accounts e
      LEFT JOIN dbo.departments d ON d.name = e.department
      LEFT JOIN dbo.plants pl ON pl.name = e.plant;

      UPDATE e SET e.position_id = p.position_id
      FROM dbo.employee_accounts e
      INNER JOIN dbo.positions p ON p.name = e.position
        AND (p.department_id = e.department_id OR p.department_id IS NULL);

      UPDATE c SET c.target_department_id = d.department_id
      FROM dbo.courses c
      INNER JOIN dbo.departments d ON d.name = c.target_division
      WHERE c.target_division IS NOT NULL;
    `);
    await transaction.commit();
    console.log(
      `SEEDED   admin  ${staff.length} staff, ${courses.length} courses (${publishedCourses} published), ` +
        `${totalSessions} sessions, ${totalMaterials} materials, ${enrollments.length} progress snapshots, ` +
        `${issuedCertificates} certificates, ${threadCount} forum threads, ${replyCount} replies.`
    );
  } catch (error) {
    await transaction.rollback().catch(() => {});
    throw error;
  } finally {
    await pool.close();
  }
}

if (require.main === module) {
  require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
  runAdminDatabaseSeeder().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { runAdminDatabaseSeeder };

