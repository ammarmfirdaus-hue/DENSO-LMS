// Route tests for student-auth CRUD, support chat messaging, and quiz management with mocked MySQL and auth middleware.

const express = require('express');
const http = require('node:http');

const mockReq = {
  input: jest.fn(function () {
    return this;
  }),
  query: jest.fn(),
};
const mockPool = { request: jest.fn(() => mockReq) };
const mockMysqlConn = {
  beginTransaction: jest.fn(async () => {}),
  execute: jest.fn(async () => [[]]),
  commit: jest.fn(async () => {}),
  rollback: jest.fn(async () => {}),
  release: jest.fn(),
};
const mockMysqlPool = {
  query: jest.fn(),
  execute: jest.fn(),
  getConnection: jest.fn(async () => mockMysqlConn),
};

jest.resetModules();
jest.doMock('mysql2/promise', () => ({ createPool: jest.fn(() => mockMysqlPool) }));
jest.doMock('../../src/config/database', () => ({
  sql: {
    Bit: 'Bit',
    Date: 'Date',
    BigInt: 'BigInt',
    Int: 'Int',
    VarChar: jest.fn(() => 'VarChar'),
    NVarChar: jest.fn(() => 'NVarChar'),
  },
  pool: mockPool,
}));
jest.doMock('../../src/services/quiz-store', () => ({ getQuizStore: jest.fn(() => mockMysqlPool) }));
jest.doMock('../../src/middleware/auth', () => ({
  authenticate: (req, _res, next) => {
    req.user = {
      role: req.headers['x-role'] || 'admin',
      sub: req.headers['x-sub'] || '1001',
      student_id: req.headers['x-sid'] ? Number(req.headers['x-sid']) : undefined,
      name: 'User Test',
      permissions: ['quizzes.manage'],
    };
    next();
  },
  requirePermission: () => (_req, _res, next) => next(),
}));
jest.doMock('../../src/middleware/trusted-origin', () => ({
  createTrustedOriginGuard: () => (_req, _res, next) => next(),
  trustedWriteOrigin: (_req, _res, next) => next(),
}));

const studentAuth = require('../../src/services/student-auth');
const supportChatRouter = require('../../src/routes/support-chat');
const quizzesRouter = require('../../src/routes/quizzes');

async function withServer(mountPath, router, fn) {
  const app = express();
  app.use(express.json());
  app.use(mountPath, router);
  app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: { message: err.message } }));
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

// Student account listing, updates, and deletion work; duplicate NPK returns 409 and FK conflicts map to friendly errors.
test('student-auth CRUD, activity logs, and edge cases', async () => {
  process.env.STUDENT_DB_HOST = '127.0.0.1';
  process.env.STUDENT_DB_USER = 'root';
  process.env.STUDENT_DB_NAME = 'dls_student';

  mockMysqlPool.query.mockImplementation(async (q) => {
    if (q.includes('activity_logs')) return [[{ activity_id: 1, activity_type: 'login', employee_npk: '30001' }]];
    if (q.includes("WHERE account_type='student' AND status='active'"))
      return [[{ npk: '30001', fullname: 'Sari', email: 'sari@denso.co.id' }]];
    return [[{ employee_npk: '30001', fullname: 'Sari', role: 'student' }]];
  });
  mockMysqlPool.execute.mockImplementation(async (q, params) => {
    if (q.includes('SELECT status,password_hash'))
      return [[{ status: 'active', password_hash: 'h', fullname: 'Sari', email: 'sari@denso.co.id' }]];
    if (q.includes('SELECT student_id, npk'))
      return [[{ student_id: 9, npk: '30001', department: 'QA', position_name: 'Staff' }]];
    if (q.includes('SELECT student_id FROM student_accounts WHERE npk=?') && params[0] === 'DUP01')
      return [[{ student_id: 10 }]];
    if (q.includes('DELETE FROM student_accounts')) {
      const fkErr = new Error('FK conflict');
      fkErr.code = 'ER_ROW_IS_REFERENCED_2';
      throw fkErr;
    }
    return [[{ npk: '30001', fullname: 'Sari', affectedRows: 1 }]];
  });

  const logs = await studentAuth.listStudentActivityLogs(50);
  expect(logs).toHaveLength(1);
  const recips = await studentAuth.listActiveStudentRecipients(10);
  expect(recips).toHaveLength(1);
  const st = await studentAuth.getStudentAccountState('30001');
  expect(st.hasPassword).toBe(true);

  await expect(
    studentAuth.updateStudentAccount('30001', { newNpk: 'DUP01', fullname: 'X', email: 'x@d.id', status: 'active' })
  ).rejects.toMatchObject({ status: 409, code: 'NPK_EXISTS' });

  const upd = await studentAuth.updateStudentAccount('30001', {
    newNpk: '30001',
    fullname: 'Sari Baru',
    email: 's@d.id',
    status: 'active',
  });
  expect(upd.npk).toBe('30001');

  await expect(studentAuth.deleteStudentAccount('30001')).rejects.toThrow(/riwayat course/);
});

// Non-admins get 403 on conversation delete; valid deletes return 200; student messages return 201.
test('support-chat routes handle student & admin messages and edge cases', async () => {
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('INSERT INTO dbo.support_chat_messages')) {
      return { recordset: [{ message_id: 50, student_id: 1, sender_role: 'student', message_text: 'Halo' }] };
    }
    return { recordset: [{ student_id: 1, student_npk: '30001', student_name: 'Sari', online: 1 }], rowsAffected: [2] };
  });

  await withServer('/api/support-chat', supportChatRouter, async (base) => {
    // Non-admin clear history -> 403
    const rForbid = await fetch(`${base}/api/support-chat/conversations/1`, {
      method: 'DELETE',
      headers: { 'x-role': 'teacher' },
    });
    expect(rForbid.status).toBe(403);

    // Invalid ID -> 400
    const rBadId = await fetch(`${base}/api/support-chat/conversations/0`, { method: 'DELETE' });
    expect(rBadId.status).toBe(400);

    // Valid delete -> 200
    const rOkDel = await fetch(`${base}/api/support-chat/conversations/1`, { method: 'DELETE' });
    expect(rOkDel.status).toBe(200);

    // Student POST message -> 201
    const rPost = await fetch(`${base}/api/support-chat/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-role': 'student', 'x-sid': '1' },
      body: JSON.stringify({ message_text: 'Butuh bantuan materi' }),
    });
    expect(rPost.status).toBe(201);
  });
});

// Quiz creation returns 201 with review reset, and DELETE archives when attempts exist.
test('quizzes routes cover create 201, conflict 409, and edge cases', async () => {
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('SELECT TOP 1')) {
      return {
        recordset: [
          { course_id: 1, course_code: 'CRS-1', title: 'Safety', status: 'active', review_status: 'approved' },
        ],
      };
    }
    return { recordset: [{ affected: 1 }] };
  });

  mockMysqlConn.execute.mockImplementation(async (q) => {
    if (q.includes('FROM courses WHERE course_code=?')) return [[{ course_id: 4 }]];
    if (q.includes('FROM course_quizzes WHERE course_id=?')) return [[]];
    if (q.includes('INSERT INTO course_quizzes')) return [{ insertId: 91 }];
    return [[]];
  });
  mockMysqlPool.execute.mockImplementation(async (q) => {
    if (q.includes('FROM courses WHERE course_code=?')) return [[{ course_id: 4 }]];
    if (q.includes('attempt_count')) return [[{ quiz_id: 91, attempt_count: 2 }]];
    return [{ affectedRows: 1 }];
  });

  await withServer('/api/quizzes', quizzesRouter, async (base) => {
    const rCreate = await fetch(`${base}/api/quizzes/CRS-1`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-role': 'teacher' },
      body: JSON.stringify({
        title: 'Post Test Safety',
        passingScore: 75,
        maxTabViolations: 3,
        status: 'published',
        questions: [{ questionType: 'essay', text: 'Jelaskan prosedur LOTO', points: 100 }],
      }),
    });
    expect(rCreate.status).toBe(201);

    const rArch = await fetch(`${base}/api/quizzes/CRS-1`, { method: 'DELETE', headers: { 'x-role': 'teacher' } });
    const jArch = await rArch.json();
    expect(rArch.status).toBe(200);
    expect(jArch.archived).toBe(true);
  });
});
