const CHAT_CACHE_KEY = 'dls_admin_support_chat_cache_v1';
const CHAT_DRAFT_STORAGE_KEY = 'dls_draft_admin_support_chat_v1';
const CHAT_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // Clear cached messages after six hours of inactivity.

export function readChatDrafts() {
  try {
    const raw = localStorage.getItem(CHAT_DRAFT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeChatDrafts(state) {
  try {
    localStorage.setItem(CHAT_DRAFT_STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

function readChatCacheMap() {
  try {
    const raw = localStorage.getItem(CHAT_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeChatCacheMap(map) {
  try {
    localStorage.setItem(CHAT_CACHE_KEY, JSON.stringify(map));
  } catch {}
}

// Returns cached messages for a student, advancing cutoffAt and clearing messages if the six-hour TTL expired.
export function getStudentCacheEntry(studentId) {
  if (!studentId) return { lastActivityAt: 0, cutoffAt: 0, messages: [] };
  const map = readChatCacheMap();
  const key = String(studentId);
  const entry = map[key];
  if (!entry || typeof entry !== 'object') {
    return { lastActivityAt: 0, cutoffAt: 0, messages: [] };
  }
  const now = Date.now();
  const lastActivityAt = Number(entry.lastActivityAt || 0);
  const cutoffAt = Number(entry.cutoffAt || 0);
  if (lastActivityAt > 0 && now - lastActivityAt >= CHAT_CACHE_TTL_MS) {
    const expired = { lastActivityAt: 0, cutoffAt: now, messages: [] };
    map[key] = expired;
    writeChatCacheMap(map);
    return expired;
  }
  return {
    lastActivityAt,
    cutoffAt,
    messages: Array.isArray(entry.messages) ? entry.messages : [],
  };
}

export function saveStudentCacheEntry(studentId, messages, { touchActivity = true, cutoffAt = null } = {}) {
  if (!studentId) return;
  const map = readChatCacheMap();
  const key = String(studentId);
  const prev = map[key] && typeof map[key] === 'object' ? map[key] : {};
  const nextCutoff = cutoffAt !== null ? cutoffAt : Number(prev.cutoffAt || 0);
  const nextActivity = touchActivity ? Date.now() : Number(prev.lastActivityAt || 0);
  map[key] = {
    lastActivityAt: nextActivity,
    cutoffAt: nextCutoff,
    messages: Array.isArray(messages) ? messages.slice(-100) : [],
  };
  writeChatCacheMap(map);
}

export function clearStudentCacheEntry(studentId) {
  if (!studentId) return;
  const map = readChatCacheMap();
  delete map[String(studentId)];
  writeChatCacheMap(map);
}

export function filterMessagesAfterCutoff(items, cutoffAt) {
  if (!Array.isArray(items)) return [];
  if (!cutoffAt) return items;
  return items.filter((m) => {
    const t = m?.created_at ? new Date(m.created_at).getTime() : 0;
    return !t || t >= cutoffAt;
  });
}

export function formatClock(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}
