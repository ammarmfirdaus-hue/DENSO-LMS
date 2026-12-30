const fs = require('node:fs');
const { z } = require('zod');
const { sql, pool } = require('../../config/database');
const { authenticate, allowRoles, requirePermission, requestHasPermission } = require('../../middleware/auth');
const { paginateCollection } = require('../../middleware/pagination');
const { syncStudentNow, deleteStudentMaterial } = require('../../services/student-sync');
const { studentHasCourseAccess } = require('../../services/student-auth');
const { fileOnDisk, sendStoredFile } = require('./helpers');

async function canUserAccessPublishedFile(req, material) {
  if (req.user.role === 'student') {
    const isShadowTeacher = req.user.mode === 'teacher_student' && req.user.source_role === 'teacher';
    const studentAccountType = isShadowTeacher ? 'teacher_shadow' : 'student';
    if ((material.review_status || 'draft') !== 'published')
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'File materi tidak tersedia.' };
    const enrolled = await studentHasCourseAccess(
      Number(req.user.student_id),
      material.course_code,
      studentAccountType
    );
    return enrolled
      ? { ok: true }
      : { ok: false, status: 404, code: 'NOT_FOUND', message: 'File materi tidak tersedia.' };
  }
  if (req.user.role === 'teacher') {
    const actor = String(req.user.sub || '');
    const ownsCourse =
      String(material.created_by || '') === actor || String(material.assigned_trainer_npk || '') === actor;
    if (!ownsCourse && (material.review_status || 'draft') !== 'published') {
      return {
        ok: false,
        status: 403,
        code: 'FORBIDDEN',
        message: 'Anda tidak berhak mengakses file materi draf course lain.',
      };
    }
    return { ok: true };
  }
  if (['admin', 'reviewer'].includes(req.user.role)) return { ok: true };
  return { ok: false, status: 404, code: 'NOT_FOUND', message: 'File materi tidak tersedia.' };
}

// Registers final published material listing, publication from submission, deletion, and file download routes.
function registerPublishedRoutes(router) {
  router.post(
    '/submissions/:id/publish',
    authenticate,
    requirePermission('materials.publish'),
    async (req, res, next) => {
      const id = z.coerce.number().int().positive().safeParse(req.params.id);
      if (!id.success)
        return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID materi tidak valid.' } });
      const transaction = new sql.Transaction(pool);
      try {
        await transaction.begin();
        const loaded = await new sql.Request(transaction).input('id', sql.BigInt, id.data)
          .query(`SELECT session_id,title,material_type,ISNULL(min_read_minutes, 1) AS min_read_minutes,content,file_path,sort_order FROM dbo.material_submissions WITH (UPDLOCK,ROWLOCK)
          WHERE submission_id=@id AND status='approved'`);
        const item = loaded.recordset[0];
        if (!item) {
          await transaction.rollback();
          return res.status(409).json({
            error: {
              code: 'NOT_APPROVED',
              message: 'Materi hanya dapat dipublikasikan setelah reviewer menyetujuinya.',
            },
          });
        }
        const created = await new sql.Request(transaction)
          .input('session', sql.BigInt, item.session_id)
          .input('title', sql.NVarChar(200), item.title)
          .input('type', sql.VarChar(20), item.material_type)
          .input('minRead', sql.Int, Number(item.min_read_minutes ?? 1))
          .input('content', sql.NVarChar(sql.MAX), item.content)
          .input('filePath', sql.NVarChar(500), item.file_path)
          .input('order', sql.Int, item.sort_order)
          .query(`INSERT INTO dbo.course_materials(session_id,title,material_type,min_read_minutes,content,file_path,sort_order)
          OUTPUT INSERTED.material_id VALUES(@session,@title,@type,@minRead,@content,@filePath,@order)`);
        const materialId = created.recordset[0].material_id;
        await new sql.Request(transaction)
          .input('id', sql.BigInt, id.data)
          .input('material', sql.BigInt, materialId)
          .query(
            `UPDATE dbo.material_submissions SET status='published',published_material_id=@material,updated_at=SYSUTCDATETIME() WHERE submission_id=@id`
          );
        await transaction.commit();
        let synced = false;
        try {
          synced = await syncStudentNow();
        } catch (syncError) {
          console.error('Material published; student sync will retry:', syncError.message);
        }
        res.json({
          published: true,
          materialId,
          synced,
          message: synced
            ? 'Materi dipublikasikan dan langsung disinkronkan ke database student.'
            : 'Materi dipublikasikan. Sinkronisasi student akan berjalan berkala jika diaktifkan.',
        });
      } catch (error) {
        if (transaction._aborted !== true) await transaction.rollback().catch(() => {});
        next(error);
      }
    }
  );

  router.get(
    '/published',
    authenticate,
    requirePermission('materials.view', 'courses.view'),
    async (req, res, next) => {
      try {
        const result = await pool.request().query(`
        SELECT m.material_id, m.session_id, m.title, m.material_type, ISNULL(m.min_read_minutes, 1) AS min_read_minutes,
          m.content, m.file_path, m.sort_order, m.created_at, ms.submission_id,
          COALESCE(m.original_file_name, ms.original_file_name) AS original_file_name,
          ms.submitted_by, submitter.fullname AS submitter_name, c.course_id, c.course_code, c.title AS course_title,
          c.assigned_trainer_npk, c.created_by AS course_created_by, s.title AS session_title
        FROM dbo.course_materials m
        JOIN dbo.course_sessions s ON s.session_id = m.session_id JOIN dbo.courses c ON c.course_id = s.course_id
        LEFT JOIN dbo.material_submissions ms ON ms.published_material_id = m.material_id AND ms.status = 'published'
        LEFT JOIN dbo.employee_accounts submitter ON submitter.employee_npk = ms.submitted_by
        ORDER BY m.created_at DESC, m.material_id DESC
      `);
        const materials = result.recordset.map((item) => ({
          ...item,
          fileUrl: item.file_path ? `/material-workflow/published/${item.material_id}/file` : null,
          canDelete:
            req.user.role === 'admin' ||
            item.submitted_by === req.user.sub ||
            item.assigned_trainer_npk === req.user.sub ||
            item.course_created_by === req.user.sub,
        }));
        const page = paginateCollection(req, materials);
        res.json({ materials: page.data, ...(page.pagination ? { pagination: page.pagination } : {}) });
      } catch (error) {
        next(error);
      }
    }
  );

  router.delete(
    '/published/:materialId',
    authenticate,
    requirePermission('materials.delete'),
    async (req, res, next) => {
      const materialId = z.coerce.number().int().positive().safeParse(req.params.materialId);
      if (!materialId.success)
        return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID materi tidak valid.' } });
      try {
        const findQuery = await pool.request().input('id', sql.BigInt, materialId.data).query(`
        SELECT m.material_id, m.title, m.file_path, ms.submission_id, ms.file_path AS sub_file_path,
               ms.submitted_by, c.assigned_trainer_npk, c.created_by AS course_created_by
        FROM dbo.course_materials m
        JOIN dbo.course_sessions s ON s.session_id = m.session_id JOIN dbo.courses c ON c.course_id = s.course_id
        LEFT JOIN dbo.material_submissions ms ON ms.published_material_id = m.material_id AND ms.status = 'published'
        WHERE m.material_id = @id
      `);
        const item = findQuery.recordset[0];
        if (!item) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Materi tidak ditemukan.' } });

        const canDelete =
          req.user.role === 'admin' ||
          item.submitted_by === req.user.sub ||
          item.assigned_trainer_npk === req.user.sub ||
          item.course_created_by === req.user.sub;
        if (!canDelete) {
          return res.status(403).json({
            error: {
              code: 'FORBIDDEN',
              message: 'Hanya Admin atau pengajar pembuat materi yang berhak menghapus materi final ini.',
            },
          });
        }

        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        try {
          await new sql.Request(transaction)
            .input('matId', sql.BigInt, materialId.data)
            .query(
              `DELETE FROM dbo.material_review_links WHERE submission_id IN (SELECT submission_id FROM dbo.material_submissions WHERE published_material_id = @matId)`
            );
          await new sql.Request(transaction)
            .input('matId', sql.BigInt, materialId.data)
            .query(`DELETE FROM dbo.material_submissions WHERE published_material_id = @matId`);
          await new sql.Request(transaction)
            .input('matId', sql.BigInt, materialId.data)
            .query(`DELETE FROM dbo.course_materials WHERE material_id = @matId`);
          await transaction.commit();
        } catch (txErr) {
          if (transaction._aborted !== true) await transaction.rollback().catch(() => {});
          throw txErr;
        }

        const filePathToDelete = item.file_path || item.sub_file_path;
        const local = filePathToDelete ? fileOnDisk(filePathToDelete) : null;
        if (local) fs.promises.unlink(local).catch(() => {});
        await deleteStudentMaterial(materialId.data);

        pool
          .request()
          .input('npk', sql.VarChar(50), req.user.sub)
          .input('type', sql.VarChar(50), 'DELETE_FINAL_MATERIAL')
          .input(
            'desc',
            sql.NVarChar(500),
            `Materi final "${item.title}" (ID: ${materialId.data}) dihapus oleh ${req.user.sub}`
          )
          .query(`INSERT INTO dbo.activity_logs(employee_npk, activity_type, description) VALUES(@npk, @type, @desc)`)
          .catch(() => {});

        res.json({ success: true, message: 'Materi final berhasil dihapus dari LMS dan student.' });
      } catch (error) {
        next(error);
      }
    }
  );

  router.get(
    '/published/:materialId/file',
    authenticate,
    allowRoles('student', 'admin', 'teacher', 'reviewer'),
    async (req, res, next) => {
      const materialId = z.coerce.number().int().positive().safeParse(req.params.materialId);
      if (!materialId.success)
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Materi tidak ditemukan.' } });
      try {
        if (
          req.user.role !== 'student' &&
          !(await requestHasPermission(req, 'materials.view', 'courses.view', 'materials.review'))
        ) {
          return res.status(403).json({
            error: {
              code: 'FORBIDDEN',
              message: 'Peran akun Anda tidak memiliki hak akses untuk melihat file materi.',
            },
          });
        }
        const result = await pool.request().input('id', sql.BigInt, materialId.data)
          .query(`SELECT m.file_path,c.course_code,c.created_by,c.assigned_trainer_npk,c.review_status
          FROM dbo.course_materials m
          JOIN dbo.course_sessions s ON s.session_id=m.session_id JOIN dbo.courses c ON c.course_id=s.course_id
          WHERE m.material_id=@id`);
        const material = result.recordset[0];
        if (!material)
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'File materi tidak tersedia.' } });
        const access = await canUserAccessPublishedFile(req, material);
        if (!access.ok)
          return res.status(access.status).json({ error: { code: access.code, message: access.message } });
        return sendStoredFile(res, material);
      } catch (error) {
        next(error);
      }
    }
  );
}

module.exports = { registerPublishedRoutes };
