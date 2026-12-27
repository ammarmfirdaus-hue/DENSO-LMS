// Security tests: opaque public route IDs — internal IDs must not be guessable, sequential, or tamperable.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
require('../helpers/security-test-helpers');
const { encodePublicId, decodePublicId } = require('../../src/services/public-route-id');

// The same entity encodes differently each time, decodes only for its own type, and tampered or plaintext IDs decode to null.
test('public route IDs are opaque, random per issuance, and edge cases', () => {
  const first = encodePublicId('course', 42);
  const second = encodePublicId('course', 42);
  assert.notEqual(first, second);
  assert.equal(decodePublicId('course', first), 42);
  assert.equal(decodePublicId('session', first), null);
  const parts = first.split('.');
  parts[1] = `${parts[1].slice(0, -1)}${parts[1].endsWith('A') ? 'B' : 'A'}`;
  assert.equal(decodePublicId('course', parts.join('.')), null);
  assert.equal(decodePublicId('course', '42'), null);
});
