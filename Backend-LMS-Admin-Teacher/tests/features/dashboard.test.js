const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');

const mockReq = {
  input: jest.fn(function () {
    return this;
  }),
  query: jest.fn(async () => ({ recordset: [] })),
};
const mockPool = { request: jest.fn(() => mockReq) };

jest.mock('../../src/config/database', () => ({
  sql: {
    Bit: 'Bit',
    Date: 'Date',
    BigInt: 'BigInt',
    Int: 'Int',
    VarChar: jest.fn(() => 'VarChar'),
    NVarChar: jest.fn(() => 'NVarChar'),
    Decimal: jest.fn(() => 'Decimal'),
  },
  pool: mockPool,
}));

const mockStudentPool = {
  query: jest.fn(async () => [[]]),
  execute: jest.fn(async () => [[]]),
};

jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: jest.fn(() => mockStudentPool),
  isStudentSessionActive: jest.fn(async () => true),
  listStudentActivityLogs: jest.fn(async () => []),
  closeStudentAuthPool: jest.fn(async () => {}),
}));

jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => true),
}));

jest.mock('../../src/services/learner-stats', () => ({
  DEFAULT_LEARNER_STATS: { enrolled_count: 0, completed_count: 0, avg_progress: 0 },
  loadCourseLearnerStatsMap: jest.fn(
    async () => new Map([['DX-01', { enrolled_count: 2, completed_count: 1, avg_progress: 75 }]])
  ),
}));

jest.mock('../../src/services/dashboard-analytics', () => ({
  loadDashboardAnalytics: jest.fn(async () => ({ kpis: { totalCourses: 3 } })),
  getActivityFeed: jest.fn(async () => [{ activity_id: 'a1', title: 'Login Admin' }]),
}));

jest.mock('../../src/routes/courses/overview', () => ({
  loadCourseOverview: jest.fn(async (id) => ({
    course: { course_id: id, course_code: 'DX-01', title: 'LOTO' },
    sessions: [],
  })),
}));

jest.mock('../../src/routes/courses/helpers', () => {
  const actual = jest.requireActual('../../src/routes/courses/helpers');
  return {
    ...actual,
    courseAccess: jest.fn(async () => true),
  };
});

jest.mock('../../src/routes/grades/helpers', () => ({
  db: { sql: require('../../src/config/database').sql, pool: mockPool },
  studentAuth: { getStudentManagementPool: jest.fn(() => mockStudentPool) },
  trustedWriteOrigin: (_req, _res, next) => next(),
  identitySchema: require('zod').z.object({
    npk: require('zod').z.string().min(1),
    courseCode: require('zod').z.string().min(1),
  }),
  gradeSchema: require('zod').z.object({
    score: require('zod').z.number().min(0).max(100).optional(),
    feedback: require('zod').z.string().optional(),
    releaseScore: require('zod').z.boolean().optional(),
    questionScores: require('zod').z.record(require('zod').z.string(), require('zod').z.number()).optional(),
    questionResults: require('zod').z.record(require('zod').z.string(), require('zod').z.boolean()).optional(),
  }),
  bulkStudentReleaseSchema: require('zod').z.object({
    attemptIds: require('zod').z.array(require('zod').z.coerce.number().int().positive()).min(1),
    feedback: require('zod').z.string().optional(),
    forceResend: require('zod').z.boolean().optional(),
  }),
  singleAttemptGradeSchema: require('zod').z.object({
    score: require('zod').z.number().min(0).max(100).optional(),
    feedback: require('zod').z.string().optional(),
    releaseScore: require('zod').z.boolean().optional(),
    questionScores: require('zod').z.record(require('zod').z.string(), require('zod').z.number()).optional(),
    questionResults: require('zod').z.record(require('zod').z.string(), require('zod').z.boolean()).optional(),
  }),
  loadAccessibleCourseMap: jest.fn(async () => new Map([['DX-01', { title: 'Keselamatan LOTO' }]])),
  guardReleaseAttemptRows: jest.fn(() => true),
  resolveAuthorizedGradeContext: jest.fn(async (req) => ({
    identity: { npk: req.params.npk, courseCode: req.params.courseCode },
    courseAccessRow: { course_id: 10, course_code: req.params.courseCode, title: 'Keselamatan LOTO' },
    studentPool: mockStudentPool,
  })),
  syncReleasedPostTestEnrollment: jest.fn(async () => {}),
  notifyStudentGradePublished: jest.fn(async () => {}),
}));

const dashboardRouter = require('../../src/routes/dashboard');
const coursesRouter = require('../../src/routes/courses');
const { registerGradeReleaseRoutes } = require('../../src/routes/grades/release');
const { errorHandler } = require('../../src/middleware/errors');

function signToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  })}`;
}

let srv;
let baseUrl;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use('/api/v1/courses', coursesRouter);
  const gRouter = express.Router();
  app.use(
    '/api/v1/grades',
    (req, _res, next) => {
      req.user = { sub: '100001', role: 'admin', name: 'Admin', permissions: ['grades.edit', 'grades.view'] };
      next();
    },
    gRouter
  );
  registerGradeReleaseRoutes(gRouter);
  app.use(errorHandler);
  srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  baseUrl = `http://127.0.0.1:${srv.address().port}`;
});
afterAll(async () => {
  if (srv) await new Promise((r) => srv.close(r));
});
beforeEach(() => {
  jest.clearAllMocks();
});

// Verifies grades/release grades post_test & module quiz attempts.
test('grades/release grades post_test & module quiz attempts', async () => {
  mockReq.query.mockResolvedValue({ recordset: [{ course_id: 10, course_code: 'DX-01', title: 'LOTO' }] });
  mockStudentPool.execute.mockImplementation(async (sqlStr) => {
    if (sqlStr.includes('WHERE a.attempt_id = ?')) {
      return [
        [
          {
            attempt_id: 50,
            quiz_id: 9,
            quiz_type: 'post_test',
            session_id: 0,
            passing_score: 75,
            score_released: 0,
            student_id: 1,
            course_id: 10,
          },
        ],
      ];
    }
    if (sqlStr.includes('SELECT question_id, points FROM course_quiz_questions')) {
      return [
        [
          { question_id: 101, points: 50 },
          { question_id: 102, points: 50 },
        ],
      ];
    }
    if (sqlStr.includes('FROM course_quiz_questions WHERE quiz_id IN')) {
      return [[{ quiz_id: 9, question_id: 101, question_type: 'pg', points: 100 }]];
    }
    if (sqlStr.includes('a.attempt_id IN')) {
      return [
        [
          {
            attempt_id: 50,
            course_code: 'DX-01',
            quiz_id: 9,
            quiz_type: 'post_test',
            quiz_title: 'PT',
            session_id: 0,
            score: 100,
            passing_score: 75,
            score_released: 0,
            student_id: 1,
            course_id: 10,
            student_npk: '400001',
          },
        ],
      ];
    }
    return [[]];
  });

  const adminToken = signToken({
    sub: '100001',
    role: 'admin',
    name: 'Admin',
    permissions: ['grades.edit', 'grades.view'],
  });

  const rSingle = await fetch(`${baseUrl}/api/v1/grades/400001/DX-01/quiz-attempts/50`, {
    method: 'PATCH',
    headers: { Authorization: adminToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ questionResults: { 101: true, 102: false }, feedback: 'Cek nomor 2', releaseScore: true }),
  });
  expect(rSingle.status).toBe(200);
  expect((await rSingle.json()).score).toBe(50);

  // Module quiz non-released score
  mockStudentPool.execute.mockResolvedValueOnce([
    [
      {
        attempt_id: 51,
        quiz_id: 10,
        quiz_type: 'module_quiz',
        session_id: 3,
        passing_score: 70,
        score_released: 1,
        student_id: 1,
        course_id: 10,
      },
    ],
  ]);
  const rMod = await fetch(`${baseUrl}/api/v1/grades/400001/DX-01/quiz-attempts/51`, {
    method: 'PATCH',
    headers: { Authorization: adminToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ score: 88, feedback: 'Mantap', releaseScore: false }),
  });
  expect(rMod.status).toBe(200);

  const rBulk = await fetch(`${baseUrl}/api/v1/grades/400001/bulk-release`, {
    method: 'POST',
    headers: { Authorization: adminToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ attemptIds: [50], feedback: 'Released bulk', forceResend: true }),
  });
  expect(rBulk.status).toBe(200);
});

// Verifies dashboard summary/activity/SSE and courses queries.
test('dashboard summary/activity/SSE and courses queries', async () => {
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('SELECT course_id, course_code, title FROM dbo.courses WHERE course_id')) {
      return { recordset: [{ course_id: 1, course_code: 'DX-01', title: 'LOTO' }] };
    }
    return {
      recordset: [
        { course_id: 1, course_code: 'DX-01', title: 'LOTO', session_id: 1, sort_order: 1, material_count: 2 },
      ],
    };
  });
  mockStudentPool.execute.mockResolvedValue([
    [
      {
        student_id: 1,
        npk: '400001',
        fullname: 'Dina',
        email: 'd@d.co.id',
        enrollment_status: 'completed',
        progress: 100,
        quiz_score: 90,
        total_materials: 2,
        completed_materials: 2,
        total_quizzes: 1,
        attempted_quizzes: 1,
        released_quizzes: 1,
        avg_released_score: 90,
        opened_at: '2026-01-01T00:00:00Z',
        enrolled_at: '2026-01-01T00:00:00Z',
        completed_at: '2026-01-02T00:00:00Z',
      },
      {
        student_id: 2,
        npk: '400002',
        fullname: 'Budi',
        email: null,
        enrollment_status: 'enrolled',
        progress: 40,
        quiz_score: null,
        total_materials: 2,
        completed_materials: 1,
        reading_materials: 1,
        total_quizzes: 1,
        attempted_quizzes: 0,
        released_quizzes: 0,
        opened_at: '2026-01-03T00:00:00Z',
      },
      {
        student_id: 3,
        npk: '400003',
        fullname: 'Cici',
        email: null,
        enrollment_status: 'enrolled',
        progress: 0,
        total_materials: 2,
        completed_materials: 0,
        reading_materials: 0,
        total_quizzes: 1,
        attempted_quizzes: 0,
        released_quizzes: 0,
      },
    ],
  ]);

  const adminToken = signToken({
    sub: '100001',
    role: 'admin',
    name: 'Admin',
    permissions: ['dashboard.view', 'activity.view', 'courses.view'],
  });

  expect((await fetch(`${baseUrl}/api/v1/dashboard/courses`, { headers: { Authorization: adminToken } })).status).toBe(
    200
  );
  expect((await fetch(`${baseUrl}/api/v1/dashboard/activity`, { headers: { Authorization: adminToken } })).status).toBe(
    200
  );

  const ac = new AbortController();
  const rSse = await fetch(`${baseUrl}/api/v1/dashboard/activity/events`, {
    headers: { Authorization: adminToken },
    signal: ac.signal,
  });
  expect(rSse.status).toBe(200);
  ac.abort();

  expect((await fetch(`${baseUrl}/api/v1/courses/1/sessions`, { headers: { Authorization: adminToken } })).status).toBe(
    200
  );
  expect((await fetch(`${baseUrl}/api/v1/courses/1/detail`, { headers: { Authorization: adminToken } })).status).toBe(
    200
  );
  const rPart = await fetch(`${baseUrl}/api/v1/courses/1/participants`, { headers: { Authorization: adminToken } });
  const jPart = await rPart.json();
  expect(rPart.status).toBe(200);
  expect(jPart.summary).toEqual({ total: 3, in_progress: 1, completed: 1, not_started: 1 });
});
