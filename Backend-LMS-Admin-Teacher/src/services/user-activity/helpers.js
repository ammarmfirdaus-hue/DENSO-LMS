const { sql } = require('../../config/database');

const MAX_TIMELINE_ITEMS = 400;
const SOURCE_LIMIT = 200;

const JOB_TYPE_LABELS = {
  demo_account_email: 'Email Akun Demo',
  users: 'Kelola Pengguna',
  records_delete: 'Hapus Data Massal',
  enrollments_decision: 'Persetujuan Course',
  notifications_broadcast: 'Notifikasi Broadcast',
  backup_restore: 'Pemulihan Data Backup',
  video_hls_transcode: 'Transcode Video HLS',
};

const MATERIAL_TYPE_LABELS = {
  video: 'Video',
  pdf: 'PDF',
  ppt: 'Presentasi',
  link: 'Tautan',
  text: 'Teks',
  scorm: 'SCORM',
};

const QUIZ_TYPE_LABELS = {
  pre_test: 'Pre-Test',
  post_test: 'Post-Test',
  module_quiz: 'Kuis Modul',
  quiz: 'Quiz',
};

function createHttpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function toTimestamp(value) {
  if (!value) return 0;
  const ts = new Date(value).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

function toIsoOrNull(value) {
  const ts = toTimestamp(value);
  return ts > 0 ? new Date(ts).toISOString() : null;
}

function pickLatestIso(...values) {
  let bestTs = 0;
  let bestIso = null;
  for (const val of values) {
    const ts = toTimestamp(val);
    if (ts > bestTs) {
      bestTs = ts;
      bestIso = new Date(ts).toISOString();
    }
  }
  return bestIso;
}

function parseJsonSafe(raw, fallback = null) {
  if (raw == null) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch (error) {
    console.warn('[user-activity] Skipping malformed JSON metadata:', error.message);
    return fallback;
  }
}

function formatDurationSeconds(totalSeconds) {
  const sec = Math.max(0, Math.round(Number(totalSeconds) || 0));
  if (sec < 60) return `${sec} detik`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins < 60) return rem > 0 ? `${mins} menit ${rem} detik` : `${mins} menit`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours} jam ${remMins} menit` : `${hours} jam`;
}

function shortDeviceLabel(userAgent) {
  const ua = String(userAgent || '').trim();
  if (!ua) return 'Perangkat tidak diketahui';
  if (/edg/i.test(ua)) return 'Microsoft Edge';
  if (/chrome|crios/i.test(ua)) return 'Google Chrome';
  if (/firefox|fxios/i.test(ua)) return 'Mozilla Firefox';
  if (/safari/i.test(ua) && !/chrome/i.test(ua)) return 'Safari';
  if (/curl/i.test(ua)) return 'cURL / CLI';
  return ua.slice(0, 60);
}

function extractVerbLabel(verbId) {
  const raw = String(verbId || '').trim();
  if (!raw) return 'interacted';
  const parts = raw.split(/[#/]/).filter(Boolean);
  return parts.at(-1) || raw;
}

function safeQuery(promise, label, fallback) {
  return promise.catch((error) => {
    console.warn(`[user-activity] ${label} unavailable:`, error.message);
    return fallback;
  });
}

function queryMssqlSafe(mssqlPool, sqlText, label, npk = null) {
  const req = mssqlPool.request();
  if (npk !== null) req.input('npk', sql.VarChar(50), npk);
  return safeQuery(req.query(sqlText), label, { recordset: [] });
}

function mapForumSectionItems(forumThreads, forumReplies) {
  const threads = forumThreads.map((r) => ({
    id: `t-${r.thread_id}`,
    kind: 'thread',
    course_code: r.course_code || '',
    title: r.title || 'Diskusi',
    excerpt: String(r.body || '').slice(0, 180),
    created_at: toIsoOrNull(r.created_at),
  }));
  const replies = forumReplies.map((r) => ({
    id: `r-${r.reply_id}`,
    kind: 'reply',
    course_code: '',
    title: `Balasan Thread #${r.thread_id}`,
    excerpt: String(r.body || '').slice(0, 180),
    created_at: toIsoOrNull(r.created_at),
  }));
  return [...threads, ...replies].sort((a, b) => toTimestamp(b.created_at) - toTimestamp(a.created_at));
}

function makeMap(rows, keyField) {
  const map = new Map();
  for (const row of rows || []) {
    const key = String(row[keyField] || '').trim();
    if (key) map.set(key, row);
  }
  return map;
}

module.exports = {
  MAX_TIMELINE_ITEMS,
  SOURCE_LIMIT,
  JOB_TYPE_LABELS,
  MATERIAL_TYPE_LABELS,
  QUIZ_TYPE_LABELS,
  createHttpError,
  toTimestamp,
  toIsoOrNull,
  pickLatestIso,
  parseJsonSafe,
  formatDurationSeconds,
  shortDeviceLabel,
  extractVerbLabel,
  safeQuery,
  queryMssqlSafe,
  mapForumSectionItems,
  makeMap,
};
