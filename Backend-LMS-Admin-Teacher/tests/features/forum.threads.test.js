const { test, describe, expect, beforeEach, afterEach } = require('@jest/globals');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-only-jwt-secret-key-at-least-32-chars!!';
process.env.JWT_ISSUER = process.env.JWT_ISSUER || 'dls-admin-teacher-api';
process.env.JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'dls-admin-teacher-web';
process.env.FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173';

const env = require('../../src/config/env');
const { sql, pool } = require('../../src/config/database');
const studentAuth = require('../../src/services/student-auth');
const forumRouter = require('../../src/routes/forum');
const { errorHandler } = require('../../src/middleware/errors');

function makeToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  })}`;
}

async function withForumApp(fn) {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/forum', forumRouter);
  app.use(errorHandler);
  const server = await new Promise((resolve) => {
    const s = http.createServer(app);
    s.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api/v1/forum`;
  try {
    await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe('forum thread creation, moderation, replies, and likes', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  // handles management and student thread creation and edge cases.
  test('handles management and student thread creation and edge cases', async () => {
    let forumOpen = 1;
    let threadStatus = 'visible';
    const sessionAccessible = true;
    let identityPresent = true;

    jest.spyOn(studentAuth, 'studentHasCourseAccess').mockImplementation(async () => sessionAccessible);
    jest.spyOn(studentAuth, 'studentHasSessionAccess').mockImplementation(async () => sessionAccessible);
    jest.spyOn(studentAuth, 'isStudentSessionActive').mockResolvedValue(true);
    jest
      .spyOn(studentAuth, 'getStudentIdentity')
      .mockImplementation(async () =>
        identityPresent ? { npk: '400001', fullname: 'Dina Student', role: 'student' } : null
      );

    jest.spyOn(pool, 'request').mockImplementation(() => {
      const req = {
        input() {
          return req;
        },
        async query(sqlText) {
          const q = String(sqlText);
          if (q.includes('session_version')) {
            return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
          }
          if (q.includes('AS allowed')) return { recordset: [{ allowed: sessionAccessible ? 1 : 0 }] };
          if (q.includes('FROM dbo.employee_accounts')) {
            return { recordset: identityPresent ? [{ npk: '100001', name: 'Admin LMS', role: 'admin' }] : [] };
          }
          if (q.includes('AS is_open')) return { recordset: [{ is_open: forumOpen }] };
          if (q.includes('INSERT INTO dbo.forum_threads')) return { recordset: [{ thread_id: 91 }] };
          if (q.includes('FROM dbo.forum_threads') && q.includes('WHERE thread_id=@id')) {
            return {
              recordset: sessionAccessible
                ? [{ thread_id: 91, course_code: 'DX-01', session_code: 'MOD-1', status: threadStatus }]
                : [],
            };
          }
          if (q.includes('FROM dbo.forum_replies') && q.includes('WHERE reply_id=@id')) {
            return { recordset: [{ thread_id: 91 }] };
          }
          return { recordset: [] };
        },
      };
      return req;
    });

    const adminTok = makeToken({
      sub: '100001',
      role: 'admin',
      permissions: ['forum.view', 'forum.moderate', 'forum.participate'],
    });
    const studentTok = makeToken({ sub: '400001', role: 'student', student_id: 1, name: 'Dina Student' });
    const adminHeaders = { Authorization: adminTok, Origin: env.FRONTEND_ORIGIN, 'Content-Type': 'application/json' };
    const studentHeaders = {
      Authorization: studentTok,
      Origin: env.FRONTEND_ORIGIN,
      'Content-Type': 'application/json',
    };

    await withForumApp(async (base) => {
      // 1. Staff endpoint guards
      expect(
        (
          await fetch(`${base}/management/threads`, {
            method: 'POST',
            headers: studentHeaders,
            body: JSON.stringify({ courseCode: 'DX-01', sessionCode: 'MOD-1', title: 'Topik 1', body: 'Halo' }),
          })
        ).status
      ).toBe(403);

      expect(
        (
          await fetch(`${base}/management/threads`, {
            method: 'POST',
            headers: adminHeaders,
            body: JSON.stringify({ courseCode: 'DX-01', sessionCode: 'MOD-1', title: 'ab', body: '' }),
          })
        ).status
      ).toBe(400);

      expect(
        (
          await fetch(`${base}/management/threads`, {
            method: 'POST',
            headers: adminHeaders,
            body: JSON.stringify({
              courseCode: 'DX-01',
              sessionCode: 'MOD-1',
              title: 'Diskusi Modul',
              body: 'Isi topik',
            }),
          })
        ).status
      ).toBe(201);

      // 2. Student endpoint: forbidden for staff, closed forum returns 423, inactive identity 401, open returns 201
      expect(
        (
          await fetch(`${base}/courses/DX-01/sessions/MOD-1/threads`, {
            method: 'POST',
            headers: adminHeaders,
            body: JSON.stringify({ title: 'Staf coba student', body: 'Halo' }),
          })
        ).status
      ).toBe(403);

      forumOpen = 0;
      const closedRes = await fetch(`${base}/courses/DX-01/sessions/MOD-1/threads`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({ title: 'Tanya LOTO', body: 'Mohon penjelasan' }),
      });
      expect(closedRes.status).toBe(423);
      expect((await closedRes.json()).error.code).toBe('FORUM_CLOSED');

      forumOpen = 1;
      identityPresent = false;
      expect(
        (
          await fetch(`${base}/courses/DX-01/sessions/MOD-1/threads`, {
            method: 'POST',
            headers: studentHeaders,
            body: JSON.stringify({ title: 'Tanya LOTO', body: 'Mohon penjelasan' }),
          })
        ).status
      ).toBe(401);

      identityPresent = true;
      const okStudentRes = await fetch(`${base}/courses/DX-01/sessions/MOD-1/threads`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({ title: 'Tanya LOTO', body: 'Mohon penjelasan' }),
      });
      expect(okStudentRes.status).toBe(201);

      // 3. Moderate thread status
      expect(
        (
          await fetch(`${base}/91/status`, {
            method: 'PATCH',
            headers: studentHeaders,
            body: JSON.stringify({ status: 'locked' }),
          })
        ).status
      ).toBe(403);

      expect(
        (
          await fetch(`${base}/0/status`, {
            method: 'PATCH',
            headers: adminHeaders,
            body: JSON.stringify({ status: 'locked' }),
          })
        ).status
      ).toBe(400);

      expect(
        (
          await fetch(`${base}/91/status`, {
            method: 'PATCH',
            headers: adminHeaders,
            body: JSON.stringify({ status: 'locked' }),
          })
        ).status
      ).toBe(200);

      // 4. Reply on locked thread returns 423 THREAD_CLOSED
      threadStatus = 'locked';
      const lockedReplyRes = await fetch(`${base}/threads/91/replies`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({ body: 'Coba balas' }),
      });
      expect(lockedReplyRes.status).toBe(423);

      // 5. Like reply atomically + invalid upload filename returns 404
      threadStatus = 'visible';
      jest.spyOn(sql.Transaction.prototype, 'begin').mockResolvedValue();
      jest.spyOn(sql.Transaction.prototype, 'commit').mockResolvedValue();
      jest.spyOn(sql.Transaction.prototype, 'rollback').mockResolvedValue();
      jest.spyOn(sql.Request.prototype, 'query').mockResolvedValue({
        recordset: [{ liked: 1, likes_count: 3 }],
      });
      const likeRes = await fetch(`${base}/likes`, {
        method: 'POST',
        headers: studentHeaders,
        body: JSON.stringify({ targetType: 'reply', targetId: 501 }),
      });
      expect(likeRes.status).toBe(200);

      expect(
        (
          await fetch(`${base}/uploads/not-a-uuid.png`, {
            headers: { Authorization: adminTok },
          })
        ).status
      ).toBe(404);
    });
  });
});
