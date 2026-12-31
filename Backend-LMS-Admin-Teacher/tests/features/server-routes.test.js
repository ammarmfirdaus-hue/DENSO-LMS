const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../../src/config/env');
const { pool } = require('../../src/config/database');

const mockStudentPool = {
  query: jest.fn(async () => [[]]),
  execute: jest.fn(async () => [[]]),
};

jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: jest.fn(() => mockStudentPool),
  ensureTeacherShadowAccount: jest.fn(async () => 42),
  isStudentSessionActive: jest.fn(async () => true),
  studentHasCourseAccess: jest.fn(async () => true),
  studentHasSessionAccess: jest.fn(async () => true),
  getStudentIdentity: jest.fn(async () => ({ npk: '400001', fullname: 'Dina', role: 'student' })),
  closeStudentAuthPool: jest.fn(async () => {}),
}));

jest.mock('../../src/services/mail/account-mail', () => ({
  sendTwoFactorOtpEmail: jest.fn(async () => {}),
}));

jest.mock('../../src/services/events/notification-events', () => ({
  publishNotificationEvent: jest.fn(),
}));

jest.mock('../../src/services/certificates-eligibility', () => ({
  buildEligibleStudentsList: jest.fn(async () => []),
  checkStudentCompletionEligibility: jest.fn(async () => true),
}));

jest.mock('../../src/services/auth', () => {
  const actual = jest.requireActual('../../src/services/auth');
  return {
    ...actual,
    login: jest.fn(async (npk) =>
      npk === '100001' ? { token: 'tok-login', user: { npk: '100001', role: 'admin', name: 'Admin' } } : null
    ),
  };
});

const app = require('../../src/server');
const { uploadDirectory } = require('../../src/middleware/material-upload');
const { sendTwoFactorOtpEmail } = require('../../src/services/mail/account-mail');

function signToken(payload) {
  return `Bearer ${jwt.sign({ session_version: 1, ...payload }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '5m',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  })}`;
}

let srv;
let baseUrl;
beforeAll(async () => {
  srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  baseUrl = `http://127.0.0.1:${srv.address().port}`;
});
afterAll(async () => {
  if (srv) await new Promise((r) => srv.close(r));
});
beforeEach(() => {
  jest.clearAllMocks();
});

// Verifies certificates GET/POST/etc and server middleware cover filters, PDF.
test('certificates GET/POST/etc and server middleware cover filters, PDF', async () => {
  const origReq = pool.request;
  fs.mkdirSync(uploadDirectory, { recursive: true });
  const tempCertName = `cert_test_${Date.now()}.pdf`;
  const tempCertPath = path.join(uploadDirectory, tempCertName);
  fs.writeFileSync(tempCertPath, '%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');

  const mockQuery = jest.fn(async (q) => {
    if (q.includes('FROM dbo.student_certificates sc')) {
      return {
        recordset: [
          {
            certificate_id: 91,
            student_id: 1,
            student_npk: '400001',
            student_name: 'Dina',
            course_id: 10,
            course_title: 'LOTO',
            course_code: 'DX-01',
            title: 'Sertifikat LOTO',
            award_type: 'certificate',
            certificate_no: 'CERT-91',
            file_path: tempCertName,
            original_filename: 'loto-cert.pdf',
            mime_type: 'application/pdf',
            issued_by_npk: '200001',
            course_created_by: '200001',
            course_trainer_npk: '200001',
          },
        ],
      };
    }
    if (q.includes('FROM dbo.courses WHERE course_id'))
      return {
        recordset: [
          { course_id: 10, course_code: 'DX-01', title: 'LOTO', created_by: '200001', assigned_trainer_npk: '200001' },
        ],
      };
    if (q.includes('INSERT INTO dbo.student_certificates'))
      return { recordset: [{ certificate_id: 92, title: 'Award Best', file_path: tempCertName }] };
    if (q.includes('SELECT certificate_id, file_path, issued_by_npk FROM dbo.student_certificates'))
      return { recordset: [{ certificate_id: 91, file_path: tempCertName, issued_by_npk: '200001' }] };
    return { recordset: [{ affected: 1 }] };
  });
  pool.request = () => ({
    input() {
      return this;
    },
    query: mockQuery,
  });
  mockStudentPool.execute.mockResolvedValue([[{ student_id: 1, employee_npk: '400001', fullname: 'Dina' }]]);

  const adminToken = signToken({ sub: '100001', role: 'admin', name: 'Admin' });
  const teacherToken = signToken({ sub: '200001', role: 'teacher', name: 'Guru' });
  const otherTeacherToken = signToken({ sub: '299999', role: 'teacher', name: 'Other' });
  const studentToken = signToken({ sub: '400001', role: 'student', name: 'Dina', student_id: 1 });

  try {
    // Server control-character / long URL filter
    expect(
      (await fetch(`${baseUrl}/api/v1/certificates?${'a'.repeat(4120)}`, { headers: { Authorization: adminToken } }))
        .status
    ).toBe(400);

    // Filtered GET /certificates for student & teacher
    expect((await fetch(`${baseUrl}/api/v1/certificates`, { headers: { Authorization: studentToken } })).status).toBe(
      200
    );
    expect(
      (
        await fetch(
          `${baseUrl}/api/v1/certificates?student_id=1&award_type=certificate&course_code=DX-01&search=LOTO`,
          { headers: { Authorization: teacherToken } }
        )
      ).status
    ).toBe(200);

    // POST issue certificate PDF
    const fd = new FormData();
    fd.append('student_id', '1');
    fd.append('course_id', '10');
    fd.append('award_type', 'certificate');
    fd.append('title', 'Sertifikat Kelulusan');
    fd.append('certificate_no', 'CERT-NEW');
    fd.append(
      'file',
      new Blob(['%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF'], { type: 'application/pdf' }),
      'sertif.pdf'
    );
    const rPost = await fetch(`${baseUrl}/api/v1/certificates`, {
      method: 'POST',
      headers: { Authorization: teacherToken, Origin: 'http://127.0.0.1:5173' },
      body: fd,
    });
    expect(rPost.status).toBe(201);

    // GET /:id/file inline + attachment + cross-teacher forbidden
    const rFile = await fetch(`${baseUrl}/api/v1/certificates/91/file?download=1`, {
      headers: { Authorization: studentToken },
    });
    expect(rFile.status).toBe(200);
    expect(rFile.headers.get('content-disposition')).toContain('attachment');

    expect(
      (await fetch(`${baseUrl}/api/v1/certificates/91/file`, { headers: { Authorization: otherTeacherToken } })).status
    ).toBe(403);

    // DELETE ownership + admin cleanup
    expect(
      (
        await fetch(`${baseUrl}/api/v1/certificates/91`, {
          method: 'DELETE',
          headers: { Authorization: otherTeacherToken, Origin: 'http://127.0.0.1:5173' },
        })
      ).status
    ).toBe(403);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/certificates/91`, {
          method: 'DELETE',
          headers: { Authorization: adminToken, Origin: 'http://127.0.0.1:5173' },
        })
      ).status
    ).toBe(200);
  } finally {
    pool.request = origReq;
    try {
      fs.unlinkSync(tempCertPath);
    } catch {
      /* already deleted */
    }
  }
});

// Verifies auth routes cover login, student-mode/teacher-mode, and edge cases.
test('auth routes cover login, student-mode/teacher-mode, and edge cases', async () => {
  const origReq = pool.request;
  const pwdHash = await bcrypt.hash('OldPass123!', 4);
  const mockQuery = jest.fn(async (q) => {
    if (q.includes('role_permissions') || q.includes('custom_roles')) return { recordset: [] };
    if (q.includes("role='teacher' AND status='active'"))
      return { recordset: [{ employee_npk: '200001', fullname: 'Guru', status: 'active', role: 'teacher' }] };
    if (q.includes('SELECT password_hash, avatar_path FROM dbo.employee_accounts'))
      return { recordset: [{ password_hash: pwdHash, avatar_path: null }] };
    return { recordset: [{ affected: 1 }] };
  });
  pool.request = () => ({
    input() {
      return this;
    },
    query: mockQuery,
  });

  const teacherToken = signToken({ sub: '200001', role: 'teacher', name: 'Guru' });
  const studentPreviewToken = signToken({
    sub: '200001',
    role: 'student',
    name: 'Guru',
    student_id: 42,
    mode: 'teacher_student',
    source_role: 'teacher',
  });
  const internalSecret = crypto.createHmac('sha256', env.JWT_SECRET).update('dls-internal-2fa-otp').digest('hex');

  try {
    // Login fail & success
    expect(
      (
        await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ npk: '999999', password: 'wrong' }),
        })
      ).status
    ).toBe(401);

    expect(
      (
        await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ npk: '100001', password: 'good', rememberMe: true }),
        })
      ).status
    ).toBe(200);

    // Teacher <-> Student preview mode switch
    expect(
      (
        await fetch(`${baseUrl}/api/v1/auth/student-mode`, {
          method: 'POST',
          headers: { Authorization: teacherToken, Origin: 'http://127.0.0.1:5173' },
        })
      ).status
    ).toBe(200);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/auth/teacher-mode`, {
          method: 'POST',
          headers: { Authorization: studentPreviewToken, Origin: 'http://127.0.0.1:8082' },
        })
      ).status
    ).toBe(200);

    // Profile update with password verification
    expect(
      (
        await fetch(`${baseUrl}/api/v1/auth/profile`, {
          method: 'PUT',
          headers: { Authorization: teacherToken, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullname: 'Guru Baru',
            email: 'guru@denso.co.id',
            department: 'QA',
            position: 'Trainer',
            phoneNumber: '0812345678',
            currentPassword: 'Wrong',
            newPassword: 'NewPass123!',
          }),
        })
      ).status
    ).toBe(401);

    expect(
      (
        await fetch(`${baseUrl}/api/v1/auth/profile`, {
          method: 'PUT',
          headers: { Authorization: teacherToken, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullname: 'Guru Baru',
            email: 'guru@denso.co.id',
            department: 'QA',
            position: 'Trainer',
            phoneNumber: '0812345678',
            currentPassword: 'OldPass123!',
            newPassword: 'NewPass123!',
          }),
        })
      ).status
    ).toBe(200);

    // Internal 2FA OTP endpoint (forbidden vs valid vs EMAIL_NOT_CONFIGURED 503)
    expect(
      (
        await fetch(`${baseUrl}/api/v1/auth/internal/send-2fa-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Internal-Secret': 'bad-secret' },
          body: JSON.stringify({ to: 'd@denso.co.id', code: '123456' }),
        })
      ).status
    ).toBe(403);

    expect(
      (
        await fetch(`${baseUrl}/api/v1/auth/internal/send-2fa-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Internal-Secret': internalSecret },
          body: JSON.stringify({ to: 'd@denso.co.id', code: '123456', purpose: 'login' }),
        })
      ).status
    ).toBe(200);

    const errCfg = Object.assign(new Error('SMTP belum dikonfigurasi'), { code: 'EMAIL_NOT_CONFIGURED' });
    sendTwoFactorOtpEmail.mockRejectedValueOnce(errCfg);
    expect(
      (
        await fetch(`${baseUrl}/api/v1/auth/internal/send-2fa-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Internal-Secret': internalSecret },
          body: JSON.stringify({ to: 'd@denso.co.id', code: '123456' }),
        })
      ).status
    ).toBe(503);

    expect((await fetch(`${baseUrl}/api/v1/auth/logout`, { method: 'POST' })).status).toBe(204);
  } finally {
    pool.request = origReq;
  }
});

// Verifies /metrics fails closed without a token and accepts only the matching Bearer token.
test('metrics endpoint requires a matching Bearer METRICS_TOKEN', async () => {
  const prevToken = env.METRICS_TOKEN;
  try {
    env.METRICS_TOKEN = '';
    expect((await fetch(`${baseUrl}/metrics`)).status).toBe(401);

    env.METRICS_TOKEN = 'test-metrics-secret-token-value-123456';
    expect((await fetch(`${baseUrl}/metrics`)).status).toBe(401);
    expect(
      (
        await fetch(`${baseUrl}/metrics`, {
          headers: { Authorization: 'Bearer wrong-token' },
        })
      ).status
    ).toBe(401);

    const okRes = await fetch(`${baseUrl}/metrics`, {
      headers: { Authorization: `Bearer ${env.METRICS_TOKEN}` },
    });
    expect(okRes.status).toBe(200);
    expect(await okRes.text()).toContain('http_requests_total');
  } finally {
    env.METRICS_TOKEN = prevToken;
  }
});
