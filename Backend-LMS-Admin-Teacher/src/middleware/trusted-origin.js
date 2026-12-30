const env = require('../config/env');

function extraConfiguredOrigins() {
  return String(process.env.CORS_EXTRA_ORIGINS || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

// Expands configured URLs into allowed origins, mirroring localhost and 127.0.0.1 variants for local dev.
function expandAllowedOrigins(baseUrls = [env.FRONTEND_ORIGIN, env.STUDENT_APP_URL]) {
  return [...baseUrls, ...extraConfiguredOrigins()].flatMap((value) => {
    try {
      const u = new URL(value);
      const list = [u.origin];
      if (u.hostname === '127.0.0.1') list.push(`${u.protocol}//localhost:${u.port}`);
      if (u.hostname === 'localhost') list.push(`${u.protocol}//127.0.0.1:${u.port}`);
      return list;
    } catch {
      return [];
    }
  });
}

// Returns true when the request Origin header matches one of the trusted origins.
function isAllowedOrigin(req, baseUrls = [env.FRONTEND_ORIGIN, env.STUDENT_APP_URL]) {
  const origin = req.get('origin');
  if (!origin) return false;
  try {
    return expandAllowedOrigins(baseUrls).includes(new URL(origin).origin);
  } catch {
    return false;
  }
}

// Returns an Express middleware enforcing the Origin check with a module-specific rejection message.
function createTrustedOriginGuard(message, baseUrls) {
  return function trustedWriteOrigin(req, res, next) {
    const origins = baseUrls || [env.FRONTEND_ORIGIN, env.STUDENT_APP_URL];
    if (!isAllowedOrigin(req, origins)) {
      return res.status(403).json({ error: { code: 'UNTRUSTED_ORIGIN', message } });
    }
    return next();
  };
}

module.exports = { expandAllowedOrigins, isAllowedOrigin, createTrustedOriginGuard };
