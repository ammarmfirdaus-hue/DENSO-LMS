// Security tests: upload validation — content signatures decide the file type; storage location is server-controlled.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('@jest/globals');
require('../helpers/security-test-helpers');
const { hasExpectedFileSignature, uploadDirectory } = require('../../src/middleware/material-upload');

// Creates a temp directory, runs fn with a file maker, then removes the directory.
async function withTempFiles(fn) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dls-security-'));
  const make = async (name, content) => {
    const filePath = path.join(directory, name);
    await fs.writeFile(filePath, content);
    return filePath;
  };
  try {
    return await fn(make);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

// Files are accepted only when their magic bytes match the expected extension, regardless of filename.
test('checks uploaded content signatures instead of trusting', async () => {
  await withTempFiles(async (make) => {
    const validPdf = await make('material.pdf', Buffer.from('%PDF-1.7\n'));
    const validPng = await make('material.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const htmlDisguisedAsPdf = await make('invoice.pdf', Buffer.from('<script>alert(1)</script>'));
    const emptyFile = await make('empty.pdf', Buffer.alloc(0));

    assert.equal(await hasExpectedFileSignature(validPdf, '.pdf'), true);
    assert.equal(await hasExpectedFileSignature(validPng, '.png'), true);
    assert.equal(await hasExpectedFileSignature(htmlDisguisedAsPdf, '.pdf'), false);
    assert.equal(await hasExpectedFileSignature(emptyFile, '.pdf'), false);
    assert.equal(await hasExpectedFileSignature(validPdf, '.php'), false);
  });
});

// The upload directory is an absolute path ending in uploads/materials, keeping storage server-side.
test('material uploads resolve to the configured server-side storage', () => {
  assert.equal(path.isAbsolute(uploadDirectory), true);
  assert.match(uploadDirectory, /uploads[\\/]materials$/);
});
