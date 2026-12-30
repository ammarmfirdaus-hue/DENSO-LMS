// Student-auth grades tests: summary enrichment, direct grade updates, release validation, and bulk release.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const { sql, pool } = require('../../src/config/database');
const studentAuth = require('../../src/services/student-auth');
const env = require('../../src/config/env');
const { issueToken } = require('../../src/services/auth');
const gradesRouter = require('../../src/routes/grades');
const SAMPLE_ISO_TS = '2026-12-20T10:00:00Z';

async function withServer(user, fn) {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/grades', gradesRouter);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1/grades`;
  const token = issueToken({ sub: user.sub, role: user.role, name: user.name || 'Admin', sessionVersion: 1 });
  const headers = {
    Authorization: `Bearer ${token}`,
    Origin: env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173',
    'Content-Type': 'application/json',
  };
  try {
    return await fn(baseUrl, headers);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

// Summary route enriches student data, accepts valid PATCH scores, deletes, notifies, and 404s when no row is affected.
test('grades summary routes cover telemetry enrichment and edge cases', async () => {
  const origReq = pool.request;
  const origTx = sql.Transaction;
  const origSqlReq = sql.Request;
  const origGetPool = studentAuth.getStudentManagementPool;
  const origGetRecipient = studentAuth.getActiveStudentRecipient;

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
      return { recordset: [{ notification_id: 901 }] };
    }
  };

  studentAuth.getStudentManagementPool = () => ({
    async query(sqlText) {
      if (sqlText.includes('FROM student_accounts')) {
        return [
          [
            {
              npk: '400001',
              fullname: 'Dina Rahmawati',
              department: 'Produksi',
              position_name: 'Operator',
              avatar_path: '/a.webp',
            },
          ],
        ];
      }
      if (sqlText.includes('SELECT c.course_code,q.passing_score')) {
        return [[{ course_code: 'DX-01', passing_score: 75 }]];
      }
      if (sqlText.includes('AS q_count')) {
        return [[{ quiz_id: 1, course_code: 'DX-01', q_count: 2, total_points: 90 }]];
      }
      if (sqlText.includes("question_type <> 'pg'")) {
        return [[{ quiz_id: 1, question_id: 10 }]];
      }
      if (sqlText.includes('a.question_scores')) {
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
      }
      if (sqlText.includes('AS total_attempts')) {
        return [
          [
            {
              npk: '400001',
              course_code: 'DX-01',
              total_attempts: 1,
              released_attempts: 0,
              pending_release_attempts: 1,
              auto_submit_count: 0,
              max_violation_count: 1,
              total_correct_answers: 1,
              total_attempt_questions: 2,
              avg_released_score: null,
              avg_raw_score: 80,
              latest_submitted_at: SAMPLE_ISO_TS,
            },
          ],
        ];
      }
      return [
        [
          {
            npk: '400001',
            course_code: 'DX-01',
            opened_at: '2026-12-19T10:00:00Z',
            enrolled_at: '2026-12-18T10:00:00Z',
            completed_at: null,
            enrollment_updated_at: SAMPLE_ISO_TS,
            first_material_opened_at: '2026-12-19T10:00:00Z',
            latest_material_progress_at: '2026-12-20T09:00:00Z',
          },
        ],
      ];
    },
    async execute(sqlText) {
      if (sqlText.includes('FROM course_enrollments e')) {
        return [
          [
            {
              enrollment_id: 1,
              student_id: 1,
              course_id: 1,
              progress: 100,
              enrollment_status: 'completed',
              opened_at: null,
              enrolled_at: '2026-12-18T10:00:00Z',
              completed_at: SAMPLE_ISO_TS,
              score: 85,
              quiz_score: 85,
              npk: '400001',
              fullname: 'Dina',
              course_code: 'DX-01',
              course_title: 'LOTO',
            },
          ],
        ];
      }
      if (sqlText.includes('FROM course_sessions cs')) {
        return [
          [
            { session_id: 1, material_id: 1, progress_status: 'completed', opened_at: '2026-12-19T08:00:00Z' },
            { session_id: 1, material_id: 2, progress_status: 'in_progress', opened_at: '2026-12-19T09:00:00Z' },
          ],
        ];
      }
      return [[]];
    },
  });

  studentAuth.getActiveStudentRecipient = async (npk) =>
    npk === '400001' ? { npk, fullname: 'Dina', email: 'd@d.co' } : null;

  let affected = 1;
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('SELECT TOP 500 p.student_npk')) {
        return {
          recordset: [
            {
              student_npk: '400001',
              course_code: 'DX-01',
              course_title: 'LOTO',
              category: 'Wajib',
              teacher_npk: '300001',
              teacher_name: 'Raka',
              progress: 100,
              enrollment_status: 'completed',
              score: 80,
              quiz_score: 80,
              grade_feedback: 'OK',
              graded_by: '100001',
              graded_at: SAMPLE_ISO_TS,
              source_updated_at: SAMPLE_ISO_TS,
            },
          ],
        };
      }
      if (q.includes('SELECT @@ROWCOUNT AS affected')) return { recordset: [{ affected }] };
      if (q.includes('FROM dbo.student_progress_snapshots p') && q.includes('SELECT TOP 1')) {
        return { recordset: affected ? [{ score: 80, course_title: 'LOTO' }] : [] };
      }
      if (q.includes('SELECT TOP 1 c.course_id'))
        return { recordset: [{ course_id: 1, course_code: 'DX-01', title: 'LOTO' }] };
      return { recordset: [] };
    },
  });

  try {
    await withServer({ sub: '100001', role: 'admin' }, async (baseUrl, headers) => {
      let r = await fetch(`${baseUrl}?npk=400001&course=DX-01&category=Wajib`, { headers });
      assert.equal(r.status, 200);
      const body = await r.json();
      assert.equal(body.grades[0].student_name, 'Dina Rahmawati');

      r = await fetch(`${baseUrl}/400001/DX-01`, { method: 'PATCH', headers, body: JSON.stringify({ score: 200 }) });
      assert.equal(r.status, 400);
      r = await fetch(`${baseUrl}/400001/DX-01`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ score: 88, feedback: 'Bagus' }),
      });
      assert.equal(r.status, 200);

      r = await fetch(`${baseUrl}/400001/DX-01`, { method: 'DELETE', headers });
      assert.equal(r.status, 200);

      r = await fetch(`${baseUrl}/400999/DX-01/notify`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'Nilai', message: 'Sudah rilis', sendEmail: false }),
      });
      assert.equal(r.status, 404);
      r = await fetch(`${baseUrl}/400001/DX-01/notify`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'Nilai', message: 'Sudah rilis', sendEmail: false }),
      });
      assert.equal(r.status, 201);

      r = await fetch(`${baseUrl}/400001/DX-01/materials`, { headers });
      assert.equal(r.status, 200);
      const mats = await r.json();
      assert.equal(mats.summary.totalMaterials, 2);

      affected = 0;
      r = await fetch(`${baseUrl}/400001/DX-01`, { method: 'DELETE', headers });
      assert.equal(r.status, 404);
    });
  } finally {
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentAuth.getStudentManagementPool = origGetPool;
    studentAuth.getActiveStudentRecipient = origGetRecipient;
  }
});

// Release validates weights and manual questions; per-attempt grading and bulk-release honor forceResend and state conflicts.
test('grades release, per-attempt grading, and edge cases', async () => {
  const origReq = pool.request;
  const origGetPool = studentAuth.getStudentManagementPool;

  let quizPoints = 90;
  const manualType = 'essay';
  let qScores = '{}';
  let scoreReleased = 0;

  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('FROM dbo.courses c') && q.includes("c.status='active'")) {
        return { recordset: [{ course_id: 1, course_code: 'DX-01', title: 'Safety LOTO' }] };
      }
      if (q.includes('FROM dbo.courses c') && q.includes('SELECT TOP 1')) {
        return { recordset: [{ course_id: 1, course_code: 'DX-01', title: 'Safety LOTO' }] };
      }
      return { recordset: [] };
    },
  });

  studentAuth.getStudentManagementPool = () => ({
    async execute(sqlText) {
      if (sqlText.includes('FROM course_quiz_attempts a') && !sqlText.includes('LIMIT 1')) {
        return [
          [
            {
              attempt_id: 55,
              quiz_id: 10,
              student_id: 1,
              score: 85,
              grader_feedback: 'OK',
              question_scores: qScores,
              score_released: scoreReleased,
              student_npk: '400001',
              student_name: 'Dina',
              course_code: 'DX-01',
              course_id: 1,
              quiz_type: 'post_test',
              session_id: 0,
              quiz_title: 'Post Test',
              passing_score: 75,
              session_category: 'post_test',
            },
          ],
        ];
      }
      if (sqlText.includes('COUNT(qq.question_id) AS q_count')) {
        return [[{ quiz_id: 10, course_code: 'DX-01', quiz_title: 'Post Test', q_count: 1, total_points: quizPoints }]];
      }
      if (sqlText.includes("question_type <> 'pg'")) {
        return manualType === 'essay' ? [[{ quiz_id: 10, question_id: 2 }]] : [[]];
      }
      if (sqlText.includes('SELECT quiz_id, question_id, question_type, points')) {
        return [[{ quiz_id: 10, question_id: 2, question_type: manualType, points: quizPoints }]];
      }
      if (sqlText.includes('FROM course_quiz_attempts a') && sqlText.includes('LIMIT 1')) {
        return [
          [
            {
              attempt_id: 55,
              quiz_id: 10,
              student_id: 1,
              score_released: scoreReleased,
              course_id: 1,
              quiz_type: 'post_test',
              session_id: 0,
              quiz_title: 'Post Test',
              passing_score: 75,
            },
          ],
        ];
      }
      if (sqlText.includes('FROM student_accounts')) {
        return [[{ student_id: 1, employee_npk: '400001', fullname: 'Dina' }]];
      }
      if (sqlText.includes('SELECT question_id, points FROM course_quiz_questions')) {
        return [[{ question_id: 2, points: 100 }]];
      }
      return [[]];
    },
  });

  try {
    await withServer({ sub: '100001', role: 'admin' }, async (baseUrl, headers) => {
      let r = await fetch(`${baseUrl}/release`, { method: 'POST', headers, body: JSON.stringify({}) });
      assert.equal(r.status, 400);

      r = await fetch(`${baseUrl}/release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ courseCode: 'DX-99', mode: 'all' }),
      });
      assert.equal(r.status, 404);

      r = await fetch(`${baseUrl}/release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ courseCode: 'DX-01', mode: 'all' }),
      });
      assert.equal(r.status, 422);

      quizPoints = 100;
      r = await fetch(`${baseUrl}/release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ courseCode: 'DX-01', mode: 'all' }),
      });
      assert.equal(r.status, 422);

      qScores = JSON.stringify({ 2: 85 });
      r = await fetch(`${baseUrl}/release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ courseCode: 'DX-01', mode: 'selected', studentNpks: ['400001'] }),
      });
      assert.equal(r.status, 200);

      scoreReleased = 1;
      r = await fetch(`${baseUrl}/release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ courseCode: 'DX-01', mode: 'all' }),
      });
      assert.equal(r.status, 409);

      r = await fetch(`${baseUrl}/release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ courseScope: 'all_courses', mode: 'all', forceResend: true }),
      });
      assert.equal(r.status, 200);

      r = await fetch(`${baseUrl}/400001/DX-01/quiz-attempts/55`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ score: 90, questionResults: { 2: true }, feedback: 'Mantap', releaseScore: true }),
      });
      assert.equal(r.status, 200);

      r = await fetch(`${baseUrl}/400001/bulk-release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ attemptIds: [55], feedback: 'Rilis semua', forceResend: true }),
      });
      assert.equal(r.status, 200);

      scoreReleased = 1;
      r = await fetch(`${baseUrl}/400001/bulk-release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ attemptIds: [55], forceResend: false }),
      });
      assert.equal(r.status, 409);

      r = await fetch(`${baseUrl}/400001/DX-01/quiz-answers?attemptId=55`, { headers });
      assert.ok([200, 404].includes(r.status));
      r = await fetch(`${baseUrl}/400001/all-quiz-attempts`, { headers });
      assert.ok([200, 404].includes(r.status));
    });

    await withServer({ sub: '300001', role: 'teacher' }, async (baseUrl, headers) => {
      assert.ok([200, 404].includes((await fetch(`${baseUrl}/400001/all-quiz-attempts`, { headers })).status));
      const r = await fetch(`${baseUrl}/release`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ courseCode: 'DX-01', mode: 'all', forceResend: true }),
      });
      assert.ok([200, 403, 409].includes(r.status));
    });
  } finally {
    pool.request = origReq;
    studentAuth.getStudentManagementPool = origGetPool;
  }
});
