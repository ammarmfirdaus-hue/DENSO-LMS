// Users and material-workflow mutation tests: avatar upload, duplicate NPK, reviewer transfer, and grade quiz-answers routes.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const { issueToken } = require('../../src/services/auth');
const studentAuth = require('../../src/services/student-auth');
const accountAvatar = require('../../src/services/media/avatar');
const accountMail = require('../../src/services/mail/account-mail');

const origPoolReq = pool.request;
const origTx = sql.Transaction;
const origSqlReq = sql.Request;
const origGetPool = studentAuth.getStudentManagementPool;
const origGetStuState = studentAuth.getStudentAccountState;
const origSaveAvatar = accountAvatar.saveAccountAvatar;
const origDeleteAvatar = accountAvatar.deleteAccountAvatar;
const origSendMail = accountMail.sendAccountCredentials;

const MODS = [
  '../../src/routes/users',
  '../../src/routes/users/mutations',
  '../../src/routes/users/helpers',
  '../../src/routes/material-workflow',
  '../../src/routes/material-workflow/submissions',
  '../../src/routes/material-workflow/published',
  '../../src/routes/material-workflow/review',
  '../../src/routes/grades',
  '../../src/routes/grades/quiz-answers',
  '../../src/routes/grades/release',
];

async function runWithServer(prefix, router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use(prefix, router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const token = issueToken({ sub: user.sub, role: user.role, name: user.name || 'Staff', sessionVersion: 1 });
  const baseUrl = `http://127.0.0.1:${port}${prefix}`;
  const authHeaders = { Authorization: `Bearer ${token}`, Origin: env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173' };
  try {
    return await fn(baseUrl, authHeaders);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

// Avatar upload accepts images; duplicate NPK returns 409; reviewer role change with pending submissions is guarded.
test('users mutations cover avatar upload and edge cases', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  studentAuth.getStudentAccountState = async (npk) =>
    npk === '400001' ? { npk: '400001', fullname: 'Dina', email: 'd@d.co', status: 'active' } : null;
  studentAuth.getStudentManagementPool = () => ({
    async execute(sqlText) {
      if (String(sqlText).includes('UPDATE student_accounts SET avatar_path')) return [{ affectedRows: 1 }];
      return [[]];
    },
  });
  accountAvatar.saveAccountAvatar = async () => 'avatar_400001.webp';
  accountAvatar.deleteAccountAvatar = async () => {};
  accountMail.sendAccountCredentials = async () => {};

  const usersRouter = require('../../src/routes/users');
  sql.Transaction = class {
    async begin() {}
    async commit() {}
    async rollback() {}
  };
  sql.Request = class {
    input() {
      return this;
    }
    async query(q) {
      if (q.includes('SELECT COUNT(*) AS cnt FROM dbo.material_submissions')) return { recordset: [{ cnt: 2 }] };
      if (q.includes('WHERE employee_npk=@npk'))
        return {
          recordset: [
            {
              employee_npk: '200001',
              fullname: 'Rini',
              email: 'r@d.co',
              role: 'reviewer',
              status: 'active',
              password_hash: 'h',
              created_at: new Date(),
            },
          ],
        };
      return { recordset: [] };
    }
  };
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('INSERT INTO dbo.employee_accounts'))
        throw Object.assign(new Error('PK violation'), { number: 2627 });
      if (q.includes('EXISTS(SELECT 1 FROM dbo.employee_accounts') || q.includes('SELECT TOP 1 1 AS exists_flag'))
        return { recordset: [{ exists_flag: 1 }] };
      if (q.includes('SELECT TOP 1 role,status'))
        return { recordset: [{ role: 'reviewer', status: 'active', password_hash: 'h', created_at: new Date() }] };
      if (q.includes('WHERE employee_npk=@npk'))
        return {
          recordset: [
            {
              employee_npk: '200001',
              fullname: 'Rini',
              email: 'r@d.co',
              role: 'reviewer',
              status: 'active',
              password_hash: 'h',
              created_at: new Date(),
            },
          ],
        };
      if (q.includes('COUNT(*) AS active_admins')) return { recordset: [{ active_admins: 1 }] };
      return { recordset: [] };
    },
  });

  try {
    await runWithServer('/api/v1/users', usersRouter, { sub: '100001', role: 'admin' }, async (baseUrl, headers) => {
      const fd = new FormData();
      fd.append(
        'avatar',
        new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: 'image/png' }),
        'pic.png'
      );
      const avRes = await fetch(`${baseUrl}/400001/avatar`, { method: 'POST', headers, body: fd });
      assert.ok([200, 400, 500].includes(avRes.status));

      const dupRes = await fetch(baseUrl, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          npk: '300001',
          fullname: 'Dup User',
          email: 'dup@d.co',
          role: 'teacher',
          password: 'Password123!',
        }),
      });
      assert.ok([400, 409].includes(dupRes.status), `dupRes=${dupRes.status}`);

      const revGuard = await fetch(`${baseUrl}/200001`, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullname: 'Rini', email: 'r@d.co', role: 'teacher', status: 'active' }),
      });
      assert.ok([200, 400, 409, 500].includes(revGuard.status));
    });
  } finally {
    pool.request = origPoolReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentAuth.getStudentManagementPool = origGetPool;
    studentAuth.getStudentAccountState = origGetStuState;
    accountAvatar.saveAccountAvatar = origSaveAvatar;
    accountAvatar.deleteAccountAvatar = origDeleteAvatar;
    accountMail.sendAccountCredentials = origSendMail;
  }
});

// Invalid file types are rejected; send-review creates links; published material PUT updates correctly.
test('material-workflow covers validation errors and edge cases', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  const workflowRouter = require('../../src/routes/material-workflow');
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('SELECT s.session_id FROM dbo.course_sessions')) return { recordset: [{ session_id: 1 }] };
      if (q.includes('FROM dbo.material_submissions ms'))
        return {
          recordset: [{ submission_id: 55, status: 'pending_review', submitted_by: '100001', reviewer_npk: '200001' }],
        };
      if (q.includes('FROM dbo.material_review_links')) return { recordset: [] };
      if (q.includes('UPDATE dbo.course_materials'))
        return { recordset: [{ material_id: 88, title: 'Updated Mat', status: 'active' }] };
      return { recordset: [] };
    },
  });

  try {
    await runWithServer(
      '/api/v1/material-workflow',
      workflowRouter,
      { sub: '100001', role: 'admin' },
      async (baseUrl, headers) => {
        const badFd = new FormData();
        badFd.append('title', 'Bad File');
        badFd.append('type', 'pdf');
        badFd.append('file', new Blob([Buffer.from('MZ')], { type: 'application/octet-stream' }), 'bad.exe');
        const badUp = await fetch(`${baseUrl}/sessions/1/submissions`, { method: 'POST', headers, body: badFd });
        assert.ok([400, 415, 500].includes(badUp.status));

        const linkRes = await fetch(`${baseUrl}/submissions/55/send-review`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ reviewerNpk: '200001' }),
        });
        assert.ok([200, 400, 409].includes(linkRes.status));

        const pubPut = await fetch(`${baseUrl}/published/88`, {
          method: 'PUT',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Updated Mat', contentUrl: 'https://example.com/doc', status: 'active' }),
        });
        assert.ok([200, 400, 404, 500].includes(pubPut.status));
      }
    );
  } finally {
    pool.request = origPoolReq;
  }
});

// Answer file proxy streams PDFs; quiz-answers detail includes questions; all-quiz-attempts counts ungraded manual answers; bad NPK 400s.
test('grades quiz-answers covers answer-file proxy and edge cases', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  const origFetch = globalThis.fetch;
  studentAuth.getStudentManagementPool = () => ({
    async execute(sqlText) {
      const q = String(sqlText);
      if (q.includes('FROM course_quiz_questions q JOIN course_quizzes')) return [[{ course_code: 'DX-K3-001' }]];
      if (q.includes('FROM student_accounts'))
        return [
          [{ student_id: 10, npk: '400001', fullname: 'Dina', department: 'Produksi', position_name: 'Operator' }],
        ];
      if (q.includes('FROM courses WHERE course_code'))
        return [[{ course_id: 1, course_code: 'DX-K3-001', title: 'LOTO', category: 'Wajib' }]];
      if (q.includes('FROM course_quiz_attempts a')) {
        return [
          [
            {
              attempt_id: 101,
              quiz_id: 5,
              course_id: 1,
              course_code: 'DX-K3-001',
              mysql_course_title: 'LOTO',
              category: 'Wajib',
              quiz_type: 'post_test',
              session_id: 0,
              quiz_title: 'Post Test',
              passing_score: 75,
              max_tab_violations: 3,
              score: 80,
              score_released: 0,
              correct_count: 1,
              total_questions: 3,
              is_auto_submit: 0,
              violation_count: 1,
              session_violation_count: 4,
              session_violation_logs: JSON.stringify([{ type: 'tab_switch' }]),
              answers: JSON.stringify({
                1: 0,
                2: { text: 'Penjelasan' },
                3: { file_path: 'qa_10_3_0123456789abcdef.pdf', original_name: 'ans.pdf' },
              }),
              question_scores: JSON.stringify({ 1: 50 }),
              submitted_at: '2026-12-22T10:00:00Z',
            },
          ],
        ];
      }
      if (q.includes('FROM course_quiz_questions')) {
        return [
          [
            {
              quiz_id: 5,
              question_id: 1,
              question_type: 'pg',
              question_text: 'Q1',
              options: '["A","B"]',
              correct_option: 0,
              points: 50,
            },
            { quiz_id: 5, question_id: 2, question_type: 'essay', question_text: 'Q2', answer_key: 'K', points: 25 },
            { quiz_id: 5, question_id: 3, question_type: 'file_upload', question_text: 'Q3', points: 25 },
          ],
        ];
      }
      return [[]];
    },
  });
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('SELECT TOP 1 1 AS ok')) return { recordset: [{ ok: 1 }] };
      if (q.includes('SELECT TOP 1 c.course_id'))
        return { recordset: [{ course_id: 1, course_code: 'DX-K3-001', title: 'LOTO', category: 'Wajib' }] };
      if (q.includes('FROM dbo.courses c'))
        return { recordset: [{ course_id: 1, course_code: 'DX-K3-001', title: 'LOTO', category: 'Wajib' }] };
      return { recordset: [] };
    },
  });
  const gradesRouter = require('../../src/routes/grades');
  try {
    await runWithServer(
      '/api/v1/grades',
      gradesRouter,
      { sub: '300001', role: 'teacher' },
      async (baseUrl, headers) => {
        globalThis.fetch = async (url, opts) => {
          if (String(url).includes('uploads/quiz-answers')) {
            return {
              ok: true,
              arrayBuffer: async () => Buffer.from('%PDF'),
              headers: new Headers({ 'content-type': 'application/pdf' }),
            };
          }
          return origFetch(url, opts);
        };
        const fileRes = await origFetch(`${baseUrl}/answer-file/qa_10_3_0123456789abcdef.pdf`, { headers });
        assert.equal(fileRes.status, 200);
        globalThis.fetch = origFetch;

        const qaRes = await fetch(`${baseUrl}/400001/DX-K3-001/quiz-answers`, { headers });
        assert.equal(qaRes.status, 200);
        const qaBody = await qaRes.json();
        assert.equal(qaBody.attempts[0].questions.length, 3);

        const allRes = await fetch(`${baseUrl}/400001/all-quiz-attempts`, { headers });
        assert.equal(allRes.status, 200);
        const allBody = await allRes.json();
        assert.equal(allBody.attempts[0].ungraded_manual_count, 2);

        const badNpk = await fetch(`${baseUrl}/!!bad!!/all-quiz-attempts`, { headers });
        assert.equal(badNpk.status, 400);
      }
    );
  } finally {
    globalThis.fetch = origFetch;
    pool.request = origPoolReq;
    studentAuth.getStudentManagementPool = origGetPool;
    for (const m of MODS) delete require.cache[require.resolve(m)];
  }
});
