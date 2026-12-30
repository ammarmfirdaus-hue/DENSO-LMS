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
const mockMysqlPool = { query: jest.fn(async () => [[]]), execute: jest.fn(async () => [[{ count: 2 }]]) };

jest.resetModules();
jest.doMock('mysql2/promise', () => ({ createPool: jest.fn(() => mockMysqlPool) }));
jest.doMock('../../src/config/database', () => ({
  sql: {
    Transaction: jest.fn(() => mockTx),
    Request: jest.fn(() => mockReq),
    ISOLATION_LEVEL: { SERIALIZABLE: 1, READ_COMMITTED: 2 },
    Bit: 'Bit',
    Date: 'Date',
    DateTime2: 'DateTime2',
    BigInt: 'BigInt',
    Int: 'Int',
    Char: jest.fn(() => 'Char'),
    VarChar: jest.fn(() => 'VarChar'),
    NVarChar: jest.fn(() => 'NVarChar'),
  },
  pool: mockPool,
}));
jest.doMock('../../src/services/student-auth', () => ({
  getStudentManagementPool: jest.fn(() => mockMysqlPool),
  createStudentAccount: jest.fn(async () => {}),
  updateStudentAccount: jest.fn(async () => ({ npk: '30001' })),
  getStudentAccountState: jest.fn(async () => ({
    status: 'active',
    role: 'student',
    fullname: 'Sari',
    email: 'sari@denso.co.id',
    hasPassword: true,
  })),
  deactivateStudentAccount: jest.fn(async () => true),
  deleteStudentAccount: jest.fn(async () => true),
}));
jest.doMock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => true),
  syncCoursesToStudentDb: jest.fn(async () => ({ ok: true })),
}));
jest.doMock('../../src/services/course-enrollments', () => ({
  enrollCourseAudience: jest.fn(async () => ({ enrolled: 5 })),
}));
jest.doMock('../../src/services/mail/review-mail', () => ({
  validateEmailDeliverability: jest.fn(async () => ({
    deliverable: true,
    status: 'ready',
    checks: { mxHosts: ['mx.denso.co.id'] },
  })),
  sendReviewInvitation: jest.fn(async () => ({
    delivered: true,
    status: 'accepted',
    messageId: 'm1',
    smtpResponse: '250 OK',
    checks: { mxHosts: ['mx.denso.co.id'] },
  })),
}));
jest.doMock('../../src/services/mail/account-mail', () => ({
  sendAccountCredentials: jest.fn(async () => {}),
}));
jest.doMock('../../src/services/review-transfer', () => ({
  transferReviewerTasks: jest.fn(async () => {}),
}));
jest.doMock('../../src/routes/courses/overview', () => ({
  loadCourseOverview: jest.fn(async (id) => ({
    course: { course_id: id, course_code: 'CRS-1', title: 'Safety', reviewer_npk: '50001' },
    sessions: [],
  })),
}));
jest.doMock('../../src/routes/courses/helpers', () => ({
  isReviewSession: jest.fn(() => false),
  parseCourseRouteId: jest.fn((v) => ({ success: /^\d+$/.test(String(v)), data: Number(v) })),
  courseAccess: jest.fn(async () => true),
  getActiveLearnersForCourse: jest.fn(async () => []),
  validateCourseContentCompleteness: jest.fn(async () => ({ ok: true, missing: [] })),
}));
jest.doMock('../../src/middleware/auth', () => ({
  authenticate: (req, _res, next) => {
    req.user ||= { role: req.headers['x-role'] || 'admin', sub: req.headers['x-sub'] || '1001', name: 'Tester' };
    next();
  },
  requirePermission: () => (_req, _res, next) => next(),
}));

const dashboardRouter = require('../../src/routes/dashboard');
const { registerReviewRoutes } = require('../../src/routes/courses/review');
const { registerUserJobHandler } = require('../../src/services/jobs/user-job-handler');

async function withServer(fn) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = {
      role: req.headers['x-role'] || 'admin',
      sub: req.headers['x-sub'] || '1001',
      name: 'Tester',
      permissions: [
        'dashboard.view',
        'courses.view',
        'materials.review',
        'materials.publish',
        'materials.send_to_reviewer',
        'courses.create',
      ],
    };
    next();
  });
  app.use('/api/dashboard', dashboardRouter);
  const cRouter = express.Router();
  registerReviewRoutes(cRouter);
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

// Verifies dashboard routes cover nav-badges for admin/teacher/reviewer.
test('dashboard routes cover nav-badges for admin/teacher/reviewer', async () => {
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('notification_reads')) return { recordset: [{ count: 3 }] };
    if (q.includes('support_chat_messages')) return { recordset: [{ count: 4 }] };
    if (q.includes('active_courses') && q.includes('active_employees')) {
      return { recordset: [{ active_courses: 5, active_employees: 10, active_sessions: 12 }] };
    }
    if (q.includes('GROUP BY c.course_id') || q.includes('c.course_code')) {
      return {
        recordset: [
          {
            course_id: 1,
            course_code: 'CRS-1',
            title: 'Safety',
            enrollment_scope: 'all',
            review_status: 'published',
            session_count: 2,
            material_count: 4,
            target_student_count: 0,
          },
        ],
      };
    }
    return { recordset: [{ count: 2 }] };
  });

  await withServer(async (base) => {
    for (const role of ['admin', 'teacher', 'reviewer']) {
      const rBadge = await fetch(`${base}/api/dashboard/menu-badges`, {
        headers: { 'x-role': role, 'x-sub': '50001' },
      });
      expect(rBadge.status).toBe(200);
    }
    const rSum = await fetch(`${base}/api/dashboard/summary`);
    expect(rSum.status).toBe(200);
    const rCrs = await fetch(`${base}/api/dashboard/courses`, { headers: { 'x-role': 'teacher' } });
    const jCrs = await rCrs.json();
    expect(rCrs.status).toBe(200);
    expect(jCrs.courses[0].course_code).toBe('CRS-1');
  });
});

// Verifies courses review workflow covers overview ACL and edge cases.
test('courses review workflow covers overview ACL and edge cases', async () => {
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes("role='reviewer'"))
      return { recordset: [{ employee_npk: '50001', fullname: 'Rev A', email: 'rev@denso.co.id' }] };
    if (q.includes('INSERT INTO dbo.course_review_links')) return { recordset: [{ link_id: 77 }] };
    if (q.includes('FROM dbo.courses c WHERE c.course_id=@id')) {
      return {
        recordset: [
          { course_id: 1, course_code: 'CRS-1', title: 'Safety', enrollment_scope: 'all', review_status: 'approved' },
        ],
      };
    }
    if (q.includes('course_target_students')) return { recordset: [{ student_npk: '30001' }] };
    return { recordset: [{ affected: 1 }] };
  });

  await withServer(async (base) => {
    const rOv = await fetch(`${base}/api/courses/1/review-overview`, {
      headers: { 'x-role': 'reviewer', 'x-sub': '50001' },
    });
    expect(rOv.status).toBe(200);

    const rSub = await fetch(`${base}/api/courses/1/submit-review`, { method: 'POST' });
    expect(rSub.status).toBe(200);

    const rVer = await fetch(`${base}/api/courses/verify-reviewer-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rev@denso.co.id' }),
    });
    expect(rVer.status).toBe(200);

    const rSend = await fetch(`${base}/api/courses/1/send-to-reviewer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviewerEmail: 'rev@denso.co.id', adminComment: 'Mohon tinjau' }),
    });
    expect(rSend.status).toBe(200);

    const rDec = await fetch(`${base}/api/courses/1/review-decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', comment: 'Mantap' }),
    });
    expect(rDec.status).toBe(200);

    const rRev = await fetch(`${base}/api/courses/1/request-revision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ comment: 'Lengkapi kuis' }),
    });
    expect(rRev.status).toBe(200);

    const rPub = await fetch(`${base}/api/courses/1/publish`, { method: 'POST' });
    expect(rPub.status).toBe(200);
  });
});

// Verifies user-job-handler executes email reset, deactivate, and edge cases.
test('user-job-handler executes email reset, deactivate, and edge cases', async () => {
  const handlers = {};
  registerUserJobHandler((name, fn) => {
    handlers[name] = fn;
  });
  const run = handlers.users;
  expect(typeof run).toBe('function');

  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('SELECT fullname,email,role,status'))
      return { recordset: [{ fullname: 'Dosen', email: 'd@denso.co.id', role: 'teacher', status: 'active' }] };
    if (q.includes('SELECT role,status')) return { recordset: [{ role: 'teacher', status: 'active' }] };
    return { rowsAffected: [1], recordset: [] };
  });

  const ctx = { ownerNpk: '1001' };
  await expect(
    run({ action: 'email', npk: '30001', role: 'student', password: 'PasswordKuat123!' }, ctx)
  ).resolves.toMatch(/terkirim/);
  await expect(
    run({ action: 'email', npk: '20001', role: 'teacher', password: 'PasswordKuat123!' }, ctx)
  ).resolves.toMatch(/terkirim/);
  await expect(run({ action: 'deactivate', npk: '30001', role: 'student' }, ctx)).resolves.toMatch(/dinonaktifkan/);
  await expect(run({ action: 'delete', npk: '30001', role: 'student' }, ctx)).resolves.toMatch(/dihapus/);
  await expect(run({ action: 'deactivate', npk: '20001', role: 'teacher' }, ctx)).resolves.toMatch(/dinonaktifkan/);
  await expect(run({ action: 'delete', npk: '20001', role: 'teacher' }, ctx)).resolves.toMatch(/dihapus/);
  await expect(run({ action: 'delete', npk: '1001', role: 'admin' }, ctx)).rejects.toThrow();
});
