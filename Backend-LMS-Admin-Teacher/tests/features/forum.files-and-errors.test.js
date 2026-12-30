const { test, describe, expect, afterEach } = require('@jest/globals');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-only-jwt-secret-key-at-least-32-chars!!';
process.env.JWT_ISSUER = process.env.JWT_ISSUER || 'dls-admin-teacher-api';
process.env.JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'dls-admin-teacher-web';
process.env.FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173';

const env = require('../../src/config/env');
const { pool } = require('../../src/config/database');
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

describe('forum management queries, thread detail, and upload access guards', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  // covers management course/session lookups and edge cases.
  test('covers management course/session lookups and edge cases', async () => {
    const courseAccessible = true;
    const sessionAccessible = true;
    const threadRow = { thread_id: 7, course_code: 'DX-01', session_code: 'MOD-1', status: 'hidden' };
    const attachmentRow = { course_code: 'DX-01', session_code: 'MOD-1', status: 'visible' };

    jest.spyOn(studentAuth, 'studentHasCourseAccess').mockImplementation(async () => courseAccessible);
    jest.spyOn(studentAuth, 'studentHasSessionAccess').mockImplementation(async () => sessionAccessible);
    jest.spyOn(studentAuth, 'isStudentSessionActive').mockResolvedValue(true);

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
          if (q.includes('AS allowed')) return { recordset: courseAccessible ? [{ allowed: 1 }] : [] };
          if (q.includes('FROM dbo.courses'))
            return { recordset: [{ course_id: 1, course_code: 'DX-01', title: 'LOTO' }] };
          if (q.includes('FROM dbo.course_sessions'))
            return { recordset: [{ session_id: 10, title: 'Sesi 1', session_category: 'modul' }] };
          if (q.includes('FROM dbo.forum_threads WHERE attachment_path')) {
            return { recordset: attachmentRow ? [attachmentRow] : [] };
          }
          if (q.includes('FROM dbo.forum_threads WHERE thread_id=@id')) {
            return { recordset: threadRow ? [threadRow] : [] };
          }
          if (q.includes('FROM dbo.forum_threads')) {
            return {
              recordset: [
                { thread_id: 7, course_code: 'DX-01', session_code: 'MOD-1', title: 'T1', status: 'visible' },
              ],
            };
          }
          if (q.includes('FROM dbo.forum_replies')) return { recordset: [] };
          return { recordset: [{ is_open: 1 }] };
        },
      };
      return req;
    });

    const app = express();
    app.use(express.json());
    app.use('/api/v1/forum', forumRouter);
    app.use(errorHandler);
    const server = await new Promise((resolve) => {
      const s = http.createServer(app);
      s.listen(0, '127.0.0.1', () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}/api/v1/forum`;
    const adminAuth = makeToken({
      sub: '100001',
      role: 'admin',
      permissions: ['forum.view', 'forum.moderate', 'forum.participate'],
    });
    const studentAuthTok = makeToken({ sub: '400001', role: 'student', student_id: 1 });

    try {
      // 1. Management catalog & session threads (admin ok, student 403)
      expect((await fetch(`${base}/management/courses`, { headers: { Authorization: studentAuthTok } })).status).toBe(
        403
      );
      expect((await fetch(`${base}/management/courses`, { headers: { Authorization: adminAuth } })).status).toBe(200);
      expect(
        (
          await fetch(`${base}/management/threads?courseCode=DX-01&sessionCode=MOD-1`, {
            headers: { Authorization: adminAuth },
          })
        ).status
      ).toBe(200);
      expect(
        (await fetch(`${base}/courses/DX-01/sessions/MOD-1`, { headers: { Authorization: studentAuthTok } })).status
      ).toBe(200);

      // 2. Hidden thread blocked for student -> 404; invalid id -> 400
      expect((await fetch(`${base}/threads/bad-id`, { headers: { Authorization: adminAuth } })).status).toBe(400);
      expect((await fetch(`${base}/threads/7`, { headers: { Authorization: studentAuthTok } })).status).toBe(404);

      threadRow.status = 'visible';
      expect((await fetch(`${base}/threads/7`, { headers: { Authorization: studentAuthTok } })).status).toBe(200);

      // 3. Valid UUID upload filename when file does not exist on disk -> 404 / next()
      const uuidPng = '11111111-1111-4111-8111-111111111111.png';
      expect((await fetch(`${base}/uploads/${uuidPng}`, { headers: { Authorization: studentAuthTok } })).status).toBe(
        404
      );
      attachmentRow.status = 'hidden';
      expect((await fetch(`${base}/uploads/${uuidPng}`, { headers: { Authorization: studentAuthTok } })).status).toBe(
        404
      );
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
