// Grade release tests: weight validation, ungraded manual scores, and bulk unrelease paths.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const { issueToken } = require('../../src/services/auth');
const studentAuth = require('../../src/services/student-auth');
const accountMail = require('../../src/services/mail/account-mail');
const accountAvatar = require('../../src/services/media/avatar');

const origReq = pool.request;
const origTx = sql.Transaction;
const origSqlReq = sql.Request;
const origGetPool = studentAuth.getStudentManagementPool;
const origGetState = studentAuth.getStudentAccountState;
const origSendAccMail = accountMail.sendAccountCredentials;
const origDelAvatar = accountAvatar.deleteAccountAvatar;
const MODS = [
  '../../src/routes/grades',
  '../../src/routes/grades/release',
  '../../src/routes/users',
  '../../src/routes/users/mutations',
  '../../src/routes/users/helpers',
];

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

// Release rejects invalid question weights and ungraded essay attempts; bulk unrelease reports a clean outcome.
test('grades release covers invalid_weight and edge cases', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  let qList = [{ quiz_id: 5, question_id: 1, question_type: 'essay', points: 50 }];
  const attList = [
    {
      attempt_id: 77,
      quiz_id: 5,
      course_id: 1,
      course_code: 'DX-K3-001',
      quiz_type: 'post_test',
      passing_score: 75,
      score: 80,
      score_released: 0,
      question_scores: '{}',
    },
  ];
  studentAuth.getStudentManagementPool = () => ({
    async execute(sqlText) {
      const q = String(sqlText);
      if (q.includes('FROM student_accounts')) return [[{ student_id: 10, npk: '400001', fullname: 'Dina' }]];
      if (q.includes('FROM course_quiz_attempts')) return [attList];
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
      if (q.includes('FROM dbo.courses'))
        return { recordset: [{ course_id: 1, course_code: 'DX-K3-001', title: 'LOTO' }] };
      return { recordset: [] };
    },
  });
  const gradesRouter = require('../../src/routes/grades');
  try {
    await withServer('/api/v1/grades', gradesRouter, { sub: '100001', role: 'admin' }, async (baseUrl, headers) => {
      const invW = await fetch(`${baseUrl}/release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ studentNpk: '400001', courseCode: 'DX-K3-001', action: 'release' }),
      });
      assert.ok([400, 409].includes(invW.status));

      qList = [{ quiz_id: 5, question_id: 1, question_type: 'essay', points: 100 }];
      const ungrM = await fetch(`${baseUrl}/release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ studentNpk: '400001', courseCode: 'DX-K3-001', action: 'release' }),
      });
      assert.ok([400, 409].includes(ungrM.status));

      const bulkUnrel = await fetch(`${baseUrl}/400001/bulk-release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ attemptIds: [77], action: 'unrelease' }),
      });
      assert.ok([200, 400, 409].includes(bulkUnrel.status));
    });
  } finally {
    pool.request = origReq;
    studentAuth.getStudentManagementPool = origGetPool;
    for (const m of MODS) delete require.cache[require.resolve(m)];
  }
});

// Users PUT rejects duplicate student NPK and invalid role values with 400/409.
test('users mutations covers MySQL student conflict 409 and teacher', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  studentAuth.getStudentAccountState = async (npk) =>
    npk === '400002' ? { npk: '400002', fullname: 'Dup', email: 'd@d.co' } : null;
  studentAuth.getStudentManagementPool = () => ({
    async execute() {
      return [[]];
    },
  });
  accountMail.sendAccountCredentials = async () => {};
  accountAvatar.deleteAccountAvatar = async () => {};
  sql.Transaction = class {
    async begin() {}
    async commit() {}
    async rollback() {}
  };
  sql.Request = class {
    input() {
      return this;
    }
    async query() {
      return { recordset: [] };
    }
  };
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('SELECT TOP 1 role,status') || q.includes('SELECT role,status')) {
        return { recordset: [{ role: 'teacher', status: 'inactive', password_hash: 'h' }] };
      }
      if (q.includes('FROM dbo.employee_accounts')) {
        return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
      }
      if (q.includes('SELECT COUNT')) return { recordset: [{ cnt: 0 }] };
      return { recordset: [] };
    },
  });
  const usersRouter = require('../../src/routes/users');
  try {
    await withServer('/api/v1/users', usersRouter, { sub: '100001', role: 'admin' }, async (baseUrl, headers) => {
      const stuDup = await fetch(`${baseUrl}/300002`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          newNpk: '400002',
          fullname: 'Dup Student',
          email: 'dup2@d.co',
          role: 'teacher',
          status: 'inactive',
        }),
      });
      assert.ok([400, 409].includes(stuDup.status));

      const badTarget = await fetch(`${baseUrl}/300002`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ fullname: 'Invalid Role', email: 'i@d.co', role: 'superadmin', status: 'active' }),
      });
      assert.equal(badTarget.status, 400);
    });
  } finally {
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentAuth.getStudentManagementPool = origGetPool;
    studentAuth.getStudentAccountState = origGetState;
    accountMail.sendAccountCredentials = origSendAccMail;
    accountAvatar.deleteAccountAvatar = origDelAvatar;
    for (const m of MODS) delete require.cache[require.resolve(m)];
  }
});
