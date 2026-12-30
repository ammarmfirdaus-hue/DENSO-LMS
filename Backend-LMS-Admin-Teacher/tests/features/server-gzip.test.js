const http = require('node:http');
const zlib = require('node:zlib');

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
  STUDENT_APP_URL: 'http://127.0.0.1:8080',
}));
jest.mock('../../src/services/quiz-store', () => ({ getQuizStore: jest.fn() }));
jest.mock('../../src/services/student-sync', () => ({ startStudentSync: jest.fn(), syncStudentNow: jest.fn() }));
jest.mock('../../src/services/jobs/admin-jobs', () => ({ startAdminJobWorker: jest.fn() }));
jest.mock('../../src/services/mail/notification-mail', () => ({ startNotificationMailWorker: jest.fn() }));
jest.mock('../../src/services/mail/account-mail', () => ({ startAccountMailWorker: jest.fn() }));
jest.mock('../../src/services/mail/review-mail', () => ({ startReviewMailWorker: jest.fn() }));
jest.mock('../../src/services/media/static-media', () => ({
  createStaticUploadsMiddleware: () => (_req, _res, next) => next(),
  buildUploadsStaticOptions: () => ({}),
}));
jest.mock('../../src/routes/auth', () => require('express').Router());
jest.mock('../../src/routes/users', () => require('express').Router());
jest.mock('../../src/routes/reviewers', () => require('express').Router());
jest.mock('../../src/routes/courses', () => require('express').Router());
jest.mock('../../src/routes/enrollments', () => require('express').Router());
jest.mock('../../src/routes/quizzes', () => require('express').Router());
jest.mock('../../src/routes/material-workflow', () => require('express').Router());
jest.mock('../../src/routes/grades', () => require('express').Router());
jest.mock('../../src/routes/certificates', () => require('express').Router());
jest.mock('../../src/routes/dashboard', () => {
  const router = require('express').Router();
  router.get('/_test-large', (_req, res) => res.json({ payload: 'x'.repeat(1600) }));
  return router;
});
jest.mock('../../src/routes/notifications', () => require('express').Router());
jest.mock('../../src/routes/forum', () => require('express').Router());
jest.mock('../../src/routes/support-chat', () => require('express').Router());
jest.mock('../../src/routes/jobs', () => require('express').Router());

const app = require('../../src/server');

describe('server gzip compression and health endpoint', () => {
  // Verifies serves /health and compresses large payloads when Accept-Encoding.
  test('serves /health and compresses large payloads when Accept-Encoding', async () => {
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    try {
      const healthRes = await fetch(`http://127.0.0.1:${port}/health`);
      expect(healthRes.status).toBe(200);
      expect(await healthRes.json()).toEqual({ status: 'ok' });

      const gzipData = await new Promise((resolve, reject) => {
        http
          .get(
            `http://127.0.0.1:${port}/api/v1/dashboard/_test-large`,
            { headers: { 'Accept-Encoding': 'gzip' } },
            (res) => {
              const chunks = [];
              res.on('data', (c) => chunks.push(c));
              res.on('end', () => resolve({ headers: res.headers, raw: Buffer.concat(chunks) }));
            }
          )
          .on('error', reject);
      });

      expect(gzipData.headers['content-encoding']).toBe('gzip');
      const decoded = JSON.parse(zlib.gunzipSync(gzipData.raw).toString('utf8'));
      expect(decoded.payload).toHaveLength(1600);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
