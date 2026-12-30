const express = require('express');
const { z } = require('zod');
const { sql, pool } = require('../config/database');
const { buildVerificationUrl, maskEmployeeNpk } = require('../services/certificate-qr');

const router = express.Router();
const codeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{8,64}$/);

// Public zero-auth endpoint for HR/auditors scanning a certificate QR code or entering verification code.
router.get('/verify/:code', async (req, res, next) => {
  const parsed = codeSchema.safeParse(req.params.code);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ valid: false, status: 'invalid_code', message: 'Kode verifikasi sertifikat tidak valid.' });
  }
  const code = parsed.data;
  try {
    const result = await pool.request().input('code', sql.VarChar(64), code).query(`
        SELECT TOP 1 sc.certificate_id, sc.student_npk, sc.student_name, sc.title, sc.award_type,
               sc.certificate_no, sc.course_title, c.course_code, sc.issued_by_name,
               sc.issued_at, sc.expires_at, sc.verification_code
        FROM dbo.student_certificates sc
        LEFT JOIN dbo.courses c ON c.course_id = sc.course_id
        WHERE sc.verification_code = @code
      `);
    const cert = result.recordset[0];
    if (!cert) {
      return res
        .status(404)
        .json({ valid: false, status: 'not_found', message: 'Sertifikat tidak terdaftar atau telah dicabut.' });
    }
    const expiresAtMs = cert.expires_at ? new Date(cert.expires_at).getTime() : null;
    const isExpired = Boolean(expiresAtMs && expiresAtMs < Date.now());
    return res.json({
      valid: !isExpired,
      expired: isExpired,
      status: isExpired ? 'expired' : 'valid',
      certificate: {
        verification_code: cert.verification_code,
        verification_url: buildVerificationUrl(cert.verification_code),
        title: cert.title,
        award_type: cert.award_type,
        certificate_no: cert.certificate_no || null,
        recipient_name: cert.student_name,
        recipient_npk_masked: maskEmployeeNpk(cert.student_npk),
        course_title: cert.course_title || null,
        course_code: cert.course_code || null,
        issuer_name: cert.issued_by_name || 'DENSO LMS',
        issued_at: cert.issued_at,
        expires_at: cert.expires_at || null,
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
