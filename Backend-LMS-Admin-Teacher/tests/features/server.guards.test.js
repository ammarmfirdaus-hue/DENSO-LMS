const http = require('node:http');

jest.mock('../../src/config/database', () => ({
  sql: {},
  pool: { request: jest.fn() },
  connectDatabase: jest.fn(async () => {}),
}));
jest.mock('../../src/config/env', () => ({
  PORT: 3001,
  NODE_ENV: 'test',
  JWT_SECRET: 'test-secret-0123456789abcdef',
  FRONTEND_ORIGIN: 'http://127.0.0.1:5173',
  ALLOWED_ORIGINS: ['http://127.0.0.1:5173'],
  STUDENT_APP_URL: 'http://localhost:8080',
}));
jest.mock('../../src/services/quiz-store', () => ({ getQuizStore: jest.fn(), closeQuizStore: jest.fn() }));
jest.mock('../../src/services/student-sync', () => ({ startStudentSync: jest.fn(), syncStudentNow: jest.fn() }));
jest.mock('../../src/services/student-auth', () => ({ closeStudentAuthPool: jest.fn() }));
jest.mock('../../src/services/jobs/admin-jobs', () => ({
  registerJobHandler: jest.fn(),
  startAdminJobWorker: jest.fn(),
}));
jest.mock('../../src/services/mail/notification-mail', () => ({ startNotificationMailWorker: jest.fn() }));
jest.mock('../../src/services/support-chat-cleanup', () => ({ startSupportChatCleanup: jest.fn() }));
jest.mock('../../src/services/media/static-media', () => ({
  createStaticUploadsMiddleware: () => (_req, _res, next) => next(),
  buildUploadsStaticOptions: () => ({}),
}));
jest.mock('../../src/routes/auth', () => require('express').Router());
jest.mock('../../src/routes/dashboard', () => {
  const router = require('express').Router();
  router.get('/_small', (_req, res) => res.json({ ok: true }));
  router.get('/_sse', (_req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.send(`data: ${'x'.repeat(1200)}\n\n`);
  });
  return router;
});
jest.mock('../../src/routes/users', () => require('express').Router());
jest.mock('../../src/routes/reviewers', () => require('express').Router());
jest.mock('../../src/routes/courses', () => require('express').Router());
jest.mock('../../src/routes/enrollments', () => require('express').Router());
jest.mock('../../src/routes/quizzes', () => require('express').Router());
jest.mock('../../src/routes/material-workflow', () => require('express').Router());
jest.mock('../../src/routes/grades', () => require('express').Router());
jest.mock('../../src/routes/certificates', () => require('express').Router());
jest.mock('../../src/routes/notifications', () => require('express').Router());
jest.mock('../../src/routes/forum', () => require('express').Router());
jest.mock('../../src/routes/support-chat', () => require('express').Router());
jest.mock('../../src/routes/jobs', () => require('express').Router());
jest.mock('../../src/routes/settings', () => require('express').Router());
jest.mock('../../src/routes/roles', () => require('express').Router());
jest.mock('../../src/routes/org-units', () => require('express').Router());

process.env.CORS_EXTRA_ORIGINS = 'not-a-url,http://127.0.0.1:4173';
const app = require('../../src/server');

describe('server CORS, request shape, and gzip skip guards', () => {
  let server;
  let baseUrl;

  beforeAll(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(async () => {
    delete process.env.CORS_EXTRA_ORIGINS;
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  // Allows trusted localhost alias and edge cases.
  test('allows trusted localhost alias and edge cases', async () => {
    const trusted = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    expect(trusted.status).toBe(200);
    expect(trusted.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');

    const untrusted = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://evil.example' },
    });
    expect(untrusted.status).toBe(200);
    expect(untrusted.headers.get('access-control-allow-origin')).toBeNull();

    const oversized = await fetch(`${baseUrl}/health?q=${'a'.repeat(4120)}`);
    expect(oversized.status).toBe(400);
    const body = await oversized.json();
    expect(body.error.code).toBe('INVALID_REQUEST');
  });

  // Skips gzip for small payloads, HEAD requests, and SSE streams.
  test('skips gzip for small payloads, HEAD requests, and SSE streams', async () => {
    const smallRes = await fetch(`${baseUrl}/api/v1/dashboard/_small`, {
      headers: { 'Accept-Encoding': 'gzip' },
    });
    expect(smallRes.status).toBe(200);
    expect(smallRes.headers.get('content-encoding')).toBeNull();

    const headRes = await fetch(`${baseUrl}/api/v1/dashboard/_small`, {
      method: 'HEAD',
      headers: { 'Accept-Encoding': 'gzip' },
    });
    expect(headRes.status).toBe(200);

    const sseRes = await fetch(`${baseUrl}/api/v1/dashboard/_sse`, {
      headers: { 'Accept-Encoding': 'gzip' },
    });
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get('content-encoding')).toBeNull();
  });
});
