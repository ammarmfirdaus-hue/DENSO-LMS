const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = rateLimit;
const env = require('../config/env');
const { createRedisRateLimitStore } = require('../services/redis-store');
const { wantsHtml, sendErrorPage } = require('../errors/error-pages');

// Normalizes the client IP (including IPv6 subnets) for rate-limit bucketing.
function clientIpKey(req) {
  const rawIp = req.ip || req.socket?.remoteAddress || '127.0.0.1';
  return typeof ipKeyGenerator === 'function' ? ipKeyGenerator(rawIp) : rawIp;
}

// Keys authenticated requests by verified JWT user subject so concurrent users behind one NAT IP do not collide.
function verifiedUserOrIpKey(req) {
  try {
    const authHeader = req.get?.('authorization') || req.headers?.authorization || '';
    const [scheme, bearer] = String(authHeader).split(' ');
    let token = scheme === 'Bearer' ? bearer : '';
    if (!token) {
      const cookieHeader = req.get?.('cookie') || req.headers?.cookie || '';
      const cookieNames = new Set([env.SSO_COOKIE_NAME, `${env.SSO_COOKIE_NAME}_student`]);
      for (const part of String(cookieHeader).split(';')) {
        const eq = part.indexOf('=');
        if (eq > 0 && cookieNames.has(part.slice(0, eq).trim())) {
          token = decodeURIComponent(part.slice(eq + 1).trim());
          break;
        }
      }
    }
    if (token && env.JWT_SECRET) {
      const claims = jwt.verify(token, env.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
      });
      if (claims?.sub) return `user:${String(claims.sub)}`;
    }
  } catch {
    /* Fall back to normalized client IP for invalid or missing tokens. */
  }
  return `ip:${clientIpKey(req)}`;
}

let limiterCounter = 0;

// Creates an express-rate-limit middleware with draft-8 headers, Redis distributed store, and uniform JSON errors.
function buildLimiter({ prefix, windowMs, limit, message, keyGenerator, skip, skipSuccessfulRequests }) {
  limiterCounter += 1;
  const resolvedPrefix = prefix || `lim${limiterCounter}`;
  const storePrefix = `dls:rl:${resolvedPrefix}:`;
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    store: createRedisRateLimitStore(storePrefix),
    validate: { xForwardedForHeader: false, keyGeneratorIpFallback: false },
    keyGenerator: keyGenerator || clientIpKey,
    ...(skip ? { skip } : {}),
    ...(skipSuccessfulRequests ? { skipSuccessfulRequests } : {}),
    handler: (req, res, _next, options) => {
      if (wantsHtml(req)) return sendErrorPage(res, options.statusCode, message);
      res.status(options.statusCode).json({
        error: { code: 'RATE_LIMITED', message },
        retryAfter: Math.max(1, Math.ceil(options.windowMs / 1000)),
      });
    },
  });
}

// Per-IP ceiling is generous because a school campus NATs thousands of
// students behind a single public IP; authenticated users get a tighter
// per-user bucket so one noisy client cannot exhaust the shared IP budget.
const apiLimiter = buildLimiter({
  prefix: 'api',
  windowMs: 60 * 1000,
  limit: (req) => (verifiedUserOrIpKey(req).startsWith('user:') ? 600 : 10000),
  keyGenerator: verifiedUserOrIpKey,
  skip: (req) => req.method === 'OPTIONS',
  message: 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.',
});

const writeLimiter = buildLimiter({
  prefix: 'write',
  windowMs: 15 * 60 * 1000,
  limit: 120,
  keyGenerator: verifiedUserOrIpKey,
  skip: (req) =>
    req.path === '/auth/login' || req.path === '/auth/logout' || req.path === '/support-chat/heartbeat',
  message: 'Batas perubahan data tercapai. Tunggu sebelum mencoba kembali.',
});

const uploadLimiter = buildLimiter({
  prefix: 'upload',
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: 'Batas upload tercapai. Coba kembali beberapa saat lagi.',
});

const forumUploadLimiter = buildLimiter({
  prefix: 'forum_upload',
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: 'Batas lampiran forum tercapai. Coba kembali beberapa saat lagi.',
  skip: (req) => !req.is('multipart/form-data'),
});

module.exports = { buildLimiter, verifiedUserOrIpKey, apiLimiter, writeLimiter, uploadLimiter, forumUploadLimiter };
