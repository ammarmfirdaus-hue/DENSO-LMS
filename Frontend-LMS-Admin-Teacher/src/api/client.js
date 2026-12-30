import { topProgress } from '../utils/topProgress';

function stripTrailingSlashes(value) {
  let s = String(value || '');
  while (s.endsWith('/')) s = s.slice(0, -1);
  return s;
}

// Resolve API base URL: prefer runtime window override, then Vite env, then same-origin /api/v1.
// Stored browser overrides are ignored on remote hosts if they point to localhost.
const runtimeWindowApiBase = stripTrailingSlashes(
  typeof window !== 'undefined' && typeof window.__DLS_API_BASE_URL__ === 'string' ? window.__DLS_API_BASE_URL__ : ''
);
const configuredApiBase = runtimeWindowApiBase || stripTrailingSlashes(import.meta.env?.VITE_API_BASE_URL || '');
const localApiBase = /^http:\/\/(?:127\.0\.0\.1|localhost):3001\/api\/v1$/i;
const API_BASE_KEY = 'dls_admin_api_base_url';
const defaultApiBase =
  import.meta.env?.DEV && (!configuredApiBase || localApiBase.test(configuredApiBase))
    ? '/api/v1'
    : configuredApiBase || '/api/v1';
let activeApiBase = defaultApiBase;
try {
  const stored = localStorage.getItem(API_BASE_KEY);
  const isRemoteHost = typeof window !== 'undefined' && !/^(127\.0\.0\.1|localhost)$/i.test(window.location.hostname);
  if (runtimeWindowApiBase) {
    activeApiBase = runtimeWindowApiBase;
  } else if (stored && !(isRemoteHost && localApiBase.test(stored))) {
    activeApiBase = stored;
  }
} catch {
  /* Browser storage may be disabled. */
}

// Immutable initial export (avoids S6861 mutable export); use getApiBase() for dynamic updates.
export const API_BASE = activeApiBase;
export function getApiBase() {
  return activeApiBase;
}

// Resolves Student portal origin dynamically for domain, LAN, and localhost deployments.
export function getStudentAppUrl() {
  const runtimeUrl = stripTrailingSlashes(
    typeof window !== 'undefined' && typeof window.__DLS_STUDENT_APP_URL__ === 'string'
      ? window.__DLS_STUDENT_APP_URL__
      : ''
  );
  if (runtimeUrl) return runtimeUrl;
  const envUrl = stripTrailingSlashes(import.meta.env?.VITE_STUDENT_APP_URL || '');
  if (envUrl) return envUrl;
  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    if (hostname === 'dimaserlan.my.id' || hostname.endsWith('.dimaserlan.my.id')) {
      return 'https://student.dimaserlan.my.id';
    }
    if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return `${protocol}//${hostname}:8082`;
    }
  }
  return 'http://127.0.0.1:8082';
}

function resolveAssetUrl(assetPath, apiBase = activeApiBase) {
  const value = String(assetPath || '').trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  const base = stripTrailingSlashes(apiBase);
  const normalizedPath = value.startsWith('/') ? value : `/${value}`;
  return `${base}${normalizedPath}`;
}

// Converts a relative course thumbnail path into a full URL for <img> tags.
export function resolveCourseThumbnailUrl(thumbnailPath, apiBase = activeApiBase) {
  return resolveAssetUrl(thumbnailPath, apiBase);
}

// Converts a relative notification image path into a full URL for <img> tags.
export function resolveNotificationImageUrl(imagePath, apiBase = activeApiBase) {
  return resolveAssetUrl(imagePath, apiBase);
}

// Updates the active API base URL in memory and persists it in localStorage when available.
export function storeApiBaseUrl(value) {
  const normalized = stripTrailingSlashes(value);
  activeApiBase = normalized;
  try {
    localStorage.setItem(API_BASE_KEY, normalized);
  } catch {
    /* The backend keeps the canonical value. */
  }
}

// Fetches backend runtime config once per session (deduplicated against StrictMode double-invoke).
let initApiPromise = null;
export async function initializeApiBase() {
  if (initApiPromise) return initApiPromise;
  initApiPromise = (async () => {
    try {
      const response = await fetch(`${activeApiBase}/settings/runtime-config`, {
        credentials: 'include',
        signal: AbortSignal.timeout(3500),
      });
      if (!response.ok) return activeApiBase;
      const config = await response.json();
      if (typeof config.apiBaseUrl === 'string' && config.apiBaseUrl) storeApiBaseUrl(config.apiBaseUrl);
    } catch {
      /* Keep Vite/env or the last saved browser fallback when API is offline. */
    }
    return activeApiBase;
  })();
  return initApiPromise;
}

const TOKEN_KEY = 'dls_admin_teacher_access_token';
let token = null;
try {
  window.sessionStorage.removeItem(TOKEN_KEY);
} catch {
  /* Cookie SSO works without browser storage. */
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function computeRetryLimit(retryableMethod, retries) {
  if (!retryableMethod) return 0;
  return Number.isInteger(retries) ? Math.max(0, retries) : 2;
}

async function runSingleFetchAttempt(path, requestOptions, timeoutMs, externalSignal) {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const forwardAbort = () => controller.abort(externalSignal.reason);
  if (externalSignal?.aborted) forwardAbort();
  else externalSignal?.addEventListener('abort', forwardAbort, { once: true });

  try {
    return await fetch(`${API_BASE}${path}`, { ...requestOptions, signal: controller.signal });
  } catch (error) {
    if (externalSignal?.aborted) throw error;
    if (timedOut || error?.name === 'AbortError') {
      throw new Error('Server LMS tidak merespons dalam batas waktu. Periksa koneksi lalu coba kembali.', {
        cause: error,
      });
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', forwardAbort);
  }
}

function isRetryableNetworkError(error, retryableMethod, attempt, retryLimit) {
  return retryableMethod && error instanceof TypeError && attempt < retryLimit;
}

/**
 * Fetch API with a bounded timeout and retries for safe reads only.
 * Writes are never retried, so transient network errors cannot duplicate them.
 */
function shouldTrackProgress(path) {
  const clean = String(path || '');
  return !/\/(?:heartbeat|presence|events|stream)(?:[/?]|$)/i.test(clean);
}

export async function fetchApi(path, options = {}) {
  const { timeoutMs = 20000, retries, ...requestOptions } = options;
  const method = String(requestOptions.method || 'GET').toUpperCase();
  const retryableMethod = method === 'GET' || method === 'HEAD';
  const retryLimit = computeRetryLimit(retryableMethod, retries);
  const track = shouldTrackProgress(path);
  const progressToken = track ? topProgress.start() : null;

  const attemptRequest = async (attempt) => {
    try {
      const response = await runSingleFetchAttempt(path, requestOptions, timeoutMs, requestOptions.signal);
      if (!retryableMethod || attempt >= retryLimit || ![502, 503, 504].includes(response.status)) {
        return response;
      }
      response.body?.cancel().catch(() => {});
      await wait(250 * (attempt + 1));
      return attemptRequest(attempt + 1);
    } catch (error) {
      if (requestOptions.signal?.aborted) throw error;
      if (isRetryableNetworkError(error, retryableMethod, attempt, retryLimit)) {
        await wait(250 * (attempt + 1));
        return attemptRequest(attempt + 1);
      }
      if (error instanceof TypeError) {
        throw new Error('Tidak dapat terhubung ke server LMS. Pastikan Backend LMS aktif lalu muat ulang halaman.', {
          cause: error,
        });
      }
      throw error;
    }
  };

  try {
    return await attemptRequest(0);
  } finally {
    if (progressToken !== null) topProgress.done(progressToken);
  }
}

// Legacy in-memory token holder; sessions rely on HttpOnly SSO cookies so set() is a no-op.
export const authToken = {
  get: () => token,
  set: () => {
    token = null;
  },
  clear: () => {
    token = null;
    try {
      window.sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      // The in-memory token is still cleared when browser storage is unavailable.
    }
  },
};

let refreshInFlight = null;

async function tryRefreshSession() {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: '{}',
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

function isAuthEndpointPath(path) {
  return (
    path.startsWith('/auth/login') ||
    path.startsWith('/auth/logout') ||
    path.startsWith('/auth/refresh') ||
    path.startsWith('/auth/2fa/')
  );
}

function handleApiUnauthorized(path, requestToken, body) {
  if (requestToken !== undefined) return;
  authToken.clear();
  if (!isAuthEndpointPath(path) && path !== '/auth/me' && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('dls_session_expired', {
        detail: {
          status: 401,
          path,
          message: body?.error?.message || 'Sesi Anda telah berakhir atau tidak valid.',
        },
      })
    );
  }
}

function emitJobCreatedIfPresent(body) {
  const createdJobId = Number(body?.jobId || body?.job_id || body?.job?.job_id || 0);
  if (createdJobId > 0 && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('dls_job_created', {
        detail: {
          jobId: createdJobId,
          jobType: body?.jobType || body?.job?.job_type || null,
          total: Number(body?.total || body?.job?.total_items || 0),
          job: body?.job || null,
        },
      })
    );
  }
}

const inFlightGetRequests = new Map();

async function executeApiRequest(path, options) {
  const { token: requestToken, _isRefreshRetry, ...fetchOptions } = options;
  delete fetchOptions.dedupe;
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const activeToken = requestToken === null ? null : requestToken || token;
  if (activeToken) headers.set('Authorization', `Bearer ${activeToken}`);
  const response = await fetchApi(path, { ...fetchOptions, headers, credentials: 'include' });
  if (response.status === 204) return {};
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const canRetryRefresh =
      response.status === 401 && requestToken === undefined && !isAuthEndpointPath(path) && !_isRefreshRetry;
    if (canRetryRefresh && (await tryRefreshSession())) {
      return executeApiRequest(path, { ...options, _isRefreshRetry: true });
    }
    if (response.status === 401) handleApiUnauthorized(path, requestToken, body);
    throw new Error(body?.error?.message || `Layanan LMS bermasalah (HTTP ${response.status}). Coba kembali.`);
  }
  emitJobCreatedIfPresent(body);
  return body;
}

// Shared REST API client with HttpOnly SSO cookie, in-flight GET deduplication, transparent refresh retry, and error handling.
export async function api(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const canDedupe =
    method === 'GET' &&
    options.dedupe !== false &&
    !options.signal &&
    !options._isRefreshRetry &&
    !path.startsWith('/jobs');
  if (!canDedupe) return executeApiRequest(path, options);

  const authKey = options.token === null ? 'anon' : options.token || token || 'cookie';
  const key = `${activeApiBase}|${authKey}|${path}`;
  const existing = inFlightGetRequests.get(key);
  if (existing) return existing;

  const pending = executeApiRequest(path, options).finally(() => {
    inFlightGetRequests.delete(key);
  });
  inFlightGetRequests.set(key, pending);
  return pending;
}
