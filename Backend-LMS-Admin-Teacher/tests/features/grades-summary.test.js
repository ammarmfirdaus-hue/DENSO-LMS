// Grades summary tests: mocked-DB routes for grade CRUD, notify, materials, and session category limits.
const express = require('express');
const http = require('node:http');

const mockReq = {
  input: jest.fn(function () {
    return this;
  }),
  query: jest.fn(),
};
const mockTx = {
  begin: jest.fn(async () => {}),
  commit: jest.fn(async () => {}),
  rollback: jest.fn(async () => {}),
};
const mockPool = { request: jest.fn(() => mockReq) };

jest.mock('../../src/config/database', () => ({
  sql: {
    Transaction: jest.fn(() => mockTx),
    Request: jest.fn(() => mockReq),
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
  query: jest.fn(),
  execute: jest.fn(),
};
jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: jest.fn(() => mockStudentPool),
  getActiveStudentRecipient: jest.fn(async (npk) => ({ npk, fullname: 'Sari', email: 'sari@denso.co.id' })),
}));
jest.mock('../../src/services/mail/notification-mail', () => ({ isMailConfigured: jest.fn(() => true) }));
jest.mock('../../src/services/events/notification-events', () => ({ publishNotificationEvent: jest.fn() }));
jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => true),
  deleteStudentMaterial: jest.fn(async () => {}),
  enqueueStudentGradeSync: jest.fn(),
}));
jest.mock('../../src/routes/grades/helpers', () => ({
  db: { sql: require('../../src/config/database').sql, pool: mockPool },
  studentAuth: require('../../src/services/student-auth'),
  trustedWriteOrigin: (_req, _res, next) => next(),
  queueStudentGradeSync: jest.fn(),
  identitySchema: require('zod').z.object({
    npk: require('zod').z.string().min(1),
    courseCode: require('zod').z.string().min(1),
  }),
  gradeSchema: require('zod').z.object({
    score: require('zod').z.number().min(0).max(100),
    feedback: require('zod').z.string().optional(),
  }),
  notificationSchema: require('zod').z.object({
    title: require('zod').z.string().min(2),
    message: require('zod').z.string().min(2),
    sendEmail: require('zod').z.boolean().optional().default(false),
  }),
  parseJsonMap: (raw) => {
    try {
      return typeof raw === 'string' ? JSON.parse(raw) : raw || {};
    } catch {
      return {};
    }
  },
  bindIdentity: (req, npk, courseCode, user) =>
    req
      .input('npk', 'VarChar', npk)
      .input('courseCode', 'VarChar', courseCode)
      .input('isAdmin', 'Bit', user.role !== 'teacher')
      .input('teacher', 'VarChar', user.sub),
  resolveAuthorizedGradeContext: async (req) => ({
    identity: { npk: req.params.npk, courseCode: req.params.courseCode },
    studentPool: mockStudentPool,
  }),
}));

const { registerGradeSummaryRoutes } = require('../../src/routes/grades/summary');
const { registerSessionMaterialRoutes } = require('../../src/routes/courses/sessions-materials');

async function withServer(fn) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = {
      role: req.headers['x-role'] || 'admin',
      sub: '1001',
      name: 'Admin',
      permissions: ['grades.view', 'grades.edit', 'courses.manage_sessions'],
    };
    next();
  });
  const gRouter = express.Router();
  registerGradeSummaryRoutes(gRouter);
  app.use('/api/grades', gRouter);

  const cRouter = express.Router();
  registerSessionMaterialRoutes(cRouter);
  app.use('/api/courses', cRouter);

  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { port } = srv.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((r) => srv.close(r));
  }
}

beforeEach(() => jest.clearAllMocks());

// Grade list, PATCH, notify, materials summary, and DELETE all succeed against mocked snapshot data.
test('grades summary GET, PATCH, and edge cases', async () => {
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('student_progress_snapshots p') && q.includes('TOP 500')) {
      return {
        recordset: [
          {
            student_npk: '30001',
            course_code: 'CRS-1',
            course_title: '5S',
            category: 'Wajib',
            teacher_npk: '2001',
            teacher_name: 'Dosen',
            progress: 100,
            enrollment_status: 'completed',
            score: 85,
            quiz_score: 90,
            graded_at: '2026-01-01T00:00:00.000Z',
            source_updated_at: '2026-01-01T00:00:00.000Z',
          },
        ],
      };
    }
    if (q.includes('INSERT INTO dbo.lms_notifications')) return { recordset: [{ notification_id: 99 }] };
    if (q.includes('SELECT TOP 1 p.score')) return { recordset: [{ score: 85, course_title: '5S' }] };
    return { recordset: [{ affected: 1 }] };
  });

  mockStudentPool.query.mockImplementation(async (sql) => {
    if (sql.includes('FROM student_accounts'))
      return [[{ npk: '30001', fullname: 'Sari', department: 'QA', position_name: 'Staff', avatar_path: '/a.png' }]];
    if (sql.includes('q.passing_score FROM course_quizzes')) return [[{ course_code: 'CRS-1', passing_score: 75 }]];
    if (sql.includes('total_points')) return [[{ quiz_id: 1, course_code: 'CRS-1', q_count: 2, total_points: 80 }]];
    if (sql.includes("question_type <> 'pg'")) return [[{ quiz_id: 1, question_id: 10 }]];
    if (sql.includes('FROM course_quiz_attempts a') && sql.includes('question_scores')) {
      return [
        [
          {
            npk: '30001',
            course_code: 'CRS-1',
            quiz_id: 1,
            quiz_status: 'published',
            question_scores: '{}',
            score_released: 0,
          },
        ],
      ];
    }
    if (sql.includes('FROM course_quiz_attempts a')) {
      return [
        [
          {
            npk: '30001',
            course_code: 'CRS-1',
            total_attempts: 1,
            released_attempts: 0,
            pending_release_attempts: 1,
            latest_submitted_at: '2026-01-02T00:00:00.000Z',
          },
        ],
      ];
    }
    if (sql.includes('FROM course_enrollments e')) {
      return [
        [
          {
            npk: '30001',
            course_code: 'CRS-1',
            opened_at: '2026-01-01',
            enrolled_at: '2026-01-01',
            completed_at: '2026-01-02',
          },
        ],
      ];
    }
    return [[]];
  });

  mockStudentPool.execute.mockImplementation(async (sql) => {
    if (sql.includes('FROM course_enrollments e')) {
      return [[{ enrollment_id: 1, student_id: 10, course_id: 2, progress: 100, npk: '30001', course_code: 'CRS-1' }]];
    }
    return [
      [
        { material_id: 1, progress_status: 'completed', opened_at: '2026-01-02T00:00:00.000Z' },
        { material_id: 2, progress_status: 'in_progress', opened_at: '2026-01-01T00:00:00.000Z' },
        { material_id: 3, progress_status: 'not_started', opened_at: null },
      ],
    ];
  });

  await withServer(async (base) => {
    const rList = await fetch(`${base}/api/grades?npk=30001&course=CRS-1&category=Wajib`);
    const jList = await rList.json();
    expect(rList.status).toBe(200);
    expect(jList.grades[0].ready_for_release).toBe(true);

    const rPatch = await fetch(`${base}/api/grades/30001/CRS-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ score: 92, feedback: 'Bagus' }),
    });
    expect(rPatch.status).toBe(200);

    const rNotify = await fetch(`${base}/api/grades/30001/CRS-1/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Nilai Dirilis', message: 'Cek portal student', sendEmail: true }),
    });
    expect(rNotify.status).toBe(201);

    const rMat = await fetch(`${base}/api/grades/30001/CRS-1/materials`);
    const jMat = await rMat.json();
    expect(rMat.status).toBe(200);
    expect(jMat.summary.completedMaterials).toBe(1);

    const rDel = await fetch(`${base}/api/grades/30001/CRS-1`, { method: 'DELETE' });
    expect(rDel.status).toBe(200);
  });
});

// Session create/update enforces category limits and validates the course code, returning 400/409/201 as appropriate.
test('courses sessions-materials create/update limits & validations', async () => {
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('SELECT COUNT(*) AS cnt FROM dbo.course_sessions')) return { recordset: [{ cnt: 1 }] };
    if (q.includes('SELECT course_id, title FROM dbo.course_sessions'))
      return { recordset: [{ course_id: 5, title: 'Sesi 1' }] };
    if (q.includes('review_status')) return { recordset: [{ review_status: 'draft', status: 'active' }] };
    return { recordset: [{ ok: 1, session_id: 10, title: 'Modul', session_category: 'modul' }] };
  });

  await withServer(async (base) => {
    const rBad = await fetch(`${base}/api/courses/abc/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'A' }),
    });
    expect(rBad.status).toBe(400);

    const rLimit = await fetch(`${base}/api/courses/5/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Pretest 2', sessionCategory: 'pretest' }),
    });
    expect(rLimit.status).toBe(409);

    const rOk = await fetch(`${base}/api/courses/5/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Modul Baru', sessionCategory: 'modul' }),
    });
    expect(rOk.status).toBe(201);

    const rPutLimit = await fetch(`${base}/api/courses/sessions/10`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionCategory: 'posttest' }),
    });
    expect(rPutLimit.status).toBe(409);
  });
});
