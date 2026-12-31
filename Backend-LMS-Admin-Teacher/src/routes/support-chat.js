const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const express = require('express');
const { z } = require('zod');
const { sql, pool } = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { createImageUpload } = require('../middleware/forum-upload');
const { uploadLimiter } = require('../middleware/rate-limit');
const { getStudentIdentity } = require('../services/student-auth');
const { parseForumImageBuffer } = require('../services/media/forum-image');
const { convertImageBufferToWebP } = require('../services/media/image-converter');
const { scanBufferForMalware } = require('../services/security/malware-scan');
const { sendImmutableMediaFile } = require('../services/media/static-media');
const { supportChatEvents, publishSupportChatEvent } = require('../services/events/support-chat-events');

const router = express.Router();
router.use(authenticate);

const CHAT_UPLOAD_DIR = path.resolve(__dirname, '../../uploads/support-chat');
const CHAT_ATTACHMENT_PREFIX = '/support-chat/attachments/';
const CHAT_ATTACHMENT_REGEX = /^[0-9a-f-]{36}\.(jpg|png|gif|webp)$/i;
const chatImageUpload = createImageUpload({
  errorMessage: 'Lampiran chat hanya menerima gambar JPG, PNG, GIF, atau WebP (maks. 5 MB).',
  fields: 4,
  parts: 6,
  fieldSize: 8000,
});

const activeChatStreams = new Map();
const PRESENCE_TTL_SECONDS = 45;
const PRESENCE_CACHE_MS = 5000;
let presenceCache = { expiresAt: 0, data: { online: false, online_count: 0, admins: [] } };

const messageBodySchema = z.object({
  student_id: z.coerce.number().int().positive().optional(),
  message_text: z.string().trim().max(1000, 'Pesan maksimal 1000 karakter.').optional().default(''),
});

function parseOptionalChatUpload(req, res, next) {
  const ct = String(req.headers['content-type'] || '');
  if (!ct.toLowerCase().includes('multipart/form-data')) return next();
  return uploadLimiter(req, res, (limitErr) => {
    if (limitErr) return next(limitErr);
    return chatImageUpload.single('image')(req, res, next);
  });
}

async function storeSupportChatImage(file) {
  if (!file) return null;
  const parsed = parseForumImageBuffer(file.mimetype, file.buffer);
  if (!parsed) {
    const err = new Error('Format gambar lampiran tidak valid. Gunakan JPG, PNG, GIF, atau WebP.');
    err.status = 415;
    throw err;
  }
  const scan = await scanBufferForMalware(file.buffer);
  if (!scan.clean) {
    const err = new Error(`Gambar ditolak oleh pemindai keamanan (${scan.virus}).`);
    err.status = 422;
    throw err;
  }
  const webp = await convertImageBufferToWebP(file.buffer, { quality: 85, maxEdge: 1920 });
  const filename = `${crypto.randomUUID()}${webp.extension}`;
  await fs.mkdir(CHAT_UPLOAD_DIR, { recursive: true });
  await fs.writeFile(path.join(CHAT_UPLOAD_DIR, filename), webp.buffer, { flag: 'wx', mode: 0o640 });
  return `${CHAT_ATTACHMENT_PREFIX}${filename}`;
}

async function removeChatAttachmentFile(publicPath) {
  if (typeof publicPath !== 'string' || !publicPath.startsWith(CHAT_ATTACHMENT_PREFIX)) return;
  const filename = publicPath.slice(CHAT_ATTACHMENT_PREFIX.length);
  if (!CHAT_ATTACHMENT_REGEX.test(filename)) return;
  await fs.unlink(path.join(CHAT_UPLOAD_DIR, filename)).catch(() => {});
}

function roleOf(req) {
  return String(req.user?.role || '').toLowerCase();
}

function isAdmin(req) {
  return roleOf(req) === 'admin';
}

function isStudent(req) {
  return roleOf(req) === 'student' && Number(req.user?.student_id) > 0;
}

const { createTrustedOriginGuard } = require('../middleware/trusted-origin');

const trustedWriteOrigin = createTrustedOriginGuard('Permintaan chat ditolak.');

// Strip ASCII control characters from chat text and trim to 1,000 chars.
function sanitizeMessageText(raw) {
  let cleaned = '';
  for (const ch of String(raw || '')) {
    const code = ch.codePointAt(0);
    if ((code <= 0x1f && code !== 0x09 && code !== 0x0a && code !== 0x0d) || code === 0x7f) continue;
    cleaned += ch;
  }
  return cleaned.trim().slice(0, 1000);
}

// Returns admins seen within PRESENCE_TTL_SECONDS, cached for 5s to keep polling/ready events cheap.
async function getAdminPresence(forceFresh = false) {
  const now = Date.now();
  if (!forceFresh && presenceCache.expiresAt > now) {
    return presenceCache.data;
  }
  const result = await pool.request().input('ttl', sql.Int, PRESENCE_TTL_SECONDS).query(`
      SELECT admin_npk, admin_name, last_seen_at
      FROM dbo.support_admin_presence
      WHERE last_seen_at >= DATEADD(SECOND, -@ttl, SYSUTCDATETIME())
      ORDER BY last_seen_at DESC
    `);
  const admins = result.recordset.map((row) => ({
    npk: row.admin_npk,
    name: row.admin_name,
    last_seen_at: row.last_seen_at,
  }));
  const data = {
    online: admins.length > 0,
    online_count: admins.length,
    admins,
  };
  presenceCache = { expiresAt: now + PRESENCE_CACHE_MS, data };
  return data;
}

router.get('/presence', async (_req, res, next) => {
  try {
    const presence = await getAdminPresence(false);
    return res.json({ data: presence });
  } catch (err) {
    return next(err);
  }
});

// Updates the acting admin's heartbeat timestamp and broadcasts presence changes when online state flips.
router.post('/heartbeat', trustedWriteOrigin, async (req, res, next) => {
  try {
    if (!isAdmin(req)) {
      return res
        .status(403)
        .json({ error: { code: 'FORBIDDEN', message: 'Hanya admin yang dapat mengirim status online.' } });
    }
    const adminNpk = String(req.user.sub || '').trim();
    const adminName = String(req.user.name || req.user.sub || 'Admin LMS')
      .trim()
      .slice(0, 120);
    const prevOnline = presenceCache.data?.online;

    await pool.request().input('npk', sql.VarChar(50), adminNpk).input('name', sql.NVarChar(120), adminName).query(`
        MERGE dbo.support_admin_presence AS target
        USING (SELECT @npk AS admin_npk) AS src
        ON target.admin_npk = src.admin_npk
        WHEN MATCHED THEN
          UPDATE SET admin_name = @name, last_seen_at = SYSUTCDATETIME()
        WHEN NOT MATCHED THEN
          INSERT (admin_npk, admin_name, last_seen_at) VALUES (@npk, @name, SYSUTCDATETIME());
      `);

    const presence = await getAdminPresence(true);
    if (prevOnline !== presence.online) {
      publishSupportChatEvent({ type: 'presence', presence });
    }
    return res.json({ data: presence });
  } catch (err) {
    return next(err);
  }
});

// Lists one summary row per student conversation with unread count, ordered by unread then recency.
router.get('/conversations', async (req, res, next) => {
  try {
    if (!isAdmin(req)) {
      return res
        .status(403)
        .json({ error: { code: 'FORBIDDEN', message: 'Hanya admin yang dapat melihat daftar percakapan.' } });
    }
    const result = await pool.request().query(`
      WITH latest AS (
        SELECT
          student_id,
          student_npk,
          student_name,
          CASE WHEN LEN(LTRIM(RTRIM(ISNULL(message_text, '')))) > 0 THEN message_text ELSE N'[Lampiran gambar]' END AS message_text,
          sender_role,
          created_at,
          ROW_NUMBER() OVER (PARTITION BY student_id ORDER BY message_id DESC) AS rn
        FROM dbo.support_chat_messages
      ),
      unread AS (
        SELECT student_id, COUNT(*) AS unread_count
        FROM dbo.support_chat_messages
        WHERE sender_role = 'student' AND is_read = 0
        GROUP BY student_id
      )
      SELECT
        l.student_id,
        l.student_npk,
        l.student_name,
        l.message_text AS last_message,
        l.sender_role AS last_sender_role,
        l.created_at AS last_message_at,
        ISNULL(u.unread_count, 0) AS unread_count
      FROM latest l
      LEFT JOIN unread u ON u.student_id = l.student_id
      WHERE l.rn = 1
      ORDER BY ISNULL(u.unread_count, 0) DESC, l.created_at DESC
    `);
    return res.json({ data: result.recordset });
  } catch (err) {
    return next(err);
  }
});

async function fetchSupportChatMessages(targetStudentId, { afterId, beforeId, limit }) {
  if (afterId > 0) {
    const result = await pool
      .request()
      .input('student_id', sql.BigInt, targetStudentId)
      .input('after_id', sql.BigInt, afterId)
      .input('limit', sql.Int, limit).query(`
        SELECT TOP (@limit)
          message_id, student_id, student_npk, student_name,
          sender_role, sender_npk, sender_name, message_text, attachment_path, is_read, created_at
        FROM dbo.support_chat_messages
        WHERE student_id = @student_id AND message_id > @after_id
        ORDER BY message_id ASC
      `);
    return { rows: result.recordset || [], hasMore: false };
  }
  const req = pool
    .request()
    .input('student_id', sql.BigInt, targetStudentId)
    .input('limitPlusOne', sql.Int, limit + 1);
  if (beforeId > 0) req.input('before_id', sql.BigInt, beforeId);
  const whereClause =
    beforeId > 0 ? 'WHERE student_id = @student_id AND message_id < @before_id' : 'WHERE student_id = @student_id';
  const result = await req.query(`
    SELECT TOP (@limitPlusOne)
      message_id, student_id, student_npk, student_name,
      sender_role, sender_npk, sender_name, message_text, attachment_path, is_read, created_at
    FROM dbo.support_chat_messages
    ${whereClause}
    ORDER BY message_id DESC
  `);
  const fetched = result.recordset || [];
  return { rows: fetched.slice(0, limit).reverse(), hasMore: fetched.length > limit };
}

router.get('/messages', async (req, res, next) => {
  try {
    let targetStudentId = 0;
    if (isStudent(req)) {
      targetStudentId = Number(req.user.student_id);
      if (req.query.student_id && Number(req.query.student_id) !== targetStudentId) {
        return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Akses percakapan ditolak.' } });
      }
    } else if (isAdmin(req)) {
      targetStudentId = Number(req.query.student_id || 0);
      if (!Number.isInteger(targetStudentId) || targetStudentId <= 0) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'student_id wajib valid.' } });
      }
    } else {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Akses chat ditolak.' } });
    }

    const afterId = Math.max(0, Number(req.query.after_id || 0) || 0);
    const beforeId = Math.max(0, Number(req.query.before_id || 0) || 0);
    const limit = Math.min(500, Math.max(1, Number(req.query.limit || 50) || 50));

    const { rows, hasMore } = await fetchSupportChatMessages(targetStudentId, { afterId, beforeId, limit });

    if (String(req.query.mark_read || '') === '1' && beforeId === 0) {
      const incomingRole = isAdmin(req) ? 'student' : 'admin';
      await pool
        .request()
        .input('student_id', sql.BigInt, targetStudentId)
        .input('incoming_role', sql.VarChar(20), incomingRole).query(`
          UPDATE dbo.support_chat_messages
          SET is_read = 1
          WHERE student_id = @student_id AND sender_role = @incoming_role AND is_read = 0
        `);
    }

    const presence = await getAdminPresence(false);
    return res.json({ data: rows, hasMore, presence });
  } catch (err) {
    return next(err);
  }
});

router.get('/attachments/:filename', async (req, res, next) => {
  const filename = z.string().regex(CHAT_ATTACHMENT_REGEX).safeParse(req.params.filename);
  if (!filename.success) return res.sendStatus(404);
  if (!isAdmin(req) && !isStudent(req)) return res.sendStatus(403);
  try {
    const publicPath = `${CHAT_ATTACHMENT_PREFIX}${filename.data}`;
    const found = await pool
      .request()
      .input('path', sql.NVarChar(260), publicPath)
      .query('SELECT TOP 1 student_id FROM dbo.support_chat_messages WHERE attachment_path = @path');
    const row = found.recordset[0];
    if (!row) return res.sendStatus(404);
    if (!isAdmin(req) && Number(row.student_id) !== Number(req.user.student_id)) return res.sendStatus(403);
    const fullPath = path.resolve(CHAT_UPLOAD_DIR, filename.data);
    if (!fullPath.startsWith(`${CHAT_UPLOAD_DIR}${path.sep}`)) return res.sendStatus(404);
    return sendImmutableMediaFile(res, next, fullPath);
  } catch (err) {
    return next(err);
  }
});

router.post('/messages', trustedWriteOrigin, parseOptionalChatUpload, async (req, res, next) => {
  let attachmentPath = null;
  try {
    const parsed = messageBodySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Input tidak valid.' },
      });
    }
    const cleanText = sanitizeMessageText(parsed.data.message_text);
    if (!cleanText && !req.file) {
      return res
        .status(400)
        .json({ error: { code: 'VALIDATION_ERROR', message: 'Pesan atau lampiran gambar wajib diisi.' } });
    }

    let targetStudentId = 0;
    let studentNpk = '';
    let studentName = '';
    let senderRole = '';
    let senderNpk = '';
    let senderName = '';

    if (isStudent(req)) {
      targetStudentId = Number(req.user.student_id);
      if (parsed.data.student_id && parsed.data.student_id !== targetStudentId) {
        return res
          .status(403)
          .json({ error: { code: 'FORBIDDEN', message: 'Tidak dapat mengirim pesan atas nama siswa lain.' } });
      }
      const identity = await getStudentIdentity(targetStudentId);
      studentNpk = String(identity?.npk || req.user.sub || '').slice(0, 50);
      studentName = String(identity?.name || req.user.name || 'Siswa').slice(0, 120);
      senderRole = 'student';
      senderNpk = studentNpk;
      senderName = studentName;
    } else if (isAdmin(req)) {
      targetStudentId = Number(parsed.data.student_id || 0);
      if (!Number.isInteger(targetStudentId) || targetStudentId <= 0) {
        return res
          .status(400)
          .json({ error: { code: 'VALIDATION_ERROR', message: 'Pilih siswa tujuan terlebih dahulu.' } });
      }
      const identity = await getStudentIdentity(targetStudentId);
      studentNpk = String(identity?.npk || `STU-${targetStudentId}`).slice(0, 50);
      studentName = String(identity?.name || 'Siswa').slice(0, 120);
      senderRole = 'admin';
      senderNpk = String(req.user.sub || 'ADMIN').slice(0, 50);
      senderName = String(req.user.name || 'Admin LMS').slice(0, 120);
    } else {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Akses chat ditolak.' } });
    }

    attachmentPath = await storeSupportChatImage(req.file);

    const inserted = await pool
      .request()
      .input('student_id', sql.BigInt, targetStudentId)
      .input('student_npk', sql.VarChar(50), studentNpk)
      .input('student_name', sql.NVarChar(120), studentName)
      .input('sender_role', sql.VarChar(20), senderRole)
      .input('sender_npk', sql.VarChar(50), senderNpk)
      .input('sender_name', sql.NVarChar(120), senderName)
      .input('message_text', sql.NVarChar(1000), cleanText)
      .input('attachment_path', sql.NVarChar(260), attachmentPath).query(`
        INSERT INTO dbo.support_chat_messages
          (student_id, student_npk, student_name, sender_role, sender_npk, sender_name, message_text, attachment_path, is_read)
        OUTPUT INSERTED.*
        VALUES
          (@student_id, @student_npk, @student_name, @sender_role, @sender_npk, @sender_name, @message_text, @attachment_path, 0)
      `);

    const message = inserted.recordset[0];
    publishSupportChatEvent({ type: 'message', student_id: targetStudentId, message });
    return res.status(201).json({ data: message });
  } catch (err) {
    if (attachmentPath) await removeChatAttachmentFile(attachmentPath);
    return next(err);
  }
});

router.delete('/conversations/:studentId', trustedWriteOrigin, async (req, res, next) => {
  try {
    if (!isAdmin(req)) {
      return res
        .status(403)
        .json({ error: { code: 'FORBIDDEN', message: 'Hanya admin yang dapat menghapus riwayat percakapan.' } });
    }
    const targetStudentId = Number(req.params.studentId || 0);
    if (!Number.isInteger(targetStudentId) || targetStudentId <= 0) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'studentId wajib valid.' } });
    }

    const existingFiles = await pool
      .request()
      .input('student_id', sql.BigInt, targetStudentId)
      .query(
        'SELECT attachment_path FROM dbo.support_chat_messages WHERE student_id = @student_id AND attachment_path IS NOT NULL'
      );

    const result = await pool.request().input('student_id', sql.BigInt, targetStudentId).query(`
        DELETE FROM dbo.support_chat_messages
        WHERE student_id = @student_id;
      `);

    await Promise.all((existingFiles.recordset || []).map((row) => removeChatAttachmentFile(row.attachment_path)));

    publishSupportChatEvent({ type: 'cleared', student_id: targetStudentId });
    return res.json({
      deleted: true,
      student_id: targetStudentId,
      deleted_count: Number(result.rowsAffected?.[0] || 0),
    });
  } catch (err) {
    return next(err);
  }
});

// Streams live presence, message, and cleared events over SSE (max 10 concurrent streams per user).
router.get('/stream', async (req, res) => {
  if (!isStudent(req) && !isAdmin(req)) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Akses stream ditolak.' } });
  }
  const userKey = `${roleOf(req)}:${req.user.sub || req.user.student_id}`;
  const currentCount = activeChatStreams.get(userKey) || 0;
  if (currentCount >= 10) {
    return res.status(429).json({ error: { code: 'TOO_MANY_STREAMS', message: 'Terlalu banyak koneksi chat aktif.' } });
  }
  activeChatStreams.set(userKey, currentCount + 1);

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendEvent = (name, payload) => {
    res.write(`event: ${name}\n`);
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const presence = await getAdminPresence(false);
    sendEvent('ready', { presence });
  } catch {
    sendEvent('ready', { presence: { online: false, online_count: 0, admins: [] } });
  }

  const listener = (event) => {
    if (event.type === 'presence') {
      sendEvent('presence', event.presence);
      return;
    }
    if (event.type === 'message') {
      if (isAdmin(req) || Number(event.student_id) === Number(req.user.student_id)) {
        sendEvent('message', event.message);
      }
      return;
    }
    if (event.type === 'cleared') {
      if (isAdmin(req) || Number(event.student_id) === Number(req.user.student_id)) {
        sendEvent('cleared', { student_id: event.student_id });
      }
    }
  };

  supportChatEvents.on('change', listener);
  const keepalive = setInterval(() => {
    res.write(': keepalive\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(keepalive);
    supportChatEvents.off('change', listener);
    const nextCount = Math.max(0, (activeChatStreams.get(userKey) || 1) - 1);
    if (nextCount === 0) activeChatStreams.delete(userKey);
    else activeChatStreams.set(userKey, nextCount);
  });
});

module.exports = router;
