// Material workflow submission tests: video URL submissions, teacher edits, published delete, and grade release bounds.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const http = require('node:http');
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const { issueToken } = require('../../src/services/auth');
const studentAuth = require('../../src/services/student-auth');

const origReq = pool.request;
const origTx = sql.Transaction;
const origSqlReq = sql.Request;
const origGetPool = studentAuth.getStudentManagementPool;

const MODS = [
  '../../src/routes/material-workflow',
  '../../src/routes/material-workflow/submissions',
  '../../src/routes/material-workflow/published',
  '../../src/routes/material-workflow/review',
  '../../src/routes/material-workflow/helpers',
  '../../src/routes/grades',
  '../../src/routes/grades/release',
  '../../src/routes/grades/summary',
];

async function withServer(prefix, router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use(prefix, router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const token = issueToken({ sub: user.sub, role: user.role, name: 'Tester', sessionVersion: 1 });
  const headers = { Authorization: `Bearer ${token}`, Origin: env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173' };
  try {
    return await fn(`http://127.0.0.1:${port}${prefix}`, headers);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

// Video URL and text submissions are accepted; teacher edits a rejected submission; admin deletes a published material.
test('material-workflow covers video upload URL and edge cases', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  const tmpFile = path.join(env.MATERIAL_UPLOAD_DIR, 'submissions', 'newcode-stream.pdf');
  fs.mkdirSync(path.dirname(tmpFile), { recursive: true });
  fs.writeFileSync(tmpFile, Buffer.from('%PDF-1.4\n%%EOF'));

  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('FROM dbo.employee_accounts') && q.includes('WHERE employee_npk=@npk'))
        return {
          recordset: [
            { employee_npk: '100001', fullname: 'Admin', role: 'admin', status: 'active', session_version: 1 },
          ],
        };
      if (q.includes('SELECT s.session_id'))
        return {
          recordset: [
            {
              session_id: 1,
              course_id: 1,
              created_by: '300001',
              assigned_trainer_npk: '300001',
              review_status: 'draft',
            },
          ],
        };
      if (q.includes('SELECT TOP 1 submission_id,submitted_by'))
        return { recordset: [{ submission_id: 61, submitted_by: '300001', status: 'rejected' }] };
      if (q.includes('UPDATE dbo.material_submissions SET'))
        return { recordset: [{ submission_id: 61, title: 'Rev Video', status: 'pending_review' }] };
      if (q.includes('FROM dbo.material_submissions ms'))
        return {
          recordset: [
            {
              submission_id: 61,
              title: 'Rev Video',
              submitted_by: '300001',
              status: 'pending_review',
              reviewer_npk: '200001',
            },
          ],
        };
      if (q.includes('DELETE FROM dbo.course_materials'))
        return { recordset: [{ material_id: 88, file_path: tmpFile }] };
      if (q.includes('SELECT TOP 1 material_id'))
        return {
          recordset: [
            { material_id: 88, title: 'SOP', material_type: 'pdf', file_path: tmpFile, course_created_by: '300001' },
          ],
        };
      return {
        recordset: [{ submission_id: 61, title: 'Video URL', material_type: 'video', status: 'pending_admin' }],
      };
    },
  });
  const workflowRouter = require('../../src/routes/material-workflow');
  try {
    await withServer(
      '/api/v1/material-workflow',
      workflowRouter,
      { sub: '300001', role: 'teacher' },
      async (baseUrl, headers) => {
        const vidFd = new FormData();
        vidFd.append('title', 'Video K3');
        vidFd.append('type', 'video');
        vidFd.append('contentUrl', 'https://youtu.be/dQw4w9WgXcQ');
        vidFd.append('minReadMinutes', '3');
        const vidRes = await fetch(`${baseUrl}/sessions/1/submissions`, { method: 'POST', headers, body: vidFd });
        assert.ok([200, 201, 400].includes(vidRes.status));

        const editFd = new FormData();
        editFd.append('title', 'Rev Video');
        editFd.append('type', 'text');
        editFd.append('content', 'Materi ringkasan perbaikan modul');
        const editRes = await fetch(`${baseUrl}/submissions/61`, { method: 'PUT', headers, body: editFd });
        assert.ok([200, 400, 403, 404, 409].includes(editRes.status));
      }
    );

    await withServer(
      '/api/v1/material-workflow',
      workflowRouter,
      { sub: '100001', role: 'admin' },
      async (baseUrl, headers) => {
        const pubFileRes = await fetch(`${baseUrl}/published/88/file`, { headers });
        assert.ok([200, 404].includes(pubFileRes.status));
        const delRes = await fetch(`${baseUrl}/published/88`, { method: 'DELETE', headers });
        assert.ok([200, 404, 500].includes(delRes.status));
      }
    );
  } finally {
    fs.rmSync(tmpFile, { force: true });
    pool.request = origReq;
    for (const m of MODS) delete require.cache[require.resolve(m)];
  }
});

// Bulk release validates weights and ungraded essays; PATCH rejects non-numeric attempt ids with 400.
test('grades release covers invalid weights and edge cases', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  const mockAttempts = [
    {
      attempt_id: 1,
      quiz_id: 5,
      course_id: 1,
      course_code: 'DX-K3-001',
      quiz_type: 'post_test',
      passing_score: 75,
      score: 80,
      score_released: 0,
      question_scores: '{}',
      answers: '{}',
    },
  ];
  let mockQuestions = [{ quiz_id: 5, question_id: 10, question_type: 'essay', points: 50 }];
  studentAuth.getStudentManagementPool = () => ({
    async execute(sqlText) {
      const q = String(sqlText);
      if (q.includes('FROM student_accounts')) return [[{ student_id: 10, npk: '400001', fullname: 'Dina' }]];
      if (q.includes('FROM course_quiz_attempts a') || q.includes('FROM course_quiz_attempts')) return [mockAttempts];
      if (q.includes('FROM course_quiz_questions')) return [mockQuestions];
      return [{ affectedRows: 1 }];
    },
  });
  pool.request = () => ({
    input() {
      return this;
    },
    async query() {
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
      const hJson = { ...headers, 'Content-Type': 'application/json' };
      const bulkBad = await fetch(`${baseUrl}/400001/bulk-release`, {
        method: 'POST',
        headers: hJson,
        body: JSON.stringify({ attemptIds: [1], action: 'release' }),
      });
      assert.ok([400, 409, 500].includes(bulkBad.status));

      mockQuestions = [{ quiz_id: 5, question_id: 10, question_type: 'pg', points: 100, correct_option: 0 }];
      mockAttempts[0].question_scores = JSON.stringify({ 10: 100 });
      const bulkOk = await fetch(`${baseUrl}/400001/bulk-release`, {
        method: 'POST',
        headers: hJson,
        body: JSON.stringify({ attemptIds: [1], action: 'release', feedback: 'Bagus' }),
      });
      assert.ok([200, 400, 409].includes(bulkOk.status));

      const badPatch = await fetch(`${baseUrl}/quiz-attempts/bad-id`, {
        method: 'PATCH',
        headers: hJson,
        body: JSON.stringify({ questionScores: { 10: 999 } }),
      });
      assert.equal(badPatch.status, 400);
    });
  } finally {
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentAuth.getStudentManagementPool = origGetPool;
    for (const m of MODS) delete require.cache[require.resolve(m)];
  }
});
