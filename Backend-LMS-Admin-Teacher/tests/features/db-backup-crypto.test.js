const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const env = require('../../src/config/env');
const backupCrypto = require('../../src/services/security/db-backup-crypto');

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
  delete env.S3_ENDPOINT;
  delete env.S3_BUCKET;
  delete env.S3_ACCESS_KEY;
  delete env.S3_SECRET_KEY;
});

describe('db-backup-crypto service', () => {
  const pass = 'StrongBackupKey#2026';

  test('encrypts and decrypts payloads with AES-256-GCM and rejects wrong key or tampering', () => {
    const plain = Buffer.from('CREATE TABLE test (id INT PRIMARY KEY); -- DENSO LMS');
    const envelope = backupCrypto.encryptBufferAes256Gcm(plain, pass);
    expect(envelope.subarray(0, 7).toString('ascii')).toBe('DLSBAK1');

    const restored = backupCrypto.decryptBufferAes256Gcm(envelope, pass);
    expect(restored.equals(plain)).toBe(true);

    expect(() => backupCrypto.decryptBufferAes256Gcm(envelope, 'WrongPassphrase123')).toThrow();
    const tampered = Buffer.from(envelope);
    tampered[tampered.length - 1] ^= 0xff;
    expect(() => backupCrypto.decryptBufferAes256Gcm(tampered, pass)).toThrow();
    expect(() => backupCrypto.encryptBufferAes256Gcm(plain, 'short')).toThrow();
    expect(() => backupCrypto.encryptBufferAes256Gcm('not-buffer', pass)).toThrow();
  });

  test('builds offsite keys, uploads to mocked S3, downloads latest and verifies SHA-256', async () => {
    const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'dls-bak-'));
    try {
      const encPath = path.join(tmpDir, 'dls_admin-20261228.bak.gz.enc');
      const plain = Buffer.from('backup binary sample payload');
      const enc = backupCrypto.encryptBufferAes256Gcm(plain, pass);
      const sha = backupCrypto.computeSha256Hex(enc);
      await fs.promises.writeFile(encPath, enc);

      const date = new Date('2026-12-28T02:00:00Z');
      expect(backupCrypto.buildOffsiteObjectKey('sqlserver', 'a.enc', date)).toBe('backups/sqlserver/2026/12/a.enc');

      // Local-only mode when S3 is unconfigured
      const localRes = await backupCrypto.uploadEncryptedBackupToOffsite({
        dbType: 'sqlserver',
        filePath: encPath,
        date,
      });
      expect(localRes.uploaded).toBe(false);
      expect(localRes.mode).toBe('local-only');
      expect(
        (await backupCrypto.downloadLatestBackupFromOffsite('sqlserver', path.join(tmpDir, 'dl.enc'))).downloaded
      ).toBe(false);

      // Enable S3 mock
      env.S3_ENDPOINT = 'https://r2.example.test';
      env.S3_BUCKET = 'denso-backups';
      env.S3_ACCESS_KEY = 'ak';
      env.S3_SECRET_KEY = 'sk';

      const putCalls = [];
      global.fetch = jest.fn(async (url, opts = {}) => {
        if (opts.method === 'PUT') {
          putCalls.push(String(url));
          return { ok: true, status: 200 };
        }
        if (String(url).includes('latest.json')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ objectKey: localRes.objectKey, sha256: sha }),
          };
        }
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => enc,
        };
      });

      const s3Up = await backupCrypto.uploadEncryptedBackupToOffsite({
        dbType: 'sqlserver',
        filePath: encPath,
        sha256Hex: sha,
        date,
      });
      expect(s3Up.uploaded).toBe(true);
      expect(putCalls).toHaveLength(3);

      const outDl = path.join(tmpDir, 'fetched.enc');
      const s3Dl = await backupCrypto.downloadLatestBackupFromOffsite('sqlserver', outDl);
      expect(s3Dl.downloaded).toBe(true);
      expect(fs.existsSync(`${outDl}.sha256`)).toBe(true);
    } finally {
      await fs.promises.rm(tmpDir, { recursive: true, force: true });
    }
  });

  test('prunes expired backup artifacts cleanly without touching fresh files', async () => {
    const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'dls-prune-'));
    try {
      const oldFile = path.join(tmpDir, 'old.enc');
      const freshFile = path.join(tmpDir, 'fresh.enc');
      await fs.promises.writeFile(oldFile, 'old');
      await fs.promises.writeFile(freshFile, 'fresh');

      const oldTime = new Date(Date.now() - 45 * 86_400_000);
      await fs.promises.utimes(oldFile, oldTime, oldTime);

      const deleted = await backupCrypto.pruneExpiredBackups(tmpDir, 30);
      expect(deleted).toBe(1);
      expect(fs.existsSync(oldFile)).toBe(false);
      expect(fs.existsSync(freshFile)).toBe(true);
    } finally {
      await fs.promises.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
