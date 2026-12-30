const express = require('express');
const http = require('node:http');

async function invokeHttp(app, method, urlPath, body, headers = {}) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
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

describe('services/role-permissions and routes/quizzes locks & image routes', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetModules();
  });

  // Verifies role-permissions loads DB matrix and edge cases.
  test('role-permissions loads DB matrix and edge cases', async () => {
    jest.resetModules();
    let seededCount = 0;
    const queries = [];

    class MockTx {
      async begin() {}
      async commit() {}
      async rollback() {}
    }
    class MockReq {
      input() {
        return this;
      }
      async query(q) {
        queries.push(q);
        if (q.includes('SELECT COUNT(*) AS total FROM dbo.lms_role_definitions')) {
          return { recordset: [{ total: seededCount }] };
        }
        if (q.includes('FROM dbo.lms_role_definitions')) {
          return {
            recordset: [
              {
                role_key: 'admin',
                display_name: 'Administrator',
                description: 'All',
                portal_target: 'staff',
                can_access_staff_portal: true,
              },
              {
                role_key: 'teacher',
                display_name: 'Trainer',
                description: 'Teach',
                portal_target: 'staff',
                can_access_staff_portal: true,
              },
            ],
          };
        }
        if (q.includes('FROM dbo.lms_role_permissions')) {
          return {
            recordset: [{ role_key: 'teacher', permission_key: 'courses.view', is_allowed: true }],
          };
        }
        if (q.includes('FROM dbo.lms_role_audit_logs')) {
          return {
            recordset: [
              {
                audit_id: 1,
                role_key: 'teacher',
                changed_by: 'ADM01',
                changed_by_name: 'Admin',
                summary: '+1 izin',
                changes_json: '{"added":["grades.view"]}',
              },
              {
                audit_id: 2,
                role_key: 'teacher',
                changed_by: 'ADM01',
                changed_by_name: 'Admin',
                summary: 'bad',
                changes_json: '{bad',
              },
            ],
          };
        }
        return { recordset: [] };
      }
    }

    jest.doMock('../../src/config/database', () => ({
      sql: {
        MAX: 'MAX',
        Int: 'Int',
        Bit: 'Bit',
        VarChar: () => 'V',
        NVarChar: () => 'NV',
        Transaction: MockTx,
        Request: MockReq,
      },
      pool: { connected: true, request: () => new MockReq() },
    }));

    const rp = require('../../src/services/role-permissions');

    // First load triggers seeding (seededCount === 0)
    const matrix = await rp.loadRoleMatrix({ forceRefresh: true });
    expect(matrix.admin.permissions.has('roles.manage')).toBe(true);
    seededCount = 4;

    // Cache hit returns matrix without re-querying definitions
    const beforeCount = queries.length;
    await rp.loadRoleMatrix();
    expect(queries).toHaveLength(beforeCount);

    // Unknown role guards
    expect(await rp.getRoleAccessProfile('unknown')).toEqual({
      role_key: 'unknown',
      canAccessStaffPortal: false,
      permissions: [],
    });
    expect(await rp.hasRolePermission('unknown', 'courses.view')).toBe(false);
    expect(await rp.hasRolePermission('teacher', [])).toBe(true);
    expect(await rp.hasRolePermission('teacher', ['courses.view'])).toBe(true);

    await expect(rp.updateRolePermissions({ roleKey: 'invalid', actorNpk: 'ADM01' })).rejects.toMatchObject({
      status: 400,
    });

    const upd = await rp.updateRolePermissions({
      roleKey: 'admin',
      displayName: 'Super Admin',
      description: 'Updated',
      canAccessStaffPortal: false, // safeguard keeps admin portal true + roles.manage
      permissions: ['courses.view'],
      actorNpk: 'ADM01',
      note: 'Audit note',
    });
    expect(upd.summary).toBeTruthy();

    const logs = await rp.getRoleAuditLogs(10);
    expect(logs).toHaveLength(2);
    expect(logs[0].changes.added).toEqual(['grades.view']);
    expect(logs[1].changes).toEqual({});
  });

  // Verifies routes/quizzes enforces course locks on POST/PUT/DELETE.
  test('routes/quizzes enforces course locks on POST/PUT/DELETE', async () => {
    jest.resetModules();
    let courseState = {
      course_id: 1,
      course_code: 'C01',
      title: 'K3',
      review_status: 'published',
      created_by: 'TCH01',
    };

    jest.doMock('../../src/middleware/auth', () => ({
      authenticate: (req, _res, next) => {
        req.user = { sub: 'TCH01', role: 'teacher' };
        next();
      },
      requirePermission: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/middleware/trusted-origin', () => ({
      createTrustedOriginGuard: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/middleware/rate-limit', () => ({ uploadLimiter: (_req, _res, next) => next() }));
    jest.doMock('../../src/middleware/forum-upload', () => ({
      courseCoverUpload: { single: () => (_req, _res, next) => next() },
    }));
    jest.doMock('../../src/services/quiz-store', () => ({
      getQuizStore: () => ({ execute: jest.fn(async () => [[]]) }),
    }));
    jest.doMock('../../src/config/database', () => ({
      sql: { VarChar: () => 'V', BigInt: 'B', Bit: 'Bit' },
      pool: {
        request() {
          return {
            input() {
              return this;
            },
            async query() {
              return { recordset: courseState ? [courseState] : [] };
            },
          };
        },
      },
    }));

    const quizzesRouter = require('../../src/routes/quizzes');
    const app = express();
    app.use(express.json());
    app.use('/', quizzesRouter);

    // Invalid filename regex on GET /images/:filename -> 404
    const badImg = await invokeHttp(app, 'GET', '/images/bad.txt');
    expect(badImg.status).toBe(404);

    // POST /upload-image without file -> 400
    const noImg = await invokeHttp(app, 'POST', '/upload-image', {});
    expect(noImg.status).toBe(400);

    // Course published lock -> 409 on POST & DELETE
    const payload = {
      title: 'Post Test',
      passingScore: 75,
      maxTabViolations: 3,
      status: 'draft',
      questions: [{ questionType: 'pg', text: 'Soal 1', options: ['A', 'B'], correctOption: 0, points: 100 }],
    };
    const pubLock = await invokeHttp(app, 'POST', '/C01', payload);
    expect(pubLock.status).toBe(409);
    expect(pubLock.body.error.code).toBe('COURSE_PUBLISHED_LOCKED');

    courseState.review_status = 'pending_review';
    const revLock = await invokeHttp(app, 'PUT', '/C01', payload);
    expect(revLock.status).toBe(409);
    expect(revLock.body.error.code).toBe('COURSE_IN_REVIEW_LOCKED');

    const delLock = await invokeHttp(app, 'DELETE', '/C01');
    expect(delLock.status).toBe(409);

    courseState = null;
    const missing = await invokeHttp(app, 'DELETE', '/C01');
    expect(missing.status).toBe(404);
  });
});
