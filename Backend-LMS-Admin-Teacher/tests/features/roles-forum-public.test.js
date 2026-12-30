const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { sql, pool } = require('../../src/config/database');
const quizStore = require('../../src/services/quiz-store');
const { errorHandler } = require('../../src/middleware/errors');

jest.mock('../../src/services/quiz-store', () => ({
  getQuizStore: jest.fn(),
  closeQuizStore: jest.fn(async () => {}),
}));
jest.mock('../../src/services/student-sync', () => ({
  syncStudentGradeNow: jest.fn(async () => true),
  deleteStudentMaterial: jest.fn(async () => {}),
}));
jest.mock('../../src/services/role-permissions', () => {
  const actual = jest.requireActual('../../src/services/role-permissions');
  return {
    ...actual,
    getRoleAccessProfile: jest.fn(async (role) => ({
      role_key: role,
      canAccessStaffPortal: true,
      permissions: ['roles.manage'],
    })),
    getRoleManagementSnapshot: jest.fn(async () => ({
      catalog: [],
      presets: [],
      auditLogs: [],
      roles: [
        {
          role_key: 'teacher',
          display_name: 'Teacher',
          description: 'Pengajar',
          can_access_staff_portal: true,
          permissions: [],
        },
      ],
    })),
    getRoleAuditLogs: jest.fn(async () => [{ audit_id: 1, role_key: 'teacher' }]),
    updateRolePermissions: jest.fn(async () => ({ diff: { added: [], removed: [] }, summary: 'updated' })),
  };
});
jest.mock('../../src/services/mail/review-mail', () => {
  const actual = jest.requireActual('../../src/services/mail/review-mail');
  return actual;
});

const coursesRouter = require('../../src/routes/courses');
const rolesRouter = require('../../src/routes/roles');
const forumRouter = require('../../src/routes/forum');
const { registerRecordDeleteJobHandler } = require('../../src/services/jobs/record-delete-job-handler');
const { forumEvents } = require('../../src/services/events/forum-events');

function signToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  })}`;
}

async function startServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/courses', coursesRouter);
  app.use('/api/v1/roles', rolesRouter);
  app.use('/api/v1/forum', forumRouter);
  app.use(errorHandler);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

// Verifies record-delete-job-handler handles admin guard and edge cases.
test('record-delete-job-handler handles admin guard and edge cases', async () => {
  const handlers = {};
  registerRecordDeleteJobHandler((type, fn) => {
    handlers[type] = fn;
  });
  const runDelete = handlers.records_delete;

  const mockStore = {
    execute: jest.fn(async (q) => {
      if (String(q).includes('COUNT(a.attempt_id)')) return [[{ quiz_id: 9, attempt_count: 2 }]];
      return [{ affectedRows: 1 }];
    }),
  };
  quizStore.getQuizStore.mockReturnValue(mockStore);

  jest.spyOn(sql.Transaction.prototype, 'begin').mockResolvedValue();
  jest.spyOn(sql.Transaction.prototype, 'commit').mockResolvedValue();
  jest.spyOn(sql.Transaction.prototype, 'rollback').mockResolvedValue();
  jest.spyOn(sql.Request.prototype, 'query').mockImplementation(async (q) => {
    const s = String(q);
    if (s.includes('SELECT @@ROWCOUNT AS affected')) return { recordset: [{ affected: 1 }] };
    if (s.includes('FROM dbo.course_materials m'))
      return { recordset: [{ material_id: 5, title: 'Mat 5', file_path: null, sub_file_path: null }] };
    if (s.includes('FROM dbo.material_submissions'))
      return { recordset: [{ submission_id: 6, title: 'Sub 6', file_path: 'doc.pdf', published_material_id: 7 }] };
    return { recordset: [] };
  });

  try {
    await expect(runDelete({ kind: 'grade' }, { ownerRole: 'teacher' })).rejects.toThrow();
    expect(
      await runDelete({ kind: 'grade', npk: '400001', courseCode: 'DX-01' }, { ownerRole: 'admin', ownerNpk: '100001' })
    ).toMatch(/Nilai dihapus/);
    expect(await runDelete({ kind: 'quiz', courseCode: 'DX-01' }, { ownerRole: 'admin', ownerNpk: '100001' })).toMatch(
      /dinonaktifkan/
    );

    mockStore.execute.mockResolvedValueOnce([[{ quiz_id: 10, attempt_count: 0 }]]);
    expect(await runDelete({ kind: 'quiz', courseCode: 'DX-02' }, { ownerRole: 'admin', ownerNpk: '100001' })).toMatch(
      /Quiz dihapus/
    );

    expect(await runDelete({ kind: 'published_material', id: 5 }, { ownerRole: 'admin', ownerNpk: '100001' })).toMatch(
      /Materi dihapus/
    );
    expect(await runDelete({ kind: 'material_submission', id: 6 }, { ownerRole: 'admin', ownerNpk: '100001' })).toMatch(
      /Materi dihapus/
    );
    await expect(runDelete({ kind: 'unknown' }, { ownerRole: 'admin' })).rejects.toThrow();
  } finally {
    jest.restoreAllMocks();
  }
});

// Verifies public course routes, roles routes, and edge cases.
test('public course routes, roles routes, and edge cases', async () => {
  const admin = signToken({
    sub: '100001',
    role: 'admin',
    permissions: ['roles.manage', 'forum.view', 'courses.view'],
  });
  const revPortal = signToken({ sub: '300001', role: 'reviewer', scope: 'reviewer_portal' });

  jest.spyOn(pool, 'request').mockImplementation(() => {
    const req = {
      input: () => req,
      query: async (q) => {
        const s = String(q);
        if (s.includes('course_review_links'))
          return { recordset: [{ link_id: 1, course_id: 10, reviewer_npk: '300001' }] };
        if (s.includes('FROM dbo.employee_accounts'))
          return { recordset: [{ employee_npk: '300001', fullname: 'Rev A', email: 'r@denso.co.id' }] };
        if (s.includes('FROM dbo.courses'))
          return {
            recordset: [
              {
                course_id: 10,
                course_code: 'DX-01',
                title: 'LOTO',
                review_status: 'pending_review',
                category: 'Wajib',
                status: 'active',
                created_by: '100001',
              },
            ],
          };
        if (s.includes('AS allowed')) return { recordset: [{ allowed: 1 }] };
        return { recordset: [] };
      },
    };
    return req;
  });

  const { server, baseUrl } = await startServer();
  try {
    // Public thumbnail validation + missing course
    const rBadThumb = await fetch(`${baseUrl}/api/v1/courses/thumbnails/bad..png`);
    expect(rBadThumb.status).toBe(404);

    // Redeem review link invalid -> valid
    const rBadRedeem = await fetch(`${baseUrl}/api/v1/courses/review-links/redeem`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'short' }),
    });
    expect(rBadRedeem.status).toBe(400);

    const rRedeem = await fetch(`${baseUrl}/api/v1/courses/review-links/redeem`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'a'.repeat(32) }),
    });
    expect(rRedeem.status).toBe(200);
    expect((await rRedeem.json()).reviewToken).toBeTruthy();

    // Roles endpoints
    const rMeRev = await fetch(`${baseUrl}/api/v1/roles/me`, { headers: { Authorization: revPortal } });
    expect((await rMeRev.json()).canAccessStaffPortal).toBe(false);
    expect((await fetch(`${baseUrl}/api/v1/roles`, { headers: { Authorization: admin } })).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/roles/audit`, { headers: { Authorization: admin } })).status).toBe(200);

    const rPutRole = await fetch(`${baseUrl}/api/v1/roles/teacher`, {
      method: 'PUT',
      headers: { Authorization: admin, Origin: env.FRONTEND_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Teacher UI',
        description: 'Pengajar',
        canAccessStaffPortal: true,
        permissions: ['courses.view'],
      }),
    });
    expect(rPutRole.status).toBe(200);

    // Forum SSE stream connect + event emission
    const ac = new AbortController();
    const sseRes = await fetch(`${baseUrl}/api/v1/forum/events?courseCode=DX-01&sessionCode=101`, {
      headers: { Authorization: admin },
      signal: ac.signal,
    });
    expect(sseRes.status).toBe(200);
    const reader = sseRes.body.getReader();
    const firstChunk = await reader.read();
    expect(Buffer.from(firstChunk.value).toString('utf8')).toContain('event: ready');
    forumEvents.emit('change', { id: 'ev1', courseCode: 'DX-01', sessionCode: '101', type: 'thread_created' });
    const nextChunk = await reader.read();
    expect(Buffer.from(nextChunk.value).toString('utf8')).toContain('event: forum');
    ac.abort();
  } finally {
    await new Promise((resolve) => server.close(resolve));
    jest.restoreAllMocks();
  }
});
