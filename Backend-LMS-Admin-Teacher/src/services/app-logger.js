const crypto = require('node:crypto');
const { recordHttpMetric } = require('./metrics');
const env = (() => {
  try {
    return require('../config/env');
  } catch {
    return { LOG_FORMAT: process.env.LOG_FORMAT || 'text' };
  }
})();

const RESOURCE_MAP = [
  { prefix: '/api/v1/auth/login', resource: 'AUTH', action: 'LOGIN' },
  { prefix: '/api/v1/auth/logout', resource: 'AUTH', action: 'LOGOUT' },
  { prefix: '/api/v1/auth/register', resource: 'AUTH', action: 'REGISTER' },
  { prefix: '/api/v1/auth', resource: 'AUTH' },
  { prefix: '/api/v1/users', resource: 'USER' },
  { prefix: '/api/v1/courses', resource: 'COURSE' },
  { prefix: '/api/v1/modules', resource: 'MODULE' },
  { prefix: '/api/v1/quizzes', resource: 'QUIZ' },
  { prefix: '/api/v1/enrollments', resource: 'ENROLLMENT' },
  { prefix: '/api/v1/notifications', resource: 'NOTIFICATION' },
  { prefix: '/api/v1/backups', resource: 'BACKUP' },
  { prefix: '/api/v1/settings', resource: 'SETTINGS' },
  { prefix: '/api/v1/reports', resource: 'REPORT' },
  { prefix: '/api/v1/activity', resource: 'ACTIVITY' },
  { prefix: '/api/v1/jobs', resource: 'JOB' },
  { prefix: '/api/v1/uploads', resource: 'FILE' },
  { prefix: '/health', resource: 'HEALTH', action: 'HEALTH' },
];

// Formats a local timestamp as "YYYY-MM-DD HH:MM:SS" for structured log lines.
function formatTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

// Derives a logical resource and action label from the HTTP method and request path.
function inferActionAndResource(method, originalUrl = '/') {
  const cleanPath = String(originalUrl).split('?')[0];
  const matched = RESOURCE_MAP.find((item) => cleanPath.startsWith(item.prefix));
  const resource = matched ? matched.resource : 'API';

  let action = matched?.action || null;
  if (!action) {
    if (cleanPath.includes('upload')) action = 'UPLOAD';
    else if (cleanPath.includes('download') || cleanPath.includes('export')) action = 'DOWNLOAD';
    else if (method === 'POST') action = 'CREATE';
    else if (method === 'PUT' || method === 'PATCH') action = 'UPDATE';
    else if (method === 'DELETE') action = 'DELETE';
    else action = 'READ';
  }

  return { action, resource, cleanPath };
}

// Redacts credential-like key/value pairs and collapses newlines to prevent log injection.
function sanitizeMessage(text) {
  return String(text || '')
    .replaceAll(/(password|token|secret|apikey|api_key|authorization)\s*[:=]\s*\S+/gi, '$1=[REDACTED]')
    .replaceAll(/\r?\n+/g, ' ')
    .trim();
}

function writeLogLevel(lvl, text) {
  if (lvl === 'ERROR' || lvl === 'CRITICAL') console.error(text);
  else if (lvl === 'WARNING' || lvl === 'WARN') console.warn(text);
  else console.log(text);
}

function formatJsonLogLine({ lvl, act, res, cleanMessage, requestId, user, durationMs, statusCode, error }) {
  const includeStack = error?.stack && process.env.NODE_ENV !== 'production';
  return JSON.stringify({
    timestamp: new Date().toISOString(),
    service: 'denso-lms-api',
    level: lvl,
    action: act,
    resource: res,
    message: cleanMessage,
    ...(requestId ? { requestId } : {}),
    ...(user ? { user: String(user) } : {}),
    ...(durationMs !== undefined && durationMs !== null ? { durationMs } : {}),
    ...(statusCode !== undefined ? { statusCode } : {}),
    ...(includeStack ? { stack: String(error.stack).split('\n').slice(1, 5) } : {}),
  });
}

function emitFormattedLog(ctx) {
  const useJson = (process.env.LOG_FORMAT || env.LOG_FORMAT || 'text').toLowerCase() === 'json';
  if (useJson) {
    writeLogLevel(ctx.lvl, formatJsonLogLine(ctx));
    return;
  }

  const line = `[${ctx.ts}] [API] [${ctx.lvl}] [${ctx.act}] [${ctx.res}] ${ctx.cleanMessage}${ctx.suffix}`;
  writeLogLevel(ctx.lvl, line);
  const isErr = ctx.lvl === 'ERROR' || ctx.lvl === 'CRITICAL';
  if (isErr && ctx.error?.stack && process.env.NODE_ENV !== 'production') {
    const stackLines = String(ctx.error.stack)
      .split('\n')
      .slice(1, 5)
      .map((l) => `  ${l.trim()}`);
    if (stackLines.length)
      console.error(`[${ctx.ts}] [API] [TRACE] [${ctx.act}] [${ctx.res}] ${stackLines.join(' | ')}`);
  }
}

// Emits a structured log entry (JSON when LOG_FORMAT=json, otherwise human-readable single line).
function logAppEvent({
  level = 'INFO',
  action = 'SYSTEM',
  resource = 'SERVER',
  message = '',
  requestId,
  user,
  durationMs,
  statusCode,
  error,
} = {}) {
  const ts = formatTimestamp();
  const lvl = String(level).toUpperCase();
  const act = String(action).toUpperCase();
  const res = String(resource).toUpperCase();

  const meta = [];
  if (requestId) meta.push(`req=${requestId}`);
  if (user) meta.push(`user=${user}`);
  if (durationMs !== undefined && durationMs !== null) meta.push(`${durationMs}ms`);

  const suffix = meta.length ? ` (${meta.join(', ')})` : '';
  emitFormattedLog({
    lvl,
    act,
    res,
    ts,
    cleanMessage: sanitizeMessage(message),
    suffix,
    requestId,
    user,
    durationMs,
    statusCode,
    error,
  });
}

// Assigns a short request ID and logs request completion, skipping noisy health checks and 304 job polls.
function requestLoggerMiddleware() {
  return (req, res, next) => {
    const start = performance.now();
    const requestId = crypto.randomUUID().slice(0, 8);
    req.requestId = requestId;

    res.on('finish', () => {
      const durationMs = Number((performance.now() - start).toFixed(1));
      const { action, resource, cleanPath } = inferActionAndResource(req.method, req.originalUrl || req.url);

      if (cleanPath === '/health' && res.statusCode < 400 && process.env.LOG_HEALTH !== 'true') {
        return;
      }
      if (cleanPath.startsWith('/api/v1/jobs') && res.statusCode === 304 && process.env.LOG_POLLING !== 'true') {
        return;
      }

      let level = 'INFO';
      if (res.statusCode >= 500) level = 'ERROR';
      else if (res.statusCode >= 400) level = 'WARNING';

      const user = req.user?.sub || req.user?.npk || req.user?.id || undefined;
      const message = `${req.method} ${cleanPath} -> ${res.statusCode}`;
      recordHttpMetric(req.method, cleanPath, res.statusCode, durationMs);

      logAppEvent({
        level,
        action,
        resource,
        message,
        requestId,
        user,
        durationMs,
        statusCode: res.statusCode,
      });
    });

    next();
  };
}

// Installs global unhandledRejection/uncaughtException handlers once per process; exits on uncaughtException.
function installProcessErrorHandlers() {
  if (global.__dlsErrorHandlersInstalled) return;
  global.__dlsErrorHandlersInstalled = true;

  process.on('unhandledRejection', (reason) => {
    let err;
    if (reason instanceof Error) {
      err = reason;
    } else if (typeof reason === 'string') {
      err = new Error(reason);
    } else {
      err = new Error(reason?.message || 'Unhandled Promise Rejection');
    }
    logAppEvent({
      level: 'ERROR',
      action: 'PROCESS',
      resource: 'UNHANDLED_REJECTION',
      message: err.message || 'Unhandled Promise Rejection',
      error: err,
    });
  });

  process.on('uncaughtException', (err) => {
    logAppEvent({
      level: 'CRITICAL',
      action: 'PROCESS',
      resource: 'UNCAUGHT_EXCEPTION',
      message: err.message || 'Uncaught Exception',
      error: err,
    });
    process.exit(1);
  });
}

module.exports = {
  logAppEvent,
  inferActionAndResource,
  requestLoggerMiddleware,
  installProcessErrorHandlers,
};
