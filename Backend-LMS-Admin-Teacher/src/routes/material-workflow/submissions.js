const fs = require('node:fs');
const crypto = require('node:crypto');
const { z } = require('zod');
const env = require('../../config/env');
const { sql, pool } = require('../../config/database');
const { authenticate, requirePermission } = require('../../middleware/auth');
const { materialUpload } = require('../../middleware/material-upload');
const { uploadLimiter } = require('../../middleware/rate-limit');
const { paginateCollection } = require('../../middleware/pagination');
const { deleteStudentMaterial } = require('../../services/student-sync');
const { getSubmissionEditDecision } = require('../../utils/material-workflow-rules');
const { encodePublicId } = require('../../utils/public-route-id');
const { isObjectStorageEnabled, signS3PresignedUrl } = require('../../services/media/object-storage');
const { createJob } = require('../../services/jobs/admin-jobs');
const {
  typeExtensions,
  isYouTubeUrl,
  cleanFile,
  fileOnDisk,
  sendStoredFile,
  prepareSubmissionRequest,
} = require('./helpers');

function resolveUpdatedSubmissionAttachment({ reqFile, existing, type, content, extension }) {
  const unlinkExisting = () => {
    const oldFile = existing.file_path ? fileOnDisk(existing.file_path) : null;
    if (oldFile) fs.promises.unlink(oldFile).catch(() => {});
  };
  let newFilePath = existing.file_path;
  let newOriginalName = existing.original_file_name;
  if (reqFile) {
    unlinkExisting();
    newFilePath = reqFile.filename;
    newOriginalName = reqFile.originalname;
  } else if (['text', 'link'].includes(type) || (type === 'video' && isYouTubeUrl(content))) {
    unlinkExisting();
    newFilePath = null;
    newOriginalName = null;
  }

  if (type === 'video') {
    if (!newFilePath && !isYouTubeUrl(content)) {
      return {
        error: { code: 'VIDEO_REQUIRED', message: 'Masukkan link YouTube HTTPS yang valid atau unggah file video.' },
      };
    }
    if (reqFile && !typeExtensions.video.has(extension)) {
      return { error: { code: 'INVALID_VIDEO_FILE', message: 'Format file video harus MP4, WebM, MOV, atau OGV.' } };
    }
  } else if (typeExtensions[type] && !newFilePath) {
    return { error: { code: 'FILE_REQUIRED', message: `Unggah file yang sesuai untuk materi bertipe ${type}.` } };
  }
  return { newFilePath, newOriginalName };
}

// Registers material submission CRUD, presigned S3 upload, HLS transcoding, and deletion routes.
function registerSubmissionRoutes(router) {
  router.post('/presign-upload', authenticate, requirePermission('materials.submit'), async (req, res) => {
    const ext = String(req.body?.extension || '.mp4')
      .toLowerCase()
      .replaceAll(/[^.a-z0-9]/g, '');
    const contentType = String(req.body?.contentType || 'application/octet-stream');
    if (!isObjectStorageEnabled()) {
      return res.json({ mode: 'local', uploadUrl: null });
    }
    const key = `materials/${crypto.randomUUID()}${ext}`;
    const uploadUrl = signS3PresignedUrl({ method: 'PUT', key, expiresSeconds: 300, contentType });
    return res.json({ mode: 's3', key, uploadUrl });
  });

  router.post(
    '/submissions/:id/transcode-hls',
    authenticate,
    requirePermission('materials.submit'),
    async (req, res, next) => {
      const id = Number.parseInt(String(req.params.id || ''), 10);
      if (!Number.isFinite(id) || id < 1)
        return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID submission tidak valid.' } });
      try {
        const found = await pool
          .request()
          .input('id', sql.BigInt, id)
          .query(
            'SELECT submission_id, title, material_type, file_path FROM dbo.material_submissions WHERE submission_id=@id'
          );
        const sub = found.recordset[0];
        if (sub?.material_type !== 'video' || !sub.file_path) {
          return res
            .status(404)
            .json({ error: { code: 'VIDEO_NOT_FOUND', message: 'File video submission tidak ditemukan.' } });
        }
        const sourceFilePath = fileOnDisk(sub.file_path);
        if (!sourceFilePath)
          return res
            .status(404)
            .json({ error: { code: 'FILE_NOT_FOUND', message: 'File tidak ditemukan di penyimpanan.' } });
        const jobId = await createJob({
          ownerNpk: req.user.sub,
          ownerRole: req.user.role,
          type: 'video_hls_transcode',
          items: [{ submissionId: sub.submission_id, title: sub.title, sourceFilePath }],
        });
        return res.status(202).json({ ok: true, jobId, message: 'Proses konversi video HLS masuk antrean.' });
      } catch (error) {
        next(error);
      }
    }
  );
  router.get(
    '/reviewers',
    authenticate,
    requirePermission(
      'reviewers.view',
      'reviewers.manage',
      'materials.send_to_reviewer',
      'courses.create',
      'materials.submit'
    ),
    async (req, res, next) => {
      try {
        const isAdmin = req.user?.role === 'admin';
        const result = await pool.request()
          .query(`SELECT employee_npk,fullname,email,department,position,phone_number FROM dbo.employee_accounts
        WHERE role='reviewer' AND status='active' ORDER BY fullname`);
        const rows = Array.isArray(result?.recordset) ? result.recordset : [];
        const reviewers = isAdmin
          ? rows
          : rows.map(({ employee_npk, fullname, department, position }) => ({
              employee_npk,
              fullname,
              department,
              position,
            }));
        res.json({ reviewers });
      } catch (error) {
        next(error);
      }
    }
  );

  router.get('/trainers', authenticate, requirePermission('courses.assign_trainer'), async (_req, res, next) => {
    try {
      const result = await pool.request().query(`SELECT employee_npk,fullname FROM dbo.employee_accounts
        WHERE role='teacher' AND status='active' ORDER BY fullname`);
      res.json({ trainers: result.recordset });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/sessions/:sessionId/submissions',
    authenticate,
    requirePermission('materials.submit'),
    uploadLimiter,
    materialUpload.single('file'),
    async (req, res, next) => {
      const prepared = await prepareSubmissionRequest(req, res, next, req.params.sessionId);
      if (!prepared) return;
      const sessionId = { data: prepared.id };
      const { title, type, content, sortOrder, minReadMinutes } = prepared.data;
      const { extension } = prepared;

      if (type === 'video') {
        if (!req.file && !isYouTubeUrl(content)) {
          cleanFile(req.file);
          return res.status(400).json({
            error: {
              code: 'VIDEO_REQUIRED',
              message: 'Masukkan link YouTube HTTPS yang valid atau unggah file video.',
            },
          });
        }
        if (req.file && !typeExtensions.video.has(extension)) {
          cleanFile(req.file);
          return res.status(400).json({
            error: { code: 'INVALID_VIDEO_FILE', message: 'Format file video harus MP4, WebM, MOV, atau OGV.' },
          });
        }
      } else if (typeExtensions[type] && (!req.file || !typeExtensions[type].has(extension))) {
        cleanFile(req.file);
        return res
          .status(400)
          .json({ error: { code: 'FILE_REQUIRED', message: `Unggah file yang sesuai untuk materi ${type}.` } });
      }

      try {
        const access = await pool
          .request()
          .input('session', sql.BigInt, sessionId.data)
          .input('npk', sql.VarChar(50), req.user.sub)
          .input('isAdmin', sql.Bit, req.user.role === 'admin')
          .query(`SELECT s.session_id FROM dbo.course_sessions s JOIN dbo.courses c ON c.course_id=s.course_id
          WHERE s.session_id=@session AND (@isAdmin=1 OR c.created_by=@npk OR c.assigned_trainer_npk=@npk)`);
        if (!access.recordset.length) {
          cleanFile(req.file);
          return res
            .status(404)
            .json({ error: { code: 'SESSION_NOT_FOUND', message: 'Sesi tidak ditemukan atau tidak dapat diakses.' } });
        }
        const result = await pool
          .request()
          .input('session', sql.BigInt, sessionId.data)
          .input('title', sql.NVarChar(200), title)
          .input('type', sql.VarChar(20), type)
          .input('content', sql.NVarChar(sql.MAX), content || null)
          .input('filePath', sql.NVarChar(500), req.file?.filename || null)
          .input('originalName', sql.NVarChar(255), req.file?.originalname || null)
          .input('sortOrder', sql.Int, sortOrder)
          .input('minRead', sql.Int, minReadMinutes)
          .input('submitter', sql.VarChar(50), req.user.sub)
          .query(`INSERT INTO dbo.material_submissions(session_id,title,material_type,content,file_path,original_file_name,min_read_minutes,sort_order,submitted_by,status)
          OUTPUT INSERTED.submission_id,INSERTED.title,INSERTED.material_type,INSERTED.min_read_minutes,INSERTED.status,INSERTED.created_at
          VALUES(@session,@title,@type,@content,@filePath,@originalName,@minRead,@sortOrder,@submitter,'pending_admin')`);
        const createdSub = result.recordset[0];
        if (type === 'video' && req.file?.path && env.HLS_ENABLED === 'true') {
          void createJob({
            ownerNpk: req.user.sub,
            ownerRole: req.user.role,
            type: 'video_hls_transcode',
            items: [{ submissionId: createdSub.submission_id, title, sourceFilePath: req.file.path }],
          }).catch(() => {});
        }
        res.status(201).json({ submission: createdSub, message: 'Materi dikirim untuk persetujuan Admin.' });
      } catch (error) {
        cleanFile(req.file);
        next(error);
      }
    }
  );

  router.get(
    '/submissions',
    authenticate,
    requirePermission('materials.view', 'materials.review'),
    async (req, res, next) => {
      try {
        const result = await pool
          .request()
          .input('isAdmin', sql.Bit, req.user.role === 'admin' ? 1 : 0)
          .input('isReviewer', sql.Bit, req.user.role === 'reviewer' ? 1 : 0)
          .input('npk', sql.VarChar(50), req.user.sub)
          .query(`SELECT ms.submission_id,ms.title,ms.material_type,ISNULL(ms.min_read_minutes, 1) AS min_read_minutes,ms.content,ms.original_file_name,
            ms.status,ms.submitted_by,COALESCE(submitter.fullname, ms.submitter_name, ms.submitted_by) AS submitter_name,ms.reviewer_npk,COALESCE(reviewer.fullname, ms.reviewer_name, ms.reviewer_npk) AS reviewer_name,
            ms.reviewer_comment,ms.admin_comment,ms.created_at,c.course_id,c.course_code,c.title AS course_title,
            s.session_id,s.title AS session_title,ms.published_material_id
          FROM dbo.material_submissions ms
          JOIN dbo.course_sessions s ON s.session_id=ms.session_id JOIN dbo.courses c ON c.course_id=s.course_id
          LEFT JOIN dbo.employee_accounts submitter ON submitter.employee_npk=ms.submitted_by
          LEFT JOIN dbo.employee_accounts reviewer ON reviewer.employee_npk=ms.reviewer_npk
          WHERE (@isAdmin=1 OR ms.submitted_by=@npk OR (@isReviewer=1 AND (ms.reviewer_npk=@npk OR ms.status='pending_review')))
          ORDER BY ms.created_at DESC`);
        const records = Array.isArray(result?.recordset) ? result.recordset : [];
        const page = paginateCollection(
          req,
          records.map((item) => ({
            ...item,
            course_public_id: item.course_id ? encodePublicId('course', item.course_id) : null,
          }))
        );
        res.json({ submissions: page.data || [], ...(page.pagination ? { pagination: page.pagination } : {}) });
      } catch (error) {
        next(error);
      }
    }
  );

  router.get(
    '/submissions/:id',
    authenticate,
    requirePermission('materials.view', 'materials.review'),
    async (req, res, next) => {
      const id = z.coerce.number().int().positive().safeParse(req.params.id);
      if (!id.success) {
        return res
          .status(400)
          .json({ error: { code: 'INVALID_SUBMISSION_ID', message: 'ID submission tidak valid.' } });
      }
      try {
        const result = await pool
          .request()
          .input('id', sql.BigInt, id.data)
          .input('isAdmin', sql.Bit, req.user.role === 'admin' ? 1 : 0)
          .input('isReviewer', sql.Bit, req.user.role === 'reviewer' ? 1 : 0)
          .input('npk', sql.VarChar(50), req.user.sub)
          .query(`SELECT TOP 1 ms.submission_id,ms.title,ms.material_type,ISNULL(ms.min_read_minutes, 1) AS min_read_minutes,ms.content,ms.file_path,
            ms.original_file_name,ms.status,ms.submitted_by,COALESCE(submitter.fullname, ms.submitter_name, ms.submitted_by) AS submitter_name,
            ms.reviewer_npk,COALESCE(reviewer.fullname, ms.reviewer_name, ms.reviewer_npk) AS reviewer_name,ms.reviewer_comment,ms.admin_comment,
            ms.created_at,ms.updated_at,c.course_id,c.course_code,c.title AS course_title,
            s.session_id,s.title AS session_title,ms.published_material_id
          FROM dbo.material_submissions ms
          JOIN dbo.course_sessions s ON s.session_id=ms.session_id JOIN dbo.courses c ON c.course_id=s.course_id
          LEFT JOIN dbo.employee_accounts submitter ON submitter.employee_npk=ms.submitted_by
          LEFT JOIN dbo.employee_accounts reviewer ON reviewer.employee_npk=ms.reviewer_npk
          WHERE ms.submission_id=@id
            AND (@isAdmin=1 OR ms.submitted_by=@npk OR (@isReviewer=1 AND (ms.reviewer_npk=@npk OR ms.status='pending_review')))`);
        if (!result.recordset.length) {
          return res.status(404).json({
            error: { code: 'SUBMISSION_NOT_FOUND', message: 'Submission tidak ditemukan atau tidak dapat diakses.' },
          });
        }
        const submission = result.recordset[0];
        submission.fileUrl = submission.file_path
          ? `/material-workflow/submissions/${submission.submission_id}/file`
          : null;
        return res.json({ submission });
      } catch (error) {
        return next(error);
      }
    }
  );

  router.post(
    '/submissions/:id/admin-reject',
    authenticate,
    requirePermission('materials.send_to_reviewer'),
    async (req, res, next) => {
      const id = z.coerce.number().int().positive().safeParse(req.params.id);
      const input = z
        .object({ comment: z.string().trim().min(3, 'Alasan penolakan minimal 3 karakter.').max(2000) })
        .safeParse(req.body);
      if (!id.success || !input.success) {
        const message = input.error?.issues?.[0]?.message || 'Alasan penolakan tidak valid.';
        return res.status(400).json({ error: { code: 'INVALID_INPUT', message } });
      }
      try {
        const result = await pool
          .request()
          .input('id', sql.BigInt, id.data)
          .input('actor', sql.VarChar(50), String(req.user?.sub || ''))
          .input('isAdmin', sql.Bit, req.user?.role === 'admin' ? 1 : 0)
          .input('comment', sql.NVarChar(2000), input.data.comment).query(`
          UPDATE ms SET ms.status = 'rejected', ms.admin_comment = @comment, ms.updated_at = SYSUTCDATETIME()
          FROM dbo.material_submissions ms
          JOIN dbo.course_sessions s ON s.session_id = ms.session_id JOIN dbo.courses c ON c.course_id = s.course_id
          WHERE ms.submission_id = @id AND ms.status = 'pending_admin'
            AND (@isAdmin = 1 OR c.created_by = @actor OR c.assigned_trainer_npk = @actor);
          SELECT @@ROWCOUNT AS affected;
        `);
        if (!result.recordset[0]?.affected) {
          return res.status(409).json({
            error: {
              code: 'NOT_PENDING_ADMIN',
              message: 'Materi tidak berstatus menunggu persetujuan Admin atau sudah diproses.',
            },
          });
        }
        res.json({
          updated: true,
          status: 'rejected',
          message: 'Materi berhasil ditolak dan dikembalikan untuk perbaikan.',
        });
      } catch (error) {
        next(error);
      }
    }
  );

  router.put(
    '/submissions/:id',
    authenticate,
    requirePermission('materials.submit'),
    uploadLimiter,
    materialUpload.single('file'),
    async (req, res, next) => {
      const prepared = await prepareSubmissionRequest(req, res, next, req.params.id);
      if (!prepared) return;
      const id = { data: prepared.id };
      const { title, type, content, sortOrder, minReadMinutes } = prepared.data;
      const { extension } = prepared;

      try {
        const existingResult = await pool.request().input('id', sql.BigInt, id.data)
          .query(`SELECT ms.submission_id, ms.session_id, ms.title, ms.material_type, ms.content, ms.file_path, ms.original_file_name, ms.status, ms.submitted_by
                FROM dbo.material_submissions ms WHERE ms.submission_id = @id`);
        const existing = existingResult.recordset[0];
        if (!existing) {
          cleanFile(req.file);
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Materi tidak ditemukan.' } });
        }

        const editDecision = getSubmissionEditDecision({
          userRole: req.user.role,
          isSubmitter: existing.submitted_by === req.user.sub,
          status: existing.status,
        });
        if (!editDecision.allowed) {
          const messages = {
            FORBIDDEN: 'Hanya pengaju materi yang dapat mengubah pengajuan ini.',
            CANNOT_EDIT_PENDING_APPROVAL: 'Materi sedang menunggu persetujuan Admin dan tidak dapat diedit saat ini.',
            CANNOT_EDIT_IN_REVIEW:
              req.user.role === 'admin'
                ? 'Materi sudah dikirim ke Reviewer dan tidak dapat diedit sebelum ada keputusan dari Reviewer.'
                : 'Materi sedang direview oleh Reviewer dan terkunci.',
            CANNOT_EDIT_FINAL: 'Materi yang sudah disetujui atau dipublikasikan tidak dapat diedit.',
            INVALID_STATUS: 'Status pengajuan tidak dapat diedit.',
          };
          cleanFile(req.file);
          return res.status(403).json({ error: { code: editDecision.code, message: messages[editDecision.code] } });
        }

        const attachment = resolveUpdatedSubmissionAttachment({
          reqFile: req.file,
          existing,
          type,
          content,
          extension,
        });
        if (attachment.error) {
          cleanFile(req.file);
          return res.status(400).json({ error: attachment.error });
        }
        const { newFilePath, newOriginalName } = attachment;

        await pool
          .request()
          .input('id', sql.BigInt, id.data)
          .query(
            `UPDATE dbo.material_review_links SET revoked_at = SYSUTCDATETIME() WHERE submission_id = @id AND revoked_at IS NULL`
          );

        const updateResult = await pool
          .request()
          .input('id', sql.BigInt, id.data)
          .input('title', sql.NVarChar(200), title)
          .input('type', sql.VarChar(20), type)
          .input('content', sql.NVarChar(sql.MAX), content || null)
          .input('filePath', sql.NVarChar(500), newFilePath)
          .input('originalName', sql.NVarChar(255), newOriginalName)
          .input('sortOrder', sql.Int, sortOrder)
          .input('minRead', sql.Int, minReadMinutes).query(`
          UPDATE dbo.material_submissions
          SET title = @title, material_type = @type, content = @content, file_path = @filePath,
              original_file_name = @originalName, min_read_minutes = @minRead, sort_order = @sortOrder,
              status = 'pending_admin', reviewer_npk = NULL, updated_at = SYSUTCDATETIME()
          OUTPUT INSERTED.submission_id, INSERTED.title, INSERTED.material_type, INSERTED.status, INSERTED.updated_at
          WHERE submission_id = @id;
        `);
        res.json({
          submission: updateResult.recordset[0],
          message: 'Materi berhasil diperbarui dan dikirim ulang untuk persetujuan Admin.',
        });
      } catch (error) {
        cleanFile(req.file);
        next(error);
      }
    }
  );

  router.get(
    '/submissions/:id/file',
    authenticate,
    requirePermission('materials.view', 'materials.review'),
    async (req, res, next) => {
      const id = z.coerce.number().int().positive().safeParse(req.params.id);
      if (!id.success)
        return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID materi tidak valid.' } });
      try {
        const result = await pool
          .request()
          .input('id', sql.BigInt, id.data)
          .input('npk', sql.VarChar(50), req.user.sub)
          .input('isAdmin', sql.Bit, req.user.role === 'admin' ? 1 : 0)
          .input('isReviewer', sql.Bit, req.user.role === 'reviewer' ? 1 : 0)
          .query(`SELECT ms.file_path FROM dbo.material_submissions ms WHERE ms.submission_id=@id
          AND (@isAdmin=1 OR ms.submitted_by=@npk OR (@isReviewer=1 AND (ms.reviewer_npk=@npk OR ms.status='pending_review')))`);
        if (!result.recordset[0])
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'File materi tidak ditemukan.' } });
        return sendStoredFile(res, result.recordset[0]);
      } catch (error) {
        next(error);
      }
    }
  );

  router.delete('/submissions/:id', authenticate, requirePermission('materials.delete'), async (req, res, next) => {
    const id = z.coerce.number().int().positive().safeParse(req.params.id);
    if (!id.success)
      return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID pengajuan tidak valid.' } });
    try {
      const findQuery = await pool
        .request()
        .input('id', sql.BigInt, id.data)
        .query(
          `SELECT submission_id, title, status, submitted_by, file_path, published_material_id FROM dbo.material_submissions WHERE submission_id = @id`
        );
      const item = findQuery.recordset[0];
      if (!item)
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Pengajuan materi tidak ditemukan.' } });
      if (req.user.role !== 'admin' && item.submitted_by !== req.user.sub) {
        return res
          .status(403)
          .json({ error: { code: 'FORBIDDEN', message: 'Anda tidak memiliki hak untuk menghapus pengajuan ini.' } });
      }

      const transaction = new sql.Transaction(pool);
      await transaction.begin();
      try {
        await new sql.Request(transaction)
          .input('id', sql.BigInt, id.data)
          .query(`DELETE FROM dbo.material_review_links WHERE submission_id = @id`);
        if (item.published_material_id) {
          await new sql.Request(transaction)
            .input('matId', sql.BigInt, item.published_material_id)
            .query(`DELETE FROM dbo.course_materials WHERE material_id = @matId`);
        }
        await new sql.Request(transaction)
          .input('id', sql.BigInt, id.data)
          .query(`DELETE FROM dbo.material_submissions WHERE submission_id = @id`);
        await transaction.commit();
      } catch (err) {
        if (transaction._aborted !== true) await transaction.rollback().catch(() => {});
        throw err;
      }

      const local = item.file_path ? fileOnDisk(item.file_path) : null;
      if (local) fs.promises.unlink(local).catch(() => {});
      if (item.published_material_id) await deleteStudentMaterial(item.published_material_id);
      res.json({ success: true, message: 'Pengajuan materi berhasil dihapus.' });
    } catch (error) {
      next(error);
    }
  });
}

module.exports = { registerSubmissionRoutes };
