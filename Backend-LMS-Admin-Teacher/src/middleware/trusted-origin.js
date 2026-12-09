const env = require('../config/env');

function extraConfiguredOrigins() {
  return String(process.env.CORS_EXTRA_ORIGINS || '')
    .split(',')
    .map(v => v.trim())
    .filter(Boolean);
}

function expandAllowedOrigins(baseUrls = [env.FRONTEND_ORIGIN, env.STUDENT_APP_URL]) {
  return [...baseUrls, ...extraConfiguredOrigins()].flatMap(value => {
    try {
      const u = new URL(value);
      const list = [u.origin];
      if (u.hostname === '127.0.0.1') list.push(`${u.protocol}//localhost:${u.port}`);
      if (u.hostname === 'localhost') list.push(`${u.protocol}//127.0.0.1:${u.port}`);
      return list;
    } catch { return []; }
  });
}

function isAllowedOrigin(req, baseUrls = [env.FRONTEND_ORIGIN, env.STUDENT_APP_URL]) {
  const origin = req.get('origin');
  if (!origin) return false;
  try {
    return expandAllowedOrigins(baseUrls).includes(new URL(origin).origin);
  } catch { return false; }
}

module.exports = { expandAllowedOrigins, isAllowedOrigin };

