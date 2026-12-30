// Material submission and grades route tests: POST validation, PUT update guards, and student grade summary aggregation.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const { issueToken } = require('../../src/services/auth');
const studentAuth = require('../../src/services/student-auth');
const notifMail = require('../../src/services/mail/notification-mail');

const origReq = pool.request;
const origTx = sql.Transaction;
const origSqlReq = sql.Request;
const origGetPool = studentAuth.getStudentManagementPool;
const origMailCfg = notifMail.isMailConfigured;

const MODS = [
  '../../src/routes/material-workflow/submissions',
  '../../src/routes/material-workflow/helpers',
  '../../src/routes/grades',
  '../../src/routes/grades/summary',
  '../../src/routes/grades/helpers',
];

async function withServer(prefix, router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use(prefix, router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const token = issueToken({ sub: user.sub, role: user.role, name: 'Test User', sessionVersion: 1 });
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

function mockPoolQueue(queries) {
  let qIdx = 0;
  pool.request = () => {
    const req = {
      input() {
        return req;
      },
      async query(sqlText) {
        const custom = queries[qIdx++];
        if (typeof custom === 'function') return custom(sqlText);
        return custom || { recordset: [] };
      },
    };
    return req;
  };
}

function restoreMocks() {
  pool.request = origReq;
  sql.Transaction = origTx;
  sql.Request = origSqlReq;
  studentAuth.getStudentManagementPool = origGetPool;
  notifMail.isMailConfigured = origMailCfg;
}

// POST rejects bad session IDs, non-YouTube video URLs, and missing documents; valid video submissions return 201.
test('material submissions POST validation and edge cases', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  mockPoolQueue([
    { recordset: [] },
    { recordset: [{ session_id: 10 }] },
    {
      recordset: [
        {
          submission_id: 55,
          title: 'Video YT',
          material_type: 'video',
          min_read_minutes: 2,
          status: 'pending_admin',
          created_at: new Date().toISOString(),
        },
      ],
    },
  ]);
  const router = require('../../src/routes/material-workflow');
  try {
    await withServer('/api/v1/materials', router, { sub: '300001', role: 'teacher' }, async (base, headers) => {
      const bad = await fetch(`${base}/sessions/abc/submissions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'A', type: 'text' }),
      });
      assert.equal(bad.status, 400);

      const noVid = await fetch(`${base}/sessions/10/submissions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'Vid', type: 'video', content: 'http://localhost/not-youtube' }),
      });
      assert.equal(noVid.status, 400);

      const noDoc = await fetch(`${base}/sessions/10/submissions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'Doc Title', type: 'pdf', content: '' }),
      });
      assert.equal(noDoc.status, 400);

      const notFound = await fetch(`${base}/sessions/10/submissions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: 'Valid Video',
          type: 'video',
          content: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        }),
      });
      assert.equal(notFound.status, 404);

      const ok = await fetch(`${base}/sessions/10/submissions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'Valid Video', type: 'video', content: 'https://youtu.be/dQw4w9WgXcQ' }),
      });
      assert.equal(ok.status, 201);
    });
  } finally {
    restoreMocks();
  }
});

// PUT blocks edits on locked submissions, requires valid video URLs or PDF content, and accepts text/video updates.
test('material submissions PUT handles locked/final 403 and edge cases', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  mockPoolQueue([
    {
      recordset: [
        { submission_id: 1, submitted_by: '300001', status: 'in_review', material_type: 'text', file_path: null },
      ],
    },
    {
      recordset: [
        {
          submission_id: 2,
          submitted_by: '300001',
          status: 'rejected',
          material_type: 'video',
          file_path: null,
          original_file_name: null,
        },
      ],
    },
    {
      recordset: [
        {
          submission_id: 3,
          submitted_by: '300001',
          status: 'rejected',
          material_type: 'pdf',
          file_path: null,
          original_file_name: null,
        },
      ],
    },
    {
      recordset: [
        {
          submission_id: 4,
          submitted_by: '300001',
          status: 'rejected',
          material_type: 'video',
          file_path: 'old.mp4',
          original_file_name: 'old.mp4',
        },
      ],
    },
    { recordset: [] },
    {
      recordset: [
        { submission_id: 4, title: 'Updated YT', material_type: 'video', min_read_minutes: 3, status: 'pending_admin' },
      ],
    },
  ]);
  const router = require('../../src/routes/material-workflow');
  try {
    await withServer('/api/v1/materials', router, { sub: '300001', role: 'teacher' }, async (base, headers) => {
      const locked = await fetch(`${base}/submissions/1`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ title: 'Updated', type: 'text', content: 'Valid content body' }),
      });
      assert.equal(locked.status, 403);

      const missVid = await fetch(`${base}/submissions/2`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ title: 'Updated Vid', type: 'video', content: 'not-url' }),
      });
      assert.equal(missVid.status, 400);

      const missPdf = await fetch(`${base}/submissions/3`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ title: 'Updated Pdf', type: 'pdf', content: '' }),
      });
      assert.equal(missPdf.status, 400);

      const updated = await fetch(`${base}/submissions/4`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          title: 'Updated YT',
          type: 'video',
          content: 'https://www.youtube.com/watch?v=abc12345',
        }),
      });
      assert.equal(updated.status, 200);
    });
  } finally {
    restoreMocks();
  }
});

// Grade summary returns 400 for invalid NPK, 404 for unknown course, and correct material counts for valid requests.
test('grades summary GET /:npk/:courseCode/materials & telemetry handles', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  studentAuth.getStudentManagementPool = () => ({
    async query(sqlText) {
      if (sqlText.includes('FROM student_accounts'))
        return [[{ npk: '400001', fullname: 'Dina', department: 'QA', position_name: 'Op' }]];
      if (sqlText.includes('course_quizzes q')) return [[{ course_code: 'DX-01', passing_score: 75 }]];
      if (sqlText.includes('total_points'))
        return [[{ quiz_id: 1, course_code: 'DX-01', q_count: 2, total_points: 90 }]];
      if (sqlText.includes('question_type <>')) return [[{ quiz_id: 1, question_id: 9 }]];
      if (sqlText.includes('question_scores'))
        return [
          [
            {
              npk: '400001',
              course_code: 'DX-01',
              quiz_id: 1,
              quiz_status: 'active',
              question_scores: '{}',
              score_released: 0,
            },
          ],
        ];
      if (sqlText.includes('total_attempts'))
        return [
          [
            {
              npk: '400001',
              course_code: 'DX-01',
              total_attempts: 1,
              released_attempts: 0,
              pending_release_attempts: 1,
              auto_submit_count: 1,
              max_violation_count: 2,
            },
          ],
        ];
      return [[]];
    },
    async execute(sqlText) {
      if (sqlText.includes('FROM course_enrollments e')) {
        return [
          [{ enrollment_id: 1, student_id: 10, course_id: 5, npk: '400001', course_code: 'DX-01', opened_at: null }],
        ];
      }
      return [
        [
          { session_id: 1, material_id: 11, progress_status: 'completed', opened_at: '2026-12-01T10:00:00Z' },
          { session_id: 1, material_id: 12, progress_status: 'in_progress', opened_at: '2026-12-01T09:00:00Z' },
          { session_id: 1, material_id: 13, progress_status: 'not_started', opened_at: null },
        ],
      ];
    },
  });
  mockPoolQueue([
    { recordset: [] },
    { recordset: [{ course_id: 5, course_code: 'DX-01', title: 'QA', category: 'Wajib' }] },
    { recordset: [{ enrollment_id: 1, student_npk: '400001', course_code: 'DX-01', course_title: 'QA' }] },
  ]);
  const gradesRouter = require('../../src/routes/grades');
  try {
    await withServer('/api/v1/grades', gradesRouter, { sub: '100001', role: 'admin' }, async (base, headers) => {
      const inv = await fetch(`${base}/!!/DX-01/materials`, { headers });
      assert.equal(inv.status, 400);

      const nf = await fetch(`${base}/400001/DX-99/materials`, { headers });
      assert.equal(nf.status, 404);

      const ok = await fetch(`${base}/400001/DX-01/materials`, { headers });
      assert.equal(ok.status, 200);
      const okJson = await ok.json();
      assert.equal(okJson.summary.totalMaterials, 3);
      assert.equal(okJson.summary.completedMaterials, 1);

      const list = await fetch(`${base}`, { headers });
      assert.equal(list.status, 200);
    });
  } finally {
    restoreMocks();
  }
});
