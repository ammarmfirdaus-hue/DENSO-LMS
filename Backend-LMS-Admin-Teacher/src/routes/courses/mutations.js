const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { z } = require('zod');
const { sql, pool } = require('../../config/database');
const { requirePermission, requestHasPermission } = require('../../middleware/auth');
const { courseCoverUpload } = require('../../middleware/forum-upload');
const { uploadLimiter } = require('../../middleware/rate-limit');
const { parseImageBuffer } = require('../../services/media/forum-image');
const { convertImageBufferToWebP } = require('../../services/media/image-converter');
const { syncStudentNow } = require('../../services/student-sync');
const { encodePublicId } = require('../../utils/public-route-id');
const { enrollCourseAudience } = require('../../services/course-enrollments');
const { deleteCoursePermanently } = require('../../services/course-delete');
const {
  courseUploadDir,
  THUMBNAIL_PATH_PREFIX,
  courseInput,
  parseCourseRouteId,
  resolveStoredThumbnailPath,
  saveCourseTargetStudents,
  saveCoursePrerequisites,
  resolveDepartmentIdByName,
  courseAccess,
  getCourseEditLock,
  sendCoursePublishedLock,
} = require('./helpers');
const { upsertCourseQuizInline } = require('./overview');

const COURSE_NOT_FOUND_MSG = 'Kursus tidak ditemukan.';

async function resolveEffectiveTrainer(req, trainerNpk) {
  const isTeacher = req.user.role === 'teacher';
  const effectiveTrainerNpk = isTeacher && !trainerNpk ? req.user.sub : trainerNpk || null;
  if (trainerNpk && !(await requestHasPermission(req, 'courses.assign_trainer'))) {
    if (!(isTeacher && trainerNpk === req.user.sub)) {
      return {
        error: { status: 403, code: 'FORBIDDEN', message: 'Peran Anda tidak memiliki hak untuk menugaskan trainer.' },
      };
    }
  }
  if (effectiveTrainerNpk) {
    const trainer = await pool
      .request()
      .input('npk', sql.VarChar(50), effectiveTrainerNpk)
      .query(
        `SELECT 1 AS valid FROM dbo.employee_accounts WHERE employee_npk=@npk AND role='teacher' AND status='active'`
      );
    if (!trainer.recordset.length) {
      return { error: { status: 400, code: 'INVALID_TRAINER', message: 'Pilih akun trainer aktif.' } };
    }
  }
  return { effectiveTrainerNpk };
}

async function resolveActiveReviewer(publishMode, reviewerEmail) {
  if (publishMode !== 'submit_review' || !reviewerEmail) return { reviewerRow: null };
  const revRes = await pool
    .request()
    .input('email', sql.NVarChar(254), reviewerEmail)
    .query(
      `SELECT employee_npk, fullname, email FROM dbo.employee_accounts WHERE email=@email AND role='reviewer' AND status='active'`
    );
  const reviewerRow = revRes.recordset[0] || null;
  if (!reviewerRow) {
    return {
      error: {
        status: 400,
        code: 'INVALID_REVIEWER',
        message: 'Akun reviewer aktif dengan email tersebut tidak ditemukan.',
      },
    };
  }
  return { reviewerRow };
}

async function syncCreatedCoursePrerequisites(courseId, prerequisiteCourseIds) {
  if (!Array.isArray(prerequisiteCourseIds) || !prerequisiteCourseIds.length) return [];
  return saveCoursePrerequisites(courseId, prerequisiteCourseIds);
}

// Registers authenticated course create, update, cover, trainer, and delete routes.
function registerMutationRoutes(router) {
  router.post('/', requirePermission('courses.create'), async (req, res, next) => {
    const parsed = courseInput.safeParse(req.body);
    if (!parsed.success) {
      const issue = parsed.error.issues?.[0];
      const fieldName = issue?.path?.join('.') || '';
      const detailMsg = fieldName
        ? `Periksa bagian "${fieldName}": ${issue.message}`
        : 'Periksa kode, judul, deskripsi, kategori, dan pengaturan enrollment course.';
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: detailMsg } });
    }
    try {
      const {
        courseCode,
        title,
        description,
        category,
        targetDivision,
        trainerNpk,
        enrollmentScope,
        targetStudentNpks,
        validityDays,
        prerequisiteCourseIds,
        recertifyCourseId,
        publishMode,
        reviewerEmail,
        reviewComment,
        quiz,
      } = parsed.data;
      const effectiveTargetDivision = category === 'Wajib' ? targetDivision : null;
      const targetDepartmentId = await resolveDepartmentIdByName(effectiveTargetDivision);
      if (publishMode === 'publish_now' && req.user.role !== 'admin') {
        return res.status(403).json({
          error: {
            code: 'ADMIN_ONLY_DIRECT_PUBLISH',
            message:
              'Hanya Admin yang dapat langsung mempublikasikan course tanpa persetujuan Reviewer. Pilih Draft atau Ajukan ke Reviewer.',
          },
        });
      }
      const trainerCtx = await resolveEffectiveTrainer(req, trainerNpk);
      if (trainerCtx.error)
        return res
          .status(trainerCtx.error.status)
          .json({ error: { code: trainerCtx.error.code, message: trainerCtx.error.message } });
      const reviewerCtx = await resolveActiveReviewer(publishMode, reviewerEmail);
      if (reviewerCtx.error)
        return res
          .status(reviewerCtx.error.status)
          .json({ error: { code: reviewerCtx.error.code, message: reviewerCtx.error.message } });

      const statusByMode = { publish_now: 'published', submit_review: 'pending_review' };
      const initialReviewStatus = statusByMode[publishMode] || 'draft';

      const result = await pool
        .request()
        .input('code', sql.VarChar(30), courseCode)
        .input('title', sql.NVarChar(200), title)
        .input('description', sql.NVarChar(4000), description)
        .input('category', sql.VarChar(20), category)
        .input('scope', sql.VarChar(20), enrollmentScope)
        .input('reviewStatus', sql.VarChar(30), initialReviewStatus)
        .input('reviewerNpk', sql.VarChar(50), reviewerCtx.reviewerRow ? reviewerCtx.reviewerRow.employee_npk : null)
        .input('adminComment', sql.NVarChar(1000), reviewComment || null)
        .input('isPublishedNow', sql.Bit, publishMode === 'publish_now' ? 1 : 0)
        .input('targetDivision', sql.NVarChar(120), effectiveTargetDivision)
        .input('targetDepartmentId', sql.Int, targetDepartmentId)
        .input('creator', sql.VarChar(50), req.user.sub)
        .input('trainer', sql.VarChar(50), trainerCtx.effectiveTrainerNpk)
        .input('validityDays', sql.Int, validityDays || null)
        .input('recertCourseId', sql.BigInt, recertifyCourseId || null).query(`INSERT INTO dbo.courses(
                  course_code,title,description,category,target_division,target_department_id,enrollment_scope,review_status,reviewer_npk,admin_comment,
                  published_at,published_by,status,created_by,updated_by,assigned_trainer_npk,
                  validity_days,recertify_course_id
                )
                OUTPUT INSERTED.course_id, INSERTED.course_code, INSERTED.title, INSERTED.category, INSERTED.target_division, INSERTED.target_department_id, INSERTED.enrollment_scope, INSERTED.review_status, INSERTED.thumbnail_path,
                       INSERTED.validity_days, INSERTED.recertify_course_id
                VALUES(
                  @code,@title,@description,@category,@targetDivision,@targetDepartmentId,@scope,@reviewStatus,@reviewerNpk,@adminComment,
                  CASE WHEN @isPublishedNow=1 THEN SYSUTCDATETIME() ELSE NULL END,
                  CASE WHEN @isPublishedNow=1 THEN @creator ELSE NULL END,
                  'active',@creator,@creator,@trainer,
                  @validityDays,@recertCourseId
                );
                INSERT INTO dbo.activity_logs(employee_npk,activity_type,description)
                VALUES(@creator,'course_created',CONCAT(N'Membuat course ',@code,N' (',@reviewStatus,N')'));`);
      async function applyPostCreateCourseEffects({
        created,
        description,
        category,
        enrollmentScope,
        targetStudentNpks,
        publishMode,
        quiz,
        actorNpk,
      }) {
        if (enrollmentScope === 'specific' && targetStudentNpks.length) {
          await saveCourseTargetStudents(created.course_id, targetStudentNpks, actorNpk);
        }
        if (quiz) {
          await upsertCourseQuizInline({ ...created, description, category }, quiz, actorNpk);
        }
        if (publishMode !== 'publish_now') return { synced: false, enrolled: 0 };
        const synced = await syncStudentNow().catch(() => false);
        const enrolledRes = await enrollCourseAudience({
          courseCode: created.course_code,
          scope: enrollmentScope,
          studentNpks: targetStudentNpks,
        }).catch(() => ({ enrolled: 0 }));
        return { synced, enrolled: enrolledRes.enrolled };
      }
      const created = result.recordset[0];
      created.prerequisite_course_ids = await syncCreatedCoursePrerequisites(created.course_id, prerequisiteCourseIds);
      const { synced, enrolled } = await applyPostCreateCourseEffects({
        created,
        description,
        category,
        enrollmentScope,
        targetStudentNpks,
        publishMode,
        quiz,
        actorNpk: req.user.sub,
      });
      res.status(201).json({
        course: { ...created, public_id: encodePublicId('course', created.course_id) },
        publishMode,
        synced,
        enrolled,
      });
    } catch (error) {
      if (error.number === 2627 || error.number === 2601) error.status = 409;
      next(error);
    }
  });

  router.put('/:id', requirePermission('courses.create'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    const input = z
      .object({
        title: z.string().trim().min(2).max(200),
        description: z.string().trim().max(4000).default(''),
        category: z.enum(['Wajib', 'Pilihan', 'Opsional']).transform((val) => (val === 'Opsional' ? 'Pilihan' : val)),
        targetDivision: z
          .string()
          .trim()
          .max(120)
          .nullable()
          .optional()
          .default(null)
          .transform((val) => (val && val.length > 0 ? val : null)),
        enrollmentScope: z.enum(['all', 'specific']).default('all'),
        targetStudentNpks: z.array(z.string().trim().min(1).max(50)).max(1000).optional().default([]),
        validityDays: z.coerce.number().int().min(1).max(3650).nullable().optional().default(null),
        prerequisiteCourseIds: z.array(z.coerce.number().int().positive()).max(50).nullable().optional().default(null),
        recertifyCourseId: z.coerce.number().int().positive().nullable().optional().default(null),
      })
      .safeParse(req.body);
    if (!id.success || !input.success)
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Data pembaruan course tidak valid.' } });
    try {
      if (!(await courseAccess(id.data, req.user)))
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
      const lock = await getCourseEditLock(id.data);
      if (lock) return sendCoursePublishedLock(res, lock);
      const {
        title,
        description,
        category,
        targetDivision,
        enrollmentScope,
        targetStudentNpks,
        validityDays,
        prerequisiteCourseIds,
        recertifyCourseId,
      } = input.data;
      const effectiveTargetDivision = category === 'Wajib' ? targetDivision : null;
      const targetDepartmentId = await resolveDepartmentIdByName(effectiveTargetDivision);
      const updated = await pool
        .request()
        .input('id', sql.BigInt, id.data)
        .input('title', sql.NVarChar(200), title)
        .input('description', sql.NVarChar(4000), description)
        .input('category', sql.VarChar(20), category)
        .input('targetDivision', sql.NVarChar(120), effectiveTargetDivision)
        .input('targetDepartmentId', sql.Int, targetDepartmentId)
        .input('scope', sql.VarChar(20), enrollmentScope)
        .input('updater', sql.VarChar(50), req.user.sub)
        .input('validityDays', sql.Int, validityDays || null)
        .input('recertCourseId', sql.BigInt, recertifyCourseId || null)
        .query(`UPDATE dbo.courses SET title=@title,description=@description,category=@category,target_division=@targetDivision,target_department_id=@targetDepartmentId,enrollment_scope=@scope,
          validity_days=@validityDays,recertify_course_id=@recertCourseId,
          updated_by=@updater,updated_at=SYSUTCDATETIME()
          OUTPUT INSERTED.course_id,INSERTED.course_code,INSERTED.review_status,INSERTED.target_department_id,INSERTED.validity_days,INSERTED.recertify_course_id
          WHERE course_id=@id`);
      const course = updated.recordset[0];
      if (!course) return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
      if (prerequisiteCourseIds !== null) {
        course.prerequisite_course_ids = await saveCoursePrerequisites(id.data, prerequisiteCourseIds);
      }
      if (enrollmentScope === 'specific') {
        await saveCourseTargetStudents(id.data, targetStudentNpks, req.user.sub);
      }
      if ((course.review_status || 'draft') === 'published') {
        await syncStudentNow().catch(() => {});
        await enrollCourseAudience({
          courseCode: course.course_code,
          scope: enrollmentScope,
          studentNpks: targetStudentNpks,
        }).catch(() => {});
      }
      res.json({ updated: true, course });
    } catch (error) {
      next(error);
    }
  });

  router.put(
    '/:id/enrollment-scope',
    requirePermission('courses.create', 'enrollments.decide', 'enrollments.recommend'),
    async (req, res, next) => {
      const id = parseCourseRouteId(req.params.id);
      const input = z
        .object({
          enrollmentScope: z.enum(['all', 'specific']),
          targetStudentNpks: z.array(z.string().trim().min(1).max(50)).max(1000).optional().default([]),
        })
        .safeParse(req.body);
      if (!id.success || !input.success)
        return res
          .status(400)
          .json({ error: { code: 'INVALID_INPUT', message: 'Pilih target enrollment All atau Specific.' } });
      try {
        if (!(await courseAccess(id.data, req.user)))
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
        const lock = await getCourseEditLock(id.data);
        if (lock) return sendCoursePublishedLock(res, lock);
        const updated = await pool
          .request()
          .input('id', sql.BigInt, id.data)
          .input('scope', sql.VarChar(20), input.data.enrollmentScope)
          .input('updater', sql.VarChar(50), req.user.sub)
          .query(`UPDATE dbo.courses SET enrollment_scope=@scope,updated_by=@updater,updated_at=SYSUTCDATETIME()
          OUTPUT INSERTED.course_code,INSERTED.review_status WHERE course_id=@id`);
        const row = updated.recordset[0];
        if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
        if (input.data.enrollmentScope === 'specific') {
          await saveCourseTargetStudents(id.data, input.data.targetStudentNpks, req.user.sub);
        }
        let enrolled = 0;
        if ((row.review_status || 'draft') === 'published') {
          await syncStudentNow().catch(() => {});
          const r = await enrollCourseAudience({
            courseCode: row.course_code,
            scope: input.data.enrollmentScope,
            studentNpks: input.data.targetStudentNpks,
          }).catch(() => ({ enrolled: 0 }));
          enrolled = r.enrolled;
        }
        res.json({ saved: true, enrollmentScope: input.data.enrollmentScope, enrolled });
      } catch (error) {
        next(error);
      }
    }
  );

  // Uploads/replaces a course cover image as WebP and triggers an immediate Student MySQL sync.
  router.post(
    '/:id/thumbnail',
    requirePermission('courses.manage_cover'),
    uploadLimiter,
    courseCoverUpload.single('thumbnail'),
    async (req, res, next) => {
      const id = parseCourseRouteId(req.params.id);
      if (!id.success)
        return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
      let savedPath = null;
      try {
        if (!(await courseAccess(id.data, req.user))) {
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
        }
        const lock = await getCourseEditLock(id.data);
        if (lock) return sendCoursePublishedLock(res, lock);
        if (!req.file) {
          return res
            .status(400)
            .json({ error: { code: 'INVALID_INPUT', message: 'Pilih file gambar sampul course terlebih dahulu.' } });
        }
        const parsed = parseImageBuffer(req.file.mimetype, req.file.buffer);
        if (!parsed) {
          return res.status(415).json({
            error: {
              code: 'INVALID_IMAGE',
              message: 'Isi file tidak sesuai dengan format gambar yang diizinkan (JPG, PNG, GIF, atau WebP).',
            },
          });
        }
        const existing = await pool
          .request()
          .input('id', sql.BigInt, id.data)
          .query(`SELECT course_code, thumbnail_path FROM dbo.courses WHERE course_id=@id`);
        const courseRow = existing.recordset[0];
        if (!courseRow) return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });

        const webp = await convertImageBufferToWebP(req.file.buffer, { quality: 85, maxEdge: 1920 });
        const filename = `${crypto.randomUUID()}${webp.extension}`;
        const publicPath = `${THUMBNAIL_PATH_PREFIX}${filename}`;
        savedPath = path.join(courseUploadDir, filename);
        await fs.mkdir(courseUploadDir, { recursive: true });
        await fs.writeFile(savedPath, webp.buffer, { flag: 'wx', mode: 0o640 });

        await pool
          .request()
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
    }
  );

  // Removes the course cover image and falls back to the default placeholder icon.
  router.delete('/:id/thumbnail', requirePermission('courses.manage_cover'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
    try {
      if (!(await courseAccess(id.data, req.user))) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
      }
      const lock = await getCourseEditLock(id.data);
      if (lock) return sendCoursePublishedLock(res, lock);
      const existing = await pool
        .request()
        .input('id', sql.BigInt, id.data)
        .query(`SELECT course_code, thumbnail_path FROM dbo.courses WHERE course_id=@id`);
      const courseRow = existing.recordset[0];
      if (!courseRow) return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });

      await pool
        .request()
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
    } catch (error) {
      next(error);
    }
  });

  router.put('/:id/trainer', requirePermission('courses.assign_trainer'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    const input = z.object({ trainerNpk: z.string().trim().max(50).optional().default('') }).safeParse(req.body);
    if (!id.success || !input.success)
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih trainer yang valid.' } });
    try {
      // Assignment is an object-level operation.  A Teacher may only change a
      // course that they own or are already assigned to; Admin and other
      // privileged roles retain the wide scope defined by courseAccess().
      if (!(await courseAccess(id.data, req.user))) {
        return res
          .status(404)
          .json({ error: { code: 'NOT_FOUND', message: 'Kursus tidak ditemukan atau tidak ditugaskan kepada Anda.' } });
      }
      const trainerNpk = input.data.trainerNpk || null;
      if (trainerNpk) {
        const trainer = await pool
          .request()
          .input('npk', sql.VarChar(50), trainerNpk)
          .query(
            `SELECT 1 AS valid FROM dbo.employee_accounts WHERE employee_npk=@npk AND role='teacher' AND status='active'`
          );
        if (!trainer.recordset.length)
          return res.status(400).json({ error: { code: 'INVALID_TRAINER', message: 'Pilih akun trainer aktif.' } });
      }
      const result = await pool
        .request()
        .input('id', sql.BigInt, id.data)
        .input('trainer', sql.VarChar(50), trainerNpk)
        .query(
          `UPDATE dbo.courses SET assigned_trainer_npk=@trainer,updated_at=SYSUTCDATETIME() WHERE course_id=@id; SELECT @@ROWCOUNT AS affected`
        );
      if (!result.recordset[0]?.affected)
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
      res.json({ updated: true });
    } catch (error) {
      next(error);
    }
  });

  // Admin-only permanent delete of a course and its related records across MySQL, SQL Server, and uploaded files.
  router.delete('/:id', async (req, res, next) => {
    if (String(req.user?.role || '').toLowerCase() !== 'admin') {
      return res
        .status(403)
        .json({ error: { code: 'FORBIDDEN', message: 'Hanya Admin yang dapat menghapus course.' } });
    }
    const id = parseCourseRouteId(req.params.id);
    if (!id.success) {
      return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
    }

    try {
      const deleted = await deleteCoursePermanently(id.data, req.user.sub);
      res.json(deleted);
    } catch (error) {
      if (error?.status) {
        return res.status(error.status).json({ error: { code: error.code || 'DELETE_ERROR', message: error.message } });
      }
      next(error);
    }
  });
}

module.exports = { registerMutationRoutes };
