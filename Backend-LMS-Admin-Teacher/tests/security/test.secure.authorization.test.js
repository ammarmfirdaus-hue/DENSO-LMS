// Security tests: role-based authorization — only explicitly allowed roles pass; everyone else gets 403.
const assert = require('node:assert/strict');
const { test } = require('@jest/globals');
const { invokeMiddleware } = require('../helpers/security-test-helpers');
const { allowRoles } = require('../../src/middleware/auth');

// A user whose role is on the allowlist is let through to the handler.
test('allows only the explicitly permitted role', () => {
  const { res, nextCalled } = invokeMiddleware(allowRoles('admin', 'reviewer'), { user: { role: 'reviewer' } });
  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, 200);
});

// Unlisted roles, invented roles, and missing/empty user claims are all rejected with 403 FORBIDDEN.
test('rejects privilege escalation and missing identity claims', async () => {
  for (const [_name, user] of [
    ['teacher requesting admin-only access', { role: 'teacher' }],
    ['invented superuser role', { role: 'superadmin' }],
    ['missing user claim', undefined],
    ['empty role claim', { sub: 'employee-17' }]
  ]) {
    await (async () => {
      const { res, nextCalled } = invokeMiddleware(allowRoles('admin'), { user });
      assert.equal(nextCalled, false);
      assert.equal(res.statusCode, 403);
      assert.equal(res.body.error.code, 'FORBIDDEN');
    })();
  }
});
