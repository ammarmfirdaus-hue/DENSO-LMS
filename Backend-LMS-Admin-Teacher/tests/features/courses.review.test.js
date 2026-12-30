const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-only-jwt-secret-key-at-least-32-chars!!';
process.env.JWT_ISSUER = process.env.JWT_ISSUER || 'dls-admin-teacher-api';
process.env.JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'dls-admin-teacher-web';
process.env.FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173';

const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { pool } = require('../../src/config/database');
const reviewMail = require('../../src/services/mail/review-mail');
const studentAuth = require('../../src/services/student-auth');
const studentSync = require('../../src/services/student-sync');

function makeToken(payload = { sub: '100001', role: 'admin', name: 'Admin Test' }) {
  return jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
}

async function withRouter(mountPath, router, tokenPayload, fn) {
  const app = express();
  app.use(express.json());
  app.use(mountPath, router);
  app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: { message: err.message } }));
  const server = await new Promise((resolve) => {
    const s = http.createServer(app);
    s.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}${mountPath}`;
  const tok = makeToken(tokenPayload);
  const headers = { Authorization: `Bearer ${tok}`, Origin: env.FRONTEND_ORIGIN, 'Content-Type': 'application/json' };
  try {
    await fn(base, headers);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

// Verifies courses review, queries, and edge cases.
test('courses review, queries, and edge cases', async () => {
  const origReq = pool.request;
  const origValidate = reviewMail.validateEmailDeliverability;
  const origSendInvite = reviewMail.sendReviewInvitation;
  const origSyncNow = studentSync.syncStudentNow;
  const origStuPool = studentAuth.getStudentManagementPool;

  const currentUser = { employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 };
  let pretestCnt = 1;
  let reviewStatus = 'pending_review';
  let affectedRows = 1;

  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version')) return { recordset: [currentUser] };
      if (s.includes('SELECT course_code FROM dbo.courses')) {
        return { recordset: [{ course_code: 'DX-CRS-001' }, { course_code: 'DX-CRS-002' }] };
      }
      if (s.includes('COUNT(*) AS cnt FROM dbo.course_sessions')) return { recordset: [{ cnt: pretestCnt }] };
      if (s.includes('SELECT COUNT(*) AS total')) return { recordset: [{ total: 1 }] };
      if (s.includes("role='reviewer'"))
        return { recordset: [{ employee_npk: '200001', fullname: 'Rev Satu', email: 'rev@denso.co.id' }] };
      if (s.includes('FROM dbo.courses')) {
        return {
          recordset: [
            {
              course_id: 10,
              course_code: 'DX-CRS-001',
              title: 'Safety LOTO',
              status: 'active',
              review_status: reviewStatus,
              created_by: '100001',
              assigned_trainer_npk: '300001',
              created_by_name: 'Admin',
              assigned_trainer_name: 'Teacher',
              reviewer_npk: '200001',
              reviewer_name: 'Rev Satu',
              updated_at: new Date(),
            },
          ],
        };
      }
      if (s.includes('FROM dbo.course_sessions') && !s.includes('COUNT')) {
        return {
          recordset: [
            {
              session_id: 1,
              course_id: 10,
              title: 'Pretest',
              session_category: 'pretest',
              status: 'active',
              sort_order: 1,
            },
            {
              session_id: 2,
              course_id: 10,
              title: 'Modul 1',
              session_category: 'modul',
              status: 'active',
              sort_order: 2,
            },
            {
              session_id: 3,
              course_id: 10,
              title: 'Posttest',
              session_category: 'posttest',
              status: 'active',
              sort_order: 3,
            },
          ],
        };
      }
      if (s.includes('FROM dbo.course_materials') || s.includes('FROM dbo.material_submissions')) {
        return { recordset: [{ material_id: 5, submission_id: 5, session_id: 2, title: 'Slide', status: 'approved' }] };
      }
      if (s.includes('FROM dbo.course_review_links'))
        return { recordset: [{ link_id: 7, email_delivery_status: 'accepted' }] };
      if (s.includes('INSERT INTO dbo.course_sessions'))
        return {
          recordset: [{ session_id: 99, title: 'Baru', session_category: 'modul', status: 'active', sort_order: 4 }],
        };
      if (s.includes('SELECT @@ROWCOUNT AS affected')) return { recordset: [{ affected: affectedRows }] };
      if (s.includes('INSERT INTO dbo.course_review_links')) return { recordset: [{ link_id: 8 }] };
      return { recordset: [] };
    },
  });
  reviewMail.validateEmailDeliverability = async (email) => ({
    deliverable: true,
    recipient: email,
    checks: { mxHosts: ['mx1.denso.co.id'] },
  });
  reviewMail.sendReviewInvitation = async () => ({
    delivered: true,
    status: 'accepted',
    messageId: '<m1>',
    smtpResponse: '250 OK',
    checks: { mxHosts: ['mx1.denso.co.id'] },
  });
  studentSync.syncStudentNow = async () => true;
  studentAuth.getStudentManagementPool = () => ({
    async query() {
      return [[]];
    },
    async execute() {
      return [[]];
    },
  });

  try {
    const coursesRouter = require('../../src/routes/courses');
    await withRouter('/api/v1/courses', coursesRouter, { sub: '100001', role: 'admin' }, async (base, headers) => {
      const nextCode = await (await fetch(`${base}/next-code`, { headers })).json();
      assert.equal(nextCode.code, 'DX-CRS-003');
      assert.equal((await fetch(`${base}/reviewer/queue`, { headers })).status, 200);
      assert.equal((await fetch(base, { headers })).status, 200);
      assert.equal((await fetch(`${base}/10/review-overview`, { headers })).status, 200);

      assert.equal((await fetch(`${base}/verify-reviewer-email`, { method: 'POST', headers, body: '{}' })).status, 400);
      assert.equal(
        (
          await fetch(`${base}/verify-reviewer-email`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ email: 'rev@denso.co.id' }),
          })
        ).status,
        200
      );

      // Duplicate pretest conflict 409 + module session create 201 (when draft)
      reviewStatus = 'draft';
      pretestCnt = 1;
      assert.equal(
        (
          await fetch(`${base}/10/sessions`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ title: 'Pretest 2', sessionCategory: 'pretest' }),
          })
        ).status,
        409
      );
      assert.equal(
        (
          await fetch(`${base}/10/sessions`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ title: 'Modul Baru', sessionCategory: 'modul' }),
          })
        ).status,
        201
      );
      assert.equal((await fetch(`${base}/sessions/2`, { method: 'PUT', headers, body: '{}' })).status, 400);
      assert.equal(
        (
          await fetch(`${base}/sessions/2`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ title: 'Modul Renamed', status: 'active' }),
          })
        ).status,
        200
      );
      reviewStatus = 'pending_review';

      // Review decision approved + conflict 409
      assert.equal(
        (
          await fetch(`${base}/10/review-decision`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ decision: 'rejected', comment: 'x' }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${base}/10/review-decision`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ decision: 'approved', comment: 'LGTM' }),
          })
        ).status,
        200
      );
      affectedRows = 0;
      assert.equal(
        (
          await fetch(`${base}/10/review-decision`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ decision: 'approved', comment: 'Again' }),
          })
        ).status,
        409
      );
    });
  } finally {
    pool.request = origReq;
    reviewMail.validateEmailDeliverability = origValidate;
    reviewMail.sendReviewInvitation = origSendInvite;
    studentSync.syncStudentNow = origSyncNow;
    studentAuth.getStudentManagementPool = origStuPool;
  }
});
