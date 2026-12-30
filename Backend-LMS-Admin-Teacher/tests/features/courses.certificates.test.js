const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
const http = require('node:http');
const mysql = require('mysql2/promise');
const express = require('express');

let mysqlHandler = async (_q, _p) => [[]];
const mockConn = {
  async beginTransaction() {},
  async execute(q, p) {
    return mysqlHandler(q, p);
  },
  async query(q, p) {
    return mysqlHandler(q, p);
  },
  async commit() {},
  async rollback() {},
  release() {},
};
const mockPool = {
  async execute(q, p) {
    return mysqlHandler(q, p);
  },
  async query(q, p) {
    return mysqlHandler(q, p);
  },
  async getConnection() {
    return mockConn;
  },
  async end() {},
};

process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-only-jwt-secret-key-at-least-32-chars!!';
process.env.JWT_ISSUER = process.env.JWT_ISSUER || 'dls-admin-teacher-api';
process.env.JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'dls-admin-teacher-web';
process.env.FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173';

const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { pool } = require('../../src/config/database');
const studentSync = require('../../src/services/student-sync');
const studentAuth = require('../../src/services/student-auth');
const quizStore = require('../../src/services/quiz-store');
const reviewMail = require('../../src/services/mail/review-mail');

function makeToken(payload = { sub: '100001', role: 'admin', name: 'Admin' }) {
  return jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
}

// Verifies courses queries, review workflow, and edge cases.
test('courses queries, review workflow, and edge cases', async () => {
  const origReq = pool.request;
  const origSyncNow = studentSync.syncStudentNow;
  const origSendInv = reviewMail.sendReviewInvitation;
  const origVerifyDeliv = reviewMail.validateEmailDeliverability;
  const origActive = studentAuth.isStudentSessionActive;

  env.STUDENT_AUTH_ENABLED = 'true';
  await studentAuth.closeStudentAuthPool().catch(() => {});
  await quizStore.closeQuizStore().catch(() => {});
  const spyPool = jest.spyOn(mysql, 'createPool').mockReturnValue(mockPool);
  const spyConn = jest.spyOn(mysql, 'createConnection').mockResolvedValue(mockConn);

  let courseReviewStatus = 'draft';
  const certStatus = 'issued';

  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version'))
        return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
      if (s.includes('role_permissions')) return { recordset: [] };
      if (s.includes('SELECT course_code FROM dbo.courses')) return { recordset: [{ course_code: 'DX-CRS-005' }] };
      if (s.includes('SELECT 1 AS allowed FROM dbo.courses')) return { recordset: [{ allowed: 1 }] };
      if (s.includes("role='reviewer'") && s.includes("status='active'")) {
        return { recordset: [{ employee_npk: '200001', fullname: 'Rev Satu', email: 'rev@denso.co.id' }] };
      }
      if (s.includes('FROM dbo.course_sessions s'))
        return {
          recordset: [
            {
              session_id: 1,
              title: 'Sesi 1',
              session_category: 'modul',
              sort_order: 1,
              status: 'active',
              material_count: 1,
            },
          ],
        };
      if (s.includes('FROM dbo.course_target_students')) return { recordset: [{ student_npk: '400001' }] };
      if (s.includes('INSERT INTO dbo.course_review_links')) return { recordset: [{ link_id: 12 }] };
      if (s.includes('SELECT @@ROWCOUNT AS affected')) return { recordset: [{ affected: 1 }] };
      if (s.includes('FROM dbo.courses')) {
        return {
          recordset: [
            {
              course_id: 10,
              course_code: 'DX-K3-001',
              title: 'K3 LOTO',
              description: 'Desc',
              category: 'Wajib',
              enrollment_scope: 'specific',
              review_status: courseReviewStatus,
              reviewer_npk: '200001',
              status: 'active',
              assigned_trainer_npk: '300001',
              created_by: '300001',
            },
          ],
        };
      }
      if (s.includes('FROM dbo.student_certificates')) {
        return {
          recordset: [
            {
              certificate_id: 77,
              certificate_number: 'CERT-2026-077',
              student_npk: '400001',
              student_name: 'Dina',
              course_code: 'DX-K3-001',
              course_title: 'K3 LOTO',
              status: certStatus,
              issued_at: new Date().toISOString(),
            },
          ],
        };
      }
      return { recordset: [{ ok: 1, cnt: 1, total: 1 }] };
    },
  });

  mysqlHandler = async (q) => {
    const s = String(q);
    if (s.includes('FROM course_enrollments e')) {
      return [
        [
          {
            student_id: 1,
            npk: '400001',
            fullname: 'Dina',
            email: 'dina@denso.co.id',
            department: 'IT',
            position_name: 'Operator',
            enrollment_status: 'completed',
            progress: 100,
            quiz_score: 90,
            total_materials: 2,
            completed_materials: 2,
            total_quizzes: 1,
            attempted_quizzes: 1,
            released_quizzes: 1,
            avg_released_score: 90,
          },
        ],
      ];
    }
    if (s.includes('FROM course_quizzes q')) {
      return [
        [
          {
            quiz_id: 301,
            session_id: 0,
            quiz_type: 'post_test',
            title: 'PT',
            passing_score: 75,
            max_tab_violations: 3,
            status: 'published',
          },
        ],
      ];
    }
    if (s.includes('FROM course_quiz_questions'))
      return [
        [{ question_id: 1, question_type: 'pg', text: 'Q1', options: '["A","B"]', correct_option: 0, points: 100 }],
      ];
    return [[{ cnt: 1, ok: 1 }]];
  };

  studentSync.syncStudentNow = async () => true;
  studentAuth.isStudentSessionActive = async () => true;
  reviewMail.sendReviewInvitation = async () => ({
    delivered: true,
    status: 'sent',
    messageId: 'm1',
    smtpResponse: '250',
    error: null,
    checks: { mxHosts: [] },
  });
  reviewMail.validateEmailDeliverability = async () => ({ deliverable: true, syntaxValid: true });

  try {
    const app = express();
    app.use(express.json());
    const coursesRouter = require('../../src/routes/courses');
    app.use('/api/v1/courses', coursesRouter);
    app.use('/api/v1/certificates', require('../../src/routes/certificates'));
    app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: { message: err.message } }));

    const srv = await new Promise((resolve) => {
      const s = http.createServer(app);
      s.listen(0, '127.0.0.1', () => resolve(s));
    });
    const base = `http://127.0.0.1:${srv.address().port}/api/v1`;
    const admH = {
      Authorization: `Bearer ${makeToken({ sub: '100001', role: 'admin' })}`,
      Origin: env.FRONTEND_ORIGIN,
      'Content-Type': 'application/json',
    };
    const revH = {
      Authorization: `Bearer ${makeToken({ sub: '200001', role: 'reviewer' })}`,
      Origin: env.FRONTEND_ORIGIN,
      'Content-Type': 'application/json',
    };

    try {
      // Courses query routes
      assert.equal((await fetch(`${base}/courses/next-code`, { headers: admH })).status, 200);
      assert.equal((await fetch(`${base}/courses/reviewer/queue`, { headers: revH })).status, 200);
      assert.equal((await fetch(`${base}/courses`, { headers: admH })).status, 200);
      assert.equal((await fetch(`${base}/courses/10/sessions`, { headers: admH })).status, 200);
      assert.equal((await fetch(`${base}/courses/10/detail`, { headers: admH })).status, 200);
      assert.equal((await fetch(`${base}/courses/10/participants`, { headers: admH })).status, 200);
      assert.equal((await fetch(`${base}/courses/10/review-overview`, { headers: revH })).status, 200);

      // Review lifecycle: verify-reviewer-email -> submit-review -> send-to-reviewer -> review-decision -> request-revision -> publish -> unpublish
      assert.equal(
        (
          await fetch(`${base}/courses/verify-reviewer-email`, {
            method: 'POST',
            headers: admH,
            body: JSON.stringify({ email: 'rev@denso.co.id' }),
          })
        ).status,
        200
      );
      assert.equal(
        (
          await fetch(`${base}/courses/10/request-revision`, {
            method: 'POST',
            headers: admH,
            body: JSON.stringify({ comment: 'Perlu tambahan foto APD' }),
          })
        ).status,
        200
      );
      assert.equal(
        (
          await fetch(`${base}/courses/10/review-decision`, {
            method: 'POST',
            headers: revH,
            body: JSON.stringify({ decision: 'rejected', comment: '' }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${base}/courses/10/review-decision`, {
            method: 'POST',
            headers: revH,
            body: JSON.stringify({ decision: 'approved', comment: 'Mantap' }),
          })
        ).status,
        200
      );
      courseReviewStatus = 'published';
      assert.equal(
        (
          await fetch(`${base}/courses/10/unpublish`, {
            method: 'POST',
            headers: admH,
            body: JSON.stringify({ reason: 'Update soal' }),
          })
        ).status,
        200
      );
      courseReviewStatus = 'draft';
      assert.equal(
        (await fetch(`${base}/courses/10/unpublish`, { method: 'POST', headers: admH, body: JSON.stringify({}) }))
          .status,
        200
      );

      // Certificates listing + missing PDF 404
      assert.equal((await fetch(`${base}/certificates`, { headers: admH })).status, 200);
      assert.equal((await fetch(`${base}/certificates/77/file`, { headers: admH })).status, 404);
    } finally {
      await new Promise((r) => srv.close(r));
    }

    // Exercise src/server.js top-level Express app directly
    const rootApp = require('../../src/server');
    const rootSrv = await new Promise((resolve) => {
      const s = http.createServer(rootApp);
      s.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const rBase = `http://127.0.0.1:${rootSrv.address().port}`;
      assert.equal((await fetch(`${rBase}/api/v1/does-not-exist`)).status, 404);
      const badJsonRes = await fetch(`${rBase}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid-json',
      });
      assert.equal(badJsonRes.status, 400);
    } finally {
      await new Promise((r) => rootSrv.close(r));
    }
  } finally {
    spyPool.mockRestore();
    spyConn.mockRestore();
    await studentAuth.closeStudentAuthPool().catch(() => {});
    await quizStore.closeQuizStore().catch(() => {});
    pool.request = origReq;
    studentSync.syncStudentNow = origSyncNow;
    reviewMail.sendReviewInvitation = origSendInv;
    reviewMail.validateEmailDeliverability = origVerifyDeliv;
    studentAuth.isStudentSessionActive = origActive;
  }
});
