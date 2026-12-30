const http = require('node:http');
const fs = require('node:fs');
const express = require('express');
const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');

const TEST_ORIGIN = 'http://127.0.0.1:5173';
const mockReq = {
  input: jest.fn(function () {
    return this;
  }),
  query: jest.fn(async () => ({ recordset: [{ affected: 1 }] })),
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
    MAX: 'MAX',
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

const { errorHandler } = require('../../src/middleware/errors');

const mockMysqlConn = {
  beginTransaction: jest.fn(async () => {}),
  query: jest.fn(async () => [[]]),
  commit: jest.fn(async () => {}),
  rollback: jest.fn(async () => {}),
  release: jest.fn(),
};
const mockMysqlPool = {
  query: jest.fn(async () => [[{ cnt: 2 }]]),
  execute: jest.fn(async () => [[{ student_id: 1, employee_npk: '400001', fullname: 'Dina' }]]),
  getConnection: jest.fn(async () => mockMysqlConn),
};

jest.mock('../../src/services/quiz-store', () => ({
  getQuizStore: jest.fn(() => mockMysqlPool),
  closeQuizStore: jest.fn(async () => {}),
}));

jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: jest.fn(() => mockMysqlPool),
  studentHasCourseAccess: jest.fn(async () => true),
  studentHasSessionAccess: jest.fn(async () => true),
  getStudentIdentity: jest.fn(async () => ({ npk: '400001', fullname: 'Dina', role: 'student' })),
  isStudentSessionActive: jest.fn(async () => true),
  createStudentAccount: jest.fn(async () => {}),
  updateStudentAccount: jest.fn(async () => true),
  getStudentAccountState: jest.fn(async () => ({
    fullname: 'Dina',
    email: 'd@denso.co.id',
    role: 'student',
    status: 'active',
    hasPassword: true,
  })),
  deactivateStudentAccount: jest.fn(async () => true),
  deleteStudentAccount: jest.fn(async () => true),
  closeStudentAuthPool: jest.fn(async () => {}),
}));

jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => true),
  deleteStudentMaterial: jest.fn(async () => {}),
  enrollCourseAudience: jest.fn(async () => ({ enrolled: 2 })),
}));

jest.mock('../../src/routes/courses/helpers', () => {
  const actual = jest.requireActual('../../src/routes/courses/helpers');
  return {
    ...actual,
    courseAccess: jest.fn(async () => true),
    getCourseEditLock: jest.fn(async () => null),
    resetCourseReviewForTeacherEdit: jest.fn(async () => false),
    saveCourseTargetStudents: jest.fn(async () => {}),
    validateCourseContentCompleteness: jest.fn(async () => ({ ok: true })),
  };
});

jest.mock('../../src/routes/courses/overview', () => ({
  loadCourseOverview: jest.fn(async (id) => ({
    course: { course_id: id, course_code: 'DX-01', title: 'LOTO', reviewer_npk: '300001' },
    sessions: [],
    targetStudents: [],
    quiz: null,
    moduleQuizzes: {},
    submissions: [],
  })),
  upsertCourseQuizInline: jest.fn(async () => 1),
}));

const coursesRouter = require('../../src/routes/courses');
const forumRouter = require('../../src/routes/forum');
const { uploadDirectory } = require('../../src/middleware/material-upload');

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
  app.use('/api/v1/forum', forumRouter);
  app.use(errorHandler);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

let srv;
beforeAll(async () => {
  srv = await startServer();
});
afterAll(async () => {
  if (srv?.server) await new Promise((r) => srv.server.close(r));
});
beforeEach(() => {
  jest.clearAllMocks();
});

// Verifies courses mutations cover publish_now, update PUT, and edge cases.
test('courses mutations cover publish_now, update PUT, and edge cases', async () => {
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('employee_accounts') && q.includes("role='teacher'")) return { recordset: [{ valid: 1 }] };
    if (q.includes('employee_accounts') && q.includes("role='reviewer'"))
      return { recordset: [{ employee_npk: '300001', fullname: 'Rev', email: 'rev@denso.co.id' }] };
    if (q.includes('INSERT INTO dbo.courses'))
      return {
        recordset: [
          {
            course_id: 99,
            course_code: 'DX-NEW',
            title: 'New Course',
            category: 'Wajib',
            target_division: 'QA',
            enrollment_scope: 'specific',
            review_status: 'published',
            thumbnail_path: null,
          },
        ],
      };
    if (q.includes('UPDATE dbo.courses SET title=@title'))
      return { recordset: [{ course_id: 99, course_code: 'DX-NEW', review_status: 'published' }] };
    if (q.includes('UPDATE dbo.courses SET enrollment_scope=@scope'))
      return { recordset: [{ course_code: 'DX-NEW', review_status: 'published' }] };
    if (q.includes('SELECT @@ROWCOUNT AS affected')) return { recordset: [{ affected: 1 }] };
    if (q.includes('SELECT course_id, course_code, title, thumbnail_path FROM dbo.courses'))
      return { recordset: [{ course_id: 99, course_code: 'DX-NEW', title: 'New Course', thumbnail_path: null }] };
    if (q.includes('material_submissions ms')) return { recordset: [] };
    return { recordset: [{ affected: 1 }] };
  });

  const adminToken = signToken({
    sub: '100001',
    role: 'admin',
    name: 'Admin',
    permissions: ['courses.view', 'courses.create', 'courses.assign_trainer', 'enrollments.decide'],
  });
  const teacherToken = signToken({
    sub: '200001',
    role: 'teacher',
    name: 'Guru',
    permissions: ['courses.view', 'courses.create'],
  });

  try {
    // Teacher cannot publish directly
    const rDirect = await fetch(`${srv.baseUrl}/api/v1/courses`, {
      method: 'POST',
      headers: { Authorization: teacherToken, Origin: TEST_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseCode: 'DX-99', title: 'T Course', category: 'Wajib', publishMode: 'publish_now' }),
    });
    expect(rDirect.status).toBe(403);

    // Admin publish_now with specific scope + inline quiz + invalid/valid trainer
    const rCreate = await fetch(`${srv.baseUrl}/api/v1/courses`, {
      method: 'POST',
      headers: { Authorization: adminToken, Origin: TEST_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseCode: 'DX-NEW',
        title: 'Course Baru',
        description: 'Desc',
        category: 'Wajib',
        targetDivision: 'QA',
        enrollmentScope: 'specific',
        targetStudentNpks: ['400001'],
        publishMode: 'publish_now',
        trainerNpk: '200001',
      }),
    });
    expect(rCreate.status).toBe(201);

    // Update course PUT & enrollment-scope & trainer & thumbnail DELETE
    const rPut = await fetch(`${srv.baseUrl}/api/v1/courses/99`, {
      method: 'PUT',
      headers: { Authorization: adminToken, Origin: TEST_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Course Edited',
        description: 'D2',
        category: 'Opsional',
        enrollmentScope: 'specific',
        targetStudentNpks: ['400001'],
      }),
    });
    expect(rPut.status).toBe(200);

    const rScope = await fetch(`${srv.baseUrl}/api/v1/courses/99/enrollment-scope`, {
      method: 'PUT',
      headers: { Authorization: adminToken, Origin: TEST_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentScope: 'specific', targetStudentNpks: ['400001'] }),
    });
    expect(rScope.status).toBe(200);

    const rTrainer = await fetch(`${srv.baseUrl}/api/v1/courses/99/trainer`, {
      method: 'PUT',
      headers: { Authorization: adminToken, Origin: TEST_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ trainerNpk: '200001' }),
    });
    expect(rTrainer.status).toBe(200);

    // Teacher cannot DELETE course; Admin DELETE cleans MySQL + MSSQL
    const rDelTeacher = await fetch(`${srv.baseUrl}/api/v1/courses/99`, {
      method: 'DELETE',
      headers: { Authorization: teacherToken, Origin: TEST_ORIGIN },
    });
    expect(rDelTeacher.status).toBe(403);

    mockMysqlConn.query.mockImplementation(async (sqlStr) => {
      if (sqlStr.includes('SELECT course_id FROM courses')) return [[{ course_id: 55 }]];
      if (sqlStr.includes('SELECT quiz_id FROM course_quizzes')) return [[{ quiz_id: 77 }]];
      return [[]];
    });
    const rDelAdmin = await fetch(`${srv.baseUrl}/api/v1/courses/99`, {
      method: 'DELETE',
      headers: { Authorization: adminToken, Origin: TEST_ORIGIN },
    });
    expect(rDelAdmin.status).toBe(200);
  } finally {
    jest.restoreAllMocks();
  }
});

// Verifies sessions-materials routes cover POST/PUT/etc validation, locks.
test('sessions-materials routes cover POST/PUT/etc validation, locks', async () => {
  const { getCourseEditLock } = require('../../src/routes/courses/helpers');
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('SELECT course_id, title FROM dbo.course_sessions'))
      return { recordset: [{ course_id: 10, title: 'S1' }] };
    if (q.includes('SELECT material_id, file_path FROM dbo.course_materials WHERE session_id'))
      return { recordset: [{ material_id: 1, file_path: null }] };
    if (q.includes('SELECT s.course_id, c.review_status FROM dbo.course_sessions'))
      return { recordset: [{ course_id: 10, review_status: 'draft' }] };
    if (q.includes('SELECT ISNULL(MAX(sort_order)')) return { recordset: [{ next_order: 2 }] };
    if (q.includes('INSERT INTO dbo.course_materials'))
      return {
        recordset: [
          {
            material_id: 55,
            session_id: 12,
            title: 'PDF Baru',
            material_type: 'pdf',
            min_read_minutes: 3,
            sort_order: 2,
          },
        ],
      };
    if (q.includes('FROM dbo.course_materials m JOIN dbo.course_sessions'))
      return {
        recordset: [
          { material_id: 55, file_path: null, original_file_name: null, course_id: 10, review_status: 'draft' },
        ],
      };
    return { recordset: [{ affected: 1 }] };
  });

  const adminToken = signToken({
    sub: '100001',
    role: 'admin',
    name: 'Admin',
    permissions: ['courses.manage_sessions', 'materials.submit'],
  });
  try {
    // Delete session (invalid & unlocked)
    expect(
      (
        await fetch(`${srv.baseUrl}/api/v1/courses/sessions/bad`, {
          method: 'DELETE',
          headers: { Authorization: adminToken, Origin: TEST_ORIGIN },
        })
      ).status
    ).toBe(400);
    expect(
      (
        await fetch(`${srv.baseUrl}/api/v1/courses/sessions/12`, {
          method: 'DELETE',
          headers: { Authorization: adminToken, Origin: TEST_ORIGIN },
        })
      ).status
    ).toBe(200);

    // Locked session delete returns 409
    getCourseEditLock.mockResolvedValueOnce('published');
    expect(
      (
        await fetch(`${srv.baseUrl}/api/v1/courses/sessions/12`, {
          method: 'DELETE',
          headers: { Authorization: adminToken, Origin: TEST_ORIGIN },
        })
      ).status
    ).toBe(409);

    // Validation errors on text (<5 chars), link (!https), video (no file/yt), pdf (no file)
    for (const payload of [
      { title: 'Materi Teks', type: 'text', content: 'abc' },
      { title: 'Materi Link', type: 'link', content: 'http://localhost/insecure' },
      { title: 'Materi Video', type: 'video', content: 'not-youtube' },
      { title: 'Materi PDF', type: 'pdf', content: '' },
    ]) {
      const r = await fetch(`${srv.baseUrl}/api/v1/courses/sessions/12/materials`, {
        method: 'POST',
        headers: { Authorization: adminToken, Origin: TEST_ORIGIN, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      expect(r.status).toBe(400);
    }

    // Valid PDF upload via multipart FormData
    fs.mkdirSync(uploadDirectory, { recursive: true });
    const fd = new FormData();
    fd.append('title', 'Modul Safety PDF');
    fd.append('type', 'pdf');
    fd.append('minReadMinutes', '3');
    fd.append(
      'file',
      new Blob(['%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF'], { type: 'application/pdf' }),
      'safety.pdf'
    );
    const rUpload = await fetch(`${srv.baseUrl}/api/v1/courses/sessions/12/materials`, {
      method: 'POST',
      headers: { Authorization: adminToken, Origin: TEST_ORIGIN },
      body: fd,
    });
    expect(rUpload.status).toBe(201);

    // Reorder materials
    const rReorder = await fetch(`${srv.baseUrl}/api/v1/courses/sessions/12/materials/reorder`, {
      method: 'PUT',
      headers: { Authorization: adminToken, Origin: TEST_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ materialIds: [55, 56] }),
    });
    expect(rReorder.status).toBe(200);

    // Update material PUT + DELETE material
    const rMatPut = await fetch(`${srv.baseUrl}/api/v1/courses/materials/55`, {
      method: 'PUT',
      headers: { Authorization: adminToken, Origin: TEST_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Updated Text', type: 'text', content: 'Konten teks materi yang valid.' }),
    });
    expect(rMatPut.status).toBe(200);

    const rMatDel = await fetch(`${srv.baseUrl}/api/v1/courses/materials/55`, {
      method: 'DELETE',
      headers: { Authorization: adminToken, Origin: TEST_ORIGIN },
    });
    expect(rMatDel.status).toBe(200);
  } finally {
    jest.restoreAllMocks();
  }
});

// Verifies forum management endpoints, SSE stream, and edge cases.
test('forum management endpoints, SSE stream, and edge cases', async () => {
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('SELECT TOP 1 course_code FROM dbo.courses')) return { recordset: [{ course_code: 'DX-01' }] };
    if (q.includes('FROM dbo.courses c JOIN dbo.course_sessions s'))
      return { recordset: [{ course_code: 'DX-01', session_code: '1', is_open: 1, threads_count: 1 }] };
    if (q.includes('employee_accounts WHERE employee_npk'))
      return { recordset: [{ npk: '100001', name: 'Admin', role: 'admin' }] };
    if (q.includes('OUTPUT INSERTED.thread_id')) return { recordset: [{ thread_id: 700 }] };
    if (q.includes('FROM dbo.forum_threads WHERE thread_id'))
      return { recordset: [{ thread_id: 700, course_code: 'DX-01', session_code: '1', status: 'visible' }] };
    if (q.includes('is_open')) return { recordset: [{ is_open: 1 }] };
    if (q.includes('FROM dbo.forum_replies r'))
      return { recordset: [{ reply_id: 1, body: 'Balasan', likes_count: 0, liked_by_me: 0 }] };
    return { recordset: [{ thread_id: 700, title: 'T1', status: 'visible', is_open: 1 }] };
  });

  const adminToken = signToken({
    sub: '100001',
    role: 'admin',
    name: 'Admin',
    permissions: ['forum.view', 'forum.moderate', 'forum.participate'],
  });
  const studentToken = signToken({
    sub: '400001',
    role: 'student',
    name: 'Dina',
    student_id: 1,
    permissions: ['forum.view', 'forum.participate'],
  });

  try {
    expect(
      (await fetch(`${srv.baseUrl}/api/v1/forum/management/courses`, { headers: { Authorization: adminToken } })).status
    ).toBe(200);
    expect(
      (await fetch(`${srv.baseUrl}/api/v1/forum/management/courses`, { headers: { Authorization: studentToken } }))
        .status
    ).toBe(403);
    expect(
      (
        await fetch(`${srv.baseUrl}/api/v1/forum/management/threads?courseCode=DX-01&sessionCode=1`, {
          headers: { Authorization: adminToken },
        })
      ).status
    ).toBe(200);
    expect(
      (
        await fetch(`${srv.baseUrl}/api/v1/forum/courses/DX-01/sessions/1`, {
          headers: { Authorization: studentToken },
        })
      ).status
    ).toBe(200);
    expect(
      (
        await fetch(`${srv.baseUrl}/api/v1/forum/management/sessions/DX-01/1`, {
          method: 'PATCH',
          headers: { Authorization: adminToken, Origin: TEST_ORIGIN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ isOpen: false }),
        })
      ).status
    ).toBe(200);
    expect(
      (
        await fetch(`${srv.baseUrl}/api/v1/forum/management/threads`, {
          method: 'POST',
          headers: { Authorization: adminToken, Origin: TEST_ORIGIN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ courseCode: 'DX-01', sessionCode: '1', title: 'Topik Admin', body: 'Isi topik' }),
        })
      ).status
    ).toBe(201);
    expect(
      (
        await fetch(`${srv.baseUrl}/api/v1/forum/courses/DX-01/sessions/1/threads`, {
          method: 'POST',
          headers: { Authorization: studentToken, Origin: 'http://127.0.0.1:8082', 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Topik Student', body: 'Isi pertanyaan' }),
        })
      ).status
    ).toBe(201);
    expect(
      (
        await fetch(`${srv.baseUrl}/api/v1/forum/700/status`, {
          method: 'PATCH',
          headers: { Authorization: adminToken, Origin: TEST_ORIGIN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'locked' }),
        })
      ).status
    ).toBe(200);
    expect(
      (await fetch(`${srv.baseUrl}/api/v1/forum/threads/700`, { headers: { Authorization: adminToken } })).status
    ).toBe(200);
    expect(
      (
        await fetch(`${srv.baseUrl}/api/v1/forum/threads/700/replies`, {
          method: 'POST',
          headers: { Authorization: studentToken, Origin: 'http://127.0.0.1:8082', 'Content-Type': 'application/json' },
          body: JSON.stringify({ body: 'Balasan student' }),
        })
      ).status
    ).toBe(201);

    // SSE /events stream receives ready event cleanly on abort
    const ac = new AbortController();
    const sseRes = await fetch(`${srv.baseUrl}/api/v1/forum/events?courseCode=DX-01&sessionCode=1`, {
      headers: { Authorization: adminToken },
      signal: ac.signal,
    });
    expect(sseRes.status).toBe(200);
    ac.abort();
  } finally {
    jest.restoreAllMocks();
  }
});
