const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pool, sql } = require('../config/database');
const { getStudentManagementPool } = require('./student-auth');
const { parseImageBuffer } = require('./forum-image');
const { convertImageBufferToWebP } = require('./image-converter');

const AVATAR_DIR = path.resolve(__dirname, '../../uploads/avatars');
const AVATAR_PREFIX = '/auth/avatars/';
const AVATAR_FILENAME_REGEX = /^[0-9a-f-]{36}\.(jpg|png|gif|webp)$/i;

/**
 * Mengubah public path avatar (/auth/avatars/<uuid>.webp) menjadi path file absolut yang aman.
 */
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

/**
 * Menyimpan foto profil WebP baru untuk akun student atau employee dan menghapus file lama jika ada.
 */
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

  const webp = await convertImageBufferToWebP(file.buffer, { quality: 85, maxEdge: 1024 });
  const rawExt = String(webp.extension || '.webp').trim();
  const normalizedExt = rawExt.startsWith('.') ? rawExt : `.${rawExt}`;
  await fs.mkdir(AVATAR_DIR, { recursive: true });
  const filename = `${crypto.randomUUID()}${normalizedExt}`;
  const savedPath = path.join(AVATAR_DIR, filename);
  await fs.writeFile(savedPath, webp.buffer, { flag: 'wx' });
  const avatarPath = `${AVATAR_PREFIX}${filename}`;

  try {
    let previousPath = null;
    if (isStudent) {
      const mPool = getStudentManagementPool();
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
      previousPath = rows[0].avatar_path || null;
      await mPool.execute(
        "UPDATE student_accounts SET avatar_path=?, updated_at=CURRENT_TIMESTAMP WHERE npk=? AND account_type='student'",
        [avatarPath, npk]
      );
    } else {
      const existing = await pool.request()
        .input('npk', sql.VarChar(50), npk)
        .query('SELECT avatar_path FROM dbo.employee_accounts WHERE employee_npk=@npk');
      if (!existing.recordset.length) {
        const error = new Error('Pengguna tidak ditemukan.');
        error.status = 404;
        error.code = 'USER_NOT_FOUND';
        throw error;
      }
      previousPath = existing.recordset[0].avatar_path || null;
      await pool.request()
        .input('npk', sql.VarChar(50), npk)
        .input('avatar', sql.NVarChar(500), avatarPath)
        .query('UPDATE dbo.employee_accounts SET avatar_path=@avatar, updated_at=SYSUTCDATETIME() WHERE employee_npk=@npk');
    }

    if (previousPath && previousPath !== avatarPath) {
      await unlinkAvatarIfLocal(previousPath);
    }
    return avatarPath;
  } catch (error) {
    await fs.unlink(savedPath).catch(() => {});
    throw error;
  }
}

/**
 * Menghapus foto profil akun student atau employee dari DB dan disk.
 */
async function deleteAccountAvatar({ npk, isStudent }) {
  let previousPath = null;
  if (isStudent) {
    const mPool = getStudentManagementPool();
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
    previousPath = rows[0].avatar_path || null;
    await mPool.execute(
      "UPDATE student_accounts SET avatar_path=NULL, updated_at=CURRENT_TIMESTAMP WHERE npk=? AND account_type='student'",
      [npk]
    );
  } else {
    const existing = await pool.request()
      .input('npk', sql.VarChar(50), npk)
      .query('SELECT avatar_path FROM dbo.employee_accounts WHERE employee_npk=@npk');
    if (!existing.recordset.length) {
      const error = new Error('Pengguna tidak ditemukan.');
      error.status = 404;
      error.code = 'USER_NOT_FOUND';
      throw error;
    }
    previousPath = existing.recordset[0].avatar_path || null;
    await pool.request()
      .input('npk', sql.VarChar(50), npk)
      .query('UPDATE dbo.employee_accounts SET avatar_path=NULL, updated_at=SYSUTCDATETIME() WHERE employee_npk=@npk');
  }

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
  deleteAccountAvatar
};

