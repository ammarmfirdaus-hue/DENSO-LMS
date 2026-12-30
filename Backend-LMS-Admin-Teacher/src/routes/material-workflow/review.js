const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { sql, pool } = require('../../config/database');
const env = require('../../config/env');
const { authenticate, requirePermission } = require('../../middleware/auth');
const { paginateCollection } = require('../../middleware/pagination');
const { sendReviewInvitation } = require('../../services/mail/review-mail');
const { sendStoredFile } = require('./helpers');

// Registers reviewer invitation links, reviewer queue inspection, and review decision routes.
function registerReviewRoutes(router) {
  router.post(
    '/submissions/:id/send-review',
    authenticate,
    requirePermission('materials.send_to_reviewer'),
    async (req, res, next) => {
      const id = z.coerce.number().int().positive().safeParse(req.params.id);
      const body = z
        .object({
          reviewerEmail: z
            .string()
            .trim()
            .pipe(z.email().max(254))
            .transform((value) => value.toLowerCase()),
        })
        .safeParse(req.body);
      if (!id.success || !body.success)
        return res
          .status(400)
          .json({ error: { code: 'INVALID_INPUT', message: 'Masukkan alamat email reviewer yang valid.' } });

      let reviewer;
      const rawToken = crypto.randomBytes(32).toString('base64url');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
      const transaction = new sql.Transaction(pool);
      try {
        await transaction.begin();
        const loaded = await new sql.Request(transaction)
          .input('id', sql.BigInt, id.data)
          .input('reviewerEmail', sql.NVarChar(254), body.data.reviewerEmail)
          .query(`SELECT ms.submission_id,ms.title,ms.status,ea.employee_npk,ea.fullname,ea.email,c.title AS course_title
          FROM dbo.material_submissions ms JOIN dbo.course_sessions s ON s.session_id=ms.session_id
          JOIN dbo.courses c ON c.course_id=s.course_id CROSS JOIN dbo.employee_accounts ea
          WHERE ms.submission_id=@id AND ms.status='pending_admin'
            AND LOWER(LTRIM(RTRIM(ea.email)))=@reviewerEmail AND ea.role='reviewer' AND ea.status='active'`);
        reviewer = loaded.recordset[0];
        if (!reviewer) {
          await transaction.rollback();
          return res.status(409).json({
            error: {
              code: 'NOT_READY',
              message:
                'Email tidak cocok dengan akun reviewer aktif, atau materi tidak lagi menunggu persetujuan Admin.',
            },
          });
        }
        await new sql.Request(transaction)
          .input('id', sql.BigInt, id.data)
          .input('reviewer', sql.VarChar(50), reviewer.employee_npk)
          .input('hash', sql.Char(64), tokenHash)
          .input('expires', sql.DateTime2, expiresAt)
          .query(`UPDATE dbo.material_review_links SET revoked_at=SYSUTCDATETIME() WHERE submission_id=@id AND revoked_at IS NULL;
          INSERT INTO dbo.material_review_links(submission_id,reviewer_npk,token_hash,expires_at) VALUES(@id,@reviewer,@hash,@expires);
          UPDATE dbo.material_submissions SET reviewer_npk=@reviewer,status='pending_review',updated_at=SYSUTCDATETIME()
          WHERE submission_id=@id AND status='pending_admin'`);
        await transaction.commit();
      } catch (error) {
        if (transaction._aborted !== true) await transaction.rollback().catch(() => {});
        return next(error);
      }

      const reviewUrl = `${env.REVIEW_PORTAL_URL.replace(/\/$/, '')}/review/${rawToken}`;
      try {
        await sendReviewInvitation({
          to: reviewer.email,
          reviewerName: reviewer.fullname,
          materialTitle: reviewer.title,
          courseTitle: reviewer.course_title,
          reviewUrl,
          expiresAt,
        });
        res.json({ sent: true, expiresAt, message: `Tautan review dikirim ke ${reviewer.email}.` });
      } catch (error) {
        await pool.request().input('id', sql.BigInt, id.data).input('hash', sql.Char(64), tokenHash)
          .query(`UPDATE dbo.material_review_links SET revoked_at=SYSUTCDATETIME() WHERE token_hash=@hash;
          UPDATE dbo.material_submissions SET status='pending_admin',reviewer_npk=NULL,updated_at=SYSUTCDATETIME()
          WHERE submission_id=@id AND status='pending_review'`);
        console.error('Reviewer invitation email failed:', error.message);
        res.status(503).json({
          error: {
            code: 'EMAIL_FAILED',
            message: 'Email reviewer gagal dikirim. Periksa konfigurasi SMTP lalu coba lagi.',
          },
        });
      }
    }
  );

  router.post('/links/:token/consume', async (req, res, next) => {
    const token = z
      .string()
      .regex(/^[A-Za-z0-9_-]{40,60}$/)
      .safeParse(req.params.token);
    if (!token.success)
      return res
        .status(404)
        .json({ error: { code: 'INVALID_REVIEW_LINK', message: 'Link review tidak valid atau sudah kedaluwarsa.' } });
    const tokenHash = crypto.createHash('sha256').update(token.data).digest('hex');
    try {
      const result = await pool.request().input('hash', sql.Char(64), tokenHash)
        .query(`UPDATE dbo.material_review_links SET consumed_at=SYSUTCDATETIME()
          OUTPUT INSERTED.reviewer_npk WHERE token_hash=@hash AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at>SYSUTCDATETIME()`);
      const reviewerNpk = result.recordset[0]?.reviewer_npk;
      if (!reviewerNpk)
        return res.status(410).json({
          error: {
            code: 'REVIEW_LINK_EXPIRED',
            message: 'Link review sudah dipakai atau kedaluwarsa. Minta Admin mengirim link baru.',
          },
        });
      const reviewerResult = await pool
        .request()
        .input('npk', sql.VarChar(50), reviewerNpk)
        .query(
          `SELECT employee_npk,fullname,role,status FROM dbo.employee_accounts WHERE employee_npk=@npk AND role='reviewer' AND status='active'`
        );
      const reviewer = reviewerResult.recordset[0];
      if (!reviewer)
        return res.status(410).json({ error: { code: 'REVIEWER_INACTIVE', message: 'Akun reviewer tidak aktif.' } });
      const sessionToken = jwt.sign(
        { sub: reviewer.employee_npk, role: 'reviewer', name: reviewer.fullname, scope: 'reviewer_portal' },
        env.JWT_SECRET,
        {
          algorithm: 'HS256',
          expiresIn: '2h',
          issuer: env.JWT_ISSUER,
          audience: env.JWT_AUDIENCE,
        }
      );
      res.json({
        token: sessionToken,
        reviewer: { npk: reviewer.employee_npk, name: reviewer.fullname },
        expiresIn: 7200,
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/reviewer/submissions', authenticate, requirePermission('materials.review'), async (req, res, next) => {
    try {
      const canWideReview = req.user.role === 'admin';
      const result = await pool
        .request()
        .input('npk', sql.VarChar(50), req.user.sub || '')
        .input('wide', sql.Bit, canWideReview ? 1 : 0)
        .query(`SELECT ms.submission_id,ms.title,ms.material_type,ms.content,ms.original_file_name,ms.status,
          ms.reviewer_comment,ms.created_at,c.course_code,c.title AS course_title,s.title AS session_title,
          submitter.fullname AS submitter_name
          FROM dbo.material_submissions ms JOIN dbo.course_sessions s ON s.session_id=ms.session_id
          JOIN dbo.courses c ON c.course_id=s.course_id LEFT JOIN dbo.employee_accounts submitter ON submitter.employee_npk=ms.submitted_by
          WHERE ms.reviewer_npk=@npk OR (@wide=1 AND ms.status='pending_review')
          ORDER BY CASE WHEN ms.status='pending_review' THEN 0 ELSE 1 END,ms.created_at DESC`);
      const records = Array.isArray(result?.recordset) ? result.recordset : [];
      const page = paginateCollection(req, records);
      res.json({ submissions: page.data || [], ...(page.pagination ? { pagination: page.pagination } : {}) });
    } catch (error) {
      next(error);
    }
  });

  router.get(
    '/reviewer/submissions/:id',
    authenticate,
    requirePermission('materials.review'),
    async (req, res, next) => {
      const id = z.coerce.number().int().positive().safeParse(req.params.id);
      if (!id.success)
        return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID materi tidak valid.' } });
      try {
        const canWideReview = req.user.role === 'admin';
        const result = await pool
          .request()
          .input('id', sql.BigInt, id.data)
          .input('npk', sql.VarChar(50), req.user.sub || '')
          .input('wide', sql.Bit, canWideReview ? 1 : 0)
          .query(`SELECT ms.submission_id,ms.title,ms.material_type,ms.content,ms.file_path,ms.original_file_name,ms.status,
          ms.reviewer_comment,ms.created_at,c.course_code,c.title AS course_title,s.title AS session_title,
          submitter.fullname AS submitter_name
          FROM dbo.material_submissions ms JOIN dbo.course_sessions s ON s.session_id=ms.session_id
          JOIN dbo.courses c ON c.course_id=s.course_id LEFT JOIN dbo.employee_accounts submitter ON submitter.employee_npk=ms.submitted_by
          WHERE ms.submission_id=@id AND (ms.reviewer_npk=@npk OR @wide=1)`);
        if (!result.recordset[0])
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Materi tidak ditemukan.' } });
        const submission = result.recordset[0];
        submission.fileUrl = submission.file_path
          ? `/material-workflow/reviewer/submissions/${submission.submission_id}/file`
          : null;
        delete submission.file_path;
        res.json({ submission });
      } catch (error) {
        next(error);
      }
    }
  );

  router.get(
    '/reviewer/submissions/:id/file',
    authenticate,
    requirePermission('materials.review'),
    async (req, res, next) => {
      const id = z.coerce.number().int().positive().safeParse(req.params.id);
      if (!id.success)
        return res.status(400).json({ error: { code: 'INVALID_ID', message: 'ID materi tidak valid.' } });
      try {
        const canWideReview = req.user.role === 'admin';
        const result = await pool
          .request()
          .input('id', sql.BigInt, id.data)
          .input('npk', sql.VarChar(50), req.user.sub)
          .input('wide', sql.Bit, canWideReview ? 1 : 0)
          .query(
            `SELECT file_path FROM dbo.material_submissions WHERE submission_id=@id AND (reviewer_npk=@npk OR @wide=1)`
          );
        if (!result.recordset[0])
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'File tidak ditemukan.' } });
        return sendStoredFile(res, result.recordset[0]);
      } catch (error) {
        next(error);
      }
    }
  );

  router.post(
    '/reviewer/submissions/:id/decision',
    authenticate,
    requirePermission('materials.review'),
    async (req, res, next) => {
      const id = z.coerce.number().int().positive().safeParse(req.params.id);
      const input = z
        .object({
          decision: z.enum(['approved', 'rejected']),
          comment: z.string().trim().max(2000).optional().default(''),
        })
        .safeParse(req.body);
      if (!id.success || !input.success || (input.data.decision === 'rejected' && input.data.comment.length < 3)) {
        return res
          .status(400)
          .json({ error: { code: 'INVALID_DECISION', message: 'Isi alasan minimal 3 karakter saat menolak materi.' } });
      }
      try {
        const canWideReview = req.user.role === 'admin';
        const result = await pool
          .request()
          .input('id', sql.BigInt, id.data)
          .input('npk', sql.VarChar(50), req.user.sub)
          .input('wide', sql.Bit, canWideReview ? 1 : 0)
          .input('status', sql.VarChar(24), input.data.decision)
          .input('comment', sql.NVarChar(2000), input.data.comment || null)
          .query(`UPDATE dbo.material_submissions SET status=@status,reviewer_comment=@comment,
          reviewer_npk=COALESCE(reviewer_npk,@npk), reviewed_at=SYSUTCDATETIME(),updated_at=SYSUTCDATETIME()
          WHERE submission_id=@id AND (reviewer_npk=@npk OR @wide=1) AND status='pending_review'; SELECT @@ROWCOUNT AS affected`);
        if (!result.recordset[0]?.affected)
          return res.status(409).json({
            error: { code: 'ALREADY_REVIEWED', message: 'Materi sudah diputuskan atau tidak lagi menunggu review.' },
          });
        res.json({
          updated: true,
          status: input.data.decision,
          message:
            input.data.decision === 'approved'
              ? 'Materi disetujui. Menunggu Admin mempublikasikannya ke student.'
              : 'Materi ditolak dan dapat diperbaiki oleh trainer.',
        });
      } catch (error) {
        next(error);
      }
    }
  );
}

module.exports = { registerReviewRoutes };
