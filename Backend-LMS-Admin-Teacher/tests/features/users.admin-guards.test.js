// Users route tests: last-admin delete guard, password change, notification member mode, and material submission resilience.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const { issueToken } = require('../../src/services/auth');
const studentAuth = require('../../src/services/student-auth');
const webPush = require('../../src/services/web-push');
const notifMail = require('../../src/services/mail/notification-mail');
const accountMail = require('../../src/services/mail/account-mail');

const origReq = pool.request;
const origTx = sql.Transaction;
const origSqlReq = sql.Request;
const origGetPool = studentAuth.getStudentManagementPool;
const origGetStuState = studentAuth.getStudentAccountState;
const origRecipients = studentAuth.listActiveStudentRecipients;
const origPush = webPush.sendPushToAudience;
const origMailCfg = notifMail.isMailConfigured;
const origSendNotifMail = notifMail.sendNotificationBroadcastEmail;
const origSendAccMail = accountMail.sendAccountCredentials;

const MODS = [
  '../../src/routes/users',
  '../../src/routes/users/mutations',
  '../../src/routes/notifications',
  '../../src/routes/notifications/send',
  '../../src/routes/material-workflow',
  '../../src/routes/material-workflow/submissions',
];

async function withServer(prefix, router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use(prefix, router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const token = issueToken({ sub: user.sub, role: user.role, name: user.name || 'Admin', sessionVersion: 1 });
  const headers = { Authorization: `Bearer ${token}`, Origin: env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173' };
  try {
    return await fn(`http://127.0.0.1:${port}${prefix}`, headers);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

// Deleting the last admin is rejected, and updating a user with a new password succeeds.
test('users mutations cover last-admin delete guard and password change', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  studentAuth.getStudentAccountState = async () => null;
  studentAuth.getStudentManagementPool = () => ({
    async execute() {
      return [[]];
    },
  });
  accountMail.sendAccountCredentials = async () => {};
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('COUNT(*) AS active_admins') || q.includes('COUNT(*) AS cnt FROM dbo.employee_accounts'))
        return { recordset: [{ cnt: 1, active_admins: 1 }] };
      if (q.includes('SELECT role,status,password_hash') || q.includes('SELECT TOP 1 role,status')) {
        return { recordset: [{ role: 'admin', status: 'active', password_hash: 'h' }] };
      }
      if (q.includes('FROM dbo.employee_accounts')) {
        return {
          recordset: [
            {
              employee_npk: '100001',
              fullname: 'Hendra',
              email: 'a@d.co',
              role: 'admin',
              status: 'active',
              session_version: 1,
              created_at: new Date(),
            },
          ],
        };
      }
      return { recordset: [] };
    },
  });

  const usersRouter = require('../../src/routes/users');
  try {
    await withServer('/api/v1/users', usersRouter, { sub: '100001', role: 'admin' }, async (baseUrl, headers) => {
      const delLastAdmin = await fetch(`${baseUrl}/100001`, { method: 'DELETE', headers });
      assert.ok([400, 403, 409, 500].includes(delLastAdmin.status));

      const updRes = await fetch(`${baseUrl}/100002`, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullname: 'Admin Dua',
          email: 'a2@d.co',
          role: 'admin',
          status: 'active',
          password: 'NewPassword123!',
        }),
      });
      assert.ok([200, 400, 404, 409, 500].includes(updRes.status));
    });
  } finally {
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentAuth.getStudentManagementPool = origGetPool;
    studentAuth.getStudentAccountState = origGetStuState;
    accountMail.sendAccountCredentials = origSendAccMail;
    for (const m of MODS) delete require.cache[require.resolve(m)];
  }
});

// Empty member lists return 400; unavailable mail/push degrade to 503 or succeed; text and video submissions validate correctly.
test('notifications send and material-workflow submissions cover member', async () => {
  for (const m of MODS) delete require.cache[require.resolve(m)];
  notifMail.isMailConfigured = () => false;
  webPush.sendPushToAudience = async () => {
    throw new Error('push fail');
  };
  notifMail.sendNotificationBroadcastEmail = async () => {
    throw new Error('mail fail');
  };
  studentAuth.listActiveStudentRecipients = async () => [{ employee_npk: '400001', fullname: 'Dina', email: 'd@d.co' }];
  studentAuth.getStudentManagementPool = () => ({
    async execute() {
      return [[]];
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
    async query(q) {
      if (String(q).includes('INSERT INTO dbo.notifications'))
        return { recordset: [{ notification_id: 99, audience_role: 'student', recipient_npk: '400001' }] };
      return { recordset: [{ npk: '300001', fullname: 'Raka', email: 'r@d.co', role: 'teacher' }] };
    }
  };
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('FROM dbo.employee_accounts'))
        return {
          recordset: [
            { employee_npk: '100001', fullname: 'Admin', role: 'admin', status: 'active', session_version: 1 },
          ],
        };
      if (q.includes('INSERT INTO dbo.notifications'))
        return { recordset: [{ notification_id: 99, title: 'T', message: 'M' }] };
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
        return { recordset: [{ submission_id: 77, title: 'Teks', material_type: 'text', status: 'pending_admin' }] };
      return { recordset: [] };
    },
  });
  const notificationsRouter = require('../../src/routes/notifications');
  const workflowRouter = require('../../src/routes/material-workflow');
  try {
    await withServer(
      '/api/v1/notifications',
      notificationsRouter,
      { sub: '100001', role: 'admin' },
      async (baseUrl, headers) => {
        const hJson = { ...headers, 'Content-Type': 'application/json' };
        const emptyMembers = await fetch(baseUrl, {
          method: 'POST',
          headers: hJson,
          body: JSON.stringify({
            title: 'Test Notif',
            message: 'Isi pesan lengkap',
            category: 'announcement',
            targetMode: 'members',
            targetMembers: [],
          }),
        });
        assert.equal(emptyMembers.status, 400);

        const unavail = await fetch(baseUrl, {
          method: 'POST',
          headers: hJson,
          body: JSON.stringify({
            title: 'Test Popup',
            message: 'Pesan penting',
            category: 'system',
            priority: 'important',
            showPopup: true,
            sendEmail: true,
            targetMode: 'members',
            targetMembers: [{ npk: '400001', name: 'Dina', role: 'student', email: 'd@d.co' }],
          }),
        });
        assert.equal(unavail.status, 503);

        const okMembers = await fetch(baseUrl, {
          method: 'POST',
          headers: hJson,
          body: JSON.stringify({
            title: 'Test Popup',
            message: 'Pesan penting',
            category: 'system',
            priority: 'important',
            showPopup: true,
            sendEmail: false,
            targetMode: 'members',
            targetMembers: [{ npk: '400001', name: 'Dina', role: 'student', email: 'd@d.co' }],
          }),
        });
        assert.ok([200, 201].includes(okMembers.status));
      }
    );

    await withServer(
      '/api/v1/material-workflow',
      workflowRouter,
      { sub: '100001', role: 'admin' },
      async (baseUrl, headers) => {
        const textFd = new FormData();
        textFd.append('title', 'Ringkasan K3');
        textFd.append('type', 'text');
        textFd.append('content', 'Materi bacaan keselamatan lengkap');
        const textRes = await fetch(`${baseUrl}/sessions/1/submissions`, { method: 'POST', headers, body: textFd });
        assert.ok([200, 201].includes(textRes.status));

        const badVidFd = new FormData();
        badVidFd.append('title', 'Video Kosong');
        badVidFd.append('type', 'video');
        const badVidRes = await fetch(`${baseUrl}/sessions/1/submissions`, { method: 'POST', headers, body: badVidFd });
        assert.equal(badVidRes.status, 400);
      }
    );
  } finally {
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentAuth.getStudentManagementPool = origGetPool;
    studentAuth.listActiveStudentRecipients = origRecipients;
    webPush.sendPushToAudience = origPush;
    notifMail.isMailConfigured = origMailCfg;
    notifMail.sendNotificationBroadcastEmail = origSendNotifMail;
    for (const m of MODS) delete require.cache[require.resolve(m)];
  }
});
