const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pool, sql } = require('../../config/database');
const studentAuth = require('../student-auth');
const { parseImageBuffer } = require('./forum-image');
const { convertImageBufferToWebP } = require('./image-converter');
const { scanBufferForMalware } = require('../security/malware-scan');

const AVATAR_DIR = path.resolve(__dirname, '../../../uploads/avatars');
const AVATAR_PREFIX = '/auth/avatars/';
const AVATAR_FILENAME_REGEX = /^[0-9a-f-]{36}\.(jpg|png|gif|webp)$/i;

// Resolves a public avatar path (/auth/avatars/<uuid>.<ext>) to a safe absolute path inside AVATAR_DIR.
function resolveAvatarFilePath(publicPath) {
  if (typeof publicPath !== 'string' || !publicPath.startsWith(AVATAR_PREFIX)) return null;
  const filename = publicPath.slice(AVATAR_PREFIX.length);
  if (!AVATAR_FILENAME_REGEX.test(filename)) return null;
  const resolved = path.resolve(AVATAR_DIR, filename);
  return resolved.startsWith(`${AVATAR_DIR}${path.sep}`) ? resolved : null;
}

async function unlinkAvatarIfLocal(publicPath) {
  const filePath = resolveAvatarFilePath(publicPath);
  if (!filePath) return;
  await fs.unlink(filePath).catch(() => {});
}

// Replaces avatar_path in student (MySQL) or employee (SQL Server) DB and returns the previous path.
async function replaceAvatarPathInDb({ npk, isStudent, newPath }) {
  if (isStudent) {
    const mPool = studentAuth.getStudentManagementPool();
    if (!mPool) {
      const error = new Error('Layanan database Student belum dikonfigurasi.');
      error.status = 503;
      throw error;
    }
    const [rows] = await mPool.execute(
      "SELECT avatar_path FROM student_accounts WHERE npk=? AND account_type='student' LIMIT 1",
      [npk]
    );
    if (!rows.length) {
      const error = new Error('Pengguna Student tidak ditemukan.');
      error.status = 404;
      error.code = 'USER_NOT_FOUND';
      throw error;
    }
    await mPool.execute(
      "UPDATE student_accounts SET avatar_path=?, updated_at=CURRENT_TIMESTAMP WHERE npk=? AND account_type='student'",
      [newPath, npk]
    );
    return rows[0].avatar_path || null;
  }

  const existing = await pool
    .request()
    .input('npk', sql.VarChar(50), npk)
    .query('SELECT avatar_path FROM dbo.employee_accounts WHERE employee_npk=@npk');
  if (!existing.recordset.length) {
    const error = new Error('Pengguna tidak ditemukan.');
    error.status = 404;
    error.code = 'USER_NOT_FOUND';
    throw error;
  }
  await pool
    .request()
    .input('npk', sql.VarChar(50), npk)
    .input('avatar', sql.NVarChar(500), newPath)
    .query('UPDATE dbo.employee_accounts SET avatar_path=@avatar, updated_at=SYSUTCDATETIME() WHERE employee_npk=@npk');
  return existing.recordset[0].avatar_path || null;
}

// Converts and stores a new WebP avatar for a student or employee account, removing the old file on success.
// Rolls back the newly written file if the DB lookup or update fails.
async function saveAccountAvatar({ npk, isStudent, file }) {
  if (!file) {
    const error = new Error('Pilih file foto profil terlebih dahulu.');
    error.status = 400;
    error.code = 'INVALID_INPUT';
    throw error;
  }

  const parsed = parseImageBuffer(file.mimetype, file.buffer);
  if (!parsed) {
    const error = new Error('Format foto harus JPG, PNG, GIF, atau WebP.');
    error.status = 415;
    error.code = 'INVALID_IMAGE';
    throw error;
  }
  const scanResult = await scanBufferForMalware(file.buffer);
  if (!scanResult.clean) {
    const error = new Error('File ditolak oleh pemindai keamanan.');
    error.status = 422;
    error.code = 'MALWARE_DETECTED';
    throw error;
  }

  const webp = await convertImageBufferToWebP(file.buffer, { quality: 85, maxEdge: 1024 });
  const rawExt = String(webp.extension || '.webp').trim();
  const normalizedExt = rawExt.startsWith('.') ? rawExt : `.${rawExt}`;
  await fs.mkdir(AVATAR_DIR, { recursive: true });
  const filename = `${crypto.randomUUID()}${normalizedExt}`;
  const savedPath = path.join(AVATAR_DIR, filename);
  await fs.writeFile(savedPath, webp.buffer, { flag: 'wx' });
  const avatarPath = `${AVATAR_PREFIX}${filename}`;

  try {
    const previousPath = await replaceAvatarPathInDb({ npk, isStudent, newPath: avatarPath });
    if (previousPath && previousPath !== avatarPath) {
      await unlinkAvatarIfLocal(previousPath);
    }
    return avatarPath;
  } catch (error) {
    await fs.unlink(savedPath).catch(() => {});
    throw error;
  }
}

// Clears the avatar path in the student or employee DB and deletes the previous local file if present.
async function deleteAccountAvatar({ npk, isStudent }) {
  const previousPath = await replaceAvatarPathInDb({ npk, isStudent, newPath: null });
  if (previousPath) {
    await unlinkAvatarIfLocal(previousPath);
  }
}

module.exports = {
  AVATAR_DIR,
  AVATAR_PREFIX,
  AVATAR_FILENAME_REGEX,
  resolveAvatarFilePath,
  saveAccountAvatar,
  deleteAccountAvatar,
};
