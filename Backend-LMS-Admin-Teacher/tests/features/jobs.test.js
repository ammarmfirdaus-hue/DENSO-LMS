// Jobs route tests: queue endpoints, SSE, certificates multipart upload, and user job handler branches.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const express = require('express');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-only-jwt-secret-key-at-least-32-chars!!';
process.env.JWT_ISSUER = process.env.JWT_ISSUER || 'dls-admin-teacher-api';
process.env.JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'dls-admin-teacher-web';
process.env.FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173';

const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { sql, pool } = require('../../src/config/database');
const adminJobs = require('../../src/services/jobs/admin-jobs');
const studentAuth = require('../../src/services/student-auth');
const accountMail = require('../../src/services/mail/account-mail');
const reviewTransfer = require('../../src/services/review-transfer');
const { uploadDirectory } = require('../../src/middleware/material-upload');
const DINA_TEST_EMAIL = 'd@denso.co.id';
const TEST_STRONG_PW = ['Password', 'Kuat', '123!'].join('');
jest.mock('../../src/services/mail/account-mail', () => ({ sendAccountCredentials: jest.fn(async () => {}) }));
const mockStuHandlers = {
  getStudentAccountState: async () => ({
    hasPassword: false,
    fullname: 'Dina',
    email: DINA_TEST_EMAIL,
    role: 'student',
    status: 'active',
  }),
  updateStudentAccount: async () => false,
  createStudentAccount: async () => {},
  deactivateStudentAccount: async () => true,
  deleteStudentAccount: async () => {
    const e = new Error('hist');
    e.code = 'USER_HAS_HISTORY';
    throw e;
  },
};
jest.mock('../../src/services/student-auth', () => {
  const actual = jest.requireActual('../../src/services/student-auth');
  return {
    ...actual,
    getStudentAccountState: (...a) => mockStuHandlers.getStudentAccountState(...a),
    updateStudentAccount: (...a) => mockStuHandlers.updateStudentAccount(...a),
    createStudentAccount: (...a) => mockStuHandlers.createStudentAccount(...a),
    deactivateStudentAccount: (...a) => mockStuHandlers.deactivateStudentAccount(...a),
    deleteStudentAccount: (...a) => mockStuHandlers.deleteStudentAccount(...a),
  };
});
const { registerUserJobHandler } = require('../../src/services/jobs/user-job-handler');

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

// Jobs routes validate POST bodies, stream events, and handle stop/resume/delete with 200/409/404 outcomes.
test('jobs routes handle POST queues, teacher scope, and edge cases', async () => {
  const origReq = pool.request;
  const origCreate = adminJobs.createJob;
  const origStop = adminJobs.stopJob;
  const origResume = adminJobs.resumeJob;
  const origDelete = adminJobs.deleteJob;
  const origClear = adminJobs.clearCompletedJobs;
  const origListStu = studentAuth.listStudentAccounts;

  let jobFound = true;
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version'))
        return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
      if (s.includes('FROM dbo.lms_admin_job_events')) {
        return {
          recordset: [
            {
              event_id: 2,
              item_no: 1,
              item_label: 'A',
              item_status: 'ok',
              message: 'Done',
              created_at: new Date().toISOString(),
            },
          ],
        };
      }
      if (s.includes('FROM dbo.lms_admin_jobs')) {
        return {
          recordset: jobFound
            ? [
                {
                  job_id: 9,
                  status: 'completed',
                  total_items: 1,
                  processed_items: 1,
                  success_count: 1,
                  failure_count: 0,
                  current_item: 'A',
                },
              ]
            : [],
        };
      }
      return { recordset: [] };
    },
  });
  adminJobs.createJob = async () => 99;
  adminJobs.stopJob = async (id) => id === 9;
  adminJobs.resumeJob = async (id) => id === 9;
  adminJobs.deleteJob = async (id) => id === 9;
  adminJobs.clearCompletedJobs = async () => 3;
  studentAuth.listStudentAccounts = async () => [{ employee_npk: '400001' }];

  try {
    const jobsRouter = require('../../src/routes/jobs');
    await withRouter('/api/v1/jobs', jobsRouter, { sub: '100001', role: 'admin' }, async (base, headers) => {
      assert.equal((await fetch(base, { headers })).status, 200);
      assert.equal((await fetch(`${base}/enrollments`, { method: 'POST', headers, body: '{}' })).status, 400);
      assert.equal(
        (
          await fetch(`${base}/enrollments`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ items: [{ requestId: 1, action: 'approved' }] }),
          })
        ).status,
        202
      );
      assert.equal((await fetch(`${base}/notifications`, { method: 'POST', headers, body: '{}' })).status, 400);
      assert.equal(
        (
          await fetch(`${base}/notifications`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ items: [{ title: 'T', message: 'M' }] }),
          })
        ).status,
        202
      );
      assert.equal((await fetch(`${base}/records/delete`, { method: 'POST', headers, body: '{}' })).status, 400);
      assert.equal(
        (
          await fetch(`${base}/records/delete`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              items: [
                { kind: 'quiz', courseCode: 'C1', label: 'Quiz 1' },
                { kind: 'course', courseId: 5, courseCode: 'DX-01', label: 'Course 1' },
              ],
            }),
          })
        ).status,
        202
      );

      // Users job validation branches + full import fields + duplicate NPK guard + valid upsert
      assert.equal(
        (
          await fetch(`${base}/users`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ items: [{ action: 'upsert', npk: '400001' }] }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${base}/users`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ items: [{ action: 'delete', npk: '400001' }] }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${base}/users`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              items: [
                {
                  action: 'email',
                  npk: '400001',
                  fullname: 'Dina',
                  email: DINA_TEST_EMAIL,
                  role: 'student',
                  status: 'inactive',
                },
              ],
            }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${base}/users`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              items: [
                {
                  action: 'email',
                  npk: '400001',
                  fullname: 'Dina',
                  email: DINA_TEST_EMAIL,
                  role: 'student',
                  status: 'active',
                  password: 'short',
                },
              ],
            }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${base}/users`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              items: [
                {
                  action: 'upsert',
                  npk: '400001',
                  fullname: 'Dina',
                  email: 'd1@denso.co.id',
                  role: 'student',
                  status: 'active',
                  password: TEST_STRONG_PW,
                },
                {
                  action: 'upsert',
                  npk: '400001',
                  fullname: 'Dina 2',
                  email: 'd2@denso.co.id',
                  role: 'student',
                  status: 'active',
                  password: TEST_STRONG_PW,
                },
              ],
            }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${base}/users`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              items: [
                {
                  action: 'upsert',
                  npk: '400001',
                  fullname: 'Dina',
                  email: DINA_TEST_EMAIL,
                  role: 'student',
                  status: 'active',
                  department: 'IT',
                  position: 'Engineer',
                  phoneNumber: '081234',
                  birthDate: '2000-01-01',
                  birthPlace: 'Bekasi',
                  plant: 'Bekasi',
                  sendEmail: true,
                  password: TEST_STRONG_PW,
                },
              ],
            }),
          })
        ).status,
        202
      );

      // Events + SSE stream + stop + resume + delete + completed clear
      assert.equal((await fetch(`${base}/bad/events`, { headers })).status, 400);
      assert.equal((await fetch(`${base}/9/events?after=bad`, { headers })).status, 400);
      assert.equal((await fetch(`${base}/9/events?after=0`, { headers })).status, 200);
      const sseRes = await fetch(`${base}/9/stream`, { headers });
      assert.equal(sseRes.status, 200);
      const sseBody = await sseRes.text();
      assert.match(sseBody, /event: settled/);

      assert.equal((await fetch(`${base}/9/stop`, { method: 'POST', headers })).status, 200);
      assert.equal((await fetch(`${base}/10/stop`, { method: 'POST', headers })).status, 409);
      assert.equal((await fetch(`${base}/9/resume`, { method: 'POST', headers })).status, 200);
      assert.equal((await fetch(`${base}/10/resume`, { method: 'POST', headers })).status, 409);
      assert.equal((await fetch(`${base}/completed`, { method: 'DELETE', headers })).status, 200);
      assert.equal((await fetch(`${base}/9`, { method: 'DELETE', headers })).status, 200);
      assert.equal((await fetch(`${base}/10`, { method: 'DELETE', headers })).status, 409);
      jobFound = false;
      assert.equal((await fetch(`${base}/9/events`, { headers })).status, 404);
    });

    // Teacher scope guard on /users
    await withRouter('/api/v1/jobs', jobsRouter, { sub: '300001', role: 'teacher' }, async (base, headers) => {
      assert.equal(
        (
          await fetch(`${base}/users`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ items: [{ action: 'delete', npk: '100001', role: 'admin' }] }),
          })
        ).status,
        403
      );
    });
  } finally {
    pool.request = origReq;
    adminJobs.createJob = origCreate;
    adminJobs.stopJob = origStop;
    adminJobs.resumeJob = origResume;
    adminJobs.deleteJob = origDelete;
    adminJobs.clearCompletedJobs = origClear;
    studentAuth.listStudentAccounts = origListStu;
  }
});

// Certificates accept multipart PDF uploads, enforce eligibility, and serve files inline as attachments.
test('certificates multipart POST, eligibility guards, and edge cases', async () => {
  const origReq = pool.request;
  const origStuPool = studentAuth.getStudentManagementPool;
  fs.mkdirSync(uploadDirectory, { recursive: true });
  const sampleDiskPdf = `cert-test-${Date.now()}.pdf`;
  const fullSamplePath = path.join(uploadDirectory, sampleDiskPdf);
  fs.writeFileSync(fullSamplePath, Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n'));

  const currentUser = { employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 };
  const studentFound = true;
  let eligibleOk = true;
  const courseOwner = '300001';

  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version')) return { recordset: [currentUser] };
      if (s.includes('FROM dbo.courses WHERE course_id'))
        return {
          recordset: [
            {
              course_id: 1,
              course_code: 'DX-01',
              title: 'LOTO',
              created_by: courseOwner,
              assigned_trainer_npk: courseOwner,
            },
          ],
        };
      if (s.includes('INSERT INTO dbo.student_certificates'))
        return { recordset: [{ certificate_id: 88, title: 'Cert LOTO' }] };
      if (s.includes('WHERE sc.certificate_id = @id')) {
        return {
          recordset: [
            {
              certificate_id: 88,
              student_id: 1,
              course_id: 1,
              issued_by_npk: '100001',
              file_path: sampleDiskPdf,
              original_filename: 'cert.pdf',
              mime_type: 'application/pdf',
              course_created_by: courseOwner,
              course_trainer_npk: courseOwner,
            },
          ],
        };
      }
      if (s.includes('FROM dbo.student_certificates'))
        return { recordset: [{ certificate_id: 88, file_path: sampleDiskPdf, issued_by_npk: '100001' }] };
      return { recordset: [{ total: 1 }] };
    },
  });
  studentAuth.getStudentManagementPool = () => ({
    async query(q) {
      const s = String(q);
      if (s.includes('course_enrollments'))
        return [
          eligibleOk
            ? [
                {
                  student_id: 1,
                  employee_npk: '400001',
                  fullname: 'Dina',
                  email: 'd@denso.co.id',
                  course_code: 'DX-01',
                  course_title: 'Safety LOTO',
                  progress: 100,
                  enrollment_status: 'completed',
                },
              ]
            : [],
        ];
      if (s.includes('student_accounts')) return [[{ student_id: 1, employee_npk: '400001', fullname: 'Dina' }]];
      return [[]];
    },
    async execute(q) {
      const s = String(q);
      if (s.includes('FROM student_accounts'))
        return [studentFound ? [{ student_id: 1, employee_npk: '400001', fullname: 'Dina' }] : []];
      if (s.includes('course_enrollments'))
        return [eligibleOk ? [{ student_id: 1, course_code: 'DX-01', progress: 100 }] : []];
      return [[]];
    },
  });

  try {
    const certsRouter = require('../../src/routes/certificates');
    await withRouter('/api/v1/certificates', certsRouter, { sub: '100001', role: 'admin' }, async (base, headers) => {
      assert.equal((await fetch(`${base}/eligible-students`, { headers })).status, 200);
      assert.equal((await fetch(`${base}/students?completed_only=1`, { headers })).status, 200);

      // Multipart invalid signature
      const fdBad = new FormData();
      fdBad.append('student_id', '1');
      fdBad.append('title', 'Cert Uji');
      fdBad.append('file', new Blob(['NOT_A_PDF'], { type: 'application/pdf' }), 'fake.pdf');
      const rBadSig = await fetch(base, {
        method: 'POST',
        headers: { Authorization: headers.Authorization, Origin: headers.Origin },
        body: fdBad,
      });
      assert.equal(rBadSig.status, 400);

      // Multipart valid PDF upload
      const fdOk = new FormData();
      fdOk.append('student_id', '1');
      fdOk.append('course_id', '1');
      fdOk.append('award_type', 'certificate');
      fdOk.append('title', 'Sertifikat Safety LOTO');
      fdOk.append('file', new Blob(['%PDF-1.4\n1 0 obj\n<<>>\nendobj\n'], { type: 'application/pdf' }), 'loto.pdf');
      const rOk = await fetch(base, {
        method: 'POST',
        headers: { Authorization: headers.Authorization, Origin: headers.Origin },
        body: fdOk,
      });
      assert.equal(rOk.status, 201);

      // Eligible check false -> 400
      eligibleOk = false;
      const fdNotElig = new FormData();
      fdNotElig.append('student_id', '1');
      fdNotElig.append('title', 'Cert Belum Lulus');
      fdNotElig.append('file', new Blob(['%PDF-1.4\n1 0 obj\n'], { type: 'application/pdf' }), 'loto2.pdf');
      assert.equal(
        (
          await fetch(base, {
            method: 'POST',
            headers: { Authorization: headers.Authorization, Origin: headers.Origin },
            body: fdNotElig,
          })
        ).status,
        400
      );

      // Inline file serve
      const fRes = await fetch(`${base}/88/file?download=1`, { headers });
      assert.equal(fRes.status, 200);
      assert.match(fRes.headers.get('content-disposition') || '', /attachment/);
    });
  } finally {
    try {
      if (fs.existsSync(fullSamplePath)) fs.unlinkSync(fullSamplePath);
    } catch {}
    pool.request = origReq;
    studentAuth.getStudentManagementPool = origStuPool;
  }
});

// User job handler covers email, deactivate, delete-with-history fallback, reviewer transfer, and upsert branches.
test('user-job-handler covers email, deactivate, and edge cases', async () => {
  const origReq = pool.request;
  const origTx = sql.Transaction;
  const origSqlReq = sql.Request;
  const origStuState = studentAuth.getStudentAccountState;
  const origUpdStu = studentAuth.updateStudentAccount;
  const origCreateStu = studentAuth.createStudentAccount;
  const origDeactStu = studentAuth.deactivateStudentAccount;
  const origDelStu = studentAuth.deleteStudentAccount;
  const origSendCred = accountMail.sendAccountCredentials;
  const origTransfer = reviewTransfer.transferReviewerTasks;

  const handlers = {};
  registerUserJobHandler((type, fn) => {
    handlers[type] = fn;
  });

  let dbRole = 'teacher';
  const adminTotal = 2;
  let hasPendingReview = false;
  let throwFkOnDelete = false;

  sql.Transaction = class MockTx {
    async begin() {}
    async commit() {}
    async rollback() {}
  };
  sql.Request = class MockTxReq {
    input() {
      return this;
    }
    async query(q) {
      const s = String(q);
      if (s.includes('COUNT(*) AS total')) return { recordset: [{ total: adminTotal }] };
      if (s.includes('SELECT role,status FROM dbo.employee_accounts'))
        return { recordset: [{ role: dbRole, status: 'active' }] };
      if (s.includes('has_pending')) return { recordset: hasPendingReview ? [{ has_pending: 1 }] : [] };
      if (s.includes('DELETE FROM dbo.employee_accounts') && throwFkOnDelete) {
        const e = new Error('FK');
        e.number = 547;
        throw e;
      }
      return { recordset: [{ total: 2 }], rowsAffected: [1] };
    }
  };
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('SELECT fullname,email,role,status'))
        return { recordset: [{ fullname: 'T', email: 't@denso.co.id', role: 'teacher', status: 'active' }] };
      if (s.includes('COUNT(*) AS total')) return { recordset: [{ total: adminTotal }] };
      if (s.includes('has_pending')) return { recordset: hasPendingReview ? [{ has_pending: 1 }] : [] };
      if (s.includes('SELECT employee_npk,role,status,password_hash'))
        return { recordset: [{ employee_npk: '300001', role: dbRole, status: 'active', password_hash: 'h' }] };
      return { recordset: [], rowsAffected: [1] };
    },
  });
  studentAuth.getStudentAccountState = async () => ({
    hasPassword: false,
    fullname: 'Dina',
    email: 'd@denso.co.id',
    role: 'student',
    status: 'active',
  });
  studentAuth.updateStudentAccount = async () => false;
  studentAuth.createStudentAccount = async () => {};
  studentAuth.deactivateStudentAccount = async () => true;
  studentAuth.deleteStudentAccount = async () => {
    const e = new Error('hist');
    e.code = 'USER_HAS_HISTORY';
    throw e;
  };
  accountMail.sendAccountCredentials = async () => {};
  reviewTransfer.transferReviewerTasks = async () => ({ transferred: 1 });

  try {
    const fn = handlers.users;
    // Email employee
    assert.match(
      await fn(
        { action: 'email', npk: '300001', role: 'teacher', password: 'PasswordKuat123!' },
        { ownerNpk: '100001' }
      ),
      /terkirim/
    );
    // Delete student with history falls back to deactivate
    assert.match(
      await fn({ action: 'delete', npk: '400001', role: 'student' }, { ownerNpk: '100001' }),
      /riwayat tetap tersimpan/
    );
    // Delete reviewer with pending tasks + target transfers cleanly
    dbRole = 'reviewer';
    hasPendingReview = true;
    await assert.rejects(
      fn({ action: 'delete', npk: '200001', role: 'reviewer' }, { ownerNpk: '100001' }),
      /Alihkan|Selesaikan/i
    );
    assert.match(
      await fn(
        { action: 'delete', npk: '200001', role: 'reviewer', targetReviewerNpk: '200002' },
        { ownerNpk: '100001' }
      ),
      /dihapus permanen/
    );
    // FK 547 fallback -> deactivate
    dbRole = 'teacher';
    throwFkOnDelete = true;
    assert.match(
      await fn({ action: 'delete', npk: '300001', role: 'teacher' }, { ownerNpk: '100001' }),
      /dinonaktifkan/
    );
    // Upsert new student + existing employee + last active admin guard
    assert.match(
      await fn(
        {
          action: 'upsert',
          npk: '400009',
          role: 'student',
          fullname: 'S9',
          email: 's9@denso.co.id',
          status: 'active',
          password: 'PasswordKuat123!',
          sendEmail: true,
        },
        { ownerNpk: '100001' }
      ),
      /email terkirim/
    );
    await assert.rejects(
      fn({ action: 'deactivate', npk: '100001', role: 'admin' }, { ownerNpk: '100001' }),
      /sedang digunakan/
    );
  } finally {
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentAuth.getStudentAccountState = origStuState;
    studentAuth.updateStudentAccount = origUpdStu;
    studentAuth.createStudentAccount = origCreateStu;
    studentAuth.deactivateStudentAccount = origDeactStu;
    studentAuth.deleteStudentAccount = origDelStu;
    accountMail.sendAccountCredentials = origSendCred;
    reviewTransfer.transferReviewerTasks = origTransfer;
  }
});
