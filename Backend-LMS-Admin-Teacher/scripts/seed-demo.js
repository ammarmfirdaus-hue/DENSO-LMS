require('dotenv').config();

const bcrypt = require('bcryptjs');
const path = require('node:path');
const env = require('../src/config/env');
const { sql, pool } = require('../src/config/database');
const { uploadDirectory } = require('../src/middleware/material-upload');
const { staff, students, buildCoursesWithMaterials } = require('./professional-catalog');
const coverDirectory = path.resolve(__dirname, '../uploads/courses');

const seedPassword = process.env.SEED_DEMO_PASSWORD || '';
if (process.env.SEED_DEMO !== 'true') {
  console.error('Refusing to seed: set SEED_DEMO=true to run the seeder.');
  process.exit(1);
}
if (/(^|[_-])(prod|production|live)([_-]|$)/i.test(env.DB_NAME)) {
  console.error(`Refusing to seed production-like database '${env.DB_NAME}'. Use a separate staging database.`);
  process.exit(1);
}

function dobToPassword(birthDate) {
  const [y, m, d] = String(birthDate || '1990-01-01').split('-');
  return `${d}-${m}-${y}`;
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
    IF OBJECT_ID(N'dbo.course_materials', N'U') IS NOT NULL DELETE FROM dbo.course_materials;
    IF OBJECT_ID(N'dbo.course_sessions', N'U') IS NOT NULL DELETE FROM dbo.course_sessions;
    IF OBJECT_ID(N'dbo.courses', N'U') IS NOT NULL DELETE FROM dbo.courses;
    IF OBJECT_ID(N'dbo.student_progress_snapshots', N'U') IS NOT NULL DELETE FROM dbo.student_progress_snapshots;
    IF OBJECT_ID(N'dbo.activity_logs', N'U') IS NOT NULL DELETE FROM dbo.activity_logs;
    IF OBJECT_ID(N'dbo.dashboard_daily_snapshots', N'U') IS NOT NULL DELETE FROM dbo.dashboard_daily_snapshots;
    DELETE FROM dbo.employee_accounts;
  `);
}

async function main() {
  const passwordHash = await bcrypt.hash(seedPassword, 12);
  const courses = await buildCoursesWithMaterials(uploadDirectory, coverDirectory);

  await pool.connect();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    await clearOperationalTables(transaction);

    // 1. Seed Staff (1 Admin, 1 Reviewer, 1 Teacher)
    const defaultStaffMeta = {
      admin: { birthDate: '1988-04-12', birthPlace: 'Jakarta', plant: 'Sunter' },
      reviewer: { birthDate: '1991-08-23', birthPlace: 'Bekasi', plant: 'Bekasi' },
      teacher: { birthDate: '1989-11-05', birthPlace: 'Bandung', plant: 'Fajar' },
    };
    for (const member of staff) {
      const meta = defaultStaffMeta[member.role] || { birthDate: '1990-01-15', birthPlace: 'Bekasi', plant: 'Bekasi' };
      const birthDate = member.birthDate || meta.birthDate;
      const birthPlace = member.birthPlace || meta.birthPlace;
      const plant = member.plant || meta.plant;
      const dobHash = await bcrypt.hash(dobToPassword(birthDate), 12);
      await transaction.request()
        .input('npk', sql.VarChar(50), member.npk)
        .input('name', sql.NVarChar(150), member.name)
        .input('email', sql.NVarChar(254), member.email)
        .input('hash', sql.VarChar(255), dobHash)
        .input('role', sql.VarChar(20), member.role)
        .input('department', sql.NVarChar(100), member.department)
        .input('position', sql.NVarChar(100), member.position)
        .input('phone', sql.VarChar(30), member.phone)
        .input('birthDate', sql.Date, birthDate)
        .input('birthPlace', sql.NVarChar(120), birthPlace)
        .input('plant', sql.NVarChar(80), plant)
        .query(`
          INSERT INTO dbo.employee_accounts(employee_npk,fullname,email,password_hash,role,department,position,phone_number,birth_date,birth_place,plant,status)
          VALUES(@npk,@name,@email,@hash,@role,@department,@position,@phone,@birthDate,@birthPlace,@plant,'active');
        `);
    }

    // 2. Seed 20 Courses, 80 Sessions, 100 Materials (Text, Video YouTube, Real Multi-page PDF)
    const sessionIdsByCourse = {};
    let totalMaterials = 0;
    for (const course of courses) {
      const created = await transaction.request()
        .input('code', sql.VarChar(30), course.code)
        .input('title', sql.NVarChar(200), course.title)
        .input('description', sql.NVarChar(4000), course.summary)
        .input('category', sql.VarChar(20), course.category)
        .input('scope', sql.VarChar(20), course.scope)
        .input('admin', sql.VarChar(50), '100001')
        .input('trainer', sql.VarChar(50), course.trainerNpk)
        .input('reviewer', sql.VarChar(50), '200001')
        .input('thumbnail', sql.NVarChar(500), course.thumbnailPath || null)
        .query(`
          INSERT INTO dbo.courses(
            course_code,title,description,category,enrollment_scope,thumbnail_path,status,review_status,
            reviewer_npk,published_by,published_at,created_by,updated_by,assigned_trainer_npk
          )
          OUTPUT INSERTED.course_id
          VALUES(@code,@title,@description,@category,@scope,@thumbnail,'active','published',@reviewer,@admin,SYSUTCDATETIME(),@admin,@admin,@trainer);
        `);
      const courseId = created.recordset[0].course_id;
      sessionIdsByCourse[course.code] = [];

      if (course.scope === 'specific' && Array.isArray(course.targetStudents)) {
        for (const studentNpk of course.targetStudents) {
          await transaction.request()
            .input('cid', sql.BigInt, courseId)
            .input('npk', sql.VarChar(50), studentNpk)
            .input('addedBy', sql.VarChar(50), '100001')
            .query(`INSERT INTO dbo.course_target_students(course_id,student_npk,added_by) VALUES(@cid,@npk,@addedBy);`);
        }
      }

      for (let sIdx = 0; sIdx < course.sessions.length; sIdx += 1) {
        const sess = course.sessions[sIdx];
        const sCreated = await transaction.request()
          .input('cid', sql.BigInt, courseId)
          .input('title', sql.NVarChar(200), sess.title)
          .input('cat', sql.NVarChar(30), sess.category)
          .input('sort', sql.Int, sIdx + 1)
          .query(`
            INSERT INTO dbo.course_sessions(course_id,title,session_category,sort_order,status)
            OUTPUT INSERTED.session_id
            VALUES(@cid,@title,@cat,@sort,'active');
          `);
        const sessionId = sCreated.recordset[0].session_id;
        sessionIdsByCourse[course.code].push({ sessionId, title: sess.title, category: sess.category });

        for (let mIdx = 0; mIdx < sess.materials.length; mIdx += 1) {
          const mat = sess.materials[mIdx];
          await transaction.request()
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
          totalMaterials += 1;
        }
      }
    }

    // 3. Seed Student Progress Snapshots (10 Students, BELUM mengerjakan apapun: progress=0, belum dinilai)
    const mandatoryGeneralCourses = courses.filter(c => c.category === 'Wajib' && c.scope === 'all').map(c => c.code);
    for (let sIdx = 0; sIdx < students.length; sIdx += 1) {
      const stu = students[sIdx];
      const assigned = [...mandatoryGeneralCourses];
      for (const c of courses) {
        if (c.scope === 'specific' && Array.isArray(c.targetStudents) && c.targetStudents.includes(stu.npk)) {
          assigned.push(c.code);
        }
      }

      for (let cIdx = 0; cIdx < assigned.length; cIdx += 1) {
        const courseCode = assigned[cIdx];
        await transaction.request()
          .input('npk', sql.VarChar(50), stu.npk)
          .input('code', sql.VarChar(30), courseCode)
          .query(`
            INSERT INTO dbo.student_progress_snapshots(
              student_npk,course_code,progress,enrollment_status,score,quiz_score,grade_feedback,graded_by,graded_at,source_updated_at
            )
            VALUES(
              @npk,@code,0,'active',NULL,NULL,NULL,NULL,NULL,SYSUTCDATETIME()
            );
          `);
      }
    }

    // 4. Seed Notifications (pengumuman awal tanpa klaim kelulusan palsu)
    await transaction.request()
      .input('sender', sql.VarChar(50), '100001')
      .query(`
        INSERT INTO dbo.lms_notifications(audience_role,recipient_npk,title,message,category,priority,sender_npk,sender_role,sender_name,email_requested)
        VALUES
          ('student',NULL,N'Kurikulum Pelatihan Tersedia',N'10 course pelatihan standar industri kini siap dikerjakan. Mulailah dari Pre-Test, materi modul, hingga Post-Test.','course','important',@sender,'admin',N'Hendra Wijaya',0);
      `);

    // 5. Seed Activity Logs & 14-day Dashboard Snapshots (clean 0-progress baseline)
    await transaction.request().query(`
      INSERT INTO dbo.activity_logs(employee_npk,activity_type,description)
      VALUES
        ('100001','SEED_SYSTEM',N'Inisialisasi kurikulum 10 course standar industri (1 Admin, 1 Reviewer, 1 Teacher, 10 Student, progres awal 0%).'),
        ('300001','COURSE_PUBLISHED',N'Publikasi 10 course lengkap dengan Pre-Test (100 poin), Modul Materi, dan Post-Test (100 poin).'),
        ('200001','COURSE_APPROVED',N'Validasi dan persetujuan seluruh 10 silabus pelatihan.');
    `);

    const totalSessionsCount = Object.values(sessionIdsByCourse).reduce((acc, list) => acc + list.length, 0);
    await transaction.request()
      .input('cCount', sql.Int, courses.length)
      .input('eCount', sql.Int, staff.length)
      .input('sCount', sql.Int, students.length)
      .input('sessCount', sql.Int, totalSessionsCount)
      .input('matCount', sql.Int, totalMaterials)
      .query(`
        IF OBJECT_ID(N'dbo.dashboard_daily_snapshots', N'U') IS NOT NULL
        BEGIN
          INSERT INTO dbo.dashboard_daily_snapshots(
            snapshot_date,scope_key,active_courses,active_employees,active_students,active_sessions,
            published_materials,pending_submissions,completed_enrollments,daily_activities,avg_progress,avg_quiz_score
          )
          VALUES(
            CAST(SYSUTCDATETIME() AS DATE),'global',
            @cCount,@eCount,@sCount,@sessCount,@matCount,0,0,3,0.00,0.00
          );
        END
      `);

    await transaction.commit();
    console.log(`Clean LMS dataset seeded (SQL Server): 1 Admin, 1 Reviewer, 1 Teacher, ${courses.length} Courses, ${totalMaterials} Materials, and ${students.length} Students (0% progress).`);
  } catch (error) {
    await transaction.rollback().catch(() => {});
    throw error;
  } finally {
    await pool.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
