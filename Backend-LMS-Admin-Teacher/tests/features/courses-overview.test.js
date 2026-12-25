const http = require('node:http');
const express = require('express');

async function invokeHttp(app, method, urlPath, body, headers = {}) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let parsed = text;
    try { parsed = JSON.parse(text); } catch {}
    return { status: res.status, body: parsed };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe('routes/courses/review.js workflow', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetModules();
  });

  test('covers review-overview, submit-review, verify-reviewer-email, send-to-reviewer, review-decision, request-revision, publish, and unpublish', async () => {
    jest.resetModules();
    let reviewStatus = 'draft';
    let reviewerNpk = 'REV01';
    let completenessOk = true;

    const studentPool = {
      execute: jest.fn(async (q) => {
        if (q.includes('SELECT COUNT(*) AS cnt')) return [[{ cnt: 12 }]];
        return [[]];
      })
    };

    jest.doMock('../../src/middleware/auth', () => ({
      requirePermission: () => (_req, _res, next) => next()
    }));
    jest.doMock('../../src/services/student-sync', () => ({
      syncStudentNow: jest.fn(async () => true)
    }));
    jest.doMock('../../src/services/student-auth', () => ({
      getStudentManagementPool: () => studentPool
    }));
    jest.doMock('../../src/services/course-enrollments', () => ({
      enrollCourseAudience: jest.fn(async () => ({ enrolled: 5 }))
    }));
    jest.doMock('../../src/services/review-mail', () => ({
      sendReviewInvitation: jest.fn(async () => ({
        delivered: true,
        status: 'accepted',
        messageId: 'msg-1',
        smtpResponse: '250 OK',
        checks: { mxHosts: ['mx.denso.co.id'] },
        error: null
      })),
      validateEmailDeliverability: jest.fn(async (email) => ({ deliverable: true, recipient: email }))
    }));
    jest.doMock('../../src/services/notification-events', () => ({
      publishNotificationEvent: jest.fn()
    }));
    jest.doMock('../../src/routes/courses/overview', () => ({
      loadCourseOverview: jest.fn(async () => ({
        course: { course_id: 1, course_code: 'C01', title: 'Safety', reviewer_npk: reviewerNpk }
      }))
    }));
    jest.doMock('../../src/routes/courses/helpers', () => ({
      isReviewSession: (req) => Boolean(req.user.courseId),
      parseCourseRouteId: (raw) => {
        const n = Number(raw);
        return Number.isInteger(n) && n > 0 ? { success: true, data: n } : { success: false };
      },
      courseAccess: jest.fn(async (_id, user) => user.role !== 'teacher_denied'),
      getActiveLearnersForCourse: jest.fn(async () => ({ count: 2, npks: ['STU01', 'STU02'] })),
      validateCourseContentCompleteness: jest.fn(async () =>
        completenessOk ? { ok: true } : { ok: false, message: 'Belum lengkap', missing: ['posttest'] }
      )
    }));
    jest.doMock('../../src/config/database', () => ({
      sql: {
        BigInt: 'BigInt',
        VarChar: () => 'VarChar',
        NVarChar: () => 'NVarChar',
        Char: () => 'Char',
        DateTime2: 'DateTime2',
        Bit: 'Bit'
      },
      pool: {
        request() {
          return {
            input() { return this; },
            async query(q) {
              if (q.includes("AND role='reviewer'")) {
                return { recordset: [{ employee_npk: 'REV01', fullname: 'Reviewer Satu', email: 'rev@denso.co.id' }] };
              }
              if (q.includes('OUTPUT INSERTED.link_id')) {
                return { recordset: [{ link_id: 99 }] };
              }
              if (q.includes('SELECT TOP 1 1 AS ok FROM dbo.course_review_links')) {
                return { recordset: [{ ok: 1 }] };
              }
              if (q.includes('SELECT student_npk FROM dbo.course_target_students')) {
                return { recordset: [{ student_npk: 'STU01' }] };
              }
              if (q.includes('FROM dbo.courses') && q.includes('SELECT')) {
                return {
                  recordset: [{
                    course_id: 1,
                    course_code: 'C01',
                    title: 'Safety',
                    enrollment_scope: 'specific',
                    review_status: reviewStatus
                  }]
                };
              }
              if (q.includes('SELECT @@ROWCOUNT AS affected')) {
                return { recordset: [{ affected: 1 }] };
              }
              return { recordset: [] };
            }
          };
        }
      }
    }));

    const { registerReviewRoutes } = require('../../src/routes/courses/review');
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = {
        sub: req.headers['x-sub'] || 'ADM01',
        role: req.headers['x-role'] || 'admin',
        name: 'User Test',
        courseId: req.headers['x-cid'] ? Number(req.headers['x-cid']) : undefined
      };
      next();
    });
    const router = express.Router();
    registerReviewRoutes(router);
    app.use('/', router);

    const ov = await invokeHttp(app, 'GET', '/1/review-overview', undefined, { 'x-role': 'reviewer', 'x-sub': 'REV01' });
    expect(ov.status).toBe(200);

    const sub = await invokeHttp(app, 'POST', '/1/submit-review');
    expect(sub.status).toBe(200);
    expect(sub.body.review_status).toBe('pending_admin');

    completenessOk = false;
    const subInc = await invokeHttp(app, 'POST', '/1/submit-review');
    expect(subInc.status).toBe(400);
    completenessOk = true;

    const verify = await invokeHttp(app, 'POST', '/verify-reviewer-email', { email: 'rev@denso.co.id' });
    expect(verify.status).toBe(200);
    expect(verify.body.report.deliverable).toBe(true);

    const sendRev = await invokeHttp(app, 'POST', '/1/send-to-reviewer', { reviewerEmail: 'rev@denso.co.id', adminComment: 'Siap' });
    expect(sendRev.status).toBe(200);
    expect(sendRev.body.emailSent).toBe(true);

    const decBad = await invokeHttp(app, 'POST', '/1/review-decision', { decision: 'rejected', comment: 'a' });
    expect(decBad.status).toBe(400);

    const decOk = await invokeHttp(app, 'POST', '/1/review-decision', { decision: 'approved', comment: 'Bagus' }, { 'x-role': 'reviewer', 'x-cid': '1' });
    expect(decOk.status).toBe(200);

    const reqRev = await invokeHttp(app, 'POST', '/1/request-revision', { comment: 'Rapikan slide' });
    expect(reqRev.status).toBe(200);

    reviewStatus = 'draft';
    const pubTeacher = await invokeHttp(app, 'POST', '/1/publish', undefined, { 'x-role': 'teacher' });
    expect(pubTeacher.status).toBe(400);

    const pubAdmin = await invokeHttp(app, 'POST', '/1/publish');
    expect(pubAdmin.status).toBe(200);
    expect(pubAdmin.body.totalEnrolled).toBe(12);

    const unpubDraft = await invokeHttp(app, 'POST', '/1/unpublish', { reason: 'Perbaikan' });
    expect(unpubDraft.status).toBe(200);
    expect(unpubDraft.body.alreadyDraft).toBe(true);

    reviewStatus = 'published';
    const unpubLive = await invokeHttp(app, 'POST', '/1/unpublish', { reason: 'Update soal' });
    expect(unpubLive.status).toBe(200);
    expect(unpubLive.body.active_students_affected).toBe(2);
  });
});
