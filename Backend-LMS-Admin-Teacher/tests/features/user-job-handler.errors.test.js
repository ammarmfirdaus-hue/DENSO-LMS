// Integration tests for server error paths (CORS, certificates, forum, quizzes) and user job handler FK fallbacks.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { sql, pool } = require('../../src/config/database');
const quizStore = require('../../src/services/quiz-store');

jest.mock('../../src/services/quiz-store', () => ({
  getQuizStore: jest.fn(),
  closeQuizStore: jest.fn(async () => {}),
}));

jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: jest.fn(() => ({
    query: jest.fn(async () => [[{ student_id: 1, employee_npk: '400001', fullname: 'Dina' }]]),
    execute: jest.fn(async () => [[{ student_id: 1, employee_npk: '400001', fullname: 'Dina' }]]),
  })),
  studentHasCourseAccess: jest.fn(async () => true),
  studentHasSessionAccess: jest.fn(async () => true),
  getStudentIdentity: jest.fn(async () => ({ npk: '400001', fullname: 'Dina', role: 'student' })),
  isStudentSessionActive: jest.fn(async () => true),
  createStudentAccount: jest.fn(async () => {}),
  updateStudentAccount: jest.fn(async () => false),
  getStudentAccountState: jest.fn(async () => null),
  deactivateStudentAccount: jest.fn(async () => false),
  deleteStudentAccount: jest.fn(async () => {
    const e = new Error('FK');
    e.code = 'USER_HAS_HISTORY';
    throw e;
  }),
  closeStudentAuthPool: jest.fn(async () => {}),
}));

jest.mock('../../src/services/mail/account-mail', () => ({
  sendAccountCredentials: jest.fn(async () => {}),
}));

jest.mock('../../src/services/certificates-eligibility', () => ({
  buildEligibleStudentsList: jest.fn(async () => []),
  checkStudentCompletionEligibility: jest.fn(async () => false),
}));

const app = require('../../src/server');
const { registerUserJobHandler } = require('../../src/services/jobs/user-job-handler');

function signToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  })}`;
}

// Disallowed CORS origins, oversized URLs, invalid certificate uploads, locked forum threads, and quiz conflicts all return proper errors.
test('server gzip, CORS, and edge cases', async () => {
  const admin = signToken({
    sub: '100001',
    role: 'admin',
    name: 'Admin LMS',
    permissions: [
      'forum.view',
      'forum.moderate',
      'forum.participate',
      'quizzes.view',
      'quizzes.manage',
      'courses.view',
    ],
  });
  const teacher = signToken({
    sub: '200001',
    role: 'teacher',
    name: 'Teacher',
    permissions: ['forum.view', 'quizzes.view', 'quizzes.manage', 'courses.view'],
  });
  const student = signToken({ sub: '400001', role: 'student', student_id: 1, name: 'Dina' });

  const forumDir = path.resolve(__dirname, '../../uploads/forum');
  fs.mkdirSync(forumDir, { recursive: true });
  const forumUuid = '22222222-2222-4222-8222-222222222222.webp';
  const forumFile = path.join(forumDir, forumUuid);
  fs.writeFileSync(forumFile, Buffer.from('RIFF\x00\x00\x00\x00WEBP'));

  const mockConn = {
    beginTransaction: jest.fn(async () => {}),
    execute: jest.fn(async () => [[{ quiz_id: 5 }]]),
    commit: jest.fn(async () => {}),
    rollback: jest.fn(async () => {}),
    release: jest.fn(),
  };
  quizStore.getQuizStore.mockReturnValue({
    execute: jest.fn(async () => [[{ course_id: 10, quiz_id: 5 }]]),
    getConnection: async () => mockConn,
  });

  jest.spyOn(pool, 'request').mockImplementation(() => {
    const req = {
      input: () => req,
      query: async (q) => {
        const s = String(q);
        if (s.includes('AS allowed')) return { recordset: [{ allowed: 1 }] };
        if (s.includes('AS is_open')) return { recordset: [{ is_open: 0 }] };
        if (s.includes('FROM dbo.forum_threads'))
          return {
            recordset: [
              {
                thread_id: 9,
                course_code: 'DX-01',
                session_code: '2',
                status: 'locked',
                attachment_path: `/forum/uploads/${forumUuid}`,
              },
            ],
          };
        if (s.includes('FROM dbo.forum_replies')) return { recordset: [] };
        if (s.includes('FROM dbo.student_certificates'))
          return {
            recordset: [
              {
                certificate_id: 9,
                student_id: 99,
                course_id: 10,
                issued_by_npk: '100001',
                file_path: 'missing.pdf',
                original_filename: 'cert.pdf',
              },
            ],
          };
        if (s.includes('FROM dbo.courses'))
          return {
            recordset: [
              {
                course_id: 10,
                course_code: 'DX-01',
                title: 'L'.repeat(1200),
                review_status: 'published',
                created_by: '100001',
              },
            ],
          };
        return { recordset: [] };
      },
    };
    return req;
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    // Disallowed CORS + oversized URL
    expect(
      (await fetch(`${baseUrl}/health`, { headers: { Origin: 'https://evil.invalid' } })).headers.get(
        'access-control-allow-origin'
      )
    ).toBeNull();
    expect(
      (await fetch(`${baseUrl}/api/v1/quizzes?q=${'x'.repeat(4100)}`, { headers: { Authorization: admin } })).status
    ).toBe(400);

    // Certificates validation errors (missing file, bad ext, student not eligible, 403 teacher)
    expect(
      (
        await fetch(`${baseUrl}/api/v1/certificates`, {
          method: 'POST',
          headers: { Authorization: admin, Origin: env.FRONTEND_ORIGIN },
        })
      ).status
    ).toBe(400);
    const badForm = new FormData();
    badForm.append('file', new Blob(['bad']), 'script.exe');
    expect(
      (
        await fetch(`${baseUrl}/api/v1/certificates`, {
          method: 'POST',
          headers: { Authorization: admin, Origin: env.FRONTEND_ORIGIN },
          body: badForm,
        })
      ).status
    ).toBe(415);

    const pdfForm = new FormData();
    pdfForm.append('file', new Blob(['%PDF-1.4\n'], { type: 'application/pdf' }), 'cert.pdf');
    pdfForm.append('student_id', '1');
    pdfForm.append('title', 'Sertifikat Test');
    expect(
      (
        await fetch(`${baseUrl}/api/v1/certificates`, {
          method: 'POST',
          headers: { Authorization: admin, Origin: env.FRONTEND_ORIGIN },
          body: pdfForm,
        })
      ).status
    ).toBe(400);
    expect((await fetch(`${baseUrl}/api/v1/certificates/9/file`, { headers: { Authorization: student } })).status).toBe(
      403
    );
    expect((await fetch(`${baseUrl}/api/v1/certificates/9/file`, { headers: { Authorization: teacher } })).status).toBe(
      403
    );

    // Forum closed/locked guards + real image stream
    expect(
      (
        await fetch(`${baseUrl}/api/v1/forum/courses/DX-01/sessions/2/threads`, {
          method: 'POST',
          headers: { Authorization: student, Origin: env.FRONTEND_ORIGIN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Locked Thread', body: 'Body' }),
        })
      ).status
    ).toBe(423);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/forum/threads/9/replies`, {
          method: 'POST',
          headers: { Authorization: admin, Origin: env.FRONTEND_ORIGIN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ body: 'Reply closed' }),
        })
      ).status
    ).toBe(423);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/forum/likes`, {
          method: 'POST',
          headers: { Authorization: admin, Origin: env.FRONTEND_ORIGIN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetType: 'reply', targetId: 999 }),
        })
      ).status
    ).toBe(404);
    expect(
      (await fetch(`${baseUrl}/api/v1/forum/uploads/${forumUuid}`, { headers: { Authorization: admin } })).status
    ).toBe(200);

    // Quizzes image & mutation guards
    expect(
      (
        await fetch(`${baseUrl}/api/v1/quizzes/images`, {
          method: 'POST',
          headers: { Authorization: admin, Origin: env.FRONTEND_ORIGIN },
        })
      ).status
    ).toBe(400);
    expect((await fetch(`${baseUrl}/api/v1/quizzes/images/bad-path.png`)).status).toBe(404);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/quizzes/DX-01`, {
          method: 'PUT',
          headers: { Authorization: admin, Origin: env.FRONTEND_ORIGIN, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Bad Pts',
            passingScore: 75,
            questions: [{ questionType: 'pg', text: 'Q1', options: ['A', 'B'], correctOption: 0, points: 20 }],
          }),
        })
      ).status
    ).toBe(400);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/quizzes/DX-01`, {
          method: 'DELETE',
          headers: { Authorization: admin, Origin: env.FRONTEND_ORIGIN },
        })
      ).status
    ).toBe(409);
  } finally {
    if (fs.existsSync(forumFile)) fs.unlinkSync(forumFile);
    await new Promise((resolve) => server.close(resolve));
    jest.restoreAllMocks();
  }
});

// Student deletes fall back to deactivation on history; last admin is protected; new student and employee upserts succeed.
test('user-job-handler covers FK 547 fallback and edge cases', async () => {
  const handlers = {};
  registerUserJobHandler((type, fn) => {
    handlers[type] = fn;
  });
  const runUser = handlers.users;

  jest.spyOn(sql.Transaction.prototype, 'begin').mockResolvedValue();
  jest.spyOn(sql.Transaction.prototype, 'commit').mockResolvedValue();
  jest.spyOn(sql.Transaction.prototype, 'rollback').mockResolvedValue();
  jest.spyOn(sql.Request.prototype, 'query').mockImplementation(async (q) => {
    const s = String(q);
    if (s.includes('DELETE FROM dbo.employee_accounts')) {
      const err = new Error('FK');
      err.number = 547;
      throw err;
    }
    if (s.includes('COUNT(*)')) return { recordset: [{ total: 1 }] };
    if (s.includes('FROM dbo.employee_accounts')) return { recordset: [{ role: 'admin', status: 'active' }] };
    return { recordset: [] };
  });
  jest.spyOn(pool, 'request').mockImplementation(() => {
    const req = {
      input: () => req,
      query: async () => ({ recordset: [] }),
    };
    return req;
  });

  try {
    // Student delete falls back to deactivation when USER_HAS_HISTORY
    expect(await runUser({ action: 'delete', npk: '400001', role: 'student' }, { ownerNpk: '100001' })).toMatch(
      /riwayat/
    );
    // Last admin cannot be deleted
    await expect(runUser({ action: 'delete', npk: '100002', role: 'admin' }, { ownerNpk: '100001' })).rejects.toThrow(
      /Admin aktif terakhir/
    );
    // Upsert new student & new employee
    expect(
      await runUser(
        {
          action: 'upsert',
          npk: '400099',
          role: 'student',
          fullname: 'Siswa Baru',
          email: 'sb@denso.co.id',
          password: 'StrongPassword123!',
          status: 'active',
        },
        { ownerNpk: '100001' }
      )
    ).toMatch(/disimpan/);
    expect(
      await runUser(
        {
          action: 'upsert',
          npk: '200099',
          role: 'teacher',
          fullname: 'Guru Baru',
          email: 'gb@denso.co.id',
          password: 'StrongPassword123!',
          status: 'active',
          sendEmail: true,
        },
        { ownerNpk: '100001' }
      )
    ).toMatch(/terkirim/);
  } finally {
    jest.restoreAllMocks();
  }
});
