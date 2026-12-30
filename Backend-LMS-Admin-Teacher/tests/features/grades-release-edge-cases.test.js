// Grade release edge cases: empty selection, missing course/DB, attempt 404s, and user mutation guards.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const { issueToken } = require('../../src/services/auth');
const studentAuth = require('../../src/services/student-auth');
const accountMail = require('../../src/services/mail/account-mail');
const accountAvatar = require('../../src/services/media/avatar');

const origReq = pool.request;
const origTx = sql.Transaction;
const origSqlReq = sql.Request;
const origGetPool = studentAuth.getStudentManagementPool;
const origGetState = studentAuth.getStudentAccountState;
const origUpdateStu = studentAuth.updateStudentAccount;
const origDelStu = studentAuth.deleteStudentAccount;
const origGetProm = studentAuth.getStudentAccountForPromotion;
const origPromStu = studentAuth.promoteStudentAccountToTeacherShadow;
const origSendAccMail = accountMail.sendAccountCredentials;
const origSaveAv = accountAvatar.saveAccountAvatar;

const MODS = [
  '../../src/routes/grades',
  '../../src/routes/grades/release',
  '../../src/routes/grades/helpers',
  '../../src/routes/users',
  '../../src/routes/users/mutations',
  '../../src/routes/users/helpers',
];

async function withServer(prefix, router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use(prefix, router);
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
    return await fn(`http://127.0.0.1:${port}${prefix}`, headers);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

function restoreAll() {
  pool.request = origReq;
  sql.Transaction = origTx;
  sql.Request = origSqlReq;
  studentAuth.getStudentManagementPool = origGetPool;
  studentAuth.getStudentAccountState = origGetState;
  studentAuth.updateStudentAccount = origUpdateStu;
  studentAuth.deleteStudentAccount = origDelStu;
  studentAuth.getStudentAccountForPromotion = origGetProm;
  studentAuth.promoteStudentAccountToTeacherShadow = origPromStu;
  accountMail.sendAccountCredentials = origSendAccMail;
  accountAvatar.saveAccountAvatar = origSaveAv;
  for (const m of MODS) delete require.cache[require.resolve(m)];
}

// Covers /release 400/404/503 branches, single-attempt PATCH, and bulk-release missing/invalid-weight cases.
test('grades release covers selected empty 400 and edge cases', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  let poolCourses = [];
  let stuMode = 'none';
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (String(q).includes('session_version'))
        return { recordset: [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }] };
      return { recordset: poolCourses };
    },
  });
  const makeStuPool = () => ({
    async execute(sqlText) {
      const q = String(sqlText);
      if (stuMode === 'empty' || stuMode === 'attempt404') return [[]];
      if (stuMode === 'single_ok') {
        if (q.includes('FROM course_quiz_attempts a'))
          return [
            [
              {
                attempt_id: 9,
                quiz_id: 2,
                course_id: 1,
                course_code: 'DX-01',
                student_id: 10,
                npk: '400001',
                fullname: 'Dina',
                quiz_type: 'post_test',
                session_id: 1,
                session_category: 'post_test',
                passing_score: 75,
                score: 85,
                quiz_title: 'PT',
              },
            ],
          ];
        if (q.includes('FROM course_quiz_questions'))
          return [[{ quiz_id: 2, question_id: 1, question_type: 'pg', points: 100 }]];
        return [{ affectedRows: 1 }];
      }
      if (stuMode === 'batch_missing') return [[{ attempt_id: 1 }]];
      if (stuMode === 'batch_bad_weight') {
        return [
          [
            {
              attempt_id: 1,
              quiz_id: 2,
              course_id: 1,
              course_code: 'DX-01',
              quiz_title: 'PT',
              total_points: 50,
              q_count: 1,
            },
            {
              attempt_id: 2,
              quiz_id: 2,
              course_id: 1,
              course_code: 'DX-01',
              quiz_title: 'PT',
              total_points: 50,
              q_count: 1,
            },
          ],
        ];
      }
      return [[]];
    },
  });

  const router = require('../../src/routes/grades');
  try {
    await withServer('/api/v1/grades', router, { sub: '100001', role: 'admin' }, async (base, h) => {
      assert.equal(
        (
          await fetch(`${base}/release`, {
            method: 'POST',
            headers: h,
            body: JSON.stringify({ courseCode: 'DX-01', mode: 'selected', studentNpks: [] }),
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${base}/release`, {
            method: 'POST',
            headers: h,
            body: JSON.stringify({ courseCode: 'DX-01', mode: 'all' }),
          })
        ).status,
        404
      );
      poolCourses = [{ course_id: 1, course_code: 'DX-01', title: 'Safety' }];
      studentAuth.getStudentManagementPool = () => null;
      assert.equal(
        (
          await fetch(`${base}/release`, {
            method: 'POST',
            headers: h,
            body: JSON.stringify({ courseCode: 'DX-01', mode: 'all' }),
          })
        ).status,
        503
      );

      studentAuth.getStudentManagementPool = makeStuPool;
      stuMode = 'empty';
      assert.equal(
        (
          await fetch(`${base}/release`, {
            method: 'POST',
            headers: h,
            body: JSON.stringify({ courseCode: 'DX-01', mode: 'selected', attemptId: 99 }),
          })
        ).status,
        404
      );

      poolCourses = [];
      assert.equal(
        (
          await fetch(`${base}/400001/DX-01/quiz-attempts/9`, {
            method: 'PATCH',
            headers: h,
            body: JSON.stringify({ score: 85, releaseScore: true }),
          })
        ).status,
        404
      );
      poolCourses = [{ course_id: 1, course_code: 'DX-01', title: 'Safety' }];
      studentAuth.getStudentManagementPool = () => null;
      assert.equal(
        (
          await fetch(`${base}/400001/DX-01/quiz-attempts/9`, {
            method: 'PATCH',
            headers: h,
            body: JSON.stringify({ score: 85, releaseScore: true }),
          })
        ).status,
        503
      );
      studentAuth.getStudentManagementPool = makeStuPool;
      stuMode = 'attempt404';
      assert.equal(
        (
          await fetch(`${base}/400001/DX-01/quiz-attempts/9`, {
            method: 'PATCH',
            headers: h,
            body: JSON.stringify({ score: 85, releaseScore: true }),
          })
        ).status,
        404
      );
      stuMode = 'single_ok';
      assert.equal(
        (
          await fetch(`${base}/400001/DX-01/quiz-attempts/9`, {
            method: 'PATCH',
            headers: h,
            body: JSON.stringify({ score: 85, feedback: 'Bagus', releaseScore: true }),
          })
        ).status,
        200
      );

      poolCourses = [];
      assert.equal(
        (
          await fetch(`${base}/400001/bulk-release`, {
            method: 'POST',
            headers: h,
            body: JSON.stringify({ attemptIds: [1] }),
          })
        ).status,
        404
      );
      poolCourses = [{ course_id: 1, course_code: 'DX-01', title: 'Safety' }];
      studentAuth.getStudentManagementPool = () => null;
      assert.equal(
        (
          await fetch(`${base}/400001/bulk-release`, {
            method: 'POST',
            headers: h,
            body: JSON.stringify({ attemptIds: [1] }),
          })
        ).status,
        503
      );
      studentAuth.getStudentManagementPool = makeStuPool;
      stuMode = 'batch_missing';
      assert.equal(
        (
          await fetch(`${base}/400001/bulk-release`, {
            method: 'POST',
            headers: h,
            body: JSON.stringify({ attemptIds: [1, 2] }),
          })
        ).status,
        404
      );
      stuMode = 'batch_bad_weight';
      assert.equal(
        (
          await fetch(`${base}/400001/bulk-release`, {
            method: 'POST',
            headers: h,
            body: JSON.stringify({ attemptIds: [1, 2] }),
          })
        ).status,
        422
      );
    });
  } finally {
    restoreAll();
  }
});

// Users mutations: sendEmail guards, promotion conflicts, reviewer pending work, FK 547, and teacher scope checks.
test('users mutations covers sendEmail guards and edge cases', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  accountMail.sendAccountCredentials = async () => ({ sent: true });
  studentAuth.getStudentManagementPool = () => ({
    async execute() {
      return [[{ student_id: 1 }]];
    },
  });

  let stuState = { status: 'inactive', hasPassword: false };
  studentAuth.getStudentAccountState = async () => stuState;
  studentAuth.updateStudentAccount = async () => null;
  studentAuth.deleteStudentAccount = async () => false;
  studentAuth.getStudentAccountForPromotion = async () => ({
    npk: '400001',
    fullname: 'Dina',
    email: 'd@d.id',
    password_hash: 'h',
    department: 'QA',
    position_name: 'Op',
  });
  studentAuth.promoteStudentAccountToTeacherShadow = async () => false;

  let txMode = 'ok';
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
      if (txMode === 'last_admin' && q.includes('SELECT role,status'))
        return { recordset: [{ role: 'admin', status: 'active' }] };
      if (txMode === 'last_admin' && q.includes('COUNT(*)')) return { recordset: [{ total: 1 }] };
      if (txMode === 'rev_pending' && q.includes('SELECT role,status'))
        return { recordset: [{ role: 'reviewer', status: 'active' }] };
      if (txMode === 'rev_pending' && q.includes('material_submissions')) return { recordset: [{ has_pending: 1 }] };
      if (txMode === 'fk_err' && q.includes('SELECT role,status'))
        return { recordset: [{ role: 'teacher', status: 'active' }] };
      if (txMode === 'fk_err' && q.includes('DELETE FROM dbo.employee_accounts')) {
        const e = new Error('FK');
        e.number = 547;
        throw e;
      }
      return {
        recordset: [{ employee_npk: '400001', fullname: 'Dina', email: 'd@d.id', role: 'teacher', status: 'active' }],
      };
    }
  };
  let poolMode = 'emp_nopass';
  pool.request = () => {
    const vars = {};
    const req = {
      input(name, _t, val) {
        vars[name] = val;
        return req;
      },
      async query(q) {
        if (String(q).includes('session_version'))
          return {
            recordset: [
              {
                employee_npk: '100001',
                role: poolMode === 'teacher' ? 'teacher' : 'admin',
                status: 'active',
                session_version: 1,
              },
            ],
          };
        if (q.includes('password_hash') && vars.npk === '200001') {
          if (poolMode === 'emp_nopass')
            return { recordset: [{ employee_npk: '200001', role: 'reviewer', status: 'active', password_hash: '' }] };
          if (poolMode === 'emp_rev')
            return { recordset: [{ employee_npk: '200001', role: 'reviewer', status: 'active', password_hash: 'h' }] };
        }
        if (poolMode === 'emp_rev' && q.includes('material_submissions')) return { recordset: [{ has_pending: 1 }] };
        return { recordset: [] };
      },
    };
    return req;
  };

  const router = require('../../src/routes/users');
  try {
    await withServer('/api/v1/users', router, { sub: '100001', role: 'admin' }, async (base, h) => {
      assert.equal(
        (
          await fetch(`${base}/400001`, {
            method: 'PUT',
            headers: h,
            body: JSON.stringify({
              role: 'student',
              fullname: 'Dina',
              email: 'd@d.id',
              status: 'active',
              sendEmail: true,
            }),
          })
        ).status,
        400
      );
      stuState = { status: 'active', hasPassword: false };
      assert.equal(
        (
          await fetch(`${base}/400001`, {
            method: 'PUT',
            headers: h,
            body: JSON.stringify({
              role: 'student',
              fullname: 'Dina',
              email: 'd@d.id',
              status: 'active',
              sendEmail: true,
            }),
          })
        ).status,
        400
      );
      stuState = { status: 'active', hasPassword: true };
      assert.equal(
        (
          await fetch(`${base}/400001`, {
            method: 'PUT',
            headers: h,
            body: JSON.stringify({
              role: 'student',
              fullname: 'Dina',
              email: 'd@d.id',
              status: 'active',
              sendEmail: true,
            }),
          })
        ).status,
        404
      );
      assert.equal(
        (
          await fetch(`${base}/400001`, {
            method: 'PUT',
            headers: h,
            body: JSON.stringify({ role: 'teacher', fullname: 'Dina', email: 'd@d.id', status: 'active' }),
          })
        ).status,
        409
      );

      stuState = null;
      assert.equal(
        (
          await fetch(`${base}/200001`, {
            method: 'PUT',
            headers: h,
            body: JSON.stringify({
              role: 'reviewer',
              fullname: 'Rini',
              email: 'r@d.id',
              status: 'inactive',
              sendEmail: true,
            }),
          })
        ).status,
        400
      );
      poolMode = 'emp_rev';
      assert.equal(
        (
          await fetch(`${base}/200001`, {
            method: 'PUT',
            headers: h,
            body: JSON.stringify({ role: 'reviewer', fullname: 'Rini', email: 'r@d.id', status: 'inactive' }),
          })
        ).status,
        409
      );

      txMode = 'last_admin';
      assert.equal((await fetch(`${base}/100002`, { method: 'DELETE', headers: h })).status, 409);
      txMode = 'rev_pending';
      assert.equal((await fetch(`${base}/200001`, { method: 'DELETE', headers: h })).status, 409);
      txMode = 'fk_err';
      assert.equal((await fetch(`${base}/200001`, { method: 'DELETE', headers: h })).status, 409);
    });

    poolMode = 'teacher';
    await withServer('/api/v1/users', router, { sub: '300001', role: 'teacher' }, async (base, h) => {
      assert.equal(
        (
          await fetch(`${base}/400001`, {
            method: 'PUT',
            headers: h,
            body: JSON.stringify({
              newNpk: '400099',
              role: 'student',
              fullname: 'Dina',
              email: 'd@d.id',
              status: 'active',
            }),
          })
        ).status,
        403
      );
      assert.equal((await fetch(`${base}/200001/avatar`, { method: 'DELETE', headers: h })).status, 403);
    });
  } finally {
    restoreAll();
  }
});
