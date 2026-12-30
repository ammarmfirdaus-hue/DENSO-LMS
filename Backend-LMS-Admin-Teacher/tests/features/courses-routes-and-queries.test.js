const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const studentAuth = require('../../src/services/student-auth');
const studentSync = require('../../src/services/student-sync');
const quizStore = require('../../src/services/quiz-store');
const { issueToken } = require('../../src/services/auth');
const { encodePublicId } = require('../../src/utils/public-route-id');

const MODS = [
  '../../src/routes/courses',
  '../../src/routes/courses/queries',
  '../../src/routes/courses/mutations',
  '../../src/routes/courses/overview',
  '../../src/routes/courses/review',
  '../../src/routes/courses/helpers',
  '../../src/routes/courses/sessions-materials',
  '../../src/routes/courses/public',
  '../../src/services/learner-stats',
];

async function withCoursesServer(router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/courses', router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const token = issueToken({ sub: user.sub, role: user.role, name: user.name || 'Tester', sessionVersion: 1 });
  const headers = {
    Authorization: `Bearer ${token}`,
    Origin: env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173',
    'Content-Type': 'application/json',
  };
  try {
    return await fn(`http://127.0.0.1:${port}/api/v1/courses`, headers);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

// Verifies courses query & mutation routes handle /next-code and edge cases.
test('courses query & mutation routes handle /next-code and edge cases', async () => {
  const origReq = pool.request;
  const origTx = sql.Transaction;
  const origSqlReq = sql.Request;
  const origStuPool = studentAuth.getStudentManagementPool;
  const origQuizStore = quizStore.getQuizStore;
  const origSync = studentSync.syncStudentNow;

  for (const m of MODS) {
    try {
      delete require.cache[require.resolve(m)];
    } catch {}
  }

  let currentUser = { employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 };
  let trainerValid = true;
  const reviewerValid = true;
  const COURSE_QUERY_STUBS = [
    ['SELECT course_code FROM dbo.courses', () => [{ course_code: 'DX-CRS-002' }, { course_code: 'DX-K3-001' }]],
    [
      'FROM dbo.course_review_links',
      () => [
        {
          course_id: 10,
          course_code: 'DX-K3-001',
          title: 'Safety LOTO',
          review_status: 'pending_review',
          reviewer_npk: '200001',
          created_by_name: 'Hendra',
          session_count: 2,
          material_count: 4,
        },
      ],
    ],
    [
      'target_student_count',
      () => [
        {
          course_id: 10,
          course_code: 'DX-K3-001',
          title: 'Safety LOTO',
          category: 'Wajib',
          status: 'active',
          review_status: 'published',
          session_count: 2,
          material_count: 4,
          target_student_count: 0,
        },
      ],
    ],
    ['SELECT 1 AS allowed FROM dbo.courses', () => [{ allowed: 1 }]],
    [
      'SELECT course_id, course_code, title FROM dbo.courses',
      () => [{ course_id: 10, course_code: 'DX-K3-001', title: 'Safety LOTO' }],
    ],
    [
      'WHERE c.course_id=@id',
      () => [
        {
          course_id: 10,
          course_code: 'DX-K3-001',
          title: 'Safety LOTO',
          category: 'Wajib',
          status: 'active',
          review_status: 'published',
          enrollment_scope: 'all',
          created_by: '100001',
          assigned_trainer_npk: '300001',
          created_at: new Date(),
          updated_at: new Date(),
        },
      ],
    ],
    [
      'FROM dbo.course_sessions',
      () => [{ session_id: 1, title: 'Modul 1', session_category: 'modul', sort_order: 1, status: 'active' }],
    ],
    [
      'FROM dbo.course_materials',
      () => [
        {
          material_id: 11,
          session_id: 1,
          title: 'PDF LOTO',
          material_type: 'pdf',
          min_read_minutes: 2,
          file_path: null,
          sort_order: 1,
        },
      ],
    ],
    ['FROM dbo.course_target_students', () => [{ student_npk: '400001' }]],
  ];

  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version')) return { recordset: [currentUser] };
      for (const [needle, build] of COURSE_QUERY_STUBS) {
        if (s.includes(needle)) return { recordset: build() };
      }
      if (s.includes("role='teacher'")) return { recordset: trainerValid ? [{ valid: 1 }] : [] };
      if (s.includes("role='reviewer'"))
        return {
          recordset: reviewerValid ? [{ employee_npk: '200001', fullname: 'Rini', email: 'rini@denso.co.id' }] : [],
        };
      return { recordset: [] };
    },
  });

  const mockMySqlPool = {
    async execute(q) {
      if (String(q).includes('GROUP BY c.course_code')) {
        return [[{ course_code: 'DX-K3-001', enrolled_students: 5, completed_students: 2, in_progress_students: 1 }]];
      }
      return [[]];
    },
    async query() {
      return [[{ npk: '400001', fullname: 'Dina Rahmawati', department: 'Produksi' }]];
    },
  };
  studentAuth.getStudentManagementPool = () => mockMySqlPool;
  quizStore.getQuizStore = () => mockMySqlPool;
  studentSync.syncStudentNow = async () => true;
  sql.Transaction = class {
    async begin() {}
    async commit() {}
    async rollback() {}
  };
  sql.Request = class {
    input() {
      return this;
    }
    async query(q) {
      if (String(q).includes('INSERT INTO dbo.courses')) return { recordset: [{ course_id: 77 }] };
      return { recordset: [] };
    }
  };

  const router = require('../../src/routes/courses');
  try {
    await withCoursesServer(router, { sub: '100001', role: 'admin' }, async (base, headers) => {
      const codeRes = await fetch(`${base}/next-code`, { headers });
      assert.equal(codeRes.status, 200);
      assert.equal((await codeRes.json()).code, 'DX-CRS-003');

      const qRes = await fetch(`${base}/reviewer/queue`, { headers });
      assert.equal(qRes.status, 200);
      assert.equal((await qRes.json()).courses.length, 1);

      const listRes = await fetch(`${base}?page=1&limit=10`, { headers });
      assert.equal(listRes.status, 200);
      const listJson = await listRes.json();
      assert.equal(listJson.courses[0].enrolled_students, 5);

      const pubId = encodePublicId('course', 10);
      const ovRes = await fetch(`${base}/${pubId}/detail`, { headers });
      assert.equal(ovRes.status, 200);
      const sessRes = await fetch(`${base}/${pubId}/sessions`, { headers });
      assert.equal(sessRes.status, 200);
      const partRes = await fetch(`${base}/${pubId}/participants`, { headers });
      assert.equal(partRes.status, 200);

      // Invalid create payload -> 400
      const badRes = await fetch(base, { method: 'POST', headers, body: JSON.stringify({ title: '' }) });
      assert.equal(badRes.status, 400);

      // Invalid trainer -> 400
      trainerValid = false;
      const badTr = await fetch(base, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          courseCode: 'DX-NEW-01',
          title: 'Course Baru',
          description: 'Deskripsi lengkap',
          category: 'Opsional',
          enrollmentScope: 'all',
          publishMode: 'draft',
          trainerNpk: '300999',
        }),
      });
      assert.equal(badTr.status, 400);

      // Non-admin publish_now -> 403
      trainerValid = true;
      currentUser = { employee_npk: '300001', role: 'teacher', status: 'active', session_version: 1 };
      const forbiddenPub = await fetch(base, {
        method: 'POST',
        headers: {
          ...headers,
          Authorization: `Bearer ${issueToken({ sub: '300001', role: 'teacher', sessionVersion: 1 })}`,
        },
        body: JSON.stringify({
          courseCode: 'DX-NEW-02',
          title: 'Course Teacher',
          description: 'Desc',
          category: 'Opsional',
          enrollmentScope: 'all',
          publishMode: 'publish_now',
        }),
      });
      assert.equal(forbiddenPub.status, 403);
    });
  } finally {
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentAuth.getStudentManagementPool = origStuPool;
    quizStore.getQuizStore = origQuizStore;
    studentSync.syncStudentNow = origSync;
    await quizStore.closeQuizStore();
    await studentAuth.closeStudentAuthPool();
    for (const m of MODS) {
      try {
        delete require.cache[require.resolve(m)];
      } catch {}
    }
  }
});
