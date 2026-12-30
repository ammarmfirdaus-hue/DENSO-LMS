const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const { z } = require('zod');
const { sql, pool } = require('../../config/database');
const { requirePermission } = require('../../middleware/auth');
const { materialUpload, hasExpectedFileSignature } = require('../../middleware/material-upload');
const { uploadLimiter } = require('../../middleware/rate-limit');
const { convertDiskImageToWebP } = require('../../services/media/image-converter');
const { sanitizeRichHtml } = require('../../utils/html-sanitize');
const { syncStudentNow, deleteStudentMaterial } = require('../../services/student-sync');
const {
  typeExtensions,
  isYouTubeUrl,
  cleanUploadedFile,
  materialFileOnDisk,
  parseCourseRouteId,
  courseAccess,
  getCourseEditLock,
  resetCourseReviewForTeacherEdit,
  sendCoursePublishedLock,
  parseAndProcessMaterialUpload,
} = require('./helpers');

const MANAGE_SESSIONS_PERM = 'courses.manage_sessions';

function validateSessionMaterialPayload({ type, content, file }) {
  if (type === 'text' && content.trim().length < 5) {
    return { code: 'INVALID_CONTENT', message: 'Isi teks materi minimal 5 karakter.' };
  }
  if (type === 'link' && !/^https:\/\//i.test(content)) {
    return { code: 'INVALID_URL', message: 'Masukkan URL HTTPS yang valid.' };
  }
  if (type === 'video' && !file && !isYouTubeUrl(content)) {
    return { code: 'INVALID_VIDEO', message: 'Unggah video atau masukkan link YouTube HTTPS yang valid.' };
  }
  if (typeExtensions[type] && type !== 'video' && !file) {
    return { code: 'FILE_REQUIRED', message: `Unggah file yang sesuai untuk konten bertipe ${type}.` };
  }
  return null;
}

function cleanupStaleMaterialFile(previousFilePath, nextFilePath, uploadedFile) {
  if (!uploadedFile || !previousFilePath || previousFilePath === nextFilePath) return;
  const oldPath = materialFileOnDisk(previousFilePath);
  if (oldPath) fs.unlink(oldPath).catch(() => {});
}

// Registers CRUD and reorder routes for course sessions and course materials.
function registerSessionMaterialRoutes(router) {
  router.post('/:id/sessions', requirePermission(MANAGE_SESSIONS_PERM), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    const input = z
      .object({
        title: z.string().trim().min(2).max(200),
        sessionCategory: z.enum(['pretest', 'modul', 'posttest']).default('modul'),
        status: z.enum(['active', 'draft']).default('active'),
        sortOrder: z.number().int().min(0).max(10000).default(0),
      })
      .safeParse(req.body);
    if (!id.success || !input.success)
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Data sesi tidak valid.' } });
    try {
      if (!(await courseAccess(id.data, req.user)))
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } });
      const lock = await getCourseEditLock(id.data);
      if (lock) return sendCoursePublishedLock(res, lock);
      if (input.data.sessionCategory === 'pretest' || input.data.sessionCategory === 'posttest') {
        const existsRes = await pool
          .request()
          .input('course', sql.BigInt, id.data)
          .input('category', sql.NVarChar(30), input.data.sessionCategory)
          .query(
            "SELECT COUNT(*) AS cnt FROM dbo.course_sessions WHERE course_id=@course AND LOWER(ISNULL(session_category, 'modul'))=@category"
          );
        if (Number(existsRes.recordset[0]?.cnt || 0) > 0) {
          const label = input.data.sessionCategory === 'pretest' ? 'Pretest' : 'Posttest';
          return res.status(409).json({
            error: {
              code: 'SESSION_CATEGORY_LIMIT',
              message: `Sesi ${label} hanya boleh dibuat maksimal 1 kali per course. Hapus atau edit sesi ${label} yang sudah ada.`,
            },
          });
        }
      }
      const result = await pool
        .request()
        .input('course', sql.BigInt, id.data)
        .input('title', sql.NVarChar(200), input.data.title)
        .input('category', sql.NVarChar(30), input.data.sessionCategory)
        .input('status', sql.VarChar(20), input.data.status)
        .input('order', sql.Int, input.data.sortOrder)
        .query(`INSERT INTO dbo.course_sessions(course_id,title,session_category,status,sort_order)
          OUTPUT INSERTED.session_id,INSERTED.title,INSERTED.session_category,INSERTED.status,INSERTED.sort_order
          VALUES(@course,@title,@category,@status,@order)`);
      const reviewReset = await resetCourseReviewForTeacherEdit(
        id.data,
        req.user,
        `Menambah sesi "${input.data.title}"`
      );
      await syncStudentNow().catch(() => {});
      res.status(201).json({ session: result.recordset[0], reviewReset });
    } catch (error) {
      if (error.number === 547) error.status = 404;
      next(error);
    }
  });

  router.put('/sessions/:sessionId', requirePermission(MANAGE_SESSIONS_PERM), async (req, res, next) => {
    const sessionId = z.coerce.number().int().positive().safeParse(req.params.sessionId);
    const input = z
      .object({
        title: z.string().trim().min(2).max(200).optional(),
        sessionCategory: z.enum(['pretest', 'modul', 'posttest']).optional(),
        status: z.enum(['active', 'draft']).optional(),
        sortOrder: z.coerce.number().int().min(0).max(10000).optional(),
      })
      .refine(
        (d) =>
          d.title !== undefined ||
          d.sessionCategory !== undefined ||
          d.status !== undefined ||
          d.sortOrder !== undefined,
        {
          message: 'Minimal satu field sesi harus diubah.',
        }
      )
      .safeParse(req.body);
    if (!sessionId.success || !input.success)
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Data pembaruan sesi tidak valid.' } });
    try {
      const ownerRes = await pool
        .request()
        .input('sid', sql.BigInt, sessionId.data)
        .query('SELECT course_id, title FROM dbo.course_sessions WHERE session_id=@sid');
      const row = ownerRes.recordset[0];
      if (!row || !(await courseAccess(row.course_id, req.user)))
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sesi tidak ditemukan.' } });
      const lock = await getCourseEditLock(row.course_id);
      if (lock) return sendCoursePublishedLock(res, lock);
      if (input.data.sessionCategory === 'pretest' || input.data.sessionCategory === 'posttest') {
        const existsRes = await pool
          .request()
          .input('course', sql.BigInt, row.course_id)
          .input('sid', sql.BigInt, sessionId.data)
          .input('category', sql.NVarChar(30), input.data.sessionCategory)
          .query(
            "SELECT COUNT(*) AS cnt FROM dbo.course_sessions WHERE course_id=@course AND session_id<>@sid AND LOWER(ISNULL(session_category, 'modul'))=@category"
          );
        if (Number(existsRes.recordset[0]?.cnt || 0) > 0) {
          const label = input.data.sessionCategory === 'pretest' ? 'Pretest' : 'Posttest';
          return res.status(409).json({
            error: {
              code: 'SESSION_CATEGORY_LIMIT',
              message: `Sesi ${label} hanya boleh ada maksimal 1 kali per course.`,
            },
          });
        }
      }
      await pool
        .request()
        .input('sid', sql.BigInt, sessionId.data)
        .input('title', sql.NVarChar(200), input.data.title ?? null)
        .input('category', sql.NVarChar(30), input.data.sessionCategory ?? null)
        .input('status', sql.VarChar(20), input.data.status ?? null)
        .input('order', sql.Int, input.data.sortOrder ?? null).query(`UPDATE dbo.course_sessions
          SET title=COALESCE(@title, title),
              session_category=COALESCE(@category, session_category),
              status=COALESCE(@status, status),
              sort_order=COALESCE(@order, sort_order)
          WHERE session_id=@sid`);
      const reviewReset = await resetCourseReviewForTeacherEdit(
        row.course_id,
        req.user,
        `Mengubah sesi "${input.data.title || row.title}"`
      );
      await syncStudentNow().catch(() => {});
      res.json({ updated: true, reviewReset });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/sessions/:sessionId', requirePermission(MANAGE_SESSIONS_PERM), async (req, res, next) => {
    const sessionId = z.coerce.number().int().positive().safeParse(req.params.sessionId);
    if (!sessionId.success)
      return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID sesi tidak valid.' } });
    try {
      const ownerRes = await pool
        .request()
        .input('sid', sql.BigInt, sessionId.data)
        .query('SELECT course_id, title FROM dbo.course_sessions WHERE session_id=@sid');
      const row = ownerRes.recordset[0];
      if (!row || !(await courseAccess(row.course_id, req.user)))
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sesi tidak ditemukan.' } });
      const lock = await getCourseEditLock(row.course_id);
      if (lock) return sendCoursePublishedLock(res, lock);
      const matsRes = await pool
        .request()
        .input('sid', sql.BigInt, sessionId.data)
        .query('SELECT material_id, file_path FROM dbo.course_materials WHERE session_id=@sid');
      await pool.request().input('sid', sql.BigInt, sessionId.data).query(`
        DELETE FROM dbo.course_materials WHERE session_id=@sid;
        DELETE FROM dbo.course_sessions WHERE session_id=@sid;`);
      await Promise.all(
        matsRes.recordset.map((m) => {
          if (m.file_path) {
            const local = materialFileOnDisk(m.file_path);
            if (local) fs.unlink(local).catch(() => {});
          }
          return deleteStudentMaterial(m.material_id).catch(() => {});
        })
      );
      const reviewReset = await resetCourseReviewForTeacherEdit(
        row.course_id,
        req.user,
        `Menghapus sesi "${row.title}"`
      );
      await syncStudentNow().catch(() => {});
      res.json({ deleted: true, reviewReset });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/sessions/:sessionId/materials',
    requirePermission(MANAGE_SESSIONS_PERM, 'materials.submit'),
    uploadLimiter,
    materialUpload.single('file'),
    async (req, res, next) => {
      const sessionId = z.coerce.number().int().positive().safeParse(req.params.sessionId);
      if (!sessionId.success) {
        cleanUploadedFile(req.file);
        return res
          .status(400)
          .json({ error: { code: 'INVALID_INPUT', message: 'Periksa judul, tipe, dan konten materi.' } });
      }
      let parsedUpload;
      try {
        parsedUpload = await parseAndProcessMaterialUpload(req, {
          hasExpectedFileSignature,
          convertDiskImageToWebP,
          includeSortOrder: true,
        });
      } catch (error) {
        cleanUploadedFile(req.file);
        return next(error);
      }
      if (parsedUpload.error) return res.status(parsedUpload.status).json({ error: parsedUpload.error });
      const { title, type, content: rawContent, minReadMinutes } = parsedUpload.data;
      const content = type === 'text' ? sanitizeRichHtml(rawContent) : rawContent;

      const validationErr = validateSessionMaterialPayload({ type, content, file: req.file });
      if (validationErr) {
        cleanUploadedFile(req.file);
        return res.status(400).json({ error: validationErr });
      }

      try {
        const sessRes = await pool
          .request()
          .input('sid', sql.BigInt, sessionId.data)
          .query(
            `SELECT s.course_id, c.review_status FROM dbo.course_sessions s JOIN dbo.courses c ON c.course_id=s.course_id WHERE s.session_id=@sid`
          );
        const sess = sessRes.recordset[0];
        if (!sess || !(await courseAccess(sess.course_id, req.user))) {
          cleanUploadedFile(req.file);
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sesi course tidak ditemukan.' } });
        }
        if (['published', 'pending_review', 'pending_admin'].includes(sess.review_status || 'draft')) {
          cleanUploadedFile(req.file);
          return sendCoursePublishedLock(res, sess.review_status);
        }

        const orderRes = await pool
          .request()
          .input('sid', sql.BigInt, sessionId.data)
          .query('SELECT ISNULL(MAX(sort_order), 0) + 1 AS next_order FROM dbo.course_materials WHERE session_id=@sid');
        const nextOrder = parsedUpload.data.sortOrder ?? Number(orderRes.recordset[0]?.next_order || 1);

        const created = await pool
          .request()
          .input('sid', sql.BigInt, sessionId.data)
          .input('title', sql.NVarChar(200), title)
          .input('type', sql.VarChar(20), type)
          .input('content', sql.NVarChar(sql.MAX), content || null)
          .input('filePath', sql.NVarChar(500), req.file ? req.file.filename : null)
          .input('origName', sql.NVarChar(255), req.file ? req.file.originalname : null)
          .input('minRead', sql.Int, minReadMinutes)
          .input('order', sql.Int, nextOrder)
          .query(`INSERT INTO dbo.course_materials(session_id,title,material_type,content,file_path,original_file_name,min_read_minutes,sort_order)
          OUTPUT INSERTED.material_id,INSERTED.session_id,INSERTED.title,INSERTED.material_type,INSERTED.min_read_minutes,INSERTED.sort_order
          VALUES(@sid,@title,@type,@content,@filePath,@origName,@minRead,@order)`);

        const reviewReset = await resetCourseReviewForTeacherEdit(
          sess.course_id,
          req.user,
          `Menambah materi "${title}"`
        );
        if ((sess.review_status || 'draft') === 'published') {
          await syncStudentNow().catch(() => {});
        }
        res.status(201).json({ material: created.recordset[0], reviewReset });
      } catch (error) {
        cleanUploadedFile(req.file);
        next(error);
      }
    }
  );

  router.put(
    '/sessions/:sessionId/materials/reorder',
    requirePermission(MANAGE_SESSIONS_PERM, 'materials.submit'),
    async (req, res, next) => {
      const sessionId = z.coerce.number().int().positive().safeParse(req.params.sessionId);
      const input = z
        .object({ materialIds: z.array(z.coerce.number().int().positive()).min(1).max(500) })
        .safeParse(req.body);
      if (!sessionId.success || !input.success)
        return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Daftar urutan materi tidak valid.' } });
      try {
        const sessRes = await pool
          .request()
          .input('sid', sql.BigInt, sessionId.data)
          .query(
            'SELECT s.course_id, c.review_status FROM dbo.course_sessions s JOIN dbo.courses c ON c.course_id=s.course_id WHERE s.session_id=@sid'
          );
        const sess = sessRes.recordset[0];
        if (!sess || !(await courseAccess(sess.course_id, req.user))) {
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sesi tidak ditemukan.' } });
        }
        if (['published', 'pending_review', 'pending_admin'].includes(sess.review_status || 'draft')) {
          return sendCoursePublishedLock(res, sess.review_status);
        }
        const tx = new sql.Transaction(pool);
        await tx.begin();
        try {
          const reorderReq = new sql.Request(tx).input('sid', sql.BigInt, sessionId.data);
          const valueTuples = input.data.materialIds.map((matId, idx) => {
            reorderReq.input(`mid${idx}`, sql.BigInt, matId).input(`ord${idx}`, sql.Int, idx + 1);
            return `(@mid${idx}, @ord${idx})`;
          });
          await reorderReq.query(
            `UPDATE cm SET cm.sort_order = v.ord
           FROM dbo.course_materials cm
           JOIN (VALUES ${valueTuples.join(',')}) AS v(mid, ord)
             ON cm.material_id = v.mid AND cm.session_id = @sid`
          );
          await tx.commit();
        } catch (err) {
          if (tx._aborted !== true) await tx.rollback().catch(() => {});
          throw err;
        }
        const reviewReset = await resetCourseReviewForTeacherEdit(sess.course_id, req.user, 'Mengubah urutan materi');
        if ((sess.review_status || 'draft') === 'published') {
          await syncStudentNow().catch(() => {});
        }
        res.json({ reordered: true, reviewReset });
      } catch (error) {
        next(error);
      }
    }
  );

  router.put(
    '/materials/:materialId',
    requirePermission(MANAGE_SESSIONS_PERM, 'materials.submit'),
    uploadLimiter,
    materialUpload.single('file'),
    async (req, res, next) => {
      const materialId = z.coerce.number().int().positive().safeParse(req.params.materialId);
      if (!materialId.success) {
        cleanUploadedFile(req.file);
        return res
          .status(400)
          .json({ error: { code: 'INVALID_INPUT', message: 'Periksa judul, tipe, dan konten materi.' } });
      }
      let parsedUpload;
      try {
        parsedUpload = await parseAndProcessMaterialUpload(req, { hasExpectedFileSignature, convertDiskImageToWebP });
      } catch (error) {
        cleanUploadedFile(req.file);
        return next(error);
      }
      if (parsedUpload.error) return res.status(parsedUpload.status).json({ error: parsedUpload.error });
      const { title, type, content: rawContent, minReadMinutes } = parsedUpload.data;
      const content = type === 'text' ? sanitizeRichHtml(rawContent) : rawContent;
      try {
        const existingRes = await pool.request().input('mid', sql.BigInt, materialId.data)
          .query(`SELECT m.material_id,m.file_path,m.original_file_name,s.course_id,c.review_status
          FROM dbo.course_materials m JOIN dbo.course_sessions s ON s.session_id=m.session_id
          JOIN dbo.courses c ON c.course_id=s.course_id WHERE m.material_id=@mid`);
        const existing = existingRes.recordset[0];
        if (!existing || !(await courseAccess(existing.course_id, req.user))) {
          cleanUploadedFile(req.file);
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Materi tidak ditemukan.' } });
        }
        if (['published', 'pending_review', 'pending_admin'].includes(existing.review_status || 'draft')) {
          cleanUploadedFile(req.file);
          return sendCoursePublishedLock(res, existing.review_status);
        }
        const keepExistingAttachment = !['text', 'link'].includes(type);
        let nextFilePath = keepExistingAttachment ? existing.file_path : null;
        let nextOrigName = keepExistingAttachment ? existing.original_file_name : null;
        if (req.file) {
          nextFilePath = req.file.filename;
          nextOrigName = req.file.originalname;
        }

        await pool
          .request()
          .input('mid', sql.BigInt, materialId.data)
          .input('title', sql.NVarChar(200), title)
          .input('type', sql.VarChar(20), type)
          .input('content', sql.NVarChar(sql.MAX), content || null)
          .input('filePath', sql.NVarChar(500), nextFilePath)
          .input('origName', sql.NVarChar(255), nextOrigName)
          .input('minRead', sql.Int, minReadMinutes)
          .query(
            `UPDATE dbo.course_materials SET title=@title,material_type=@type,content=@content,file_path=@filePath,original_file_name=@origName,min_read_minutes=@minRead WHERE material_id=@mid`
          );

        cleanupStaleMaterialFile(existing.file_path, nextFilePath, req.file);
        const reviewReset = await resetCourseReviewForTeacherEdit(
          existing.course_id,
          req.user,
          `Mengubah materi "${title}"`
        );
        if ((existing.review_status || 'draft') === 'published') {
          await syncStudentNow().catch(() => {});
        }
        res.json({ updated: true, reviewReset });
      } catch (error) {
        cleanUploadedFile(req.file);
        next(error);
      }
    }
  );

  router.delete(
    '/materials/:materialId',
    requirePermission(MANAGE_SESSIONS_PERM, 'materials.submit'),
    async (req, res, next) => {
      const materialId = z.coerce.number().int().positive().safeParse(req.params.materialId);
      if (!materialId.success)
        return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID materi tidak valid.' } });
      try {
        const existingRes = await pool.request().input('mid', sql.BigInt, materialId.data)
          .query(`SELECT m.material_id,m.file_path,s.course_id,c.review_status
          FROM dbo.course_materials m JOIN dbo.course_sessions s ON s.session_id=m.session_id
          JOIN dbo.courses c ON c.course_id=s.course_id WHERE m.material_id=@mid`);
        const existing = existingRes.recordset[0];
        if (!existing || !(await courseAccess(existing.course_id, req.user))) {
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Materi tidak ditemukan.' } });
        }
        if (['published', 'pending_review', 'pending_admin'].includes(existing.review_status || 'draft')) {
          return sendCoursePublishedLock(res, existing.review_status);
        }
        await pool.request().input('mid', sql.BigInt, materialId.data).query(`
        UPDATE dbo.material_submissions SET published_material_id=NULL WHERE published_material_id=@mid;
        DELETE FROM dbo.course_materials WHERE material_id=@mid;`);
        if (existing.file_path) {
          const oldPath = materialFileOnDisk(existing.file_path);
          if (oldPath && fsSync.existsSync(oldPath)) fs.unlink(oldPath).catch(() => {});
        }
        await deleteStudentMaterial(materialId.data).catch(() => {});
        const reviewReset = await resetCourseReviewForTeacherEdit(existing.course_id, req.user, 'Menghapus materi');
        if ((existing.review_status || 'draft') === 'published') {
          await syncStudentNow().catch(() => {});
        }
        res.json({ deleted: true, reviewReset });
      } catch (error) {
        next(error);
      }
    }
  );
}

module.exports = { registerSessionMaterialRoutes };
