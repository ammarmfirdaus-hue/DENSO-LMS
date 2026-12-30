const { test, describe, expect } = require('@jest/globals');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-only-jwt-secret-key-at-least-32-chars!!';
process.env.JWT_ISSUER = process.env.JWT_ISSUER || 'dls-admin-teacher-api';
process.env.JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'dls-admin-teacher-web';
process.env.FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173';

const env = require('../../src/config/env');
const { sql, pool } = require('../../src/config/database');
const coursesRouter = require('../../src/routes/courses');
const { errorHandler } = require('../../src/middleware/errors');

function makeToken(
  payload = {
    sub: '100001',
    role: 'admin',
    permissions: ['courses.manage_sessions', 'materials.submit', 'courses.create'],
  }
) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  })}`;
}

async function withCoursesApp(fn) {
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

describe('courses/sessions-materials edge validation and lock guards', () => {
  // validates material upload inputs and edge cases.
  test('validates material upload inputs and edge cases', async () => {
    const origReq = pool.request;
    const origTxBegin = sql.Transaction.prototype.begin;
    const origTxCommit = sql.Transaction.prototype.commit;
    const origTxRollback = sql.Transaction.prototype.rollback;
    const origReqQuery = sql.Request.prototype.query;

    let reviewStatus = 'draft';
    const sessionFound = true;
    let materialFound = true;
    let txFail = false;

    pool.request = () => ({
      input() {
        return this;
      },
      async query(sqlText) {
        const q = String(sqlText);
        if (q.includes('session_version')) {
          return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
        }
        if (q.includes('FROM dbo.course_sessions s')) {
          return { recordset: sessionFound ? [{ course_id: 10, review_status: reviewStatus }] : [] };
        }
        if (q.includes('AS allowed')) return { recordset: [{ allowed: 1 }] };
        if (q.includes('FROM dbo.course_materials m')) {
          return {
            recordset: materialFound
              ? [
                  {
                    material_id: 5,
                    file_path: null,
                    original_file_name: null,
                    course_id: 10,
                    review_status: reviewStatus,
                  },
                ]
              : [],
          };
        }
        if (q.includes('SELECT @@ROWCOUNT AS affected')) return { recordset: [{ affected: 0 }] };
        return { recordset: [] };
      },
    });

    sql.Transaction.prototype.begin = async () => {};
    sql.Transaction.prototype.commit = async () => {};
    sql.Transaction.prototype.rollback = async () => {};
    sql.Request.prototype.query = async () => {
      if (txFail) throw new Error('Deadlock');
      return { recordset: [] };
    };

    try {
      await withCoursesApp(async (base) => {
        const headers = {
          Authorization: makeToken(),
          Origin: env.FRONTEND_ORIGIN,
          'Content-Type': 'application/json',
        };

        // 1. Material creation validation errors
        expect(
          (
            await fetch(`${base}/sessions/bad/materials`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ title: 'Ab', type: 'text', content: 'Hello world' }),
            })
          ).status
        ).toBe(400);

        expect(
          (
            await fetch(`${base}/sessions/1/materials`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ title: 'Materi Teks', type: 'text', content: 'abc' }),
            })
          ).status
        ).toBe(400);

        expect(
          (
            await fetch(`${base}/sessions/1/materials`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ title: 'Materi Link', type: 'link', content: 'http://insecure.test' }),
            })
          ).status
        ).toBe(400);

        expect(
          (
            await fetch(`${base}/sessions/1/materials`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ title: 'Materi Video', type: 'video', content: 'https://evil.test/vid' }),
            })
          ).status
        ).toBe(400);

        expect(
          (
            await fetch(`${base}/sessions/1/materials`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ title: 'Materi PDF', type: 'pdf', content: '' }),
            })
          ).status
        ).toBe(400);

        // 2. Locked session rejects material POST & reorder PUT
        reviewStatus = 'published';
        expect(
          (
            await fetch(`${base}/sessions/1/materials`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ title: 'Materi Teks', type: 'text', content: 'Valid content here' }),
            })
          ).status
        ).toBe(409);

        expect(
          (
            await fetch(`${base}/sessions/1/materials/reorder`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({ materialIds: [5, 6] }),
            })
          ).status
        ).toBe(409);

        // 3. Reorder invalid payload (400), rollback on DB failure (500), and success (200)
        expect(
          (
            await fetch(`${base}/sessions/1/materials/reorder`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({ materialIds: [] }),
            })
          ).status
        ).toBe(400);

        reviewStatus = 'draft';
        txFail = true;
        expect(
          (
            await fetch(`${base}/sessions/1/materials/reorder`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({ materialIds: [5, 6] }),
            })
          ).status
        ).toBe(500);

        txFail = false;
        expect(
          (
            await fetch(`${base}/sessions/1/materials/reorder`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({ materialIds: [5, 6] }),
            })
          ).status
        ).toBe(200);

        // 4. PUT /materials/:id invalid, missing, locked, and valid text update
        expect(
          (
            await fetch(`${base}/materials/bad`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({ title: 'Update', type: 'text', content: 'Valid body text' }),
            })
          ).status
        ).toBe(400);

        materialFound = false;
        expect(
          (
            await fetch(`${base}/materials/5`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({ title: 'Update', type: 'text', content: 'Valid body text' }),
            })
          ).status
        ).toBe(404);

        materialFound = true;
        reviewStatus = 'pending_review';
        expect(
          (
            await fetch(`${base}/materials/5`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({ title: 'Update', type: 'text', content: 'Valid body text' }),
            })
          ).status
        ).toBe(409);

        reviewStatus = 'draft';
        expect(
          (
            await fetch(`${base}/materials/5`, {
              method: 'PUT',
              headers,
              body: JSON.stringify({ title: 'Update', type: 'text', content: 'Valid body text' }),
            })
          ).status
        ).toBe(200);

        // 5. DELETE /materials/:id bad id -> 400
        expect((await fetch(`${base}/materials/bad`, { method: 'DELETE', headers })).status).toBe(400);
      });
    } finally {
      pool.request = origReq;
      sql.Transaction.prototype.begin = origTxBegin;
      sql.Transaction.prototype.commit = origTxCommit;
      sql.Transaction.prototype.rollback = origTxRollback;
      sql.Request.prototype.query = origReqQuery;
    }
  });
});
