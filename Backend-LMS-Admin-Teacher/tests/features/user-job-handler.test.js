// Unit tests for the user job handler: FK-history delete fallback and password email flows for employees and students.

const assert = require('node:assert/strict');
const { test } = require('@jest/globals');
const bcrypt = require('bcryptjs');

const mockState = {
  calls: { transactions: 0, deletes: 0, deactivations: 0, commits: 0, rollbacks: 0 },
  studentDelete: async () => true,
  studentDeactivate: async () => true,
  studentState: null,
  studentAccountUpdate: async () => true,
  employeePasswordHash: '',
  sentCredentials: [],
};

class MockTransaction {
  constructor() {
    mockState.calls.transactions += 1;
  }
  async begin() {}
  async commit() {
    mockState.calls.commits += 1;
  }
  async rollback() {
    mockState.calls.rollbacks += 1;
  }
}

class MockRequest {
  constructor(transaction) {
    this.transaction = transaction;
    this.inputs = {};
  }
  input(name, _type, value) {
    this.inputs[name] = value;
    return this;
  }
  async query(statement) {
    const query = statement.replace(/\s+/g, ' ').trim();
    if (query.startsWith('SELECT fullname,email,role,status FROM dbo.employee_accounts')) {
      return { recordset: [{ fullname: 'QA Teacher', email: 'qa@example.test', role: 'teacher', status: 'active' }] };
    }
    if (query.startsWith('UPDATE dbo.employee_accounts SET password_hash=')) {
      mockState.employeePasswordHash = this.inputs.hash;
      return { rowsAffected: [1] };
    }
    if (query.startsWith('SELECT role,status FROM dbo.employee_accounts')) {
      return { recordset: [{ role: 'teacher', status: 'active' }] };
    }
    if (query.startsWith('DELETE FROM dbo.employee_accounts')) {
      mockState.calls.deletes += 1;
      throw Object.assign(new Error('foreign key reference'), { number: 547 });
    }
    if (query.startsWith("UPDATE dbo.employee_accounts SET status='inactive'")) {
      mockState.calls.deactivations += 1;
      return { recordset: [] };
    }
    throw new Error(`Unexpected user job query: ${query}`);
  }
}

const mockSql = {
  Transaction: MockTransaction,
  Request: MockRequest,
  ISOLATION_LEVEL: { SERIALIZABLE: 'SERIALIZABLE' },
  VarChar: (length) => ({ type: 'VarChar', length }),
};
const mockFakePool = { request: () => new MockRequest(null) };

jest.mock('../../src/config/database', () => ({ sql: mockSql, pool: mockFakePool }));
jest.mock('../../src/services/student-auth', () => ({
  createStudentAccount: async () => {},
  updateStudentAccount: (...args) => mockState.studentAccountUpdate(...args),
  getStudentAccountState: async () => mockState.studentState,
  deactivateStudentAccount: (...args) => mockState.studentDeactivate(...args),
  deleteStudentAccount: (...args) => mockState.studentDelete(...args),
}));
jest.mock('../../src/services/mail/account-mail', () => ({
  sendAccountCredentials: async (credentials) => {
    mockState.sentCredentials.push(credentials);
  },
}));
const { registerUserJobHandler } = require('../../src/services/jobs/user-job-handler');

let handleUserJob;
registerUserJobHandler((type, handler) => {
  assert.equal(type, 'users');
  handleUserJob = handler;
});

// Employee delete hits FK 547, falls back to deactivation, commits, and returns a success message mentioning history retention.
test('delete of an employee account with FK history falls back', async () => {
  Object.keys(mockState.calls).forEach((key) => {
    mockState.calls[key] = 0;
  });

  const result = await handleUserJob(
    { action: 'delete', npk: 'DLS-QA-TEACHER', role: 'teacher' },
    { ownerNpk: 'DLS-QA-ADMIN' }
  );

  assert.equal(mockState.calls.deletes, 1, 'the job first attempts permanent deletion');
  assert.equal(mockState.calls.deactivations, 1, 'a foreign-key history conflict triggers account deactivation');
  assert.equal(mockState.calls.commits, 1, 'the fallback status change commits');
  assert.match(result, /Penghapusan permanen dilewati karena akun memiliki riwayat/);
  assert.match(result, /dinonaktifkan dan riwayat tetap tersimpan/);
});

// Student delete with USER_HAS_HISTORY deactivates instead and reports the fallback in the result message.
test('delete of a Student account with course history falls back', async () => {
  let deactivationCount = 0;
  mockState.studentDelete = async () => {
    throw Object.assign(new Error('student account has history'), { code: 'USER_HAS_HISTORY' });
  };
  mockState.studentDeactivate = async (npk) => {
    assert.equal(npk, 'DLS-QA-STUDENT');
    deactivationCount += 1;
    return true;
  };
  try {
    const result = await handleUserJob(
      { action: 'delete', npk: 'DLS-QA-STUDENT', role: 'student' },
      { ownerNpk: 'DLS-QA-ADMIN' }
    );
    assert.equal(deactivationCount, 1);
    assert.match(result, /Penghapusan permanen dilewati karena akun memiliki riwayat/);
    assert.match(result, /akun Student dinonaktifkan dan riwayat tetap tersimpan/);
  } finally {
    mockState.studentDelete = async () => true;
    mockState.studentDeactivate = async () => true;
  }
});

// Employee password email stores a bcrypt hash in the DB and sends the plaintext password to the account email.
test('emailing employee account saves the new password hash and sends', async () => {
  mockState.employeePasswordHash = '';
  mockState.sentCredentials.length = 0;
  const password = ['Temporary', 'Access', '123!'].join('-');

  const result = await handleUserJob(
    { action: 'email', npk: 'DLS-QA-TEACHER', role: 'teacher', password },
    { ownerNpk: 'DLS-QA-ADMIN' }
  );

  assert.ok(mockState.employeePasswordHash.startsWith('$2'), 'database receives only a bcrypt hash');
  assert.equal(await bcrypt.compare(password, mockState.employeePasswordHash), true);
  assert.equal(mockState.sentCredentials[0].password, password);
  assert.equal(mockState.sentCredentials[0].to, 'qa@example.test');
  assert.match(result, /kata sandi baru terkirim ke email/);
});

// Student password email updates the hash via the student-auth service and sends credentials mail.
test('emailing Student account updates its hash and sends the actual', async () => {
  mockState.studentState = {
    fullname: 'QA Student',
    email: 'student@example.test',
    role: 'student',
    status: 'active',
    hasPassword: true,
  };
  let update = null;
  mockState.studentAccountUpdate = async (npk, data) => {
    update = { npk, ...data };
    return true;
  };
  mockState.sentCredentials.length = 0;
  const password = ['Temporary', 'Student', '123!'].join('-');
  try {
    const result = await handleUserJob(
      { action: 'email', npk: 'DLS-QA-STUDENT', role: 'student', password },
      { ownerNpk: 'DLS-QA-ADMIN' }
    );

    assert.equal(update.npk, 'DLS-QA-STUDENT');
    assert.ok(update.passwordHash.startsWith('$2'));
    assert.equal(await bcrypt.compare(password, update.passwordHash), true);
    assert.equal(mockState.sentCredentials[0].password, password);
    assert.equal(mockState.sentCredentials[0].to, 'student@example.test');
    assert.match(result, /kata sandi baru terkirim ke email/);
  } finally {
    mockState.studentState = null;
    mockState.studentAccountUpdate = async () => true;
  }
});
