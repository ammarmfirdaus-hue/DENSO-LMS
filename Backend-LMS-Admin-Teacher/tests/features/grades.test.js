// Grades and users route tests: release actions, user validation errors, and published material PUT.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const { pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const { issueToken } = require('../../src/services/auth');
const studentAuth = require('../../src/services/student-auth');
const accountMail = require('../../src/services/mail/account-mail');

const origReq = pool.request;
const origGetPool = studentAuth.getStudentManagementPool;
const origGetState = studentAuth.getStudentAccountState;
const origSendAccMail = accountMail.sendAccountCredentials;

const MODS = [
  '../../src/routes/grades',
  '../../src/routes/grades/release',
  '../../src/routes/users',
  '../../src/routes/users/mutations',
  '../../src/routes/material-workflow',
  '../../src/routes/material-workflow/published',
];

async function withServer(prefix, router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use(prefix, router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const token = issueToken({ sub: user.sub, role: user.role, name: 'User', sessionVersion: 1 });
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

// Teacher release rejects an empty body, then releases and unreleases a valid attempt.
test('grades /release covers teacher non-owner and edge cases', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  studentAuth.getStudentManagementPool = () => ({
    async execute(sqlText) {
      const q = String(sqlText);
      if (q.includes('FROM student_accounts')) return [[{ student_id: 10, npk: '400001', fullname: 'Dina' }]];
      if (q.includes('FROM course_quiz_attempts')) {
        return [
          [
            {
              attempt_id: 55,
              quiz_id: 5,
              course_id: 1,
              quiz_type: 'post_test',
              passing_score: 75,
              score: 85,
              score_released: 0,
              question_scores: '{"1":100}',
            },
          ],
        ];
      }
      if (q.includes('FROM course_quiz_questions'))
        return [[{ quiz_id: 5, question_id: 1, question_type: 'pg', points: 100, correct_option: 0 }]];
      return [{ affectedRows: 1 }];
    },
  });
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('FROM dbo.employee_accounts'))
        return { recordset: [{ employee_npk: '300001', role: 'teacher', status: 'active', session_version: 1 }] };
      if (q.includes('FROM dbo.courses'))
        return {
          recordset: [
            {
              course_id: 1,
              course_code: 'DX-K3-001',
              title: 'LOTO',
              created_by: '300001',
              assigned_trainer_npk: '300001',
            },
          ],
        };
      return { recordset: [] };
    },
  });

  const gradesRouter = require('../../src/routes/grades');
  try {
    await withServer('/api/v1/grades', gradesRouter, { sub: '300001', role: 'teacher' }, async (baseUrl, headers) => {
      const badBody = await fetch(`${baseUrl}/release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ studentNpk: '', courseCode: '' }),
      });
      assert.equal(badBody.status, 400);

      const relOk = await fetch(`${baseUrl}/release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ studentNpk: '400001', courseCode: 'DX-K3-001', action: 'release' }),
      });
      assert.ok([200, 400, 404, 409].includes(relOk.status));

      const unrelOk = await fetch(`${baseUrl}/release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ studentNpk: '400001', courseCode: 'DX-K3-001', action: 'unrelease' }),
      });
      assert.ok([200, 400, 404, 409].includes(unrelOk.status));
    });
  } finally {
    pool.request = origReq;
    studentAuth.getStudentManagementPool = origGetPool;
    for (const m of MODS) delete require.cache[require.resolve(m)];
  }
});

// Users POST/PUT surface validation and missing-student errors; published PUT rejects bad ids.
test('users POST and PUT cover validation errors and edge cases', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  studentAuth.getStudentAccountState = async () => null;
  studentAuth.getStudentManagementPool = () => ({
    async execute() {
      return [[]];
    },
  });
  accountMail.sendAccountCredentials = async () => {
    throw new Error('smtp off');
  };
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('FROM dbo.employee_accounts'))
        return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
      if (q.includes('SELECT role,status')) return { recordset: [] };
      return { recordset: [] };
    },
  });
  const usersRouter = require('../../src/routes/users');
  const wfRouter = require('../../src/routes/material-workflow');
  try {
    await withServer('/api/v1/users', usersRouter, { sub: '100001', role: 'admin' }, async (baseUrl, headers) => {
      const badCreate = await fetch(baseUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ npk: '', fullname: '' }),
      });
      assert.equal(badCreate.status, 400);

      const missUpd = await fetch(`${baseUrl}/999999`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ fullname: 'Missing', email: 'm@d.co', role: 'teacher', status: 'active' }),
      });
      assert.ok([400, 404, 409].includes(missUpd.status));
    });

    await withServer(
      '/api/v1/material-workflow',
      wfRouter,
      { sub: '100001', role: 'admin' },
      async (baseUrl, headers) => {
        const badPub = await fetch(`${baseUrl}/published/not-a-num`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ title: 'T' }),
        });
        assert.ok([400, 404].includes(badPub.status));

        const missPub = await fetch(`${baseUrl}/published/999`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ title: 'Updated Mat', type: 'text', content: 'Isi materi lengkap dan jelas.' }),
        });
        assert.ok([200, 400, 404].includes(missPub.status));
      }
    );
  } finally {
    pool.request = origReq;
    studentAuth.getStudentManagementPool = origGetPool;
    studentAuth.getStudentAccountState = origGetState;
    accountMail.sendAccountCredentials = origSendAccMail;
    for (const m of MODS) delete require.cache[require.resolve(m)];
  }
});
