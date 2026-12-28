const express = require('express');
const crypto = require('node:crypto');
const { ipKeyGenerator } = require('express-rate-limit');
const { z } = require('zod');
const { buildLimiter, uploadLimiter } = require('../middleware/rate-limit');
const { login, issueToken, setSsoCookie, clearSsoCookie } = require('../services/auth');
const { authenticate, allowRoles } = require('../middleware/auth');
const env = require('../config/env');
const { pool, sql } = require('../config/database');
const { ensureTeacherShadowAccount, getStudentManagementPool } = require('../services/student-auth');
const { getRoleAccessProfile } = require('../services/role-permissions');
const { sendTwoFactorOtpEmail } = require('../services/account-mail');
const { courseCoverUpload } = require('../middleware/forum-upload');
const {
  AVATAR_PREFIX,
  AVATAR_FILENAME_REGEX,
  resolveAvatarFilePath,
  saveAccountAvatar,
  deleteAccountAvatar
} = require('../services/avatar');
const { sendImmutableMediaFile } = require('../services/static-media');
const { logAppEvent } = require('../services/app-logger');

// Returns true when all required staff profile fields are populated.
function isStaffProfileComplete(rec) {
  if (!rec) return false;
  return Boolean(
    String(rec.fullname || '').trim() &&
    String(rec.email || '').trim() &&
    String(rec.department || '').trim() &&
    String(rec.position || '').trim() &&
    String(rec.phone_number || '').trim()
  );
}

const router = express.Router();
const loginLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  skipSuccessfulRequests: true,
  message: 'Terlalu banyak percobaan masuk untuk akun ini. Coba lagi setelah 15 menit.',
  keyGenerator: req => `${ipKeyGenerator(req.ip)}:${crypto.createHash('sha256').update(String(req.body?.npk || '').trim().toLowerCase()).digest('hex')}`
});
const loginSchema = z.object({
  npk: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(200),
  rememberMe: z.boolean().optional().default(false),
  portal: z.enum(['staff', 'student']).optional()
});

router.post('/login', loginLimiter, async (req, res, next) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'NPK dan kata sandi wajib diisi.' } });
  try {
    const result = await login(parsed.data.npk, parsed.data.password, { rememberMe: parsed.data.rememberMe });
    if (!result) return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'NPK atau kata sandi salah.' } });
    const accessProfile = await getRoleAccessProfile(result.user.role);
    if (parsed.data.portal === 'staff' && result.user.role !== 'student' && !accessProfile.canAccessStaffPortal) {
      return res.status(403).json({ error: { code: 'PORTAL_ACCESS_DENIED', message: 'Akun tidak memiliki akses ke portal ini.' } });
    }
    setSsoCookie(res, result.token, { rememberMe: parsed.data.rememberMe });
    res.json({
      ...result,
      user: {
        ...result.user,
        canAccessStaffPortal: accessProfile.canAccessStaffPortal,
        permissions: accessProfile.permissions
      }
    });
  } catch (error) { next(error); }
});

const { isAllowedOrigin } = require('../middleware/trusted-origin');

function hasOrigin(req, expectedUrl) {
  return isAllowedOrigin(req, [expectedUrl]);
}

// Switches an active teacher into a 30m student-portal preview session backed by a teacher_shadow account.
router.post('/student-mode', authenticate, allowRoles('teacher'), async (req, res, next) => {
  if (!hasOrigin(req, env.FRONTEND_ORIGIN)) {
    return res.status(403).json({ error: { code: 'UNTRUSTED_ORIGIN', message: 'Permintaan mode belajar berasal dari halaman yang tidak diizinkan.' } });
  }
  try {
    const result = await pool.request().input('npk', sql.VarChar(50), req.user.sub)
      .query(`SELECT employee_npk,fullname,email,department,position,phone_number,status,role FROM dbo.employee_accounts
        WHERE employee_npk=@npk AND role='teacher' AND status='active'`);
    const teacher = result.recordset[0];
    if (!teacher) return res.status(403).json({ error: { code: 'TEACHER_INACTIVE', message: 'Akun teacher tidak aktif atau role sudah berubah.' } });
    const studentId = await ensureTeacherShadowAccount({
      npk: teacher.employee_npk,
      fullname: teacher.fullname,
      email: teacher.email,
      department: teacher.department,
      position: teacher.position,
      phoneNumber: teacher.phone_number
    });
    const token = issueToken({
      sub: teacher.employee_npk, role: 'student', name: teacher.fullname, student_id: studentId,
      mode: 'teacher_student', source_role: 'teacher'
    }, '30m');
    setSsoCookie(res, token);
    return res.json({ redirectUrl: env.STUDENT_APP_URL, expiresIn: 1800 });
  } catch (error) { next(error); }
});

// Returns from teacher_student study mode back to the staff portal after verifying origin and active teacher status.
router.post('/teacher-mode', authenticate, allowRoles('student'), async (req, res, next) => {
  if (!hasOrigin(req, env.STUDENT_APP_URL)) {
    return res.status(403).json({ error: { code: 'UNTRUSTED_ORIGIN', message: 'Permintaan kembali ke portal teacher berasal dari halaman yang tidak diizinkan.' } });
  }
  if (req.user.mode !== 'teacher_student' || req.user.source_role !== 'teacher') {
    return res.status(403).json({ error: { code: 'TEACHER_MODE_REQUIRED', message: 'Sesi ini bukan sesi belajar teacher.' } });
  }
  try {
    const result = await pool.request().input('npk', sql.VarChar(50), req.user.sub)
      .query(`SELECT employee_npk,fullname,email FROM dbo.employee_accounts
        WHERE employee_npk=@npk AND role='teacher' AND status='active'`);
    const teacher = result.recordset[0];
    if (!teacher) return res.status(403).json({ error: { code: 'TEACHER_INACTIVE', message: 'Akun teacher tidak aktif lagi.' } });
    const token = issueToken({ sub: teacher.employee_npk, role: 'teacher', name: teacher.fullname }, env.JWT_TTL);
    setSsoCookie(res, token);
    return res.json({ redirectUrl: env.FRONTEND_ORIGIN });
  } catch (error) { next(error); }
});

// Serves immutable UUID-named avatar files; validates filename against AVATAR_FILENAME_REGEX to prevent traversal.
router.get('/avatars/:filename', async (req, res, next) => {
  const filename = z.string().regex(AVATAR_FILENAME_REGEX).safeParse(req.params.filename);
  if (!filename.success) return res.sendStatus(404);
  return sendImmutableMediaFile(res, next, resolveAvatarFilePath(`${AVATAR_PREFIX}${filename.data}`));
});

// Returns the active user profile plus resolved RBAC permissions; reviewer_portal tokens are pinned to materials.review.
router.get('/me', authenticate, async (req, res, _next) => {
  if (req.user.role === 'student') {
    const accessProfile = await getRoleAccessProfile('student');
    let stu = null;
    try {
      const mPool = getStudentManagementPool();
      if (mPool) {
        const [rows] = await mPool.execute(
          'SELECT fullname, email, department, position_name, avatar_path FROM student_accounts WHERE npk=? LIMIT 1',
          [req.user.sub]
        );
        stu = rows[0] || null;
      }
    } catch (lookupErr) {
      logAppEvent({ level: 'warn', action: 'AUTH', resource: 'USER', message: 'Student profile enrichment failed', user: req.user?.sub, error: lookupErr });
    }
    return res.json({
      user: {
        npk: req.user.sub,
        name: stu?.fullname || req.user.name || req.user.sub,
        email: stu?.email || '',
        department: stu?.department || '',
        position: stu?.position_name || '',
        avatar_path: stu?.avatar_path || null,
        profileComplete: Boolean(stu?.fullname && stu?.email && stu?.department && stu?.position_name),
        role: 'student',
        canAccessStaffPortal: accessProfile.canAccessStaffPortal,
        permissions: accessProfile.permissions
      }
    });
  }
  try {
    const result = await pool.request()
      .input('npk', sql.VarChar(50), req.user.sub)
      .query(`SELECT employee_npk, fullname, email, role, status, department, position, phone_number, avatar_path FROM dbo.employee_accounts WHERE employee_npk = @npk`);
    const record = result.recordset[0];
    const effectiveRole = record?.role || req.user.role;
    const accessProfile = req.user?.scope === 'reviewer_portal'
      ? { canAccessStaffPortal: false, permissions: ['materials.review'] }
      : await getRoleAccessProfile(effectiveRole);
    res.json({
      user: {
        npk: req.user.sub,
        name: record?.fullname || req.user.name,
        email: record?.email || '',
        department: record?.department || '',
        position: record?.position || '',
        phone_number: record?.phone_number || '',
        avatar_path: record?.avatar_path || null,
        profileComplete: req.user?.scope === 'reviewer_portal' ? true : isStaffProfileComplete(record),
        role: effectiveRole,
        canAccessStaffPortal: accessProfile.canAccessStaffPortal,
        permissions: accessProfile.permissions
      }
    });
  } catch {
    const accessProfile = await getRoleAccessProfile(req.user.role).catch(() => ({ canAccessStaffPortal: false, permissions: [] }));
    res.json({
      user: {
        npk: req.user.sub,
        name: req.user.name,
        role: req.user.role,
        profileComplete: true,
        canAccessStaffPortal: accessProfile.canAccessStaffPortal,
        permissions: accessProfile.permissions
      }
    });
  }
});

router.post('/profile/avatar', authenticate, uploadLimiter, courseCoverUpload.single('image'), async (req, res, next) => {
  try {
    const avatarPath = await saveAccountAvatar({
      npk: req.user.sub,
      isStudent: req.user.role === 'student',
      file: req.file
    });
    res.status(201).json({ avatarPath });
  } catch (error) {
    next(error);
  }
});

router.delete('/profile/avatar', authenticate, async (req, res, next) => {
  try {
    await deleteAccountAvatar({
      npk: req.user.sub,
      isStudent: req.user.role === 'student'
    });
    res.json({ deleted: true });
  } catch (error) { next(error); }
});

router.put('/profile', authenticate, allowRoles('admin', 'teacher', 'reviewer'), async (req, res, next) => {
  const bcrypt = require('bcrypt');
  const { pool, sql } = require('../config/database');
  const profileSchema = z.object({
    fullname: z.string().trim().min(2).max(150),
    email: z.string().trim().pipe(z.email().max(254)),
    department: z.string().trim().min(2).max(120),
    position: z.string().trim().min(2).max(120),
    phoneNumber: z.string().trim().min(6).max(30),
    currentPassword: z.string().optional(),
    newPassword: z.string().min(8).max(200).optional(),
  });

  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Lengkapi Nama, Email, Departemen, Jabatan, dan Nomor HP dengan benar.' } });
  }

  const { fullname, email, department, position, phoneNumber, currentPassword, newPassword } = parsed.data;
  const npk = req.user.sub;

  try {
    const accountResult = await pool.request()
      .input('npk', sql.VarChar(50), npk)
      .query(`SELECT password_hash, avatar_path FROM dbo.employee_accounts WHERE employee_npk = @npk`);

    if (!accountResult.recordset.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Akun tidak ditemukan.' } });
    }

    const currentHash = accountResult.recordset[0].password_hash;
    let newHash = null;

    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ error: { code: 'PASSWORD_REQUIRED', message: 'Kata sandi saat ini harus diisi untuk mengubah kata sandi baru.' } });
      }
      const { comparePassword } = require('../services/bcrypt-pool');
      const match = await comparePassword(currentPassword, currentHash);
      if (!match) {
        return res.status(401).json({ error: { code: 'INVALID_PASSWORD', message: 'Kata sandi saat ini salah.' } });
      }
      newHash = await bcrypt.hash(newPassword, 10);
    }

    const reqUpdate = pool.request()
      .input('npk', sql.VarChar(50), npk)
      .input('name', sql.NVarChar(150), fullname)
      .input('email', sql.NVarChar(254), email)
      .input('dept', sql.NVarChar(120), department)
      .input('pos', sql.NVarChar(120), position)
      .input('phone', sql.VarChar(30), phoneNumber);

    let query = `UPDATE dbo.employee_accounts SET fullname=@name, email=@email, department=@dept, position=@pos, phone_number=@phone, updated_at=SYSUTCDATETIME()`;
    if (newHash) {
      reqUpdate.input('hash', sql.VarChar(255), newHash);
      query += `, password_hash = @hash`;
    }
    query += ` WHERE employee_npk = @npk`;

    await reqUpdate.query(query);

    res.json({
      message: 'Profil berhasil diperbarui.',
      user: {
        npk,
        name: fullname,
        email,
        department,
        position,
        phone_number: phoneNumber,
        avatar_path: accountResult.recordset[0].avatar_path || null,
        profileComplete: true,
        role: req.user.role
      }
    });
  } catch (error) {
    next(error);
  }
});

router.post('/logout', (_req, res) => {
  clearSsoCookie(res);
  res.status(204).end();
});

const internalOtpLimiter = buildLimiter({ windowMs: 60 * 1000, max: 30 });
const internalOtpSchema = z.object({
  to: z.email().max(254),
  fullname: z.string().max(150).optional().default('Student'),
  npk: z.string().max(50).optional().default('-'),
  code: z.string().regex(/^\d{6}$/),
  purpose: z.enum(['login', 'enable_verify']).optional().default('login'),
  expiresMinutes: z.number().int().min(1).max(15).optional().default(5)
});

// Internal service-to-service endpoint used by Student Portal to dispatch 2FA OTP emails via SMTP.
router.post('/internal/send-2fa-otp', internalOtpLimiter, async (req, res, next) => {
  try {
    const provided = String(req.get('X-Internal-Secret') || '');
    const expected = crypto.createHmac('sha256', env.JWT_SECRET).update('dls-internal-2fa-otp').digest('hex');
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Akses internal ditolak.' } });
    }
    const parsed = internalOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Payload OTP tidak valid.' } });
    }
    await sendTwoFactorOtpEmail(parsed.data);
    return res.json({ sent: true });
  } catch (error) {
    if (error?.code === 'EMAIL_NOT_CONFIGURED') {
      return res.status(503).json({ error: { code: 'EMAIL_NOT_CONFIGURED', message: error.message } });
    }
    next(error);
  }
});

module.exports = router;

