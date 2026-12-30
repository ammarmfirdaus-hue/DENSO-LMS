const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { sql, pool } = require('../../src/config/database');
const { errorHandler } = require('../../src/middleware/errors');

jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: jest.fn(() => ({
    query: jest.fn(async () => [[{ cnt: 3 }]]),
    execute: jest.fn(async () => [[{ student_id: 1, employee_npk: '400001', fullname: 'Dina' }]]),
  })),
  studentHasCourseAccess: jest.fn(async () => true),
  studentHasSessionAccess: jest.fn(async () => true),
  getStudentIdentity: jest.fn(async () => ({ npk: '400001', fullname: 'Dina', role: 'student' })),
  isStudentSessionActive: jest.fn(async () => true),
  createStudentAccount: jest.fn(async () => {}),
  updateStudentAccount: jest.fn(async () => true),
  getStudentAccountState: jest.fn(async () => ({
    fullname: 'Dina',
    email: 'd@denso.co.id',
    role: 'student',
    status: 'active',
    hasPassword: true,
  })),
  deactivateStudentAccount: jest.fn(async () => true),
  deleteStudentAccount: jest.fn(async () => true),
  closeStudentAuthPool: jest.fn(async () => {}),
}));

jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => true),
  deleteStudentMaterial: jest.fn(async () => {}),
}));

jest.mock('../../src/services/mail/account-mail', () => ({
  sendAccountCredentials: jest.fn(async () => {}),
}));

jest.mock('../../src/services/mail/review-mail', () => ({
  validateEmailDeliverability: jest.fn(async () => ({
    deliverable: true,
    status: 'ready',
    checks: { mxHosts: ['mx.denso.co.id'] },
  })),
  sendReviewInvitation: jest.fn(async () => ({
    delivered: true,
    status: 'accepted',
    messageId: 'm1',
    smtpResponse: '250 OK',
    checks: { mxHosts: ['mx.denso.co.id'] },
  })),
}));

jest.mock('../../src/services/certificates-eligibility', () => ({
  buildEligibleStudentsList: jest.fn(async () => []),
  checkStudentCompletionEligibility: jest.fn(async () => true),
}));

jest.mock('../../src/routes/courses/helpers', () => {
  const actual = jest.requireActual('../../src/routes/courses/helpers');
  return {
    ...actual,
    validateCourseContentCompleteness: jest.fn(async () => ({ ok: true })),
    resetCourseReviewForTeacherEdit: jest.fn(async () => false),
  };
});

jest.mock('../../src/routes/courses/overview', () => ({
  loadCourseOverview: jest.fn(async (id) => ({
    course: { course_id: id, course_code: 'DX-01', title: 'LOTO', reviewer_npk: '300001' },
    sessions: [],
    targetStudents: [],
    quiz: null,
    moduleQuizzes: {},
    submissions: [],
  })),
  upsertCourseQuizInline: jest.fn(async () => 1),
}));

const forumRouter = require('../../src/routes/forum');
const certificatesRouter = require('../../src/routes/certificates');
const coursesRouter = require('../../src/routes/courses');
const { registerUserJobHandler } = require('../../src/services/jobs/user-job-handler');
const { uploadDirectory } = require('../../src/middleware/material-upload');

function signToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  })}`;
}

async function startServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/forum', forumRouter);
  app.use('/api/v1/certificates', certificatesRouter);
  app.use('/api/v1/courses', coursesRouter);
  app.use(errorHandler);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

// Verifies forum thread/reply/like lifecycle and edge cases.
test('forum thread/reply/like lifecycle and edge cases', async () => {
  const admin = signToken({
    sub: '100001',
    role: 'admin',
    name: 'Admin LMS',
    permissions: [
      'forum.view',
      'forum.moderate',
      'forum.participate',
      'courses.view',
      'courses.create',
      'courses.manage_sessions',
      'materials.submit',
      'materials.send_to_reviewer',
      'materials.review',
      'materials.publish',
    ],
  });
  const reviewer = signToken({
    sub: '300001',
    role: 'reviewer',
    name: 'Rev',
    permissions: ['materials.review', 'courses.view'],
  });
  const student = signToken({ sub: '400001', role: 'student', student_id: 1, name: 'Dina' });

  const certDummyName = `cert_test_${Date.now()}.pdf`;
  const certDummyPath = path.join(uploadDirectory, certDummyName);
  fs.mkdirSync(uploadDirectory, { recursive: true });
  fs.writeFileSync(certDummyPath, Buffer.from('%PDF-1.4\n%test\n'));

  jest.spyOn(sql.Transaction.prototype, 'begin').mockResolvedValue();
  jest.spyOn(sql.Transaction.prototype, 'commit').mockResolvedValue();
  jest.spyOn(sql.Transaction.prototype, 'rollback').mockResolvedValue();
  jest.spyOn(sql.Request.prototype, 'query').mockImplementation(async (q) => {
    const s = String(q);
    if (s.includes('FROM dbo.forum_likes')) return { recordset: [{ liked: true, likes_count: 1 }] };
    return { recordset: [{ affected: 1 }] };
  });

  const FORUM_CERT_SQL_RULES = [
    ['AS allowed', () => [{ allowed: 1 }]],
    ['AS is_open', () => [{ is_open: 1 }]],
    ['INSERT INTO dbo.forum_threads', () => [{ thread_id: 88 }]],
    [
      'FROM dbo.forum_threads',
      () => [{ thread_id: 88, course_code: 'DX-01', session_code: '2', status: 'visible', title: 'Topik' }],
    ],
    ['FROM dbo.forum_replies', () => [{ reply_id: 12, thread_id: 88, body: 'Balasan' }]],
    [
      'FROM dbo.student_certificates',
      () => [
        {
          certificate_id: 5,
          student_id: 1,
          course_id: 10,
          issued_by_npk: '100001',
          file_path: certDummyName,
          original_filename: 'sertif.pdf',
          mime_type: 'application/pdf',
        },
      ],
    ],
    ['INSERT INTO dbo.course_review_links', () => [{ link_id: 4 }]],
    [
      'INSERT INTO dbo.course_materials',
      () => [
        { material_id: 77, session_id: 2, title: 'Mat 77', material_type: 'text', min_read_minutes: 1, sort_order: 1 },
      ],
    ],
    ['FROM dbo.course_sessions s', () => [{ course_id: 10, review_status: 'draft' }]],
    [
      'FROM dbo.course_materials m',
      () => [{ material_id: 77, file_path: null, original_file_name: null, course_id: 10, review_status: 'draft' }],
    ],
  ];
  const REV_EMAIL = 'r@denso.co.id';
  const EMP_ACCOUNTS_QUERY = 'FROM dbo.employee_accounts';

  jest.spyOn(pool, 'request').mockImplementation(() => {
    const req = {
      input: () => req,
      query: async (q) => {
        const s = String(q);
        if (s.includes(EMP_ACCOUNTS_QUERY) && s.includes("role='reviewer'"))
          return { recordset: [{ employee_npk: '300001', fullname: 'Rev A', email: REV_EMAIL }] };
        if (s.includes(EMP_ACCOUNTS_QUERY))
          return {
            recordset: [{ npk: '100001', name: 'Admin LMS', role: 'admin', fullname: 'Rev A', email: REV_EMAIL }],
          };
        if (s.includes('FROM dbo.courses'))
          return {
            recordset: [
              {
                course_id: 10,
                course_code: 'DX-01',
                title: 'LOTO',
                review_status: s.includes('WHERE course_id=@id AND') ? 'pending_review' : 'draft',
                enrollment_scope: 'all',
                status: 'active',
                created_by: '100001',
                affected: 1,
              },
            ],
          };
        for (const [needle, build] of FORUM_CERT_SQL_RULES) {
          if (s.includes(needle)) return { recordset: build() };
        }
        return { recordset: [{ next_order: 2, affected: 1 }] };
      },
    };
    return req;
  });

  const { server, baseUrl } = await startServer();
  const JSON_HEADERS = { Authorization: admin, Origin: env.FRONTEND_ORIGIN, 'Content-Type': 'application/json' };
  try {
    // Forum actions
    expect(
      (
        await fetch(`${baseUrl}/api/v1/forum/management/threads`, {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify({ courseCode: 'DX-01', sessionCode: '2', title: 'Diskusi Baru', body: 'Isi diskusi' }),
        })
      ).status
    ).toBe(201);

    expect(
      (
        await fetch(`${baseUrl}/api/v1/forum/courses/DX-01/sessions/2/threads`, {
          method: 'POST',
          headers: { Authorization: student, Origin: env.FRONTEND_ORIGIN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Siswa Tanya', body: 'Mohon penjelasan' }),
        })
      ).status
    ).toBe(201);

    expect(
      (
        await fetch(`${baseUrl}/api/v1/forum/88/status`, {
          method: 'PATCH',
          headers: JSON_HEADERS,
          body: JSON.stringify({ status: 'locked' }),
        })
      ).status
    ).toBe(200);

    expect((await fetch(`${baseUrl}/api/v1/forum/threads/88`, { headers: { Authorization: admin } })).status).toBe(200);

    expect(
      (
        await fetch(`${baseUrl}/api/v1/forum/threads/88/replies`, {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify({ body: 'Berikut jawabannya' }),
        })
      ).status
    ).toBe(201);

    expect(
      (
        await fetch(`${baseUrl}/api/v1/forum/likes`, {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify({ targetType: 'reply', targetId: 12 }),
        })
      ).status
    ).toBe(200);

    expect(
      (await fetch(`${baseUrl}/api/v1/forum/uploads/not-a-uuid.png`, { headers: { Authorization: admin } })).status
    ).toBe(404);

    // Certificates stream & delete
    expect(
      (await fetch(`${baseUrl}/api/v1/certificates/5/file?download=1`, { headers: { Authorization: student } })).status
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/certificates/5`, {
          method: 'DELETE',
          headers: { Authorization: admin, Origin: env.FRONTEND_ORIGIN },
        })
      ).status
    ).toBe(200);

    // Review workflow routes
    expect(
      (await fetch(`${baseUrl}/api/v1/courses/10/review-overview`, { headers: { Authorization: reviewer } })).status
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/courses/verify-reviewer-email`, {
          method: 'POST',
          headers: { Authorization: admin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'r@denso.co.id' }),
        })
      ).status
    ).toBe(200);
    expect(
      (await fetch(`${baseUrl}/api/v1/courses/10/submit-review`, { method: 'POST', headers: { Authorization: admin } }))
        .status
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/courses/10/send-to-reviewer`, {
          method: 'POST',
          headers: { Authorization: admin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ reviewerEmail: 'r@denso.co.id', adminComment: 'Cek ya' }),
        })
      ).status
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/courses/10/review-decision`, {
          method: 'POST',
          headers: { Authorization: reviewer, 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision: 'approved', comment: 'Lanjut' }),
        })
      ).status
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/courses/10/request-revision`, {
          method: 'POST',
          headers: { Authorization: admin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ comment: 'Perjelas tujuan' }),
        })
      ).status
    ).toBe(200);
    expect(
      (await fetch(`${baseUrl}/api/v1/courses/10/publish`, { method: 'POST', headers: { Authorization: admin } }))
        .status
    ).toBe(200);

    // Session material mutations
    expect(
      (
        await fetch(`${baseUrl}/api/v1/courses/sessions/2/materials`, {
          method: 'POST',
          headers: { Authorization: admin, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: 'Teks Pendek',
            type: 'text',
            content: '<p>Isi materi teks minimal</p>',
            minReadMinutes: 2,
          }),
        })
      ).status
    ).toBe(201);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/courses/sessions/2/materials/reorder`, {
          method: 'PUT',
          headers: { Authorization: admin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ materialIds: [77, 78] }),
        })
      ).status
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/courses/materials/77`, {
          method: 'PUT',
          headers: { Authorization: admin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Teks Diperbarui', type: 'link', content: 'https://denso.co.id/doc' }),
        })
      ).status
    ).toBe(200);
    expect(
      (await fetch(`${baseUrl}/api/v1/courses/materials/77`, { method: 'DELETE', headers: { Authorization: admin } }))
        .status
    ).toBe(200);
    expect(
      (await fetch(`${baseUrl}/api/v1/courses/sessions/2`, { method: 'DELETE', headers: { Authorization: admin } }))
        .status
    ).toBe(200);
  } finally {
    if (fs.existsSync(certDummyPath)) fs.unlinkSync(certDummyPath);
    await new Promise((resolve) => server.close(resolve));
    jest.restoreAllMocks();
  }
});

// Verifies user-job-handler covers email reset, deactivate, and edge cases.
test('user-job-handler covers email reset, deactivate, and edge cases', async () => {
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
    if (s.includes('FROM dbo.employee_accounts') && s.includes('COUNT(*)')) return { recordset: [{ total: 2 }] };
    if (s.includes('FROM dbo.employee_accounts'))
      return { recordset: [{ role: 'teacher', status: 'active', fullname: 'T', email: 't@denso.co.id' }] };
    if (s.includes('FROM dbo.material_submissions')) return { recordset: [] };
    return { recordset: [], rowsAffected: [1] };
  });
  jest.spyOn(pool, 'request').mockImplementation(() => {
    const req = {
      input: () => req,
      query: async (q) => {
        const s = String(q);
        if (s.includes('FROM dbo.employee_accounts'))
          return {
            recordset: [{ fullname: 'T', email: 't@denso.co.id', role: 'teacher', status: 'active' }],
            rowsAffected: [1],
          };
        return { recordset: [], rowsAffected: [1] };
      },
    };
    return req;
  });

  try {
    expect(
      await runUser(
        { action: 'email', npk: '400001', role: 'student', password: 'NewPassword123!' },
        { ownerNpk: '100001' }
      )
    ).toMatch(/terkirim/);
    expect(
      await runUser(
        { action: 'email', npk: '200001', role: 'teacher', password: 'NewPassword123!' },
        { ownerNpk: '100001' }
      )
    ).toMatch(/terkirim/);
    expect(await runUser({ action: 'deactivate', npk: '200001', role: 'teacher' }, { ownerNpk: '100001' })).toMatch(
      /dinonaktifkan/
    );
    expect(await runUser({ action: 'delete', npk: '400001', role: 'student' }, { ownerNpk: '100001' })).toMatch(
      /dihapus permanen/
    );
    await expect(runUser({ action: 'delete', npk: '100001', role: 'admin' }, { ownerNpk: '100001' })).rejects.toThrow(
      /sedang digunakan/
    );
  } finally {
    jest.restoreAllMocks();
  }
});
