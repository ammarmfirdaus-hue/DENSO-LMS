const express = require('express');
const crypto = require('node:crypto');
const { ipKeyGenerator } = require('express-rate-limit');
const { z } = require('zod');
const { buildLimiter, uploadLimiter } = require('../middleware/rate-limit');
const {
  login,
  issueToken,
  setSsoCookie,
  setRefreshCookie,
  clearSsoCookie,
  readRefreshCookie,
} = require('../services/auth');
const { authenticate, allowRoles } = require('../middleware/auth');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { pool, sql } = require('../config/database');
const { ensureTeacherShadowAccount, getStudentManagementPool } = require('../services/student-auth');
const { getRoleAccessProfile } = require('../services/role-permissions');
const { sendTwoFactorOtpEmail } = require('../services/mail/account-mail');
const {
  extractClientIp,
  extractUserAgent,
  createRefreshSession,
  rotateRefreshSession,
  revokeSessionById,
  revokeSessionByRefreshToken,
  revokeAllStaffSessions,
} = require('../services/auth-sessions');
const {
  isValidEmailAddress,
  maskEmail,
  getStaffLockoutState,
  issuePendingMfaToken,
  verifyPendingMfaToken,
  getResendCooldownSeconds,
  issueAndSendStaffOtp,
  verifyAndConsumeStaffOtp,
  recordStaffOtpFailure,
  resetStaffOtpLockout,
} = require('../services/security/staff-mfa');
const { courseCoverUpload } = require('../middleware/forum-upload');
const {
  AVATAR_PREFIX,
  AVATAR_FILENAME_REGEX,
  resolveAvatarFilePath,
  saveAccountAvatar,
  deleteAccountAvatar,
} = require('../services/media/avatar');
const { sendImmutableMediaFile } = require('../services/media/static-media');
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
  prefix: 'login',
  windowMs: 15 * 60 * 1000,
  limit: 8,
  skipSuccessfulRequests: true,
  message: 'Terlalu banyak percobaan masuk untuk akun ini. Coba lagi setelah 15 menit.',
  keyGenerator: (req) =>
    `${ipKeyGenerator(req.ip)}:${crypto
      .createHash('sha256')
      .update(
        String(req.body?.npk || '')
          .trim()
          .toLowerCase()
      )
      .digest('hex')}`,
});
const loginSchema = z.object({
  npk: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(200),
  rememberMe: z.boolean().optional().default(false),
  portal: z.enum(['staff', 'student']).optional(),
});

async function finalizeStaffLoginResponse(req, res, { user, rememberMe, accessProfile, tokenVersion }) {
  const session = await createRefreshSession({
    npk: user.npk,
    role: user.role,
    rememberMe,
    userAgent: extractUserAgent(req),
    ipAddress: extractClientIp(req),
    tokenVersion,
  });
  const token = issueToken(
    { sub: user.npk, role: user.role, name: user.name, sid: session.sessionId, ver: session.tokenVersion },
    env.JWT_TTL
  );
  setSsoCookie(res, token, { rememberMe });
  setRefreshCookie(res, session.refreshToken, { rememberMe });
  return {
    token,
    user: {
      ...user,
      canAccessStaffPortal: accessProfile.canAccessStaffPortal,
      permissions: accessProfile.permissions,
    },
  };
}

router.post('/login', loginLimiter, async (req, res, next) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'NPK dan kata sandi wajib diisi.' } });
  try {
    const result = await login(parsed.data.npk, parsed.data.password, { rememberMe: parsed.data.rememberMe });
    if (!result)
      return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'NPK atau kata sandi salah.' } });
    const accessProfile = await getRoleAccessProfile(result.user.role);
    if (parsed.data.portal === 'staff' && result.user.role !== 'student' && !accessProfile.canAccessStaffPortal) {
      return res
        .status(403)
        .json({ error: { code: 'PORTAL_ACCESS_DENIED', message: 'Akun tidak memiliki akses ke portal ini.' } });
    }
    const staffMfaEnforced =
      result.user.role !== 'student' &&
      (result.twoFactorEnabled || (env.ADMIN_MFA_REQUIRED === 'true' && result.user.role === 'admin'));
    if (parsed.data.portal === 'staff' && staffMfaEnforced) {
      const lockout = getStaffLockoutState(result.accountRow);
      if (lockout.locked) {
        return res.status(429).json({
          error: {
            code: 'MFA_LOCKED',
            message: `Verifikasi 2FA dikunci sementara (${Math.ceil(lockout.remainingSeconds / 60)} menit).`,
          },
          lockout,
        });
      }
      const otpInfo = await issueAndSendStaffOtp(result.accountRow, 'login');
      const pendingToken = issuePendingMfaToken({
        npk: result.user.npk,
        role: result.user.role,
        name: result.user.name,
        rememberMe: parsed.data.rememberMe,
      });
      return res.json({ requiresTwoFactor: true, method: 'email_otp', pendingToken, lockout, ...otpInfo });
    }
    if (result.user.role === 'student') {
      setSsoCookie(res, result.token, { rememberMe: parsed.data.rememberMe });
      return res.json({
        ...result,
        user: {
          ...result.user,
          canAccessStaffPortal: accessProfile.canAccessStaffPortal,
          permissions: accessProfile.permissions,
        },
      });
    }
    const payload = await finalizeStaffLoginResponse(req, res, {
      user: result.user,
      rememberMe: parsed.data.rememberMe,
      accessProfile,
      tokenVersion: result.tokenVersion || 1,
    });
    return res.json(payload);
  } catch (error) {
    next(error);
  }
});

const { isAllowedOrigin } = require('../middleware/trusted-origin');

function getAllowedCrossPortalOrigins(primaryUrl) {
  const extra = String(process.env.CORS_EXTRA_ORIGINS || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  return [primaryUrl, ...extra].filter(Boolean);
}

function resolveCrossPortalRedirect(req, configuredUrl, localPort) {
  try {
    const reqOrigin = new URL(String(req.get('origin') || ''));
    if (['127.0.0.1', 'localhost'].includes(reqOrigin.hostname.toLowerCase())) {
      return `${reqOrigin.protocol}//${reqOrigin.hostname}:${localPort}`;
    }
  } catch {
    /* fall back to configured URL */
  }
  return configuredUrl;
}

// Switches an active teacher into a 30m student-portal preview session backed by a teacher_shadow account.
router.post('/student-mode', authenticate, allowRoles('teacher'), async (req, res, next) => {
  if (!isAllowedOrigin(req, getAllowedCrossPortalOrigins(env.FRONTEND_ORIGIN))) {
    return res.status(403).json({
      error: {
        code: 'UNTRUSTED_ORIGIN',
        message: 'Permintaan mode belajar berasal dari halaman yang tidak diizinkan.',
      },
    });
  }
  try {
    const result = await pool.request().input('npk', sql.VarChar(50), req.user.sub)
      .query(`SELECT employee_npk,fullname,email,department,position,phone_number,status,role FROM dbo.employee_accounts
        WHERE employee_npk=@npk AND role='teacher' AND status='active'`);
    const teacher = result.recordset[0];
    if (!teacher)
      return res
        .status(403)
        .json({ error: { code: 'TEACHER_INACTIVE', message: 'Akun teacher tidak aktif atau role sudah berubah.' } });
    const studentId = await ensureTeacherShadowAccount({
      npk: teacher.employee_npk,
      fullname: teacher.fullname,
      email: teacher.email,
      department: teacher.department,
      position: teacher.position,
      phoneNumber: teacher.phone_number,
    });
    const token = issueToken(
      {
        sub: teacher.employee_npk,
        role: 'student',
        name: teacher.fullname,
        student_id: studentId,
        mode: 'teacher_student',
        source_role: 'teacher',
      },
      '30m'
    );
    setSsoCookie(res, token);
    return res.json({ redirectUrl: resolveCrossPortalRedirect(req, env.STUDENT_APP_URL, 8082), expiresIn: 1800 });
  } catch (error) {
    next(error);
  }
});

// Returns from teacher_student study mode back to the staff portal after verifying origin and active teacher status.
router.post('/teacher-mode', authenticate, allowRoles('student'), async (req, res, next) => {
  if (!isAllowedOrigin(req, getAllowedCrossPortalOrigins(env.STUDENT_APP_URL))) {
    return res.status(403).json({
      error: {
        code: 'UNTRUSTED_ORIGIN',
        message: 'Permintaan kembali ke portal teacher berasal dari halaman yang tidak diizinkan.',
      },
    });
  }
  if (req.user.mode !== 'teacher_student' || req.user.source_role !== 'teacher') {
    return res
      .status(403)
      .json({ error: { code: 'TEACHER_MODE_REQUIRED', message: 'Sesi ini bukan sesi belajar teacher.' } });
  }
  try {
    const result = await pool.request().input('npk', sql.VarChar(50), req.user.sub)
      .query(`SELECT employee_npk,fullname,email FROM dbo.employee_accounts
        WHERE employee_npk=@npk AND role='teacher' AND status='active'`);
    const teacher = result.recordset[0];
    if (!teacher)
      return res.status(403).json({ error: { code: 'TEACHER_INACTIVE', message: 'Akun teacher tidak aktif lagi.' } });
    const token = issueToken({ sub: teacher.employee_npk, role: 'teacher', name: teacher.fullname }, env.JWT_TTL);
    setSsoCookie(res, token);
    return res.json({ redirectUrl: resolveCrossPortalRedirect(req, env.FRONTEND_ORIGIN, 5173) });
  } catch (error) {
    next(error);
  }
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
      logAppEvent({
        level: 'warn',
        action: 'AUTH',
        resource: 'USER',
        message: 'Student profile enrichment failed',
        user: req.user?.sub,
        error: lookupErr,
      });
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
        permissions: accessProfile.permissions,
      },
    });
  }
  try {
    const result = await pool
      .request()
      .input('npk', sql.VarChar(50), req.user.sub)
      .query(
        `SELECT employee_npk, fullname, email, role, status, department, position, phone_number, avatar_path FROM dbo.employee_accounts WHERE employee_npk = @npk`
      );
    const record = result.recordset[0];
    const effectiveRole = record?.role || req.user.role;
    const accessProfile =
      req.user?.scope === 'reviewer_portal'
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
        permissions: accessProfile.permissions,
      },
    });
  } catch {
    const accessProfile = await getRoleAccessProfile(req.user.role).catch(() => ({
      canAccessStaffPortal: false,
      permissions: [],
    }));
    res.json({
      user: {
        npk: req.user.sub,
        name: req.user.name,
        role: req.user.role,
        profileComplete: true,
        canAccessStaffPortal: accessProfile.canAccessStaffPortal,
        permissions: accessProfile.permissions,
      },
    });
  }
});

router.post(
  '/profile/avatar',
  authenticate,
  uploadLimiter,
  courseCoverUpload.single('image'),
  async (req, res, next) => {
    try {
      const avatarPath = await saveAccountAvatar({
        npk: req.user.sub,
        isStudent: req.user.role === 'student',
        file: req.file,
      });
      res.status(201).json({ avatarPath });
    } catch (error) {
      next(error);
    }
  }
);

router.delete('/profile/avatar', authenticate, async (req, res, next) => {
  try {
    await deleteAccountAvatar({
      npk: req.user.sub,
      isStudent: req.user.role === 'student',
    });
    res.json({ deleted: true });
  } catch (error) {
    next(error);
  }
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
    return res.status(400).json({
      error: {
        code: 'INVALID_INPUT',
        message: 'Lengkapi Nama, Email, Departemen, Jabatan, dan Nomor HP dengan benar.',
      },
    });
  }

  const { fullname, email, department, position, phoneNumber, currentPassword, newPassword } = parsed.data;
  const npk = req.user.sub;

  try {
    const accountResult = await pool
      .request()
      .input('npk', sql.VarChar(50), npk)
      .query(`SELECT password_hash, avatar_path FROM dbo.employee_accounts WHERE employee_npk = @npk`);

    if (!accountResult.recordset.length) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Akun tidak ditemukan.' } });
    }

    const currentHash = accountResult.recordset[0].password_hash;
    let newHash = null;

    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({
          error: {
            code: 'PASSWORD_REQUIRED',
            message: 'Kata sandi saat ini harus diisi untuk mengubah kata sandi baru.',
          },
        });
      }
      const { comparePassword } = require('../services/security/bcrypt-pool');
      const match = await comparePassword(currentPassword, currentHash);
      if (!match) {
        return res.status(401).json({ error: { code: 'INVALID_PASSWORD', message: 'Kata sandi saat ini salah.' } });
      }
      newHash = await bcrypt.hash(newPassword, 10);
    }

    const reqUpdate = pool
      .request()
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
    if (newHash) {
      await revokeAllStaffSessions(npk, 'password_changed');
      const freshAccess = await getRoleAccessProfile(req.user.role);
      await finalizeStaffLoginResponse(req, res, {
        user: { npk, name: fullname, email, role: req.user.role },
        rememberMe: false,
        accessProfile: freshAccess,
      });
    }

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
        role: req.user.role,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const rawRefresh =
      readRefreshCookie(req) || (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : '');
    const rotated = await rotateRefreshSession(rawRefresh, {
      userAgent: extractUserAgent(req),
      ipAddress: extractClientIp(req),
    });
    if (!rotated.ok) {
      clearSsoCookie(res);
      return res.status(401).json({
        error: {
          code: rotated.reason || 'INVALID_REFRESH_TOKEN',
          message: rotated.reused
            ? 'Aktivitas sesi mencurigakan terdeteksi. Semua perangkat telah dikeluarkan demi keamanan.'
            : 'Sesi pembaruan telah berakhir. Silakan masuk kembali.',
        },
      });
    }
    const accessProfile = await getRoleAccessProfile(rotated.user.role);
    const accessToken = issueToken(
      {
        sub: rotated.user.npk,
        role: rotated.user.role,
        name: rotated.user.name,
        sid: rotated.sessionId,
        ver: rotated.tokenVersion,
      },
      env.JWT_TTL
    );
    setSsoCookie(res, accessToken, { rememberMe: rotated.rememberMe });
    setRefreshCookie(res, rotated.refreshToken, { rememberMe: rotated.rememberMe });
    return res.json({
      ok: true,
      user: {
        ...rotated.user,
        canAccessStaffPortal: accessProfile.canAccessStaffPortal,
        permissions: accessProfile.permissions,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.post('/2fa/verify', loginLimiter, async (req, res, next) => {
  const bodySchema = z.object({ pendingToken: z.string().min(10), code: z.string().regex(/^\d{6}$/) });
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Masukkan 6 digit angka kode OTP.' } });
  try {
    let pending;
    try {
      pending = verifyPendingMfaToken(parsed.data.pendingToken);
    } catch {
      return res.status(401).json({
        error: {
          code: 'MFA_SESSION_EXPIRED',
          message: 'Sesi verifikasi 2FA telah kedaluwarsa. Silakan masuk kembali.',
        },
      });
    }
    const accRes = await pool.request().input('npk', sql.VarChar(50), pending.sub)
      .query(`SELECT TOP 1 employee_npk, fullname, email, role, status, ISNULL(token_version, 1) AS token_version,
                     two_factor_failed_attempts, two_factor_lockout_level, two_factor_locked_until
              FROM dbo.employee_accounts WHERE employee_npk=@npk AND status='active'`);
    const acc = accRes.recordset[0];
    if (!acc) return res.status(401).json({ error: { code: 'ACCOUNT_INACTIVE', message: 'Akun tidak aktif.' } });
    const lock = getStaffLockoutState(acc);
    if (lock.locked)
      return res
        .status(429)
        .json({ error: { code: 'MFA_LOCKED', message: 'Verifikasi dikunci sementara.' }, lockout: lock });

    const ok = await verifyAndConsumeStaffOtp(acc.employee_npk, parsed.data.code, 'login');
    if (!ok) {
      const nextLock = await recordStaffOtpFailure(acc.employee_npk);
      const msg = nextLock.locked
        ? `Terlalu banyak percobaan gagal. Dikunci selama ${nextLock.lockoutMinutes} menit.`
        : `Kode OTP salah atau kedaluwarsa. Sisa percobaan: ${nextLock.attemptsLeft}.`;
      return res
        .status(nextLock.locked ? 429 : 401)
        .json({ error: { code: 'INVALID_OTP', message: msg }, lockout: nextLock });
    }
    await resetStaffOtpLockout(acc.employee_npk);
    const accessProfile = await getRoleAccessProfile(acc.role);
    const payload = await finalizeStaffLoginResponse(req, res, {
      user: { npk: acc.employee_npk, name: acc.fullname, email: acc.email, role: acc.role },
      rememberMe: pending.rememberMe,
      accessProfile,
      tokenVersion: Number(acc.token_version || 1),
    });
    return res.json(payload);
  } catch (error) {
    next(error);
  }
});

router.post('/2fa/resend', loginLimiter, async (req, res, next) => {
  const pendingToken = String(req.body?.pendingToken || '');
  try {
    let pending;
    try {
      pending = verifyPendingMfaToken(pendingToken);
    } catch {
      return res
        .status(401)
        .json({ error: { code: 'MFA_SESSION_EXPIRED', message: 'Sesi verifikasi 2FA kedaluwarsa.' } });
    }
    const accRes = await pool.request().input('npk', sql.VarChar(50), pending.sub)
      .query(`SELECT TOP 1 employee_npk, fullname, email, status, two_factor_failed_attempts, two_factor_lockout_level, two_factor_locked_until
              FROM dbo.employee_accounts WHERE employee_npk=@npk AND status='active'`);
    const acc = accRes.recordset[0];
    if (!acc) return res.status(401).json({ error: { code: 'ACCOUNT_INACTIVE', message: 'Akun tidak aktif.' } });
    const lock = getStaffLockoutState(acc);
    if (lock.locked)
      return res
        .status(429)
        .json({ error: { code: 'MFA_LOCKED', message: 'Verifikasi dikunci sementara.' }, lockout: lock });
    const sent = await issueAndSendStaffOtp(acc, 'login');
    return res.json({ ok: true, ...sent });
  } catch (error) {
    if (error?.status)
      return res.status(error.status).json({
        error: { code: 'OTP_RESEND_BLOCKED', message: error.message },
        cooldownSeconds: error.cooldownSeconds || 0,
      });
    next(error);
  }
});

router.get('/2fa/status', authenticate, allowRoles('admin', 'teacher', 'reviewer'), async (req, res, next) => {
  try {
    const accRes = await pool.request().input('npk', sql.VarChar(50), req.user.sub)
      .query(`SELECT TOP 1 email, ISNULL(two_factor_enabled, 0) AS two_factor_enabled, two_factor_method,
                     two_factor_failed_attempts, two_factor_lockout_level, two_factor_locked_until
              FROM dbo.employee_accounts WHERE employee_npk=@npk`);
    const row = accRes.recordset[0];
    const enabled = Boolean(row?.two_factor_enabled);
    const email = String(row?.email || '').trim();
    const resendCooldown = await getResendCooldownSeconds(req.user.sub, 'enable_verify').catch(() => 0);
    return res.json({
      enabled,
      method: enabled ? row?.two_factor_method || 'email_otp' : 'none',
      enforced: env.ADMIN_MFA_REQUIRED === 'true' && req.user.role === 'admin',
      hasEmail: isValidEmailAddress(email),
      maskedEmail: maskEmail(email),
      resendCooldown,
      lockout: getStaffLockoutState(row),
    });
  } catch (error) {
    next(error);
  }
});

router.post('/2fa/enable-request', authenticate, allowRoles('admin', 'teacher', 'reviewer'), async (req, res, next) => {
  try {
    const accRes = await pool
      .request()
      .input('npk', sql.VarChar(50), req.user.sub)
      .query(`SELECT TOP 1 employee_npk, fullname, email FROM dbo.employee_accounts WHERE employee_npk=@npk`);
    const acc = accRes.recordset[0];
    if (!acc) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Akun tidak ditemukan.' } });
    const sent = await issueAndSendStaffOtp(acc, 'enable_verify');
    return res.json({ ok: true, ...sent, message: `Kode OTP verifikasi telah dikirim ke ${sent.maskedEmail}.` });
  } catch (error) {
    if (error?.status)
      return res.status(error.status).json({
        error: { code: 'OTP_REQUEST_FAILED', message: error.message },
        cooldownSeconds: error.cooldownSeconds || 0,
      });
    next(error);
  }
});

router.post('/2fa/enable-confirm', authenticate, allowRoles('admin', 'teacher', 'reviewer'), async (req, res, next) => {
  const code = String(req.body?.code || '').trim();
  if (!/^\d{6}$/.test(code))
    return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Masukkan 6 digit angka kode OTP.' } });
  try {
    const ok = await verifyAndConsumeStaffOtp(req.user.sub, code, 'enable_verify');
    if (!ok)
      return res
        .status(400)
        .json({ error: { code: 'INVALID_OTP', message: 'Kode OTP salah atau sudah kedaluwarsa.' } });
    await pool
      .request()
      .input('npk', sql.VarChar(50), req.user.sub)
      .query(
        `UPDATE dbo.employee_accounts SET two_factor_enabled=1, two_factor_method='email_otp', updated_at=SYSUTCDATETIME() WHERE employee_npk=@npk`
      );
    await resetStaffOtpLockout(req.user.sub);
    return res.json({ ok: true, enabled: true, method: 'email_otp', message: '2FA Email OTP berhasil diaktifkan.' });
  } catch (error) {
    next(error);
  }
});

router.post('/2fa/disable', authenticate, allowRoles('admin', 'teacher', 'reviewer'), async (req, res, next) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    if (!currentPassword)
      return res.status(400).json({
        error: { code: 'PASSWORD_REQUIRED', message: 'Masukkan kata sandi saat ini untuk menonaktifkan 2FA.' },
      });
    const accRes = await pool
      .request()
      .input('npk', sql.VarChar(50), req.user.sub)
      .query(`SELECT TOP 1 password_hash FROM dbo.employee_accounts WHERE employee_npk=@npk`);
    const hash = accRes.recordset[0]?.password_hash;
    const { comparePassword } = require('../services/security/bcrypt-pool');
    if (!hash || !(await comparePassword(currentPassword, hash))) {
      return res.status(401).json({ error: { code: 'INVALID_PASSWORD', message: 'Kata sandi saat ini salah.' } });
    }
    await pool
      .request()
      .input('npk', sql.VarChar(50), req.user.sub)
      .query(
        `UPDATE dbo.employee_accounts SET two_factor_enabled=0, two_factor_method='none', updated_at=SYSUTCDATETIME() WHERE employee_npk=@npk`
      );
    await resetStaffOtpLockout(req.user.sub);
    return res.json({ ok: true, enabled: false, method: 'none', message: '2FA Email OTP dinonaktifkan.' });
  } catch (error) {
    next(error);
  }
});

router.post('/logout', async (req, res) => {
  const rawRefresh = readRefreshCookie(req);
  if (rawRefresh) await revokeSessionByRefreshToken(rawRefresh, 'logout').catch(() => {});
  const authHeader = String(req.get('authorization') || '').split(' ');
  const accessTok = authHeader[0] === 'Bearer' ? authHeader[1] : '';
  if (accessTok) {
    try {
      const claims = jwt.verify(accessTok, env.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
      });
      if (claims?.sid) await revokeSessionById(claims.sid, 'logout');
    } catch {
      /* ignore */
    }
  }
  clearSsoCookie(res);
  res.status(204).end();
});

router.post('/logout-all', authenticate, allowRoles('admin', 'teacher', 'reviewer'), async (req, res, next) => {
  try {
    await revokeAllStaffSessions(req.user.sub, 'logout_all');
    clearSsoCookie(res);
    return res.json({ ok: true, revokedAll: true, message: 'Semua sesi di perangkat lain telah dikeluarkan.' });
  } catch (error) {
    next(error);
  }
});

const internalOtpLimiter = buildLimiter({ prefix: 'internal_otp', windowMs: 60 * 1000, limit: 30 });
const internalOtpSchema = z.object({
  to: z.email().max(254),
  fullname: z.string().max(150).optional().default('Student'),
  npk: z.string().max(50).optional().default('-'),
  code: z.string().regex(/^\d{6}$/),
  purpose: z.enum(['login', 'enable_verify']).optional().default('login'),
  expiresMinutes: z.number().int().min(1).max(15).optional().default(5),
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
