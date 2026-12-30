const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const mysql = require('mysql2/promise');
const nodemailer = require('nodemailer');
const dnsPromises = require('node:dns').promises;
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const studentAuth = require('../../src/services/student-auth');
const studentSync = require('../../src/services/student-sync');
const quizStore = require('../../src/services/quiz-store');
const { issueToken } = require('../../src/services/auth');
const { encodePublicId } = require('../../src/utils/public-route-id');

const MODS = [
  '../../src/routes/courses',
  '../../src/routes/courses/index',
  '../../src/routes/courses/mutations',
  '../../src/routes/courses/overview',
  '../../src/routes/courses/review',
  '../../src/routes/courses/helpers',
  '../../src/routes/courses/sessions-materials',
  '../../src/routes/courses/public',
  '../../src/routes/courses/queries',
  '../../src/services/course-enrollments',
  '../../src/services/mail/review-mail',
];

async function withServer(router, fn) {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/courses', router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const headers = {
    Authorization: `Bearer ${issueToken({ sub: '100001', role: 'admin', name: 'Admin', sessionVersion: 1 })}`,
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

// Verifies course mutations, review workflow, and edge cases.
test('course mutations, review workflow, and edge cases', async () => {
  const origReq = pool.request;
  const origTx = sql.Transaction;
  const origSqlReq = sql.Request;
  const origStuPool = studentAuth.getStudentManagementPool;
  const origQuizStore = quizStore.getQuizStore;
  const origSync = studentSync.syncStudentNow;
  const origCreatePool = mysql.createPool;
  const origTransport = nodemailer.createTransport;
  const origResolveMx = dnsPromises.resolveMx;
  const origEnv = { host: env.SMTP_HOST, user: env.SMTP_USER, pass: env.SMTP_PASSWORD, from: env.SMTP_FROM };

  for (const m of MODS) {
    try {
      delete require.cache[require.resolve(m)];
    } catch {}
  }

  let courseReviewStatus = 'draft';
  const fakeMySqlConn = {
    async beginTransaction() {},
    async commit() {},
    async rollback() {},
    release() {},
    async query(q) {
      const s = String(q);
      if (s.includes('SELECT course_id FROM courses WHERE course_code')) return [[{ course_id: 10 }]];
      if (s.includes('SELECT quiz_id FROM course_quizzes')) return [[{ quiz_id: 5 }]];
      if (s.includes('FROM course_sessions'))
        return [[{ session_id: 1, source_session_id: 1, session_category: 'modul', title: 'S1' }]];
      if (s.includes('FROM course_quizzes'))
        return [[{ quiz_id: 5, course_id: 10, passing_score: 75, max_attempts: 2 }]];
      return [[]];
    },
    async execute() {
      return [{ insertId: 12, affectedRows: 1 }];
    },
  };
  const fakeMySqlPool = {
    async getConnection() {
      return fakeMySqlConn;
    },
    async query(q) {
      return fakeMySqlConn.query(q);
    },
    async execute(q) {
      const s = String(q);
      if (s.includes('COUNT(DISTINCT student_id)')) return [[{ total: 4 }]];
      if (s.includes('FROM course_quizzes q')) {
        return [
          [
            {
              quiz_id: 1,
              title: 'Pretest',
              quiz_type: 'quiz',
              session_id: 1,
              status: 'active',
              question_count: 2,
              total_points: 100,
            },
            {
              quiz_id: 2,
              title: 'Posttest',
              quiz_type: 'post_test',
              session_id: 0,
              status: 'active',
              question_count: 2,
              total_points: 100,
            },
          ],
        ];
      }
      if (s.includes('SELECT course_id, category')) return [[{ course_id: 10, category: 'Wajib' }]];
      return [[{ insertId: 12, affectedRows: 1 }]];
    },
    async end() {},
  };

  mysql.createPool = () => fakeMySqlPool;
  studentAuth.getStudentManagementPool = () => fakeMySqlPool;
  quizStore.getQuizStore = () => fakeMySqlPool;
  studentSync.syncStudentNow = async () => true;
  env.SMTP_HOST = 'smtp.example.local';
  env.SMTP_USER = 'mailer';
  env.SMTP_PASSWORD = 'secret';
  env.SMTP_FROM = 'noreply@denso.local';
  dnsPromises.resolveMx = async () => [{ exchange: 'mx.denso.co.id', priority: 10 }];
  nodemailer.createTransport = () => ({
    async verify() {
      return true;
    },
    async sendMail(opts) {
      return { accepted: [opts.to], rejected: [], messageId: '<ok@denso>', response: '250 OK' };
    },
  });

  const makeQueryFn = () => async (q) => {
    const s = String(q);
    if (s.includes('session_version'))
      return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
    if (s.includes('SELECT 1 AS allowed FROM dbo.courses')) return { recordset: [{ allowed: 1 }] };
    if (s.includes('SELECT 1 AS valid FROM dbo.employee_accounts')) return { recordset: [{ valid: 1 }] };
    if (s.includes('FROM dbo.employee_accounts') && s.includes("role='reviewer'")) {
      return { recordset: [{ employee_npk: '200001', fullname: 'Rini', email: 'rini@denso.co.id' }] };
    }
    if (s.includes('INSERT INTO dbo.courses')) {
      return {
        recordset: [
          {
            course_id: 10,
            course_code: 'DX-K3-001',
            title: 'Safety LOTO',
            category: 'Wajib',
            target_division: null,
            enrollment_scope: 'specific',
            review_status: courseReviewStatus,
            thumbnail_path: null,
          },
        ],
      };
    }
    if (
      s.includes('UPDATE dbo.courses SET title=@title') ||
      s.includes('UPDATE dbo.courses SET enrollment_scope=@scope')
    ) {
      return { recordset: [{ course_id: 10, course_code: 'DX-K3-001', review_status: courseReviewStatus }] };
    }
    if (s.includes('SELECT @@ROWCOUNT AS affected')) return { recordset: [{ affected: 1 }] };
    if (s.includes('SELECT course_code, thumbnail_path FROM dbo.courses'))
      return { recordset: [{ course_code: 'DX-K3-001', thumbnail_path: null }] };
    if (
      s.includes('WHERE c.course_id=@id') ||
      s.includes('WHERE c.course_id = @id') ||
      s.includes('FROM dbo.courses c WHERE') ||
      s.includes('FROM dbo.courses WHERE course_id=@cid')
    ) {
      return {
        recordset: [
          {
            course_id: 10,
            course_code: 'DX-K3-001',
            title: 'Safety LOTO',
            category: 'Wajib',
            status: 'active',
            review_status: courseReviewStatus,
            enrollment_scope: 'all',
            reviewer_npk: '200001',
            created_by: '100001',
            assigned_trainer_npk: '300001',
            trainer_status: 'active',
            trainer_role: 'teacher',
            thumbnail_path: null,
            created_at: new Date(),
            updated_at: new Date(),
          },
        ],
      };
    }
    if (s.includes('FROM dbo.course_sessions')) {
      return {
        recordset: [
          {
            session_id: 1,
            title: 'Pretest',
            session_category: 'pretest',
            status: 'active',
            sort_order: 1,
            material_count: 1,
          },
          {
            session_id: 2,
            title: 'Modul',
            session_category: 'modul',
            status: 'active',
            sort_order: 2,
            material_count: 1,
          },
          {
            session_id: 3,
            title: 'Posttest',
            session_category: 'posttest',
            status: 'active',
            sort_order: 3,
            material_count: 1,
          },
        ],
      };
    }
    if (s.includes('FROM dbo.course_materials'))
      return {
        recordset: [
          {
            material_id: 11,
            session_id: 2,
            title: 'SOP',
            material_type: 'text',
            min_read_minutes: 1,
            sort_order: 1,
            file_path: null,
          },
        ],
      };
    if (s.includes('INSERT INTO dbo.course_review_links')) return { recordset: [{ link_id: 99 }] };
    if (s.includes('SELECT student_npk FROM dbo.course_target_students'))
      return { recordset: [{ student_npk: '400001' }] };
    if (s.includes('lms_role_permissions') || s.includes('lms_role_definitions')) return { recordset: [] };
    return { recordset: [] };
  };
  pool.request = () => ({
    input() {
      return this;
    },
    query: makeQueryFn(),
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
    query = makeQueryFn();
  };

  const router = require('../../src/routes/courses');
  const pubId = encodePublicId('course', 10);

  try {
    await withServer(router, async (base, headers) => {
      // Create draft course with specific students
      const createRes = await fetch(base, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          courseCode: 'DX-K3-001',
          title: 'Safety LOTO',
          description: 'Panduan lengkap K3',
          category: 'Wajib',
          trainerNpk: '300001',
          enrollmentScope: 'specific',
          targetStudentNpks: ['400001'],
          publishMode: 'draft',
        }),
      });
      assert.equal(createRes.status, 201);

      // Update course & enrollment scope & thumbnail delete & trainer assign
      assert.equal(
        (
          await fetch(`${base}/${pubId}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({
              title: 'Safety LOTO v2',
              description: 'Update',
              category: 'Wajib',
              enrollmentScope: 'specific',
              targetStudentNpks: ['400001'],
            }),
          })
        ).status,
        200
      );
      assert.equal(
        (
          await fetch(`${base}/${pubId}/enrollment-scope`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ enrollmentScope: 'all' }),
          })
        ).status,
        200
      );
      assert.equal((await fetch(`${base}/${pubId}/thumbnail`, { method: 'DELETE', headers })).status, 200);
      assert.equal(
        (
          await fetch(`${base}/${pubId}/trainer`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ trainerNpk: '300001' }),
          })
        ).status,
        200
      );

      // Review routes: verify email, review-overview, submit-review, send-to-reviewer, decision, request-revision, publish
      assert.equal(
        (
          await fetch(`${base}/verify-reviewer-email`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ email: 'rini@denso.co.id' }),
          })
        ).status,
        200
      );
      assert.equal((await fetch(`${base}/${pubId}/review-overview`, { headers })).status, 200);
      assert.equal((await fetch(`${base}/${pubId}/submit-review`, { method: 'POST', headers })).status, 200);
      const sentRev = await fetch(`${base}/${pubId}/send-to-reviewer`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ reviewerEmail: 'rini@denso.co.id', adminComment: 'Mohon cek' }),
      });
      assert.equal(sentRev.status, 200);
      courseReviewStatus = 'pending_review';
      assert.equal(
        (
          await fetch(`${base}/${pubId}/review-decision`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ decision: 'approved', comment: 'Sudah lengkap' }),
          })
        ).status,
        200
      );
      assert.equal(
        (
          await fetch(`${base}/${pubId}/request-revision`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ comment: 'Rapikan modul 1' }),
          })
        ).status,
        200
      );
      courseReviewStatus = 'approved';
      assert.equal((await fetch(`${base}/${pubId}/publish`, { method: 'POST', headers })).status, 200);

      // Public route invalid & missing thumbnail
      assert.equal((await fetch(`${base}/thumbnails/bad..name.png`, { headers })).status, 404);
      assert.equal((await fetch(`${base}/thumbnails/missing-file.webp`, { headers })).status, 404);

      // Permanent course delete by Admin
      const delRes = await fetch(`${base}/${pubId}`, { method: 'DELETE', headers });
      assert.equal(delRes.status, 200);
      assert.equal((await delRes.json()).deleted, true);
    });
  } finally {
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentAuth.getStudentManagementPool = origStuPool;
    quizStore.getQuizStore = origQuizStore;
    studentSync.syncStudentNow = origSync;
    mysql.createPool = origCreatePool;
    nodemailer.createTransport = origTransport;
    dnsPromises.resolveMx = origResolveMx;
    env.SMTP_HOST = origEnv.host;
    env.SMTP_USER = origEnv.user;
    env.SMTP_PASSWORD = origEnv.pass;
    env.SMTP_FROM = origEnv.from;
    await quizStore.closeQuizStore();
    await studentAuth.closeStudentAuthPool();
    for (const m of MODS) {
      try {
        delete require.cache[require.resolve(m)];
      } catch {}
    }
  }
});
