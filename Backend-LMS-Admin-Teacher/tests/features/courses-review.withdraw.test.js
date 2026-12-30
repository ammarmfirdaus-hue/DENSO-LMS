const { test, describe, expect } = require('@jest/globals');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-only-jwt-secret-key-at-least-32-chars!!';
process.env.JWT_ISSUER = process.env.JWT_ISSUER || 'dls-admin-teacher-api';
process.env.JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'dls-admin-teacher-web';
process.env.FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173';

const env = require('../../src/config/env');
const { pool } = require('../../src/config/database');
const reviewMail = require('../../src/services/mail/review-mail');
const studentAuth = require('../../src/services/student-auth');
const studentSync = require('../../src/services/student-sync');
const helpers = require('../../src/routes/courses/helpers');
const { errorHandler } = require('../../src/middleware/errors');

jest.mock('../../src/routes/courses/helpers', () => {
  const actual = jest.requireActual('../../src/routes/courses/helpers');
  return {
    ...actual,
    courseAccess: jest.fn(async (id, user) => !(user.role === 'teacher' && Number(id) === 99)),
    getActiveLearnersForCourse: jest.fn(async (code) =>
      code === 'DX-EMPTY' ? { count: 0, npks: [] } : { count: 2, npks: ['400001', '400002'] }
    ),
    validateCourseContentCompleteness: jest.fn(async (courseId) =>
      Number(courseId) === 20
        ? { ok: false, message: 'Pretest belum lengkap.', missing: ['pretest'] }
        : { ok: true, missing: [] }
    ),
  };
});

jest.mock('../../src/services/course-enrollments', () => ({
  enrollCourseAudience: jest.fn(async () => ({ enrolled: 2 })),
}));

jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => true),
}));

jest.mock('../../src/services/mail/review-mail', () => ({
  validateEmailDeliverability: jest.fn(async (email) => ({ deliverable: true, email })),
  sendReviewInvitation: jest.fn(async () => ({ delivered: true, status: 'accepted' })),
}));

jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: jest.fn(),
}));

const coursesRouter = require('../../src/routes/courses');

function makeToken(payload = { sub: '100001', role: 'admin', name: 'Admin Test' }) {
  return jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
}

async function withReviewApp(fn) {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/courses', coursesRouter);
  app.use(errorHandler);
  const server = await new Promise((resolve) => {
    const s = http.createServer(app);
    s.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api/v1/courses`;
  try {
    await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe('courses/review routes', () => {
  // Withdraws pending_review, pending_admin, and edge cases.
  test('withdraws pending_review, pending_admin, and edge cases', async () => {
    const origReq = pool.request;
    const origStuPool = studentAuth.getStudentManagementPool;
    const origSync = studentSync.syncStudentNow;

    let courseRow = {
      course_id: 10,
      course_code: 'DX-CRS-010',
      title: 'Safety LOTO',
      review_status: 'pending_review',
      status: 'active',
    };
    const queries = [];
    const studentUpdates = [];

    pool.request = () => ({
      input() {
        return this;
      },
      async query(sqlText) {
        const q = String(sqlText);
        queries.push(q);
        if (q.includes('session_version')) {
          return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
        }
        if (q.includes('FROM dbo.courses WHERE course_id=@id')) {
          return { recordset: courseRow ? [courseRow] : [] };
        }
        return { recordset: [] };
      },
    });
    studentAuth.getStudentManagementPool.mockReturnValue({
      async execute(sqlText, params) {
        studentUpdates.push({ sqlText, params });
        return [{ affectedRows: 1 }];
      },
    });
    studentSync.syncStudentNow = async () => true;

    try {
      await withReviewApp(async (base) => {
        const headers = {
          Authorization: `Bearer ${makeToken()}`,
          Origin: env.FRONTEND_ORIGIN,
          'Content-Type': 'application/json',
        };

        const pendingRes = await fetch(`${base}/10/unpublish`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ reason: 'Perlu revisi soal' }),
        });
        expect(pendingRes.status).toBe(200);
        expect(await pendingRes.json()).toMatchObject({
          unpublished: true,
          review_status: 'draft',
          course_code: 'DX-CRS-010',
          active_students_affected: 2,
          synced: true,
        });
        expect(queries.some((q) => q.includes("review_status='draft'"))).toBe(true);
        expect(studentUpdates).toHaveLength(1);

        courseRow = { course_id: 11, course_code: 'DX-EMPTY', title: '5S', review_status: 'pending_admin' };
        const adminWaitRes = await fetch(`${base}/11/unpublish`, {
          method: 'POST',
          headers,
          body: JSON.stringify({}),
        });
        expect(adminWaitRes.status).toBe(200);
        expect(await adminWaitRes.json()).toMatchObject({
          unpublished: true,
          review_status: 'draft',
          active_students_affected: 0,
        });

        courseRow = { course_id: 12, course_code: 'DX-CRS-012', title: 'Hydraulics', review_status: 'published' };
        const pubRes = await fetch(`${base}/12/unpublish`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ reason: 'Update video' }),
        });
        expect(pubRes.status).toBe(200);
        expect((await pubRes.json()).active_students_affected).toBe(2);

        courseRow = { course_id: 13, course_code: 'DX-DRAFT', title: 'Draft Only', review_status: 'draft' };
        const draftRes = await fetch(`${base}/13/unpublish`, { method: 'POST', headers, body: '{}' });
        expect(draftRes.status).toBe(200);
        expect(await draftRes.json()).toMatchObject({ unpublished: true, alreadyDraft: true, review_status: 'draft' });

        expect((await fetch(`${base}/bad-id/unpublish`, { method: 'POST', headers, body: '{}' })).status).toBe(400);

        courseRow = null;
        expect((await fetch(`${base}/10/unpublish`, { method: 'POST', headers, body: '{}' })).status).toBe(404);
      });
    } finally {
      pool.request = origReq;
      studentAuth.getStudentManagementPool = origStuPool;
      studentSync.syncStudentNow = origSync;
      expect(helpers.getActiveLearnersForCourse).toHaveBeenCalled();
    }
  });

  // covers verify-reviewer-email, request-revision, and edge cases.
  test('covers verify-reviewer-email, request-revision, and edge cases', async () => {
    const origReq = pool.request;
    const origValidate = reviewMail.validateEmailDeliverability;
    const origSync = studentSync.syncStudentNow;
    const origStuPool = studentAuth.getStudentManagementPool;

    let currentRole = 'teacher';
    let currentSub = '300001';
    let courseState = {
      course_id: 15,
      course_code: 'DX-015',
      title: 'TPM',
      enrollment_scope: 'all',
      review_status: 'draft',
    };
    let affected = 0;

    pool.request = () => ({
      input() {
        return this;
      },
      async query(sqlText) {
        const q = String(sqlText);
        if (q.includes('session_version')) {
          return { recordset: [{ employee_npk: currentSub, role: currentRole, status: 'active', session_version: 1 }] };
        }
        if (q.includes('FROM dbo.courses c')) {
          return { recordset: courseState ? [courseState] : [] };
        }
        if (q.includes('SELECT @@ROWCOUNT AS affected')) {
          return { recordset: [{ affected }] };
        }
        if (q.includes('FROM dbo.course_target_students')) {
          return { recordset: [{ student_npk: '400001' }] };
        }
        if (q.includes('FROM dbo.course_review_links')) {
          return { recordset: [{ link_id: 5, email_delivery_status: 'accepted' }] };
        }
        if (q.includes('FROM dbo.course_sessions')) {
          return {
            recordset: [
              {
                session_id: 1,
                course_id: 15,
                title: 'Modul',
                session_category: 'modul',
                status: 'active',
                sort_order: 1,
              },
            ],
          };
        }
        return { recordset: [] };
      },
    });
    reviewMail.validateEmailDeliverability = async (email) => ({ deliverable: true, email });
    studentSync.syncStudentNow = async () => true;
    studentAuth.getStudentManagementPool.mockReturnValue({
      async execute() {
        return [[{ cnt: 4 }]];
      },
    });

    try {
      await withReviewApp(async (base) => {
        const teacherHeaders = {
          Authorization: `Bearer ${makeToken({ sub: '300001', role: 'teacher', name: 'Teacher 1' })}`,
          Origin: env.FRONTEND_ORIGIN,
          'Content-Type': 'application/json',
        };
        const adminHeaders = {
          Authorization: `Bearer ${makeToken({ sub: '100001', role: 'admin', name: 'Admin 1' })}`,
          Origin: env.FRONTEND_ORIGIN,
          'Content-Type': 'application/json',
        };

        expect(
          (
            await fetch(`${base}/verify-reviewer-email`, {
              method: 'POST',
              headers: teacherHeaders,
              body: JSON.stringify({ email: '' }),
            })
          ).status
        ).toBe(400);

        expect(
          (
            await fetch(`${base}/verify-reviewer-email`, {
              method: 'POST',
              headers: teacherHeaders,
              body: JSON.stringify({ email: 'rev@denso.co.id' }),
            })
          ).status
        ).toBe(200);

        // Teacher lacks materials.publish/send_to_reviewer -> 403; admin gets validation/success
        expect(
          (
            await fetch(`${base}/15/request-revision`, {
              method: 'POST',
              headers: teacherHeaders,
              body: JSON.stringify({ comment: 'Revisi modul' }),
            })
          ).status
        ).toBe(403);

        currentRole = 'admin';
        currentSub = '100001';
        expect(
          (
            await fetch(`${base}/99/request-revision`, {
              method: 'POST',
              headers: adminHeaders,
              body: JSON.stringify({ comment: 'Tolong perbaiki isi modul.' }),
            })
          ).status
        ).toBe(200);

        expect(
          (
            await fetch(`${base}/15/request-revision`, {
              method: 'POST',
              headers: adminHeaders,
              body: JSON.stringify({ comment: 'no' }),
            })
          ).status
        ).toBe(400);

        expect(
          (
            await fetch(`${base}/15/request-revision`, {
              method: 'POST',
              headers: adminHeaders,
              body: JSON.stringify({ comment: 'Revisi bagian pretest' }),
            })
          ).status
        ).toBe(200);

        currentRole = 'teacher';
        currentSub = '300001';

        courseState = { course_id: 20, course_code: 'DX-020', enrollment_scope: 'all', review_status: 'approved' };
        expect((await fetch(`${base}/20/publish`, { method: 'POST', headers: teacherHeaders })).status).toBe(400);

        courseState = { course_id: 15, course_code: 'DX-015', enrollment_scope: 'all', review_status: 'draft' };
        expect((await fetch(`${base}/15/publish`, { method: 'POST', headers: teacherHeaders })).status).toBe(400);

        currentRole = 'admin';
        currentSub = '100001';
        const pubAdmin = await fetch(`${base}/15/publish`, { method: 'POST', headers: adminHeaders });
        expect(pubAdmin.status).toBe(200);
        expect((await pubAdmin.json()).totalEnrolled).toBe(4);

        expect(
          (
            await fetch(`${base}/bad/review-decision`, {
              method: 'POST',
              headers: adminHeaders,
              body: JSON.stringify({ decision: 'approved' }),
            })
          ).status
        ).toBe(400);

        expect(
          (
            await fetch(`${base}/15/review-decision`, {
              method: 'POST',
              headers: adminHeaders,
              body: JSON.stringify({ decision: 'rejected', comment: 'no' }),
            })
          ).status
        ).toBe(400);

        affected = 0;
        expect(
          (
            await fetch(`${base}/15/review-decision`, {
              method: 'POST',
              headers: adminHeaders,
              body: JSON.stringify({ decision: 'approved' }),
            })
          ).status
        ).toBe(409);

        affected = 1;
        const decOk = await fetch(`${base}/15/review-decision`, {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({ decision: 'rejected', comment: 'Lengkapi kuis modul.' }),
        });
        expect(decOk.status).toBe(200);
        expect((await decOk.json()).review_status).toBe('revision_requested');

        expect((await fetch(`${base}/15/review-overview`, { headers: adminHeaders })).status).toBe(200);
      });
    } finally {
      pool.request = origReq;
      reviewMail.validateEmailDeliverability = origValidate;
      studentSync.syncStudentNow = origSync;
      studentAuth.getStudentManagementPool = origStuPool;
    }
  });
});
