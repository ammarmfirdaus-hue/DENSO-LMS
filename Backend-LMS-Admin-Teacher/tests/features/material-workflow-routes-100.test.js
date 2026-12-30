'use strict';

const express = require('express');
const crypto = require('node:crypto');

function createTestApp(registerFn, mockUserRef) {
  const app = express();
  app.use(express.json());
  const router = express.Router();
  registerFn(router);
  app.use('/mw', router);
  app.use((err, _req, res, _next) => {
    res.status(err.status || 500).json({ error: { code: 'ERR', message: err.message } });
  });
  return {
    app,
    setUser: (u) => {
      mockUserRef.current = u;
    },
  };
}

async function requestJson(server, method, path, body) {
  const addr = server.address();
  const res = await fetch(`http://127.0.0.1:${addr.port}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

describe('material-workflow published & review routes (100% target)', () => {
  afterEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
  });

  test('covers published routes: publish, list, delete, and file access RBAC', async () => {
    const mockUserRef = { current: { sub: '100001', role: 'admin', student_id: 11 } };
    let allowPerm = true;
    let queryMode = 'ok';
    let studentAccess = true;
    let syncResult = true;

    const tx = {
      _aborted: false,
      begin: jest.fn(async () => {}),
      commit: jest.fn(async () => {}),
      rollback: jest.fn(async () => {
        tx._aborted = true;
      }),
    };
    class MockRequest {
      input() {
        return this;
      }
      async query(text) {
        if (queryMode === 'not_approved' && text.includes('WITH (UPDLOCK,ROWLOCK)')) return { recordset: [] };
        if (text.includes('WITH (UPDLOCK,ROWLOCK)')) {
          return {
            recordset: [
              {
                session_id: 1,
                title: 'SOP',
                material_type: 'pdf',
                min_read_minutes: 2,
                content: '',
                file_path: 'sop.pdf',
                sort_order: 1,
              },
            ],
          };
        }
        if (text.includes('OUTPUT INSERTED.material_id')) return { recordset: [{ material_id: 99 }] };
        if (text.includes('FROM dbo.course_materials m') && text.includes('LEFT JOIN dbo.material_submissions')) {
          if (queryMode === 'missing_mat') return { recordset: [] };
          return {
            recordset: [
              {
                material_id: 99,
                title: 'SOP',
                file_path: 'sop.pdf',
                sub_file_path: 'sop.pdf',
                submitted_by: '200001',
                assigned_trainer_npk: '200001',
                course_created_by: '200001',
                course_code: 'DX-1',
              },
            ],
          };
        }
        if (text.includes('SELECT m.file_path,c.course_code')) {
          if (queryMode === 'missing_file') return { recordset: [] };
          return {
            recordset: [
              {
                file_path: 'sop.pdf',
                course_code: 'DX-1',
                created_by: '200001',
                assigned_trainer_npk: '200001',
                review_status: queryMode === 'draft' ? 'draft' : 'published',
              },
            ],
          };
        }
        return { recordset: [] };
      }
    }
    class MockTransaction {
      begin() {
        tx._aborted = false;
        return tx.begin();
      }
      commit() {
        return tx.commit();
      }
      rollback() {
        return tx.rollback();
      }
    }

    jest.doMock('../../src/config/database', () => ({
      sql: {
        BigInt: 'BigInt',
        Int: 'Int',
        VarChar: () => 'VarChar',
        NVarChar: () => 'NVarChar',
        MAX: 'MAX',
        Request: MockRequest,
        Transaction: MockTransaction,
      },
      pool: { request: () => new MockRequest() },
    }));
    jest.doMock('../../src/middleware/auth', () => ({
      authenticate: (req, _res, next) => {
        req.user = mockUserRef.current;
        next();
      },
      allowRoles:
        (...roles) =>
        (req, res, next) =>
          roles.includes(req.user.role) ? next() : res.status(403).json({ error: { code: 'FORBIDDEN' } }),
      requirePermission: () => (_req, res, next) =>
        allowPerm ? next() : res.status(403).json({ error: { code: 'FORBIDDEN' } }),
      requestHasPermission: async () => allowPerm,
    }));
    jest.doMock('../../src/services/student-sync', () => ({
      syncStudentNow: jest.fn(async () => syncResult),
      deleteStudentMaterial: jest.fn(async () => true),
    }));
    jest.doMock('../../src/services/student-auth', () => ({
      studentHasCourseAccess: jest.fn(async () => studentAccess),
    }));
    jest.doMock('../../src/routes/material-workflow/helpers', () => ({
      fileOnDisk: () => null,
      sendStoredFile: (res) => res.status(200).json({ streamed: true }),
    }));

    const { registerPublishedRoutes } = require('../../src/routes/material-workflow/published');
    const { app, setUser } = createTestApp(registerPublishedRoutes, mockUserRef);
    const server = app.listen(0);
    try {
      expect((await requestJson(server, 'POST', '/mw/submissions/bad/publish')).status).toBe(400);
      queryMode = 'not_approved';
      expect((await requestJson(server, 'POST', '/mw/submissions/1/publish')).status).toBe(409);
      queryMode = 'ok';
      expect((await requestJson(server, 'POST', '/mw/submissions/1/publish')).data).toMatchObject({
        published: true,
        materialId: 99,
        synced: true,
      });
      syncResult = false;
      expect((await requestJson(server, 'POST', '/mw/submissions/1/publish')).data.synced).toBe(false);

      expect((await requestJson(server, 'GET', '/mw/published')).data.materials).toHaveLength(1);

      expect((await requestJson(server, 'DELETE', '/mw/published/bad')).status).toBe(400);
      queryMode = 'missing_mat';
      expect((await requestJson(server, 'DELETE', '/mw/published/99')).status).toBe(404);
      queryMode = 'ok';
      setUser({ sub: '999999', role: 'teacher' });
      expect((await requestJson(server, 'DELETE', '/mw/published/99')).status).toBe(403);
      setUser({ sub: '200001', role: 'teacher' });
      expect((await requestJson(server, 'DELETE', '/mw/published/99')).data.success).toBe(true);

      // File access checks: invalid id, missing perm, missing row, student draft/denied/ok, teacher draft, admin ok.
      expect((await requestJson(server, 'GET', '/mw/published/bad/file')).status).toBe(404);
      allowPerm = false;
      expect((await requestJson(server, 'GET', '/mw/published/99/file')).status).toBe(403);
      allowPerm = true;
      queryMode = 'missing_file';
      expect((await requestJson(server, 'GET', '/mw/published/99/file')).status).toBe(404);

      queryMode = 'draft';
      setUser({ sub: '999999', role: 'teacher' });
      expect((await requestJson(server, 'GET', '/mw/published/99/file')).status).toBe(403);
      setUser({ sub: '400001', role: 'student', student_id: 11 });
      expect((await requestJson(server, 'GET', '/mw/published/99/file')).status).toBe(404);

      queryMode = 'ok';
      studentAccess = false;
      expect((await requestJson(server, 'GET', '/mw/published/99/file')).status).toBe(404);
      studentAccess = true;
      setUser({ sub: '200001', role: 'student', mode: 'teacher_student', source_role: 'teacher', student_id: 11 });
      expect((await requestJson(server, 'GET', '/mw/published/99/file')).data.streamed).toBe(true);

      setUser({ sub: '100001', role: 'reviewer' });
      expect((await requestJson(server, 'GET', '/mw/published/99/file')).data.streamed).toBe(true);
    } finally {
      await new Promise((r) => server.close(r));
    }
  });

  test('covers review routes: send-review, consume link, list/detail/file, and decision', async () => {
    const mockUserRef = { current: { sub: '100001', role: 'admin' } };
    let mode = 'ok';
    const sendReviewInvitation = jest.fn(async () => {
      if (mode === 'mail_fail') throw new Error('SMTP down');
    });

    const tx = {
      _aborted: false,
      begin: jest.fn(async () => {}),
      commit: jest.fn(async () => {}),
      rollback: jest.fn(async () => {
        tx._aborted = true;
      }),
    };
    class MockRequest {
      input() {
        return this;
      }
      async query(text) {
        if (text.includes('CROSS JOIN dbo.employee_accounts')) {
          return mode === 'no_reviewer'
            ? { recordset: [] }
            : {
                recordset: [
                  {
                    submission_id: 1,
                    title: 'SOP',
                    status: 'pending_admin',
                    employee_npk: '300001',
                    fullname: 'Rev',
                    email: 'rev@d.id',
                    course_title: 'ISO',
                  },
                ],
              };
        }
        if (text.includes('OUTPUT INSERTED.reviewer_npk')) {
          return mode === 'expired_link' ? { recordset: [] } : { recordset: [{ reviewer_npk: '300001' }] };
        }
        if (text.includes("role='reviewer' AND status='active'")) {
          return mode === 'inactive_rev'
            ? { recordset: [] }
            : { recordset: [{ employee_npk: '300001', fullname: 'Rev', role: 'reviewer', status: 'active' }] };
        }
        if (text.includes('SELECT @@ROWCOUNT AS affected')) {
          return { recordset: [{ affected: mode === 'already' ? 0 : 1 }] };
        }
        if (text.includes('SELECT file_path FROM dbo.material_submissions')) {
          return mode === 'not_found' ? { recordset: [] } : { recordset: [{ file_path: 'sop.pdf' }] };
        }
        if (text.includes('FROM dbo.material_submissions ms')) {
          return mode === 'not_found'
            ? { recordset: [] }
            : { recordset: [{ submission_id: 5, title: 'SOP', file_path: 'sop.pdf', status: 'pending_review' }] };
        }
        return { recordset: [] };
      }
    }
    class MockTransaction {
      begin() {
        tx._aborted = false;
        return tx.begin();
      }
      commit() {
        return tx.commit();
      }
      rollback() {
        return tx.rollback();
      }
    }

    jest.doMock('../../src/config/env', () => ({
      REVIEW_PORTAL_URL: 'http://127.0.0.1:5173/',
      JWT_SECRET: 'test-jwt-secret-1234567890123456',
      JWT_ISSUER: 'dls',
      JWT_AUDIENCE: 'dls-web',
    }));
    jest.doMock('../../src/config/database', () => ({
      sql: {
        BigInt: 'BigInt',
        Bit: 'Bit',
        Char: () => 'Char',
        VarChar: () => 'VarChar',
        NVarChar: () => 'NVarChar',
        DateTime2: 'DateTime2',
        Request: MockRequest,
        Transaction: MockTransaction,
      },
      pool: { request: () => new MockRequest() },
    }));
    jest.doMock('../../src/middleware/auth', () => ({
      authenticate: (req, _res, next) => {
        req.user = mockUserRef.current;
        next();
      },
      requirePermission: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/services/mail/review-mail', () => ({ sendReviewInvitation }));
    jest.doMock('../../src/routes/material-workflow/helpers', () => ({
      sendStoredFile: (res) => res.status(200).json({ streamed: true }),
    }));

    const { registerReviewRoutes } = require('../../src/routes/material-workflow/review');
    const { app } = createTestApp(registerReviewRoutes, mockUserRef);
    const server = app.listen(0);
    try {
      expect(
        (await requestJson(server, 'POST', '/mw/submissions/bad/send-review', { reviewerEmail: 'x' })).status
      ).toBe(400);
      mode = 'no_reviewer';
      expect(
        (await requestJson(server, 'POST', '/mw/submissions/1/send-review', { reviewerEmail: 'rev@d.id' })).status
      ).toBe(409);
      mode = 'ok';
      expect(
        (await requestJson(server, 'POST', '/mw/submissions/1/send-review', { reviewerEmail: 'rev@d.id' })).data.sent
      ).toBe(true);
      mode = 'mail_fail';
      expect(
        (await requestJson(server, 'POST', '/mw/submissions/1/send-review', { reviewerEmail: 'rev@d.id' })).status
      ).toBe(503);

      const goodToken = crypto.randomBytes(32).toString('base64url');
      expect((await requestJson(server, 'POST', '/mw/links/short/consume')).status).toBe(404);
      mode = 'expired_link';
      expect((await requestJson(server, 'POST', `/mw/links/${goodToken}/consume`)).status).toBe(410);
      mode = 'inactive_rev';
      expect((await requestJson(server, 'POST', `/mw/links/${goodToken}/consume`)).status).toBe(410);
      mode = 'ok';
      expect((await requestJson(server, 'POST', `/mw/links/${goodToken}/consume`)).data.token).toBeTruthy();

      expect((await requestJson(server, 'GET', '/mw/reviewer/submissions')).data.submissions).toHaveLength(1);
      expect((await requestJson(server, 'GET', '/mw/reviewer/submissions/bad')).status).toBe(400);
      mode = 'not_found';
      expect((await requestJson(server, 'GET', '/mw/reviewer/submissions/5')).status).toBe(404);
      expect((await requestJson(server, 'GET', '/mw/reviewer/submissions/5/file')).status).toBe(404);
      mode = 'ok';
      expect((await requestJson(server, 'GET', '/mw/reviewer/submissions/5')).data.submission.fileUrl).toContain(
        '/file'
      );
      expect((await requestJson(server, 'GET', '/mw/reviewer/submissions/bad/file')).status).toBe(400);
      expect((await requestJson(server, 'GET', '/mw/reviewer/submissions/5/file')).data.streamed).toBe(true);

      expect(
        (
          await requestJson(server, 'POST', '/mw/reviewer/submissions/5/decision', {
            decision: 'rejected',
            comment: 'a',
          })
        ).status
      ).toBe(400);
      mode = 'already';
      expect(
        (await requestJson(server, 'POST', '/mw/reviewer/submissions/5/decision', { decision: 'approved' })).status
      ).toBe(409);
      mode = 'ok';
      expect(
        (await requestJson(server, 'POST', '/mw/reviewer/submissions/5/decision', { decision: 'approved' })).data
          .updated
      ).toBe(true);
      expect(
        (
          await requestJson(server, 'POST', '/mw/reviewer/submissions/5/decision', {
            decision: 'rejected',
            comment: 'Perbaiki slide 3',
          })
        ).data.status
      ).toBe('rejected');
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});
