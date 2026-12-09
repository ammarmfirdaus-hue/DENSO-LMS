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
if (seedPassword.length < 12 || Buffer.byteLength(seedPassword, 'utf8') > 72) {
  console.error('Set SEED_DEMO_PASSWORD to a password with 12-72 UTF-8 bytes.');
  process.exit(1);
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

    // 1. Seed Staff (1 Admin, 1 Reviewer, 2 Trainers)
    for (const member of staff) {
      await transaction.request()
        .input('npk', sql.VarChar(50), member.npk)
        .input('name', sql.NVarChar(150), member.name)
        .input('email', sql.NVarChar(254), member.email)
        .input('hash', sql.VarChar(255), passwordHash)
        .input('role', sql.VarChar(20), member.role)
        .input('department', sql.NVarChar(100), member.department)
        .input('position', sql.NVarChar(100), member.position)
        .input('phone', sql.VarChar(30), member.phone)
        .query(`
          INSERT INTO dbo.employee_accounts(employee_npk,fullname,email,password_hash,role,department,position,phone_number,status)
          VALUES(@npk,@name,@email,@hash,@role,@department,@position,@phone,'active');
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

    // 3. Seed Student Progress Snapshots (20 Students across assigned courses)
    const generalCourses = courses.filter(c => c.scope === 'all').map(c => c.code);
    for (let sIdx = 0; sIdx < students.length; sIdx += 1) {
      const stu = students[sIdx];
      const assigned = [...generalCourses];
      for (const c of courses) {
        if (c.scope === 'specific' && Array.isArray(c.targetStudents) && c.targetStudents.includes(stu.npk)) {
          assigned.push(c.code);
        }
      }

      for (let cIdx = 0; cIdx < assigned.length; cIdx += 1) {
        const courseCode = assigned[cIdx];
        const selector = (sIdx + cIdx) % 4;
        const progress = selector === 0 ? 100 : (selector === 1 ? 80 : (selector === 2 ? 40 : 0));
        const status = progress === 100 ? 'completed' : 'active';
        const score = progress === 100 ? 80 + ((sIdx + cIdx) % 18) : null;
        const quizScore = progress === 100 ? 78 + ((sIdx + cIdx) % 22) : null;
        const feedback = progress === 100 ? 'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.' : null;

        await transaction.request()
          .input('npk', sql.VarChar(50), stu.npk)
          .input('code', sql.VarChar(30), courseCode)
          .input('progress', sql.TinyInt, progress)
          .input('status', sql.VarChar(20), status)
          .input('score', sql.Decimal(5, 2), score)
          .input('quizScore', sql.Decimal(5, 2), quizScore)
          .input('feedback', sql.NVarChar(500), feedback)
          .input('gradedBy', sql.VarChar(50), score !== null ? '300001' : null)
          .query(`
            INSERT INTO dbo.student_progress_snapshots(
              student_npk,course_code,progress,enrollment_status,score,quiz_score,grade_feedback,graded_by,graded_at,source_updated_at
            )
            VALUES(
              @npk,@code,@progress,@status,@score,@quizScore,@feedback,@gradedBy,
              CASE WHEN @score IS NOT NULL THEN DATEADD(day,-2,SYSUTCDATETIME()) ELSE NULL END,
              DATEADD(day,-1,SYSUTCDATETIME())
            );
          `);
      }
    }

    // 4. Seed Forum Discussions
    const k3Modul = sessionIdsByCourse['DX-K3-001'].find(s => s.category === 'modul');
    if (k3Modul) {
      const threadRes = await transaction.request()
        .input('code', sql.VarChar(30), 'DX-K3-001')
        .input('scode', sql.VarChar(50), String(k3Modul.sessionId))
        .input('npk', sql.VarChar(50), '400008')
        .input('name', sql.NVarChar(150), 'Arif Hidayat')
        .query(`
          INSERT INTO dbo.forum_threads(course_code,session_code,author_npk,author_role,author_name,title,body)
          OUTPUT INSERTED.thread_id
          VALUES(@code,@scode,@npk,'student',@name,
            N'Prosedur Penggantian APD Rusak Saat Shift Malam',
            N'Izin bertanya Pak Raka, jika kacamata safety retak di tengah shift malam, apakah penggantian langsung ke pos safety atau melalui Line Leader terlebih dahulu?');
        `);
      const threadId = threadRes.recordset[0].thread_id;
      await transaction.request()
        .input('tid', sql.BigInt, threadId)
        .input('npk', sql.VarChar(50), '300001')
        .input('name', sql.NVarChar(150), 'Raka Pratama')
        .query(`
          INSERT INTO dbo.forum_replies(thread_id,author_npk,author_role,author_name,body)
          VALUES(@tid,@npk,'teacher',@name,
            N'Terima kasih pertanyaannya Pak Arif. Hentikan pekerjaan sejenak, laporkan ke Line Leader untuk pencatatan, dan langsung ambil APD pengganti di lemari stok darurat pos safety area.');
        `);
      await transaction.request()
        .input('tid', sql.BigInt, threadId)
        .input('npk', sql.VarChar(50), '400001')
        .query(`INSERT INTO dbo.forum_likes(target_type,target_id,author_npk) VALUES('thread',@tid,@npk);`);
    }

    const qaModul = sessionIdsByCourse['DX-QA-002'].find(s => s.category === 'modul');
    if (qaModul) {
      await transaction.request()
        .input('code', sql.VarChar(30), 'DX-QA-002')
        .input('scode', sql.VarChar(50), String(qaModul.sessionId))
        .input('npk', sql.VarChar(50), '400002')
        .input('name', sql.NVarChar(150), 'Bima Prasetyo')
        .query(`
          INSERT INTO dbo.forum_threads(course_code,session_code,author_npk,author_role,author_name,title,body)
          VALUES(@code,@scode,@npk,'student',@name,
            N'Kriteria Red Tag Area Kerja 5S',
            N'Untuk barang yang jarang dipakai namun masih menjadi cadangan mesin, apakah tetap ditempel Red Tag atau masuk area buffer maintenance?');
        `);
    }

    // 5. Seed Notifications & Support Chat
    await transaction.request()
      .input('sender', sql.VarChar(50), '100001')
      .query(`
        INSERT INTO dbo.lms_notifications(audience_role,recipient_npk,title,message,category,priority,sender_npk,sender_role,sender_name,email_requested)
        VALUES
          ('student','400001',N'Kurikulum Pelatihan Wajib Aktif',N'20 course pelatihan standar industri kini tersedia. Selesaikan modul K3, QA 5S, Poka-Yoke, dan TPM tepat waktu.','course','important',@sender,'admin',N'Hendra Wijaya',0),
          ('teacher','300001',N'Evaluasi Nilai Peserta',N'Beberapa peserta telah menyelesaikan Post-Test dan siap dilakukan finalisasi nilai.','assessment','normal',@sender,'admin',N'Hendra Wijaya',0);
      `);

    await transaction.request().query(`
      INSERT INTO dbo.support_chat_messages(student_id,student_npk,student_name,sender_role,sender_npk,sender_name,message_text,is_read)
      VALUES
        (1,'400001',N'Dina Rahmawati','student','400001',N'Dina Rahmawati',N'Halo Admin, saya sudah menyelesaikan seluruh materi K3, nilai akhir dan sertifikatnya kapan tersedia ya?',1),
        (1,'400001',N'Dina Rahmawati','admin','100001',N'Hendra Wijaya',N'Halo Dina, nilai sudah difinalisasi dan sertifikat akan langsung muncul di menu Sertifikat Saya.',1);
    `);

    // 6. Seed Activity Logs & 14-day Dashboard Snapshots
    await transaction.request().query(`
      INSERT INTO dbo.activity_logs(employee_npk,activity_type,description)
      VALUES
        ('100001','SEED_SYSTEM',N'Inisialisasi kurikulum lengkap 20 course standar industri dengan dokumen SOP PDF dan referensi video.'),
        ('300001','COURSE_PUBLISHED',N'Publikasi 10 course Safety, Maintenance, Otomasi & Robotika.'),
        ('300002','COURSE_PUBLISHED',N'Publikasi 10 course Quality Control, Lean Kaizen, SPC, FMEA & Six Sigma.'),
        ('200001','COURSE_APPROVED',N'Validasi dan persetujuan seluruh 20 silabus pelatihan.');
    `);

    await transaction.request().query(`
      IF OBJECT_ID(N'dbo.dashboard_daily_snapshots', N'U') IS NOT NULL
      BEGIN
        DECLARE @d INT = 13;
        WHILE @d >= 0
        BEGIN
          INSERT INTO dbo.dashboard_daily_snapshots(
            snapshot_date,scope_key,active_courses,active_employees,active_students,active_sessions,
            published_materials,pending_submissions,completed_enrollments,daily_activities,avg_progress,avg_quiz_score
          )
          VALUES(
            DATEADD(day,-@d,CAST(SYSUTCDATETIME() AS DATE)),'global',
            20,4,20,80,100,0,
            CASE WHEN @d = 0 THEN 74 ELSE 40 + (13 - @d) * 2 END,
            6 + (13 - @d),
            CASE WHEN @d = 0 THEN 64.50 ELSE 45.00 + (13 - @d) * 1.4 END,
            87.20
          );
          SET @d = @d - 1;
        END
      END
    `);

    await transaction.commit();
    console.log(`Professional LMS dataset seeded (SQL Server): 1 Admin, 1 Reviewer, 2 Trainers, ${courses.length} Courses, ${totalMaterials} Materials (Text + YouTube Video + Multi-page PDF), and ${students.length} Students.`);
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
