// Security tests: SQL identifier quoting — backup dataset names must be allowlist-safe to prevent SQL injection.
const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
const { quoteBackupIdentifier } = require('../../src/constants/backup-datasets');

// Simple names are bracket-quoted; injection payloads, schema-qualified names, and leading digits throw.
test('backup SQL identifiers accept only simple allowlisted-style names', () => {
  assert.equal(quoteBackupIdentifier('course_materials'), '[course_materials]');
  assert.throws(() => quoteBackupIdentifier('courses]; DROP TABLE users;--'));
  assert.throws(() => quoteBackupIdentifier('dbo.courses'));
  assert.throws(() => quoteBackupIdentifier('1_courses'));
});
