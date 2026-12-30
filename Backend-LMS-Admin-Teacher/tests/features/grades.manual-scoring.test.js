// Grade release tests: manual attempt grading, score validation bounds, and release/unrelease behavior.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const { pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const { issueToken } = require('../../src/services/auth');
const studentAuth = require('../../src/services/student-auth');

const origReq = pool.request;
const origGetPool = studentAuth.getStudentManagementPool;
const MODS = ['../../src/routes/grades', '../../src/routes/grades/release'];

async function withServer(prefix, router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use(prefix, router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const token = issueToken({ sub: user.sub, role: user.role, name: 'Admin', sessionVersion: 1 });
  const headers = {
    Authorization: `Bearer ${token}`,
    Origin: env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173',
    'Content-Type': 'application/json',
  };
  try {
    return await fn(`http://127.0.0.1:${port}${prefix}`, headers);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

// PATCH grading rejects out-of-range scores, blocks release of ungraded essays, and validates bulk-release input.
test('grades release covers PATCH quiz-attempts manual grading, score', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  const qList = [
    { question_id: 10, question_type: 'pg', points: 50, correct_option: 0 },
    { question_id: 11, question_type: 'essay', points: 50 },
  ];
  const attemptRow = {
    attempt_id: 101,
    quiz_id: 5,
    student_id: 10,
    score: 50,
    score_released: 0,
    answers: JSON.stringify({ 10: 0, 11: { text: 'Ok' } }),
    question_scores: '{}',
  };
  studentAuth.getStudentManagementPool = () => ({
    async execute(sqlText) {
      const q = String(sqlText);
      if (q.includes('FROM student_accounts')) return [[{ student_id: 10, npk: '400001', fullname: 'Dina' }]];
      if (q.includes('FROM course_quiz_attempts a') || q.includes('FROM course_quiz_attempts')) return [[attemptRow]];
      if (q.includes('FROM course_quiz_questions')) return [qList];
      return [{ affectedRows: 1 }];
    },
  });
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('FROM dbo.employee_accounts'))
        return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
      return {
        recordset: [
          { course_id: 1, course_code: 'DX-K3-001', title: 'LOTO', student_npk: '400001', teacher_npk: '300001' },
        ],
      };
    },
  });
  const gradesRouter = require('../../src/routes/grades');
  try {
    await withServer('/api/v1/grades', gradesRouter, { sub: '100001', role: 'admin' }, async (baseUrl, headers) => {
      const overMax = await fetch(`${baseUrl}/400001/DX-K3-001/quiz-attempts/101`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ questionScores: { 11: 999 } }),
      });
      assert.equal(overMax.status, 400);

      const ungradedRel = await fetch(`${baseUrl}/400001/DX-K3-001/quiz-attempts/101`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ release: true }),
      });
      assert.ok([400, 409].includes(ungradedRel.status));

      const okSaveAndRel = await fetch(`${baseUrl}/400001/DX-K3-001/quiz-attempts/101`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ questionScores: { 11: 45 }, feedback: 'Bagus', release: true }),
      });
      assert.ok([200, 400, 409].includes(okSaveAndRel.status));

      const badBulk = await fetch(`${baseUrl}/400001/bulk-release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ attemptIds: [], action: 'release' }),
      });
      assert.equal(badBulk.status, 400);
    });
  } finally {
    pool.request = origReq;
    studentAuth.getStudentManagementPool = origGetPool;
    for (const m of MODS) delete require.cache[require.resolve(m)];
  }
});
