const crypto = require('node:crypto');
const { pool, sql } = require('../config/database');
const { logAppEvent } = require('./app-logger');

const REFRESH_BYTES = 48;
const DEFAULT_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const REMEMBER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CACHE_TTL_MS = 10_000;
const MAX_CACHE_ENTRIES = 5000;

// In-process caches (synced with optional Redis cache hook when REDIS_URL is enabled).
const revokedSessionIds = new Map();
const minTokenVersions = new Map();
const staffStatusCache = new Map();
let sharedStoreAdapter = null;

function setSharedSessionStore(adapter) {
  sharedStoreAdapter = adapter;
}

function pruneMapCap(map) {
  if (map.size < MAX_CACHE_ENTRIES) return;
  const oldest = map.keys().next().value;
  if (oldest !== undefined) map.delete(oldest);
}

function isDatabaseConnected() {
  return Boolean(pool?.connected === true);
}

function generateOpaqueRefreshToken() {
  return crypto.randomBytes(REFRESH_BYTES).toString('base64url');
}

function hashRefreshToken(rawToken) {
  return crypto
    .createHash('sha256')
    .update(String(rawToken || ''))
    .digest('hex');
}

function markSessionRevokedLocal(sessionId, ttlMs = DEFAULT_SESSION_TTL_MS) {
  if (!sessionId) return;
  pruneMapCap(revokedSessionIds);
  revokedSessionIds.set(String(sessionId), Date.now() + ttlMs);
  void sharedStoreAdapter?.set?.(`dls:revoked_sid:${sessionId}`, '1', Math.ceil(ttlMs / 1000));
}

function bumpMinVersionLocal(npk, minVer) {
  if (!npk) return;
  const safeVer = Math.max(1, Number(minVer) || 1);
  const prev = minTokenVersions.get(npk) || 0;
  if (safeVer > prev) {
    pruneMapCap(minTokenVersions);
    minTokenVersions.set(npk, safeVer);
  }
  staffStatusCache.delete(npk);
  void sharedStoreAdapter?.set?.(`dls:staff_ver:${npk}`, String(safeVer), 30 * 86400);
}

function extractClientIp(req) {
  return String(req?.ip || req?.socket?.remoteAddress || '').slice(0, 64) || null;
}

function extractUserAgent(req) {
  return String(req?.get?.('user-agent') || req?.headers?.['user-agent'] || '').slice(0, 300) || null;
}

async function ensureStaffTokenVersion(npk) {
  if (!isDatabaseConnected()) return 1;
  try {
    const res = await pool
      .request()
      .input('npk', sql.VarChar(50), npk)
      .query('SELECT TOP 1 token_version FROM dbo.employee_accounts WHERE employee_npk=@npk');
    return Math.max(1, Number(res.recordset[0]?.token_version || 1));
  } catch {
    return 1;
  }
}

async function bumpStaffTokenVersion(npk) {
  if (!npk) return 1;
  let nextVer = (minTokenVersions.get(npk) || 1) + 1;
  if (isDatabaseConnected()) {
    try {
      const res = await pool.request().input('npk', sql.VarChar(50), npk).query(`
          UPDATE dbo.employee_accounts
          SET token_version = ISNULL(token_version, 1) + 1, updated_at = SYSUTCDATETIME()
          OUTPUT INSERTED.token_version
          WHERE employee_npk = @npk
        `);
      if (res.recordset[0]?.token_version) {
        nextVer = Number(res.recordset[0].token_version);
      }
    } catch {
      // Fall back to in-memory/Redis tracking if column migration is pending.
    }
  }
  bumpMinVersionLocal(npk, nextVer);
  return nextVer;
}

async function createRefreshSession({
  npk,
  role,
  rememberMe = false,
  userAgent = null,
  ipAddress = null,
  familyId = null,
  tokenVersion = null,
}) {
  const sessionId = crypto.randomUUID();
  const famId = familyId || crypto.randomUUID();
  const refreshToken = generateOpaqueRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const ttlMs = rememberMe ? REMEMBER_SESSION_TTL_MS : DEFAULT_SESSION_TTL_MS;
  const expiresAt = new Date(Date.now() + ttlMs);
  const resolvedVer = tokenVersion || (await ensureStaffTokenVersion(npk));

  if (isDatabaseConnected()) {
    try {
      await pool
        .request()
        .input('sid', sql.VarChar(36), sessionId)
        .input('fam', sql.VarChar(36), famId)
        .input('npk', sql.VarChar(50), String(npk))
        .input('role', sql.VarChar(20), String(role))
        .input('hash', sql.Char(64), tokenHash)
        .input('rem', sql.Bit, Boolean(rememberMe))
        .input('ua', sql.NVarChar(300), userAgent ? String(userAgent).slice(0, 300) : null)
        .input('ip', sql.VarChar(64), ipAddress ? String(ipAddress).slice(0, 64) : null)
        .input('exp', sql.DateTime2, expiresAt).query(`
          INSERT INTO dbo.auth_refresh_sessions
            (session_id, family_id, employee_npk, user_role, token_hash, remember_me, user_agent, ip_address, expires_at)
          VALUES
            (@sid, @fam, @npk, @role, @hash, @rem, @ua, @ip, @exp)
        `);
    } catch (err) {
      logAppEvent({
        level: 'WARNING',
        action: 'AUTH',
        resource: 'SESSION',
        message: 'Persist refresh session skipped',
        user: npk,
        error: err,
      });
    }
  }

  return {
    sessionId,
    familyId: famId,
    refreshToken,
    tokenVersion: resolvedVer,
    rememberMe: Boolean(rememberMe),
    expiresAt,
  };
}

async function revokeSessionFamily(familyId, npk, reason = 'refresh_token_reuse') {
  if (isDatabaseConnected() && familyId) {
    try {
      const revokedRows = await pool
        .request()
        .input('fam', sql.VarChar(36), familyId)
        .input('reason', sql.VarChar(120), reason).query(`
          UPDATE dbo.auth_refresh_sessions
          SET revoked_at = SYSUTCDATETIME(), revoked_reason = @reason
          OUTPUT INSERTED.session_id
          WHERE family_id = @fam AND revoked_at IS NULL
        `);
      for (const r of revokedRows.recordset || []) {
        markSessionRevokedLocal(r.session_id);
      }
    } catch {
      /* ignore */
    }
  }
  await bumpStaffTokenVersion(npk);
  logAppEvent({
    level: 'WARNING',
    action: 'SECURITY',
    resource: 'AUTH',
    message: `Refresh session family revoked (${reason})`,
    user: npk,
  });
}

async function rotateRefreshSession(rawRefreshToken, { userAgent = null, ipAddress = null } = {}) {
  if (!rawRefreshToken || typeof rawRefreshToken !== 'string') return { ok: false, reason: 'MISSING_REFRESH_TOKEN' };
  if (!isDatabaseConnected()) return { ok: false, reason: 'SESSION_STORE_UNAVAILABLE' };

  const incomingHash = hashRefreshToken(rawRefreshToken);
  const found = await pool.request().input('hash', sql.Char(64), incomingHash).query(`
      SELECT TOP 1 session_id, family_id, employee_npk, user_role, token_hash, previous_token_hash,
             remember_me, revoked_at, expires_at
      FROM dbo.auth_refresh_sessions
      WHERE token_hash = @hash OR previous_token_hash = @hash
      ORDER BY created_at DESC
    `);

  const row = found.recordset[0];
  if (!row) return { ok: false, reason: 'INVALID_REFRESH_TOKEN' };

  // Reuse detection: revoked token or previously rotated token replayed -> revoke whole family.
  if (row.revoked_at || row.previous_token_hash === incomingHash) {
    await revokeSessionFamily(row.family_id, row.employee_npk, 'refresh_token_reuse');
    return { ok: false, reused: true, reason: 'REFRESH_TOKEN_REUSE', npk: row.employee_npk };
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await revokeSessionById(row.session_id, 'expired');
    return { ok: false, expired: true, reason: 'REFRESH_TOKEN_EXPIRED' };
  }

  const accRes = await pool.request().input('npk', sql.VarChar(50), row.employee_npk).query(`
      SELECT TOP 1 employee_npk, fullname, email, role, status, ISNULL(token_version, 1) AS token_version
      FROM dbo.employee_accounts
      WHERE employee_npk = @npk
    `);
  const account = accRes.recordset[0];
  if (account?.status !== 'active') {
    await revokeSessionFamily(row.family_id, row.employee_npk, 'account_inactive');
    return { ok: false, reason: 'ACCOUNT_INACTIVE' };
  }

  const nextRaw = generateOpaqueRefreshToken();
  const nextHash = hashRefreshToken(nextRaw);
  const ttlMs = row.remember_me ? REMEMBER_SESSION_TTL_MS : DEFAULT_SESSION_TTL_MS;
  const nextExp = new Date(Date.now() + ttlMs);

  const rotated = await pool
    .request()
    .input('sid', sql.VarChar(36), row.session_id)
    .input('curHash', sql.Char(64), row.token_hash)
    .input('nextHash', sql.Char(64), nextHash)
    .input('ua', sql.NVarChar(300), userAgent ? String(userAgent).slice(0, 300) : null)
    .input('ip', sql.VarChar(64), ipAddress ? String(ipAddress).slice(0, 64) : null)
    .input('exp', sql.DateTime2, nextExp).query(`
      UPDATE dbo.auth_refresh_sessions
      SET previous_token_hash = token_hash,
          token_hash = @nextHash,
          expires_at = @exp,
          user_agent = COALESCE(@ua, user_agent),
          ip_address = COALESCE(@ip, ip_address),
          last_used_at = SYSUTCDATETIME()
      WHERE session_id = @sid AND token_hash = @curHash AND revoked_at IS NULL
    `);

  if (!rotated.rowsAffected?.[0]) {
    await revokeSessionFamily(row.family_id, row.employee_npk, 'concurrent_refresh_race');
    return { ok: false, reused: true, reason: 'REFRESH_TOKEN_REUSE', npk: row.employee_npk };
  }

  return {
    ok: true,
    sessionId: row.session_id,
    familyId: row.family_id,
    refreshToken: nextRaw,
    rememberMe: Boolean(row.remember_me),
    tokenVersion: Number(account.token_version || 1),
    user: {
      npk: account.employee_npk,
      name: account.fullname,
      email: account.email,
      role: account.role,
    },
  };
}

async function revokeSessionById(sessionId, reason = 'logout') {
  if (!sessionId) return;
  markSessionRevokedLocal(sessionId);
  if (!isDatabaseConnected()) return;
  try {
    await pool.request().input('sid', sql.VarChar(36), String(sessionId)).input('reason', sql.VarChar(120), reason)
      .query(`
        UPDATE dbo.auth_refresh_sessions
        SET revoked_at = SYSUTCDATETIME(), revoked_reason = @reason
        WHERE session_id = @sid AND revoked_at IS NULL
      `);
  } catch {
    /* ignore */
  }
}

async function revokeSessionByRefreshToken(rawRefreshToken, reason = 'logout') {
  if (!rawRefreshToken) return;
  if (!isDatabaseConnected()) return;
  try {
    const res = await pool
      .request()
      .input('hash', sql.Char(64), hashRefreshToken(rawRefreshToken))
      .input('reason', sql.VarChar(120), reason).query(`
        UPDATE dbo.auth_refresh_sessions
        SET revoked_at = SYSUTCDATETIME(), revoked_reason = @reason
        OUTPUT INSERTED.session_id
        WHERE (token_hash = @hash OR previous_token_hash = @hash) AND revoked_at IS NULL
      `);
    for (const r of res.recordset || []) {
      markSessionRevokedLocal(r.session_id);
    }
  } catch {
    /* ignore */
  }
}

async function revokeAllStaffSessions(npk, reason = 'logout_all') {
  if (!npk) return 1;
  if (isDatabaseConnected()) {
    try {
      const res = await pool
        .request()
        .input('npk', sql.VarChar(50), String(npk))
        .input('reason', sql.VarChar(120), reason).query(`
          UPDATE dbo.auth_refresh_sessions
          SET revoked_at = SYSUTCDATETIME(), revoked_reason = @reason
          OUTPUT INSERTED.session_id
          WHERE employee_npk = @npk AND revoked_at IS NULL
        `);
      for (const r of res.recordset || []) {
        markSessionRevokedLocal(r.session_id);
      }
    } catch {
      /* ignore */
    }
  }
  const nextVersion = await bumpStaffTokenVersion(npk);
  logAppEvent({
    level: 'INFO',
    action: 'LOGOUT',
    resource: 'AUTH',
    message: `All sessions revoked (${reason})`,
    user: npk,
  });
  return nextVersion;
}

function checkLocalRevocationSync(claims) {
  if (!claims) return false;
  if (claims.sid) {
    const expUntil = revokedSessionIds.get(String(claims.sid));
    if (expUntil && expUntil > Date.now()) return false;
  }
  const minVer = minTokenVersions.get(String(claims.sub || ''));
  if (minVer && Number(claims.ver || 0) > 0 && Number(claims.ver) < minVer) {
    return false;
  }
  return true;
}

async function checkSharedStoreActive(claims) {
  if (!sharedStoreAdapter || !claims.sid) return true;
  const revFlag = await sharedStoreAdapter.get(`dls:revoked_sid:${claims.sid}`);
  if (revFlag === '1') return false;
  const remoteVer = Number((await sharedStoreAdapter.get(`dls:staff_ver:${claims.sub}`)) || 0);
  return !(remoteVer > 0 && Number(claims.ver || 0) > 0 && Number(claims.ver) < remoteVer);
}

function isStaffVersionCachedValid(npk, claims) {
  if (process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID !== undefined) return null;
  const cached = staffStatusCache.get(npk);
  if (!cached || cached.expiresAt <= Date.now()) return null;
  if (!cached.active) return false;
  if (claims.ver && Number(claims.ver) < cached.tokenVersion) return false;
  return true;
}

async function isStaffClaimsActive(claims) {
  if (!checkLocalRevocationSync(claims)) return false;
  if (!(await checkSharedStoreActive(claims))) return false;
  if (!isDatabaseConnected() || (!claims.sid && !claims.ver)) return true;

  const npk = String(claims.sub || '');
  const cachedResult = isStaffVersionCachedValid(npk, claims);
  if (cachedResult !== null) return cachedResult;

  try {
    const req = pool.request().input('npk', sql.VarChar(50), npk);
    if (claims.sid) req.input('sid', sql.VarChar(36), String(claims.sid));
    const q = await req.query(`
      SELECT TOP 1 status, ISNULL(token_version, 1) AS token_version,
        ${claims.sid ? '(SELECT TOP 1 CASE WHEN revoked_at IS NULL THEN 1 ELSE 0 END FROM dbo.auth_refresh_sessions WHERE session_id = @sid)' : '1'} AS sid_active
      FROM dbo.employee_accounts
      WHERE employee_npk = @npk
    `);
    const row = q.recordset[0];
    if (row?.status !== 'active') return false;
    const currentVer = Number(row.token_version || 1);
    if (claims.ver && Number(claims.ver) < currentVer) return false;
    if (claims.sid && row.sid_active === 0) {
      markSessionRevokedLocal(claims.sid);
      return false;
    }
    pruneMapCap(staffStatusCache);
    staffStatusCache.set(npk, { active: true, tokenVersion: currentVer, expiresAt: Date.now() + CACHE_TTL_MS });
    return true;
  } catch {
    return true;
  }
}

module.exports = {
  hashRefreshToken,
  generateOpaqueRefreshToken,
  extractClientIp,
  extractUserAgent,
  createRefreshSession,
  rotateRefreshSession,
  revokeSessionById,
  revokeSessionByRefreshToken,
  revokeAllStaffSessions,
  bumpStaffTokenVersion,
  checkLocalRevocationSync,
  isStaffClaimsActive,
  markSessionRevokedLocal,
  bumpMinVersionLocal,
  setSharedSessionStore,
  DEFAULT_SESSION_TTL_MS,
  REMEMBER_SESSION_TTL_MS,
};
