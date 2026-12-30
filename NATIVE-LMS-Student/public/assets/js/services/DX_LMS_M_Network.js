// Shared fetch wrapper adding timeout, safe GET/HEAD retries, and cross-origin SSO Bearer auth.
(() => {
  'use strict';

  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  let cachedCrossOriginToken = null;
  let tokenPromise = null;

  function getApiOrigin() {
    const meta = document.querySelector('meta[name="dls-api-base"]');
    const raw = String(meta?.getAttribute('content') || '').trim();
    if (!raw) return '';
    try { return new URL(raw, window.location.href).origin; } catch { return ''; }
  }

  function isCrossOriginApiUrl(input) {
    const apiOrigin = getApiOrigin();
    if (!apiOrigin || apiOrigin === window.location.origin) return false;
    try {
      const targetUrl = typeof input === 'string' ? new URL(input, window.location.href) : new URL(input.url, window.location.href);
      return targetUrl.origin === apiOrigin;
    } catch { return false; }
  }

  // Fetches and memoizes a short-lived SSO Bearer token for cross-origin API calls.
  window.dlsGetCrossOriginToken = async function dlsGetCrossOriginToken() {
    const apiOrigin = getApiOrigin();
    if (!apiOrigin || apiOrigin === window.location.origin) return '';
    if (cachedCrossOriginToken !== null) return cachedCrossOriginToken;
    if (!tokenPromise) {
      tokenPromise = fetch('api/index.php?resource=sso-token', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        cache: 'no-store'
      })
        .then(res => (res.ok ? res.json() : null))
        .then(payload => {
          cachedCrossOriginToken = String(payload?.data?.token || '');
          return cachedCrossOriginToken;
        })
        .catch(() => {
          cachedCrossOriginToken = '';
          return '';
        });
    }
    return tokenPromise;
  };

  function resolveRetryLimit(safeRead, retries) {
    if (Number.isInteger(retries)) return Math.max(0, retries);
    return safeRead ? 2 : 0;
  }

  async function applyCrossOriginAuth(input, requestOptions) {
    if (!isCrossOriginApiUrl(input)) return;
    const headers = new Headers(requestOptions.headers || {});
    if (!headers.has('Authorization')) {
      const token = await window.dlsGetCrossOriginToken();
      if (token) headers.set('Authorization', `Bearer ${token}`);
    }
    requestOptions.headers = headers;
  }

  function buildFetchError(error, timedOut) {
    if (timedOut || error?.name === 'AbortError') {
      return new Error('Server LMS tidak merespons. Periksa koneksi lalu coba kembali.', { cause: error });
    }
    if (error instanceof TypeError) {
      return new Error('Koneksi ke server LMS terputus. Periksa koneksi internet atau muat ulang halaman.', { cause: error });
    }
    return error;
  }

  async function runAttempt(input, requestOptions, timeoutMs, safeRead, attempt, retryLimit) {
    const controller = new AbortController();
    const externalSignal = requestOptions.signal;
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const forwardAbort = () => controller.abort(externalSignal.reason);
    if (externalSignal?.aborted) forwardAbort();
    else externalSignal?.addEventListener('abort', forwardAbort, { once: true });

    try {
      const response = await fetch(input, { ...requestOptions, signal: controller.signal });
      if (safeRead && attempt < retryLimit && [502, 503, 504].includes(response.status)) {
        response.body?.cancel().catch(() => {});
        await wait(250 * (attempt + 1));
        return { retry: true };
      }
      return { retry: false, response };
    } catch (error) {
      if (externalSignal?.aborted) throw error;
      if (safeRead && error instanceof TypeError && attempt < retryLimit) {
        await wait(250 * (attempt + 1));
        return { retry: true, error };
      }
      throw buildFetchError(error, timedOut);
    } finally {
      window.clearTimeout(timeout);
      externalSignal?.removeEventListener('abort', forwardAbort);
    }
  }

  // Retry transient failures for safe reads only. POST/PATCH/DELETE requests
  // are never replayed, because the server may already have completed them.
  window.dlsFetch = async function dlsFetch(input, options = {}) {
    const { timeoutMs = 20000, retries, ...requestOptions } = options;
    const method = String(requestOptions.method || 'GET').toUpperCase();
    const safeRead = method === 'GET' || method === 'HEAD';
    const retryLimit = resolveRetryLimit(safeRead, retries);
    const maxAttempts = safeRead ? retryLimit : 0;
    let lastError;

    // Attach Bearer token in-memory when Student Portal calls cross-origin Backend API
    // (e.g. dimaserlan.my.id -> trycloudflare.com where cookies are not shared across domains).
    await applyCrossOriginAuth(input, requestOptions);

    for (let attempt = 0; attempt <= maxAttempts; attempt += 1) {
      const outcome = await runAttempt(input, requestOptions, timeoutMs, safeRead, attempt, retryLimit);
      if (!outcome.retry) return outcome.response;
      if (outcome.error) lastError = outcome.error;
    }

    throw new Error('Koneksi ke server LMS terputus. Periksa koneksi internet atau muat ulang halaman.', { cause: lastError });
  };
})();
