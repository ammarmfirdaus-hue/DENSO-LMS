const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { sql, pool } = require('../config/database');
const env = require('../config/env');
const { authenticateStudent } = require('./student-auth');
const { comparePassword } = require('./bcrypt-pool');

// Keep the password verification cost similar for unknown and known accounts.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('DLS-invalid-account-password', 12);

// Authenticates an employee (by NPK or email) or falls back to Student MySQL auth, then signs a JWT.
async function login(npk, password, options = {}) {
  const result = await pool.request().input('identifier', sql.NVarChar(254), npk)
    .query(`SELECT TOP 1 employee_npk, fullname, email, password_hash, role, status
            FROM dbo.employee_accounts WHERE (employee_npk = @identifier OR email = @identifier) AND status = 'active'`);
  let user = result.recordset[0];
  if (user) {
    if (!(await comparePassword(password, user.password_hash))) return null;
  } else {
    user = await authenticateStudent(npk, password);
    if (!user) {
      if (env.STUDENT_AUTH_ENABLED !== 'true') await comparePassword(password, DUMMY_PASSWORD_HASH);
      return null;
    }
  }
  const claims = { sub: user.employee_npk, role: user.role, name: user.fullname };
  if (user.role === 'student') claims.student_id = user.student_id;
  const ttl = options.rememberMe ? '30d' : env.JWT_TTL;
  const token = issueToken(claims, ttl);
  return { token, user: { npk: user.employee_npk, name: user.fullname, email: user.email, role: user.role } };
}

// Signs an HS256 JWT bound to the configured issuer and audience.
function issueToken(claims, expiresIn = env.JWT_TTL) {
  return jwt.sign(claims, env.JWT_SECRET, {
    algorithm: 'HS256', expiresIn, issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE
  });
}

// Computes HttpOnly/Secure/SameSite flags; uses SameSite=None only for cross-site HTTPS origins.
function cookieSecurityOptions(res) {
  const req = res?.req;
  const forwardedProto = String(req?.get?.('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  const origin = String(req?.get?.('origin') || '');
  const isHttps = env.NODE_ENV === 'production' || Boolean(req?.secure) || forwardedProto === 'https' || origin.startsWith('https://');
  const isCrossSiteHttps = isHttps && origin.startsWith('https://') && !/^https:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin);
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isCrossSiteHttps ? 'none' : 'lax',
    path: '/',
    ...(env.SSO_COOKIE_DOMAIN ? { domain: env.SSO_COOKIE_DOMAIN } : {})
  };
}

// Re-signs claims into a longer-lived HttpOnly SSO cookie (30m for teacher study mode, 8h default, 30d rememberMe).
function setSsoCookie(res, token, options = {}) {
  const claims = jwt.decode(token) || {};
  delete claims.iat;
  delete claims.exp;
  delete claims.aud;
  delete claims.iss;
  const teacherStudyMode = claims.mode === 'teacher_student' && claims.source_role === 'teacher';
  const rememberMe = Boolean(options.rememberMe) && !teacherStudyMode;
  let maxAge = 8 * 60 * 60 * 1000;
  let expiresIn = '8h';
  if (teacherStudyMode) {
    maxAge = 30 * 60 * 1000;
    expiresIn = '30m';
  } else if (rememberMe) {
    maxAge = 30 * 24 * 60 * 60 * 1000;
    expiresIn = '30d';
  }
  const sessionToken = jwt.sign(claims, env.JWT_SECRET, {
    algorithm: 'HS256', expiresIn, issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE
  });
  res.cookie(env.SSO_COOKIE_NAME, sessionToken, {
    ...cookieSecurityOptions(res),
    maxAge
  });
}

function clearSsoCookie(res) {
  res.clearCookie(env.SSO_COOKIE_NAME, cookieSecurityOptions(res));
}

module.exports = { login, issueToken, setSsoCookie, clearSsoCookie };
