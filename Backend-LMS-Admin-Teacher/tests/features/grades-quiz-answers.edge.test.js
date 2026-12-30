// Grades edge tests: answer-file proxy guards for filename format, ownership, and pool availability.
const { test, describe, expect, afterEach } = require('@jest/globals');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-only-jwt-secret-key-at-least-32-chars!!';
process.env.JWT_ISSUER = process.env.JWT_ISSUER || 'dls-admin-teacher-api';
process.env.JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'dls-admin-teacher-web';
process.env.FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173';

const env = require('../../src/config/env');
const db = require('../../src/config/database');
const studentAuth = require('../../src/services/student-auth');
const gradesRouter = require('../../src/routes/grades');
const { errorHandler } = require('../../src/middleware/errors');

function makeToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  })}`;
}

// Guards the GET /answer-file route across auth, ownership, and data-source failures.
describe('grades/quiz-answers file proxy and question score guards', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  // Invalid filenames 404; missing student pool, unknown question course, and non-owner teachers return 403/404.
  test('enforces filename format, teacher ownership, and edge cases', async () => {
    let teacherOwnsCourse = false;
    let questionCourseFound = true;
    let poolAvailable = true;

    jest.spyOn(db.pool, 'request').mockImplementation(() => ({
      input() {
        return this;
      },
      async query(sqlText) {
        const q = String(sqlText);
        if (q.includes('session_version')) {
          return { recordset: [{ employee_npk: '300001', role: 'teacher', status: 'active', session_version: 1 }] };
        }
        if (q.includes('FROM dbo.courses')) {
          return { recordset: teacherOwnsCourse ? [{ ok: 1 }] : [] };
        }
        return { recordset: [] };
      },
    }));

    jest.spyOn(studentAuth, 'getStudentManagementPool').mockImplementation(() =>
      poolAvailable
        ? {
            async execute() {
              return [questionCourseFound ? [{ course_code: 'DX-01' }] : []];
            },
          }
        : null
    );

    const app = express();
    app.use('/api/v1/grades', gradesRouter);
    app.use(errorHandler);
    const server = await new Promise((resolve) => {
      const s = http.createServer(app);
      s.listen(0, '127.0.0.1', () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}/api/v1/grades`;
    const auth = makeToken({ sub: '300001', role: 'teacher', permissions: ['grades.view'] });

    try {
      // 1. Invalid filename -> 404
      expect((await fetch(`${base}/answer-file/..%2Fetc%2Fpasswd`, { headers: { Authorization: auth } })).status).toBe(
        404
      );

      const validName = 'qa_12_34_0123456789abcdef.pdf';

      // 2. Teacher with student pool unavailable -> 403
      poolAvailable = false;
      expect((await fetch(`${base}/answer-file/${validName}`, { headers: { Authorization: auth } })).status).toBe(403);

      // 3. Question course missing -> 404
      poolAvailable = true;
      questionCourseFound = false;
      expect((await fetch(`${base}/answer-file/${validName}`, { headers: { Authorization: auth } })).status).toBe(404);

      // 4. Teacher does not own course -> 403
      questionCourseFound = true;
      teacherOwnsCourse = false;
      expect((await fetch(`${base}/answer-file/${validName}`, { headers: { Authorization: auth } })).status).toBe(403);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
