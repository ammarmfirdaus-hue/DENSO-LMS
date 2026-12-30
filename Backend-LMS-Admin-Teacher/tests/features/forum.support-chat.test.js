const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');

const express = require('express');
const http = require('node:http');
const { sql, pool } = require('../../src/config/database');
const env = require('../../src/config/env');
const studentAuth = require('../../src/services/student-auth');
const { issueToken } = require('../../src/services/auth');

async function withServer(prefix, router, user, fn) {
  const app = express();
  app.use(express.json());
  app.use(prefix, router);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const token = issueToken({
    sub: user.sub,
    role: user.role,
    name: user.name || 'Tester',
    student_id: user.student_id,
    sessionVersion: 1,
  });
  const origin =
    user.role === 'student'
      ? env.STUDENT_APP_URL || 'http://127.0.0.1:8082'
      : env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173';
  const headers = { Authorization: `Bearer ${token}`, Origin: origin, 'Content-Type': 'application/json' };
  try {
    return await fn(`http://127.0.0.1:${port}${prefix}`, headers);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
}

// Verifies forum routes support management overview, threads, and edge cases.
test('forum routes support management overview, threads, and edge cases', async () => {
  const origReq = pool.request;
  const origTx = sql.Transaction;
  const origSqlReq = sql.Request;
  const origStuPool = studentAuth.getStudentManagementPool;
  const origActive = studentAuth.isStudentSessionActive;

  try {
    delete require.cache[require.resolve('../../src/routes/forum')];
  } catch {}
  let currentUser = { employee_npk: '100001', role: 'admin', status: 'active', fullname: 'Admin', session_version: 1 };
  let isForumOpen = true;
  const threadStatus = 'visible';

  const makeReq = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version')) return { recordset: [currentUser] };
      if (s.includes('course_sessions') && s.includes('unanswered_count'))
        return { recordset: [{ course_code: 'DX-K3-001', session_code: 102, is_open: 1, threads_count: 1 }] };
      if (s.includes('SELECT TOP 1 status FROM dbo.courses')) return { recordset: [{ status: 'active' }] };
      if (s.includes('SELECT COUNT_BIG(*) AS total FROM dbo.course_sessions')) return { recordset: [{ total: 1 }] };
      if (s.includes('SELECT TOP 1 1 AS ok FROM dbo.courses')) return { recordset: [{ ok: 1 }] };
      if (s.includes('FROM dbo.employee_accounts'))
        return { recordset: [{ npk: '100001', name: 'Admin', role: 'admin' }] };
      if (s.includes('AS is_open')) return { recordset: [{ is_open: isForumOpen ? 1 : 0 }] };
      if (s.includes('FROM dbo.forum_threads t WHERE t.thread_id=@id'))
        return { recordset: [{ thread_id: 7, course_code: 'DX-K3-001', session_code: '102', status: threadStatus }] };
      if (s.includes('INSERT INTO dbo.forum_threads')) return { recordset: [{ thread_id: 7 }] };
      if (s.includes('FROM dbo.forum_replies r')) return { recordset: [{ reply_id: 11, body: 'Balasan' }] };
      if (s.includes('FROM dbo.forum_likes')) return { recordset: [{ liked: true, likes_count: 1 }] };
      if (s.includes('thread_id'))
        return {
          recordset: [
            { thread_id: 7, course_code: 'DX-K3-001', session_code: '102', title: 'Topik', status: threadStatus },
          ],
        };
      return { recordset: [] };
    },
  });
  pool.request = makeReq;
  sql.Transaction = class {
    async begin() {}
    async commit() {}
    async rollback() {}
  };
  sql.Request = class {
    constructor() {
      return makeReq();
    }
  };
  studentAuth.isStudentSessionActive = async () => true;
  studentAuth.studentHasCourseAccess = async () => true;
  studentAuth.studentHasSessionAccess = async () => true;
  studentAuth.getStudentIdentity = async () => ({ npk: '400001', name: 'Dina', role: 'student' });
  studentAuth.isStudentSessionActive = async () => true;
  studentAuth.getStudentManagementPool = () => ({
    async execute(q) {
      const s = String(q);
      if (s.includes('student_accounts')) return [[{ npk: '400001', fullname: 'Dina', account_type: 'student' }]];
      return [[{ ok: 1 }]];
    },
  });

  try {
    const forumRouter = require('../../src/routes/forum');
    await withServer(
      '/api/v1/forum',
      forumRouter,
      { sub: '100001', role: 'admin', name: 'Admin' },
      async (base, headers) => {
        assert.equal((await fetch(`${base}/management/courses`, { headers })).status, 200);
        assert.equal(
          (await fetch(`${base}/management/threads?courseCode=DX-K3-001&sessionCode=102`, { headers })).status,
          200
        );
        assert.equal((await fetch(`${base}/courses/DX-K3-001/sessions/102`, { headers })).status, 200);
        assert.equal(
          (
            await fetch(`${base}/management/sessions/DX-K3-001/102`, {
              method: 'PATCH',
              headers,
              body: JSON.stringify({ isOpen: false }),
            })
          ).status,
          200
        );

        const created = await fetch(`${base}/management/threads`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            courseCode: 'DX-K3-001',
            sessionCode: '102',
            title: 'Diskusi LOTO',
            body: 'Pertanyaan LOTO',
          }),
        });
        assert.equal(created.status, 201);

        assert.equal((await fetch(`${base}/threads/7`, { headers })).status, 200);
        assert.equal(
          (
            await fetch(`${base}/threads/7/replies`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ body: 'Sudah dijawab' }),
            })
          ).status,
          201
        );
        assert.equal(
          (
            await fetch(`${base}/likes`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ targetType: 'thread', targetId: 7 }),
            })
          ).status,
          200
        );
        assert.equal(
          (await fetch(`${base}/7/status`, { method: 'PATCH', headers, body: JSON.stringify({ status: 'locked' }) }))
            .status,
          200
        );
        assert.equal((await fetch(`${base}/uploads/invalid.exe`, { headers })).status, 404);
      }
    );

    currentUser = { employee_npk: '400001', role: 'student', status: 'active', session_version: 1 };
    await withServer(
      '/api/v1/forum',
      forumRouter,
      { sub: '400001', role: 'student', name: 'Dina', student_id: 1 },
      async (base, headers) => {
        assert.equal((await fetch(`${base}/management/courses`, { headers })).status, 403);
        isForumOpen = false;
        const closed = await fetch(`${base}/courses/DX-K3-001/sessions/102/threads`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ title: 'Topik Siswa', body: 'Isi topik' }),
        });
        assert.equal(closed.status, 423);
        isForumOpen = true;
        const ok = await fetch(`${base}/courses/DX-K3-001/sessions/102/threads`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ title: 'Topik Siswa', body: 'Isi topik' }),
        });
        assert.equal(ok.status, 201);
      }
    );
  } finally {
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentAuth.getStudentManagementPool = origStuPool;
    studentAuth.isStudentSessionActive = origActive;
    await studentAuth.closeStudentAuthPool().catch(() => {});
  }
});

// Verifies support-chat routes handle admin presence heartbeat and edge cases.
test('support-chat routes handle admin presence heartbeat and edge cases', async () => {
  const origReq = pool.request;
  const origStuPool = studentAuth.getStudentManagementPool;
  const origActive = studentAuth.isStudentSessionActive;
  try {
    delete require.cache[require.resolve('../../src/routes/support-chat')];
  } catch {}

  const currentUser = { employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 };
  pool.request = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      if (s.includes('session_version')) return { recordset: [currentUser] };
      if (s.includes('FROM dbo.support_admin_presence'))
        return { recordset: [{ admin_npk: '100001', admin_name: 'Admin', last_seen_at: new Date() }] };
      if (s.includes('WITH latest AS'))
        return { recordset: [{ student_id: 1, student_npk: '400001', last_message: 'Halo', unread_count: 1 }] };
      if (s.includes('INSERT INTO dbo.support_chat_messages'))
        return { recordset: [{ message_id: 55, student_id: 1, message_text: 'Baik dibantu' }] };
      if (s.includes('DELETE FROM dbo.support_chat_messages')) return { rowsAffected: [2] };
      if (s.includes('FROM dbo.support_chat_messages'))
        return { recordset: [{ message_id: 10, student_id: 1, message_text: 'Butuh bantuan' }] };
      return { recordset: [] };
    },
  });
  studentAuth.isStudentSessionActive = async () => true;
  studentAuth.getStudentManagementPool = () => ({
    async execute() {
      return [[{ student_id: 1, npk: '400001', fullname: 'Dina' }]];
    },
  });

  try {
    const chatRouter = require('../../src/routes/support-chat');
    await withServer(
      '/api/v1/support-chat',
      chatRouter,
      { sub: '100001', role: 'admin', name: 'Admin' },
      async (base, headers) => {
        assert.equal((await fetch(`${base}/heartbeat`, { method: 'POST', headers })).status, 200);
        assert.equal((await fetch(`${base}/conversations`, { headers })).status, 200);
        assert.equal((await fetch(`${base}/messages?student_id=1&mark_read=1`, { headers })).status, 200);
        assert.equal(
          (
            await fetch(`${base}/messages`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ student_id: 1, message_text: 'Halo siswa' }),
            })
          ).status,
          201
        );
        assert.equal((await fetch(`${base}/conversations/1`, { method: 'DELETE', headers })).status, 200);
      }
    );

    await withServer(
      '/api/v1/support-chat',
      chatRouter,
      { sub: '400001', role: 'student', name: 'Dina', student_id: 1 },
      async (base, headers) => {
        assert.equal((await fetch(`${base}/messages?student_id=999`, { headers })).status, 403);
        assert.equal((await fetch(`${base}/messages?student_id=1`, { headers })).status, 200);
        assert.equal(
          (
            await fetch(`${base}/messages`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ message_text: 'Pertanyaan saya' }),
            })
          ).status,
          201
        );
        assert.equal((await fetch(`${base}/heartbeat`, { method: 'POST', headers })).status, 403);
      }
    );
  } finally {
    pool.request = origReq;
    studentAuth.getStudentManagementPool = origStuPool;
    studentAuth.isStudentSessionActive = origActive;
    await studentAuth.closeStudentAuthPool().catch(() => {});
  }
});
