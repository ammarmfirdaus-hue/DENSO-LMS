// Users and notifications route tests: full CRUD lifecycle, notification broadcast, SSE stream, and push subscriptions.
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

const origListStu = studentAuth.listStudentAccounts;
const origGetPool = studentAuth.getStudentManagementPool;
const origCreateStu = studentAuth.createStudentAccount;
const origUpdateStu = studentAuth.updateStudentAccount;
const origDelStu = studentAuth.deleteStudentAccount;
const origGetState = studentAuth.getStudentAccountState;
const origListRecipients = studentAuth.listActiveStudentRecipients;
const origSendPush = webPush.sendPushToAudience;
const origMailConfigured = notifMail.isMailConfigured;

studentAuth.listStudentAccounts = async () => [
  {
    employee_npk: '400001',
    fullname: 'Dina',
    email: 'd@d.co',
    role: 'student',
    status: 'active',
    department: 'Produksi',
    created_at: '2026-12-20T00:00:00Z',
  },
];
studentAuth.getStudentManagementPool = () => ({
  async execute(q, params) {
    if (q.includes('FROM student_accounts') && params?.[0] === '400001') {
      return [
        [
          {
            student_id: 1,
            employee_npk: '400001',
            fullname: 'Dina',
            email: 'd@d.co',
            role: 'student',
            status: 'active',
            department: 'Produksi',
            position: 'Op',
            phone_number: '0812',
          },
        ],
      ];
    }
    if (q.includes('FROM course_enrollments e'))
      return [[{ course_code: 'DX-01', title: 'LOTO', progress: 100, enrollment_status: 'completed', score: 90 }]];
    if (q.includes('FROM activity_logs')) return [[{ activity_id: 1, activity_type: 'login' }]];
    return [[]];
  },
});
studentAuth.createStudentAccount = async () => ({ npk: '400099' });
studentAuth.updateStudentAccount = async (npk, data) =>
  npk === '400001'
    ? { npk: data.newNpk || npk, department: 'Produksi', position: 'Op', phone_number: '0812', avatar_path: null }
    : null;
studentAuth.deleteStudentAccount = async (npk) => npk === '400001';
studentAuth.getStudentAccountState = async (npk) => (npk === '400001' ? { status: 'active', hasPassword: true } : null);
studentAuth.listActiveStudentRecipients = async () => [{ employee_npk: '400001', fullname: 'Dina', email: 'd@d.co' }];
webPush.sendPushToAudience = async () => {};
notifMail.isMailConfigured = () => false;

const RELOAD_MODS = [
  '../../src/routes/users',
  '../../src/routes/users/queries',
  '../../src/routes/users/mutations',
  '../../src/routes/users/helpers',
  '../../src/routes/notifications',
  '../../src/routes/notifications/crud',
  '../../src/routes/notifications/send',
  '../../src/routes/notifications/streams',
];
for (const mod of RELOAD_MODS) delete require.cache[require.resolve(mod)];
const usersRouter = require('../../src/routes/users');
const notificationsRouter = require('../../src/routes/notifications');

async function withApp(path, router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use(path, router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}${path}`;
  const token = issueToken({ sub: user.sub, role: user.role, name: 'Admin Test', sessionVersion: 1 });
  const headers = {
    Authorization: `Bearer ${token}`,
    Origin: env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173',
    'Content-Type': 'application/json',
  };
  try {
    return await fn(baseUrl, headers);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

// List, detail, create, update, and delete work for both students and employees; self-deactivation and self-deletion return 409.
test('users query and mutation routes handle list and edge cases', async () => {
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
      if (q.includes('COUNT(*) AS total')) return { recordset: [{ total: 2 }] };
      if (q.includes('SELECT TOP 1 1 AS has_pending')) return { recordset: [] };
      return { recordset: [] };
    }
  };

  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('FROM dbo.employee_accounts ea') && !q.includes('WHERE')) {
        return {
          recordset: [
            {
              employee_npk: '300001',
              fullname: 'Raka',
              role: 'teacher',
              status: 'active',
              department: 'HSE',
              created_at: '2026-12-19T00:00:00Z',
            },
          ],
        };
      }
      if (q.includes('FROM dbo.employee_accounts ea WHERE ea.employee_npk')) {
        return {
          recordset: [{ employee_npk: '300001', fullname: 'Raka', email: 'r@d.co', role: 'teacher', status: 'active' }],
        };
      }
      if (q.includes('SELECT role,status,password_hash FROM dbo.employee_accounts')) {
        return { recordset: [{ role: 'teacher', status: 'active', password_hash: 'h' }] };
      }
      if (q.includes('UPDATE dbo.employee_accounts SET')) {
        return {
          recordset: [
            { employee_npk: '300001', fullname: 'Raka Updated', email: 'r@d.co', role: 'teacher', status: 'active' },
          ],
        };
      }
      if (q.includes('SELECT COUNT(*) AS total')) return { recordset: [{ total: 1 }] };
      if (q.includes('SELECT COUNT(*) AS total FROM dbo.student_certificates')) return { recordset: [{ total: 1 }] };
      if (q.includes('avatar_path') && q.includes('FROM dbo.employee_accounts')) {
        return { recordset: [{ employee_npk: '300001', avatar_path: null }] };
      }
      return { recordset: [] };
    },
  });

  try {
    await withApp('/api/v1/users', usersRouter, { sub: '100001', role: 'admin' }, async (baseUrl, headers) => {
      assert.equal((await fetch(baseUrl, { headers })).status, 200);
      assert.equal((await fetch(`${baseUrl}/400001/detail`, { headers })).status, 200);
      assert.equal((await fetch(`${baseUrl}/300001/detail`, { headers })).status, 200);

      assert.equal(
        (
          await fetch(baseUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              npk: '400099',
              fullname: 'Baru',
              email: 'b@d.co',
              password: 'Password123!',
              role: 'student',
            }),
          })
        ).status,
        201
      );
      assert.equal(
        (
          await fetch(baseUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              npk: '300099',
              fullname: 'Guru Baru',
              email: 'g@d.co',
              password: 'Password123!',
              role: 'teacher',
            }),
          })
        ).status,
        201
      );

      assert.equal(
        (
          await fetch(`${baseUrl}/400001`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({
              fullname: 'Dina Update',
              email: 'd@d.co',
              role: 'student',
              status: 'active',
              sendEmail: false,
            }),
          })
        ).status,
        200
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/300001`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({
              fullname: 'Raka Update',
              email: 'r@d.co',
              role: 'teacher',
              status: 'active',
              sendEmail: false,
            }),
          })
        ).status,
        200
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/100001`, {
            method: 'PUT',
            headers,
            body: JSON.stringify({ fullname: 'Self', email: 's@d.co', role: 'student', status: 'inactive' }),
          })
        ).status,
        409
      );

      assert.equal((await fetch(`${baseUrl}/400001`, { method: 'DELETE', headers })).status, 200);
      assert.equal((await fetch(`${baseUrl}/300001`, { method: 'DELETE', headers })).status, 200);
      assert.equal((await fetch(`${baseUrl}/100001`, { method: 'DELETE', headers })).status, 409);
      assert.equal((await fetch(`${baseUrl}/300001/avatar`, { method: 'DELETE', headers })).status, 200);
    });
  } finally {
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
  }
});

// Notification unread counts, member lists, read/delete endpoints, broadcasts, SSE events, and push subscribe/unsubscribe all respond correctly.
test('notifications crud, send, and edge cases', async () => {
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
    async query() {
      return { recordset: [{ notification_id: 77, audience_role: 'student', recipient_npk: '400001' }] };
    }
  };

  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      if (q.includes('AS unread_count') && !q.includes('TOP (@limit)') && !q.includes('FETCH NEXT @limit ROWS ONLY'))
        return { recordset: [{ unread_count: 3 }] };
      if (q.includes("FROM dbo.employee_accounts WHERE status = 'active'"))
        return { recordset: [{ employee_npk: '100001', fullname: 'Admin', role: 'admin' }] };
      if (q.includes('TOP (@limit)') || q.includes('FETCH NEXT @limit ROWS ONLY'))
        return { recordsets: [[{ notification_id: 77, title: 'Tes', is_read: false }], [{ unread_count: 1 }]] };
      if (q.includes('SELECT CAST(1 AS BIT) AS available')) return { recordset: [{ available: 1 }] };
      if (q.includes('FROM dbo.lms_notifications WHERE image_url=@path')) return { recordset: [] };
      return { recordset: [] };
    },
  });

  try {
    await withApp(
      '/api/v1/notifications',
      notificationsRouter,
      { sub: '100001', role: 'admin' },
      async (baseUrl, headers) => {
        assert.equal((await fetch(`${baseUrl}/unread-count`, { headers })).status, 200);
        assert.equal((await fetch(`${baseUrl}/members`, { headers })).status, 200);
        assert.equal((await fetch(`${baseUrl}?limit=20`, { headers })).status, 200);
        assert.equal((await fetch(`${baseUrl}/read-all`, { method: 'POST', headers })).status, 200);
        assert.equal((await fetch(`${baseUrl}/77/read`, { method: 'POST', headers })).status, 200);
        assert.equal((await fetch(`${baseUrl}/77`, { method: 'DELETE', headers })).status, 200);
        assert.equal((await fetch(baseUrl, { method: 'DELETE', headers })).status, 200);
        assert.equal((await fetch(`${baseUrl}/push/vapid-public-key`, { headers })).status, 200);
        assert.equal((await fetch(`${baseUrl}/uploads/00000000-0000-4000-8000-000000000000.webp`)).status, 404);

        let r = await fetch(baseUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            title: 'Pengumuman',
            message: 'Ujian dimulai',
            category: 'announcement',
            priority: 'important',
            targetMode: 'members',
            targetMembers: [{ npk: '400001', role: 'student', name: 'Dina' }],
            sendEmail: false,
          }),
        });
        assert.equal(r.status, 201);

        r = await fetch(baseUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            title: 'Info Semua',
            message: 'Harap baca',
            category: 'system',
            priority: 'normal',
            targetMode: 'role',
            targetRoles: ['student'],
            sendEmail: false,
          }),
        });
        assert.equal(r.status, 201);

        const ac = new AbortController();
        setTimeout(() => ac.abort(), 40);
        await fetch(`${baseUrl}/events`, {
          headers: { Authorization: headers.Authorization },
          signal: ac.signal,
        }).catch(() => {});
        assert.equal(
          (
            await fetch(`${baseUrl}/push/subscribe`, {
              method: 'POST',
              headers,
              body: JSON.stringify({
                endpoint: 'https://push.example.com/1',
                keys: { p256dh: 'k1234567890abcdef', auth: 'auth123456' },
              }),
            })
          ).status,
          200
        );
        assert.equal(
          (
            await fetch(`${baseUrl}/push/unsubscribe`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ endpoint: 'https://push.example.com/1' }),
            })
          ).status,
          200
        );
      }
    );
  } finally {
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentAuth.listStudentAccounts = origListStu;
    studentAuth.getStudentManagementPool = origGetPool;
    studentAuth.createStudentAccount = origCreateStu;
    studentAuth.updateStudentAccount = origUpdateStu;
    studentAuth.deleteStudentAccount = origDelStu;
    studentAuth.getStudentAccountState = origGetState;
    studentAuth.listActiveStudentRecipients = origListRecipients;
    webPush.sendPushToAudience = origSendPush;
    notifMail.isMailConfigured = origMailConfigured;
    for (const mod of RELOAD_MODS) delete require.cache[require.resolve(mod)];
  }
});
