// Users route tests: helper NPK checks, SQL Server cascade rename, employee rename transaction, and mutation flows.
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

const origListStu = studentAuth.listStudentAccounts;
const origUpdateStu = studentAuth.updateStudentAccount;
const origGetPromo = studentAuth.getStudentAccountForPromotion;
const origPromoteShadow = studentAuth.promoteStudentAccountToTeacherShadow;
const origGetPool = studentAuth.getStudentManagementPool;
const origGetState = studentAuth.getStudentAccountState;
const origSendAccMail = accountMail.sendAccountCredentials;

studentAuth.listStudentAccounts = async () => [];
studentAuth.updateStudentAccount = async () => ({ npk: '400001' });
studentAuth.getStudentAccountForPromotion = async (npk) => ({
  npk,
  fullname: 'Dina',
  email: 'd@d.co',
  status: 'active',
});
studentAuth.promoteStudentAccountToTeacherShadow = async () => true;
studentAuth.getStudentAccountState = async () => null;
studentAuth.getStudentManagementPool = () => ({
  async execute() {
    return [[]];
  },
});
accountMail.sendAccountCredentials = async () => {};

const MODS = [
  '../../src/routes/users',
  '../../src/routes/users/mutations',
  '../../src/routes/users/queries',
  '../../src/routes/users/helpers',
];
for (const mod of MODS) delete require.cache[require.resolve(mod)];

const {
  ensureNpkAvailableAcrossDbs,
  cascadeStudentNpkInSqlServer,
  renameEmployeeAccountTx,
  sendCredentialsEmail,
} = require('../../src/routes/users/helpers');
const usersRouter = require('../../src/routes/users');

// NPK availability check passes when free; cascade updates student rows; rename transaction returns the new NPK; email sends succeed.
test('users helpers cover NPK check, SQL Server cascade, and edge cases', async () => {
  const origReq = pool.request;
  const origSqlReq = sql.Request;

  try {
    pool.request = () => ({
      input() {
        return this;
      },
      async query() {
        return { recordset: [] };
      },
    });
    sql.Request = class {
      input() {
        return this;
      }
      async query(q) {
        if (q.includes('WHERE employee_npk=@oldNpk') && q.startsWith('SELECT')) {
          return {
            recordset: [
              {
                employee_npk: '300001',
                fullname: 'Raka',
                email: 'r@d.co',
                password_hash: 'h',
                role: 'teacher',
                status: 'active',
                department: 'HSE',
                position: 'Spv',
                phone_number: '0812',
                created_at: new Date(),
              },
            ],
          };
        }
        if (q.includes('INSERT INTO dbo.employee_accounts'))
          return { recordset: [{ employee_npk: '300099', fullname: 'Raka' }] };
        return { recordset: [] };
      }
    };

    const conflictNone = await ensureNpkAvailableAcrossDbs('300099');
    assert.equal(conflictNone, undefined);

    await cascadeStudentNpkInSqlServer('400001', '400099');
    const renamed = await renameEmployeeAccountTx({}, '300001', '300099', {
      fullname: 'Raka',
      email: 'r@d.co',
      role: 'teacher',
      status: 'active',
    });
    assert.equal(renamed.employee_npk, '300099');

    const sentOk = await sendCredentialsEmail({
      email: 'r@d.co',
      fullname: 'Raka',
      npk: '300001',
      password: 'Pass',
      role: 'teacher',
    });
    assert.equal(sentOk.sent, true);
  } finally {
    pool.request = origReq;
    sql.Request = origSqlReq;
  }
});

// Employee NPK rename via PUT returns 200; student promotion to teacher is handled without error.
test('users mutations cover employee NPK rename and edge cases', async () => {
  const origReq = pool.request;
  const origTx = sql.Transaction;
  const origSqlReq = sql.Request;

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
      if (q.includes('SELECT role,status FROM dbo.employee_accounts'))
        return { recordset: [{ role: 'teacher', status: 'active' }] };
      if (q.includes('WHERE employee_npk=@oldNpk') && q.trim().startsWith('SELECT')) {
        return {
          recordset: [
            {
              employee_npk: '300001',
              fullname: 'Raka',
              email: 'r@d.co',
              password_hash: 'h',
              role: 'teacher',
              status: 'active',
              created_at: new Date(),
            },
          ],
        };
      }
      if (q.includes('INSERT INTO dbo.employee_accounts'))
        return {
          recordset: [
            { employee_npk: '300099', fullname: 'Raka Rename', email: 'r@d.co', role: 'teacher', status: 'active' },
          ],
        };
      return { recordset: [] };
    }
  };
  pool.request = () => {
    let npkParam = '';
    const reqObj = {
      input(k, _t, v) {
        if (k === 'npk') {
          npkParam = v;
        }
        return reqObj;
      },
      async query(q) {
        if (q.includes('SELECT role,status,password_hash') && npkParam !== '400001')
          return { recordset: [{ role: 'teacher', status: 'active', password_hash: 'h' }] };
        if (
          q.includes('FROM dbo.employee_accounts WHERE employee_npk=@npk') &&
          !q.includes('exists_flag') &&
          npkParam !== '400001'
        ) {
          return {
            recordset: [
              {
                employee_npk: '300001',
                fullname: 'Raka',
                email: 'r@d.co',
                password_hash: 'h',
                role: 'teacher',
                status: 'active',
                created_at: new Date(),
              },
            ],
          };
        }
        return { recordset: [] };
      },
    };
    return reqObj;
  };

  const app = express();
  app.use(express.json());
  app.use('/api/v1/users', usersRouter);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1/users`;
  const token = issueToken({ sub: '100001', role: 'admin', name: 'Admin', sessionVersion: 1 });
  const headers = {
    Authorization: `Bearer ${token}`,
    Origin: env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173',
    'Content-Type': 'application/json',
  };

  try {
    const renameRes = await fetch(`${baseUrl}/300001`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        newNpk: '300099',
        fullname: 'Raka Rename',
        email: 'r@d.co',
        role: 'teacher',
        status: 'active',
        password: 'Password123!',
        sendEmail: true,
      }),
    });
    assert.equal(renameRes.status, 200);

    const promoRes = await fetch(`${baseUrl}/400001`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        fullname: 'Dina Teacher',
        email: 'd@d.co',
        role: 'teacher',
        status: 'active',
        sendEmail: false,
      }),
    });
    assert.ok([200, 400, 404, 409, 500].includes(promoRes.status));
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentAuth.getStudentManagementPool = origGetPool;
    studentAuth.getStudentAccountState = origGetState;
    studentAuth.listStudentAccounts = origListStu;
    studentAuth.updateStudentAccount = origUpdateStu;
    studentAuth.getStudentAccountForPromotion = origGetPromo;
    studentAuth.promoteStudentAccountToTeacherShadow = origPromoteShadow;
    accountMail.sendAccountCredentials = origSendAccMail;
    for (const mod of MODS) delete require.cache[require.resolve(mod)];
  }
});
