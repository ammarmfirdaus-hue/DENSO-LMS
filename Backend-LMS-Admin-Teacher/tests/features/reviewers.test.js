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
const reviewTransfer = require('../../src/services/review-transfer');
const enrollmentsSvc = require('../../src/services/course-enrollments');
const rolePermissions = require('../../src/services/role-permissions');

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
  const addr = server.address();
  const base = `http://127.0.0.1:${addr.port}${mountPath}`;
  const tok = makeToken(tokenPayload);
  const headers = { Authorization: `Bearer ${tok}`, Origin: env.FRONTEND_ORIGIN, 'Content-Type': 'application/json' };
  try {
    await fn(base, headers);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

// Verifies reviewers routes list, register, and edge cases.
test('reviewers routes list, register, and edge cases', async () => {
  const origReq = pool.request;
  const origTransfer = reviewTransfer.transferReviewerTasks;
  const origMail = reviewMail.sendReviewInvitation;

  let mode = 'ok';
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version'))
        return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
      if (mode === 'dup') {
        const e = new Error('dup');
        e.number = 2627;
        throw e;
      }
      if (s.includes("WHERE ea.role = 'reviewer'")) {
        return {
          recordset: [
            {
              employee_npk: '200001',
              fullname: 'Rev Satu',
              email: 'rev1@denso.co.id',
              role: 'reviewer',
              status: 'active',
              total_reviews: 2,
              active_reviews: 1,
            },
          ],
        };
      }
      if (s.includes('SELECT TOP 1 1 AS exists_pending')) {
        return { recordset: mode === 'pending_block' || mode === 'pending_transfer' ? [{ exists_pending: 1 }] : [] };
      }
      if (s.includes('UPDATE dbo.employee_accounts') || s.includes('DELETE FROM dbo.employee_accounts')) {
        return {
          recordset: mode === 'missing' ? [] : [{ employee_npk: '200001', fullname: 'Rev Updated', status: 'active' }],
        };
      }
      return { recordset: [] };
    },
  });
  reviewTransfer.transferReviewerTasks = async () => {
    if (mode === 'transfer_err') {
      const e = new Error('Target invalid');
      e.code = 'INVALID_TARGET';
      e.status = 400;
      throw e;
    }
    return { transferred: 2, targetReviewerNpk: '200002' };
  };
  reviewMail.sendReviewInvitation = async () => {};

  try {
    const reviewersRouter = require('../../src/routes/reviewers');
    await withRouter('/api/v1/reviewers', reviewersRouter, { sub: '100001', role: 'admin' }, async (base, headers) => {
      const list = await fetch(base, { headers });
      assert.equal(list.status, 200);
      assert.equal((await list.json()).reviewers.length, 1);

      // Validation fail
      assert.equal((await fetch(base, { method: 'POST', headers, body: JSON.stringify({ npk: '' }) })).status, 400);
      // Create valid reviewer
      assert.equal(
        (
          await fetch(base, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              npk: '200009',
              fullname: 'Rev Baru',
              email: 'rev9@denso.co.id',
              password: 'PasswordKuat123!',
            }),
          })
        ).status,
        201
      );

      // Duplicate 409
      mode = 'dup';
      assert.equal(
        (
          await fetch(base, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              npk: '200009',
              fullname: 'Rev Baru',
              email: 'rev9@denso.co.id',
              password: 'PasswordKuat123!',
            }),
          })
        ).status,
        409
      );

      // Update validation fail & pending block
      mode = 'pending_block';
      assert.equal((await fetch(`${base}/200001`, { method: 'PUT', headers, body: '{}' })).status, 400);
      assert.equal(
        (
          await fetch(`${base}/200001`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ fullname: 'Rev Satu', email: 'rev1@denso.co.id', status: 'inactive' }),
          })
        ).status,
        409
      );

      // Update with transfer & new password
      mode = 'pending_transfer';
      assert.equal(
        (
          await fetch(`${base}/200001`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({
              fullname: 'Rev Satu',
              email: 'rev1@denso.co.id',
              status: 'inactive',
              targetReviewerNpk: '200002',
              password: 'PasswordBaru123!',
            }),
          })
        ).status,
        200
      );

      // Missing reviewer 404
      mode = 'missing';
      assert.equal(
        (
          await fetch(`${base}/200099`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ fullname: 'Rev', email: 'rev@denso.co.id', status: 'active' }),
          })
        ).status,
        404
      );

      // Transfer endpoint + error path
      mode = 'ok';
      assert.equal(
        (await fetch(`${base}/200001/transfer-review-tasks`, { method: 'POST', headers, body: '{}' })).status,
        400
      );
      assert.equal(
        (
          await fetch(`${base}/200001/transfer-review-tasks`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ targetReviewerNpk: '200002' }),
          })
        ).status,
        200
      );
      mode = 'transfer_err';
      assert.equal(
        (
          await fetch(`${base}/200001/transfer-review-tasks`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ targetReviewerNpk: '200002' }),
          })
        ).status,
        400
      );

      // Delete pending block, delete with transfer, and missing 404
      mode = 'pending_block';
      assert.equal((await fetch(`${base}/200001`, { method: 'DELETE', headers })).status, 409);
      mode = 'pending_transfer';
      assert.equal((await fetch(`${base}/200001?targetReviewerNpk=200002`, { method: 'DELETE', headers })).status, 200);
      mode = 'missing';
      assert.equal((await fetch(`${base}/200099`, { method: 'DELETE', headers })).status, 404);
    });
  } finally {
    pool.request = origReq;
    reviewTransfer.transferReviewerTasks = origTransfer;
    reviewMail.sendReviewInvitation = origMail;
  }
});

// Verifies enrollments, roles, and edge cases.
test('enrollments, roles, and edge cases', async () => {
  const origReq = pool.request;
  const origListStudents = enrollmentsSvc.listActiveStudents;
  const origRec = enrollmentsSvc.createTeacherRecommendation;
  const origListReq = enrollmentsSvc.listEnrollmentRequests;
  const origDecide = enrollmentsSvc.decideEnrollmentRequest;
  const origAudience = enrollmentsSvc.enrollCourseAudience;
  const origProfile = rolePermissions.getRoleAccessProfile;
  const origSnapshot = rolePermissions.getRoleManagementSnapshot;
  const origLogs = rolePermissions.getRoleAuditLogs;
  const origUpdateRole = rolePermissions.updateRolePermissions;

  let courseExists = true;
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version'))
        return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
      if (s.includes('FROM dbo.courses'))
        return { recordset: courseExists ? [{ course_code: 'DX-01', title: 'Safety LOTO' }] : [] };
      return { recordset: [] };
    },
  });
  enrollmentsSvc.listActiveStudents = async () => [{ student_id: 1, employee_npk: '400001', fullname: 'Dina' }];
  enrollmentsSvc.createTeacherRecommendation = async () => 55;
  enrollmentsSvc.listEnrollmentRequests = async () => [{ request_id: 55, status: 'pending' }];
  enrollmentsSvc.decideEnrollmentRequest = async () => ({
    studentNpk: '400001',
    courseCode: 'DX-01',
    courseTitle: 'Safety LOTO',
  });
  enrollmentsSvc.enrollCourseAudience = async () => ({ enrolledCount: 1 });
  rolePermissions.getRoleAccessProfile = async () => ({
    role_key: 'admin',
    canAccessStaffPortal: true,
    permissions: ['roles.manage'],
  });
  rolePermissions.getRoleManagementSnapshot = async () => ({ roles: [], catalog: [], presets: {} });
  rolePermissions.getRoleAuditLogs = async () => [{ log_id: 1, role_key: 'teacher' }];
  rolePermissions.updateRolePermissions = async () => ({ diff: { added: [], removed: [] }, summary: 'Updated' });

  try {
    const enrollmentsRouter = require('../../src/routes/enrollments');
    await withRouter(
      '/api/v1/enrollments',
      enrollmentsRouter,
      { sub: '100001', role: 'admin' },
      async (base, headers) => {
        assert.equal((await fetch(`${base}/options`, { headers })).status, 200);
        assert.equal((await fetch(`${base}/requests?status=pending`, { headers })).status, 200);
        // Untrusted origin 403
        assert.equal(
          (
            await fetch(`${base}/recommendations`, {
              method: 'POST',
              headers: {
                Authorization: headers.Authorization,
                Origin: 'https://evil.test',
                'Content-Type': 'application/json',
              },
              body: '{}',
            })
          ).status,
          403
        );
        assert.equal((await fetch(`${base}/recommendations`, { method: 'POST', headers, body: '{}' })).status, 400);
        assert.equal(
          (
            await fetch(`${base}/recommendations`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ studentNpk: '400001', courseCode: 'DX-01', note: 'Ok' }),
            })
          ).status,
          201
        );
        courseExists = false;
        assert.equal(
          (
            await fetch(`${base}/recommendations`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ studentNpk: '400001', courseCode: 'NOPE' }),
            })
          ).status,
          404
        );
        courseExists = true;
        assert.equal(
          (
            await fetch(`${base}/55/decision`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ action: 'rejected', note: 'a' }),
            })
          ).status,
          400
        );
        assert.equal(
          (
            await fetch(`${base}/55/decision`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ action: 'approved' }),
            })
          ).status,
          200
        );
        assert.equal(
          (
            await fetch(`${base}/bulk`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ courseCode: 'DX-01', scope: 'all', studentNpks: [] }),
            })
          ).status,
          200
        );
      }
    );

    const rolesRouter = require('../../src/routes/roles');
    await withRouter('/api/v1/roles', rolesRouter, { sub: '100001', role: 'admin' }, async (base, headers) => {
      assert.equal((await fetch(`${base}/me`, { headers })).status, 200);
      assert.equal((await fetch(base, { headers })).status, 200);
      assert.equal((await fetch(`${base}/audit`, { headers })).status, 200);
      assert.equal((await fetch(`${base}/unknown`, { method: 'PUT', headers, body: '{}' })).status, 404);
      assert.equal(
        (
          await fetch(`${base}/teacher`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ displayName: 'x', canAccessStaffPortal: true, permissions: ['invalid.perm'] }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${base}/teacher`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({
              displayName: 'Teacher',
              description: 'Trainer',
              canAccessStaffPortal: true,
              permissions: ['courses.view'],
            }),
          })
        ).status,
        200
      );
    });
    await withRouter(
      '/api/v1/roles',
      rolesRouter,
      { sub: '200001', role: 'reviewer', scope: 'reviewer_portal' },
      async (base, headers) => {
        const revMe = await (await fetch(`${base}/me`, { headers })).json();
        assert.equal(revMe.role_key, 'reviewer');
      }
    );

    // Server Express app guards + 404 + bad URL
    const app = require('../../src/server');
    const server = await new Promise((resolve) => {
      const s = http.createServer(app);
      s.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
      const baseUrl = `http://127.0.0.1:${server.address().port}`;
      assert.equal((await fetch(`${baseUrl}/nonexistent-route`)).status, 404);
      assert.equal((await fetch(`${baseUrl}/health`)).status, 200);
      assert.equal((await fetch(`${baseUrl}/health?x=${'a'.repeat(4100)}`)).status, 400);
    } finally {
      await new Promise((r) => server.close(r));
    }
  } finally {
    pool.request = origReq;
    enrollmentsSvc.listActiveStudents = origListStudents;
    enrollmentsSvc.createTeacherRecommendation = origRec;
    enrollmentsSvc.listEnrollmentRequests = origListReq;
    enrollmentsSvc.decideEnrollmentRequest = origDecide;
    enrollmentsSvc.enrollCourseAudience = origAudience;
    rolePermissions.getRoleAccessProfile = origProfile;
    rolePermissions.getRoleManagementSnapshot = origSnapshot;
    rolePermissions.getRoleAuditLogs = origLogs;
    rolePermissions.updateRolePermissions = origUpdateRole;
  }
});
