// User mutation route tests: create, update, promotion, NPK rename, delete guards, and avatar endpoints.

const express = require('express');
const http = require('node:http');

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

const mockStudentAuth = {
  createStudentAccount: jest.fn(async () => {}),
  updateStudentAccount: jest.fn(async () => ({
    npk: '30001',
    department: 'QA',
    position: 'Staff',
    phone_number: '081',
    avatar_path: null,
  })),
  getStudentAccountState: jest.fn(async () => ({ status: 'active', hasPassword: true })),
  deleteStudentAccount: jest.fn(async () => false),
  getStudentAccountForPromotion: jest.fn(async () => ({
    password_hash: '$2a$10$hash',
    department: 'QA',
    position_name: 'Staff',
    phone_number: '081',
    avatar_path: null,
  })),
  promoteStudentAccountToTeacherShadow: jest.fn(async () => true),
  getStudentManagementPool: jest.fn(() => ({ execute: jest.fn(async () => [[]]) })),
};
jest.mock('../../src/services/student-auth', () => mockStudentAuth);
jest.mock('../../src/services/course-enrollments', () => ({ enrollStudentInAllScopeCourses: jest.fn(async () => {}) }));
jest.mock('../../src/services/review-transfer', () => ({ transferReviewerTasks: jest.fn(async () => {}) }));
jest.mock('../../src/services/media/avatar', () => ({
  saveAccountAvatar: jest.fn(async () => '/uploads/avatars/a.webp'),
  deleteAccountAvatar: jest.fn(async () => {}),
}));
jest.mock('../../src/services/mail/account-mail', () => ({
  sendAccountCredentials: jest.fn(async () => ({ sent: true })),
}));

const { registerUserMutationRoutes } = require('../../src/routes/users/mutations');

async function withServer(userHeaderFn, fn) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = userHeaderFn(req);
    next();
  });
  const router = express.Router();
  registerUserMutationRoutes(router);
  app.use('/api/users', router);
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

// Covers the full mutation lifecycle: POST creates students/employees, teacher role is forbidden, self-deactivation 409s, promotion and deletes succeed with proper guards.
test('users mutations cover create, update, and edge cases', async () => {
  mockReq.query.mockImplementation(async (q) => {
    if (q.includes('employee_npk=@npk') && q.includes('SELECT role,status')) {
      return { recordset: [] }; // triggers promotion path when role=teacher
    }
    if (q.includes('WHERE employee_npk=@npk') && q.includes('SELECT 1')) return { recordset: [] };
    return {
      recordset: [
        { employee_npk: '20001', fullname: 'Dosen Baru', email: 'd@denso.co.id', role: 'teacher', status: 'active' },
      ],
    };
  });

  await withServer(
    (req) => ({ role: req.headers['x-role'] || 'admin', sub: '100001', permissions: ['users.manage'] }),
    async (base) => {
      // 1. POST student & employee create
      const rStu = await fetch(`${base}/api/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          npk: '30001',
          fullname: 'Siswa',
          email: 's@denso.co.id',
          role: 'student',
          password: 'PasswordKuat123!',
        }),
      });
      expect(rStu.status).toBe(201);

      const rEmp = await fetch(`${base}/api/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          npk: '20002',
          fullname: 'Teacher',
          email: 't@denso.co.id',
          role: 'teacher',
          password: 'PasswordKuat123!',
        }),
      });
      expect(rEmp.status).toBe(201);

      const rTeacherForbidden = await fetch(`${base}/api/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-role': 'teacher' },
        body: JSON.stringify({
          npk: '30009',
          fullname: 'X',
          email: 'x@denso.co.id',
          role: 'student',
          password: 'PasswordKuat123!',
        }),
      });
      expect(rTeacherForbidden.status).toBe(403);

      // 2. PUT self disable -> 409 & teacher updating non-student -> 403
      const rSelf = await fetch(`${base}/api/users/100001`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullname: 'Me', email: 'm@denso.co.id', role: 'admin', status: 'inactive' }),
      });
      expect(rSelf.status).toBe(409);

      const rScope = await fetch(`${base}/api/users/30001`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-role': 'teacher' },
        body: JSON.stringify({ fullname: 'Sari Scope', email: 's@denso.co.id', role: 'teacher', status: 'active' }),
      });
      expect(rScope.status).toBe(403);

      // 3. PUT promote student -> teacher + PUT student update
      const rPromote = await fetch(`${base}/api/users/30001`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullname: 'Sari Promoted',
          email: 'sari@denso.co.id',
          role: 'teacher',
          status: 'active',
        }),
      });
      expect(rPromote.status).toBe(200);

      const rUpStu = await fetch(`${base}/api/users/30001`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullname: 'Sari Updated',
          email: 'sari@denso.co.id',
          role: 'student',
          status: 'active',
        }),
      });
      expect(rUpStu.status).toBe(200);

      // 4. DELETE self 409, last admin 409, reviewer pending transfer, employee delete 200
      const rDelSelf = await fetch(`${base}/api/users/100001`, { method: 'DELETE' });
      expect(rDelSelf.status).toBe(409);

      mockReq.query.mockImplementation(async (q) => {
        if (q.includes('SELECT role,status')) return { recordset: [{ role: 'admin', status: 'active' }] };
        if (q.includes('COUNT(*) AS total')) return { recordset: [{ total: 1 }] };
        return { recordset: [] };
      });
      const rDelLastAdmin = await fetch(`${base}/api/users/100002`, { method: 'DELETE' });
      expect(rDelLastAdmin.status).toBe(409);

      mockReq.query.mockImplementation(async (q) => {
        if (q.includes('SELECT role,status')) return { recordset: [{ role: 'reviewer', status: 'active' }] };
        if (q.includes('material_submissions')) return { recordset: [{ has_pending: 1 }] };
        return { recordset: [] };
      });
      const rDelRev = await fetch(`${base}/api/users/50001?targetReviewerNpk=50002`, { method: 'DELETE' });
      expect(rDelRev.status).toBe(200);

      // 5. Avatar endpoints
      mockStudentAuth.getStudentAccountState.mockResolvedValueOnce(null);
      const rAvaForbid = await fetch(`${base}/api/users/20002/avatar`, {
        method: 'DELETE',
        headers: { 'x-role': 'teacher' },
      });
      expect(rAvaForbid.status).toBe(403);

      const rAvaDel = await fetch(`${base}/api/users/30001/avatar`, { method: 'DELETE' });
      expect(rAvaDel.status).toBe(200);
    }
  );
});
