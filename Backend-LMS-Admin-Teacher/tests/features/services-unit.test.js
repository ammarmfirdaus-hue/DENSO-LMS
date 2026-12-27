require('../helpers/security-test-helpers');
const assert = require('node:assert/strict');
const { test, afterAll, beforeAll } = require('@jest/globals');
const { normalizeApiBase } = require('../../src/services/system-settings');
const {
  canSendToRoles,
  canSendToMembers,
  audienceLabel,
  emailBatches
} = require('../../src/services/notification-rules');

// Verifies normalizeApiBase trims trailing slashes and appends /api/v1 once.
test('normalizeApiBase trims trailing slashes and appends /api/v1 once', () => {
  assert.equal(normalizeApiBase('http://127.0.0.1:3001///'), 'http://127.0.0.1:3001/api/v1');
  assert.equal(normalizeApiBase('https://lms.example.com/api/v1///'), 'https://lms.example.com/api/v1');
  assert.throws(() => normalizeApiBase('ftp://127.0.0.1:21/api'), /HTTP\(S\)/);
  assert.throws(() => normalizeApiBase('https://user:pass@lms.example.com'), /kredensial/);
  assert.throws(() => normalizeApiBase('https://lms.example.com?foo=bar'), /query/);
});

// Verifies notification audience rules isolate teacher scope and deduplicate.
test('notification audience rules isolate teacher scope and deduplicate', () => {
  assert.equal(canSendToRoles('admin', ['admin', 'teacher', 'student']), true);
  assert.equal(canSendToRoles('teacher', ['student']), true);
  assert.equal(canSendToRoles('teacher', ['admin']), false);
  assert.equal(canSendToRoles('admin', []), false);

  assert.equal(canSendToMembers('admin', [{ npk: '1', role: 'admin' }]), true);
  assert.equal(canSendToMembers('teacher', [{ npk: '4', role: 'student' }]), true);
  assert.equal(canSendToMembers('teacher', [{ npk: '1', role: 'admin' }]), false);
  assert.equal(canSendToMembers('teacher', []), false);

  assert.equal(audienceLabel('student'), 'Student');
  assert.equal(audienceLabel('teacher'), 'Teacher');
  assert.equal(audienceLabel('admin'), 'Admin');

  const out = emailBatches([
    { email: 'Alice@Example.com' },
    { email: 'alice@example.com' },
    { email: 'not-an-email' },
    { email: 'bob@example.co.id' },
    { email: '' }
  ]);
  assert.deepEqual(out.map(x => x.email), ['alice@example.com', 'bob@example.co.id']);
});
