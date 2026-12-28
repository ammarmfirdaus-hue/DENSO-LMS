const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { z } = require('zod');
const { sql, pool } = require('../config/database');
const { authenticate, allowRoles } = require('../middleware/auth');
const { paginateCollection } = require('../middleware/pagination');
const { materialUpload, uploadDirectory, hasExpectedFileSignature } = require('../middleware/material-upload');
const { uploadLimiter } = require('../middleware/rate-limit');
const { publishNotificationEvent } = require('../services/notification-events');
const { getStudentManagementPool } = require('../services/student-auth');
const { convertDiskImageToWebP } = require('../services/image-converter');
const { checkStudentCompletionEligibility, buildEligibleStudentsList } = require('./certificates-eligibility');

const router = express.Router();
router.use(authenticate);

const allowedExtensions = new Set([
  '.pdf', '.png', '.jpg', '.jpeg', '.webp',
  '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx'
]);
const allowedTypes = new Set(['certificate', 'award', 'document']);

const certificateBodySchema = z.object({
  student_id: z.coerce.number().int().positive('Student wajib dipilih.'),
  course_id: z.preprocess(v => (v === '' || v === null || v === undefined ? null : v), z.coerce.number().int().positive().nullable()),
  award_type: z.enum(['certificate', 'award', 'document']).default('certificate'),
  title: z.string().trim().min(3, 'Judul minimal 3 karakter.').max(200),
  certificate_no: z.string().trim().max(80).optional().default(''),
  description: z.string().trim().max(1000).optional().default(''),
});

function cleanFile(file) {
  if (file?.path) fs.promises.unlink(file.path).catch(() => {});
}

// Resolves a stored basename inside uploadDirectory, rejecting any path traversal attempts.
function fileOnDisk(filePath) {
  if (!filePath || path.basename(filePath) !== filePath) return null;
  const resolved = path.resolve(uploadDirectory, filePath);
  return resolved.startsWith(`${uploadDirectory}${path.sep}`) ? resolved : null;
}

const { createTrustedOriginGuard } = require('../middleware/trusted-origin');

const trustedWriteOrigin = createTrustedOriginGuard('Asal permintaan tidak dipercaya.');

// Strips characters unsafe for Content-Disposition filenames and caps length at 180 chars.
function sanitizeFilename(name) {
  return String(name || 'dokumen')
    .replaceAll(/[^\w.\-() ]+/g, '_')
    .slice(0, 180) || 'dokumen';
}

router.get('/eligible-students', allowRoles('admin', 'teacher'), async (req, res, next) => {
  try {
    const items = await buildEligibleStudentsList({
      role: req.user?.role,
      actorNpk: req.user?.sub,
      search: req.query.search,
      statusFilter: String(req.query.status || 'all')
    });
    return res.json({ items, data: items });
  } catch (err) {
    return next(err);
  }
});

router.get('/students', allowRoles('admin', 'teacher'), async (req, res, next) => {
  try {
    if (String(req.query.completed_only || '') === '1') {
      const items = await buildEligibleStudentsList({
        role: req.user?.role,
        actorNpk: req.user?.sub,
        search: req.query.search
      });
      return res.json({ items, data: items });
    }
    const studentPool = getStudentManagementPool();
    const [rows] = await studentPool.query(`
      SELECT student_id, npk AS employee_npk, fullname, email, status
      FROM student_accounts
      WHERE account_type = 'student' AND status = 'active'
      ORDER BY fullname ASC
    `);
    return res.json({ items: rows, data: rows });
  } catch (err) {
    return next(err);
  }
});

function applyCertificateRoleScope(request, clauses, req) {
  const role = String(req.user?.role || '').toLowerCase();
  if (role === 'student') {
    const studentId = Number(req.user?.student_id || 0);
    if (!Number.isInteger(studentId) || studentId <= 0) return false;
    request.input('student_id', sql.BigInt, studentId);
    clauses.push('sc.student_id = @student_id');
    return true;
  }
  if (role === 'teacher') {
    request.input('teacher_npk', sql.VarChar(50), String(req.user?.sub || ''));
    clauses.push('(sc.issued_by_npk = @teacher_npk OR c.created_by = @teacher_npk OR c.assigned_trainer_npk = @teacher_npk)');
  }
  const filterStudentId = Number(req.query.student_id || 0);
  if (req.query.student_id && Number.isInteger(filterStudentId) && filterStudentId > 0) {
    request.input('student_id', sql.BigInt, filterStudentId);
    clauses.push('sc.student_id = @student_id');
  }
  return true;
}

router.get('/', allowRoles('admin', 'teacher', 'student'), async (req, res, next) => {
  try {
    const request = pool.request();
    const clauses = [];
    if (!applyCertificateRoleScope(request, clauses, req)) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Identitas student tidak valid.' } });
    }

    if (req.query.award_type && allowedTypes.has(String(req.query.award_type))) {
      request.input('award_type', sql.VarChar(40), String(req.query.award_type));
      clauses.push('sc.award_type = @award_type');
    }

    if (req.query.course_code) {
      request.input('course_code', sql.VarChar(80), String(req.query.course_code).trim());
      clauses.push('UPPER(c.course_code) = UPPER(@course_code)');
    }

    const search = String(req.query.search || '').trim();
    if (search) {
      request.input('search', sql.NVarChar(120), `%${search}%`);
      clauses.push('(sc.title LIKE @search OR sc.student_name LIKE @search OR sc.student_npk LIKE @search OR sc.certificate_no LIKE @search OR sc.course_title LIKE @search)');
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await request.query(`
      SELECT
        sc.certificate_id, sc.student_id, sc.student_npk, sc.student_name,
        sc.course_id, sc.course_title, c.course_code,
        sc.title, sc.award_type, sc.certificate_no,
        sc.description, sc.original_filename, sc.mime_type, sc.file_size,
        sc.issued_by_npk, sc.issued_by_name, sc.issued_at
      FROM dbo.student_certificates sc
      LEFT JOIN dbo.courses c ON c.course_id = sc.course_id
      ${whereSql}
      ORDER BY sc.issued_at DESC, sc.certificate_id DESC
    `);

    const page = paginateCollection(req, result.recordset);
    return res.json({ items: page.data, data: page.data, ...(page.pagination ? { pagination: page.pagination } : {}) });
  } catch (err) {
    return next(err);
  }
});

async function prepareCertificateUploadFile(file) {
  if (!file) return { status: 400, code: 'VALIDATION_ERROR', message: 'Dokumen sertifikat/penghargaan wajib diunggah.' };
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!allowedExtensions.has(ext)) {
    cleanFile(file);
    return { status: 400, code: 'INVALID_FILE', message: 'Format file harus PDF, PNG, JPG, WEBP, atau dokumen Office.' };
  }
  if (!(await hasExpectedFileSignature(file.path, ext))) {
    cleanFile(file);
    return { status: 400, code: 'INVALID_FILE_SIGNATURE', message: 'Isi file tidak sesuai dengan ekstensi dokumen yang diizinkan.' };
  }
  if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
    const webpConversion = await convertDiskImageToWebP(file.path);
    if (webpConversion) {
      file.path = webpConversion.filePath;
      file.filename = webpConversion.filename;
      file.mimetype = webpConversion.mimeType;
      file.size = webpConversion.size;
    }
  }
  return null;
}

async function resolveCertificateCourse(courseId, user) {
  if (!courseId) return { courseTitle: null, courseCode: null };
  const courseRes = await pool.request()
    .input('course_id', sql.BigInt, courseId)
    .query('SELECT course_id, course_code, title, created_by, assigned_trainer_npk FROM dbo.courses WHERE course_id = @course_id');
  const courseRow = courseRes.recordset[0];
  if (!courseRow) return { error: { status: 404, code: 'NOT_FOUND', message: 'Course tidak ditemukan.' } };
  if (String(user?.role || '').toLowerCase() === 'teacher') {
    const actor = String(user?.sub || '');
    if (String(courseRow.created_by || '') !== actor && String(courseRow.assigned_trainer_npk || '') !== actor) {
      return { error: { status: 403, code: 'FORBIDDEN', message: 'Anda tidak berhak menerbitkan sertifikat untuk course ini.' } };
    }
  }
  return { courseTitle: courseRow.title, courseCode: courseRow.course_code };
}

async function notifyCertificateRecipient({ studentNpk, awardType, title, courseTitle, issuerNpk, issuerName, actorRole }) {
  const labelMap = { award: 'Penghargaan', document: 'Dokumen' };
  const typeLabel = labelMap[awardType] || 'Sertifikat';
  const courseClause = courseTitle ? ` untuk course ${courseTitle}` : '';
  const notifTitle = `${typeLabel} Baru: ${title}`;
  const notifMessage = `Anda menerima ${typeLabel.toLowerCase()} "${title}"${courseClause} dari ${issuerName}. Buka menu Riwayat untuk melihat dan mengunduh dokumen.`;
  try {
    await pool.request()
      .input('audience_role', sql.VarChar(20), 'student')
      .input('recipient_npk', sql.VarChar(50), String(studentNpk))
      .input('category', sql.VarChar(30), 'course')
      .input('priority', sql.VarChar(20), 'important')
      .input('title', sql.NVarChar(180), notifTitle.slice(0, 180))
      .input('message', sql.NVarChar(2000), notifMessage.slice(0, 2000))
      .input('sender_npk', sql.VarChar(50), issuerNpk)
      .input('sender_role', sql.VarChar(20), String(actorRole || 'staff'))
      .input('sender_name', sql.NVarChar(150), issuerName)
      .query(`
        INSERT INTO dbo.lms_notifications (
          audience_role, recipient_npk, title, message, category, priority,
          sender_npk, sender_role, sender_name, email_requested, show_popup
        )
        VALUES (
          @audience_role, @recipient_npk, @title, @message, @category, @priority,
          @sender_npk, @sender_role, @sender_name, 0, 1
        )
      `);
    publishNotificationEvent({
      roles: ['student'],
      recipientNpk: String(studentNpk),
      type: 'notification_created',
      showPopup: true
    });
  } catch (_notifErr) {
    // Non-blocking notification failure
  }
}

// Issues a certificate/award/document: verifies magic bytes, converts images to WebP, saves DB record,
// and dispatches a best-effort popup notification to the recipient student.
router.post('/', trustedWriteOrigin, allowRoles('admin', 'teacher'), uploadLimiter, materialUpload.single('file'), async (req, res, next) => {
  try {
    const fileError = await prepareCertificateUploadFile(req.file);
    if (fileError) return res.status(fileError.status).json({ error: { code: fileError.code, message: fileError.message } });

    const parsed = certificateBodySchema.safeParse(req.body || {});
    if (!parsed.success) {
      cleanFile(req.file);
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Data sertifikat tidak valid.' }
      });
    }

    const { student_id, course_id, award_type, title, certificate_no, description } = parsed.data;
    const studentPool = getStudentManagementPool();
    const [studentRows] = await studentPool.execute(
      "SELECT student_id, npk AS employee_npk, fullname FROM student_accounts WHERE student_id = ? AND account_type = 'student' LIMIT 1",
      [Number(student_id)]
    );
    const student = studentRows[0];
    if (!student) {
      cleanFile(req.file);
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Student tidak ditemukan.' } });
    }

    const courseCtx = await resolveCertificateCourse(course_id, req.user);
    if (courseCtx.error) {
      cleanFile(req.file);
      return res.status(courseCtx.error.status).json({ error: { code: courseCtx.error.code, message: courseCtx.error.message } });
    }
    const { courseTitle, courseCode } = courseCtx;

    // Enforce 100% course completion eligibility before issuing any certificate/award/document.
    if (!(await checkStudentCompletionEligibility(student.student_id, courseCode))) {
      cleanFile(req.file);
      return res.status(400).json({
        error: {
          code: 'ELIGIBILITY_REQUIRED',
          message: courseTitle
            ? `Student belum menyelesaikan course "${courseTitle}" 100%, sehingga belum dapat diberikan sertifikat/penghargaan.`
            : 'Hanya student yang telah menyelesaikan minimal 1 course 100% yang dapat diberikan sertifikat/penghargaan.'
        }
      });
    }

    const issuerNpk = String(req.user?.sub || '').trim() || 'STAFF';
    const issuerName = String(req.user?.name || req.user?.sub || 'Pengajar / Admin').trim().slice(0, 150);
    const storedFileName = path.basename(req.file.filename);
    const safeOriginal = sanitizeFilename(req.file.originalname);

    const inserted = await pool.request()
      .input('student_id', sql.BigInt, student.student_id)
      .input('student_npk', sql.VarChar(50), String(student.employee_npk))
      .input('student_name', sql.NVarChar(150), String(student.fullname))
      .input('course_id', sql.BigInt, course_id || null)
      .input('course_title', sql.NVarChar(200), courseTitle)
      .input('title', sql.NVarChar(200), title)
      .input('award_type', sql.VarChar(40), award_type)
      .input('certificate_no', sql.VarChar(80), certificate_no || null)
      .input('description', sql.NVarChar(1000), description || null)
      .input('file_path', sql.NVarChar(500), storedFileName)
      .input('original_filename', sql.NVarChar(255), safeOriginal)
      .input('mime_type', sql.VarChar(100), String(req.file.mimetype || 'application/octet-stream').slice(0, 100))
      .input('file_size', sql.BigInt, Number(req.file.size || 0))
      .input('issued_by_npk', sql.VarChar(50), issuerNpk)
      .input('issued_by_name', sql.NVarChar(150), issuerName)
      .query(`
        INSERT INTO dbo.student_certificates (
          student_id, student_npk, student_name, course_id, course_title,
          title, award_type, certificate_no, description, file_path,
          original_filename, mime_type, file_size, issued_by_npk, issued_by_name
        )
        OUTPUT INSERTED.*
        VALUES (
          @student_id, @student_npk, @student_name, @course_id, @course_title,
          @title, @award_type, @certificate_no, @description, @file_path,
          @original_filename, @mime_type, @file_size, @issued_by_npk, @issued_by_name
        )
      `);

    await notifyCertificateRecipient({
      studentNpk: student.employee_npk,
      awardType: award_type,
      title,
      courseTitle,
      issuerNpk,
      issuerName,
      actorRole: req.user?.role
    });

    return res.status(201).json({ data: inserted.recordset[0] });
  } catch (err) {
    cleanFile(req.file);
    return next(err);
  }
});

// Serves a certificate file after ownership/course-scope checks; non-previewable types are forced to attachment.
router.get('/:id/file', allowRoles('admin', 'teacher', 'student'), async (req, res, next) => {
  const certId = z.coerce.number().int().positive().safeParse(req.params.id);
  if (!certId.success) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sertifikat tidak ditemukan.' } });
  }
  try {
    const result = await pool.request()
      .input('id', sql.BigInt, certId.data)
      .query(`SELECT sc.student_id, sc.course_id, sc.issued_by_npk, sc.file_path, sc.original_filename, sc.mime_type,
        c.created_by AS course_created_by, c.assigned_trainer_npk AS course_trainer_npk
        FROM dbo.student_certificates sc
        LEFT JOIN dbo.courses c ON c.course_id = sc.course_id
        WHERE sc.certificate_id = @id`);
    const row = result.recordset[0];
    if (!row) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sertifikat tidak ditemukan.' } });
    }
    const role = String(req.user?.role || '').toLowerCase();
    const actor = String(req.user?.sub || '');
    if (role === 'student' && Number(row.student_id) !== Number(req.user?.student_id)) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Anda tidak berhak mengakses sertifikat ini.' } });
    }
    if (role === 'teacher'
      && String(row.issued_by_npk || '') !== actor
      && String(row.course_created_by || '') !== actor
      && String(row.course_trainer_npk || '') !== actor) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Anda tidak berhak mengakses sertifikat course lain.' } });
    }
    const fullPath = fileOnDisk(row.file_path);
    const hasFile = fullPath
      ? await fs.promises.access(fullPath, fs.constants.R_OK).then(() => true, () => false)
      : false;
    if (!hasFile) {
      return res.status(404).json({ error: { code: 'FILE_MISSING', message: 'File dokumen tidak tersedia di server.' } });
    }
    const disposition = String(req.query.download || '') === '1' ? 'attachment' : 'inline';
    const ext = path.extname(String(row.file_path || '')).toLowerCase();
    const safeMimeMap = {
      '.pdf': 'application/pdf',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif'
    };
    const safeMime = safeMimeMap[ext] || 'application/octet-stream';
    const finalDisposition = safeMimeMap[ext] ? disposition : 'attachment';
    res.setHeader('Content-Type', safeMime);
    res.setHeader('Content-Disposition', `${finalDisposition}; filename="${sanitizeFilename(row.original_filename)}"`);
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(fullPath);
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', trustedWriteOrigin, allowRoles('admin', 'teacher'), async (req, res, next) => {
  const certId = z.coerce.number().int().positive().safeParse(req.params.id);
  if (!certId.success) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sertifikat tidak ditemukan.' } });
  }
  try {
    const existing = await pool.request()
      .input('id', sql.BigInt, certId.data)
      .query('SELECT certificate_id, file_path, issued_by_npk FROM dbo.student_certificates WHERE certificate_id = @id');
    const row = existing.recordset[0];
    if (!row) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Sertifikat tidak ditemukan.' } });
    }
    if (String(req.user?.role || '').toLowerCase() !== 'admin' && row.issued_by_npk !== String(req.user?.sub || '')) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Anda hanya dapat menghapus sertifikat yang Anda kirim.' } });
    }

    await pool.request().input('id', sql.BigInt, certId.data).query('DELETE FROM dbo.student_certificates WHERE certificate_id = @id');
    const fullPath = fileOnDisk(row.file_path);
    if (fullPath) fs.promises.unlink(fullPath).catch(() => {});
    return res.json({ data: { deleted: true, certificate_id: certId.data } });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

