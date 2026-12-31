const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { sql, pool } = require('../../config/database');
const env = require('../../config/env');
const { THUMBNAIL_PATH_PREFIX, THUMBNAIL_FILENAME_REGEX, resolveStoredThumbnailPath } = require('./helpers');
const { sendImmutableMediaFile } = require('../../services/media/static-media');
const { loadCourseOverview } = require('./overview');

// Registers unauthenticated course routes (cover thumbnails and one-time review-link redemption).
function registerPublicRoutes(router) {
  // Publicly serves active course cover images (mounted before auth so cross-portal <img> tags work).
  router.get('/thumbnails/:filename', async (req, res, next) => {
    const filename = z.string().regex(THUMBNAIL_FILENAME_REGEX).safeParse(req.params.filename);
    if (!filename.success) return res.sendStatus(404);
    try {
      const publicPath = `${THUMBNAIL_PATH_PREFIX}${filename.data}`;
      const found = await pool
        .request()
        .input('path', sql.NVarChar(500), publicPath)
        .query(`SELECT TOP 1 course_id FROM dbo.courses WHERE thumbnail_path=@path AND status='active'`);
      if (!found.recordset[0]) return res.sendStatus(404);
      const filePath = resolveStoredThumbnailPath(publicPath);
      return sendImmutableMediaFile(res, next, filePath);
    } catch (error) {
      next(error);
    }
  });

  // Redeems a single-use email review link and issues a short-lived reviewer_portal JWT.
  router.post('/review-links/redeem', async (req, res, next) => {
    const token = z.string().trim().min(20).max(200).safeParse(req.body?.token);
    if (!token.success)
      return res.status(400).json({ error: { code: 'INVALID_TOKEN', message: 'Token review kursus tidak valid.' } });
    const tokenHash = crypto.createHash('sha256').update(token.data).digest('hex');
    try {
      const result = await pool.request().input('hash', sql.Char(64), tokenHash).query(`
        UPDATE dbo.course_review_links SET used_at=SYSUTCDATETIME()
        OUTPUT INSERTED.link_id, INSERTED.course_id, INSERTED.reviewer_npk
        WHERE token_hash=@hash AND used_at IS NULL AND expires_at > SYSUTCDATETIME()`);
      const link = result.recordset[0];
      if (!link)
        return res
          .status(401)
          .json({ error: { code: 'TOKEN_EXPIRED', message: 'Link review kursus sudah digunakan atau kedaluwarsa.' } });

      const reviewerResult = await pool
        .request()
        .input('npk', sql.VarChar(50), link.reviewer_npk)
        .query(
          `SELECT employee_npk,fullname,email FROM dbo.employee_accounts WHERE employee_npk=@npk AND role='reviewer' AND status='active'`
        );
      const reviewer = reviewerResult.recordset[0];
      if (!reviewer)
        return res.status(403).json({ error: { code: 'REVIEWER_INACTIVE', message: 'Akun reviewer tidak aktif.' } });

      const overview = await loadCourseOverview(link.course_id, {
        includeSubmissions: false,
        user: { role: 'reviewer', sub: reviewer.employee_npk },
      });
      if (!overview) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Kursus tidak ditemukan.' } });

      const reviewToken = jwt.sign(
        {
          sub: reviewer.employee_npk,
          name: reviewer.fullname,
          role: 'reviewer',
          scope: 'reviewer_portal',
          courseId: Number(link.course_id),
        },
        env.JWT_SECRET,
        { expiresIn: '2h', issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE }
      );
      res.json({ reviewToken, reviewer, ...overview });
    } catch (error) {
      next(error);
    }
  });
}

module.exports = { registerPublicRoutes };
