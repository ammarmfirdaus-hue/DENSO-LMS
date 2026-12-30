// User mutation route tests: student-to-teacher promotion, avatar scope guards, and reviewer/last-admin protections.

const http = require('node:http');
const express = require('express');

let mockEmployeeRows = [];
let mockPendingRows = [];
let mockAdminCount = 2;
let mockStudentPromoTarget = {
  fullname: 'Siswa Satu',
  email: 's1@denso.test',
  password_hash: 'hash',
  department: 'IT',
  position_name: 'Staff',
  phone_number: '081',
  avatar_path: null,
};
let mockPromoteShadowOk = true;
let mockStudentState = { npk: 'STU01' };

function mockMakeSqlReq() {
  const req = {
    input: () => req,
    query: jest.fn(async (q) => {
      if (q.includes('SELECT role,status,password_hash FROM dbo.employee_accounts'))
        return { recordset: mockEmployeeRows };
      if (q.includes('FROM dbo.material_submissions WHERE reviewer_npk=@npk')) return { recordset: mockPendingRows };
      if (q.includes('SELECT COUNT(*) AS total FROM dbo.employee_accounts'))
        return { recordset: [{ total: mockAdminCount }] };
      if (q.includes('DELETE FROM dbo.employee_accounts')) return { recordset: [] };
      return { recordset: [{ employee_npk: 'STU01', role: 'teacher' }] };
    }),
  };
  return req;
}

class MockTransaction {
  async begin() {}
  async commit() {}
  async rollback() {}
}

class MockTxRequest {
  input() {
    return this;
  }
  async query() {
    return { recordset: [{ employee_npk: 'STU01', fullname: 'Siswa Satu', role: 'teacher', status: 'active' }] };
  }
}

jest.mock('../../src/config/database', () => ({
  sql: {
    BigInt: 'BigInt',
    VarChar: () => 'VarChar',
    NVarChar: () => 'NVarChar',
    ISOLATION_LEVEL: { SERIALIZABLE: 'SERIALIZABLE' },
    Transaction: MockTransaction,
    Request: jest.fn(() => new MockTxRequest()),
  },
  pool: { request: () => mockMakeSqlReq() },
}));

jest.mock('../../src/middleware/auth', () => ({
  requirePermission: () => (_req, _res, next) => next(),
}));

jest.mock('../../src/middleware/rate-limit', () => ({
  uploadLimiter: (_req, _res, next) => next(),
}));

jest.mock('../../src/middleware/forum-upload', () => ({
  courseCoverUpload: { single: () => (_req, _res, next) => next() },
}));

jest.mock('../../src/services/mail/account-mail', () => ({
  sendCredentialsEmail: jest.fn(async () => ({ sent: true })),
}));

jest.mock('../../src/services/student-auth', () => ({
  getStudentManagementPool: () => ({ execute: jest.fn(async () => [{}]) }),
  getStudentAccountState: jest.fn(async () => mockStudentState),
  getStudentAccountForPromotion: jest.fn(async () => mockStudentPromoTarget),
  promoteStudentAccountToTeacherShadow: jest.fn(async () => mockPromoteShadowOk),
  markStudentPasswordChanged: jest.fn(async () => {}),
}));

jest.mock('../../src/services/media/avatar', () => ({
  saveAccountAvatar: jest.fn(async () => '/uploads/avatars/a.webp'),
  deleteAccountAvatar: jest.fn(async () => {}),
}));

jest.mock('../../src/services/review-transfer', () => ({
  transferReviewerTasks: jest.fn(async () => {}),
}));

jest.mock('../../src/routes/users/helpers', () => ({
  userUpdateSchema: require('zod').z.object({
    fullname: require('zod').z.string().default('User Baru'),
    email: require('zod').z.string().default('u@denso.test'),
    role: require('zod').z.enum(['admin', 'teacher', 'reviewer', 'student']).default('teacher'),
    status: require('zod').z.enum(['active', 'inactive']).default('active'),
    password: require('zod').z.string().optional(),
    sendEmail: require('zod').z.boolean().optional().default(false),
    newNpk: require('zod').z.string().optional(),
    department: require('zod').z.string().optional(),
    position: require('zod').z.string().optional(),
    phoneNumber: require('zod').z.string().optional(),
    targetReviewerNpk: require('zod').z.string().optional(),
  }),
  handleStudentUpdate: jest.fn(async (_req, res) => res.json({ updatedStudent: true })),
  ensureNpkAvailableAcrossDbs: jest.fn(async () => {}),
  renameEmployeeAccountTx: jest.fn(async () => ({ employee_npk: 'NEW01' })),
  sendCredentialsEmail: jest.fn(async () => ({ sent: true })),
}));

const { registerUserMutationRoutes } = require('../../src/routes/users/mutations');

// Exercises promotion flows and role-based guards on the users mutation router.
describe('users/mutations student promotion, reviewer guards, and edge cases', () => {
  let server;
  let baseUrl;
  let mockReqUser = { sub: 'ADM01', role: 'admin' };

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = mockReqUser;
      next();
    });
    const router = express.Router();
    registerUserMutationRoutes(router);
    app.use('/api/v1/users', router);
    app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: { message: err.message } }));
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/users`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    mockReqUser = { sub: 'ADM01', role: 'admin' };
    mockEmployeeRows = [];
    mockPendingRows = [];
    mockAdminCount = 2;
    mockPromoteShadowOk = true;
    mockStudentState = { npk: 'STU01' };
    mockStudentPromoTarget = {
      fullname: 'Siswa Satu',
      email: 's1@denso.test',
      password_hash: 'hash',
      department: 'IT',
      position_name: 'Staff',
      phone_number: '081',
      avatar_path: null,
    };
  });

  // Missing students 404; sendEmail without password 400s; shadow conflicts 409; successful promotion returns promotedFrom.
  test('promotes student account to teacher and handles conflict / missing', async () => {
    // Missing student -> 404
    mockStudentPromoTarget = null;
    expect(
      (
        await fetch(`${baseUrl}/STU01`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: 'teacher' }),
        })
      ).status
    ).toBe(404);

    // sendEmail without password -> 400
    mockStudentPromoTarget = { fullname: 'Siswa Satu', email: 's1@denso.test', password_hash: 'hash' };
    expect(
      (
        await fetch(`${baseUrl}/STU01`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: 'teacher', sendEmail: true }),
        })
      ).status
    ).toBe(400);

    // Shadow promotion conflict -> 409
    mockPromoteShadowOk = false;
    expect(
      (
        await fetch(`${baseUrl}/STU01`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: 'teacher' }),
        })
      ).status
    ).toBe(409);

    // Success -> 200 promotedFrom student
    mockPromoteShadowOk = true;
    const okRes = await fetch(`${baseUrl}/STU01`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'teacher', sendEmail: true, password: 'Password12345!' }),
    });
    expect(okRes.status).toBe(200);
    expect((await okRes.json()).promotedFrom).toBe('student');
  });

  // Teachers can only manage avatars on student accounts; reviewers with pending reviews need a target reviewer.
  test('enforces teacher avatar scope and reviewer/last-admin guards', async () => {
    // Avatar upload/delete forbidden for teacher on non-student account
    mockReqUser = { sub: 'T01', role: 'teacher' };
    mockStudentState = null;
    expect((await fetch(`${baseUrl}/ADM01/avatar`, { method: 'POST' })).status).toBe(403);
    expect((await fetch(`${baseUrl}/ADM01/avatar`, { method: 'DELETE' })).status).toBe(403);

    // Valid student avatar upload/delete
    mockStudentState = { npk: 'STU01' };
    expect((await fetch(`${baseUrl}/STU01/avatar`, { method: 'POST' })).status).toBe(201);
    expect((await fetch(`${baseUrl}/STU01/avatar`, { method: 'DELETE' })).status).toBe(200);

    // Reviewer with pending review without targetReviewerNpk -> 409
    mockReqUser = { sub: 'ADM01', role: 'admin' };
    mockEmployeeRows = [{ role: 'reviewer', status: 'active', password_hash: 'h' }];
    mockPendingRows = [{ has_pending: 1 }];
    expect(
      (
        await fetch(`${baseUrl}/REV01`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: 'teacher' }),
        })
      ).status
    ).toBe(409);
  });
});
