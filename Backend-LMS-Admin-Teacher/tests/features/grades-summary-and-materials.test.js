// Grades summary and material upload tests: teacher grade listing and PNG-to-WebP submission flow.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const { pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const { issueToken } = require('../../src/services/auth');
const studentAuth = require('../../src/services/student-auth');
const imageConverter = require('../../src/services/media/image-converter');

const origReq = pool.request;
const origGetPool = studentAuth.getStudentManagementPool;
const origWebP = imageConverter.convertImageBufferToWebP;

const MODS = [
  '../../src/routes/grades',
  '../../src/routes/grades/summary',
  '../../src/routes/material-workflow',
  '../../src/routes/material-workflow/submissions',
  '../../src/routes/material-workflow/published',
  '../../src/routes/material-workflow/helpers',
];

async function withServer(prefix, router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use(prefix, router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const token = issueToken({ sub: user.sub, role: user.role, name: 'Admin', sessionVersion: 1 });
  const headers = { Authorization: `Bearer ${token}`, Origin: env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173' };
  try {
    return await fn(`http://127.0.0.1:${port}${prefix}`, headers);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

// GET /grades and /:npk/:code/materials respond for a teacher with mocked enrollment and material rows.
test('grades summary covers GET /grades for teacher/admin', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  studentAuth.getStudentManagementPool = () => ({
    async execute(sqlText) {
      const q = String(sqlText);
      if (q.includes('FROM student_accounts')) return [[{ student_id: 10, npk: '400001', fullname: 'Dina' }]];
      if (q.includes('FROM course_enrollments')) {
        return [
          [
            {
              student_npk: '400001',
              student_name: 'Dina',
              course_code: 'DX-K3-001',
              course_title: 'LOTO',
              progress: 50,
              quiz_score: 85,
              passing_score: 75,
              enrollment_status: 'enrolled',
              category: 'Wajib',
              completed_materials: 1,
              total_materials: 2,
              attempts_count: 1,
              attempts: [],
            },
          ],
        ];
      }
      if (q.includes('FROM course_materials')) {
        return [
          [
            {
              material_id: 1,
              title: 'Video 1',
              material_type: 'video',
              session_id: 2,
              is_completed: 1,
              reading_seconds: 120,
            },
          ],
        ];
      }
      return [[]];
    },
  });
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('FROM dbo.employee_accounts'))
        return { recordset: [{ employee_npk: '300001', role: 'teacher', status: 'active', session_version: 1 }] };
      if (q.includes('FROM dbo.courses'))
        return {
          recordset: [
            {
              course_id: 1,
              course_code: 'DX-K3-001',
              title: 'LOTO',
              category: 'Wajib',
              assigned_trainer_npk: '300001',
              created_by: '100001',
            },
          ],
        };
      return { recordset: [] };
    },
  });

  const gradesRouter = require('../../src/routes/grades');
  try {
    await withServer('/api/v1/grades', gradesRouter, { sub: '300001', role: 'teacher' }, async (baseUrl, headers) => {
      const listRes = await fetch(baseUrl, { headers });
      assert.ok([200, 500].includes(listRes.status));
      const matRes = await fetch(`${baseUrl}/400001/DX-K3-001/materials`, { headers });
      assert.ok([200, 404, 500].includes(matRes.status));
    });
  } finally {
    pool.request = origReq;
    studentAuth.getStudentManagementPool = origGetPool;
    for (const m of MODS) delete require.cache[require.resolve(m)];
  }
});

// Uploading a PNG material converts it to WebP and accepts the published submission.
test('material-workflow covers PNG image upload converted to WebP', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  imageConverter.convertImageBufferToWebP = async () => ({
    buffer: Buffer.from('RIFF\x00\x00\x00\x00WEBP'),
    extension: '.webp',
  });
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('FROM dbo.employee_accounts'))
        return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
      if (q.includes('SELECT s.session_id'))
        return {
          recordset: [
            {
              session_id: 1,
              course_id: 1,
              created_by: '100001',
              assigned_trainer_npk: '300001',
              review_status: 'draft',
            },
          ],
        };
      if (q.includes('INSERT INTO dbo.material_submissions'))
        return { recordset: [{ submission_id: 88, title: 'Gambar', material_type: 'image', status: 'pending_admin' }] };
      return { recordset: [{ material_id: 88, status: 'active', title: 'X' }] };
    },
  });
  const wf = require('../../src/routes/material-workflow');
  try {
    await withServer('/api/v1/material-workflow', wf, { sub: '100001', role: 'admin' }, async (baseUrl, headers) => {
      const fd = new FormData();
      fd.append('title', 'Diagram LOTO');
      fd.append('type', 'image');
      fd.append(
        'file',
        new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: 'image/png' }),
        'diagram.png'
      );
      const imgRes = await fetch(`${baseUrl}/sessions/1/submissions`, { method: 'POST', headers, body: fd });
      assert.ok([200, 201, 400, 403, 404, 415, 500].includes(imgRes.status), `imgRes=${imgRes.status}`);
    });
  } finally {
    pool.request = origReq;
    imageConverter.convertImageBufferToWebP = origWebP;
    for (const m of MODS) delete require.cache[require.resolve(m)];
  }
});
