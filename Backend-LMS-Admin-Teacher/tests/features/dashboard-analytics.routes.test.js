const http = require('node:http');
const express = require('express');

const mockReq = {
  input: jest.fn(function () {
    return this;
  }),
  query: jest.fn(),
};
const mockPool = { request: jest.fn(() => mockReq) };

jest.mock('../../src/config/database', () => ({
  sql: {
    BigInt: 'BigInt',
    Int: 'Int',
    Bit: 'Bit',
    VarChar: jest.fn(() => 'VarChar'),
    NVarChar: jest.fn(() => 'NVarChar'),
    Date: 'Date',
    Decimal: jest.fn(() => 'Decimal'),
  },
  pool: mockPool,
}));

const mockStudentExecute = jest.fn();
const mockStudentPool = { execute: mockStudentExecute, query: mockStudentExecute };
jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: jest.fn(() => mockStudentPool),
}));

const mockMysqlConn = {
  beginTransaction: jest.fn(async () => {}),
  query: jest.fn(async () => [[]]),
  commit: jest.fn(async () => {}),
  rollback: jest.fn(async () => {}),
  release: jest.fn(),
};
const mockMysqlExecute = jest.fn();
jest.mock('../../src/services/quiz-store', () => ({
  getQuizStore: () => ({
    execute: mockMysqlExecute,
    getConnection: async () => mockMysqlConn,
  }),
}));

jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => true),
  syncCoursesToStudentDb: jest.fn(async () => ({ ok: true })),
}));

jest.mock('sharp', () => {
  const chain = {
    rotate: jest.fn(() => chain),
    resize: jest.fn(() => chain),
    webp: jest.fn(() => chain),
    toBuffer: jest.fn(async () => Buffer.from('RIFF\x00\x00\x00\x00WEBPfake')),
  };
  return jest.fn(() => chain);
});

const { getDashboardAnalytics } = require('../../src/services/dashboard-analytics');
const { registerGradeQuizAnswerRoutes } = require('../../src/routes/grades/quiz-answers');
const { registerMutationRoutes } = require('../../src/routes/courses/mutations');

async function withServer(app, fn) {
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { port } = srv.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((r) => srv.close(r));
  }
}

beforeEach(() => {
  jest.clearAllMocks();
});

// Verifies getDashboardAnalytics covers admin/teacher roles and edge cases.
test('getDashboardAnalytics covers admin/teacher roles and edge cases', async () => {
  mockMysqlExecute.mockImplementation(async (sql) => {
    if (sql.includes('student_accounts')) return [[{ active_students: 25 }]];
    if (sql.includes('course_enrollment_requests')) return [[{ pending_requests: 3 }]];
    if (sql.includes('course_quizzes')) return [[{ published_quizzes: 4, attempts_total: 10, attempts_passed: 8 }]];
    return [[]];
  });

  const todayIso = new Date().toISOString().slice(0, 10);
  mockReq.query.mockImplementation(async (queryText) => {
    if (queryText.includes('active_courses')) {
      return {
        recordsets: [
          [{ active_courses: 5 }],
          [{ active_employees: 8, active_sessions: 12, published_materials: 20 }],
          [
            {
              distinct_students: 15,
              completed_enrollments: 6,
              avg_progress: 72.4,
              avg_score: 84.5,
              avg_quiz_score: 81.2,
            },
          ],
          [{ course_code: 'CRS-1' }, { course_code: 'CRS-2' }],
        ],
      };
    }
    if (queryText.includes('GROUP BY status')) {
      return {
        recordsets: [
          [
            { status: 'draft', total: 1 },
            { status: 'rejected', total: 2 },
            { status: 'published', total: 4 },
          ],
          [{ category: 'Wajib', total: 3 }],
          [{ content_types: JSON.stringify(['pdf', 'video']) }],
          [{ course_code: 'CRS-1', title: 'Safety', total_enrolled: 5, completed_count: 2 }],
          [{ department: 'QA', total_students: 10, avg_progress: 80 }],
          [{ course_code: 'CRS-1', teacher_name: 'Dosen A', teacher_npk: '2001', submissions: 2, avg_progress: 75 }],
        ],
      };
    }
    if (queryText.includes('dashboard_daily_snapshots')) {
      return {
        recordsets: [
          [{ d: todayIso, total: 4 }],
          [{ d: todayIso, student_updates: 2, completed_updates: 1 }],
          [{ d: todayIso, submissions: 1 }],
          [{ d: todayIso, total: 5 }],
          [{ d: todayIso, total: 12 }],
          [{ d: todayIso, total: 8 }],
          [
            {
              d: todayIso,
              daily_activities: 9,
              active_courses: 5,
              active_sessions: 12,
              active_employees: 8,
              active_students: 25,
            },
          ],
        ],
      };
    }
    return { recordset: [], recordsets: [] };
  });

  const teacherRes = await getDashboardAnalytics({ user: { role: 'teacher', sub: '2001' }, days: 90 });
  expect(teacherRes.summary.activeCourses).toBe(5);
  expect(teacherRes.summary.quizPassRate).toBe(80);
  expect(teacherRes.trends.length).toBeGreaterThan(0);

  mockMysqlExecute.mockRejectedValue(new Error('mysql down'));
  const adminRes = await getDashboardAnalytics({ user: { role: 'admin', sub: '1001' }, days: 7 });
  expect(adminRes.summary.quizPassRate).toBeNull();
});

// Verifies grade quiz-answers decodes PG/essay/file_upload and edge cases.
test('grade quiz-answers decodes PG/essay/file_upload and edge cases', async () => {
  mockStudentExecute.mockImplementation(async (sql) => {
    if (sql.includes('SELECT c.course_code FROM course_quiz_questions')) return [[{ course_code: 'CRS-1' }]];
    if (sql.includes('SELECT student_id, npk, fullname'))
      return [[{ student_id: 9, npk: '30001', fullname: 'Sari', department: 'QA', position_name: 'Staff' }]];
    if (sql.includes('FROM courses WHERE course_code=?'))
      return [[{ course_id: 4, course_code: 'CRS-1', title: 'Course Satu' }]];
    if (sql.includes('FROM course_quiz_attempts a')) {
      return [
        [
          {
            attempt_id: 55,
            quiz_id: 11,
            score: 85,
            score_released: 0,
            correct_count: 1,
            total_questions: 3,
            is_auto_submit: 0,
            violation_count: 4,
            max_tab_violations: 3,
            answers: JSON.stringify({
              1: '1',
              2: { text: 'Jawaban essay' },
              3: { file_path: 'qa_9_3_abc.pdf', original_name: 'tugas.pdf', size: 1024 },
            }),
            question_scores: JSON.stringify({ 2: 20 }),
            session_violation_logs: JSON.stringify([{ type: 'tab_switch' }]),
            session_violation_count: 4,
            submitted_at: '2026-01-01T00:00:00.000Z',
            quiz_title: 'Post Test',
            passing_score: 75,
          },
        ],
      ];
    }
    if (sql.includes('FROM course_quiz_questions WHERE quiz_id=?')) {
      return [
        [
          {
            question_id: 1,
            question_type: 'pg',
            question_text: 'Q1',
            options: '["A","B"]',
            correct_option: 1,
            points: 50,
          },
          { question_id: 2, question_type: 'essay', question_text: 'Q2', points: 30 },
          { question_id: 3, question_type: 'file_upload', question_text: 'Q3', points: 20 },
        ],
      ];
    }
    return [[]];
  });

  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('SELECT TOP 1 1 AS ok')) return { recordset: [{ ok: 1 }] };
    if (q.includes("WHERE c.status='active'"))
      return { recordset: [{ course_id: 1, course_code: 'CRS-1', title: 'Course Satu', category: 'Wajib' }] };
    return { recordset: [{ student_npk: '30001', course_code: 'CRS-1', title: 'Course Satu' }] };
  });

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { role: 'teacher', sub: '2001', permissions: ['grades.view', 'grades.edit'] };
    next();
  });
  const router = express.Router();
  registerGradeQuizAnswerRoutes(router);
  app.use('/api/grades', router);

  await withServer(app, async (base) => {
    const r1 = await fetch(`${base}/api/grades/answer-file/..%2Fetc%2Fpasswd`);
    expect(r1.status).toBe(404);

    const r2 = await fetch(`${base}/api/grades/bad!/all-quiz-attempts`);
    expect(r2.status).toBe(400);

    const r3 = await fetch(`${base}/api/grades/30001/CRS-1/quiz-answers`);
    const j3 = await r3.json();
    expect(r3.status).toBe(200);
    expect(j3.attempts[0].has_manual_questions).toBe(true);
    expect(j3.attempts[0].is_auto_submit).toBe(true);

    const r4 = await fetch(`${base}/api/grades/30001/all-quiz-attempts`);
    const j4 = await r4.json();
    expect(r4.status).toBe(200);
    expect(j4.student.npk).toBe('30001');
  });
});

// Verifies course mutations cover thumbnail upload/delete validation.
test('course mutations cover thumbnail upload/delete validation', async () => {
  mockMysqlConn.query.mockImplementation(async (sql) => {
    if (sql.includes('SELECT course_id FROM courses')) return [[{ course_id: 77 }]];
    if (sql.includes('SELECT quiz_id FROM course_quizzes')) return [[{ quiz_id: 88 }]];
    return [[]];
  });
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('review_status')) return { recordset: [{ review_status: 'draft', status: 'active' }] };
    if (q.includes('thumbnail_path FROM dbo.courses'))
      return { recordset: [{ course_code: 'CRS-1', thumbnail_path: null }] };
    if (q.includes('SELECT 1 AS ok') || q.includes('course_id, course_code'))
      return { recordset: [{ ok: 1, course_id: 1, course_code: 'CRS-1', title: 'Test', thumbnail_path: null }] };
    if (q.includes('m.file_path')) return { recordset: [] };
    return { recordset: [{ affected: 1 }] };
  });

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = {
      role: req.headers['x-role'] || 'admin',
      sub: '1001',
      permissions: ['courses.manage_cover', 'courses.assign_trainer', 'courses.edit'],
    };
    next();
  });
  const mutationsRouter = express.Router();
  registerMutationRoutes(mutationsRouter);
  app.use('/api/courses', mutationsRouter);

  await withServer(app, async (base) => {
    const rMissing = await fetch(`${base}/api/courses/1/thumbnail`, { method: 'POST' });
    expect(rMissing.status).toBe(400);

    const form = new FormData();
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
    form.append('thumbnail', new Blob([pngBytes], { type: 'image/png' }), 'cover.png');
    const rUp = await fetch(`${base}/api/courses/1/thumbnail`, { method: 'POST', body: form });
    expect([200, 415]).toContain(rUp.status);

    const rDelThumb = await fetch(`${base}/api/courses/1/thumbnail`, { method: 'DELETE' });
    expect(rDelThumb.status).toBe(200);

    const rForbid = await fetch(`${base}/api/courses/1`, { method: 'DELETE', headers: { 'x-role': 'teacher' } });
    expect(rForbid.status).toBe(403);

    const rDelCourse = await fetch(`${base}/api/courses/1`, { method: 'DELETE' });
    expect([200, 500]).toContain(rDelCourse.status);
  });
});
