const http = require('node:http');
const EventEmitter = require('node:events');
const express = require('express');

const mockForumEvents = new EventEmitter();
let mockUser = { sub: 'ADM01', role: 'admin', exp: Math.floor(Date.now() / 1000) + 3600 };

function mockMakeReq() {
  const req = {
    input: () => req,
    query: jest.fn(async (q) => {
      if (q.includes('SELECT c.course_code'))
        return { recordset: [{ course_code: 'CRS-1', session_code: 10, is_open: 1 }] };
      if (q.includes('OUTPUT INSERTED.thread_id')) return { recordset: [{ thread_id: 99 }] };
      if (q.includes('AS is_open')) return { recordset: [{ is_open: 1 }] };
      if (q.includes('FROM dbo.employee_accounts') || q.includes('FROM dbo.courses c'))
        return { recordset: [{ ok: 1 }] };
      return { recordset: [{ thread_id: 1, title: 'Topik', status: 'visible' }] };
    }),
  };
  return req;
}

class MockTransaction {
  async begin() {}
  async commit() {}
  async rollback() {}
}

class MockTxReq {
  input() {
    return this;
  }
  async query() {
    return { recordset: [] };
  }
}

jest.mock('../../src/config/database', () => ({
  sql: {
    BigInt: 'BigInt',
    Bit: 'Bit',
    VarChar: () => 'VarChar',
    NVarChar: () => 'NVarChar',
    Transaction: MockTransaction,
    Request: jest.fn(() => new MockTxReq()),
  },
  pool: { request: () => mockMakeReq() },
}));

jest.mock('../../src/middleware/auth', () => ({
  authenticate: (req, _res, next) => {
    req.user = mockUser;
    next();
  },
  requirePermission: () => (_req, _res, next) => next(),
}));

jest.mock('../../src/middleware/trusted-origin', () => ({
  createTrustedOriginGuard: () => (_req, _res, next) => next(),
}));

jest.mock('../../src/middleware/rate-limit', () => ({
  forumUploadLimiter: (_req, _res, next) => next(),
}));

jest.mock('../../src/middleware/forum-upload', () => ({
  forumUploadDirectory: require('node:path').join(require('node:os').tmpdir(), 'denso-forum-test'),
  forumImageUpload: { single: () => (_req, _res, next) => next() },
}));

jest.mock('../../src/services/media/forum-image', () => ({
  validateForumImageBuffer: () => true,
  convertForumImageToWebP: async () => Buffer.from('WEBP'),
}));

jest.mock('../../src/services/events/forum-events', () => ({
  forumEvents: mockForumEvents,
  publishForumEvent: jest.fn(),
}));

jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: () => ({
    query: jest.fn(async () => [[{ id: 7, npk: 'STU07', full_name: 'Siswa 7', role: 'student' }]]),
  }),
}));

jest.mock('../../src/services/student-sync', () => ({
  ensureCoursesSyncedToPostgres: jest.fn(async () => {}),
}));

const forumRouter = require('../../src/routes/forum');

describe('forum management, threads, and SSE events', () => {
  let server;
  let baseUrl;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/v1/forum', forumRouter);
    app.use((err, _req, res, _next) => res.status(500).json({ error: { message: err.message } }));
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/forum`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  // Verifies streams SSE ready and forum events with concurrent connection.
  test('streams SSE ready and forum events with concurrent connection', async () => {
    mockUser = { sub: 'ADM99', role: 'admin', exp: Math.floor(Date.now() / 1000) + 3600 };

    const openStream = () =>
      new Promise((resolve, reject) => {
        const req = http.get(`${baseUrl}/events?courseCode=CRS-1&sessionCode=10`, (res) => {
          let received = '';
          res.on('data', (chunk) => {
            received += chunk.toString('utf8');
            if (received.includes('event: ready')) resolve({ req, res, received });
          });
        });
        req.on('error', reject);
      });

    const s1 = await openStream();
    const s2 = await openStream();
    const s3 = await openStream();
    expect(s1.received).toContain('event: ready');

    // Emit matching and non-matching events
    mockForumEvents.emit('change', { id: 1, courseCode: 'OTHER', sessionCode: '10' });
    mockForumEvents.emit('change', { id: 2, courseCode: 'CRS-1', sessionCode: '10' });

    const limitRes = await fetch(`${baseUrl}/events?courseCode=CRS-1&sessionCode=10`);
    expect(limitRes.status).toBe(429);

    s1.req.destroy();
    s2.req.destroy();
    s3.req.destroy();
    await new Promise((r) => setTimeout(r, 30));
  });

  // Verifies serves management courses, threads, and edge cases.
  test('serves management courses, threads, and edge cases', async () => {
    mockUser = { sub: 'ADM01', role: 'admin', exp: Math.floor(Date.now() / 1000) + 3600 };
    expect((await fetch(`${baseUrl}/management/courses`)).status).toBe(200);
    expect((await fetch(`${baseUrl}/management/threads`)).status).toBe(400);
    expect((await fetch(`${baseUrl}/management/threads?courseCode=CRS-1&sessionCode=10`)).status).toBe(200);
    expect((await fetch(`${baseUrl}/courses/CRS-1/sessions/10`)).status).toBe(200);

    const toggleRes = await fetch(`${baseUrl}/management/sessions/CRS-1/10`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isOpen: false }),
    });
    expect(toggleRes.status).toBe(200);

    mockUser = { sub: 'STU07', role: 'student', exp: Math.floor(Date.now() / 1000) + 3600 };
    expect((await fetch(`${baseUrl}/management/courses`)).status).toBe(403);
    expect(
      (
        await fetch(`${baseUrl}/management/sessions/CRS-1/10`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isOpen: true }),
        })
      ).status
    ).toBe(403);
  });
});
