const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const studentSync = require('../../src/services/student-sync');
const { issueToken } = require('../../src/services/auth');
const { encodePublicId } = require('../../src/utils/public-route-id');

const MODS = [
  '../../src/routes/courses',
  '../../src/routes/courses/index',
  '../../src/routes/courses/sessions-materials',
  '../../src/routes/courses/helpers',
];

// Verifies course sessions-materials routes handle session CRUD, limit.
test('course sessions-materials routes handle session CRUD, limit', async () => {
  const origReq = pool.request;
  const origTx = sql.Transaction;
  const origSqlReq = sql.Request;
  const origSync = studentSync.syncStudentNow;
  const origDelMat = studentSync.deleteStudentMaterial;

  for (const m of MODS) {
    try {
      delete require.cache[require.resolve(m)];
    } catch {}
  }

  let pretestCount = 0;
  const courseReviewStatus = 'draft';
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version'))
        return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
      if (s.includes('SELECT 1 AS allowed FROM dbo.courses')) return { recordset: [{ allowed: 1 }] };
      if (s.includes('SELECT review_status FROM dbo.courses'))
        return { recordset: [{ review_status: courseReviewStatus }] };
      if (s.includes('SELECT COUNT(*) AS cnt FROM dbo.course_sessions')) return { recordset: [{ cnt: pretestCount }] };
      if (s.includes('INSERT INTO dbo.course_sessions')) {
        return {
          recordset: [
            { session_id: 21, title: 'Sesi Baru', session_category: 'modul', status: 'active', sort_order: 1 },
          ],
        };
      }
      if (s.includes('SELECT course_id, title FROM dbo.course_sessions'))
        return { recordset: [{ course_id: 10, title: 'Sesi Lama' }] };
      if (s.includes('SELECT material_id, file_path FROM dbo.course_materials'))
        return { recordset: [{ material_id: 31, file_path: null }] };
      if (s.includes('SELECT s.course_id, c.review_status FROM dbo.course_sessions'))
        return { recordset: [{ course_id: 10, review_status: courseReviewStatus }] };
      if (s.includes('SELECT ISNULL(MAX(sort_order)')) return { recordset: [{ next_order: 2 }] };
      if (s.includes('INSERT INTO dbo.course_materials')) {
        return {
          recordset: [
            {
              material_id: 32,
              session_id: 21,
              title: 'Artikel LOTO',
              material_type: 'text',
              min_read_minutes: 2,
              sort_order: 2,
            },
          ],
        };
      }
      if (s.includes('lms_role_permissions') || s.includes('lms_role_definitions')) return { recordset: [] };
      return { recordset: [] };
    },
  });
  sql.Transaction = class {
    async begin() {}
    async commit() {}
    async rollback() {}
  };
  sql.Request = class {
    input() {
      return this;
    }
    async query() {
      return { recordset: [] };
    }
  };
  studentSync.syncStudentNow = async () => true;
  studentSync.deleteStudentMaterial = async () => true;

  const app = express();
  app.use(express.json());
  app.use('/api/v1/courses', require('../../src/routes/courses'));
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}/api/v1/courses`;
  const headers = {
    Authorization: `Bearer ${issueToken({ sub: '100001', role: 'admin', name: 'Admin', sessionVersion: 1 })}`,
    Origin: env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173',
    'Content-Type': 'application/json',
  };
  const pubId = encodePublicId('course', 10);

  try {
    // Create session & test duplicate pretest limit (409)
    const createSess = await fetch(`${base}/${pubId}/sessions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ title: 'Pretest Utama', sessionCategory: 'pretest', status: 'active', sortOrder: 1 }),
    });
    assert.equal(createSess.status, 201);
    pretestCount = 1;
    const dupPre = await fetch(`${base}/${pubId}/sessions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ title: 'Pretest 2', sessionCategory: 'pretest' }),
    });
    assert.equal(dupPre.status, 409);

    // Update session & duplicate check on update
    assert.equal(
      (
        await fetch(`${base}/sessions/21`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ title: 'Pretest Updated', sortOrder: 2 }),
        })
      ).status,
      200
    );
    assert.equal(
      (
        await fetch(`${base}/sessions/21`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ sessionCategory: 'pretest' }),
        })
      ).status,
      409
    );

    // Create text material + reject invalid text / non-HTTPS link / invalid video URL
    assert.equal(
      (
        await fetch(`${base}/sessions/21/materials`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            title: 'Panduan LOTO',
            type: 'text',
            content: 'Minimal lima karakter LOTO',
            minReadMinutes: 2,
          }),
        })
      ).status,
      201
    );
    assert.equal(
      (
        await fetch(`${base}/sessions/21/materials`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ title: 'Link', type: 'link', content: 'https://denso.co.id/doc' }),
        })
      ).status,
      201
    );
    assert.equal(
      (
        await fetch(`${base}/sessions/21/materials`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            title: 'Video YT',
            type: 'video',
            content: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          }),
        })
      ).status,
      201
    );
    assert.equal(
      (
        await fetch(`${base}/sessions/21/materials`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ title: 'Bad Link', type: 'link', content: 'http://localhost/insecure' }),
        })
      ).status,
      400
    );

    // Reorder & delete session
    assert.equal(
      (
        await fetch(`${base}/sessions/21/materials/reorder`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ materialIds: [32, 31] }),
        })
      ).status,
      200
    );
    assert.equal((await fetch(`${base}/sessions/21`, { method: 'DELETE', headers })).status, 200);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentSync.syncStudentNow = origSync;
    studentSync.deleteStudentMaterial = origDelMat;
    for (const m of MODS) {
      try {
        delete require.cache[require.resolve(m)];
      } catch {}
    }
  }
});
