/**
 * Shared helper for DENSO-LMS Backend live security & pentest scripts.
 *
 * Targets the local Docker/dev stack by default and can be overridden via
 * environment variables (`API_BASE`, `BACKEND_BASE`, `FRONTEND_BASE`, `PORTAL_BASE`).
 * Does not create output directories on disk.
 */

export const BACKEND = process.env.BACKEND_BASE || 'http://127.0.0.1:3001';
export const API = process.env.API_BASE || `${BACKEND}/api/v1`;
export const FRONTEND = process.env.FRONTEND_BASE || 'http://127.0.0.1:5173';
export const PORTAL = process.env.PORTAL_BASE || 'http://127.0.0.1:8082';

// Seeded demo accounts (NPK / birthdate-as-password).
export const ACCOUNTS = {
  admin: { npk: '100001', password: '1988-04-12', role: 'admin' },
  reviewer: { npk: '200001', password: '1991-08-23', role: 'reviewer' },
  teacher: { npk: '300001', password: '1989-11-05', role: 'teacher' },
  student: { npk: '400001', password: '1995-03-14', role: 'student' },
};

// Trusted origins accepted by Backend CSRF/Origin checks.
export const ORIGINS = {
  staff: FRONTEND,
  student: PORTAL,
};

/**
 * Reads the active JWT secret from Backend `.env` or environment fallback.
 *
 * @returns {Promise<string>} Signing secret string.
 */
export async function loadJwtSecret() {
  const { readFileSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const envPath = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../.env');
  try {
    const env = readFileSync(envPath, 'utf8');
    const match = /^JWT_SECRET=(.+)$/m.exec(env);
    if (match) return match[1].trim().replace(/^["']|["']$/g, '');
  } catch {
    /* fall through */
  }
  return process.env.JWT_SECRET || 'test-secret-for-local-security-tests-only-0123456789';
}

/**
 * Logs in via `POST /api/v1/auth/login` and returns `{ token, user, raw }`.
 *
 * @param {string} npk User NPK.
 * @param {string} password Account password.
 * @param {'staff'|'student'} portal Target portal identifier.
 * @returns {Promise<{token: string, user: object, raw: object}>} Authenticated payload.
 */
export async function login(npk, password, portal = 'staff') {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGINS.staff },
    body: JSON.stringify({ npk, password, portal }),
  });
  const body = await res.json().catch(() => ({}));
  if (res.status !== 200 || !body.token) {
    throw new Error(`login failed for ${npk}: HTTP ${res.status} ${body?.error?.code || ''}`);
  }
  return { token: body.token, user: body.user, raw: body };
}

/**
 * Performs an HTTP JSON request against the Backend API.
 *
 * @param {string} path Route relative to `/api/v1`.
 * @param {object} [opts] Request options (`method`, `token`, `body`, `origin`, `headers`).
 * @returns {Promise<{status: number, json: object|null, headers: Headers}>} Response data.
 */
export async function api(path, { method = 'GET', token, body, origin = ORIGINS.staff, headers = {} } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Origin: origin,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json, headers: res.headers };
}

/**
 * Creates a lightweight check accumulator that reports PASS/FAIL counts to stdout.
 *
 * @param {string} name Test script identifier.
 */
export function createReport(name) {
  const results = [];
  const started = Date.now();
  return {
    check(label, pass, detail = '') {
      const ok = Boolean(pass);
      results.push({ label, pass: ok, detail });
      const suffix = detail ? ` — ${detail}` : '';
      console.log(`  ${ok ? '[PASS]' : '[FAIL]'} ${label}${suffix}`);
      return ok;
    },
    info(label, detail = '') {
      const suffix = detail ? ` — ${detail}` : '';
      console.log(`  [INFO] ${label}${suffix}`);
    },
    get passed() {
      return results.filter((r) => r.pass).length;
    },
    get failed() {
      return results.filter((r) => !r.pass).length;
    },
    finish() {
      const summary = {
        script: name,
        durationMs: Date.now() - started,
        passed: this.passed,
        failed: this.failed,
      };
      console.log(`  => ${name}: ${summary.passed} pass / ${summary.failed} fail (${summary.durationMs}ms)`);
      return summary;
    },
  };
}
