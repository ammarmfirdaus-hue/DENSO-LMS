// Encrypts/decrypts backup payloads with AES-256-GCM and signs S3/MinIO URLs.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { isObjectStorageEnabled, putObjectBuffer, signS3PresignedUrl } = require('../media/object-storage');

const ENVELOPE_MAGIC = Buffer.from('DLSBAK1', 'ascii');
const SALT_LEN = 16;
const IV_LEN = 12;
const TAG_LEN = 16;
const HEADER_LEN = ENVELOPE_MAGIC.length + SALT_LEN + IV_LEN + TAG_LEN;

function deriveEncryptionKey(passphrase, salt) {
  const secret = String(passphrase || '');
  if (secret.length < 12) {
    throw new Error('BACKUP_ENCRYPTION_KEY minimal 12 karakter untuk enkripsi AES-256-GCM.');
  }
  return crypto.scryptSync(secret, salt, 32);
}

function encryptBufferAes256Gcm(plainBuffer, passphrase) {
  if (!Buffer.isBuffer(plainBuffer)) {
    throw new TypeError('Payload backup harus berupa Buffer.');
  }
  const salt = crypto.randomBytes(SALT_LEN);
  const iv = crypto.randomBytes(IV_LEN);
  const key = deriveEncryptionKey(passphrase, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(ENVELOPE_MAGIC);
  const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([ENVELOPE_MAGIC, salt, iv, authTag, encrypted]);
}

function decryptBufferAes256Gcm(envelopeBuffer, passphrase) {
  if (!Buffer.isBuffer(envelopeBuffer) || envelopeBuffer.length < HEADER_LEN) {
    throw new Error('Format file backup terenkripsi tidak valid.');
  }
  if (!envelopeBuffer.subarray(0, ENVELOPE_MAGIC.length).equals(ENVELOPE_MAGIC)) {
    throw new Error('Header file backup terenkripsi tidak dikenali.');
  }
  const saltStart = ENVELOPE_MAGIC.length;
  const ivStart = saltStart + SALT_LEN;
  const tagStart = ivStart + IV_LEN;
  const dataStart = tagStart + TAG_LEN;

  const salt = envelopeBuffer.subarray(saltStart, ivStart);
  const iv = envelopeBuffer.subarray(ivStart, tagStart);
  const authTag = envelopeBuffer.subarray(tagStart, dataStart);
  const ciphertext = envelopeBuffer.subarray(dataStart);

  const key = deriveEncryptionKey(passphrase, salt);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(ENVELOPE_MAGIC);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function computeSha256Hex(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function buildOffsiteObjectKey(dbType, fileName, date = new Date()) {
  const safeType =
    String(dbType || 'misc')
      .replaceAll(/[^a-z0-9_-]/gi, '')
      .toLowerCase() || 'misc';
  const safeName = path.basename(String(fileName || 'backup.enc')).replaceAll(/[^a-zA-Z0-9._-]/g, '_');
  const yyyy = String(date.getUTCFullYear());
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `backups/${safeType}/${yyyy}/${mm}/${safeName}`;
}

async function uploadEncryptedBackupToOffsite({ dbType, filePath, sha256Hex, date = new Date() }) {
  const fileName = path.basename(filePath);
  const objectKey = buildOffsiteObjectKey(dbType, fileName, date);
  if (!isObjectStorageEnabled()) {
    return { uploaded: false, mode: 'local-only', objectKey };
  }
  const data = await fs.promises.readFile(filePath);
  const actualHash = sha256Hex || computeSha256Hex(data);
  await putObjectBuffer(objectKey, data, 'application/octet-stream');
  await putObjectBuffer(`${objectKey}.sha256`, Buffer.from(`${actualHash}  ${fileName}\n`, 'utf8'), 'text/plain');
  const manifest = JSON.stringify(
    { dbType, fileName, objectKey, sha256: actualHash, uploadedAt: date.toISOString() },
    null,
    2
  );
  await putObjectBuffer(
    `backups/${String(dbType).toLowerCase()}/latest.json`,
    Buffer.from(manifest, 'utf8'),
    'application/json'
  );
  return { uploaded: true, mode: 's3', objectKey, sha256: actualHash };
}

async function downloadLatestBackupFromOffsite(dbType, outFilePath) {
  if (!isObjectStorageEnabled()) {
    return { downloaded: false, mode: 'local-only' };
  }
  const safeType = String(dbType || 'misc')
    .replaceAll(/[^a-z0-9_-]/gi, '')
    .toLowerCase();
  const latestUrl = signS3PresignedUrl({ method: 'GET', key: `backups/${safeType}/latest.json`, expiresSeconds: 300 });
  const latestRes = await fetch(latestUrl);
  if (!latestRes.ok) {
    throw new Error(`Manifest backup offsite (${safeType}) tidak ditemukan (${latestRes.status}).`);
  }
  const manifest = await latestRes.json();
  const dataUrl = signS3PresignedUrl({ method: 'GET', key: manifest.objectKey, expiresSeconds: 600 });
  const binRes = await fetch(dataUrl);
  if (!binRes.ok) {
    throw new Error(`Gagal mengunduh arsip backup offsite (${binRes.status}).`);
  }
  const buf = Buffer.from(await binRes.arrayBuffer());
  const actualHash = computeSha256Hex(buf);
  if (manifest.sha256 && actualHash !== manifest.sha256) {
    throw new Error('Checksum SHA-256 arsip backup offsite tidak cocok.');
  }
  await fs.promises.mkdir(path.dirname(outFilePath), { recursive: true });
  await fs.promises.writeFile(outFilePath, buf);
  await fs.promises.writeFile(`${outFilePath}.sha256`, `${actualHash}  ${path.basename(outFilePath)}\n`);
  return { downloaded: true, mode: 's3', objectKey: manifest.objectKey, sha256: actualHash };
}

async function pruneExpiredBackups(dirPath, retentionDays = 30, nowMs = Date.now()) {
  const days = Math.max(1, Number(retentionDays) || 30);
  const cutoffMs = nowMs - days * 86_400_000;
  if (!fs.existsSync(dirPath)) return 0;
  const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  const candidates = entries
    .filter((ent) => ent.isFile() && /\.(enc|sha256|bak|gz)$/i.test(ent.name))
    .map((ent) => path.join(dirPath, ent.name));
  const stats = await Promise.all(candidates.map(async (full) => ({ full, stat: await fs.promises.stat(full) })));
  const oldFiles = stats.filter((item) => item.stat.mtimeMs < cutoffMs).map((item) => item.full);
  await Promise.all(oldFiles.map((f) => fs.promises.unlink(f)));
  return oldFiles.length;
}

module.exports = {
  ENVELOPE_MAGIC,
  encryptBufferAes256Gcm,
  decryptBufferAes256Gcm,
  computeSha256Hex,
  buildOffsiteObjectKey,
  uploadEncryptedBackupToOffsite,
  downloadLatestBackupFromOffsite,
  pruneExpiredBackups,
};
