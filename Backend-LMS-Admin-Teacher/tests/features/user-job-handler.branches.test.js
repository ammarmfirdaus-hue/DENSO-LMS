// User job handler branch tests: password email validation, delete/deactivate protections, and upsert validation paths.

jest.mock('bcrypt', () => ({ hash: jest.fn(async (pw) => `hashed:${pw}`) }));
jest.mock('../../src/config/database', () => ({
  sql: {
    ISOLATION_LEVEL: { READ_COMMITTED: 2 },
    VarChar: (n) => ({ type: 'VarChar', n }),
    NVarChar: (n) => ({ type: 'NVarChar', n }),
    Bit: { type: 'Bit' },
    Transaction: jest.fn(),
    Request: jest.fn(),
  },
  pool: { request: jest.fn() },
}));
jest.mock('../../src/services/student-auth', () => ({
  createStudentAccount: jest.fn(async () => {}),
  updateStudentAccount: jest.fn(async () => true),
  getStudentAccountState: jest.fn(async () => null),
  deactivateStudentAccount: jest.fn(async () => true),
  deleteStudentAccount: jest.fn(async () => true),
}));
jest.mock('../../src/services/mail/account-mail', () => ({
  sendAccountCredentials: jest.fn(async () => {}),
}));
jest.mock('../../src/services/review-transfer', () => ({
  transferReviewerTasks: jest.fn(async () => {}),
}));

const { sql, pool } = require('../../src/config/database');
const studentAuth = require('../../src/services/student-auth');
const { sendAccountCredentials } = require('../../src/services/mail/account-mail');
const { transferReviewerTasks } = require('../../src/services/review-transfer');
const { registerUserJobHandler } = require('../../src/services/jobs/user-job-handler');

// Covers error branches and guard rails of the users background job handler.
describe('user-job-handler branches and protections', () => {
  let handler;

  beforeEach(() => {
    jest.clearAllMocks();
    const handlers = {};
    registerUserJobHandler((name, fn) => {
      handlers[name] = fn;
    });
    handler = handlers.users;
  });

  // Short passwords, inactive accounts, missing emails, and zero-row updates each throw specific errors; success sends credentials mail.
  test('validates email action failures and student/employee password', async () => {
    await expect(
      handler({ action: 'email', npk: '400001', role: 'student', password: 'short' }, { ownerNpk: '100001' })
    ).rejects.toThrow(/minimal 12 karakter/i);

    studentAuth.getStudentAccountState.mockResolvedValueOnce({
      fullname: 'Dina',
      email: 'dina@denso.test',
      role: 'student',
      status: 'inactive',
    });
    await expect(
      handler({ action: 'email', npk: '400001', role: 'student', password: 'ValidPassword12' }, { ownerNpk: '100001' })
    ).rejects.toThrow(/Akun aktif tidak ditemukan/i);

    studentAuth.getStudentAccountState.mockResolvedValueOnce({
      fullname: 'Dina',
      email: '',
      role: 'student',
      status: 'active',
    });
    await expect(
      handler({ action: 'email', npk: '400001', role: 'student', password: 'ValidPassword12' }, { ownerNpk: '100001' })
    ).rejects.toThrow(/alamat email/i);

    studentAuth.getStudentAccountState.mockResolvedValueOnce({
      fullname: 'Dina',
      email: 'dina@denso.test',
      role: 'student',
      status: 'active',
    });
    studentAuth.updateStudentAccount.mockResolvedValueOnce(false);
    await expect(
      handler({ action: 'email', npk: '400001', role: 'student', password: 'ValidPassword12' }, { ownerNpk: '100001' })
    ).rejects.toThrow(/Student tidak ditemukan/i);

    pool.request.mockReturnValue({
      input() {
        return this;
      },
      query: jest
        .fn()
        .mockResolvedValueOnce({
          recordset: [{ fullname: 'Budi', email: 'budi@denso.test', role: 'teacher', status: 'active' }],
        })
        .mockResolvedValueOnce({ rowsAffected: [0] }),
    });
    await expect(
      handler({ action: 'email', npk: '200001', role: 'teacher', password: 'ValidPassword12' }, { ownerNpk: '100001' })
    ).rejects.toThrow(/berubah atau nonaktif/i);

    pool.request.mockReturnValue({
      input() {
        return this;
      },
      query: jest
        .fn()
        .mockResolvedValueOnce({
          recordset: [{ fullname: 'Budi', email: 'budi@denso.test', role: 'teacher', status: 'active' }],
        })
        .mockResolvedValueOnce({ rowsAffected: [1] }),
    });
    const okMsg = await handler(
      { action: 'email', npk: '200001', role: 'teacher', password: 'ValidPassword12' },
      { ownerNpk: '100001' }
    );
    expect(okMsg).toContain('terkirim');
    expect(sendAccountCredentials).toHaveBeenCalledTimes(1);
  });

  // Last-admin deletion is blocked, reviewer tasks transfer before delete, and FK 547 falls back to deactivation.
  test('enforces delete/deactivate protections and edge cases', async () => {
    await expect(handler({ action: 'delete', npk: '100001', role: 'admin' }, { ownerNpk: '100001' })).rejects.toThrow(
      /sedang digunakan/i
    );

    studentAuth.deactivateStudentAccount.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await expect(
      handler({ action: 'deactivate', npk: '400001', role: 'student' }, { ownerNpk: '100001' })
    ).resolves.toContain('dinonaktifkan');
    await expect(
      handler({ action: 'deactivate', npk: '400002', role: 'student' }, { ownerNpk: '100001' })
    ).rejects.toThrow(/tidak ditemukan/i);

    studentAuth.deleteStudentAccount.mockResolvedValueOnce(false);
    await expect(handler({ action: 'delete', npk: '400002', role: 'student' }, { ownerNpk: '100001' })).rejects.toThrow(
      /tidak ditemukan/i
    );

    const makeTxMock = (queryHandler) => {
      const tx = { begin: jest.fn(async () => {}), commit: jest.fn(async () => {}), rollback: jest.fn(async () => {}) };
      sql.Transaction.mockImplementation(() => tx);
      sql.Request.mockImplementation(() => ({
        input() {
          return this;
        },
        query: queryHandler,
      }));
      return tx;
    };

    // Last active admin protection
    makeTxMock(
      jest
        .fn()
        .mockResolvedValueOnce({ recordset: [{ role: 'admin', status: 'active' }] })
        .mockResolvedValueOnce({ recordset: [{ total: 1 }] })
    );
    await expect(handler({ action: 'delete', npk: '100002', role: 'admin' }, { ownerNpk: '100001' })).rejects.toThrow(
      /Admin aktif terakhir/i
    );

    // Reviewer with pending review transfers then deletes
    makeTxMock(
      jest
        .fn()
        .mockResolvedValueOnce({ recordset: [{ role: 'reviewer', status: 'active' }] })
        .mockResolvedValueOnce({ recordset: [{ has_pending: 1 }] })
        .mockResolvedValueOnce({ rowsAffected: [1] })
    );
    const transferredMsg = await handler(
      {
        action: 'delete',
        npk: '300001',
        role: 'reviewer',
        targetReviewerNpk: '300002',
      },
      { ownerNpk: '100001' }
    );
    expect(transferReviewerTasks).toHaveBeenCalledWith(
      expect.objectContaining({ sourceNpk: '300001', targetReviewerNpk: '300002' })
    );
    expect(transferredMsg).toContain('permanen');

    // Employee FK 547 fallback -> deactivateEmployeeWithHistory
    makeTxMock(
      jest
        .fn()
        .mockResolvedValueOnce({ recordset: [{ role: 'teacher', status: 'active' }] })
        .mockRejectedValueOnce(Object.assign(new Error('FK'), { number: 547 }))
        .mockResolvedValueOnce({ recordset: [{ role: 'teacher', status: 'active' }] })
        .mockResolvedValueOnce({ rowsAffected: [1] })
    );
    const fkMsg = await handler({ action: 'delete', npk: '200001', role: 'teacher' }, { ownerNpk: '100001' });
    expect(fkMsg).toContain('riwayat tetap tersimpan');
  });

  // Unknown actions, self-deletion, inactive accounts, pending reviews, and weak passwords all reject with clear messages.
  test('covers upsert validation and existing/new employee branches', async () => {
    await expect(handler({ action: 'unknown', npk: '200001' }, { ownerNpk: '100001' })).rejects.toThrow(
      /tidak didukung/i
    );

    await expect(
      handler(
        {
          action: 'upsert',
          npk: '100001',
          role: 'teacher',
          status: 'active',
          fullname: 'Self',
          email: 'a@d.id',
        },
        { ownerNpk: '100001' }
      )
    ).rejects.toThrow(/sedang digunakan/i);

    await expect(
      handler(
        {
          action: 'upsert',
          npk: '200001',
          role: 'teacher',
          status: 'inactive',
          sendEmail: true,
          fullname: 'T',
          email: 'a@d.id',
        },
        { ownerNpk: '100001' }
      )
    ).rejects.toThrow(/akun aktif/i);

    pool.request.mockReturnValue({
      input() {
        return this;
      },
      query: jest
        .fn()
        .mockResolvedValueOnce({
          recordset: [{ employee_npk: '300001', role: 'reviewer', status: 'active', password_hash: 'x' }],
        })
        .mockResolvedValueOnce({ recordset: [{ has_pending: 1 }] }),
    });
    await expect(
      handler(
        {
          action: 'upsert',
          npk: '300001',
          role: 'teacher',
          status: 'active',
          fullname: 'Rev',
          email: 'r@d.id',
        },
        { ownerNpk: '100001' }
      )
    ).rejects.toThrow(/menunggu review/i);

    pool.request.mockReturnValue({
      input() {
        return this;
      },
      query: jest
        .fn()
        .mockResolvedValueOnce({
          recordset: [{ employee_npk: '100002', role: 'admin', status: 'active', password_hash: 'x' }],
        })
        .mockResolvedValueOnce({ recordset: [{ total: 1 }] }),
    });
    await expect(
      handler(
        {
          action: 'upsert',
          npk: '100002',
          role: 'teacher',
          status: 'active',
          fullname: 'Adm',
          email: 'a@d.id',
        },
        { ownerNpk: '100001' }
      )
    ).rejects.toThrow(/Admin aktif terakhir/i);

    pool.request.mockReturnValue({
      input() {
        return this;
      },
      query: jest.fn().mockResolvedValueOnce({ recordset: [] }),
    });
    await expect(
      handler(
        {
          action: 'upsert',
          npk: '299999',
          role: 'teacher',
          status: 'active',
          fullname: 'New',
          email: 'n@d.id',
        },
        { ownerNpk: '100001' }
      )
    ).rejects.toThrow(/minimal 12 karakter/i);
  });
});
