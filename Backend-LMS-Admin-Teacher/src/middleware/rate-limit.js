const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = rateLimit;

function clientIpKey(req) {
  const cfIp = String(req.headers?.['cf-connecting-ip'] || '').split(',')[0].trim();
  const rawIp = cfIp || req.ip || '127.0.0.1';
  return typeof ipKeyGenerator === 'function' ? ipKeyGenerator(rawIp) : rawIp;
}

function buildLimiter({ windowMs, limit, message, keyGenerator, skip }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    validate: { xForwardedForHeader: false, keyGeneratorIpFallback: false },
    keyGenerator: keyGenerator || clientIpKey,
    ...(skip ? { skip } : {}),
    handler: (_req, res, _next, options) => res.status(options.statusCode).json({
      error: { code: 'RATE_LIMITED', message },
      retryAfter: Math.max(1, Math.ceil(options.windowMs / 1000))
    })
  });
}

const apiLimiter = buildLimiter({
  windowMs: 60 * 1000,
  limit: 600,
  skip: req => req.method === 'OPTIONS',
  message: 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.'
});

const writeLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 90,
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

module.exports = { buildLimiter, apiLimiter, writeLimiter, uploadLimiter, forumUploadLimiter };
