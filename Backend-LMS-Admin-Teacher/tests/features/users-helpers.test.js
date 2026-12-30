// Users helpers and route tests: NPK collision checks, quiz CRUD lifecycle, and support-chat presence/SSE routes.

const http = require('node:http');
const express = require('express');

async function invokeHttp(app, method, urlPath, body, headers = {}) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let parsed = text;
    try {
      parsed = JSON.parse(text);
    } catch {}
    return { status: res.status, body: parsed };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

// Covers users helpers, quizzes CRUD, and support-chat routes via real HTTP servers.
describe('users helpers, quizzes CRUD, and edge cases', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetModules();
  });

  // NPK collisions across databases throw; cascade renames propagate; credential emails handle SMTP-not-configured gracefully.
  test('users/helpers validates NPK collisions and edge cases', async () => {
    jest.resetModules();
    const queries = [];
    const executeMock = jest.fn(async () => [[{ student_id: 9 }]]);
    const sendCredsMock = jest.fn(async () => ({ sent: true }));

    class MockReq {
      input() {
        return this;
      }
      async query(q) {
        queries.push(q);
        if (q.includes('SELECT TOP 1 1 AS exists_flag')) {
          return { recordset: this._empExists ? [{ exists_flag: 1 }] : [] };
        }
        if (q.includes('FROM dbo.employee_accounts WHERE employee_npk=@oldNpk')) {
          return {
            recordset: [
              {
                employee_npk: 'OLD01',
                fullname: 'Old Name',
                email: 'old@denso.co.id',
                password_hash: 'hash-old',
                role: 'teacher',
                status: 'active',
                department: 'IT',
                position: 'Trainer',
                phone_number: '08111',
                avatar_path: '/a.png',
                created_at: new Date(),
              },
            ],
          };
        }
        if (q.includes('INSERT INTO dbo.employee_accounts')) {
          return {
            recordset: [
              {
                employee_npk: 'NEW01',
                fullname: 'New Name',
                email: 'new@denso.co.id',
                role: 'teacher',
                status: 'active',
              },
            ],
          };
        }
        return { recordset: [] };
      }
    }

    jest.doMock('../../src/config/database', () => ({
      sql: { VarChar: () => 'VarChar', NVarChar: () => 'NVarChar', DateTime2: 'DateTime2', Request: MockReq },
      pool: { request: () => new MockReq() },
    }));
    jest.doMock('../../src/services/student-auth', () => ({
      getStudentManagementPool: () => ({ execute: executeMock }),
    }));
    jest.doMock('../../src/services/mail/account-mail', () => ({
      sendAccountCredentials: sendCredsMock,
    }));

    const helpers = require('../../src/routes/users/helpers');
    await helpers.ensureNpkAvailableAcrossDbs('SAME01', 'SAME01');
    await expect(helpers.ensureNpkAvailableAcrossDbs('STU_DUP', 'CUR01')).rejects.toThrow('NPK STU_DUP');

    await helpers.cascadeStudentNpkInSqlServer('STU01', 'STU02');
    expect(queries.some((q) => q.includes('dbo.student_progress_snapshots'))).toBe(true);

    const renamed = await helpers.renameEmployeeAccountTx({}, 'OLD01', 'NEW01', {
      fullname: 'New Name',
      email: 'new@denso.co.id',
      role: 'teacher',
      status: 'active',
    });
    expect(renamed.employee_npk).toBe('NEW01');

    const sentOk = await helpers.sendCredentialsEmail({
      email: 'a@denso.co.id',
      fullname: 'A',
      npk: 'A1',
      password: 'Password123456',
      role: 'teacher',
    });
    expect(sentOk.sent).toBe(true);

    sendCredsMock.mockRejectedValueOnce(Object.assign(new Error('No SMTP'), { code: 'EMAIL_NOT_CONFIGURED' }));
    const sentFail = await helpers.sendCredentialsEmail({
      email: 'a@denso.co.id',
      fullname: 'A',
      npk: 'A1',
      password: 'Password123456',
      role: 'teacher',
    });
    expect(sentFail).toEqual({ sent: false, reason: 'SMTP belum dikonfigurasi.' });
  });

  // Quiz list, detail, create (with review reset), update, archive, and hard delete all behave per spec.
  test('quizzes CRUD covers list, detail, and edge cases', async () => {
    jest.resetModules();
    let existingQuiz = [];
    let attemptCount = 1;

    const mockConn = {
      beginTransaction: jest.fn(async () => {}),
      commit: jest.fn(async () => {}),
      rollback: jest.fn(async () => {}),
      release: jest.fn(),
      execute: jest.fn(async (sqlStr) => {
        if (sqlStr.includes('SELECT quiz_id FROM course_quizzes')) return [existingQuiz];
        if (sqlStr.includes('INSERT INTO course_quizzes')) return [{ insertId: 55 }];
        return [[]];
      }),
    };

    const mockStore = {
      getConnection: jest.fn(async () => mockConn),
      execute: jest.fn(async (sqlStr) => {
        if (sqlStr.includes('COUNT(a.attempt_id) AS attempt_count')) {
          return [[{ quiz_id: 55, attempt_count: attemptCount }]];
        }
        if (sqlStr.includes('FROM courses c LEFT JOIN course_quizzes')) {
          return [
            [
              {
                course_code: 'C01',
                quiz_id: 55,
                quiz_title: 'Post Test',
                passing_score: 80,
                max_tab_violations: 3,
                status: 'active',
                question_count: 1,
                attempt_count: attemptCount,
              },
            ],
          ];
        }
        if (sqlStr.includes('FROM course_quizzes q JOIN courses c')) {
          return [
            [
              {
                quiz_id: 55,
                session_id: 0,
                quiz_type: 'post_test',
                title: 'Post Test',
                description: 'Desc',
                passing_score: 80,
                max_tab_violations: 3,
                status: 'active',
              },
            ],
          ];
        }
        if (sqlStr.includes('FROM course_quiz_questions')) {
          return [
            [{ question_id: 1, question_type: 'pg', text: 'Q1', options: '["A","B"]', correct_option: 0, points: 10 }],
          ];
        }
        if (sqlStr.includes('SELECT course_id FROM courses')) {
          return [[{ course_id: 10 }]];
        }
        return [[]];
      }),
    };

    jest.doMock('../../src/middleware/auth', () => ({
      authenticate: (req, _res, next) => {
        req.user = { sub: 'TCH01', role: req.headers['x-role'] || 'teacher' };
        next();
      },
      requirePermission: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/middleware/trusted-origin', () => ({
      createTrustedOriginGuard: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/services/quiz-store', () => ({
      getQuizStore: () => mockStore,
      ensureQuizStorage: jest.fn(async () => {}),
    }));
    jest.doMock('../../src/middleware/rate-limit', () => ({
      uploadLimiter: (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/config/database', () => ({
      sql: { VarChar: () => 'VarChar', BigInt: 'BigInt', Bit: 'Bit' },
      pool: {
        request() {
          return {
            input() {
              return this;
            },
            async query(q) {
              if (q.includes('SELECT course_code,title FROM dbo.courses'))
                return { recordset: [{ course_code: 'C01', title: 'Safety' }] };
              if (q.includes('SELECT TOP 1'))
                return {
                  recordset: [{ course_id: 10, course_code: 'C01', title: 'Safety', review_status: 'approved' }],
                };
              if (q.includes('SELECT @@ROWCOUNT AS affected')) return { recordset: [{ affected: 1 }] };
              return {
                recordset: [
                  {
                    course_id: 10,
                    course_code: 'C01',
                    title: 'Safety',
                    review_status: 'approved',
                    created_by: 'TCH01',
                  },
                ],
              };
            },
          };
        },
      },
    }));

    const quizzesRouter = require('../../src/routes/quizzes');
    const app = express();
    app.use(express.json());
    app.use('/', quizzesRouter);

    const listRes = await invokeHttp(app, 'GET', '/');
    expect(listRes.status).toBe(200);
    expect(listRes.body.courses[0].course_code).toBe('C01');

    const getRes = await invokeHttp(app, 'GET', '/C01');
    expect(getRes.status).toBe(200);
    expect(getRes.body.quiz.questions).toHaveLength(1);

    const createRes = await invokeHttp(app, 'POST', '/C01', {
      title: 'Post Test 1',
      passingScore: 75,
      maxTabViolations: 3,
      status: 'draft',
      questions: [
        { questionType: 'pg', text: 'Soal 1 panjang valid', options: ['A', 'B'], correctOption: 0, points: 100 },
      ],
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.reviewReset).toBe(true);

    existingQuiz = [{ quiz_id: 55 }];
    const putRes = await invokeHttp(app, 'PUT', '/C01', {
      title: 'Post Test Edited',
      passingScore: 80,
      maxTabViolations: 2,
      status: 'published',
      questions: [{ questionType: 'essay', text: 'Jelaskan SOP keselamatan?', answerKey: 'Gunakan APD', points: 100 }],
    });
    expect(putRes.status).toBe(200);

    const archiveRes = await invokeHttp(app, 'DELETE', '/C01');
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.archived).toBe(true);

    attemptCount = 0;
    const deleteRes = await invokeHttp(app, 'DELETE', '/C01');
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.deleted).toBe(true);
  });

  // Presence shows online admins; heartbeat works for staff but 403 for students; conversation delete returns affected count.
  test('support-chat routes cover presence and edge cases', async () => {
    jest.resetModules();
    const { EventEmitter } = require('node:events');
    const chatEvents = new EventEmitter();

    jest.doMock('../../src/middleware/auth', () => ({
      authenticate: (req, _res, next) => {
        req.user = {
          sub: req.headers['x-sub'] || 'ADM01',
          role: req.headers['x-role'] || 'admin',
          student_id: Number(req.headers['x-sid'] || 0),
          name: 'Admin User',
        };
        next();
      },
    }));
    jest.doMock('../../src/middleware/trusted-origin', () => ({
      createTrustedOriginGuard: () => (_req, _res, next) => next(),
    }));
    jest.doMock('../../src/services/events/support-chat-events', () => ({
      supportChatEvents: chatEvents,
      publishSupportChatEvent: jest.fn((ev) => chatEvents.emit('change', ev)),
    }));
    jest.doMock('../../src/config/database', () => ({
      sql: { Int: 'Int', BigInt: 'BigInt', VarChar: () => 'VarChar', NVarChar: () => 'NVarChar' },
      pool: {
        request() {
          return {
            input() {
              return this;
            },
            async query(q) {
              if (q.includes('FROM dbo.support_admin_presence')) {
                return {
                  recordset: [{ admin_npk: 'ADM01', admin_name: 'Admin User', last_seen_at: new Date().toISOString() }],
                };
              }
              if (q.includes('DELETE FROM dbo.support_chat_messages')) {
                return { rowsAffected: [4] };
              }
              return { recordset: [] };
            },
          };
        },
      },
    }));

    const chatRouter = require('../../src/routes/support-chat');
    const app = express();
    app.use(express.json());
    app.use('/', chatRouter);

    const presence = await invokeHttp(app, 'GET', '/presence');
    expect(presence.status).toBe(200);
    expect(presence.body.data.online).toBe(true);

    const hb = await invokeHttp(app, 'POST', '/heartbeat');
    expect(hb.status).toBe(200);

    const hbForbidden = await invokeHttp(app, 'POST', '/heartbeat', undefined, { 'x-role': 'student', 'x-sid': '5' });
    expect(hbForbidden.status).toBe(403);

    const delOk = await invokeHttp(app, 'DELETE', '/conversations/5');
    expect(delOk.status).toBe(200);
    expect(delOk.body.deleted_count).toBe(4);
  });
});
