const http = require('node:http');
const express = require('express');

let mockUser = { sub: 'T01', role: 'teacher' };
let mockCourseRow = {
  course_id: 10,
  course_code: 'CRS-1',
  title: 'Safety',
  description: '',
  category: 'Wajib',
  enrollment_scope: 'all',
  review_status: 'draft',
  created_by: 'T01',
  assigned_trainer_npk: 'T01',
};
let mockExistingQuizzes = [];
let mockMysqlCourseRows = [];
let mockResetAffected = 1;

function mockSqlReq() {
  const req = {
    input: () => req,
    query: jest.fn(async (q) => {
      if (q.includes('FROM dbo.courses') && q.includes('course_code=@code')) {
        return { recordset: mockCourseRow ? [mockCourseRow] : [] };
      }
      if (q.includes('SELECT @@ROWCOUNT AS affected')) {
        return { recordset: [{ affected: mockResetAffected }] };
      }
      return { recordset: [] };
    }),
  };
  return req;
}

jest.mock('../../src/config/database', () => ({
  sql: { BigInt: 'BigInt', VarChar: () => 'VarChar', NVarChar: () => 'NVarChar' },
  pool: { request: () => mockSqlReq() },
}));

jest.mock('../../src/config/env', () => ({}));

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

jest.mock('../../src/middleware/pagination', () => ({
  paginateCollection: (_req, rows) => ({ data: rows }),
}));

jest.mock('../../src/middleware/forum-upload', () => ({
  courseCoverUpload: { single: () => (_req, _res, next) => next() },
}));

jest.mock('../../src/middleware/rate-limit', () => ({
  uploadLimiter: (_req, _res, next) => next(),
}));

jest.mock('../../src/services/media/forum-image', () => ({ parseImageBuffer: () => true }));
jest.mock('../../src/services/media/image-converter', () => ({
  convertImageBufferToWebP: async () => ({ buffer: Buffer.from('W'), extension: '.webp' }),
}));
jest.mock('../../src/services/media/static-media', () => ({
  sendImmutableMediaFile: (_res, _next, p) => _res.status(p ? 200 : 404).json({ path: p }),
}));

let mockConn;
jest.mock('../../src/services/quiz-store', () => ({
  getQuizStore: () => ({
    execute: jest.fn(async (q) => {
      if (q.includes('SELECT course_id FROM courses')) {
        const res = [mockMysqlCourseRows];
        if (!mockMysqlCourseRows.length) mockMysqlCourseRows = [{ course_id: 55 }];
        return res;
      }
      return [{ insertId: 1 }];
    }),
    getConnection: async () => mockConn,
  }),
}));

const quizzesRouter = require('../../src/routes/quizzes');

describe('quizzes image resolution, validation, and saveQuiz workflow', () => {
  let server;
  let baseUrl;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/v1/quizzes', quizzesRouter);
    app.use((err, _req, res, _next) => res.status(500).json({ error: { message: err.message } }));
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/quizzes`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    mockUser = { sub: 'T01', role: 'teacher' };
    mockCourseRow = {
      course_id: 10,
      course_code: 'CRS-1',
      title: 'Safety',
      description: '',
      category: 'Wajib',
      enrollment_scope: 'all',
      review_status: 'draft',
      created_by: 'T01',
      assigned_trainer_npk: 'T01',
    };
    mockExistingQuizzes = [];
    mockMysqlCourseRows = [];
    mockResetAffected = 1;
    mockConn = {
      beginTransaction: jest.fn(async () => {}),
      execute: jest.fn(async (q) => {
        if (q.includes('SELECT quiz_id FROM course_quizzes')) return [mockExistingQuizzes];
        if (q.includes('INSERT INTO course_quizzes')) return [{ insertId: 77 }];
        return [{}];
      }),
      commit: jest.fn(async () => {}),
      rollback: jest.fn(async () => {}),
      release: jest.fn(),
    };
  });

  // validates quiz image paths and rejects invalid/locked save.
  test('validates quiz image paths and rejects invalid/locked save', async () => {
    expect((await fetch(`${baseUrl}/images/not-a-uuid.jpg`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/images/123e4567-e89b-12d3-a456-426614174000.png`)).status).toBe(200);

    // Invalid PG options (<2)
    const badRes = await fetch(`${baseUrl}/CRS-1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Post Test',
        questions: [{ questionType: 'pg', text: 'Apa ini?', options: ['A'], correctOption: 0 }],
      }),
    });
    expect(badRes.status).toBe(400);

    // Pending review course locked -> 409
    mockCourseRow = { ...mockCourseRow, review_status: 'pending_review' };
    const reviewLockRes = await fetch(`${baseUrl}/CRS-1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Post Test',
        questions: [{ questionType: 'pg', text: 'Apa ini?', options: ['A', 'B'], correctOption: 0, points: 100 }],
      }),
    });
    expect(reviewLockRes.status).toBe(409);

    // Course not found -> 404
    mockCourseRow = null;
    expect(
      (
        await fetch(`${baseUrl}/CRS-NONE`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Post Test',
            questions: [{ questionType: 'pg', text: 'Apa ini?', options: ['A', 'B'], correctOption: 0, points: 100 }],
          }),
        })
      ).status
    ).toBe(404);
  });

  // Creates on POST and edge cases.
  test('creates on POST and edge cases', async () => {
    const payload = {
      title: 'Post Test Final',
      description: 'Deskripsi',
      passingScore: 75,
      maxTabViolations: 3,
      status: 'draft',
      questions: [
        { questionType: 'pg', text: 'Soal 1', options: ['Ya', 'Tidak'], correctOption: 0, points: 50 },
        { questionType: 'essay', text: 'Jelaskan', answerKey: 'Safety first', points: 50 },
      ],
    };

    const postRes = await fetch(`${baseUrl}/CRS-1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    expect(postRes.status).toBe(201);
    const postBody = await postRes.json();
    expect(postBody.saved).toBe(true);
    expect(postBody.reviewReset).toBe(true);

    // PUT when missing -> 404
    mockExistingQuizzes = [];
    const putMissing = await fetch(`${baseUrl}/CRS-1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    expect(putMissing.status).toBe(404);

    // Duplicate POST -> 409; PUT when exists -> 200
    mockExistingQuizzes = [{ quiz_id: 77 }];
    const dupPost = await fetch(`${baseUrl}/CRS-1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    expect(dupPost.status).toBe(409);

    const putOk = await fetch(`${baseUrl}/CRS-1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    expect(putOk.status).toBe(200);
  });
});
