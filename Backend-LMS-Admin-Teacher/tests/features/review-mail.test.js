const http = require('node:http');
const dns = require('node:dns');
const nodemailer = require('nodemailer');
const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { pool } = require('../../src/config/database');
const quizStore = require('../../src/services/quiz-store');

jest.mock('../../src/services/quiz-store', () => ({
  getQuizStore: jest.fn(),
  closeQuizStore: jest.fn(async () => {}),
}));

jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: jest.fn(() => ({
    query: jest.fn(async () => [[{ student_id: 1, npk: '400001', status: 'active', token_version: 1 }]]),
  })),
  isStudentSessionActive: jest.fn(async () => true),
  closeStudentAuthPool: jest.fn(async () => {}),
  getStudentIdentity: jest.fn(async (id) => ({ id, npk: '400001', name: 'Dina' })),
}));

jest.mock('../../src/services/media/image-converter', () => ({
  convertImageBufferToWebP: jest.fn(async (buf) => ({ buffer: buf, extension: '.webp' })),
}));

const app = require('../../src/server');
const { validateEmailDeliverability, sendReviewInvitation } = require('../../src/services/mail/review-mail');

function signToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  })}`;
}

// Verifies config/env validates strict production rules and exits on missing.
test('config/env validates strict production rules and exits on missing', () => {
  const prevEnv = { ...process.env };
  const exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('ENV_EXIT');
  });
  const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    process.env.NODE_ENV = 'production';
    process.env.DB_PASSWORD = 'short';
    process.env.DB_ENCRYPT = 'false';
    jest.isolateModules(() => {
      expect(() => require('../../src/config/env')).toThrow('ENV_EXIT');
    });
  } finally {
    process.env = prevEnv;
    exitSpy.mockRestore();
    errSpy.mockRestore();
  }
});

// Verifies review-mail validates syntax, placeholder domains, and edge cases.
test('review-mail validates syntax, placeholder domains, and edge cases', async () => {
  const badSyntax = await validateEmailDeliverability('not-an-email');
  expect(badSyntax.status).toBe('syntax_invalid');

  const placeholder = await validateEmailDeliverability('rev@example.com');
  expect(placeholder.status).toBe('mx_invalid');

  const origResolveMx = dns.promises.resolveMx;
  dns.promises.resolveMx = jest.fn(async () => [{ exchange: 'mx1.denso.co.id.', priority: 10 }]);
  const sendMailMock = jest.fn(async () => ({
    accepted: ['reviewer@denso.co.id'],
    rejected: [],
    messageId: '<msg-1@denso.co.id>',
    response: '250 OK',
  }));
  const createTransportSpy = jest.spyOn(nodemailer, 'createTransport').mockReturnValue({
    verify: jest.fn(async () => true),
    sendMail: sendMailMock,
  });

  const prevHost = env.SMTP_HOST;
  const prevUser = env.SMTP_USER;
  const prevPass = env.SMTP_PASSWORD;
  env.SMTP_HOST = 'smtp.denso.co.id';
  env.SMTP_USER = 'lms@denso.co.id';
  env.SMTP_PASSWORD = 'secret-smtp-password';

  try {
    const report = await sendReviewInvitation({
      to: 'reviewer@denso.co.id',
      reviewerName: 'Budi <Rev>',
      materialTitle: 'Modul LOTO',
      courseTitle: 'Safety Course',
      reviewUrl: 'https://lms.denso.co.id/review/abc',
      expiresAt: new Date(Date.now() + 3600_000),
    });
    expect(report.delivered).toBe(true);
    expect(report.status).toBe('accepted');

    sendMailMock.mockResolvedValueOnce({
      accepted: [],
      rejected: ['reviewer@denso.co.id'],
      response: '550 User unknown',
    });
    const rejectedReport = await sendReviewInvitation({
      to: 'reviewer@denso.co.id',
      reviewerName: 'Budi',
      materialTitle: 'Modul LOTO',
      courseTitle: 'Safety Course',
      reviewUrl: 'https://lms.denso.co.id/review/abc',
      expiresAt: new Date(Date.now() + 3600_000),
      throwOnFailure: false,
    });
    expect(rejectedReport.delivered).toBe(false);
    expect(rejectedReport.status).toBe('rejected');
  } finally {
    env.SMTP_HOST = prevHost;
    env.SMTP_USER = prevUser;
    env.SMTP_PASSWORD = prevPass;
    dns.promises.resolveMx = origResolveMx;
    createTransportSpy.mockRestore();
  }
});

// Verifies server middleware, quizzes API, and edge cases.
test('server middleware, quizzes API, and edge cases', async () => {
  const admin = signToken({
    sub: '100001',
    role: 'admin',
    name: 'Admin LMS',
    permissions: ['quizzes.view', 'quizzes.manage', 'courses.create'],
  });
  const student = signToken({ sub: '400001', role: 'student', student_id: 1, name: 'Dina' });

  const mockConn = {
    beginTransaction: jest.fn(async () => {}),
    execute: jest.fn(async (q) => {
      if (String(q).includes('SELECT quiz_id')) return [[{ quiz_id: 5 }]];
      return [{ insertId: 5 }];
    }),
    commit: jest.fn(async () => {}),
    rollback: jest.fn(async () => {}),
    release: jest.fn(),
  };
  quizStore.getQuizStore.mockReturnValue({
    execute: jest.fn(async (q) => {
      const s = String(q);
      if (s.includes('GROUP BY c.course_code'))
        return [
          [
            {
              course_code: 'DX-01',
              quiz_id: 5,
              quiz_title: 'Post Test',
              status: 'published',
              question_count: 1,
              attempt_count: 0,
            },
          ],
        ];
      if (s.includes('FROM course_quizzes q'))
        return [
          [
            {
              quiz_id: 5,
              session_id: 0,
              quiz_type: 'post_test',
              title: 'Post Test',
              passing_score: 75,
              status: 'published',
            },
          ],
        ];
      if (s.includes('FROM course_quiz_questions'))
        return [
          [
            {
              question_id: 1,
              question_type: 'pg',
              text: 'Soal 1',
              options: '["A","B"]',
              correct_option: 0,
              points: 100,
            },
          ],
        ];
      if (s.includes('SELECT course_id FROM courses')) return [[{ course_id: 10 }]];
      return [[]];
    }),
    getConnection: async () => mockConn,
  });

  jest.spyOn(pool, 'request').mockImplementation(() => {
    const req = {
      input: () => req,
      query: async (q) => {
        const s = String(q);
        if (s.includes('AS allowed')) return { recordset: [{ allowed: 1 }] };
        if (s.includes('FROM dbo.courses'))
          return {
            recordset: [{ course_id: 10, course_code: 'DX-01', title: 'LOTO'.repeat(250), review_status: 'draft' }],
          };
        if (s.includes('FROM dbo.support_admin_presence'))
          return {
            recordset: [{ admin_npk: '100001', admin_name: 'Admin LMS', last_seen_at: new Date().toISOString() }],
          };
        if (s.includes('FROM dbo.support_chat_messages'))
          return {
            recordset: [{ message_id: 1, student_id: 1, sender_role: 'student', message_text: 'Halo', is_read: 0 }],
          };
        return {
          recordset: [{ message_id: 9, student_id: 1, sender_role: 'student', message_text: 'Halo admin', is_read: 0 }],
        };
      },
    };
    return req;
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    expect((await fetch(`${baseUrl}/health`)).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/unknown-route`, { headers: { Authorization: admin } })).status).toBe(404);
    expect(
      (await fetch(`${baseUrl}/api/v1/quizzes`, { headers: { Authorization: admin, 'Accept-Encoding': 'gzip' } }))
        .status
    ).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/quizzes/DX-01`, { headers: { Authorization: admin } })).status).toBe(200);

    const putQuiz = await fetch(`${baseUrl}/api/v1/quizzes/DX-01`, {
      method: 'PUT',
      headers: { Authorization: admin, Origin: env.FRONTEND_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Post Test Baru',
        passingScore: 75,
        status: 'published',
        questions: [
          { questionType: 'pg', text: 'Apa arti LOTO?', options: ['Lock', 'Open'], correctOption: 0, points: 100 },
        ],
      }),
    });
    expect(putQuiz.status).toBe(200);

    expect((await fetch(`${baseUrl}/api/v1/support-chat/presence`, { headers: { Authorization: admin } })).status).toBe(
      200
    );
    expect(
      (
        await fetch(`${baseUrl}/api/v1/support-chat/heartbeat`, {
          method: 'POST',
          headers: { Authorization: admin, Origin: env.FRONTEND_ORIGIN },
        })
      ).status
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/support-chat/heartbeat`, {
          method: 'POST',
          headers: { Authorization: student, Origin: env.FRONTEND_ORIGIN },
        })
      ).status
    ).toBe(403);
    expect(
      (await fetch(`${baseUrl}/api/v1/support-chat/conversations`, { headers: { Authorization: admin } })).status
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/support-chat/messages?student_id=1&mark_read=1`, {
          headers: { Authorization: admin },
        })
      ).status
    ).toBe(200);
    const sendStudent = await fetch(`${baseUrl}/api/v1/support-chat/messages`, {
      method: 'POST',
      headers: { Authorization: student, Origin: env.FRONTEND_ORIGIN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message_text: 'Halo admin butuh bantuan' }),
    });
    expect(sendStudent.status).toBe(201);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    jest.restoreAllMocks();
  }
});
