const express = require('express');
const crypto = require('node:crypto');
const { ipKeyGenerator } = require('express-rate-limit');
const { z } = require('zod');
const { buildLimiter } = require('../middleware/rate-limit');
const { login, issueToken, setSsoCookie, clearSsoCookie } = require('../services/auth');
const { authenticate, allowRoles } = require('../middleware/auth');
const env = require('../config/env');
const { pool, sql } = require('../config/database');
const { ensureTeacherShadowAccount } = require('../services/student-auth');
const { getRoleAccessProfile } = require('../services/role-permissions');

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

function hasOrigin(req, expectedUrl) {
  const origin = req.get('origin');
  if (!origin) return false;
  try {
    const u = new URL(expectedUrl);
    const allowed = [u.origin];
    if (u.hostname === '127.0.0.1') allowed.push(`${u.protocol}//localhost:${u.port}`);
    if (u.hostname === 'localhost') allowed.push(`${u.protocol}//127.0.0.1:${u.port}`);
    return allowed.includes(new URL(origin).origin);
  } catch { return false; }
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

router.get('/me', authenticate, async (req, res, next) => {
  if (req.user.role === 'student') {
    const accessProfile = await getRoleAccessProfile('student');
    return res.json({
      user: {
        npk: req.user.sub,
        name: req.user.name || req.user.sub,
        email: '',
        role: 'student',
        canAccessStaffPortal: accessProfile.canAccessStaffPortal,
        permissions: accessProfile.permissions
      }
    });
  }
  try {
    const result = await pool.request()
      .input('npk', sql.VarChar(50), req.user.sub)
      .query(`SELECT employee_npk, fullname, email, role, status FROM dbo.employee_accounts WHERE employee_npk = @npk`);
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
        canAccessStaffPortal: accessProfile.canAccessStaffPortal,
        permissions: accessProfile.permissions
      }
    });
  }
});

router.put('/profile', authenticate, allowRoles('admin', 'teacher', 'reviewer'), async (req, res, next) => {
  const bcrypt = require('bcryptjs');
  const { pool, sql } = require('../config/database');
  const profileSchema = z.object({
    fullname: z.string().trim().min(2).max(150),
    email: z.string().trim().email().max(254).optional(),
    currentPassword: z.string().optional(),
    newPassword: z.string().min(8).max(200).optional(),
  });

  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Data yang dikirim tidak valid.' } });
  }

  const { fullname, email, currentPassword, newPassword } = parsed.data;
  const npk = req.user.sub;

  try {
    // Cari akun sekarang
    const accountResult = await pool.request()
      .input('npk', sql.VarChar(50), npk)
      .query(`SELECT password_hash FROM dbo.employee_accounts WHERE employee_npk = @npk`);
    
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
      .input('name', sql.NVarChar(150), fullname);

    let query = `UPDATE dbo.employee_accounts SET fullname = @name`;
    if (email) {
      reqUpdate.input('email', sql.NVarChar(254), email);
      query += `, email = @email`;
    }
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
        email: email || '',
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

