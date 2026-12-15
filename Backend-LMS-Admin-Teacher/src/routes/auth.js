const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { ipKeyGenerator } = require('express-rate-limit');
const { z } = require('zod');
const { buildLimiter, uploadLimiter } = require('../middleware/rate-limit');
const { login, issueToken, setSsoCookie, clearSsoCookie } = require('../services/auth');
const { authenticate, allowRoles } = require('../middleware/auth');
const env = require('../config/env');
const { pool, sql } = require('../config/database');
const { ensureTeacherShadowAccount, getStudentManagementPool } = require('../services/student-auth');
const { getRoleAccessProfile } = require('../services/role-permissions');
const { courseCoverUpload } = require('../middleware/forum-upload');
const {
  AVATAR_PREFIX,
  AVATAR_FILENAME_REGEX,
  resolveAvatarFilePath,
  saveAccountAvatar,
  deleteAccountAvatar
} = require('../services/avatar');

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
  message: 'Terlalu banyak percobaan masuk untuk akun ini. Coba lagi setelah 15 menit.',
  keyGenerator: req => `${ipKeyGenerator(req.ip)}:${crypto.createHash('sha256').update(String(req.body?.npk || '').trim().toLowerCase()).digest('hex')}`
});
const loginSchema = z.object({
  npk: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(200),
  rememberMe: z.boolean().optional().default(false)
});

router.post('/login', loginLimiter, async (req, res, next) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'NPK dan kata sandi wajib diisi.' } });
  try {
    const result = await login(parsed.data.npk, parsed.data.password, { rememberMe: parsed.data.rememberMe });
    if (!result) return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'NPK atau kata sandi salah.' } });
    const accessProfile = await getRoleAccessProfile(result.user.role);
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

router.post('/student-mode', authenticate, allowRoles('teacher'), async (req, res, next) => {
  if (!hasOrigin(req, env.FRONTEND_ORIGIN)) {
    return res.status(403).json({ error: { code: 'UNTRUSTED_ORIGIN', message: 'Permintaan mode belajar berasal dari halaman yang tidak diizinkan.' } });
  }
  try {
    const result = await pool.request().input('npk', sql.VarChar(50), req.user.sub)
      .query(`SELECT employee_npk,fullname,status,role FROM dbo.employee_accounts
        WHERE employee_npk=@npk AND role='teacher' AND status='active'`);
    const teacher = result.recordset[0];
    if (!teacher) return res.status(403).json({ error: { code: 'TEACHER_INACTIVE', message: 'Akun teacher tidak aktif atau role sudah berubah.' } });
    const studentId = await ensureTeacherShadowAccount({ npk: teacher.employee_npk, fullname: teacher.fullname });
    const token = issueToken({
      sub: teacher.employee_npk, role: 'student', name: teacher.fullname, student_id: studentId,
      mode: 'teacher_student', source_role: 'teacher'
    }, '30m');
    setSsoCookie(res, token);
    return res.json({ redirectUrl: env.STUDENT_APP_URL, expiresIn: 1800 });
  } catch (error) { next(error); }
});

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

router.get('/avatars/:filename', async (req, res, next) => {
  const filename = z.string().regex(AVATAR_FILENAME_REGEX).safeParse(req.params.filename);
  if (!filename.success) return res.sendStatus(404);
  try {
    const filePath = resolveAvatarFilePath(`${AVATAR_PREFIX}${filename.data}`);
    if (!filePath) return res.sendStatus(404);
    await fs.access(filePath);
    res.set({
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff'
    });
    res.type(path.extname(filePath));
    res.sendFile(filePath, error => { if (error && !res.headersSent) next(error); });
  } catch (error) {
    if (error.code === 'ENOENT') return res.sendStatus(404);
    next(error);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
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
    } catch {}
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
    if (req.user?.scope !== 'reviewer_portal' && (!record || record.status !== 'active')) {
      clearSsoCookie(res);
      return res.status(401).json({ error: { code: 'SESSION_INVALID', message: 'Akun tidak ditemukan atau tidak aktif. Silakan masuk kembali.' } });
    }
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
  } catch (error) {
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
  const bcrypt = require('bcryptjs');
  const { pool, sql } = require('../config/database');
  const profileSchema = z.object({
    fullname: z.string().trim().min(2).max(150),
    email: z.string().trim().email().max(254),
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
      const match = await bcrypt.compare(currentPassword, currentHash);
      if (!match) {
        return res.status(401).json({ error: { code: 'INVALID_PASSWORD', message: 'Kata sandi saat ini salah.' } });
      }
      newHash = await bcrypt.hash(newPassword, 12);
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

module.exports = router;

