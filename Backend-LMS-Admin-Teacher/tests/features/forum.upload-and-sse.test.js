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
const { publishForumEvent } = require('../../src/services/events/forum-events');
const { errorHandler } = require('../../src/middleware/errors');

function signToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  })}`;
}

describe('forum SSE stream and limit guards', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  // Verifies streams SSE ready/forum events and rejects invalid or >3.
  test('streams SSE ready/forum events and rejects invalid or >3', async () => {
    let accessible = false;
    jest.spyOn(studentAuth, 'studentHasCourseAccess').mockImplementation(async () => accessible);
    jest.spyOn(studentAuth, 'studentHasSessionAccess').mockImplementation(async () => accessible);
    jest.spyOn(pool, 'request').mockImplementation(() => ({
      input() {
        return this;
      },
      async query(sqlText) {
        const q = String(sqlText);
        if (q.includes('session_version')) {
          return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
        }
        if (q.includes('AS allowed')) return { recordset: accessible ? [{ allowed: 1 }] : [] };
        return { recordset: [] };
      },
    }));

    const app = express();
    app.use('/api/v1/forum', forumRouter);
    app.use(errorHandler);
    const server = await new Promise((resolve) => {
      const s = http.createServer(app);
      s.listen(0, '127.0.0.1', () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}/api/v1/forum`;
    const auth = signToken({ sub: '100001', role: 'admin', permissions: ['forum.view'] });

    try {
      // 1. Inaccessible session -> 404
      expect(
        (
          await fetch(`${base}/events?courseCode=DX-01&sessionCode=MOD-1`, {
            headers: { Authorization: auth },
          })
        ).status
      ).toBe(404);

      // 2. Open 3 SSE streams and receive published event, 4th stream returns 429 STREAM_LIMIT
      accessible = true;
      const openReqs = [];
      for (let i = 0; i < 3; i += 1) {
        const r = await new Promise((resolve, reject) => {
          const req = http.get(
            `${base}/events?courseCode=DX-01&sessionCode=MOD-1`,
            {
              headers: { Authorization: auth },
            },
            (res) => {
              res.once('data', () => resolve({ req, res }));
            }
          );
          req.on('error', reject);
        });
        openReqs.push(r);
      }

      const nextChunkPromise = new Promise((resolve) => {
        openReqs[0].res.on('data', (buf) => {
          const txt = buf.toString();
          if (txt.includes('event: forum')) resolve(txt);
        });
      });
      publishForumEvent({ courseCode: 'DX-01', sessionCode: 'MOD-1', type: 'thread_created', threadId: 5 });
      expect(await nextChunkPromise).toContain('thread_created');

      const fourthRes = await fetch(`${base}/events?courseCode=DX-01&sessionCode=MOD-1`, {
        headers: { Authorization: auth },
      });
      expect(fourthRes.status).toBe(429);

      for (const r of openReqs) {
        r.res.destroy();
        r.req.destroy();
      }
      await new Promise((r) => setTimeout(r, 30));
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});
