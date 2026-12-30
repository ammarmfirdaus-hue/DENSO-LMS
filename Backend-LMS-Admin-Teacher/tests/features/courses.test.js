const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const env = require('../../src/config/env');
const { pool } = require('../../src/config/database');
const { errorHandler } = require('../../src/middleware/errors');

jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => true),
  deleteStudentMaterial: jest.fn(async () => {}),
}));

jest.mock('../../src/services/course-enrollments', () => ({
  enrollCourseAudience: jest.fn(async () => ({ enrolled: 5 })),
}));

jest.mock('../../src/services/quiz-store', () => ({
  getQuizStore: jest.fn(() => ({
    execute: jest.fn(async () => [[{ quiz_id: 1 }]]),
    getConnection: async () => ({
      beginTransaction: async () => {},
      execute: async () => [[{ quiz_id: 1 }]],
      commit: async () => {},
      rollback: async () => {},
      release: () => {},
    }),
  })),
  closeQuizStore: jest.fn(async () => {}),
}));

const coursesRouter = require('../../src/routes/courses');

function signToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  })}`;
}

async function startServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/courses', coursesRouter);
  app.use(errorHandler);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

// Verifies courses mutations and sessions-materials routes enforce.
test('courses mutations and sessions-materials routes enforce', async () => {
  const admin = signToken({
    sub: '100001',
    role: 'admin',
    permissions: [
      'courses.create',
      'courses.edit',
      'courses.delete',
      'courses.assign_trainer',
      'courses.manage_sessions',
      'courses.view',
    ],
  });
  const teacher = signToken({
    sub: '200001',
    role: 'teacher',
    permissions: ['courses.create', 'courses.edit', 'courses.manage_sessions', 'courses.view'],
  });

  jest.spyOn(pool, 'request').mockImplementation(() => {
    const req = {
      input: () => req,
      query: async (q) => {
        const s = String(q);
        if (s.includes('AS allowed')) return { recordset: [{ allowed: 1 }] };
        if (s.includes("role='teacher'")) return { recordset: [{ valid: 1 }] };
        if (s.includes('INSERT INTO dbo.courses')) {
          return {
            recordset: [
              {
                course_id: 10,
                course_code: 'DX-NEW',
                title: 'New Course',
                category: 'Wajib',
                enrollment_scope: 'all',
                review_status: 'draft',
                thumbnail_path: null,
              },
            ],
          };
        }
        if (s.includes('FROM dbo.courses'))
          return {
            recordset: [
              {
                course_id: 10,
                course_code: 'DX-NEW',
                title: 'New Course',
                review_status: 'draft',
                status: 'active',
                created_by: '100001',
              },
            ],
          };
        if (s.includes('COUNT(*) AS cnt')) return { recordset: [{ cnt: 0 }] };
        if (s.includes('INSERT INTO dbo.course_sessions'))
          return {
            recordset: [
              { session_id: 21, title: 'Sesi 1', session_category: 'modul', status: 'active', sort_order: 1 },
            ],
          };
        if (s.includes('FROM dbo.course_sessions')) return { recordset: [{ course_id: 10, title: 'Sesi 1' }] };
        return { recordset: [] };
      },
    };
    return req;
  });

  const { server, baseUrl } = await startServer();
  try {
    // Teacher cannot direct publish
    const rTeacPub = await fetch(`${baseUrl}/api/v1/courses`, {
      method: 'POST',
      headers: { Authorization: teacher, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseCode: 'DX-NEW',
        title: 'Course Baru Teacher',
        description: 'Deskripsi minimal 10 karakter.',
        category: 'Wajib',
        publishMode: 'publish_now',
      }),
    });
    expect(rTeacPub.status).toBe(403);

    // Admin creates draft course
    const rAdmCreate = await fetch(`${baseUrl}/api/v1/courses`, {
      method: 'POST',
      headers: { Authorization: admin, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseCode: 'DX-NEW',
        title: 'Course Baru Admin',
        description: 'Deskripsi lengkap minimal 10 karakter.',
        category: 'Wajib',
        trainerNpk: '200001',
        publishMode: 'draft',
      }),
    });
    expect(rAdmCreate.status).toBe(201);

    // Add & update course session
    const rAddSess = await fetch(`${baseUrl}/api/v1/courses/10/sessions`, {
      method: 'POST',
      headers: { Authorization: admin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Modul Awal', sessionCategory: 'modul', status: 'active', sortOrder: 1 }),
    });
    expect(rAddSess.status).toBe(201);

    const rPutSess = await fetch(`${baseUrl}/api/v1/courses/sessions/21`, {
      method: 'PUT',
      headers: { Authorization: admin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Modul Diperbarui', status: 'draft' }),
    });
    expect(rPutSess.status).toBe(200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    jest.restoreAllMocks();
  }
});

// Verifies student-auth authenticates student credentials and edge cases.
test('student-auth authenticates student credentials and edge cases', async () => {
  const hash = await bcrypt.hash('CorrectPass123!', 4);
  const executeMock = jest.fn(async (q, params) => {
    const s = String(q);
    if (s.includes('FROM student_accounts WHERE account_type')) {
      if (params[0] === 'unknown') return [[]];
      return [
        [
          {
            student_id: 1,
            npk: '400001',
            fullname: 'Dina',
            email: 'd@denso.co.id',
            password_hash: hash,
            status: 'active',
          },
        ],
      ];
    }
    if (s.includes('SELECT 1 FROM student_accounts')) return [[{ 1: 1 }]];
    return [[]];
  });

  jest.resetModules();
  jest.doMock('mysql2/promise', () => ({
    createPool: jest.fn(() => ({ execute: executeMock, end: jest.fn(async () => {}) })),
  }));
  const prevEnabled = process.env.STUDENT_AUTH_ENABLED;
  process.env.STUDENT_AUTH_ENABLED = 'true';
  try {
    const studentAuth = require('../../src/services/student-auth');
    const ok = await studentAuth.authenticateStudent('400001', 'CorrectPass123!');
    expect(ok?.employee_npk).toBe('400001');
    expect(await studentAuth.authenticateStudent('unknown', 'Wrong')).toBeNull();
    expect(await studentAuth.isStudentSessionActive({ studentId: 1, npk: '400001' })).toBe(true);
    expect(
      await studentAuth.isStudentSessionActive({ studentId: 1, npk: '400001', mode: 'bad', sourceRole: 'student' })
    ).toBe(false);
    expect(await studentAuth.studentHasCourseAccess(1, 'DX-01')).toBe(true);
    expect(await studentAuth.studentHasSessionAccess(1, 'DX-01', '21')).toBe(true);
  } finally {
    if (prevEnabled === undefined) delete process.env.STUDENT_AUTH_ENABLED;
    else process.env.STUDENT_AUTH_ENABLED = prevEnabled;
    jest.dontMock('mysql2/promise');
  }
});
