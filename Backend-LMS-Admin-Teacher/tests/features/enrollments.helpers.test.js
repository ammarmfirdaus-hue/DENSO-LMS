const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const { pool } = require('../../src/config/database');
const studentAuth = require('../../src/services/student-auth');
const quizStore = require('../../src/services/quiz-store');
const emailService = require('../../src/services/mail/review-mail');
const { issueToken } = require('../../src/services/auth');
const { authenticate } = require('../../src/middleware/auth');

afterAll(async () => {
  await studentAuth.closeStudentAuthPool().catch(() => {});
});

async function withMockApp(mountPath, router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use(mountPath, router);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}${mountPath}`;
  const token = issueToken({ sub: user.sub, role: user.role, permissions: user.permissions, sessionVersion: 1 });
  const headers = { Authorization: `Bearer ${token}` };
  try {
    return await fn(baseUrl, headers);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

// Verifies avatar deleteAccountAvatar throws 503 when student pool is.
test('avatar deleteAccountAvatar throws 503 when student pool is', async () => {
  const origGetPool = studentAuth.getStudentManagementPool;
  const avatarMod = require('../../src/services/media/avatar');
  try {
    studentAuth.getStudentManagementPool = () => null;
    await assert.rejects(
      () => avatarMod.deleteAccountAvatar({ npk: '400001', isStudent: true }),
      (err) => err.status === 503
    );

    studentAuth.getStudentManagementPool = () => ({
      async execute() {
        return [[]];
      },
    });
    await assert.rejects(
      () => avatarMod.deleteAccountAvatar({ npk: '400999', isStudent: true }),
      (err) => err.status === 404 && err.code === 'USER_NOT_FOUND'
    );
  } finally {
    studentAuth.getStudentManagementPool = origGetPool;
  }
});

// Verifies grades route returns PG/essay/file_upload answers and enforces.
test('grades route returns PG/essay/file_upload answers and enforces', async () => {
  const origGetPool = studentAuth.getStudentManagementPool;
  const origPoolReq = pool.request;
  const realFetch = global.fetch;
  const gradesPath = require.resolve('../../src/routes/grades');

  studentAuth.getStudentManagementPool = () => ({
    async execute(query) {
      if (query.includes('WHERE q.question_id = ?')) {
        return [[{ course_code: 'DX-01' }]];
      }
      if (query.includes('FROM student_accounts')) {
        return [
          [{ student_id: 1, npk: '400001', full_name: 'Dina Rahmawati', department: 'Produksi', position: 'Operator' }],
        ];
      }
      if (query.includes('FROM courses')) {
        return [[{ course_id: 1, course_code: 'DX-01', title: 'Safety LOTO' }]];
      }
      if (query.includes('FROM course_quiz_attempts')) {
        return [
          [
            {
              attempt_id: 9,
              quiz_id: 3,
              score: 80,
              score_released: 0,
              correct_count: 1,
              total_questions: 3,
              answers: JSON.stringify({
                1: { value: 0 },
                2: { text: 'Penjelasan prosedur LOTO' },
                3: { file_path: '/uploads/quiz-answers/qa_1_2_0123456789abcdef.pdf' },
              }),
              question_scores: JSON.stringify({ 2: 30, 3: 20 }),
              submitted_at: '2026-12-22T10:00:00Z',
              quiz_title: 'Post Test Safety',
              passing_score: 75,
              quiz_type: 'posttest',
            },
          ],
        ];
      }
      if (query.includes('FROM course_quiz_questions')) {
        return [
          [
            {
              question_id: 1,
              quiz_id: 3,
              question_text: 'PG Q',
              question_type: 'pg',
              options: JSON.stringify(['Benar', 'Salah']),
              correct_option: 0,
              points: 50,
            },
            {
              question_id: 2,
              quiz_id: 3,
              question_text: 'Essay Q',
              question_type: 'essay',
              options: '[]',
              correct_option: null,
              points: 30,
            },
            {
              question_id: 3,
              quiz_id: 3,
              question_text: 'File Q',
              question_type: 'file_upload',
              options: '[]',
              correct_option: null,
              points: 20,
            },
          ],
        ];
      }
      return [[]];
    },
  });

  let ownsCourse = false;
  pool.request = () => {
    const chain = {
      input() {
        return chain;
      },
      async query(q) {
        if (q.includes('session_version')) {
          return { recordset: [{ status: 'active', session_version: 1, role: 'teacher' }] };
        }
        if (q.includes('SELECT TOP 1 1 AS ok FROM dbo.courses')) {
          return { recordset: ownsCourse ? [{ ok: 1 }] : [] };
        }
        return {
          recordset: [
            {
              course_id: 1,
              course_code: 'DX-01',
              title: 'Safety LOTO',
              full_name: 'Dina Rahmawati',
              employee_npk: '400001',
            },
          ],
        };
      },
    };
    return chain;
  };

  delete require.cache[gradesPath];
  const gradesRouter = require('../../src/routes/grades');

  try {
    await withMockApp(
      '/grades',
      gradesRouter,
      { sub: '300001', role: 'teacher', permissions: ['grades.view'] },
      async (base, headers) => {
        global.fetch = async (url, init) => {
          if (String(url).startsWith(base)) return realFetch(url, init);
          return {
            ok: true,
            headers: { get: () => 'application/pdf' },
            arrayBuffer: async () => Buffer.from('%PDF-1.4'),
          };
        };

        const forbiddenRes = await realFetch(`${base}/answer-file/qa_1_2_0123456789abcdef.pdf`, { headers });
        assert.equal(forbiddenRes.status, 403);

        ownsCourse = true;
        const fileRes = await realFetch(`${base}/answer-file/qa_1_2_0123456789abcdef.pdf`, { headers });
        assert.equal(fileRes.status, 200);

        const attemptRes = await realFetch(`${base}/400001/DX-01/quiz-answers`, { headers });
        assert.equal(attemptRes.status, 200);
        const payload = await attemptRes.json();
        assert.equal(payload.attempts[0].questions.length, 3);
        assert.equal(payload.attempts[0].questions[1].student_answer.type, 'essay');
        assert.equal(payload.attempts[0].questions[2].student_answer.type, 'file_upload');

        const allRes = await realFetch(`${base}/400001/all-quiz-attempts`, { headers });
        assert.equal(allRes.status, 200);
      }
    );
  } finally {
    studentAuth.getStudentManagementPool = origGetPool;
    pool.request = origPoolReq;
    global.fetch = realFetch;
    delete require.cache[gradesPath];
    require('../../src/routes/grades');
  }
});

// Verifies course review send-to-reviewer updates email delivery log row.
test('course review send-to-reviewer updates email delivery log row', async () => {
  const origPoolReq = pool.request;
  const origSendInvite = emailService.sendReviewInvitation;
  const origGetQuizStore = quizStore.getQuizStore;
  const reviewPath = require.resolve('../../src/routes/courses/review');
  const helpersPath = require.resolve('../../src/routes/courses/helpers');
  const mailPath = require.resolve('../../src/services/mail/review-mail');
  let call = 0;

  pool.request = () => {
    const chain = {
      input() {
        return chain;
      },
      async query(q) {
        call += 1;
        if (q.includes('session_version')) {
          return { recordset: [{ status: 'active', session_version: 1, role: 'admin' }] };
        }
        if (q.includes('SELECT 1 AS allowed FROM dbo.courses')) {
          return { recordset: [{ allowed: 1 }] };
        }
        if (q.includes('FROM dbo.employee_accounts') && q.includes("role='reviewer'")) {
          return { recordset: [{ employee_npk: '200001', fullname: 'Rini Reviewer', email: 'rini@denso-lms.co.id' }] };
        }
        if (q.includes('assigned_trainer_npk')) {
          return { recordset: [{ assigned_trainer_npk: '300001', trainer_status: 'active', trainer_role: 'teacher' }] };
        }
        if (q.includes('FROM dbo.courses c WHERE c.course_id=@id')) {
          return { recordset: [{ course_id: 10, course_code: 'DX-10', title: 'Kaizen Course' }] };
        }
        if (q.includes('FROM dbo.course_sessions s')) {
          return {
            recordset: [
              { session_id: 1, session_category: 'pretest', status: 'active', material_count: 0 },
              { session_id: 2, session_category: 'modul', status: 'active', material_count: 1 },
              { session_id: 3, session_category: 'posttest', status: 'active', material_count: 0 },
            ],
          };
        }
        if (q.includes('INSERT INTO dbo.course_review_links')) {
          return { recordset: [{ link_id: 77 }] };
        }
        return { recordset: [] };
      },
    };
    return chain;
  };

  quizStore.getQuizStore = () => ({
    async execute() {
      return [
        [
          {
            quiz_id: 1,
            title: 'Pretest',
            quiz_type: 'pretest',
            session_id: 1,
            status: 'published',
            question_count: 1,
            total_points: 100,
          },
          {
            quiz_id: 2,
            title: 'Post Test',
            quiz_type: 'post_test',
            session_id: 0,
            status: 'published',
            question_count: 1,
            total_points: 100,
          },
        ],
      ];
    },
  });

  emailService.sendReviewInvitation = async () => ({
    sent: true,
    status: 'sent',
    messageId: '<msg-1@denso-lms.co.id>',
    smtpResponse: '250 OK',
    checks: { mxHosts: ['mx.denso-lms.co.id'] },
    error: null,
  });

  delete require.cache[helpersPath];
  delete require.cache[reviewPath];
  const { registerReviewRoutes } = require('../../src/routes/courses/review');
  const router = express.Router();
  router.use(authenticate);
  registerReviewRoutes(router);

  try {
    await withMockApp(
      '/courses',
      router,
      { sub: '100001', role: 'admin', permissions: ['materials.send_to_reviewer'] },
      async (base, headers) => {
        const res = await fetch(`${base}/10/send-to-reviewer`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ reviewerEmail: 'rini@denso-lms.co.id', adminComment: 'Mohon tinjau' }),
        });
        assert.equal(res.status, 200);
        assert.ok(call >= 5);
      }
    );
  } finally {
    pool.request = origPoolReq;
    emailService.sendReviewInvitation = origSendInvite;
    quizStore.getQuizStore = origGetQuizStore;
    delete require.cache[helpersPath];
    delete require.cache[reviewPath];
    delete require.cache[mailPath];
    require('../../src/routes/courses/review');
  }
});
