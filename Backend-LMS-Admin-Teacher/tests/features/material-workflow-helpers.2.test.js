// Material workflow helper tests: student-auth service, user job handler, and published material routes.
const express = require('express');
const http = require('node:http');
const bcrypt = require('bcryptjs');

async function invokeHttp(app, method, urlPath, headers = {}) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, { method, headers });
    const text = await res.text();
    let parsed = text;
    try { parsed = JSON.parse(text); } catch {}
    return { status: res.status, body: parsed };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

// Service and route units for student auth, user jobs, and published materials.
describe('services/student-auth, services/user-job-handler, and edge cases', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetModules();
  });

  // Student auth covers login, session checks, CRUD, NPK collision, delete FK history, and promotion transaction.
test('student-auth handles authenticate, session checks, and edge cases', async () => {
    jest.resetModules();
    const validHash = bcrypt.hashSync('StuPass123!', 4);
    const existingSelect = [{ student_id: 7, npk: 'STU01', department: 'IT', position_name: 'Staff', phone_number: '081', birth_date: null, birth_place: null, plant: 'Fajar', avatar_path: null }];
    let deleteErr = null;
    let promoteRow = [{ student_id: 7, account_type: 'student' }];

    const mockConn = {
      beginTransaction: jest.fn(async () => {}),
      commit: jest.fn(async () => {}),
      rollback: jest.fn(async () => {}),
      release: jest.fn(),
      execute: jest.fn(async (q) => {
        if (q.includes('FOR UPDATE')) return [promoteRow];
        return [{ affectedRows: 1 }];
      })
    };

    const mockMysqlPool = {
      execute: jest.fn(async (q, params) => {
        if (q.includes("account_type='student' AND (npk=? OR email=?)")) {
          return [[{ student_id: 7, npk: 'STU01', fullname: 'Student Satu', email: 's1@denso.co.id', password_hash: validHash, status: 'active' }]];
        }
        if (q.includes('SELECT 1 FROM student_accounts')) {
          return [[{ 1: 1 }]];
        }
        if (q.includes('SELECT npk,fullname,email FROM student_accounts')) {
          return [[{ npk: 'STU01', fullname: 'Student Satu', email: 's1@denso.co.id' }]];
        }
        if (q.includes('SELECT npk,fullname FROM student_accounts')) {
          return [[{ npk: 'STU01', fullname: 'Student Satu' }]];
        }
        if (q.includes("WHERE npk=? AND account_type='student' LIMIT 1") && q.includes('department')) {
          return [existingSelect];
        }
        if (q.includes('SELECT student_id FROM student_accounts WHERE npk=?')) {
          return params[0] === 'COLLIDE' ? [[{ student_id: 99 }]] : [[]];
        }
        if (q.includes('DELETE FROM student_accounts')) {
          if (deleteErr) throw deleteErr;
          return [{ affectedRows: 1 }];
        }
        return [{ affectedRows: 1 }];
      }),
      query: jest.fn(async (q) => {
        if (q.includes('FROM activity_logs')) return [[{ activity_id: 1, employee_npk: 'STU01' }]];
        return [[{ npk: 'STU01', fullname: 'Student Satu', email: 's1@denso.co.id' }]];
      }),
      getConnection: jest.fn(async () => mockConn)
    };

    jest.doMock('mysql2/promise', () => ({
      createPool: jest.fn(() => mockMysqlPool)
    }));
    jest.doMock('../../src/config/env', () => ({
      NODE_ENV: 'test',
      STUDENT_AUTH_ENABLED: 'true',
      STUDENT_DB_HOST: '127.0.0.1',
      STUDENT_DB_PORT: 3306,
      STUDENT_DB_NAME: 'dls_student',
      STUDENT_DB_USER: 'root',
      STUDENT_DB_PASSWORD: 'secret'
    }));

    const sa = require('../../src/services/student-auth');
    const authUser = await sa.authenticateStudent('STU01', 'StuPass123!');
    expect(authUser.student_id).toBe(7);
    expect(await sa.authenticateStudent('STU01', 'Wrong')).toBeNull();

    expect(await sa.isStudentSessionActive({ studentId: 7, npk: 'STU01' })).toBe(true);
    expect(await sa.isStudentSessionActive({ studentId: 7, npk: 'STU01', mode: 'teacher_student', sourceRole: 'teacher' })).toBe(true);
    expect(await sa.isStudentSessionActive({ studentId: 7, npk: 'STU01', mode: 'bad', sourceRole: 'admin' })).toBe(false);

    expect(await sa.studentHasCourseAccess(7, 'C01')).toBe(true);
    expect(await sa.studentHasSessionAccess(7, 'C01', 'S01')).toBe(true);
    expect((await sa.getStudentIdentity(7)).npk).toBe('STU01');
    expect(await sa.listStudentActivityLogs(10)).toHaveLength(1);
    expect(await sa.listActiveStudentRecipients(10)).toHaveLength(1);
    await expect(sa.getActiveStudentRecipient('STU01')).resolves.toBeTruthy();

    await expect(sa.updateStudentAccount('STU01', { newNpk: 'COLLIDE', fullname: 'X', email: 'x@d.id', status: 'active' })).rejects.toMatchObject({ code: 'NPK_EXISTS' });
    const upd = await sa.updateStudentAccount('STU01', { newNpk: 'STU02', fullname: 'Baru', email: 'b@d.id', status: 'active' });
    expect(upd.npk).toBe('STU02');

    expect(await sa.deactivateStudentAccount('STU01')).toBe(true);
    deleteErr = Object.assign(new Error('FK'), { errno: 1451 });
    await expect(sa.deleteStudentAccount('STU01')).rejects.toMatchObject({ code: 'USER_HAS_HISTORY' });

    expect(await sa.promoteStudentAccountToTeacherShadow('STU01', { fullname: 'X', email: 'x@d.id', passwordHash: 'h', status: 'active' })).toBe(true);
    promoteRow = [];
    expect(await sa.promoteStudentAccountToTeacherShadow('STU01', { fullname: 'X', email: 'x@d.id', passwordHash: 'h', status: 'active' })).toBe(false);
  });

  // User job handler runs email, delete fallback, reviewer transfer, and upsert branches with mocked DB.
test('user-job-handler executes email and edge cases', async () => {
    jest.resetModules();
    const handlers = {};
    const transferMock = jest.fn(async () => {});
    const sendCredsMock = jest.fn(async () => {});
    const studentState = { status: 'active', hasPassword: true, fullname: 'Stu', email: 's@denso.co.id', role: 'student' };
    const employeeRows = [{ employee_npk: 'REV01', role: 'reviewer', status: 'active', password_hash: 'oldhash' }];
    const pendingReviews = [{ has_pending: 1 }];
    let deleteEmployeeErr = null;

    class MockTx {
      async begin() {}
      async commit() {}
      async rollback() {}
    }
    class MockReq {
      input() { return this; }
      async query(q) {
        if (q.includes('SELECT TOP 1 1 AS has_pending')) return { recordset: pendingReviews };
        if (q.includes('SELECT role,status FROM dbo.employee_accounts')) return { recordset: employeeRows };
        if (q.includes('SELECT employee_npk,role,status,password_hash')) return { recordset: employeeRows };
        if (q.includes('SELECT COUNT(*) AS total')) return { recordset: [{ total: 1 }] };
        if (q.includes('DELETE FROM dbo.employee_accounts')) {
          if (deleteEmployeeErr) throw deleteEmployeeErr;
          return { rowsAffected: [1] };
        }
        return { recordset: [], rowsAffected: [1] };
      }
    }

    jest.doMock('../../src/config/database', () => ({
      sql: { ISOLATION_LEVEL: { READ_COMMITTED: 1 }, Transaction: MockTx, Request: MockReq, VarChar: () => 'V', NVarChar: () => 'NV', Bit: 'B' },
      pool: { request: () => new MockReq() }
    }));
    jest.doMock('../../src/services/review-transfer', () => ({ transferReviewerTasks: transferMock }));
    jest.doMock('../../src/services/account-mail', () => ({ sendAccountCredentials: sendCredsMock }));
    jest.doMock('../../src/services/student-auth', () => ({
      createStudentAccount: jest.fn(async () => {}),
      updateStudentAccount: jest.fn(async () => ({ npk: 'STU01' })),
      getStudentAccountState: jest.fn(async () => studentState),
      deactivateStudentAccount: jest.fn(async () => true),
      deleteStudentAccount: jest.fn(async () => { throw Object.assign(new Error('FK'), { code: 'USER_HAS_HISTORY' }); })
    }));

    const { registerUserJobHandler } = require('../../src/services/user-job-handler');
    registerUserJobHandler((name, fn) => { handlers[name] = fn; });
    const run = handlers.users;

    // Email validation & student email reset
    await expect(run({ action: 'email', npk: 'S1', role: 'student', password: 'short' }, { ownerNpk: 'ADM01' })).rejects.toThrow('12 karakter');
    const emRes = await run({ action: 'email', npk: 'STU01', role: 'student', password: 'Password123456' }, { ownerNpk: 'ADM01' });
    expect(emRes).toContain('terkirim');

    // Delete student falls back to deactivate on history FK
    const stuDel = await run({ action: 'delete', npk: 'STU01', role: 'student' }, { ownerNpk: 'ADM01' });
    expect(stuDel).toContain('riwayat');

    // Delete reviewer transfers tasks when targetReviewerNpk provided, then FK 547 falls back to deactivate
    deleteEmployeeErr = Object.assign(new Error('FK'), { number: 547 });
    const revDel = await run({ action: 'delete', npk: 'REV01', role: 'reviewer', targetReviewerNpk: 'REV02' }, { ownerNpk: 'ADM01' });
    expect(transferMock).toHaveBeenCalled();
    expect(revDel).toContain('riwayat');

    // Upsert self protection & student upsert
    await expect(run({ action: 'upsert', npk: 'ADM01', role: 'teacher', status: 'inactive' }, { ownerNpk: 'ADM01' })).rejects.toThrow('sedang digunakan');
    const upRes = await run({ action: 'upsert', npk: 'STU01', fullname: 'Stu', email: 's@denso.co.id', role: 'student', status: 'active', sendEmail: false }, { ownerNpk: 'ADM01' });
    expect(upRes).toBe('Akun berhasil disimpan.');
  });

  // Published routes enforce teacher ownership on DELETE and gate file access by role for draft materials.
test('material-workflow/published handles DELETE published material', async () => {
    jest.resetModules();
    const deleteStudentMaterialMock = jest.fn(async () => {});
    const sendStoredFileMock = jest.fn((res) => res.status(200).send('FILE-OK'));
    const hasAccess = true;

    class MockTx {
      async begin() {}
      async commit() {}
      async rollback() {}
    }
    class MockReq {
      input() { return this; }
      async query(q) {
        if (q.includes('m.material_id, m.title, m.file_path')) {
          return {
            recordset: [{
              material_id: 12,
              title: 'SOP Safety',
              file_path: '',
              session_id: 2,
              course_id: 1,
              course_created_by: 'ADM01',
              assigned_trainer_npk: 'TCH01',
              sub_file_path: ''
            }]
          };
        }
        if (q.includes('SELECT m.file_path,c.course_code')) {
          return {
            recordset: [{
              file_path: 'uploads/12.pdf',
              course_code: 'C01',
              created_by: 'ADM01',
              assigned_trainer_npk: 'TCH01',
              review_status: 'draft'
            }]
          };
        }
        return { recordset: [] };
      }
    }

    jest.doMock('../../src/middleware/auth', () => ({
      authenticate: (req, _res, next) => {
        req.user = {
          sub: req.headers['x-sub'] || 'ADM01',
          role: req.headers['x-role'] || 'admin',
          student_id: Number(req.headers['x-sid'] || 0),
          mode: req.headers['x-mode'] || '',
          source_role: req.headers['x-srole'] || ''
        };
        next();
      },
      requirePermission: () => (_req, _res, next) => next(),
      allowRoles: () => (_req, _res, next) => next(),
      requestHasPermission: jest.fn(async () => true)
    }));
    jest.doMock('../../src/services/student-sync', () => ({ deleteStudentMaterial: deleteStudentMaterialMock }));
    jest.doMock('../../src/services/student-auth', () => ({ studentHasCourseAccess: jest.fn(async () => hasAccess) }));
    jest.doMock('../../src/routes/material-workflow/helpers', () => ({
      fileOnDisk: () => null,
      sendStoredFile: sendStoredFileMock
    }));
    jest.doMock('../../src/config/database', () => ({
      sql: { BigInt: 'BigInt', VarChar: () => 'VarChar', NVarChar: () => 'NVarChar', Transaction: MockTx, Request: MockReq },
      pool: { request: () => new MockReq() }
    }));

    const { registerPublishedRoutes } = require('../../src/routes/material-workflow/published');
    const app = express();
    const router = express.Router();
    registerPublishedRoutes(router);
    app.use('/', router);

    const badTeacherDel = await invokeHttp(app, 'DELETE', '/published/12', { 'x-role': 'teacher', 'x-sub': 'OTHER' });
    expect(badTeacherDel.status).toBe(403);

    const okDel = await invokeHttp(app, 'DELETE', '/published/12');
    expect(okDel.status).toBe(200);
    expect(deleteStudentMaterialMock).toHaveBeenCalledWith(12);

    const stuDraft404 = await invokeHttp(app, 'GET', '/published/12/file', { 'x-role': 'student', 'x-sid': '7' });
    expect(stuDraft404.status).toBe(404);

    const tchDraft403 = await invokeHttp(app, 'GET', '/published/12/file', { 'x-role': 'teacher', 'x-sub': 'OTHER' });
    expect(tchDraft403.status).toBe(403);

    const admOk = await invokeHttp(app, 'GET', '/published/12/file');
    expect(admOk.status).toBe(200);
  });
});
