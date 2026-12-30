const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const sharp = require('sharp');

const mockQuizConn = {
  async beginTransaction() {},
  async query(q) {
    const s = String(q);
    if (s.includes('SELECT course_id FROM courses')) return [[{ course_id: 10 }]];
    if (s.includes('SELECT quiz_id FROM course_quizzes')) return [[{ quiz_id: 301 }]];
    return [{ affectedRows: 1 }];
  },
  async commit() {},
  async rollback() {},
  release() {},
};
const mockQuizStore = {
  async execute() {
    return [[]];
  },
  async query() {
    return [[]];
  },
  async getConnection() {
    return mockQuizConn;
  },
};
jest.mock('../../src/services/quiz-store', () => ({
  getQuizStore: () => mockQuizStore,
  closeQuizStore: async () => {},
}));

process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-only-jwt-secret-key-at-least-32-chars!!';
process.env.JWT_ISSUER = process.env.JWT_ISSUER || 'dls-admin-teacher-api';
process.env.JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'dls-admin-teacher-web';
process.env.FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173';

const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { sql, pool } = require('../../src/config/database');
const studentSync = require('../../src/services/student-sync');
const studentAuth = require('../../src/services/student-auth');
const reviewMail = require('../../src/services/mail/review-mail');

function makeToken(payload = { sub: '100001', role: 'admin', name: 'Admin Test' }) {
  return jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
}

async function withRouter(mountPath, router, tokenPayload, fn) {
  const app = express();
  app.use(express.json());
  app.use(mountPath, router);
  app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: { message: err.message } }));
  const server = await new Promise((resolve) => {
    const s = http.createServer(app);
    s.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}${mountPath}`;
  const tok = makeToken(tokenPayload);
  const headers = { Authorization: `Bearer ${tok}`, Origin: env.FRONTEND_ORIGIN, 'Content-Type': 'application/json' };
  try {
    await fn(base, headers);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

const REVIEW_COURSE_TITLE = 'Course Baru';

function resolveSessionAndMaterialSql(s, reviewStatus) {
  if (s.includes('SELECT 1 AS allowed FROM dbo.courses')) return { recordset: [{ allowed: 1 }] };
  if (s.includes('SELECT review_status FROM dbo.courses')) return { recordset: [{ review_status: reviewStatus }] };
  if (s.includes('FROM dbo.course_sessions s JOIN dbo.courses c'))
    return { recordset: [{ course_id: 22, review_status: reviewStatus }] };
  if (s.includes('FROM dbo.course_materials m JOIN dbo.course_sessions'))
    return {
      recordset: [
        { material_id: 50, file_path: null, original_file_name: null, course_id: 22, review_status: reviewStatus },
      ],
    };
  if (s.includes('SELECT course_id, title FROM dbo.course_sessions'))
    return { recordset: [{ course_id: 22, title: 'Sesi 1' }] };
  if (s.includes('FROM dbo.course_sessions') && !s.includes('COUNT')) {
    return {
      recordset: [
        { session_id: 1, course_id: 22, title: 'Pretest', session_category: 'pretest', status: 'active' },
        { session_id: 2, course_id: 22, title: 'Modul', session_category: 'modul', status: 'active' },
      ],
    };
  }
  if (s.includes('FROM dbo.course_materials'))
    return { recordset: [{ material_id: 50, session_id: 2, title: 'Teks', file_path: null }] };
  if (s.includes('INSERT INTO dbo.course_materials'))
    return {
      recordset: [
        {
          material_id: 55,
          session_id: 2,
          title: 'Materi PDF',
          material_type: 'pdf',
          min_read_minutes: 3,
          sort_order: 1,
        },
      ],
    };
  return null;
}

function resolveCourseReviewQuery(s, state) {
  const simpleRules = [
    ['session_version', () => [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }]],
    ["role='teacher' AND status='active'", () => (state.trainerValid ? [{ valid: 1 }] : [])],
    [
      "role='reviewer'",
      () =>
        s.includes("status='active'")
          ? [{ employee_npk: '200001', fullname: 'Rev Satu', email: 'rev@denso.co.id' }]
          : null,
    ],
    [
      'INSERT INTO dbo.courses',
      () => {
        if (state.dupInsert) {
          const e = new Error('dup');
          e.number = 2627;
          throw e;
        }
        return [
          {
            course_id: 22,
            course_code: 'DX-NEW-22',
            title: REVIEW_COURSE_TITLE,
            category: 'Wajib',
            target_division: 'Produksi',
            enrollment_scope: 'specific',
            review_status: state.reviewStatus,
            thumbnail_path: null,
          },
        ];
      },
    ],
    ['SELECT ISNULL(MAX(sort_order)', () => [{ next_order: 1 }]],
    ['SELECT @@ROWCOUNT AS affected', () => [{ affected: 1 }]],
    ['INSERT INTO dbo.course_review_links', () => [{ link_id: 9 }]],
  ];
  for (const [needle, build] of simpleRules) {
    if (s.includes(needle)) {
      const rows = build();
      if (rows !== null) return { recordset: rows };
    }
  }
  if (s.includes('UPDATE dbo.courses') && s.includes('OUTPUT INSERTED')) {
    return { recordset: [{ course_id: 22, course_code: 'DX-NEW-22', review_status: state.reviewStatus }] };
  }
  const smRes = resolveSessionAndMaterialSql(s, state.reviewStatus);
  if (smRes) return smRes;
  if (s.includes('FROM dbo.courses'))
    return {
      recordset: [
        {
          course_id: 22,
          course_code: 'DX-NEW-22',
          title: REVIEW_COURSE_TITLE,
          status: 'active',
          review_status: state.reviewStatus,
          thumbnail_path: null,
          created_by: '100001',
        },
      ],
    };
  return { recordset: [{ cnt: 1, total: 1 }] };
}

// Verifies courses sessions-materials, mutations, and edge cases.
test('courses sessions-materials, mutations, and edge cases', async () => {
  const origReq = pool.request;
  const origTx = sql.Transaction;
  const origSqlReq = sql.Request;
  const origSyncNow = studentSync.syncStudentNow;
  const origDelMat = studentSync.deleteStudentMaterial;
  const origStuPool = studentAuth.getStudentManagementPool;
  const origMail = reviewMail.sendReviewInvitation;

  let reviewStatus = 'draft';
  let trainerValid = true;
  let dupInsert = false;

  const mockReqFn = () => ({
    input() {
      return this;
    },
    async query(q) {
      return resolveCourseReviewQuery(String(q), { reviewStatus, trainerValid, dupInsert });
    },
  });
  pool.request = mockReqFn;
  sql.Transaction = class {
    async begin() {}
    async commit() {}
    async rollback() {}
  };
  sql.Request = class {
    constructor() {
      return mockReqFn();
    }
  };
  studentSync.syncStudentNow = async () => true;
  studentSync.deleteStudentMaterial = async () => true;
  reviewMail.sendReviewInvitation = async () => ({
    delivered: false,
    status: 'failed',
    error: 'SMTP mock',
    checks: { mxHosts: [] },
  });
  studentAuth.getStudentManagementPool = () => ({
    async query() {
      return [[{ student_id: 1, npk: '400001', fullname: 'Dina' }]];
    },
    async execute() {
      return [[{ student_id: 1, npk: '400001', fullname: 'Dina' }]];
    },
  });

  try {
    const coursesRouter = require('../../src/routes/courses');
    await withRouter('/api/v1/courses', coursesRouter, { sub: '100001', role: 'admin' }, async (base, headers) => {
      // POST course validation, duplicate, specific targets, publish_now
      assert.equal((await fetch(base, { method: 'POST', headers, body: '{}' })).status, 400);
      trainerValid = false;
      assert.equal(
        (
          await fetch(base, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              courseCode: 'DX-22',
              title: 'Course Baru',
              category: 'Wajib',
              trainerNpk: '300001',
            }),
          })
        ).status,
        400
      );
      trainerValid = true;
      dupInsert = true;
      assert.equal(
        (
          await fetch(base, {
            method: 'POST',
            headers,
            body: JSON.stringify({ courseCode: 'DX-22', title: 'Course Baru', category: 'Wajib' }),
          })
        ).status,
        409
      );
      dupInsert = false;
      assert.equal(
        (
          await fetch(base, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              courseCode: 'DX-NEW-22',
              title: 'Course Baru',
              category: 'Wajib',
              targetDivision: 'Produksi',
              enrollmentScope: 'specific',
              targetStudentNpks: ['400001'],
              publishMode: 'publish_now',
            }),
          })
        ).status,
        201
      );

      // PUT update + enrollment-scope + cover upload invalid/missing/valid + thumbnail delete
      assert.equal((await fetch(`${base}/22`, { method: 'PUT', headers, body: '{}' })).status, 400);
      assert.equal(
        (
          await fetch(`${base}/22`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({
              title: 'Edited',
              category: 'Pilihan',
              enrollmentScope: 'specific',
              targetStudentNpks: ['400001'],
            }),
          })
        ).status,
        200
      );
      assert.equal(
        (
          await fetch(`${base}/22/enrollment-scope`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ enrollmentScope: 'all' }),
          })
        ).status,
        200
      );
      assert.equal(
        (
          await fetch(`${base}/22/thumbnail`, {
            method: 'POST',
            headers: { Authorization: headers.Authorization, Origin: headers.Origin },
          })
        ).status,
        400
      );

      const badThumb = new FormData();
      badThumb.append('thumbnail', new Blob([Buffer.from('not-an-image')], { type: 'image/png' }), 'bad.png');
      assert.equal(
        (
          await fetch(`${base}/22/thumbnail`, {
            method: 'POST',
            headers: { Authorization: headers.Authorization, Origin: headers.Origin },
            body: badThumb,
          })
        ).status,
        415
      );

      const realPng = await sharp({ create: { width: 4, height: 4, channels: 3, background: { r: 255, g: 0, b: 0 } } })
        .png()
        .toBuffer();
      const fdThumb = new FormData();
      fdThumb.append('thumbnail', new Blob([realPng], { type: 'image/png' }), 'cover.png');
      assert.equal(
        (
          await fetch(`${base}/22/thumbnail`, {
            method: 'POST',
            headers: { Authorization: headers.Authorization, Origin: headers.Origin },
            body: fdThumb,
          })
        ).status,
        200
      );
      assert.equal((await fetch(`${base}/22/thumbnail`, { method: 'DELETE', headers })).status, 200);
      assert.equal(
        (await fetch(`${base}/22/trainer`, { method: 'PUT', headers, body: JSON.stringify({ trainerNpk: '300001' }) }))
          .status,
        200
      );

      // Materials POST text/link/video-youtube validation + reorder + PUT update + DELETE material & session
      assert.equal(
        (
          await fetch(`${base}/sessions/2/materials`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ title: 'Short', type: 'text', content: 'ab' }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${base}/sessions/2/materials`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ title: 'Bad Link', type: 'link', content: 'http://insecure.test' }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${base}/sessions/2/materials`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ title: 'Bad Video', type: 'video', content: 'https://evil.test/v.mp4' }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${base}/sessions/2/materials`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              title: 'Valid Text',
              type: 'text',
              content: '<p>Materi aman lengkap</p>',
              minReadMinutes: 2,
            }),
          })
        ).status,
        201
      );
      assert.equal(
        (
          await fetch(`${base}/sessions/2/materials/reorder`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ materialIds: [50, 55] }),
          })
        ).status,
        200
      );
      assert.equal(
        (
          await fetch(`${base}/materials/50`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ title: 'Updated Materi', type: 'link', content: 'https://denso.co.id/doc' }),
          })
        ).status,
        200
      );
      assert.equal((await fetch(`${base}/materials/50`, { method: 'DELETE', headers })).status, 200);
      assert.equal((await fetch(`${base}/sessions/2`, { method: 'DELETE', headers })).status, 200);

      // Published lock check 409 + Admin permanent DELETE course
      reviewStatus = 'published';
      assert.equal(
        (
          await fetch(`${base}/22`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ title: 'Blocked', category: 'Wajib' }),
          })
        ).status,
        409
      );
      assert.equal(
        (
          await fetch(`${base}/sessions/2/materials`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ title: 'Blocked', type: 'text', content: '<p>Blocked</p>' }),
          })
        ).status,
        409
      );
      assert.equal((await fetch(`${base}/bad/trainer`, { method: 'PUT', headers, body: '{}' })).status, 400);
      assert.equal((await fetch(`${base}/22`, { method: 'DELETE', headers })).status, 200);
    });
  } finally {
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentSync.syncStudentNow = origSyncNow;
    studentSync.deleteStudentMaterial = origDelMat;
    studentAuth.getStudentManagementPool = origStuPool;
    reviewMail.sendReviewInvitation = origMail;
  }
});
