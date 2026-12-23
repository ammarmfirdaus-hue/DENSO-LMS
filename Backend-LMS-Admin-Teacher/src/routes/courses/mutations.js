const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { z } = require('zod');
const { sql, pool } = require('../../config/database');
const { requirePermission, requestHasPermission } = require('../../middleware/auth');
const { courseCoverUpload } = require('../../middleware/forum-upload');
const { uploadLimiter } = require('../../middleware/rate-limit');
const { parseImageBuffer } = require('../../services/forum-image');
const { convertImageBufferToWebP } = require('../../services/image-converter');
const { syncStudentNow } = require('../../services/student-sync');
const { encodePublicId } = require('../../services/public-route-id');
const { getQuizStore } = require('../../services/quiz-store');
const { enrollCourseAudience } = require('../../services/course-enrollments');
const {
  courseUploadDir,
  THUMBNAIL_PATH_PREFIX,
  courseInput,
  materialFileOnDisk,
  parseCourseRouteId,
  resolveStoredThumbnailPath,
  saveCourseTargetStudents,
  courseAccess,
  getCourseEditLock,
  sendCoursePublishedLock
} = require('./helpers');
const { upsertCourseQuizInline } = require('./overview');

// Registers authenticated course create, update, cover, trainer, and delete routes.
function registerMutationRoutes(router) {
  router.post('/', requirePermission('courses.create'), async (req, res, next) => {
    const parsed = courseInput.safeParse(req.body);
    if (!parsed.success) {
      const issue = parsed.error.issues?.[0];
      const fieldName = issue?.path?.join('.') || '';
      const detailMsg = fieldName ? `Periksa bagian "${fieldName}": ${issue.message}` : 'Periksa kode, judul, deskripsi, kategori, dan pengaturan enrollment course.';
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: detailMsg } });
    }
    try {
      const {
        courseCode, title, description, category, targetDivision, trainerNpk,
        enrollmentScope, targetStudentNpks, publishMode, reviewerEmail, reviewComment, quiz
      } = parsed.data;
      const effectiveTargetDivision = category === 'Wajib' ? targetDivision : null;
      const isAdmin = req.user.role === 'admin';
      const isTeacher = req.user.role === 'teacher';
      if (publishMode === 'publish_now' && !isAdmin) {
        return res.status(403).json({
          error: {
            code: 'ADMIN_ONLY_DIRECT_PUBLISH',
            message: 'Hanya Admin yang dapat langsung mempublikasikan course tanpa persetujuan Reviewer. Pilih Draft atau Ajukan ke Reviewer.'
          }
        });
      }
      const effectiveTrainerNpk = isTeacher && !trainerNpk ? req.user.sub : (trainerNpk || null);
      if (trainerNpk && !(await requestHasPermission(req, 'courses.assign_trainer'))) {
        if (!(isTeacher && trainerNpk === req.user.sub)) {
          return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Peran Anda tidak memiliki hak untuk menugaskan trainer.' } });
        }
      }
      if (effectiveTrainerNpk) {
        const trainer = await pool.request().input('npk', sql.VarChar(50), effectiveTrainerNpk)
          .query(`SELECT 1 AS valid FROM dbo.employee_accounts WHERE employee_npk=@npk AND role='teacher' AND status='active'`);
        if (!trainer.recordset.length) return res.status(400).json({ error: { code: 'INVALID_TRAINER', message: 'Pilih akun trainer aktif.' } });
      }
      let reviewerRow = null;
      if (publishMode === 'submit_review' && reviewerEmail) {
        const revRes = await pool.request().input('email', sql.NVarChar(254), reviewerEmail)
          .query(`SELECT employee_npk, fullname, email FROM dbo.employee_accounts WHERE email=@email AND role='reviewer' AND status='active'`);
        reviewerRow = revRes.recordset[0] || null;
        if (!reviewerRow) {
          return res.status(400).json({ error: { code: 'INVALID_REVIEWER', message: 'Akun reviewer aktif dengan email tersebut tidak ditemukan.' } });
        }
      }

      const initialReviewStatus = publishMode === 'publish_now'
        ? 'published'
        : (publishMode === 'submit_review' ? 'pending_review' : 'draft');

      const result = await pool.request()
        .input('code', sql.VarChar(30), courseCode)
        .input('title', sql.NVarChar(200), title)
        .input('description', sql.NVarChar(4000), description)
        .input('category', sql.VarChar(20), category)
        .input('scope', sql.VarChar(20), enrollmentScope)
        .input('reviewStatus', sql.VarChar(30), initialReviewStatus)
        .input('reviewerNpk', sql.VarChar(50), reviewerRow ? reviewerRow.employee_npk : null)
        .input('adminComment', sql.NVarChar(1000), reviewComment || null)
        .input('isPublishedNow', sql.Bit, publishMode === 'publish_now' ? 1 : 0)
        .input('targetDivision', sql.NVarChar(120), effectiveTargetDivision)
        .input('creator', sql.VarChar(50), req.user.sub)
        .input('trainer', sql.VarChar(50), effectiveTrainerNpk)
        .query(`INSERT INTO dbo.courses(
                  course_code,title,description,category,target_division,enrollment_scope,review_status,reviewer_npk,admin_comment,
                  published_at,published_by,status,created_by,updated_by,assigned_trainer_npk
                )
                OUTPUT INSERTED.course_id, INSERTED.course_code, INSERTED.title, INSERTED.category, INSERTED.target_division, INSERTED.enrollment_scope, INSERTED.review_status, INSERTED.thumbnail_path
                VALUES(
                  @code,@title,@description,@category,@targetDivision,@scope,@reviewStatus,@reviewerNpk,@adminComment,
                  CASE WHEN @isPublishedNow=1 THEN SYSUTCDATETIME() ELSE NULL END,
                  CASE WHEN @isPublishedNow=1 THEN @creator ELSE NULL END,
                  'active',@creator,@creator,@trainer
                );
                INSERT INTO dbo.activity_logs(employee_npk,activity_type,description)
                VALUES(@creator,'course_created',CONCAT(N'Membuat course ',@code,N' (',@reviewStatus,N')'));`);
      const created = result.recordset[0];
      if (enrollmentScope === 'specific' && targetStudentNpks.length) {
        await saveCourseTargetStudents(created.course_id, targetStudentNpks, req.user.sub);
      }
      if (quiz) {
        await upsertCourseQuizInline({ ...created, description, category }, quiz, req.user.sub);
      }
      let synced = false;
      let enrolled = 0;
      if (publishMode === 'publish_now') {
        synced = await syncStudentNow().catch(() => false);
        const enrolledRes = await enrollCourseAudience({
          courseCode: created.course_code,
          scope: enrollmentScope,
          studentNpks: targetStudentNpks
        }).catch(() => ({ enrolled: 0 }));
        enrolled = enrolledRes.enrolled;
      }
      res.status(201).json({
        course: { ...created, public_id: encodePublicId('course', created.course_id) },
        publishMode,
        synced,
        enrolled
      });
    } catch (error) { if (error.number === 2627 || error.number === 2601) error.status = 409; next(error); }
  });

  router.put('/:id', requirePermission('courses.create'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    const input = z.object({
      title: z.string().trim().min(2).max(200),
      description: z.string().trim().max(4000).default(''),
      category: z.enum(['Wajib', 'Pilihan', 'Opsional']).transform(val => (val === 'Opsional' ? 'Pilihan' : val)),
      targetDivision: z.string().trim().max(120).nullable().optional().default(null).transform(val => (val && val.length > 0 ? val : null)),
      enrollmentScope: z.enum(['all', 'specific']).default('all'),
      targetStudentNpks: z.array(z.string().trim().min(1).max(50)).max(1000).optional().default([])
    }).safeParse(req.body);
    if (!id.success || !input.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Data pembaruan course tidak valid.' } });
    try {
      if (!(await courseAccess(id.data, req.user))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
      const lock = await getCourseEditLock(id.data);
      if (lock) return sendCoursePublishedLock(res, lock);
      const { title, description, category, targetDivision, enrollmentScope, targetStudentNpks } = input.data;
      const effectiveTargetDivision = category === 'Wajib' ? targetDivision : null;
      const updated = await pool.request()
        .input('id', sql.BigInt, id.data)
        .input('title', sql.NVarChar(200), title)
        .input('description', sql.NVarChar(4000), description)
        .input('category', sql.VarChar(20), category)
        .input('targetDivision', sql.NVarChar(120), effectiveTargetDivision)
        .input('scope', sql.VarChar(20), enrollmentScope)
        .input('updater', sql.VarChar(50), req.user.sub)
        .query(`UPDATE dbo.courses SET title=@title,description=@description,category=@category,target_division=@targetDivision,enrollment_scope=@scope,
          updated_by=@updater,updated_at=SYSUTCDATETIME()
          OUTPUT INSERTED.course_id,INSERTED.course_code,INSERTED.review_status
          WHERE course_id=@id`);
      const course = updated.recordset[0];
      if (!course) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
      if (enrollmentScope === 'specific') {
        await saveCourseTargetStudents(id.data, targetStudentNpks, req.user.sub);
      }
      if ((course.review_status || 'draft') === 'published') {
        await syncStudentNow().catch(() => {});
        await enrollCourseAudience({ courseCode: course.course_code, scope: enrollmentScope, studentNpks: targetStudentNpks }).catch(() => {});
      }
      res.json({ updated: true, course });
    } catch (error) { next(error); }
  });

  router.put('/:id/enrollment-scope', requirePermission('courses.create', 'enrollments.decide', 'enrollments.recommend'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    const input = z.object({
      enrollmentScope: z.enum(['all', 'specific']),
      targetStudentNpks: z.array(z.string().trim().min(1).max(50)).max(1000).optional().default([])
    }).safeParse(req.body);
    if (!id.success || !input.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih target enrollment All atau Specific.' } });
    try {
      if (!(await courseAccess(id.data, req.user))) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
      const lock = await getCourseEditLock(id.data);
      if (lock) return sendCoursePublishedLock(res, lock);
      const updated = await pool.request().input('id', sql.BigInt, id.data).input('scope', sql.VarChar(20), input.data.enrollmentScope)
        .input('updater', sql.VarChar(50), req.user.sub)
        .query(`UPDATE dbo.courses SET enrollment_scope=@scope,updated_by=@updater,updated_at=SYSUTCDATETIME()
          OUTPUT INSERTED.course_code,INSERTED.review_status WHERE course_id=@id`);
      const row = updated.recordset[0];
      if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
      if (input.data.enrollmentScope === 'specific') {
        await saveCourseTargetStudents(id.data, input.data.targetStudentNpks, req.user.sub);
      }
      let enrolled = 0;
      if ((row.review_status || 'draft') === 'published') {
        await syncStudentNow().catch(() => {});
        const r = await enrollCourseAudience({ courseCode: row.course_code, scope: input.data.enrollmentScope, studentNpks: input.data.targetStudentNpks }).catch(() => ({ enrolled: 0 }));
        enrolled = r.enrolled;
      }
      res.json({ saved: true, enrollmentScope: input.data.enrollmentScope, enrolled });
    } catch (error) { next(error); }
  });

  // Uploads/replaces a course cover image as WebP and triggers an immediate Student MySQL sync.
  router.post('/:id/thumbnail', requirePermission('courses.manage_cover'), uploadLimiter, courseCoverUpload.single('thumbnail'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
    let savedPath = null;
    try {
      if (!(await courseAccess(id.data, req.user))) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
      }
      const lock = await getCourseEditLock(id.data);
      if (lock) return sendCoursePublishedLock(res, lock);
      if (!req.file) {
        return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih file gambar sampul course terlebih dahulu.' } });
      }
      const parsed = parseImageBuffer(req.file.mimetype, req.file.buffer);
      if (!parsed) {
        return res.status(415).json({ error: { code: 'INVALID_IMAGE', message: 'Isi file tidak sesuai dengan format gambar yang diizinkan (JPG, PNG, GIF, atau WebP).' } });
      }
      const existing = await pool.request()
        .input('id', sql.BigInt, id.data)
        .query(`SELECT course_code, thumbnail_path FROM dbo.courses WHERE course_id=@id`);
      const courseRow = existing.recordset[0];
      if (!courseRow) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });

      const webp = await convertImageBufferToWebP(req.file.buffer, { quality: 85, maxEdge: 1920 });
      const filename = `${crypto.randomUUID()}${webp.extension}`;
      const publicPath = `${THUMBNAIL_PATH_PREFIX}${filename}`;
      savedPath = path.join(courseUploadDir, filename);
      await fs.mkdir(courseUploadDir, { recursive: true });
      await fs.writeFile(savedPath, webp.buffer, { flag: 'wx', mode: 0o640 });

      await pool.request()
        .input('id', sql.BigInt, id.data)
        .input('path', sql.NVarChar(500), publicPath)
        .input('updater', sql.VarChar(50), req.user.sub)
        .input('code', sql.VarChar(30), courseRow.course_code)
        .query(`UPDATE dbo.courses SET thumbnail_path=@path, updated_by=@updater, updated_at=SYSUTCDATETIME() WHERE course_id=@id;
                INSERT INTO dbo.activity_logs(employee_npk,activity_type,description)
                VALUES(@updater,'course_thumbnail_updated',CONCAT(N'Memperbarui foto sampul course ',@code));`);

      const previousFile = resolveStoredThumbnailPath(courseRow.thumbnail_path);
      if (previousFile && previousFile !== savedPath) {
        await fs.unlink(previousFile).catch(() => {});
      }
      await syncStudentNow().catch(() => {});
      res.json({ thumbnail_path: publicPath, course: { course_id: id.data, thumbnail_path: publicPath } });
    } catch (error) {
      if (savedPath) await fs.unlink(savedPath).catch(() => {});
      next(error);
    }
  });

  // Removes the course cover image and falls back to the default placeholder icon.
  router.delete('/:id/thumbnail', requirePermission('courses.manage_cover'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
    try {
      if (!(await courseAccess(id.data, req.user))) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
      }
      const lock = await getCourseEditLock(id.data);
      if (lock) return sendCoursePublishedLock(res, lock);
      const existing = await pool.request()
        .input('id', sql.BigInt, id.data)
        .query(`SELECT course_code, thumbnail_path FROM dbo.courses WHERE course_id=@id`);
      const courseRow = existing.recordset[0];
      if (!courseRow) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });

      await pool.request()
        .input('id', sql.BigInt, id.data)
        .input('updater', sql.VarChar(50), req.user.sub)
        .input('code', sql.VarChar(30), courseRow.course_code)
        .query(`UPDATE dbo.courses SET thumbnail_path=NULL, updated_by=@updater, updated_at=SYSUTCDATETIME() WHERE course_id=@id;
                INSERT INTO dbo.activity_logs(employee_npk,activity_type,description)
                VALUES(@updater,'course_thumbnail_removed',CONCAT(N'Menghapus foto sampul course ',@code));`);

      const previousFile = resolveStoredThumbnailPath(courseRow.thumbnail_path);
      if (previousFile) {
        await fs.unlink(previousFile).catch(() => {});
      }
      await syncStudentNow().catch(() => {});
      res.json({ thumbnail_path: null, course: { course_id: id.data, thumbnail_path: null } });
    } catch (error) { next(error); }
  });

  router.put('/:id/trainer', requirePermission('courses.assign_trainer'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    const input = z.object({ trainerNpk: z.string().trim().max(50).optional().default('') }).safeParse(req.body);
    if (!id.success || !input.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih trainer yang valid.' } });
    try {
      // Assignment is an object-level operation.  A Teacher may only change a
      // course that they own or are already assigned to; Admin and other
      // privileged roles retain the wide scope defined by courseAccess().
      if (!(await courseAccess(id.data, req.user))) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan atau tidak ditugaskan kepada Anda.' } });
      }
      const trainerNpk = input.data.trainerNpk || null;
      if (trainerNpk) {
        const trainer = await pool.request().input('npk', sql.VarChar(50), trainerNpk)
          .query(`SELECT 1 AS valid FROM dbo.employee_accounts WHERE employee_npk=@npk AND role='teacher' AND status='active'`);
        if (!trainer.recordset.length) return res.status(400).json({ error: { code: 'INVALID_TRAINER', message: 'Pilih akun trainer aktif.' } });
      }
      const result = await pool.request().input('id', sql.BigInt, id.data).input('trainer', sql.VarChar(50), trainerNpk)
        .query(`UPDATE dbo.courses SET assigned_trainer_npk=@trainer,updated_at=SYSUTCDATETIME() WHERE course_id=@id; SELECT @@ROWCOUNT AS affected`);
      if (!result.recordset[0]?.affected) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
      res.json({ updated: true });
    } catch (error) { next(error); }
  });

  // Admin-only permanent delete of a course and its related records across MySQL, SQL Server, and uploaded files.
  router.delete('/:id', async (req, res, next) => {
    if (String(req.user?.role || '').toLowerCase() !== 'admin') {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Hanya Admin yang dapat menghapus course.' } });
    }
    const id = parseCourseRouteId(req.params.id);
    if (!id.success) {
      return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
    }

    let mysqlConn = null;
    let mssqlTx = null;
    try {
      const courseRes = await pool.request()
        .input('cid', sql.BigInt, id.data)
        .query('SELECT course_id, course_code, title, thumbnail_path FROM dbo.courses WHERE course_id=@cid');
      const course = courseRes.recordset[0];
      if (!course) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
      }

      const materialFilesRes = await pool.request()
        .input('cid', sql.BigInt, id.data)
        .query(`SELECT m.file_path FROM dbo.course_materials m
          JOIN dbo.course_sessions s ON s.session_id=m.session_id
          WHERE s.course_id=@cid AND m.file_path IS NOT NULL
          UNION
          SELECT ms.file_path FROM dbo.material_submissions ms
          JOIN dbo.course_sessions s ON s.session_id=ms.session_id
          WHERE s.course_id=@cid AND ms.file_path IS NOT NULL`);
      const filePathsToDelete = materialFilesRes.recordset.map((r) => r.file_path).filter(Boolean);

      // 1. Delete related student/quiz/progress rows from MySQL in one transaction.
      const mysqlPool = getQuizStore();
      mysqlConn = await mysqlPool.getConnection();
      await mysqlConn.beginTransaction();
      try {
        const [mCourses] = await mysqlConn.query('SELECT course_id FROM courses WHERE course_code=?', [course.course_code]);
        for (const mc of mCourses) {
          const mCid = mc.course_id;
          const [mQuizzes] = await mysqlConn.query('SELECT quiz_id FROM course_quizzes WHERE course_id=?', [mCid]);
          if (mQuizzes.length) {
            const qIds = mQuizzes.map((q) => q.quiz_id);
            const ph = qIds.map(() => '?').join(',');
            await mysqlConn.query(`DELETE FROM course_quiz_attempt_sessions WHERE quiz_id IN (${ph})`, qIds).catch(() => {});
            await mysqlConn.query(`DELETE FROM course_quiz_attempts WHERE quiz_id IN (${ph})`, qIds);
            await mysqlConn.query(`DELETE FROM course_quiz_questions WHERE quiz_id IN (${ph})`, qIds);
            await mysqlConn.query('DELETE FROM course_quizzes WHERE course_id=?', [mCid]);
          }
          await mysqlConn.query(
            `DELETE mp FROM material_progress mp
             JOIN course_materials m ON m.material_id=mp.material_id
             JOIN course_sessions s ON s.session_id=m.session_id
             WHERE s.course_id=?`,
            [mCid]
          );
          await mysqlConn.query(
            `DELETE m FROM course_materials m
             JOIN course_sessions s ON s.session_id=m.session_id
             WHERE s.course_id=?`,
            [mCid]
          );
          await mysqlConn.query('DELETE FROM course_sessions WHERE course_id=?', [mCid]);
          await mysqlConn.query('DELETE FROM course_enrollments WHERE course_id=?', [mCid]);
          await mysqlConn.query('DELETE FROM course_enrollment_requests WHERE course_id=?', [mCid]);
          await mysqlConn.query('DELETE FROM courses WHERE course_id=?', [mCid]);
        }
        await mysqlConn.commit();
      } catch (mysqlErr) {
        await mysqlConn.rollback().catch(() => {});
        throw mysqlErr;
      } finally {
        mysqlConn.release();
        mysqlConn = null;
      }

      // 2. Delete related forum, review, session, material, and course rows from SQL Server in one transaction.
      mssqlTx = new sql.Transaction(pool);
      await mssqlTx.begin();
      try {
        const txReq = () => new sql.Request(mssqlTx).input('cid', sql.BigInt, id.data).input('code', sql.VarChar(30), course.course_code);
        await txReq().query(`
          DELETE FROM dbo.forum_likes
          WHERE (target_type='thread' AND target_id IN (SELECT thread_id FROM dbo.forum_threads WHERE course_code=@code))
             OR (target_type='reply' AND target_id IN (
               SELECT r.reply_id FROM dbo.forum_replies r
               JOIN dbo.forum_threads t ON t.thread_id=r.thread_id
               WHERE t.course_code=@code
             ));
          DELETE FROM dbo.forum_replies WHERE thread_id IN (SELECT thread_id FROM dbo.forum_threads WHERE course_code=@code);
          DELETE FROM dbo.forum_threads WHERE course_code=@code;
          DELETE FROM dbo.forum_session_settings WHERE course_code=@code;
          DELETE FROM dbo.material_review_links WHERE submission_id IN (
            SELECT ms.submission_id FROM dbo.material_submissions ms
            JOIN dbo.course_sessions cs ON cs.session_id=ms.session_id
            WHERE cs.course_id=@cid
          );
          DELETE FROM dbo.material_submissions WHERE session_id IN (SELECT session_id FROM dbo.course_sessions WHERE course_id=@cid);
          DELETE FROM dbo.course_materials WHERE session_id IN (SELECT session_id FROM dbo.course_sessions WHERE course_id=@cid);
          DELETE FROM dbo.course_review_links WHERE course_id=@cid;
          DELETE FROM dbo.course_target_students WHERE course_id=@cid;
          DELETE FROM dbo.course_sessions WHERE course_id=@cid;
          DELETE FROM dbo.student_progress_snapshots WHERE course_code=@code;
          UPDATE dbo.student_certificates SET course_id=NULL WHERE course_id=@cid;
          DELETE FROM dbo.courses WHERE course_id=@cid;
        `);
        await mssqlTx.commit();
        mssqlTx = null;
      } catch (mssqlErr) {
        if (mssqlTx) await mssqlTx.rollback().catch(() => {});
        throw mssqlErr;
      }

      // 3. Best-effort cleanup of cover and material files on disk.
      if (course.thumbnail_path) {
        const coverOnDisk = resolveStoredThumbnailPath(course.thumbnail_path);
        if (coverOnDisk && fsSync.existsSync(coverOnDisk)) fs.unlink(coverOnDisk).catch(() => {});
      }
      for (const fp of filePathsToDelete) {
        const onDisk = materialFileOnDisk(fp);
        if (onDisk && fsSync.existsSync(onDisk)) fs.unlink(onDisk).catch(() => {});
      }

      // 4. Record the deletion in activity_logs.
      await pool.request()
        .input('actor', sql.VarChar(50), req.user.sub)
        .input('action', sql.VarChar(60), 'course.delete')
        .input('details', sql.NVarChar(500), `Admin menghapus course ${course.course_code} (${course.title})`)
        .query('INSERT INTO dbo.activity_logs(employee_npk, activity_type, description) VALUES(@actor, @action, @details)')
        .catch(() => {});

      res.json({ deleted: true, course_code: course.course_code, title: course.title });
    } catch (error) {
      if (mysqlConn) {
        await mysqlConn.rollback().catch(() => {});
        mysqlConn.release();
      }
      if (mssqlTx) {
        await mssqlTx.rollback().catch(() => {});
      }
      next(error);
    }
  });
}

module.exports = { registerMutationRoutes };
