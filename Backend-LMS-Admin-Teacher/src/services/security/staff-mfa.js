// Manages TOTP MFA enrollment, verification, recovery codes, and challenge tokens.
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const env = require('../../config/env');
const { pool, sql } = require('../../config/database');
const { sendTwoFactorOtpEmail } = require('../mail/account-mail');

const OTP_EXPIRES_MINUTES = 5;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS = 3;
const BASE_LOCKOUT_MINUTES = 5;
const MAX_LOCKOUT_MINUTES = 1440;

function isValidEmailAddress(value) {
  const v = String(value || '').trim();
  if (!v || v.length > 254 || /\s/.test(v)) return false;
  const at = v.indexOf('@');
  if (at < 1 || v.slice(at + 1).includes('@')) return false;
  const domain = v.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  return dot > 0 && dot < domain.length - 1;
}

function hashStaffOtpCode(npk, code, purpose = 'login') {
  return crypto
    .createHmac('sha256', `${env.JWT_SECRET}|dls-staff-email-otp`)
    .update(`${String(npk)}|${purpose}|${String(code)}`)
    .digest('hex');
}

function calculateLockoutMinutes(level) {
  const safe = Math.max(1, Math.min(10, Number(level) || 1));
  return Math.min(MAX_LOCKOUT_MINUTES, BASE_LOCKOUT_MINUTES * 2 ** (safe - 1));
}

function getStaffLockoutState(row) {
  const lockedUntilMs = row?.two_factor_locked_until ? new Date(row.two_factor_locked_until).getTime() : 0;
  const remaining = Math.max(0, Math.ceil((lockedUntilMs - Date.now()) / 1000));
  return {
    locked: remaining > 0,
    remainingSeconds: remaining,
    lockoutLevel: Number(row?.two_factor_lockout_level || 0),
    failedAttempts: Number(row?.two_factor_failed_attempts || 0),
    maxAttempts: MAX_ATTEMPTS,
  };
}

function issuePendingMfaToken({ npk, role, name, rememberMe }) {
  return jwt.sign(
    {
      sub: String(npk),
      role: String(role),
      name: String(name || npk),
      rememberMe: Boolean(rememberMe),
      purpose: 'staff_mfa_pending',
    },
    env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '5m', issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE }
  );
}

function verifyPendingMfaToken(token) {
  const claims = jwt.verify(String(token || ''), env.JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
  if (claims?.purpose !== 'staff_mfa_pending' || !claims.sub) {
    throw new Error('INVALID_MFA_TOKEN');
  }
  return claims;
}

async function getResendCooldownSeconds(npk, purpose = 'login') {
  const res = await pool
    .request()
    .input('npk', sql.VarChar(50), String(npk))
    .input('purpose', sql.VarChar(30), purpose)
    .query(
      `SELECT TOP 1 sent_at FROM dbo.staff_2fa_email_otps WHERE employee_npk=@npk AND purpose=@purpose ORDER BY otp_id DESC`
    );
  const sentAt = res.recordset[0]?.sent_at;
  if (!sentAt) return 0;
  const elapsed = Math.floor((Date.now() - new Date(sentAt).getTime()) / 1000);
  return Math.max(0, RESEND_COOLDOWN_SECONDS - elapsed);
}

function maskEmail(email) {
  const value = String(email || '').trim();
  if (!value.includes('@')) return '***';
  const [local, domain] = value.split('@', 2);
  const vis = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${vis}${'*'.repeat(Math.max(2, local.length - vis.length))}@${domain}`;
}

async function issueAndSendStaffOtp(account, purpose = 'login') {
  const npk = String(account?.employee_npk || account?.npk || '').trim();
  const email = String(account?.email || '').trim();
  if (!npk || !isValidEmailAddress(email)) {
    const err = new Error('Email akun belum valid. Perbarui email profil Anda terlebih dahulu.');
    err.status = 400;
    throw err;
  }

  const cooldown = await getResendCooldownSeconds(npk, purpose);
  if (cooldown > 0) {
    const err = new Error(`Tunggu ${cooldown} detik sebelum mengirim ulang kode OTP.`);
    err.status = 429;
    err.cooldownSeconds = cooldown;
    throw err;
  }

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  const codeHash = hashStaffOtpCode(npk, code, purpose);
  const expiresAt = new Date(Date.now() + OTP_EXPIRES_MINUTES * 60 * 1000);

  await sendTwoFactorOtpEmail({
    to: email,
    fullname: account.fullname || account.name || npk,
    npk,
    code,
    purpose,
    expiresMinutes: OTP_EXPIRES_MINUTES,
  });

  await pool
    .request()
    .input('npk', sql.VarChar(50), npk)
    .input('purpose', sql.VarChar(30), purpose)
    .query(
      `UPDATE dbo.staff_2fa_email_otps SET consumed_at=SYSUTCDATETIME() WHERE employee_npk=@npk AND purpose=@purpose AND consumed_at IS NULL`
    );

  await pool
    .request()
    .input('npk', sql.VarChar(50), npk)
    .input('hash', sql.Char(64), codeHash)
    .input('purpose', sql.VarChar(30), purpose)
    .input('exp', sql.DateTime2, expiresAt)
    .query(
      `INSERT INTO dbo.staff_2fa_email_otps(employee_npk, code_hash, purpose, expires_at) VALUES(@npk, @hash, @purpose, @exp)`
    );

  return {
    maskedEmail: maskEmail(email),
    cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    expiresMinutes: OTP_EXPIRES_MINUTES,
  };
}

async function verifyAndConsumeStaffOtp(npk, code, purpose = 'login') {
  const digits = String(code || '').replaceAll(/\D+/g, '');
  if (!/^\d{6}$/.test(digits)) return false;

  const expectedHash = hashStaffOtpCode(npk, digits, purpose);
  const res = await pool.request().input('npk', sql.VarChar(50), String(npk)).input('purpose', sql.VarChar(30), purpose)
    .query(`
      SELECT TOP 1 otp_id, code_hash, expires_at
      FROM dbo.staff_2fa_email_otps
      WHERE employee_npk=@npk AND purpose=@purpose AND consumed_at IS NULL
      ORDER BY otp_id DESC
    `);
  const row = res.recordset[0];
  if (!row) return false;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await pool
      .request()
      .input('id', sql.BigInt, row.otp_id)
      .query('UPDATE dbo.staff_2fa_email_otps SET consumed_at=SYSUTCDATETIME() WHERE otp_id=@id');
    return false;
  }

  const a = Buffer.from(String(row.code_hash || ''), 'utf8');
  const b = Buffer.from(expectedHash, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  const upd = await pool
    .request()
    .input('id', sql.BigInt, row.otp_id)
    .query('UPDATE dbo.staff_2fa_email_otps SET consumed_at=SYSUTCDATETIME() WHERE otp_id=@id AND consumed_at IS NULL');
  return Boolean(upd.rowsAffected?.[0] === 1);
}

async function recordStaffOtpFailure(npk) {
  const rowRes = await pool
    .request()
    .input('npk', sql.VarChar(50), String(npk))
    .query(
      `SELECT TOP 1 two_factor_failed_attempts, two_factor_lockout_level FROM dbo.employee_accounts WHERE employee_npk=@npk`
    );
  const row = rowRes.recordset[0];
  if (!row)
    return { locked: false, attemptsLeft: MAX_ATTEMPTS, lockoutMinutes: 0, remainingSeconds: 0, lockoutLevel: 0 };

  let attempts = Number(row.two_factor_failed_attempts || 0) + 1;
  let level = Number(row.two_factor_lockout_level || 0);
  let lockedUntil = null;
  let justLocked = false;
  let lockMinutes = 0;

  if (attempts >= MAX_ATTEMPTS) {
    level += 1;
    lockMinutes = calculateLockoutMinutes(level);
    lockedUntil = new Date(Date.now() + lockMinutes * 60 * 1000);
    attempts = 0;
    justLocked = true;
  }

  await pool
    .request()
    .input('npk', sql.VarChar(50), String(npk))
    .input('attempts', sql.Int, attempts)
    .input('level', sql.Int, level)
    .input('until', sql.DateTime2, lockedUntil)
    .query(
      `UPDATE dbo.employee_accounts SET two_factor_failed_attempts=@attempts, two_factor_lockout_level=@level, two_factor_locked_until=@until WHERE employee_npk=@npk`
    );

  return {
    locked: justLocked,
    lockoutMinutes: lockMinutes,
    remainingSeconds: justLocked ? lockMinutes * 60 : 0,
    lockoutLevel: level,
    failedAttempts: attempts,
    attemptsLeft: justLocked ? 0 : MAX_ATTEMPTS - attempts,
    maxAttempts: MAX_ATTEMPTS,
  };
}

async function resetStaffOtpLockout(npk) {
  await pool
    .request()
    .input('npk', sql.VarChar(50), String(npk))
    .query(
      `UPDATE dbo.employee_accounts SET two_factor_failed_attempts=0, two_factor_lockout_level=0, two_factor_locked_until=NULL WHERE employee_npk=@npk`
    );
}

module.exports = {
  isValidEmailAddress,
  maskEmail,
  hashStaffOtpCode,
  calculateLockoutMinutes,
  getStaffLockoutState,
  issuePendingMfaToken,
  verifyPendingMfaToken,
  getResendCooldownSeconds,
  issueAndSendStaffOtp,
  verifyAndConsumeStaffOtp,
  recordStaffOtpFailure,
  resetStaffOtpLockout,
};
