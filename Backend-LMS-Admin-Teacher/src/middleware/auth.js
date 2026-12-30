const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { pool } = require('../config/database');
const redisStore = require('../services/redis-store');
const studentAuth = require('../services/student-auth');
const { hasRolePermission } = require('../services/role-permissions');
const { checkLocalRevocationSync, isStaffClaimsActive, setSharedSessionStore } = require('../services/auth-sessions');

setSharedSessionStore(redisStore);

// Reads a single URL-decoded cookie value from the raw HTTP Cookie header.
function readCookie(req, name) {
  const cookieHeader = req.get('cookie') || '';
  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return '';
    }
  }
  return '';
}

const STUDENT_SESSION_CACHE_TTL_MS = 10_000;
const STUDENT_SESSION_CACHE_MAX = 5000;
const studentSessionCache = new Map();

// Short-TTL cache for active student session verification under high concurrency; bypassed in tests.
async function checkStudentSessionActiveCached(claims) {
  const bypass = process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID !== undefined;
  const cacheKey = `${claims.student_id}:${claims.sub}:${claims.mode || ''}:${claims.source_role || ''}`;
  if (!bypass) {
    const cached = studentSessionCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.active;
    }
    const remote = await redisStore.get(`dls:stu_active:${cacheKey}`);
    if (remote === '1') {
      studentSessionCache.set(cacheKey, { active: true, expiresAt: Date.now() + STUDENT_SESSION_CACHE_TTL_MS });
      return true;
    }
  }
  const active = await studentAuth.isStudentSessionActive({
    studentId: claims.student_id,
    npk: claims.sub,
    mode: claims.mode || '',
    sourceRole: claims.source_role || '',
  });
  if (!bypass && active) {
    if (studentSessionCache.size >= STUDENT_SESSION_CACHE_MAX) {
      const oldestKey = studentSessionCache.keys().next().value;
      if (oldestKey !== undefined) studentSessionCache.delete(oldestKey);
    }
    studentSessionCache.set(cacheKey, { active: true, expiresAt: Date.now() + STUDENT_SESSION_CACHE_TTL_MS });
    void redisStore.set(`dls:stu_active:${cacheKey}`, '1', Math.ceil(STUDENT_SESSION_CACHE_TTL_MS / 1000));
  } else if (!bypass && !active) {
    studentSessionCache.delete(cacheKey);
    void redisStore.del(`dls:stu_active:${cacheKey}`);
  }
  return active;
}

function extractAuthTokens(req) {
  const value = req.get('authorization') || '';
  const [scheme, token] = value.split(' ');
  const origin = `${req.get('origin') || ''} ${req.get('referer') || ''}`.toLowerCase();
  const isStudentPortal =
    origin.includes(':8082') ||
    origin.includes('/?route=/') ||
    origin.includes('/denso_student') ||
    origin.includes('student.');
  const studentCookieToken = readCookie(req, `${env.SSO_COOKIE_NAME}_student`);
  const sharedCookieToken = readCookie(req, env.SSO_COOKIE_NAME);
  const cookieToken = isStudentPortal ? studentCookieToken || sharedCookieToken : sharedCookieToken;
  const queryToken = typeof req.query?.token === 'string' ? req.query.token : '';
  return [scheme === 'Bearer' ? token : '', cookieToken, queryToken].filter(Boolean);
}

async function verifyStudentClaims(claims) {
  const hasModeMismatch =
    Boolean(claims.mode || claims.source_role) &&
    (claims.mode !== 'teacher_student' || claims.source_role !== 'teacher');
  if (!Number.isSafeInteger(Number(claims.student_id)) || Number(claims.student_id) < 1 || hasModeMismatch) {
    return {
      ok: false,
      status: 401,
      code: 'INVALID_STUDENT_SESSION',
      message: 'Sesi Student tidak valid. Silakan masuk kembali.',
    };
  }
  try {
    const active = await checkStudentSessionActiveCached(claims);
    if (!active) {
      return {
        ok: false,
        status: 401,
        code: 'STUDENT_SESSION_REVOKED',
        message: 'Akun atau sesi Student sudah tidak aktif. Silakan masuk kembali.',
      };
    }
    return { ok: true };
  } catch (error) {
    console.error('Student SSO identity check failed:', error.code || 'STUDENT_DB_UNAVAILABLE');
    return {
      ok: false,
      status: 503,
      code: 'STUDENT_IDENTITY_UNAVAILABLE',
      message: 'Identitas Student belum dapat diverifikasi. Coba kembali sebentar lagi.',
    };
  }
}

// Validates the JWT from Bearer header, HttpOnly SSO cookie, or query token and populates req.user.
// Prefers the dedicated student cookie for student-portal requests and checks DB session revocation for students.
async function authenticate(req, res, next) {
  const tokens = extractAuthTokens(req);
  if (!tokens.length)
    return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Silakan masuk kembali.' } });
  for (const candidate of tokens) {
    let claims;
    try {
      claims = jwt.verify(candidate, env.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
      });
    } catch {
      continue;
    }
    if (!checkLocalRevocationSync(claims)) {
      return res
        .status(401)
        .json({ error: { code: 'SESSION_REVOKED', message: 'Sesi Anda telah dihentikan. Silakan masuk kembali.' } });
    }
    if (claims.role === 'student') {
      const check = await verifyStudentClaims(claims);
      if (!check.ok) return res.status(check.status).json({ error: { code: check.code, message: check.message } });
    } else if (claims.sid || claims.ver || pool?.connected === true) {
      const staffActive = await isStaffClaimsActive(claims);
      if (!staffActive) {
        return res.status(401).json({
          error: { code: 'SESSION_REVOKED', message: 'Sesi telah berakhir atau dicabut. Silakan masuk kembali.' },
        });
      }
    }
    req.user = claims;
    return next();
  }
  return res.status(401).json({ error: { code: 'INVALID_TOKEN', message: 'Sesi tidak valid atau telah berakhir.' } });
}

// Static role guard: allows the request only if req.user.role matches one of the listed roles.
function allowRoles(...roles) {
  return (req, res, next) =>
    roles.includes(req.user?.role)
      ? next()
      : res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Anda tidak memiliki akses.' } });
}

// Returns true if the request satisfies at least one required RBAC permission.
async function requestHasPermission(req, ...permissions) {
  const role = req.user?.role;
  if (!role) return false;
  if (req.user?.scope === 'reviewer_portal') {
    return role === 'reviewer' && permissions.includes('materials.review');
  }
  return hasRolePermission(role, permissions);
}

// Dynamic RBAC guard backed by role permissions in the database; passes if any listed permission matches.
function requirePermission(...permissions) {
  return async (req, res, next) => {
    try {
      const allowed = await requestHasPermission(req, ...permissions);
      if (!allowed) {
        return res.status(403).json({
          error: {
            code: 'FORBIDDEN',
            message: 'Peran akun Anda tidak memiliki hak akses untuk melakukan tindakan ini.',
          },
        });
      }
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = { authenticate, allowRoles, requirePermission, requestHasPermission };
