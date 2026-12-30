// Material submission route tests: file download, owner-only delete, published delete rollback, and admin reject validation.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const { issueToken } = require('../../src/services/auth');
const studentSync = require('../../src/services/student-sync');

const origReq = pool.request;
const origTx = sql.Transaction;
const origSqlReq = sql.Request;
const origDelMat = studentSync.deleteStudentMaterial;

const MODS = [
  '../../src/routes/material-workflow',
  '../../src/routes/material-workflow/submissions',
  '../../src/routes/material-workflow/helpers',
];

async function withServer(router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/materials', router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const token = issueToken({ sub: user.sub, role: user.role, name: 'Test User', sessionVersion: 1 });
  const headers = {
    Authorization: `Bearer ${token}`,
    Origin: env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173',
    'Content-Type': 'application/json',
  };
  try {
    return await fn(`http://127.0.0.1:${port}/api/v1/materials`, headers);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

function restoreAll() {
  pool.request = origReq;
  sql.Transaction = origTx;
  sql.Request = origSqlReq;
  studentSync.deleteStudentMaterial = origDelMat;
  for (const m of MODS) delete require.cache[require.resolve(m)];
}

const { uploadDirectory } = require('../../src/middleware/material-upload');

// Exercises 400/404 validation, 200 file download, 403 non-owner delete, 200 published delete, and 500 on transaction failure.
test('material-workflow submissions covers 404 and edge cases', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  fs.mkdirSync(uploadDirectory, { recursive: true });
  const dummyFile = `test_sub_${Date.now()}.txt`;
  const dummyFull = path.join(uploadDirectory, dummyFile);
  fs.writeFileSync(dummyFull, 'hello submission');

  let mode = 'not_found';
  let roleMode = 'teacher';
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (String(q).includes('session_version'))
        return {
          recordset: [
            {
              employee_npk: roleMode === 'admin' ? '100001' : '300001',
              role: roleMode,
              status: 'active',
              session_version: 1,
            },
          ],
        };
      if (mode === 'not_found') return { recordset: [] };
      if (mode === 'file_ok') return { recordset: [{ file_path: dummyFile, original_file_name: 'note.txt' }] };
      if (mode === 'del_forbidden')
        return {
          recordset: [
            {
              submission_id: 1,
              title: 'M',
              status: 'pending_admin',
              submitted_by: '300999',
              file_path: null,
              published_material_id: null,
            },
          ],
        };
      if (mode === 'del_published')
        return {
          recordset: [
            {
              submission_id: 2,
              title: 'M2',
              status: 'published',
              submitted_by: '300001',
              file_path: dummyFile,
              published_material_id: 88,
            },
          ],
        };
      if (mode === 'del_tx_err')
        return {
          recordset: [
            {
              submission_id: 3,
              title: 'M3',
              status: 'draft',
              submitted_by: '300001',
              file_path: null,
              published_material_id: null,
            },
          ],
        };
      return { recordset: [] };
    },
  });

  studentSync.deleteStudentMaterial = async () => {};
  sql.Transaction = class {
    constructor() {
      this._aborted = false;
    }
    async begin() {}
    async commit() {}
    async rollback() {
      this._aborted = true;
    }
  };
  sql.Request = class {
    input() {
      return this;
    }
    async query(q) {
      if (mode === 'del_tx_err' && String(q).includes('material_submissions')) throw new Error('TX boom');
      return { recordset: [] };
    }
  };

  const router = require('../../src/routes/material-workflow');
  try {
    await withServer(router, { sub: '300001', role: 'teacher' }, async (base, h) => {
      assert.equal((await fetch(`${base}/submissions/abc/file`, { headers: h })).status, 400);
      assert.equal((await fetch(`${base}/submissions/99`, { headers: h })).status, 404);
      assert.equal(
        (
          await fetch(`${base}/submissions/99`, {
            method: 'PUT',
            headers: h,
            body: JSON.stringify({ title: '', type: 'bad' }),
          })
        ).status,
        400
      );
      assert.equal((await fetch(`${base}/submissions/abc`, { method: 'DELETE', headers: h })).status, 400);
      assert.equal((await fetch(`${base}/submissions/99`, { method: 'DELETE', headers: h })).status, 404);

      mode = 'file_ok';
      assert.equal((await fetch(`${base}/submissions/1/file`, { headers: h })).status, 200);

      mode = 'del_forbidden';
      assert.equal((await fetch(`${base}/submissions/1`, { method: 'DELETE', headers: h })).status, 403);

      mode = 'del_published';
      assert.equal((await fetch(`${base}/submissions/2`, { method: 'DELETE', headers: h })).status, 200);

      mode = 'del_tx_err';
      assert.equal((await fetch(`${base}/submissions/3`, { method: 'DELETE', headers: h })).status, 500);
    });

    roleMode = 'admin';
    await withServer(router, { sub: '100001', role: 'admin' }, async (base, h) => {
      assert.equal(
        (
          await fetch(`${base}/submissions/99/admin-reject`, {
            method: 'POST',
            headers: h,
            body: JSON.stringify({ reason: 'x' }),
          })
        ).status,
        400
      );
    });
  } finally {
    if (fs.existsSync(dummyFull)) fs.unlinkSync(dummyFull);
    restoreAll();
  }
});
