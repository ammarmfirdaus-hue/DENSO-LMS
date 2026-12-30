const express = require('express');
const { z } = require('zod');
const { sql, pool } = require('../config/database');
const env = require('../config/env');
const { authenticate, requirePermission } = require('../middleware/auth');
const { publishNotificationEvent } = require('../services/events/notification-events');
const {
  listActiveStudents,
  createTeacherRecommendation,
  listEnrollmentRequests,
  decideEnrollmentRequest,
  enrollCourseAudience,
} = require('../services/course-enrollments');
const { paginateCollection } = require('../middleware/pagination');

const router = express.Router();
router.use(authenticate);

const { isAllowedOrigin } = require('../middleware/trusted-origin');

function trustedStaffOrigin(req, res, next) {
  if (!isAllowedOrigin(req, [env.FRONTEND_ORIGIN])) {
    return res
      .status(403)
      .json({ error: { code: 'UNTRUSTED_ORIGIN', message: 'Permintaan pengelolaan enrollment ditolak.' } });
  }
  next();
}

router.get('/options', requirePermission('enrollments.recommend', 'enrollments.decide'), async (req, res, next) => {
  try {
    const isAdminScope = req.user.role !== 'teacher';
    const courses = await pool
      .request()
      .input('isAdmin', sql.Bit, isAdminScope)
      .input('npk', sql.VarChar(50), req.user.sub).query(`SELECT course_code,title FROM dbo.courses
        WHERE status='active' AND (@isAdmin=1 OR created_by=@npk OR assigned_trainer_npk=@npk)
        ORDER BY created_at DESC, course_id DESC`);
    const rawStudentSearch = req.query.studentSearch || '';
    const studentSearch = Array.isArray(rawStudentSearch)
      ? rawStudentSearch.map((term) => String(term).trim()).filter(Boolean)
      : String(rawStudentSearch).trim();
    const hasStudentSearch = Array.isArray(studentSearch) ? studentSearch.length > 0 : Boolean(studentSearch);
    const students = await listActiveStudents(studentSearch, hasStudentSearch ? 500 : 50);
    res.json({ courses: courses.recordset, students });
  } catch (error) {
    next(error);
  }
});

router.get('/requests', requirePermission('enrollments.view'), async (req, res, next) => {
  try {
    const status = ['all', 'pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'all';
    const requests = await listEnrollmentRequests({
      isAdmin: req.user.role !== 'teacher',
      teacherNpk: req.user.sub,
      status,
    });
    const page = paginateCollection(req, requests);
    res.json({ requests: page.data, pagination: page.pagination });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/recommendations',
  requirePermission('enrollments.recommend'),
  trustedStaffOrigin,
  async (req, res, next) => {
    const parsed = z
      .object({
        studentNpk: z.string().trim().min(1).max(50),
        courseCode: z.string().trim().min(2).max(30),
        note: z.string().trim().max(1000).optional().default(''),
      })
      .strict()
      .safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ error: { code: 'INVALID_INPUT', message: 'Pilih Student dan course yang valid.' } });
    try {
      const { studentNpk, courseCode, note } = parsed.data;
      const isAdminScope = req.user.role !== 'teacher';
      const accessible = await pool
        .request()
        .input('npk', sql.VarChar(50), req.user.sub)
        .input('code', sql.VarChar(30), courseCode)
        .input('wide', sql.Bit, isAdminScope).query(`SELECT TOP 1 course_code FROM dbo.courses
        WHERE course_code=@code AND status='active' AND (@wide=1 OR created_by=@npk OR assigned_trainer_npk=@npk)`);
      if (!accessible.recordset.length)
        return res.status(404).json({
          error: {
            code: 'COURSE_NOT_FOUND',
            message: 'Course tidak ditemukan atau tidak berada dalam tanggung jawab Anda.',
          },
        });
      const requestId = await createTeacherRecommendation({ studentNpk, courseCode, teacherNpk: req.user.sub, note });
      res.status(201).json({ requestId, status: 'pending' });
    } catch (error) {
      next(error);
    }
  }
);

// Records an admin approval/rejection and emits a best-effort in-app notification to the student.
router.post(
  '/:requestId/decision',
  requirePermission('enrollments.decide'),
  trustedStaffOrigin,
  async (req, res, next) => {
    const requestId = z.coerce.number().int().positive().safeParse(req.params.requestId);
    const parsed = z
      .object({ action: z.enum(['approved', 'rejected']), note: z.string().trim().max(1000).optional().default('') })
      .strict()
      .safeParse(req.body);
    if (!requestId.success || !parsed.success || (parsed.data.action === 'rejected' && parsed.data.note.length < 3)) {
      return res.status(400).json({
        error: { code: 'INVALID_INPUT', message: 'Pilih approve atau reject. Alasan penolakan minimal 3 karakter.' },
      });
    }
    try {
      const decision = await decideEnrollmentRequest({
        requestId: requestId.data,
        action: parsed.data.action,
        adminNpk: req.user.sub,
        note: parsed.data.note,
      });
      try {
        await pool
          .request()
          .input('npk', sql.VarChar(50), decision.studentNpk)
          .input(
            'title',
            sql.NVarChar(180),
            parsed.data.action === 'approved' ? 'Akses Course Disetujui' : 'Permintaan Course Ditolak'
          )
          .input(
            'message',
            sql.NVarChar(2000),
            parsed.data.action === 'approved'
              ? `Akses ke course ${decision.courseTitle} (${decision.courseCode}) telah disetujui Admin. Course sekarang tersedia di My Course.`
              : `Permintaan akses ke course ${decision.courseTitle} (${decision.courseCode}) ditolak Admin. Buka detail course untuk melihat alasan dan mengajukan kembali.`
          )
          .input('senderNpk', sql.VarChar(50), req.user.sub)
          .input('senderName', sql.NVarChar(150), String(req.user.name || req.user.sub).slice(0, 150))
          .query(`INSERT INTO dbo.lms_notifications(audience_role,recipient_npk,title,message,category,priority,sender_npk,sender_role,sender_name,email_requested)
          VALUES('student',@npk,@title,@message,'course','important',@senderNpk,'admin',@senderName,0)`);
        publishNotificationEvent({
          roles: ['student'],
          recipientNpk: decision.studentNpk,
          type: 'notification_created',
        });
      } catch (notificationError) {
        console.error(
          'Course enrollment decision notification failed:',
          notificationError.code || 'NOTIFICATION_ERROR'
        );
      }
      res.json({ requestId: requestId.data, status: parsed.data.action });
    } catch (error) {
      next(error);
    }
  }
);

// Persists course enrollment scope ('all' or 'specific' student list) and enrolls immediately if already published.
router.post(
  '/bulk',
  requirePermission('enrollments.decide', 'enrollments.recommend'),
  trustedStaffOrigin,
  async (req, res, next) => {
    const parsed = z
      .object({
        courseCode: z.string().trim().min(2).max(30),
        scope: z.enum(['all', 'specific']),
        studentNpks: z.array(z.string().trim().min(1).max(50)).max(1000).optional().default([]),
      })
      .strict()
      .safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({
        error: {
          code: 'INVALID_INPUT',
          message: 'Pilih course, cakupan (All/Specific), dan daftar Student yang valid.',
        },
      });
    if (parsed.data.scope === 'specific' && parsed.data.studentNpks.length === 0) {
      return res
        .status(400)
        .json({ error: { code: 'INVALID_INPUT', message: 'Pilih minimal satu Student untuk enrollment spesifik.' } });
    }
    try {
      const { courseCode, scope, studentNpks } = parsed.data;
      const isAdminScope = req.user.role !== 'teacher';
      const accessible = await pool
        .request()
        .input('npk', sql.VarChar(50), req.user.sub)
        .input('code', sql.VarChar(30), courseCode)
        .input('wide', sql.Bit, isAdminScope).query(`SELECT TOP 1 course_id, course_code, review_status FROM dbo.courses
        WHERE course_code=@code AND status='active' AND (@wide=1 OR created_by=@npk OR assigned_trainer_npk=@npk)`);
      const course = accessible.recordset[0];
      if (!course)
        return res
          .status(404)
          .json({ error: { code: 'COURSE_NOT_FOUND', message: 'Course tidak ditemukan atau di luar akses Anda.' } });

      await pool
        .request()
        .input('cid', sql.BigInt, course.course_id)
        .input('scope', sql.VarChar(20), scope)
        .query('UPDATE dbo.courses SET enrollment_scope=@scope, updated_at=SYSUTCDATETIME() WHERE course_id=@cid');

      if (scope === 'specific') {
        await pool
          .request()
          .input('cid', sql.BigInt, course.course_id)
          .query('DELETE FROM dbo.course_target_students WHERE course_id=@cid');
        await Promise.all(
          Array.from(new Set(studentNpks), (sNpk) =>
            pool
              .request()
              .input('cid', sql.BigInt, course.course_id)
              .input('snpk', sql.VarChar(50), sNpk)
              .input('by', sql.VarChar(50), req.user.sub)
              .query(
                'INSERT INTO dbo.course_target_students(course_id, student_npk, added_by) VALUES(@cid, @snpk, @by)'
              )
          )
        );
      }

      let result = { enrolled: 0 };
      if ((course.review_status || 'draft') === 'published') {
        result = await enrollCourseAudience({ courseCode, scope, studentNpks });
      }
      res.json({
        saved: true,
        scope,
        enrolled: result.enrolled,
        pendingPublish: (course.review_status || 'draft') !== 'published',
      });
    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;
