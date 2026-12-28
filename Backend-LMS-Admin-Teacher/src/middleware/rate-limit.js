const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = rateLimit;
const env = require('../config/env');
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
        algorithms: ['HS256'], issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE
      });
      if (claims?.sub) return `user:${String(claims.sub)}`;
    }
  } catch { /* Fall back to normalized client IP for invalid or missing tokens. */ }
  return `ip:${clientIpKey(req)}`;
}

// Creates an express-rate-limit middleware with draft-8 headers and a uniform JSON error payload.
function buildLimiter({ windowMs, limit, message, keyGenerator, skip, skipSuccessfulRequests }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    validate: { xForwardedForHeader: false, keyGeneratorIpFallback: false },
    keyGenerator: keyGenerator || clientIpKey,
    ...(skip ? { skip } : {}),
    ...(skipSuccessfulRequests ? { skipSuccessfulRequests } : {}),
    handler: (req, res, _next, options) => {
      if (wantsHtml(req)) return sendErrorPage(res, options.statusCode, message);
      res.status(options.statusCode).json({
        error: { code: 'RATE_LIMITED', message },
        retryAfter: Math.max(1, Math.ceil(options.windowMs / 1000))
      });
    }
  });
}

// Per-IP ceiling is generous because a school campus NATs thousands of
// students behind a single public IP; authenticated users get a tighter
// per-user bucket so one noisy client cannot exhaust the shared IP budget.
const apiLimiter = buildLimiter({
  windowMs: 60 * 1000,
  limit: req => (verifiedUserOrIpKey(req).startsWith('user:') ? 600 : 10000),
  keyGenerator: verifiedUserOrIpKey,
  skip: req => req.method === 'OPTIONS',
  message: 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.'
});

const writeLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  keyGenerator: verifiedUserOrIpKey,
  skip: req => req.path === '/auth/login' || req.path === '/auth/logout',
  message: 'Batas perubahan data tercapai. Tunggu sebelum mencoba kembali.'
});

const uploadLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: 'Batas upload tercapai. Coba kembali beberapa saat lagi.'
});

const forumUploadLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: 'Batas lampiran forum tercapai. Coba kembali beberapa saat lagi.',
  skip: req => !req.is('multipart/form-data')
});

module.exports = { buildLimiter, verifiedUserOrIpKey, apiLimiter, writeLimiter, uploadLimiter, forumUploadLimiter };
