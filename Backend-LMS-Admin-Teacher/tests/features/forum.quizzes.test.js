const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const mysql = require('mysql2/promise');
const express = require('express');
const bcrypt = require('bcryptjs');
const sharp = require('sharp');

let mysqlHandler = async (_q, _p) => [[]];
const mockConn = {
  async beginTransaction() {},
  async execute(q, p) {
    return mysqlHandler(q, p);
  },
  async query(q, p) {
    return mysqlHandler(q, p);
  },
  async commit() {},
  async rollback() {},
  release() {},
};
const mockMysqlPool = {
  async execute(q, p) {
    return mysqlHandler(q, p);
  },
  async query(q, p) {
    return mysqlHandler(q, p);
  },
  async getConnection() {
    return mockConn;
  },
  async end() {},
};

process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-only-jwt-secret-key-at-least-32-chars!!';
process.env.JWT_ISSUER = process.env.JWT_ISSUER || 'dls-admin-teacher-api';
process.env.JWT_AUDIENCE = process.env.JWT_AUDIENCE || 'dls-admin-teacher-web';
process.env.FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5173';
process.env.STUDENT_APP_URL = process.env.STUDENT_APP_URL || 'http://127.0.0.1:8082';
process.env.STUDENT_AUTH_ENABLED = 'true';

const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { sql, pool } = require('../../src/config/database');
const studentAuth = require('../../src/services/student-auth');
const quizStore = require('../../src/services/quiz-store');

function makeToken(payload = { sub: '100001', role: 'admin', name: 'Admin Test' }) {
  return jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
}

async function startMountedApp(mountPath, router) {
  const app = express();
  app.use(express.json());
  app.use(mountPath, router);
  app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: { message: err.message } }));
  const server = await new Promise((resolve) => {
    const s = http.createServer(app);
    s.listen(0, '127.0.0.1', () => resolve(s));
  });
  return { server, base: `http://127.0.0.1:${server.address().port}${mountPath}` };
}

// Verifies forum, quizzes, and edge cases.
test('forum, quizzes, and edge cases', async () => {
  const origReq = pool.request;
  const origTx = sql.Transaction;
  const origSqlReq = sql.Request;
  const origActive = studentAuth.isStudentSessionActive;
  const origAuthEnabled = env.STUDENT_AUTH_ENABLED;

  env.STUDENT_AUTH_ENABLED = 'true';
  await studentAuth.closeStudentAuthPool().catch(() => {});
  await quizStore.closeQuizStore().catch(() => {});
  const spyPool = jest.spyOn(mysql, 'createPool').mockReturnValue(mockMysqlPool);
  const spyConn = jest.spyOn(mysql, 'createConnection').mockResolvedValue(mockConn);

  let passHash = '';
  let forumOpen = 1;
  const threadStatus = 'visible';
  let quizExists = false;
  let attemptCount = 2;
  let courseReviewStatus = 'draft';
  const employeeActive = true;
  const teacherStudentModeOk = true;
  let forceMeSqlError = false;
  const createdFiles = [];

  passHash = await bcrypt.hash('OldPass123!', 4);

  function resolveAuthAndAccountSql(s) {
    if (s.includes('session_version')) {
      return {
        recordset: employeeActive
          ? [{ employee_npk: '100001', role: 'admin', status: 'active', session_version: 1 }]
          : [],
      };
    }
    if (forceMeSqlError && s.includes('department, position, phone_number')) {
      throw new Error('forced db error');
    }
    if (s.includes('role_permissions')) return { recordset: [] };
    if (
      s.includes('SELECT 1 AS allowed FROM dbo.courses') ||
      s.includes('SELECT 1 AS allowed FROM dbo.course_sessions')
    ) {
      return { recordset: [{ allowed: 1 }] };
    }
    if (s.includes("WHERE employee_npk=@npk AND role='teacher'")) {
      return {
        recordset: teacherStudentModeOk
          ? [{ employee_npk: '300001', fullname: 'Trainer Satu', email: 't@denso.co.id' }]
          : [],
      };
    }
    if (s.includes("role IN ('admin','teacher','reviewer')")) {
      return { recordset: [{ npk: '100001', name: 'Admin Test', role: 'admin' }] };
    }
    if (s.includes('SELECT employee_npk, fullname, email, role')) {
      return {
        recordset: [
          {
            employee_npk: '100001',
            fullname: 'Admin Test',
            email: 'a@denso.co.id',
            role: 'admin',
            status: 'active',
            department: 'IT',
            position: 'Staff',
            phone_number: '081234567',
            avatar_path: null,
          },
        ],
      };
    }
    if (s.includes('SELECT password_hash, avatar_path')) {
      return { recordset: teacherStudentModeOk ? [{ password_hash: passHash, avatar_path: null }] : [] };
    }
    return null;
  }

  function resolveForumAndCourseSql(s) {
    if (s.includes('FROM dbo.forum_threads') && s.includes('WHERE thread_id=@id')) {
      return { recordset: [{ thread_id: 7, course_code: 'DX-K3-001', session_code: '101', status: threadStatus }] };
    }
    if (s.includes('INSERT INTO dbo.forum_threads')) return { recordset: [{ thread_id: 7 }] };
    if (s.includes('FROM dbo.forum_replies') && s.includes('WHERE reply_id=@id'))
      return { recordset: [{ thread_id: 7 }] };
    if (s.includes('FROM dbo.forum_likes')) return { recordset: [{ liked: 1, likes_count: 1 }] };
    if (s.includes('COALESCE((SELECT TOP 1 is_open')) return { recordset: [{ is_open: forumOpen }] };
    if (s.includes('FROM dbo.courses c JOIN dbo.course_sessions'))
      return {
        recordset: [
          {
            course_code: 'DX-K3-001',
            course_title: 'K3',
            session_code: 101,
            session_title: 'Intro',
            is_open: forumOpen,
          },
        ],
      };
    if (s.includes('FROM dbo.forum_threads t'))
      return { recordset: [{ thread_id: 7, title: 'Topik 1', status: threadStatus }] };
    if (s.includes('FROM dbo.forum_replies r')) return { recordset: [{ reply_id: 11, body: 'Balasan' }] };
    if (s.includes('FROM dbo.courses') && s.includes('WHERE course_code=@code')) {
      return {
        recordset: [
          {
            course_id: 10,
            course_code: 'DX-K3-001',
            title: 'K3',
            description: '',
            category: 'Wajib',
            enrollment_scope: 'all',
            review_status: courseReviewStatus,
          },
        ],
      };
    }
    if (s.includes('FROM dbo.courses') && s.includes('ORDER BY created_at DESC')) {
      return { recordset: [{ course_code: 'DX-K3-001', title: 'K3' }] };
    }
    return null;
  }

  const mockReq = () => ({
    input() {
      return this;
    },
    async query(q) {
      const s = String(q);
      const authRes = resolveAuthAndAccountSql(s);
      if (authRes) return authRes;
      const forumRes = resolveForumAndCourseSql(s);
      if (forumRes) return forumRes;
      if (s.includes('FROM dbo.support_admin_presence')) {
        return {
          recordset: [{ admin_npk: '100001', admin_name: 'Admin Test', last_seen_at: new Date().toISOString() }],
        };
      }
      if (s.includes('FROM dbo.support_chat_messages') || s.includes('INSERT INTO dbo.support_chat_messages')) {
        return {
          recordset: [
            {
              message_id: 99,
              student_id: 1,
              student_npk: '400001',
              student_name: 'Dina',
              sender_role: 'admin',
              message_text: 'Halo',
              created_at: new Date().toISOString(),
            },
          ],
        };
      }
      if (s.includes('DELETE FROM dbo.support_chat_messages')) return { rowsAffected: [2], recordset: [] };
      if (s.includes('SELECT @@ROWCOUNT AS affected')) return { recordset: [{ affected: 1 }] };
      return { recordset: [{ attachment_path: null }] };
    },
  });

  mysqlHandler = async (q) => {
    const s = String(q);
    if (s.includes("status='active'") || s.includes('SELECT 1 FROM student_accounts')) {
      return [
        [
          {
            student_id: 1,
            npk: '400001',
            fullname: 'Dina',
            email: 'dina@denso.co.id',
            department: 'IT',
            position_name: 'Operator',
            avatar_path: null,
          },
        ],
      ];
    }
    if (s.includes('SELECT c.course_code,q.quiz_id')) {
      return [
        [
          {
            course_code: 'DX-K3-001',
            quiz_id: 301,
            quiz_title: 'Post Test',
            description: '',
            passing_score: 75,
            max_tab_violations: 3,
            status: 'published',
            question_count: 1,
            attempt_count: attemptCount,
          },
        ],
      ];
    }
    if (s.includes('SELECT course_id FROM courses')) return [[{ course_id: 10 }]];
    if (s.includes('SELECT q.quiz_id') && s.includes('attempt_count'))
      return [[{ quiz_id: 301, attempt_count: attemptCount }]];
    if (s.includes('SELECT quiz_id FROM course_quizzes')) return quizExists ? [[{ quiz_id: 301 }]] : [[]];
    if (s.includes('FROM course_quizzes q'))
      return quizExists
        ? [
            [
              {
                quiz_id: 301,
                session_id: 0,
                quiz_type: 'post_test',
                title: 'PT',
                description: '',
                passing_score: 75,
                max_tab_violations: 3,
                status: 'published',
              },
            ],
          ]
        : [[]];
    if (s.includes('FROM course_quiz_questions'))
      return [
        [
          {
            question_id: 401,
            question_type: 'pg',
            text: 'Soal 1',
            options: '["A","B"]',
            correct_option: 0,
            points: 100,
          },
        ],
      ];
    if (s.includes('INSERT INTO course_quizzes')) return [{ insertId: 301 }];
    return [{ affectedRows: 1 }];
  };

  pool.request = mockReq;
  sql.Transaction = class {
    async begin() {}
    async commit() {}
    async rollback() {}
  };
  sql.Request = class {
    constructor() {
      return mockReq();
    }
  };
  studentAuth.isStudentSessionActive = async () => true;

  const realPng = await sharp({ create: { width: 4, height: 4, channels: 3, background: { r: 20, g: 120, b: 220 } } })
    .png()
    .toBuffer();

  try {
    // 1. FORUM ROUTES + SSE STREAM
    const forumRouter = require('../../src/routes/forum');
    const fSrv = await startMountedApp('/api/v1/forum', forumRouter);
    try {
      const admH = {
        Authorization: `Bearer ${makeToken({ sub: '100001', role: 'admin', name: 'Admin' })}`,
        Origin: env.FRONTEND_ORIGIN,
        'Content-Type': 'application/json',
      };
      const stuH = {
        Authorization: `Bearer ${makeToken({ sub: '400001', role: 'student', student_id: 1 })}`,
        Origin: env.FRONTEND_ORIGIN,
        'Content-Type': 'application/json',
      };

      assert.equal((await fetch(`${fSrv.base}/management/courses`, { headers: stuH })).status, 403);
      assert.equal((await fetch(`${fSrv.base}/management/courses`, { headers: admH })).status, 200);
      assert.equal((await fetch(`${fSrv.base}/management/threads`, { headers: admH })).status, 400);
      assert.equal(
        (await fetch(`${fSrv.base}/management/threads?courseCode=DX-K3-001&sessionCode=101`, { headers: admH })).status,
        200
      );
      assert.equal((await fetch(`${fSrv.base}/courses/DX-K3-001/sessions/101`, { headers: stuH })).status, 200);
      assert.equal(
        (
          await fetch(`${fSrv.base}/management/sessions/DX-K3-001/101`, {
            method: 'PATCH',
            headers: admH,
            body: JSON.stringify({ isOpen: false }),
          })
        ).status,
        200
      );

      forumOpen = 0;
      assert.equal(
        (
          await fetch(`${fSrv.base}/courses/DX-K3-001/sessions/101/threads`, {
            method: 'POST',
            headers: stuH,
            body: JSON.stringify({ title: 'Tanya', body: 'Isi' }),
          })
        ).status,
        423
      );
      forumOpen = 1;
      assert.equal(
        (
          await fetch(`${fSrv.base}/courses/DX-K3-001/sessions/101/threads`, {
            method: 'POST',
            headers: stuH,
            body: JSON.stringify({ title: 'Tanya Siswa', body: 'Mohon penjelasan' }),
          })
        ).status,
        201
      );

      const fdForum = new FormData();
      fdForum.append('courseCode', 'DX-K3-001');
      fdForum.append('sessionCode', '101');
      fdForum.append('title', 'Pengumuman Admin');
      fdForum.append('body', 'Silakan baca materi');
      fdForum.append('image', new Blob([realPng], { type: 'image/png' }), 'info.png');
      assert.equal(
        (
          await fetch(`${fSrv.base}/management/threads`, {
            method: 'POST',
            headers: { Authorization: admH.Authorization, Origin: admH.Origin },
            body: fdForum,
          })
        ).status,
        201
      );

      assert.equal(
        (
          await fetch(`${fSrv.base}/7/status`, {
            method: 'PATCH',
            headers: admH,
            body: JSON.stringify({ status: 'locked' }),
          })
        ).status,
        200
      );
      assert.equal((await fetch(`${fSrv.base}/threads/7`, { headers: admH })).status, 200);
      assert.equal(
        (
          await fetch(`${fSrv.base}/threads/7/replies`, {
            method: 'POST',
            headers: admH,
            body: JSON.stringify({ body: 'Balasan admin' }),
          })
        ).status,
        201
      );
      assert.equal(
        (
          await fetch(`${fSrv.base}/likes`, {
            method: 'POST',
            headers: admH,
            body: JSON.stringify({ targetType: 'reply', targetId: 11 }),
          })
        ).status,
        200
      );
      assert.equal((await fetch(`${fSrv.base}/uploads/not-uuid.png`, { headers: admH })).status, 404);

      const sseRes = await fetch(`${fSrv.base}/events?courseCode=DX-K3-001&sessionCode=101`, { headers: admH });
      assert.equal(sseRes.status, 200);
      const reader = sseRes.body.getReader();
      await reader.read();
      await reader.cancel();
    } finally {
      await new Promise((r) => fSrv.server.close(r));
    }

    // 2. QUIZZES ROUTES
    const quizzesRouter = require('../../src/routes/quizzes');
    const qSrv = await startMountedApp('/api/v1/quizzes', quizzesRouter);
    try {
      const tchrH = {
        Authorization: `Bearer ${makeToken({ sub: '300001', role: 'teacher' })}`,
        Origin: env.FRONTEND_ORIGIN,
        'Content-Type': 'application/json',
      };
      assert.equal((await fetch(`${qSrv.base}/images/bad.png`)).status, 404);
      assert.equal(
        (
          await fetch(`${qSrv.base}/images`, {
            method: 'POST',
            headers: { Authorization: tchrH.Authorization, Origin: tchrH.Origin },
          })
        ).status,
        400
      );

      const fdQuizImg = new FormData();
      fdQuizImg.append('image', new Blob([realPng], { type: 'image/png' }), 'q.png');
      const imgRes = await fetch(`${qSrv.base}/images`, {
        method: 'POST',
        headers: { Authorization: tchrH.Authorization, Origin: tchrH.Origin },
        body: fdQuizImg,
      });
      assert.equal(imgRes.status, 201);
      const imgJson = await imgRes.json();
      createdFiles.push(path.resolve(__dirname, '../../uploads/quizzes', path.basename(imgJson.imagePath)));

      assert.equal((await fetch(qSrv.base, { headers: tchrH })).status, 200);
      assert.equal((await fetch(`${qSrv.base}/DX-K3-001`, { headers: tchrH })).status, 200);
      quizExists = true;
      assert.equal((await fetch(`${qSrv.base}/DX-K3-001`, { headers: tchrH })).status, 200);

      // Total score != 100 rejected, existing POST 409, fresh POST 201, PUT 200, DELETE archive vs hard delete
      const badQuiz = {
        title: 'Quiz 1',
        passingScore: 75,
        maxTabViolations: 3,
        status: 'draft',
        questions: [
          { questionType: 'pg', text: 'Pertanyaan satu?', options: ['Ya', 'Tidak'], correctOption: 0, points: 50 },
        ],
      };
      assert.equal(
        (await fetch(`${qSrv.base}/DX-K3-001`, { method: 'POST', headers: tchrH, body: JSON.stringify(badQuiz) }))
          .status,
        400
      );

      const validQuiz = {
        title: 'Post Test K3',
        passingScore: 75,
        maxTabViolations: 2,
        status: 'published',
        questions: [
          {
            questionType: 'pg',
            text: 'Pertanyaan pilihan ganda?',
            options: ['Benar', 'Salah'],
            correctOption: 0,
            points: 60,
          },
          { questionType: 'essay', text: 'Jelaskan SOP keselamatan?', answerKey: 'Gunakan APD', points: 40 },
        ],
      };
      assert.equal(
        (await fetch(`${qSrv.base}/DX-K3-001`, { method: 'POST', headers: tchrH, body: JSON.stringify(validQuiz) }))
          .status,
        409
      );
      quizExists = false;
      assert.equal(
        (await fetch(`${qSrv.base}/DX-K3-001`, { method: 'POST', headers: tchrH, body: JSON.stringify(validQuiz) }))
          .status,
        201
      );
      assert.equal(
        (await fetch(`${qSrv.base}/DX-K3-001`, { method: 'PUT', headers: tchrH, body: JSON.stringify(validQuiz) }))
          .status,
        404
      );
      quizExists = true;
      assert.equal(
        (await fetch(`${qSrv.base}/DX-K3-001`, { method: 'PUT', headers: tchrH, body: JSON.stringify(validQuiz) }))
          .status,
        200
      );
      courseReviewStatus = 'published';
      assert.equal(
        (await fetch(`${qSrv.base}/DX-K3-001`, { method: 'PUT', headers: tchrH, body: JSON.stringify(validQuiz) }))
          .status,
        409
      );
      courseReviewStatus = 'draft';

      attemptCount = 2;
      const delArchive = await fetch(`${qSrv.base}/DX-K3-001`, { method: 'DELETE', headers: tchrH });
      assert.equal(delArchive.status, 200);
      assert.equal((await delArchive.json()).archived, true);
      attemptCount = 0;
      const delHard = await fetch(`${qSrv.base}/DX-K3-001`, { method: 'DELETE', headers: tchrH });
      assert.equal(delHard.status, 200);
      assert.equal((await delHard.json()).deleted, true);
    } finally {
      await new Promise((r) => qSrv.server.close(r));
    }

    // 3. AUTH + SUPPORT CHAT ROUTES
    const authRouter = require('../../src/routes/auth');
    const chatRouter = require('../../src/routes/support-chat');
    const aSrv = await startMountedApp('/api/v1/auth', authRouter);
    const cSrv = await startMountedApp('/api/v1/support-chat', chatRouter);
    try {
      assert.equal(
        (
          await fetch(`${aSrv.base}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${aSrv.base}/student-mode`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${makeToken({ sub: '300001', role: 'teacher' })}`,
              Origin: 'https://evil.test',
            },
          })
        ).status,
        403
      );
      assert.equal(
        (
          await fetch(`${aSrv.base}/student-mode`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${makeToken({ sub: '300001', role: 'teacher' })}`,
              Origin: env.FRONTEND_ORIGIN,
            },
          })
        ).status,
        200
      );
      assert.equal(
        (
          await fetch(`${aSrv.base}/teacher-mode`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${makeToken({ sub: '300001', role: 'student', student_id: 1, mode: 'teacher_student', source_role: 'teacher' })}`,
              Origin: env.STUDENT_APP_URL,
            },
          })
        ).status,
        200
      );

      assert.equal(
        (
          await fetch(`${aSrv.base}/me`, {
            headers: { Authorization: `Bearer ${makeToken({ sub: '400001', role: 'student', student_id: 1 })}` },
          })
        ).status,
        200
      );
      assert.equal(
        (
          await fetch(`${aSrv.base}/me`, {
            headers: {
              Authorization: `Bearer ${makeToken({ sub: '200001', role: 'reviewer', scope: 'reviewer_portal' })}`,
            },
          })
        ).status,
        200
      );
      forceMeSqlError = true;
      assert.equal(
        (
          await fetch(`${aSrv.base}/me`, {
            headers: { Authorization: `Bearer ${makeToken({ sub: '100001', role: 'admin' })}` },
          })
        ).status,
        200
      );
      forceMeSqlError = false;

      const admAuthH = {
        Authorization: `Bearer ${makeToken({ sub: '100001', role: 'admin' })}`,
        'Content-Type': 'application/json',
      };
      assert.equal(
        (
          await fetch(`${aSrv.base}/profile`, {
            method: 'PUT',
            headers: admAuthH,
            body: JSON.stringify({
              fullname: 'Admin',
              email: 'a@denso.co.id',
              department: 'IT',
              position: 'Lead',
              phoneNumber: '08123456',
              currentPassword: 'Wrong!',
              newPassword: 'NewPass1234!',
            }),
          })
        ).status,
        401
      );
      assert.equal(
        (
          await fetch(`${aSrv.base}/profile`, {
            method: 'PUT',
            headers: admAuthH,
            body: JSON.stringify({
              fullname: 'Admin Baru',
              email: 'a@denso.co.id',
              department: 'IT',
              position: 'Lead',
              phoneNumber: '08123456',
              currentPassword: 'OldPass123!',
              newPassword: 'NewPass1234!',
            }),
          })
        ).status,
        200
      );
      assert.equal((await fetch(`${aSrv.base}/logout`, { method: 'POST' })).status, 204);

      const badSecretRes = await fetch(`${aSrv.base}/internal/send-2fa-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Internal-Secret': 'wrong' },
        body: '{}',
      });
      assert.equal(badSecretRes.status, 403);
      const hmacSecret = crypto.createHmac('sha256', env.JWT_SECRET).update('dls-internal-2fa-otp').digest('hex');
      assert.equal(
        (
          await fetch(`${aSrv.base}/internal/send-2fa-otp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Internal-Secret': hmacSecret },
            body: '{}',
          })
        ).status,
        400
      );

      // Support chat endpoints + SSE
      const chatAdm = {
        Authorization: `Bearer ${makeToken({ sub: '100001', role: 'admin', name: 'Admin Chat' })}`,
        Origin: env.FRONTEND_ORIGIN,
        'Content-Type': 'application/json',
      };
      const chatStu = {
        Authorization: `Bearer ${makeToken({ sub: '400001', role: 'student', student_id: 1, name: 'Dina' })}`,
        Origin: env.FRONTEND_ORIGIN,
        'Content-Type': 'application/json',
      };
      assert.equal((await fetch(`${cSrv.base}/presence`, { headers: chatStu })).status, 200);
      assert.equal((await fetch(`${cSrv.base}/heartbeat`, { method: 'POST', headers: chatStu })).status, 403);
      assert.equal((await fetch(`${cSrv.base}/heartbeat`, { method: 'POST', headers: chatAdm })).status, 200);
      assert.equal((await fetch(`${cSrv.base}/conversations`, { headers: chatAdm })).status, 200);
      assert.equal((await fetch(`${cSrv.base}/messages?mark_read=1`, { headers: chatStu })).status, 200);
      assert.equal((await fetch(`${cSrv.base}/messages?student_id=1&mark_read=1`, { headers: chatAdm })).status, 200);
      assert.equal(
        (
          await fetch(`${cSrv.base}/messages`, {
            method: 'POST',
            headers: chatStu,
            body: JSON.stringify({ message_text: 'Halo admin butuh bantuan' }),
          })
        ).status,
        201
      );
      assert.equal(
        (
          await fetch(`${cSrv.base}/messages`, {
            method: 'POST',
            headers: chatAdm,
            body: JSON.stringify({ student_id: 1, message_text: 'Siap dibantu' }),
          })
        ).status,
        201
      );
      assert.equal((await fetch(`${cSrv.base}/conversations/1`, { method: 'DELETE', headers: chatAdm })).status, 200);

      const chatSse = await fetch(`${cSrv.base}/stream`, { headers: chatAdm });
      assert.equal(chatSse.status, 200);
      const chatReader = chatSse.body.getReader();
      await chatReader.read();
      await chatReader.cancel();
    } finally {
      await new Promise((r) => aSrv.server.close(r));
      await new Promise((r) => cSrv.server.close(r));
    }
  } finally {
    spyPool.mockRestore();
    spyConn.mockRestore();
    await studentAuth.closeStudentAuthPool().catch(() => {});
    await quizStore.closeQuizStore().catch(() => {});
    env.STUDENT_AUTH_ENABLED = origAuthEnabled;
    pool.request = origReq;
    sql.Transaction = origTx;
    sql.Request = origSqlReq;
    studentAuth.isStudentSessionActive = origActive;
    for (const f of createdFiles) await fs.unlink(f).catch(() => {});
  }
});
