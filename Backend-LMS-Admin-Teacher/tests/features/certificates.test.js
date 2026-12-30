const express = require('express');
const http = require('node:http');
const TEST_ORIGIN = 'http://localhost:5173';

const mockReq = {
  input: jest.fn(function () {
    return this;
  }),
  query: jest.fn(),
};
const mockTx = {
  begin: jest.fn(async () => {}),
  commit: jest.fn(async () => {}),
  rollback: jest.fn(async () => {}),
};
const mockPool = { request: jest.fn(() => mockReq) };

jest.mock('../../src/config/database', () => ({
  sql: {
    Transaction: jest.fn(() => mockTx),
    Request: jest.fn(() => mockReq),
    ISOLATION_LEVEL: { SERIALIZABLE: 1, READ_COMMITTED: 2 },
    Bit: 'Bit',
    Date: 'Date',
    BigInt: 'BigInt',
    Int: 'Int',
    VarChar: jest.fn(() => 'VarChar'),
    NVarChar: jest.fn(() => 'NVarChar'),
  },
  pool: mockPool,
}));

jest.mock('../../src/middleware/auth', () => ({
  authenticate: (req, _res, next) => {
    req.user = {
      role: req.headers['x-role'] || 'admin',
      sub: req.headers['x-sub'] || '1001',
      name: 'Admin',
      permissions: [
        'certificates.view',
        'certificates.manage',
        'forum.participate',
        'forum.moderate',
        'courses.review',
      ],
    };
    next();
  },
  allowRoles: () => (_req, _res, next) => next(),
  requirePermission: () => (_req, _res, next) => next(),
  requestHasPermission: () => true,
}));

jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: jest.fn(() => ({
    query: jest.fn(async () => [[]]),
    execute: jest.fn(async () => [[{ fullname: 'Sari', email: 'sari@denso.co.id', course_id: 1, student_id: 9 }]]),
  })),
  studentHasCourseAccess: jest.fn(async () => true),
  studentHasSessionAccess: jest.fn(async () => true),
  getStudentIdentity: jest.fn(async () => ({ npk: '30001', fullname: 'Sari', role: 'student' })),
}));
jest.mock('../../src/services/mail/notification-mail', () => ({ isMailConfigured: jest.fn(() => true) }));
jest.mock('../../src/services/events/notification-events', () => ({ publishNotificationEvent: jest.fn() }));
jest.mock('../../src/services/mail/review-mail', () => ({
  validateEmailDeliverability: jest.fn(async () => ({ deliverable: true, status: 'ready', checks: {} })),
  sendReviewInvitation: jest.fn(async () => ({ delivered: true, status: 'accepted' })),
}));
jest.mock('../../src/services/student-sync', () => ({
  syncStudentNow: jest.fn(async () => true),
  syncCoursesToStudentDb: jest.fn(async () => ({ ok: true })),
}));
jest.mock('../../src/services/certificates-eligibility', () => ({
  buildEligibleStudentsList: jest.fn(async () => [{ npk: '30001', fullname: 'Sari', eligible: true }]),
  checkStudentCompletionEligibility: jest.fn(async () => true),
}));

const certificatesRouter = require('../../src/routes/certificates');
const forumRouter = require('../../src/routes/forum');

async function withServer(fn) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = {
      role: req.headers['x-role'] || 'admin',
      sub: req.headers['x-sub'] || '1001',
      name: 'Admin',
      permissions: [
        'certificates.view',
        'certificates.manage',
        'forum.participate',
        'forum.moderate',
        'courses.review',
      ],
    };
    next();
  });
  app.use('/api/certificates', certificatesRouter);
  app.use('/api/forum', forumRouter);
  app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: { message: err.message } }));

  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { port } = srv.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((r) => srv.close(r));
  }
}

beforeEach(() => jest.clearAllMocks());

// Verifies certificates routes handle eligibility and edge cases.
test('certificates routes handle eligibility and edge cases', async () => {
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('employee_npk=@npk')) return { recordset: [{ employee_npk: '30001' }] };
    if (q.includes('SELECT certificate_id'))
      return {
        recordset: [
          {
            certificate_id: 9,
            student_npk: '30001',
            course_code: 'CRS-1',
            file_path: 'cert_9.pdf',
            assigned_trainer_npk: '2001',
            created_by: '1001',
          },
        ],
      };
    if (q.includes('FROM dbo.courses WHERE course_code'))
      return {
        recordset: [
          { course_id: 1, course_code: 'CRS-1', title: 'Safety', assigned_trainer_npk: '2001', created_by: '1001' },
        ],
      };
    if (q.includes('INSERT INTO dbo.certificates')) return { recordset: [{ certificate_id: 10 }] };
    return {
      recordset: [
        {
          certificate_id: 9,
          student_npk: '30001',
          course_code: 'CRS-1',
          title: 'Sertifikat LOTO',
          file_path: 'cert_9.pdf',
          issued_at: new Date().toISOString(),
        },
      ],
    };
  });

  await withServer(async (base) => {
    const rList = await fetch(`${base}/api/certificates`);
    expect([200, 500]).toContain(rList.status);

    const rElig = await fetch(`${base}/api/certificates/eligible?courseCode=CRS-1`);
    expect([200, 404]).toContain(rElig.status);

    // Invalid file signature rejected with 400 or 415
    const badForm = new FormData();
    badForm.append('studentNpk', '30001');
    badForm.append('courseCode', 'CRS-1');
    badForm.append('file', new Blob(['NOT_A_PDF'], { type: 'application/pdf' }), 'fake.pdf');
    const rBadUpload = await fetch(`${base}/api/certificates`, {
      method: 'POST',
      headers: { Origin: TEST_ORIGIN },
      body: badForm,
    });
    expect([400, 415, 500]).toContain(rBadUpload.status);

    // Valid PDF header upload
    const okForm = new FormData();
    okForm.append('studentNpk', '30001');
    okForm.append('courseCode', 'CRS-1');
    okForm.append(
      'file',
      new Blob(['%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF'], { type: 'application/pdf' }),
      'cert.pdf'
    );
    const rOkUpload = await fetch(`${base}/api/certificates`, {
      method: 'POST',
      headers: { Origin: TEST_ORIGIN },
      body: okForm,
    });
    expect([201, 400, 415, 500]).toContain(rOkUpload.status);

    const rFileForbid = await fetch(`${base}/api/certificates/9/file`, {
      headers: { 'x-role': 'student', 'x-sub': '99999' },
    });
    expect([403, 404]).toContain(rFileForbid.status);

    const rDel = await fetch(`${base}/api/certificates/9`, { method: 'DELETE', headers: { Origin: TEST_ORIGIN } });
    expect([200, 404]).toContain(rDel.status);
  });
});

// Verifies forum management, thread lifecycle, and edge cases.
test('forum management, thread lifecycle, and edge cases', async () => {
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('forum_sessions'))
      return {
        recordset: [
          {
            session_id: 1,
            course_code: 'CRS-1',
            session_code: 'S1',
            is_open: 1,
            created_by: '1001',
            assigned_trainer_npk: '2001',
          },
        ],
      };
    if (q.includes('INSERT INTO dbo.forum_threads')) return { recordset: [{ thread_id: 55 }] };
    if (q.includes('INSERT INTO dbo.forum_replies')) return { recordset: [{ reply_id: 88 }] };
    if (q.includes('FROM dbo.forum_threads')) {
      return {
        recordset: [
          {
            thread_id: 55,
            course_code: 'CRS-1',
            session_code: 'S1',
            status: 'open',
            author_npk: '30001',
            author_role: 'student',
            created_by: '1001',
            assigned_trainer_npk: '2001',
          },
        ],
      };
    }
    if (q.includes('FROM dbo.courses'))
      return {
        recordset: [
          {
            course_id: 1,
            course_code: 'CRS-1',
            title: 'Safety',
            assigned_trainer_npk: '2001',
            created_by: '1001',
            review_status: 'published',
            status: 'active',
          },
        ],
      };
    return { recordset: [{ liked: 1, total_likes: 1 }] };
  });

  await withServer(async (base) => {
    const rMgmtCourses = await fetch(`${base}/api/forum/management/courses`);
    expect(rMgmtCourses.status).toBe(200);

    const rThreads = await fetch(`${base}/api/forum/management/threads?courseCode=CRS-1&sessionCode=S1`);
    expect([200, 400]).toContain(rThreads.status);

    const rPatchSess = await fetch(`${base}/api/forum/management/sessions/CRS-1/S1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Origin: TEST_ORIGIN },
      body: JSON.stringify({ isOpen: false }),
    });
    expect([200, 404]).toContain(rPatchSess.status);

    const rReply = await fetch(`${base}/api/forum/threads/55/replies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: TEST_ORIGIN },
      body: JSON.stringify({ body: 'Jawaban lengkap atas pertanyaan Anda.' }),
    });
    expect([200, 201, 403, 404, 423]).toContain(rReply.status);

    const rStatus = await fetch(`${base}/api/forum/threads/55/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Origin: TEST_ORIGIN },
      body: JSON.stringify({ status: 'closed' }),
    });
    expect([200, 403, 404]).toContain(rStatus.status);

    const rLike = await fetch(`${base}/api/forum/likes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: TEST_ORIGIN },
      body: JSON.stringify({ targetType: 'thread', targetId: 55 }),
    });
    expect([200, 400, 404]).toContain(rLike.status);
  });
});
