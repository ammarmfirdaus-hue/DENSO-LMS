require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cluster = require('node:cluster');
const os = require('node:os');
const zlib = require('node:zlib');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { pool } = require('./config/database');
const authRoutes = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const courseRoutes = require('./routes/courses');
const userRoutes = require('./routes/users');
const reviewerRoutes = require('./routes/reviewers');
const gradeRoutes = require('./routes/grades');
const forumRoutes = require('./routes/forum');
const notificationRoutes = require('./routes/notifications');
const materialWorkflowRoutes = require('./routes/material-workflow');
const jobRoutes = require('./routes/jobs');
const quizRoutes = require('./routes/quizzes');
const enrollmentsRoutes = require('./routes/enrollments');
const settingsRoutes = require('./routes/settings');
const roleRoutes = require('./routes/roles');
const supportChatRoutes = require('./routes/support-chat');
const certificateRoutes = require('./routes/certificates');
const orgUnitRoutes = require('./routes/org-units');
const scormRoutes = require('./routes/scorm');
const publicVerifyRoutes = require('./routes/public-verify');
const { notFound, errorHandler } = require('./middleware/errors');
const { apiLimiter, writeLimiter } = require('./middleware/rate-limit');
const { paginationMiddleware } = require('./middleware/pagination');
const { createAdminNetworkGuard } = require('./middleware/admin-network');
const { startStudentSync } = require('./services/student-sync');
const { closeStudentAuthPool, getStudentManagementPool } = require('./services/student-auth');
const { pingRedis, isRedisEnabled, closeRedis } = require('./services/redis-store');
const { renderPrometheusMetrics } = require('./services/metrics');
const { buildOpenApiSpec } = require('./openapi/spec');
const { authenticate, allowRoles } = require('./middleware/auth');
const { startNotificationMailWorker } = require('./services/mail/notification-mail');
const { registerJobHandler, startAdminJobWorker } = require('./services/jobs/admin-jobs');
const { registerUserJobHandler } = require('./services/jobs/user-job-handler');
const { registerRecordDeleteJobHandler } = require('./services/jobs/record-delete-job-handler');
const { registerEnrollmentJobHandler } = require('./services/jobs/enrollment-job-handler');
const { registerNotificationJobHandler } = require('./services/jobs/notification-job-handler');
const { registerBackupJobHandler } = require('./services/jobs/backup-job-handler');
const { registerHlsJobHandler, safeHlsDir } = require('./services/media/hls-transcoder');
const { startRecertificationWorker } = require('./services/jobs/recertification-job');
const { loadSystemSettings } = require('./services/system-settings');
const { closeQuizStore } = require('./services/quiz-store');
const { startSupportChatCleanup } = require('./services/support-chat-cleanup');
const { logAppEvent, requestLoggerMiddleware, installProcessErrorHandlers } = require('./services/app-logger');

installProcessErrorHandlers();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', env.TRUST_PROXY_HOPS);
// Trust proxy hops are configurable: 1 hop (default) suits a reverse-proxy deployment,
// 0 suits a direct local stack where X-Forwarded-For is attacker-controlled.

// Measure response latency and attach X-Response-Time before headers are sent.
app.use((req, res, next) => {
  const start = performance.now();
  const originalEnd = res.end;
  res.end = function (...args) {
    if (!res.headersSent) {
      const durationMs = (performance.now() - start).toFixed(2);
      res.setHeader('X-Response-Time', `${durationMs}ms`);
    }
    return originalEnd.apply(this, args);
  };
  next();
});
app.use(requestLoggerMiddleware());

app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  })
);
const extraOrigins = String(process.env.CORS_EXTRA_ORIGINS || '')
  .split(',')
  .map((v) => v.trim())
  .filter(Boolean);
const trustedOrigins = new Set(
  [env.FRONTEND_ORIGIN, env.STUDENT_APP_URL, ...extraOrigins].flatMap((value) => {
    try {
      const u = new URL(value);
      const origins = [u.origin];
      if (u.hostname === '127.0.0.1') origins.push(`${u.protocol}//localhost:${u.port}`);
      if (u.hostname === 'localhost') origins.push(`${u.protocol}//127.0.0.1:${u.port}`);
      return origins;
    } catch {
      return [];
    }
  })
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || trustedOrigins.has(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Last-Event-ID', 'X-CSRF-Token'],
    maxAge: 600,
    optionsSuccessStatus: 204,
  })
);
function hasDisallowedControlChars(str) {
  for (const ch of String(str || '')) {
    const code = ch.codePointAt(0);
    if (code <= 0x1f && code !== 0x09 && code !== 0x0a && code !== 0x0d) return true;
  }
  return false;
}

// Reject oversized URLs or control characters before routing; body payloads are validated per-route with Zod.
app.use((req, res, next) => {
  if (req.originalUrl.length > 4096 || hasDisallowedControlChars(req.originalUrl)) {
    return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Format request tidak valid.' } });
  }
  return next();
});
app.use(createAdminNetworkGuard());
// Async Brotli (preferred) or fast Gzip compression for JSON/text responses >= 1 KB, skipping SSE/binary/pre-encoded streams.
app.use((req, res, next) => {
  const accept = String(req.headers['accept-encoding'] || '');
  const supportsBr = /\bbr\b/i.test(accept);
  const supportsGzip = /\bgzip\b/i.test(accept);
  if ((!supportsBr && !supportsGzip) || req.method === 'HEAD') return next();
  const originalSend = res.send.bind(res);
  res.send = function compressedSend(body) {
    if (res.headersSent || body === undefined || body === null) return originalSend(body);
    const ct = String(res.getHeader('Content-Type') || '');
    if (
      /text\/event-stream|image\/|video\/|audio\/|application\/pdf|application\/octet-stream/i.test(ct) ||
      res.getHeader('Content-Encoding')
    ) {
      return originalSend(body);
    }
    let buf = null;
    if (Buffer.isBuffer(body)) buf = body;
    else if (typeof body === 'string') buf = Buffer.from(body, 'utf8');
    if (!buf || buf.length < 1024) return originalSend(body);
    const encoding = supportsBr ? 'br' : 'gzip';
    const done = (err, compressed) => {
      if (err || res.headersSent) {
        if (!res.headersSent) originalSend(body);
        return;
      }
      res.setHeader('Content-Encoding', encoding);
      res.setHeader('Vary', 'Accept-Encoding');
      res.removeHeader('Content-Length');
      originalSend(compressed);
    };
    if (supportsBr) {
      zlib.brotliCompress(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }, done);
    } else {
      zlib.gzip(buf, { level: 4 }, done);
    }
    return res;
  };
  return next();
});
app.use('/api/v1', apiLimiter, paginationMiddleware);
app.use('/api/v1', (req, res, next) =>
  ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? next() : writeLimiter(req, res, next)
);
app.use(express.json({ limit: '8mb', strict: true }));
app.use(express.urlencoded({ extended: false, limit: '64kb', parameterLimit: 100 }));
app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.get('/ready', async (_req, res) => {
  const checks = { sqlserver: { ok: false }, mysql: { ok: true, skipped: true }, redis: { ok: true, skipped: true } };
  try {
    await pool.request().query('SELECT 1 AS ok');
    checks.sqlserver = { ok: true };
  } catch (err) {
    checks.sqlserver = { ok: false, error: err?.code || 'SQLSERVER_UNAVAILABLE' };
  }
  const mPool = getStudentManagementPool?.();
  if (mPool) {
    try {
      await mPool.query('SELECT 1');
      checks.mysql = { ok: true };
    } catch (err) {
      checks.mysql = { ok: false, error: err?.code || 'MYSQL_UNAVAILABLE' };
    }
  }
  if (isRedisEnabled()) {
    checks.redis = await pingRedis();
  }
  const allReady = checks.sqlserver.ok && checks.mysql.ok && checks.redis.ok;
  return res
    .status(allReady ? 200 : 503)
    .json({ status: allReady ? 'ready' : 'degraded', uptimeSeconds: Math.round(process.uptime()), checks });
});

async function collectJobQueueStats() {
  const stats = {};
  if (!pool?.connected) return stats;
  try {
    const q = await pool
      .request()
      .query(
        `SELECT status, COUNT(*) AS cnt FROM dbo.lms_admin_jobs WITH (NOLOCK) WHERE status IN ('queued','running') GROUP BY status`
      );
    for (const row of q.recordset || []) {
      if (row.status === 'queued') stats.queuedJobs = Number(row.cnt);
      if (row.status === 'running') stats.runningJobs = Number(row.cnt);
    }
  } catch {
    /* ignore */
  }
  return stats;
}

function isValidMetricsToken(authHeader, expectedToken) {
  if (!expectedToken) return false;
  const actual = Buffer.from(String(authHeader || ''), 'utf8');
  const expected = Buffer.from(`Bearer ${expectedToken}`, 'utf8');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

app.get('/metrics', async (req, res) => {
  if (!isValidMetricsToken(req.get('authorization'), env.METRICS_TOKEN)) {
    return res.sendStatus(401);
  }
  const jobStats = await collectJobQueueStats();
  const extra = {
    sqlserverUp: pool?.connected ? 1 : 0,
    redisUp: isRedisEnabled() ? Number((await pingRedis()).ok) : 1,
    ...jobStats,
  };
  res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
  return res.send(renderPrometheusMetrics(extra));
});

app.get('/api/v1/openapi.json', authenticate, allowRoles('admin'), (_req, res) => res.json(buildOpenApiSpec()));

app.get('/api/v1/uploads/hls/:folder/:file', (req, res) => {
  const dir = safeHlsDir(req.params.folder);
  const fileName = String(req.params.file || '');
  if (!dir || path.basename(fileName) !== fileName || !/^[a-z0-9_.-]+\.(m3u8|ts)$/i.test(fileName)) {
    return res.sendStatus(404);
  }
  const fullPath = path.resolve(dir, fileName);
  if (!fullPath.startsWith(`${dir}${path.sep}`) || !fs.existsSync(fullPath)) return res.sendStatus(404);
  res.setHeader('Content-Type', fileName.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t');
  res.setHeader('Cache-Control', fileName.endsWith('.m3u8') ? 'no-cache' : 'public, max-age=86400');
  return res.sendFile(fullPath);
});

app.use('/api/v1/public/certificates', publicVerifyRoutes);
app.use('/api/v1/scorm', scormRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/dashboard', dashboardRoutes);
app.use('/api/v1/courses', courseRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/reviewers', reviewerRoutes);
app.use('/api/v1/grades', gradeRoutes);
app.use('/api/v1/forum', forumRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/material-workflow', materialWorkflowRoutes);
app.use('/api/v1/jobs', jobRoutes);
app.use('/api/v1/quizzes', quizRoutes);
app.use('/api/v1/enrollments', enrollmentsRoutes);
app.use('/api/v1/settings', settingsRoutes);
app.use('/api/v1/roles', roleRoutes);
app.use('/api/v1/support-chat', supportChatRoutes);
app.use('/api/v1/certificates', certificateRoutes);
app.use('/api/v1/org-units', orgUnitRoutes);
app.use(notFound);
app.use(errorHandler);

// Connects to SQL Server, loads settings, starts background workers, and binds the HTTP server.
async function start() {
  let stopSync = async () => {};
  let stopNotificationMail = async () => {};
  let stopAdminJobs = async () => {};
  let stopSupportChatCleanup = () => {};
  let stopRecertification = () => {};

  try {
    await pool.connect();
    await loadSystemSettings();
    logAppEvent({ level: 'INFO', action: 'CONNECT', resource: 'DATABASE', message: 'Database connection established' });
  } catch (error) {
    logAppEvent({
      level: 'ERROR',
      action: 'CONNECT',
      resource: 'DATABASE',
      message: `Database connection failed: ${env.NODE_ENV !== 'production' ? error.message : 'Check server configuration.'}`,
      error: env.NODE_ENV !== 'production' ? error : undefined,
    });
    process.exit(1);
    return;
  }

  stopNotificationMail = startNotificationMailWorker();
  stopSupportChatCleanup = startSupportChatCleanup();
  registerUserJobHandler(registerJobHandler);
  registerRecordDeleteJobHandler(registerJobHandler);
  registerEnrollmentJobHandler(registerJobHandler);
  registerNotificationJobHandler(registerJobHandler);
  registerBackupJobHandler(registerJobHandler);
  registerHlsJobHandler(registerJobHandler);
  stopAdminJobs = await startAdminJobWorker();
  stopRecertification = startRecertificationWorker();

  // Student sync is an optional integration. A missing Student DB credential
  // must not prevent Admin/Teacher authentication and pages from loading.
  try {
    stopSync = await startStudentSync();
  } catch (error) {
    logAppEvent({
      level: 'WARNING',
      action: 'SYNC',
      resource: 'STUDENT_DB',
      message: `Student database sync unavailable (${env.NODE_ENV !== 'production' ? error.message : 'disabled'})`,
    });
  }

  const listenHost = process.env.HOST || '127.0.0.1';
  const server = app.listen({ port: env.PORT, host: listenHost, backlog: 4096 }, () => {
    logAppEvent({
      level: 'INFO',
      action: 'START',
      resource: 'SERVER',
      message: `DLS API listening at http://${listenHost}:${env.PORT}`,
    });
  });
  // Align Node HTTP keep-alive timeouts with Nginx (65s) to avoid 502 resets under concurrent load.
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  // Drain the HTTP server, background workers, and DB pools in reverse startup order on exit signals (10s force-exit guard).
  let shuttingDown = false;
  const stop = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceTimer = setTimeout(() => process.exit(1), 10000);
    forceTimer.unref?.();
    server.close();
    server.closeIdleConnections?.();
    await stopSync();
    await stopAdminJobs();
    await stopNotificationMail();
    stopSupportChatCleanup();
    stopRecertification();
    await closeRedis();
    await closeStudentAuthPool();
    await closeQuizStore();
    await pool.close();
    clearTimeout(forceTimer);
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

if (require.main === module) {
  if (cluster.isPrimary) {
    // Cluster mode: fork one API worker per CPU (capped at 8) so request
    // handling scales across cores instead of saturating a single event loop.
    // Background workers (admin jobs, notification mail, student sync, chat
    // cleanup) run in every worker safely: jobs and emails are claimed with
    // atomic UPDLOCK/READPAST queries and the sync upserts are idempotent.
    const numWorkers = Math.min(Math.max(2, os.cpus().length || 4), 8);
    for (let i = 0; i < numWorkers; i++) cluster.fork();
    logAppEvent({ level: 'INFO', action: 'START', resource: 'CLUSTER', message: `Forked ${numWorkers} API workers` });
    // Forward shutdown signals to workers, then force-exit after a grace period.
    const shutdownWorkers = () => {
      for (const id of Object.keys(cluster.workers)) cluster.workers[id]?.process.kill('SIGTERM');
      setTimeout(() => process.exit(0), 12000).unref();
    };
    process.on('SIGINT', shutdownWorkers);
    process.on('SIGTERM', shutdownWorkers);
    cluster.on('exit', (worker, code) => {
      if (code !== 0 && !worker.exitedAfterDisconnect) {
        logAppEvent({
          level: 'WARNING',
          action: 'START',
          resource: 'CLUSTER',
          message: `API worker ${worker.id} exited unexpectedly (code ${code}); respawning`,
        });
        cluster.fork();
      }
    });
  } else {
    void start();
  }
}

module.exports = app;
