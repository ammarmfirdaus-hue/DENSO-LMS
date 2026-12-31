const crypto = require('node:crypto');
const { z } = require('zod');
const { sql, pool } = require('../../config/database');
const env = require('../../config/env');
const { requirePermission } = require('../../middleware/auth');
const { syncStudentNow } = require('../../services/student-sync');
const { getStudentManagementPool } = require('../../services/student-auth');
const { enrollCourseAudience } = require('../../services/course-enrollments');
const { sendReviewInvitation, validateEmailDeliverability } = require('../../services/mail/review-mail');
const { publishNotificationEvent } = require('../../services/events/notification-events');
const {
  isReviewSession,
  parseCourseRouteId,
  courseAccess,
  getActiveLearnersForCourse,
  validateCourseContentCompleteness,
} = require('./helpers');
const { loadCourseOverview } = require('./overview');

const COURSE_NOT_FOUND_MSG = 'Kursus tidak ditemukan.';

// Registers course review workflow routes (overview, submit, send-to-reviewer, decision, revision, publish/unpublish).
function registerReviewRoutes(router) {
  router.get('/:id/review-overview', requirePermission('materials.review', 'courses.view'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
    try {
      if (req.user.role === 'teacher' && !(await courseAccess(id.data, req.user))) {
        return res
          .status(403)
          .json({ error: { code: 'FORBIDDEN', message: 'Anda tidak berhak melihat ringkasan course lain.' } });
      }
      const overview = await loadCourseOverview(id.data, { includeSubmissions: false, user: req.user });
      if (!overview) return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
      if (req.user.role === 'reviewer') {
        const isDirectLinkCourse = isReviewSession(req) && Number(req.user.courseId) === Number(id.data);
        const isAssignedReviewer = String(overview.course.reviewer_npk || '') === String(req.user.sub || '');
        let hasReviewLinkHistory = false;
        if (!isDirectLinkCourse && !isAssignedReviewer) {
          const linkCheck = await pool
            .request()
            .input('cid', sql.BigInt, id.data)
            .input('npk', sql.VarChar(50), req.user.sub)
            .query('SELECT TOP 1 1 AS ok FROM dbo.course_review_links WHERE course_id=@cid AND reviewer_npk=@npk');
          hasReviewLinkHistory = Boolean(linkCheck.recordset.length);
        }
        if (!isDirectLinkCourse && !isAssignedReviewer && !hasReviewLinkHistory) {
          return res
            .status(403)
            .json({ error: { code: 'FORBIDDEN', message: 'Kursus ini tidak ditugaskan kepada Anda.' } });
        }
      }
      res.json(overview);
    } catch (error) {
      next(error);
    }
  });

  router.post('/:id/submit-review', requirePermission('courses.create', 'materials.submit'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
    try {
      if (!(await courseAccess(id.data, req.user)))
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
      const check = await pool.request().input('id', sql.BigInt, id.data)
        .query(`SELECT c.course_id,c.course_code,c.title,c.review_status
          FROM dbo.courses c WHERE c.course_id=@id AND c.status='active'`);
      const course = check.recordset[0];
      if (!course) return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
      const completeness = await validateCourseContentCompleteness(course.course_id, course.course_code);
      if (!completeness.ok) {
        return res.status(400).json({
          error: { code: 'INCOMPLETE_COURSE_CONTENT', message: completeness.message, missing: completeness.missing },
        });
      }
      await pool.request().input('id', sql.BigInt, id.data).input('updater', sql.VarChar(50), req.user.sub)
        .query(`UPDATE dbo.courses SET review_status='pending_admin',reviewer_comment=NULL,updated_by=@updater,updated_at=SYSUTCDATETIME() WHERE course_id=@id;
          INSERT INTO dbo.activity_logs(employee_npk,activity_type,description) VALUES(@updater,'course_submitted_review',CONCAT(N'Mengirim course ',@id,N' ke antrean review Admin'));`);
      res.json({ submitted: true, review_status: 'pending_admin' });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/verify-reviewer-email',
    requirePermission('materials.send_to_reviewer', 'courses.create'),
    async (req, res, next) => {
      const email = z.string().trim().min(3).max(254).safeParse(req.body?.email);
      if (!email.success) {
        return res
          .status(400)
          .json({ error: { code: 'INVALID_INPUT', message: 'Masukkan alamat email reviewer untuk diperiksa.' } });
      }
      try {
        const report = await validateEmailDeliverability(email.data, { verifySmtp: true });
        res.json({ report });
      } catch (error) {
        next(error);
      }
    }
  );

  router.post('/:id/send-to-reviewer', requirePermission('materials.send_to_reviewer'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    const body = z
      .object({
        reviewerEmail: z
          .string()
          .trim()
          .pipe(z.email().max(254))
          .transform((v) => v.toLowerCase()),
        adminComment: z.string().trim().max(1000).optional().default(''),
      })
      .safeParse(req.body);
    if (!id.success || !body.success)
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Pilih reviewer aktif yang valid.' } });

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    try {
      if (!(await courseAccess(id.data, req.user))) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
      }
      const revRes = await pool
        .request()
        .input('email', sql.NVarChar(254), body.data.reviewerEmail)
        .query(
          `SELECT TOP 1 employee_npk,fullname,email FROM dbo.employee_accounts WHERE LOWER(LTRIM(RTRIM(email)))=@email AND role='reviewer' AND status='active'`
        );
      const reviewer = revRes.recordset[0];
      if (!reviewer)
        return res.status(404).json({
          error: {
            code: 'REVIEWER_NOT_FOUND',
            message: 'Akun reviewer aktif dengan email tersebut tidak ditemukan.',
          },
        });

      const cRes = await pool.request().input('id', sql.BigInt, id.data).query(`SELECT c.course_id,c.course_code,c.title
          FROM dbo.courses c WHERE c.course_id=@id AND c.status='active'`);
      const course = cRes.recordset[0];
      if (!course) return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
      const completeness = await validateCourseContentCompleteness(course.course_id, course.course_code);
      if (!completeness.ok) {
        return res.status(400).json({
          error: { code: 'INCOMPLETE_COURSE_CONTENT', message: completeness.message, missing: completeness.missing },
        });
      }

      const linkInsert = await pool
        .request()
        .input('id', sql.BigInt, id.data)
        .input('rev', sql.VarChar(50), reviewer.employee_npk)
        .input('comment', sql.NVarChar(1000), body.data.adminComment || null)
        .input('hash', sql.Char(64), tokenHash)
        .input('expires', sql.DateTime2, expiresAt)
        .input('recipientEmail', sql.NVarChar(254), reviewer.email)
        .input('updater', sql.VarChar(50), req.user.sub)
        .query(`UPDATE dbo.courses SET reviewer_npk=@rev,review_status='pending_review',admin_comment=@comment,reviewer_comment=NULL,updated_by=@updater,updated_at=SYSUTCDATETIME() WHERE course_id=@id;
          INSERT INTO dbo.course_review_links(course_id,reviewer_npk,token_hash,expires_at,recipient_email,email_delivery_status)
          OUTPUT INSERTED.link_id
          VALUES(@id,@rev,@hash,@expires,@recipientEmail,'sending');
          INSERT INTO dbo.activity_logs(employee_npk,activity_type,description) VALUES(@updater,'course_sent_to_reviewer',CONCAT(N'Mengirim course ',@id,N' ke reviewer ',@rev));`);
      const linkId = linkInsert.recordset?.[0]?.link_id || null;

      const reviewBase = String(env.REVIEW_PORTAL_URL || '');
      let cleanReviewBase = reviewBase;
      while (cleanReviewBase.endsWith('/')) cleanReviewBase = cleanReviewBase.slice(0, -1);
      const reviewUrl = `${cleanReviewBase}/review/course?token=${encodeURIComponent(rawToken)}`;
      const emailDelivery = await sendReviewInvitation({
        to: reviewer.email,
        reviewerName: reviewer.fullname,
        materialTitle: `Course: ${course.title}`,
        courseTitle: course.title,
        reviewUrl,
        expiresAt,
        throwOnFailure: false,
      });

      if (linkId) {
        await pool
          .request()
          .input('linkId', sql.BigInt, linkId)
          .input('status', sql.VarChar(30), emailDelivery.status)
          .input('msgId', sql.NVarChar(255), emailDelivery.messageId)
          .input('smtpResp', sql.NVarChar(500), emailDelivery.smtpResponse)
          .input('mxHosts', sql.NVarChar(500), (emailDelivery.checks?.mxHosts || []).join(', ') || null)
          .input('err', sql.NVarChar(1000), emailDelivery.error).query(`UPDATE dbo.course_review_links
            SET email_delivery_status=@status, email_message_id=@msgId, email_smtp_response=@smtpResp,
                email_mx_hosts=@mxHosts, email_error=@err, email_sent_at=SYSUTCDATETIME()
            WHERE link_id=@linkId`);
      }

      res.json({
        sent: true,
        review_status: 'pending_review',
        reviewer_npk: reviewer.employee_npk,
        reviewer_name: reviewer.fullname,
        reviewer_email: reviewer.email,
        ...(emailDelivery.delivered ? {} : { reviewUrl }),
        emailSent: Boolean(emailDelivery.delivered),
        emailDelivery,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:id/review-decision', requirePermission('materials.review'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    const input = z
      .object({
        decision: z.enum(['approved', 'rejected']),
        comment: z.string().trim().max(1000).optional().default(''),
      })
      .safeParse(req.body);
    if (!id.success) {
      return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
    }
    if (!input.success || (input.data.decision === 'rejected' && input.data.comment.length < 3)) {
      return res.status(400).json({
        error: { code: 'INVALID_DECISION', message: 'Isi catatan revisi minimal 3 karakter saat menolak course.' },
      });
    }
    try {
      const tokenCourseId = isReviewSession(req) ? Number(req.user.courseId || 0) : 0;
      const isDirectLinkCourse = tokenCourseId > 0 && tokenCourseId === Number(id.data);
      const nextStatus = input.data.decision === 'approved' ? 'approved' : 'revision_requested';
      const canWideReview = req.user.role === 'admin';
      const result = await pool
        .request()
        .input('id', sql.BigInt, id.data)
        .input('npk', sql.VarChar(50), req.user.sub)
        .input('wide', sql.Bit, canWideReview || isDirectLinkCourse ? 1 : 0)
        .input('nextStatus', sql.VarChar(30), nextStatus)
        .input('comment', sql.NVarChar(1000), input.data.comment || null).query(`UPDATE dbo.courses
          SET review_status=@nextStatus,reviewer_comment=@comment,reviewer_npk=COALESCE(reviewer_npk,@npk),reviewed_at=SYSUTCDATETIME(),updated_at=SYSUTCDATETIME()
          WHERE course_id=@id AND (reviewer_npk=@npk OR @wide=1) AND review_status='pending_review';
          SELECT @@ROWCOUNT AS affected;`);
      if (!result.recordset[0]?.affected) {
        return res.status(409).json({
          error: { code: 'ALREADY_REVIEWED', message: 'Kursus sudah diputuskan atau tidak lagi menunggu review.' },
        });
      }
      res.json({ updated: true, review_status: nextStatus });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/:id/request-revision',
    requirePermission('materials.send_to_reviewer', 'materials.publish'),
    async (req, res, next) => {
      const id = parseCourseRouteId(req.params.id);
      const input = z.object({ comment: z.string().trim().min(3).max(1000) }).safeParse(req.body);
      if (!id.success || !input.success)
        return res
          .status(400)
          .json({ error: { code: 'INVALID_INPUT', message: 'Isi catatan revisi minimal 3 karakter.' } });
      try {
        if (!(await courseAccess(id.data, req.user))) {
          return res
            .status(403)
            .json({ error: { code: 'FORBIDDEN', message: 'Anda tidak berhak meminta revisi pada kursus ini.' } });
        }
        await pool
          .request()
          .input('id', sql.BigInt, id.data)
          .input('comment', sql.NVarChar(1000), input.data.comment)
          .input('by', sql.VarChar(50), req.user.sub)
          .query(
            `UPDATE dbo.courses SET review_status='revision_requested',admin_comment=@comment,updated_by=@by,updated_at=SYSUTCDATETIME() WHERE course_id=@id`
          );
        res.json({ updated: true, review_status: 'revision_requested' });
      } catch (error) {
        next(error);
      }
    }
  );

  router.post('/:id/publish', requirePermission('materials.publish', 'courses.create'), async (req, res, next) => {
    const id = parseCourseRouteId(req.params.id);
    if (!id.success) return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID course tidak valid.' } });
    try {
      if (!(await courseAccess(id.data, req.user)))
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
      const cRes = await pool.request().input('id', sql.BigInt, id.data)
        .query(`SELECT c.course_id,c.course_code,c.enrollment_scope,c.review_status
          FROM dbo.courses c WHERE c.course_id=@id AND c.status='active'`);
      const course = cRes.recordset[0];
      if (!course) return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
      const completeness = await validateCourseContentCompleteness(course.course_id, course.course_code);
      if (!completeness.ok) {
        return res.status(400).json({
          error: { code: 'INCOMPLETE_COURSE_CONTENT', message: completeness.message, missing: completeness.missing },
        });
      }
      const isAdmin = req.user.role === 'admin';
      if (!isAdmin && (course.review_status || 'draft') !== 'approved') {
        return res.status(400).json({
          error: {
            code: 'REVIEW_REQUIRED',
            message: 'Kursus harus disetujui oleh Reviewer terlebih dahulu sebelum dapat dipublikasikan.',
          },
        });
      }

      await pool.request().input('id', sql.BigInt, id.data).input('by', sql.VarChar(50), req.user.sub)
        .query(`UPDATE dbo.courses SET review_status='published',published_at=SYSUTCDATETIME(),published_by=@by,updated_by=@by,updated_at=SYSUTCDATETIME() WHERE course_id=@id;
          INSERT INTO dbo.activity_logs(employee_npk,activity_type,description) VALUES(@by,'course_published',CONCAT(N'Mempublikasikan course ',@id));`);

      const synced = await syncStudentNow().catch(() => false);
      const targetRes = await pool
        .request()
        .input('id', sql.BigInt, id.data)
        .query('SELECT student_npk FROM dbo.course_target_students WHERE course_id=@id');
      const targetNpks = targetRes.recordset.map((r) => r.student_npk);
      const enrolledResult = await enrollCourseAudience({
        courseCode: course.course_code,
        scope: course.enrollment_scope || 'all',
        studentNpks: targetNpks,
      }).catch(() => ({ enrolled: 0 }));

      let totalEnrolled = enrolledResult.enrolled || 0;
      try {
        const sp = getStudentManagementPool();
        if (sp) {
          const [[cntRow]] = await sp.execute(
            `SELECT COUNT(*) AS cnt FROM course_enrollments e JOIN courses c ON c.course_id=e.course_id WHERE c.course_code=? AND e.enrollment_status IN ('active','completed')`,
            [course.course_code]
          );
          totalEnrolled = Number(cntRow?.cnt ?? totalEnrolled);
        }
      } catch (cntErr) {
        console.warn('Enrollment count check skipped:', cntErr?.message || cntErr);
      }

      res.json({
        published: true,
        review_status: 'published',
        synced,
        enrolled: enrolledResult.enrolled,
        totalEnrolled,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/:id/unpublish',
    requirePermission('materials.publish', 'materials.send_to_reviewer', 'courses.create'),
    async (req, res, next) => {
      const id = parseCourseRouteId(req.params.id);
      const input = z.object({ reason: z.string().trim().max(500).optional().default('') }).safeParse(req.body || {});
      if (!id.success || !input.success) {
        return res
          .status(400)
          .json({ error: { code: 'INVALID_INPUT', message: 'Parameter penarikan publikasi tidak valid.' } });
      }
      try {
        if (!(await courseAccess(id.data, req.user))) {
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
        }
        const cRes = await pool
          .request()
          .input('id', sql.BigInt, id.data)
          .query(
            `SELECT course_id, course_code, title, review_status FROM dbo.courses WHERE course_id=@id AND status='active'`
          );
        const course = cRes.recordset[0];
        if (!course) return res.status(404).json({ error: { code: 'NOT_FOUND', message: COURSE_NOT_FOUND_MSG } });
        const reviewStatus = course.review_status || 'draft';
        const isInReviewerQueue = ['pending_review', 'pending_admin'].includes(reviewStatus);
        if (reviewStatus !== 'published' && !isInReviewerQueue) {
          return res.json({
            unpublished: true,
            alreadyDraft: true,
            review_status: course.review_status || 'draft',
            course_code: course.course_code,
            active_students_affected: 0,
            synced: true,
          });
        }

        const activeLearners = await getActiveLearnersForCourse(course.course_code);
        const reasonText = input.data.reason ? ` (${input.data.reason})` : '';
        const withdrawalDescription = isInReviewerQueue
          ? `Menarik course ${course.course_code} dari antrean Reviewer untuk penyuntingan${reasonText}`
          : `Menarik publikasi course ${course.course_code} untuk penyuntingan${reasonText}`;

        await pool
          .request()
          .input('id', sql.BigInt, id.data)
          .input('by', sql.VarChar(50), req.user.sub)
          .input('desc', sql.NVarChar(500), withdrawalDescription.slice(0, 500)).query(`UPDATE dbo.courses
                SET review_status='draft', updated_by=@by, updated_at=SYSUTCDATETIME()
                WHERE course_id=@id;
                INSERT INTO dbo.activity_logs(employee_npk, activity_type, description)
                VALUES(@by, 'course_unpublished', @desc);`);

        // Immediately deactivate on Student MySQL so active students get realtime guard right away
        const studentPool = getStudentManagementPool();
        if (studentPool) {
          await studentPool
            .execute(`UPDATE courses SET status='inactive', updated_at=NOW() WHERE course_code=?`, [course.course_code])
            .catch(() => {});
        }
        const synced = await syncStudentNow().catch(() => false);

        // Notify active enrolled students in-app
        if (activeLearners.npks.length > 0) {
          const notifTitle = `Kursus Sedang Diperbarui: ${String(course.title || course.course_code).slice(0, 140)}`;
          const notifMsg = `Course "${course.title}" (${course.course_code}) sedang ditarik sementara oleh Admin/Trainer untuk pembaruan materi/soal.${reasonText} Progres belajar Anda tetap tersimpan aman dan dapat dilanjutkan kembali setelah dipublikasikan ulang.`;
          const senderName = String(req.user.name || req.user.sub).slice(0, 150);
          await Promise.all(
            activeLearners.npks.slice(0, 500).map((npk) =>
              pool
                .request()
                .input('npk', sql.VarChar(50), npk)
                .input('title', sql.NVarChar(180), notifTitle)
                .input('message', sql.NVarChar(2000), notifMsg)
                .input('senderNpk', sql.VarChar(50), req.user.sub)
                .input('senderRole', sql.VarChar(20), req.user.role)
                .input('senderName', sql.NVarChar(150), senderName)
                .query(
                  `INSERT INTO dbo.lms_notifications(audience_role, recipient_npk, title, message, category, priority, sender_npk, sender_role, sender_name, email_requested)
                  VALUES('student', @npk, @title, @message, 'course', 'high', @senderNpk, @senderRole, @senderName, 0)`
                )
                .catch(() => {})
            )
          );
          publishNotificationEvent({
            roles: ['student'],
            type: 'course_unpublished',
            courseCode: course.course_code,
          });
        }

        res.json({
          unpublished: true,
          review_status: 'draft',
          course_code: course.course_code,
          active_students_affected: activeLearners.count,
          synced,
        });
      } catch (error) {
        next(error);
      }
    }
  );
}

module.exports = { registerReviewRoutes };
