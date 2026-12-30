#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });
const {
  encryptBufferAes256Gcm,
  decryptBufferAes256Gcm,
  computeSha256Hex,
  uploadEncryptedBackupToOffsite,
  downloadLatestBackupFromOffsite,
  pruneExpiredBackups,
} = require('../src/services/security/db-backup-crypto');

async function main() {
  const [cmd, arg1, arg2] = process.argv.slice(2);
  const passphrase = process.env.BACKUP_ENCRYPTION_KEY || process.env.JWT_SECRET || '';

  if (cmd === 'encrypt-file') {
    const plain = await fs.promises.readFile(arg1);
    const enc = encryptBufferAes256Gcm(plain, passphrase);
    const sha256 = computeSha256Hex(enc);
    await fs.promises.mkdir(path.dirname(arg2), { recursive: true });
    await fs.promises.writeFile(arg2, enc, { mode: 0o600 });
    await fs.promises.writeFile(`${arg2}.sha256`, `${sha256}  ${path.basename(arg2)}\n`, { mode: 0o600 });
    console.log(JSON.stringify({ encrypted: arg2, sha256, bytes: enc.length }));
    return;
  }

  if (cmd === 'decrypt-file') {
    const enc = await fs.promises.readFile(arg1);
    const shaPath = `${arg1}.sha256`;
    if (fs.existsSync(shaPath)) {
      const expected = String(await fs.promises.readFile(shaPath, 'utf8'))
        .trim()
        .split(/\s+/)[0];
      const actual = computeSha256Hex(enc);
      if (expected && actual !== expected) {
        throw new Error(`Checksum SHA-256 tidak cocok untuk ${arg1}`);
      }
    }
    const plain = decryptBufferAes256Gcm(enc, passphrase);
    await fs.promises.mkdir(path.dirname(arg2), { recursive: true });
    await fs.promises.writeFile(arg2, plain, { mode: 0o600 });
    console.log(JSON.stringify({ decrypted: arg2, bytes: plain.length }));
    return;
  }

  if (cmd === 'upload') {
    const out = await uploadEncryptedBackupToOffsite({ dbType: arg2 || 'db', filePath: arg1 });
    console.log(JSON.stringify(out));
    return;
  }

  if (cmd === 'fetch-latest') {
    const out = await downloadLatestBackupFromOffsite(arg1, arg2);
    console.log(JSON.stringify(out));
    return;
  }

  if (cmd === 'prune') {
    const deleted = await pruneExpiredBackups(arg1, Number(arg2 || 30));
    console.log(JSON.stringify({ pruned: deleted }));
    return;
  }

  throw new Error('Usage: offsite-backup.js <encrypt-file|decrypt-file|upload|fetch-latest|prune> ...');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
