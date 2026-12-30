// Student auth service tests: activity logs, account CRUD, teacher promotion, and shadow account provisioning with mocked MySQL.

const mockEnv = {
  NODE_ENV: 'test',
  STUDENT_AUTH_ENABLED: 'true',
  STUDENT_DB_HOST: '127.0.0.1',
  STUDENT_DB_PORT: 3306,
  STUDENT_DB_NAME: 'dls_student',
  STUDENT_DB_USER: 'root',
  STUDENT_DB_PASSWORD: 'secret',
};

let mockPoolQuery = jest.fn();
let mockPoolExecute = jest.fn();
let mockConnExecute = jest.fn();
let mockConnObj;
let studentAuth;

// Covers recipient listing, account lifecycle, and promotion guards for the student-auth service.
describe('services/student-auth recipients, promotion, and shadow accounts', () => {
  beforeAll(() => {
    jest.resetModules();
    jest.doMock('../../src/config/env', () => mockEnv);
    jest.doMock('mysql2/promise', () => ({
      createPool: jest.fn(() => ({
        query: (...args) => mockPoolQuery(...args),
        execute: (...args) => mockPoolExecute(...args),
        getConnection: async () => mockConnObj,
        end: jest.fn(async () => {}),
      })),
    }));
    studentAuth = require('../../src/services/student-auth');
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockPoolQuery = jest.fn();
    mockPoolExecute = jest.fn();
    mockEnv.NODE_ENV = 'test';
    mockEnv.STUDENT_AUTH_ENABLED = 'true';
    mockEnv.STUDENT_DB_PASSWORD = 'secret';
    mockConnExecute = jest.fn(async () => [{ insertId: 91 }]);
    mockConnObj = {
      beginTransaction: jest.fn(async () => {}),
      execute: (...args) => mockConnExecute(...args),
      commit: jest.fn(async () => {}),
      rollback: jest.fn(async () => {}),
      release: jest.fn(),
    };
  });

  afterAll(async () => {
    await studentAuth?.closeStudentAuthPool();
  });

  // Listing, creation, and deletion succeed, while FK conflicts surface as USER_HAS_HISTORY and disabled auth returns 503.
  test('lists activity logs, recipients, and edge cases', async () => {
    mockPoolQuery.mockResolvedValueOnce([[{ activity_id: 1, employee_npk: 'STU01' }]]);
    expect(await studentAuth.listStudentActivityLogs(250)).toHaveLength(1);

    mockPoolQuery.mockResolvedValueOnce([[{ npk: 'STU01', email: 's@denso.test' }]]);
    expect(await studentAuth.listActiveStudentRecipients(20)).toHaveLength(1);

    mockPoolExecute.mockResolvedValueOnce([[{ npk: 'STU01', email: 's@denso.test' }]]);
    expect((await studentAuth.getActiveStudentRecipient('STU01')).npk).toBe('STU01');

    mockPoolExecute.mockResolvedValueOnce([{}]);
    await studentAuth.createStudentAccount({
      npk: 'STU02',
      fullname: 'Siswa Dua',
      email: 's2@denso.test',
      passwordHash: 'h',
    });
    expect(mockPoolExecute).toHaveBeenCalled();

    const refErr = new Error('FK');
    refErr.code = 'ER_ROW_IS_REFERENCED_2';
    mockPoolExecute.mockRejectedValueOnce(refErr);
    await expect(studentAuth.deleteStudentAccount('STU01')).rejects.toMatchObject({ code: 'USER_HAS_HISTORY' });

    mockEnv.NODE_ENV = 'production';
    mockEnv.STUDENT_DB_PASSWORD = '';
    await expect(
      studentAuth.createStudentAccount({ npk: 'X', fullname: 'X', email: 'x@t.test', passwordHash: 'h' })
    ).rejects.toMatchObject({ status: 503 });
  });

  // Promotion is idempotent on conflicts, and shadow accounts are created or reused with proper conflict errors.
  test('promotes student account and provisions teacher shadow accounts', async () => {
    mockPoolExecute.mockResolvedValueOnce([[{ student_id: 5, npk: 'STU05' }]]);
    expect((await studentAuth.getStudentAccountForPromotion('STU05')).student_id).toBe(5);

    mockConnExecute.mockResolvedValueOnce([[{ student_id: 5, account_type: 'teacher_shadow' }]]);
    expect(
      await studentAuth.promoteStudentAccountToTeacherShadow('STU05', {
        fullname: 'A',
        email: 'a@t.test',
        passwordHash: 'h',
        status: 'active',
      })
    ).toBe(false);

    mockConnExecute.mockResolvedValueOnce([[{ student_id: 5, account_type: 'student' }]]).mockResolvedValueOnce([{}]);
    expect(
      await studentAuth.promoteStudentAccountToTeacherShadow('STU05', {
        fullname: 'A',
        email: 'a@t.test',
        passwordHash: 'h',
        status: 'active',
      })
    ).toBe(true);

    mockConnExecute.mockResolvedValueOnce([[{ student_id: 6, account_type: 'student', status: 'active' }]]);
    await expect(studentAuth.ensureTeacherShadowAccount({ npk: 'STU06', fullname: 'B' })).rejects.toMatchObject({
      status: 409,
      code: 'STUDENT_PROMOTION_REQUIRED',
    });

    mockConnExecute.mockResolvedValueOnce([[{ student_id: 7, account_type: 'teacher_shadow', status: 'inactive' }]]);
    await expect(studentAuth.ensureTeacherShadowAccount({ npk: 'T07', fullname: 'C' })).rejects.toMatchObject({
      status: 403,
      code: 'TEACHER_SHADOW_INACTIVE',
    });

    mockConnExecute
      .mockResolvedValueOnce([[{ student_id: 8, account_type: 'teacher_shadow', status: 'active' }]])
      .mockResolvedValueOnce([{}]);
    expect(await studentAuth.ensureTeacherShadowAccount({ npk: 'T08', fullname: 'D' })).toBe(8);

    mockConnExecute.mockResolvedValueOnce([[]]).mockResolvedValueOnce([{ insertId: 91 }]);
    expect(await studentAuth.ensureTeacherShadowAccount({ npk: 'T91', fullname: 'E' })).toBe(91);
  });

  // Disabling STUDENT_AUTH_ENABLED makes every service call fail fast with 503.
  test('throws 503 when STUDENT_AUTH_ENABLED is false', async () => {
    const freshMockEnv = { ...mockEnv, STUDENT_AUTH_ENABLED: 'false' };
    jest.resetModules();
    jest.doMock('../../src/config/env', () => freshMockEnv);
    const disabledAuth = require('../../src/services/student-auth');
    await expect(disabledAuth.listActiveStudentRecipients()).rejects.toMatchObject({ status: 503 });
    await expect(disabledAuth.getActiveStudentRecipient('STU01')).rejects.toMatchObject({ status: 503 });
  });
});
