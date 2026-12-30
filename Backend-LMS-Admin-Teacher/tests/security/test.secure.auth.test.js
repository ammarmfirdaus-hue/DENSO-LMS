// Security tests: JWT authentication boundary — only correctly signed tokens pass; invalid credentials yield 401.
const assert = require('node:assert/strict');
const { test } = require('@jest/globals');
const jwt = require('jsonwebtoken');
const { invokeMiddleware } = require('../helpers/security-test-helpers');
const env = require('../../src/config/env');
const { authenticate } = require('../../src/middleware/auth');

// Builds a minimal request exposing the given token via the Authorization header.
function bearer(token) {
  return { get: (name) => (name.toLowerCase() === 'authorization' ? `Bearer ${token}` : '') };
}

// Signs a token with the configured secret, issuer, audience, and HS256 algorithm.
function signedToken(overrides = {}, options = {}) {
  return jwt.sign({ sub: 'employee-17', role: 'admin', ...overrides }, env.JWT_SECRET, {
    algorithm: 'HS256',
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    expiresIn: '5m',
    ...options,
  });
}

// A request with no Authorization header never reaches the handler and gets 401 UNAUTHENTICATED.
test('protected API rejects requests without credentials', () => {
  const { res, nextCalled } = invokeMiddleware(authenticate, { get: () => '' });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.error.code, 'UNAUTHENTICATED');
});

// A token signed with the configured secret/issuer/audience passes and exposes its claims on req.user.
test('accepts a correctly signed token and attaches its claims', () => {
  const req = bearer(signedToken());
  const { res, nextCalled } = invokeMiddleware(authenticate, req);
  assert.equal(nextCalled, true);
  assert.equal(req.user.sub, 'employee-17');
  assert.equal(res.statusCode, 200);
});

// Each broken token variant (tampered claims, expired, wrong issuer/audience/signature, non-HS256, malformed) is rejected with 401 INVALID_TOKEN.
test('rejects tampered, expired, and edge cases', async () => {
  const valid = signedToken();
  const [header, , signature] = valid.split('.');
  const tampered = `${header}.${Buffer.from(JSON.stringify({ sub: 'attacker', role: 'admin' })).toString('base64url')}.${signature}`;
  const cases = [
    ['tampered claims', tampered],
    ['expired token', signedToken({}, { expiresIn: -1 })],
    ['wrong issuer', signedToken({}, { issuer: 'attacker.local' })],
    ['wrong audience', signedToken({}, { audience: 'other-app' })],
    [
      'wrong signature',
      jwt.sign({ sub: 'attacker', role: 'admin' }, 'attacker-secret', {
        algorithm: 'HS256',
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
        expiresIn: '5m',
      }),
    ],
    ['HS512 algorithm', signedToken({}, { algorithm: 'HS512' })],
    ['malformed token', `${header}..not-a-signature`],
  ];

  for (const [, token] of cases) {
    await (async () => {
      const { res, nextCalled } = invokeMiddleware(authenticate, bearer(token));
      assert.equal(nextCalled, false);
      assert.equal(res.statusCode, 401);
      assert.equal(res.body.error.code, 'INVALID_TOKEN');
    })();
  }
});

// A malformed percent-encoded SSO cookie yields 401 instead of an unhandled decode crash.
test('invalid encoded SSO cookie is rejected without crashing', () => {
  const req = { get: (name) => (name.toLowerCase() === 'cookie' ? 'dls_sso=%E0%A4%A' : '') };
  const { res, nextCalled } = invokeMiddleware(authenticate, req);
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});
