const http = require('node:http');
const express = require('express');

let mockUser = { sub: 'ADM01', role: 'admin', student_id: null };

function mockMakeReq() {
  const req = {
    input: () => req,
    query: jest.fn(async () => ({
      recordset: [
        {
          certificate_id: 1,
          student_id: 12,
          student_npk: 'STU12',
          student_name: 'Budi',
          course_id: 3,
          course_title: 'Safety',
          course_code: 'CRS-1',
          title: 'Sertifikat Safety',
          award_type: 'certificate',
        },
      ],
    })),
  };
  return req;
}

jest.mock('../../src/config/database', () => ({
  sql: { BigInt: 'BigInt', VarChar: () => 'VarChar', NVarChar: () => 'NVarChar' },
  pool: { request: () => mockMakeReq() },
}));

jest.mock('../../src/middleware/auth', () => ({
  authenticate: (req, _res, next) => {
    req.user = mockUser;
    next();
  },
  allowRoles: () => (_req, _res, next) => next(),
}));

jest.mock('../../src/middleware/trusted-origin', () => ({
  createTrustedOriginGuard: () => (_req, _res, next) => next(),
}));

jest.mock('../../src/middleware/rate-limit', () => ({
  uploadLimiter: (_req, _res, next) => next(),
}));

jest.mock('../../src/middleware/material-upload', () => ({
  uploadDirectory: require('node:path').join(require('node:os').tmpdir(), 'denso-cert-uploads'),
  materialUpload: { single: () => (_req, _res, next) => next() },
  hasExpectedFileSignature: () => true,
}));

jest.mock('../../src/services/events/notification-events', () => ({
  publishNotificationEvent: jest.fn(),
}));

jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: () => ({
    query: jest.fn(async () => [[{ id: 12, npk: 'STU12', full_name: 'Budi', division: 'IT' }]]),
  }),
}));

jest.mock('../../src/services/media/image-converter', () => ({
  convertDiskImageToWebP: jest.fn(async () => ({ buffer: Buffer.from('WEBP'), extension: '.webp' })),
}));

jest.mock('../../src/services/certificates-eligibility', () => ({
  checkStudentCompletionEligibility: jest.fn(async () => ({ eligible: true })),
  buildEligibleStudentsList: jest.fn(async () => [{ student_id: 12, npk: 'STU12', full_name: 'Budi' }]),
}));

const certificatesRouter = require('../../src/routes/certificates');

describe('certificates routes listing and student queries', () => {
  let server;
  let baseUrl;

  beforeAll(async () => {
    const app = express();
    app.use('/api/v1/certificates', certificatesRouter);
    app.use((err, _req, res, _next) => res.status(500).json({ error: { message: err.message } }));
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/certificates`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  // Verifies lists certificates with teacher, student, and query filters.
  test('lists certificates with teacher, student, and query filters', async () => {
    mockUser = { sub: 'T01', role: 'teacher' };
    const teacherRes = await fetch(`${baseUrl}?student_id=12&award_type=certificate&course_code=CRS-1&search=Budi`);
    expect(teacherRes.status).toBe(200);
    const teacherBody = await teacherRes.json();
    expect(teacherBody.items).toHaveLength(1);

    mockUser = { sub: 'STU00', role: 'student', student_id: 0 };
    const badStudentRes = await fetch(baseUrl);
    expect(badStudentRes.status).toBe(403);

    mockUser = { sub: 'STU12', role: 'student', student_id: 12 };
    const studentRes = await fetch(baseUrl);
    expect(studentRes.status).toBe(200);
  });

  // Returns eligible students and active students list.
  test('returns eligible students and active students list', async () => {
    mockUser = { sub: 'ADM01', role: 'admin' };
    const eligRes = await fetch(`${baseUrl}/eligible-students`);
    expect(eligRes.status).toBe(200);
    expect((await eligRes.json()).items).toHaveLength(1);

    const studentsRes = await fetch(`${baseUrl}/students`);
    expect(studentsRes.status).toBe(200);
    expect((await studentsRes.json()).items).toHaveLength(1);
  });
});
