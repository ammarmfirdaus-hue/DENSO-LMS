// Enrollment job handler and user query route tests: approval validation, notifications, and list/detail endpoints.

const express = require('express');
const http = require('node:http');

async function invokeHttp(app, method, urlPath, headers = {}) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, { method, headers });
    const text = await res.text();
    let parsed = text;
    try {
      parsed = JSON.parse(text);
    } catch {}
    return { status: res.status, body: parsed };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

// Covers enrollment decision jobs and the users query router.
describe('services/enrollment-job-handler and routes/users/queries', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetModules();
  });

  // Non-admin roles, invalid request IDs, and short rejection notes all throw; valid approvals and rejections publish notifications.
  test('enrollment-job-handler enforces admin role and edge cases', async () => {
    jest.resetModules();
    const handlers = {};
    const decideMock = jest.fn(async ({ action }) => ({
      studentNpk: 'STU01',
      studentName: 'Budi',
      courseTitle: 'K3 Safety',
      courseCode: 'K3-01',
      action,
    }));
    const publishNotifMock = jest.fn();

    jest.doMock('../../src/services/course-enrollments', () => ({ decideEnrollmentRequest: decideMock }));
    jest.doMock('../../src/services/events/notification-events', () => ({
      publishNotificationEvent: publishNotifMock,
    }));
    jest.doMock('../../src/config/database', () => ({
      sql: { VarChar: () => 'V', NVarChar: () => 'NV' },
      pool: {
        request: () => ({
          input() {
            return this;
          },
          async query() {
            return { recordset: [] };
          },
        }),
      },
    }));

    const { registerEnrollmentJobHandler } = require('../../src/services/jobs/enrollment-job-handler');
    registerEnrollmentJobHandler((name, fn) => {
      handlers[name] = fn;
    });
    const run = handlers.enrollments_decision;

    await expect(run({ requestId: 1, action: 'approved' }, { ownerRole: 'teacher', ownerNpk: 'T1' })).rejects.toThrow(
      'Admin'
    );
    await expect(run({ requestId: 'bad', action: 'approved' }, { ownerRole: 'admin', ownerNpk: 'A1' })).rejects.toThrow(
      'tidak valid'
    );
    await expect(
      run({ requestId: 1, action: 'rejected', note: 'no' }, { ownerRole: 'admin', ownerNpk: 'A1' })
    ).rejects.toThrow('minimal 3 karakter');

    const okApprove = await run({ requestId: 1, action: 'approved', note: '' }, { ownerRole: 'admin', ownerNpk: 'A1' });
    expect(okApprove).toContain('disetujui');
    expect(publishNotifMock).toHaveBeenCalled();

    const okReject = await run(
      { id: 2, action: 'rejected', note: 'Divisi tidak sesuai' },
      { ownerRole: 'admin', ownerNpk: 'A1' }
    );
    expect(okReject).toContain('ditolak');
  });

  // User list merges employees and students sorted; detail endpoints compute stats; teachers get 403 on employee detail; missing users 404.
  test('users/queries lists sorted employee + student accounts and loads', async () => {
    jest.resetModules();
    let stuRows = [
      {
        student_id: 7,
        employee_npk: 'STU01',
        fullname: 'Andi',
        email: 'a@d.id',
        role: 'student',
        status: 'active',
        department: 'IT',
        position: 'Staff',
        phone_number: '081',
        created_at: '2026-10-01T00:00:00Z',
      },
    ];
    let empRows = [
      {
        employee_npk: 'REV01',
        fullname: 'Rev',
        email: 'r@d.id',
        role: 'reviewer',
        status: 'active',
        department: 'HRD',
        position: 'Mgr',
        phone_number: '082',
        created_at: '2026-10-02T00:00:00Z',
      },
    ];

    jest.doMock('../../src/middleware/auth', () => ({
      requirePermission: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/services/student-auth', () => ({
      listStudentAccounts: jest.fn(async () => stuRows),
      getStudentManagementPool: () => ({
        execute: jest.fn(async (q) => {
          if (q.includes('FROM student_accounts WHERE npk=?')) return [stuRows];
          if (q.includes('FROM course_enrollments e'))
            return [[{ course_code: 'C1', title: 'K3', progress: 100, enrollment_status: 'completed', score: 90 }]];
          if (q.includes('FROM activity_logs')) return [[{ activity_id: 1, activity_type: 'login' }]];
          return [[]];
        }),
      }),
    }));
    jest.doMock('../../src/config/database', () => ({
      sql: { VarChar: () => 'V' },
      pool: {
        request() {
          return {
            input() {
              return this;
            },
            async query(q) {
              if (q.includes('FROM dbo.employee_accounts ea')) return { recordset: empRows };
              if (q.includes('FROM dbo.student_certificates')) return { recordset: [{ total: 2 }] };
              if (q.includes('FROM dbo.courses'))
                return { recordset: [{ course_code: 'C1', review_status: 'published' }] };
              if (q.includes('FROM dbo.activity_logs')) return { recordset: [{ activity_id: 9 }] };
              return { recordset: [] };
            },
          };
        },
      },
    }));

    const { registerUserQueryRoutes } = require('../../src/routes/users/queries');
    const app = express();
    app.use((req, _res, next) => {
      req.user = { sub: 'ADM01', role: req.headers['x-role'] || 'admin' };
      next();
    });
    const router = express.Router();
    registerUserQueryRoutes(router);
    app.use('/', router);

    const listRes = await invokeHttp(app, 'GET', '/');
    expect(listRes.status).toBe(200);
    expect(listRes.body.users).toHaveLength(2);
    expect(listRes.body.users[0].employee_npk).toBe('REV01');

    const stuDetail = await invokeHttp(app, 'GET', '/STU01/detail');
    expect(stuDetail.status).toBe(200);
    expect(stuDetail.body.stats.completedCourses).toBe(1);
    expect(stuDetail.body.stats.avgScore).toBe(90);

    stuRows = [];
    const teacherForbidden = await invokeHttp(app, 'GET', '/REV01/detail', { 'x-role': 'teacher' });
    expect(teacherForbidden.status).toBe(403);

    const empDetail = await invokeHttp(app, 'GET', '/REV01/detail');
    expect(empDetail.status).toBe(200);
    expect(empDetail.body.stats.publishedCourses).toBe(1);

    empRows = [];
    const notFound = await invokeHttp(app, 'GET', '/MISSING/detail');
    expect(notFound.status).toBe(404);
  });
});
