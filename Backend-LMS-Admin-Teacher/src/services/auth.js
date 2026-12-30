const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { sql, pool } = require('../config/database');
const env = require('../config/env');
const { authenticateStudent } = require('./student-auth');
const { comparePassword } = require('./security/bcrypt-pool');

// Keep the password verification cost similar for unknown and known accounts.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('DLS-invalid-account-password', 12);

function resolveAuthTokenTtl(role, rememberMe) {
  if (role !== 'student') return env.JWT_TTL;
  return rememberMe ? '30d' : '8h';
}

// Authenticates an employee (by NPK or email) or falls back to Student MySQL auth, then signs a short-lived JWT.
async function login(npk, password, options = {}) {
  const result = await pool.request().input('identifier', sql.NVarChar(254), npk)
    .query(`SELECT TOP 1 employee_npk, fullname, email, password_hash, role, status,
                   ISNULL(token_version, 1) AS token_version,
                   ISNULL(two_factor_enabled, 0) AS two_factor_enabled,
                   two_factor_method, two_factor_failed_attempts, two_factor_lockout_level, two_factor_locked_until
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
  const tokenVersion = Number(user.token_version || 1);
  const claims = { sub: user.employee_npk, role: user.role, name: user.fullname };
  if (user.role === 'student') {
    claims.student_id = user.student_id;
  } else {
    claims.ver = tokenVersion;
  }
  const ttl = resolveAuthTokenTtl(user.role, options.rememberMe);
  const token = issueToken(claims, ttl);
  return {
    token,
    user: { npk: user.employee_npk, name: user.fullname, email: user.email, role: user.role },
    tokenVersion,
    twoFactorEnabled: Boolean(user.two_factor_enabled),
    twoFactorMethod: String(user.two_factor_method || 'none'),
    accountRow: user,
  };
}

// Signs an HS256 JWT bound to the configured issuer and audience.
function issueToken(claims, expiresIn = env.JWT_TTL) {
  return jwt.sign(claims, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
}

function resolveRequestHostname(req) {
  const rawHost = String(req?.get?.('x-forwarded-host') || req?.get?.('host') || req?.hostname || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return rawHost ? rawHost.replace(/:\d+$/, '') : '';
}

function shouldApplySsoCookieDomain(req, cookieDomain) {
  if (!cookieDomain) return false;
  const reqHost = resolveRequestHostname(req);
  if (!reqHost) return true;
  if (reqHost === '127.0.0.1' || reqHost === 'localhost') return false;
  const bare = cookieDomain.replace(/^\./, '').toLowerCase();
  return reqHost === bare || reqHost.endsWith(`.${bare}`);
}

// Computes HttpOnly/Secure/SameSite flags; uses SameSite=None only for cross-site HTTPS origins.
function cookieSecurityOptions(res) {
  const req = res?.req;
  const forwardedProto = String(req?.get?.('x-forwarded-proto') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const origin = String(req?.get?.('origin') || '');
  const isHttps =
    env.NODE_ENV === 'production' ||
    Boolean(req?.secure) ||
    forwardedProto === 'https' ||
    origin.startsWith('https://');
  const isCrossSiteHttps =
    isHttps && origin.startsWith('https://') && !/^https:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin);
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isCrossSiteHttps ? 'none' : 'lax',
    path: '/',
    ...(shouldApplySsoCookieDomain(req, env.SSO_COOKIE_DOMAIN) ? { domain: env.SSO_COOKIE_DOMAIN } : {}),
  };
}

function parseDurationMs(value, fallbackMs) {
  const m = /^(\d+)\s*([smhd])$/i.exec(String(value || '').trim());
  if (!m) return fallbackMs;
  const unit = { s: 1000, m: 60000, h: 3600000, d: 86400000 }[m[2].toLowerCase()] || 1000;
  return Number(m[1]) * unit;
}

// Re-signs claims into a short-lived HttpOnly SSO access cookie (15m staff, 30m teacher study mode, 8h/30d student).
function setSsoCookie(res, token, options = {}) {
  const claims = jwt.decode(token) || {};
  delete claims.iat;
  delete claims.exp;
  delete claims.aud;
  delete claims.iss;
  const teacherStudyMode = claims.mode === 'teacher_student' && claims.source_role === 'teacher';
  const isStudentToken = claims.role === 'student' && !teacherStudyMode;
  const rememberMe = Boolean(options.rememberMe) && !teacherStudyMode;
  let expiresIn = env.JWT_TTL || '15m';
  let maxAge = parseDurationMs(expiresIn, 15 * 60 * 1000);
  if (teacherStudyMode) {
    maxAge = 30 * 60 * 1000;
    expiresIn = '30m';
  } else if (isStudentToken) {
    maxAge = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 8 * 60 * 60 * 1000;
    expiresIn = rememberMe ? '30d' : '8h';
  }
  const sessionToken = jwt.sign(claims, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
  res.cookie(env.SSO_COOKIE_NAME, sessionToken, {
    ...cookieSecurityOptions(res),
    maxAge,
  });
}

function getRefreshCookieName() {
  return `${env.SSO_COOKIE_NAME}_refresh`;
}

function setRefreshCookie(res, refreshToken, options = {}) {
  const rememberMe = Boolean(options.rememberMe);
  const maxAge = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 8 * 60 * 60 * 1000;
  res.cookie(getRefreshCookieName(), refreshToken, {
    ...cookieSecurityOptions(res),
    path: '/api/v1/auth',
    maxAge,
  });
}

function clearSsoCookie(res) {
  res.clearCookie(env.SSO_COOKIE_NAME, cookieSecurityOptions(res));
  res.clearCookie(getRefreshCookieName(), { ...cookieSecurityOptions(res), path: '/api/v1/auth' });
}

function readRefreshCookie(req) {
  const cookieHeader = req?.get?.('cookie') || req?.headers?.cookie || '';
  const target = getRefreshCookieName();
  for (const part of String(cookieHeader).split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === target) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return '';
      }
    }
  }
  return '';
}

module.exports = {
  login,
  issueToken,
  setSsoCookie,
  setRefreshCookie,
  clearSsoCookie,
  readRefreshCookie,
  getRefreshCookieName,
};
