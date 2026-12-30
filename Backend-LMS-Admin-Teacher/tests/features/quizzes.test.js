const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const crypto = require('node:crypto');
const express = require('express');
const http = require('node:http');
const { pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const studentAuth = require('../../src/services/student-auth');
const quizStore = require('../../src/services/quiz-store');
const { issueToken } = require('../../src/services/auth');

async function withServer(prefix, router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use(prefix, router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const token = issueToken({
    sub: user.sub,
    role: user.role,
    name: user.name || 'Tester',
    student_id: user.student_id,
    mode: user.mode,
    source_role: user.source_role,
    scope: user.scope,
    sessionVersion: 1,
  });
  const origin = user.origin || env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173';
  const headers = { Authorization: `Bearer ${token}`, Origin: origin, 'Content-Type': 'application/json' };
  try {
    return await fn(`http://127.0.0.1:${port}${prefix}`, headers);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

// Verifies quizzes routes handle list, get, and edge cases.
test('quizzes routes handle list, get, and edge cases', async () => {
  const origReq = pool.request;
  const origQuizStore = quizStore.getQuizStore;
  try {
    delete require.cache[require.resolve('../../src/routes/quizzes')];
  } catch {}

  const currentUser = { employee_npk: '300001', role: 'teacher', status: 'active', session_version: 1 };
  let existingQuizzes = [];
  let attemptCount = 0;

  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version')) return { recordset: [currentUser] };
      if (s.includes('UPDATE dbo.courses')) return { recordset: [{ affected: 1 }] };
      if (s.includes('FROM dbo.courses'))
        return {
          recordset: [
            {
              course_id: 10,
              course_code: 'DX-K3-001',
              title: 'Safety LOTO',
              category: 'Wajib',
              enrollment_scope: 'all',
              review_status: 'draft',
            },
          ],
        };
      return { recordset: [] };
    },
  });
  const mockConn = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async execute(q) {
      const s = String(q);
      if (s.includes('FOR UPDATE')) return [existingQuizzes];
      if (s.includes('INSERT INTO course_quizzes')) return [{ insertId: 77 }];
      return [{}];
    },
  };
  quizStore.getQuizStore = () => ({
    async getConnection() {
      return mockConn;
    },
    async execute(q) {
      const s = String(q);
      if (s.includes('question_count'))
        return [
          [
            {
              course_code: 'DX-K3-001',
              quiz_id: 77,
              quiz_title: 'Post Test',
              status: 'published',
              question_count: 1,
              attempt_count: 0,
            },
          ],
        ];
      if (s.includes('SELECT q.quiz_id,q.session_id'))
        return [
          [
            {
              quiz_id: 77,
              session_id: 0,
              quiz_type: 'post_test',
              title: 'Post Test',
              status: 'published',
              passing_score: 75,
              max_tab_violations: 3,
            },
          ],
        ];
      if (s.includes('FROM course_quiz_questions'))
        return [
          [{ question_id: 1, question_type: 'pg', text: 'Q1', options: '["A","B"]', correct_option: 0, points: 100 }],
        ];
      if (s.includes('attempt_count')) return [[{ quiz_id: 77, attempt_count: attemptCount }]];
      if (s.includes('FROM courses WHERE course_code')) return [[{ course_id: 10 }]];
      return [[]];
    },
  });

  try {
    const quizzesRouter = require('../../src/routes/quizzes');
    await withServer('/api/v1/quizzes', quizzesRouter, { sub: '300001', role: 'teacher' }, async (base, headers) => {
      assert.equal((await fetch(`${base}`, { headers })).status, 200);
      assert.equal((await fetch(`${base}/DX-K3-001`, { headers })).status, 200);

      const badPoints = await fetch(`${base}/DX-K3-001`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: 'Post Test',
          passingScore: 70,
          status: 'draft',
          questions: [{ text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 50 }],
        }),
      });
      assert.equal(badPoints.status, 400);

      const created = await fetch(`${base}/DX-K3-001`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: 'Post Test',
          passingScore: 70,
          status: 'published',
          questions: [{ text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 100 }],
        }),
      });
      assert.equal(created.status, 201);

      existingQuizzes = [{ quiz_id: 77 }];
      const updated = await fetch(`${base}/DX-K3-001`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          title: 'Post Test Rev',
          passingScore: 75,
          status: 'published',
          questions: [{ questionType: 'essay', text: 'Jelaskan!', answerKey: 'Kunci', points: 100 }],
        }),
      });
      assert.equal(updated.status, 200);

      attemptCount = 2;
      const archived = await (await fetch(`${base}/DX-K3-001`, { method: 'DELETE', headers })).json();
      assert.equal(archived.archived, true);

      attemptCount = 0;
      const deleted = await (await fetch(`${base}/DX-K3-001`, { method: 'DELETE', headers })).json();
      assert.equal(deleted.deleted, true);
    });
  } finally {
    pool.request = origReq;
    quizStore.getQuizStore = origQuizStore;
    await quizStore.closeQuizStore().catch(() => {});
  }
});

// Verifies certificates routes handle students query and edge cases.
test('certificates routes handle students query and edge cases', async () => {
  const origReq = pool.request;
  const origStuPool = studentAuth.getStudentManagementPool;
  const origActive = studentAuth.isStudentSessionActive;
  try {
    delete require.cache[require.resolve('../../src/routes/certificates')];
  } catch {}

  const currentUser = { employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 };
  let certRow = {
    certificate_id: 9,
    student_id: 1,
    file_path: 'missing.pdf',
    issued_by_npk: '100001',
    original_filename: 'cert.pdf',
    mime_type: 'application/pdf',
  };

  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version')) return { recordset: [currentUser] };
      if (s.includes('WHERE sc.certificate_id = @id') || s.includes('WHERE certificate_id = @id'))
        return { recordset: certRow ? [certRow] : [] };
      if (s.includes('FROM dbo.student_certificates'))
        return { recordset: [{ certificate_id: 9, student_id: 1, title: 'Sertifikat K3', award_type: 'certificate' }] };
      if (s.includes('FROM dbo.courses'))
        return { recordset: [{ course_id: 10, course_code: 'DX-K3-001', title: 'Safety LOTO' }] };
      return { recordset: [] };
    },
  });
  studentAuth.isStudentSessionActive = async () => true;
  studentAuth.getStudentManagementPool = () => ({
    async query() {
      return [[{ student_id: 1, employee_npk: '400001', fullname: 'Dina' }]];
    },
    async execute() {
      return [[{ student_id: 1, course_code: 'DX-K3-001', progress: 100 }]];
    },
  });

  try {
    const certsRouter = require('../../src/routes/certificates');
    await withServer('/api/v1/certificates', certsRouter, { sub: '100001', role: 'admin' }, async (base, headers) => {
      assert.equal((await fetch(`${base}/students`, { headers })).status, 200);
      assert.equal((await fetch(`${base}?award_type=certificate&search=K3`, { headers })).status, 200);
      assert.equal((await fetch(`${base}/missing`, { method: 'POST', headers })).status, 404);
      assert.equal(
        (
          await fetch(`${base}`, {
            method: 'POST',
            headers: { Authorization: headers.Authorization, Origin: headers.Origin },
            body: '',
          })
        ).status,
        400
      );
      assert.equal((await fetch(`${base}/9/file`, { headers })).status, 404);
      assert.equal((await fetch(`${base}/9`, { method: 'DELETE', headers })).status, 200);
    });

    await withServer(
      '/api/v1/certificates',
      certsRouter,
      { sub: '400001', role: 'student', student_id: 1 },
      async (base, headers) => {
        assert.equal((await fetch(`${base}`, { headers })).status, 200);
        certRow = { certificate_id: 9, student_id: 99, file_path: 'missing.pdf', issued_by_npk: '100001' };
        assert.equal((await fetch(`${base}/9/file`, { headers })).status, 403);
      }
    );
  } finally {
    pool.request = origReq;
    studentAuth.getStudentManagementPool = origStuPool;
    studentAuth.isStudentSessionActive = origActive;
    await studentAuth.closeStudentAuthPool().catch(() => {});
  }
});

// Verifies auth routes handle /me and edge cases.
test('auth routes handle /me and edge cases', async () => {
  const origReq = pool.request;
  const origStuPool = studentAuth.getStudentManagementPool;
  const origActive = studentAuth.isStudentSessionActive;
  try {
    delete require.cache[require.resolve('../../src/routes/auth')];
  } catch {}

  const currentUser = { employee_npk: '300001', role: 'teacher', status: 'active', session_version: 1 };
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version')) return { recordset: [currentUser] };
      if (s.includes('SELECT employee_npk,fullname,status,role'))
        return { recordset: [{ employee_npk: '300001', fullname: 'Teacher Satu', status: 'active', role: 'teacher' }] };
      if (s.includes('SELECT employee_npk,fullname,email'))
        return { recordset: [{ employee_npk: '300001', fullname: 'Teacher Satu', email: 't@denso.co.id' }] };
      if (s.includes('SELECT password_hash')) return { recordset: [{ password_hash: 'hash', avatar_path: null }] };
      if (s.includes('FROM dbo.employee_accounts WHERE employee_npk'))
        return {
          recordset: [
            {
              employee_npk: '300001',
              fullname: 'Teacher Satu',
              email: 't@denso.co.id',
              role: 'teacher',
              department: 'IT',
              position: 'Trainer',
              phone_number: '08123456',
            },
          ],
        };
      return { recordset: [] };
    },
  });
  studentAuth.isStudentSessionActive = async () => true;
  studentAuth.isStudentSessionActive = async () => true;
  studentAuth.getStudentManagementPool = () => ({
    async execute(q) {
      if (String(q).includes('INSERT')) return [{ insertId: 501 }];
      return [
        [
          {
            student_id: 501,
            fullname: 'Dina',
            email: 'd@denso.co.id',
            department: 'Produksi',
            position_name: 'Operator',
          },
        ],
      ];
    },
  });

  try {
    const authRouter = require('../../src/routes/auth');
    await withServer('/api/v1/auth', authRouter, { sub: '300001', role: 'teacher' }, async (base, headers) => {
      const me = await (await fetch(`${base}/me`, { headers })).json();
      assert.equal(me.user.profileComplete, true);
      const sw = await fetch(`${base}/student-mode`, { method: 'POST', headers });
      assert.equal(sw.status, 200);
      const upd = await fetch(`${base}/profile`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          fullname: 'Teacher Baru',
          email: 't@denso.co.id',
          department: 'HRD',
          position: 'Trainer',
          phoneNumber: '0812345678',
        }),
      });
      assert.equal(upd.status, 200);
      const out = await fetch(`${base}/logout`, { method: 'POST', headers });
      assert.equal(out.status, 204);

      assert.equal((await fetch(`${base}/internal/send-2fa-otp`, { method: 'POST', headers, body: '{}' })).status, 403);
      const secret = crypto.createHmac('sha256', env.JWT_SECRET).update('dls-internal-2fa-otp').digest('hex');
      const badOtp = await fetch(`${base}/internal/send-2fa-otp`, {
        method: 'POST',
        headers: { ...headers, 'X-Internal-Secret': secret },
        body: JSON.stringify({ to: 'bad' }),
      });
      assert.equal(badOtp.status, 400);
    });

    await withServer(
      '/api/v1/auth',
      authRouter,
      {
        sub: '400001',
        role: 'student',
        student_id: 1,
        mode: 'teacher_student',
        source_role: 'teacher',
        origin: env.STUDENT_APP_URL || 'http://127.0.0.1:8082',
      },
      async (base, headers) => {
        assert.equal((await fetch(`${base}/me`, { headers })).status, 200);
        assert.equal((await fetch(`${base}/teacher-mode`, { method: 'POST', headers })).status, 200);
      }
    );
  } finally {
    pool.request = origReq;
    studentAuth.getStudentManagementPool = origStuPool;
    studentAuth.isStudentSessionActive = origActive;
    await studentAuth.closeStudentAuthPool().catch(() => {});
  }
});
