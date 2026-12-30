/**
 * live-06-session-and-hardening.mjs — SSO cookie flags, JWT tampering,
 * schema strictness, CORS reflection, TRACE/PROPFIND, dotfile hygiene,
 * error leakage, spoofed-MIME upload rejection, and XFF write-limit resilience.
 */

import crypto from 'node:crypto';
import http from 'node:http';
import {
  API,
  BACKEND,
  FRONTEND,
  PORTAL,
  ACCOUNTS,
  ORIGINS,
  api,
  login,
  loadJwtSecret,
  createReport,
} from '../helpers/live-security.helper.mjs';

const report = createReport('live-06-session-and-hardening');

/** Minimal HS256/HS512 JWT signer for verification checks. */
function signJwt(payload, secret, algorithm = 'HS256') {
  const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const data = `${b64url({ alg: algorithm, typ: 'JWT' })}.${b64url(payload)}`;
  const hashName = algorithm === 'HS512' ? 'sha512' : 'sha256';
  const sig = crypto.createHmac(hashName, secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

/** Sends a raw HTTP request (for methods rejected by fetch like TRACE/PROPFIND). */
function rawRequest(port, path, method) {
  return new Promise((resolvePromise, reject) => {
    const url = new URL(BACKEND);
    const req = http.request(
      {
        host: url.hostname,
        port: Number(url.port) || port,
        path,
        method,
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => resolvePromise({ status: res.statusCode, body }));
      }
    );
    req.on('error', reject);
    req.end();
  });
}

// --- 1. Staff SSO cookie flags & HTTPS Secure behavior. ---
const ssoLoginRes = await fetch(`${API}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: ORIGINS.staff },
  body: JSON.stringify({ npk: ACCOUNTS.admin.npk, password: ACCOUNTS.admin.password, portal: 'staff' }),
});
const ssoCookie = (ssoLoginRes.headers.getSetCookie?.() || []).find((c) => c.startsWith('dls_sso=')) || '';
report.check('staff login sets dls_sso cookie', Boolean(ssoCookie), ssoCookie.slice(0, 60));
report.check('dls_sso is HttpOnly', /httponly/i.test(ssoCookie), ssoCookie);
report.check('dls_sso SameSite set', /samesite=(strict|lax)/i.test(ssoCookie), ssoCookie);
report.info('dls_sso Secure flag', /secure/i.test(ssoCookie) ? 'present' : 'absent (local HTTP stack)');

const httpsLogin = await fetch(`${API}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: 'https://portal.example.com' },
  body: JSON.stringify({ npk: ACCOUNTS.admin.npk, password: ACCOUNTS.admin.password, portal: 'staff' }),
});
const httpsCookie = (httpsLogin.headers.getSetCookie?.() || []).find((c) => c.startsWith('dls_sso=')) || '';
report.check(
  'dls_sso gets Secure flag over HTTPS origin',
  /secure/i.test(httpsCookie),
  /secure/i.test(httpsCookie) ? 'Secure present on HTTPS origin' : 'Secure missing'
);

// --- 2. Logout endpoint ---
const session = await login(ACCOUNTS.admin.npk, ACCOUNTS.admin.password, 'staff');
const beforeLogout = await api('/auth/me', { token: session.token });
report.check('token valid before logout', beforeLogout.status === 200, `HTTP ${beforeLogout.status}`);

const logout = await fetch(`${API}/auth/logout`, {
  method: 'POST',
  headers: { Origin: ORIGINS.staff, Authorization: `Bearer ${session.token}` },
});
report.check('logout returns 200/204', [200, 204].includes(logout.status), `HTTP ${logout.status}`);

// --- 3. Deep JWT signature, expiry, and algorithm pinning ---
const secret = await loadJwtSecret();
const student = await login(ACCOUNTS.student.npk, ACCOUNTS.student.password, 'student');
const [headerB64, payloadB64, sigB64] = student.token.split('.');
const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString());

const tampered = `${headerB64}.${Buffer.from(JSON.stringify({ ...claims, role: 'admin' })).toString('base64url')}.${sigB64}`;
const tamperedRes = await api('/auth/me', { headers: { Authorization: `Bearer ${tampered}` } });
report.check(
  'tampered JWT payload without re-signing rejected',
  tamperedRes.status === 401,
  `HTTP ${tamperedRes.status}`
);

const now = Math.floor(Date.now() / 1000);
const expired = signJwt({ ...claims, iat: now - 7200, exp: now - 3600 }, secret);
const expiredRes = await api('/auth/me', { headers: { Authorization: `Bearer ${expired}` } });
report.check('expired token rejected (exp enforced)', expiredRes.status === 401, `HTTP ${expiredRes.status}`);

const hs512 = signJwt({ ...claims }, secret, 'HS512');
const hs512Res = await api('/auth/me', { headers: { Authorization: `Bearer ${hs512}` } });
report.check('HS512 token rejected (algorithms pinned to HS256)', hs512Res.status === 401, `HTTP ${hs512Res.status}`);

// --- 4. Mass assignment on login ---
const massRes = await fetch(`${API}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: FRONTEND },
  body: JSON.stringify({
    npk: ACCOUNTS.teacher.npk,
    password: ACCOUNTS.teacher.password,
    portal: 'staff',
    role: 'admin',
    permissions: ['*'],
    can_access_staff_portal: true,
  }),
});
const massBody = await massRes.json().catch(() => ({}));
report.check(
  'login ignores mass-assigned role field',
  massRes.status === 200 && massBody.user?.role === 'teacher',
  `HTTP ${massRes.status}, role=${massBody.user?.role || '?'}`
);

// --- 5. Strict schema on settings ---
const settingsRes = await api('/settings/api', {
  method: 'PUT',
  token: session.token,
  body: { apiBaseUrl: `${API}`, debugMode: true, superUser: true },
});
report.check(
  'settings PUT rejects unknown fields (strict schema)',
  settingsRes.status === 400,
  `HTTP ${settingsRes.status}`
);

// --- 6. CORS reflection ---
const evilPreflight = await fetch(`${API}/courses`, {
  method: 'OPTIONS',
  headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'GET' },
});
const evilAcao = evilPreflight.headers.get('access-control-allow-origin');
report.check(
  'CORS preflight does not reflect evil origin',
  evilAcao !== 'https://evil.example',
  `ACAO=${evilAcao || 'none'}`
);

const nullPreflight = await fetch(`${API}/courses`, {
  method: 'OPTIONS',
  headers: { Origin: 'null', 'Access-Control-Request-Method': 'GET' },
});
const nullAcao = nullPreflight.headers.get('access-control-allow-origin');
report.check('CORS preflight does not reflect null origin', nullAcao !== 'null', `ACAO=${nullAcao || 'none'}`);

// --- 7. TRACE / unknown HTTP methods ---
const traceRes = await rawRequest(3001, '/api/v1/health', 'TRACE');
report.check(
  'TRACE not echoed (no XST)',
  traceRes.status !== 200 || !/TRACE|User-Agent|Host:/i.test(traceRes.body),
  `HTTP ${traceRes.status}`
);

const propfind = await rawRequest(3001, '/api/v1/courses', 'PROPFIND');
const healthAfter = await rawRequest(3001, '/health', 'GET');
report.check(
  'unknown HTTP method handled without crash',
  [401, 404, 405, 429, 501].includes(propfind.status) && healthAfter.status === 200,
  `PROPFIND HTTP ${propfind.status}, health HTTP ${healthAfter.status}`
);

// --- 8. Dotfile exposure & error hygiene on Backend ---
const envFile = await fetch(`${BACKEND}/.env`);
report.check('/.env not served on backend', envFile.status === 404 || envFile.status === 403, `HTTP ${envFile.status}`);
const gitFile = await fetch(`${BACKEND}/.git/config`);
report.check(
  '/.git/config not served on backend',
  gitFile.status === 404 || gitFile.status === 403,
  `HTTP ${gitFile.status}`
);

const badJson = await fetch(`${API}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: FRONTEND },
  body: '{"npk": "100001", broken',
});
const badJsonBody = await badJson.text();
report.check(
  'malformed JSON returns clean 400 without stack',
  badJson.status === 400 && !/"stack"|\.js:\d+|node:internal/i.test(badJsonBody),
  `HTTP ${badJson.status}`
);

const unknownRoute = await api('/definitely-not-a-route');
report.check(
  'unknown API route returns clean 404 JSON',
  unknownRoute.status === 404 && !/stack/i.test(JSON.stringify(unknownRoute.json ?? '')),
  `HTTP ${unknownRoute.status}`
);

// --- 9. Spoofed MIME upload rejection ---
const form = new FormData();
form.set('image', new Blob(['<html><body><script>alert(1)</script></body></html>'], { type: 'image/png' }), 'evil.png');
form.set('courseCode', 'DX-ISO9-010');
form.set('sessionCode', '37');
form.set('title', 'Spoofed MIME upload probe');
form.set('body', 'Probe upload with a spoofed MIME type.');
const uploadRes = await fetch(`${API}/forum/courses/DX-ISO9-010/sessions/37/threads`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${student.token}`, Origin: PORTAL },
  body: form,
});
report.check(
  'spoofed-MIME upload rejected (not silently accepted)',
  [400, 415].includes(uploadRes.status),
  `HTTP ${uploadRes.status}`
);

// --- 10. XFF rotation vs write limiter (executed last; batched for cluster workers) ---
let limited = 0;
let xffSent = 0;
async function probeXffRotation(offset = 0) {
  if (offset >= 1200 || limited > 0) return;
  const batch = Array.from({ length: 40 }, (_, k) => {
    const i = offset + k;
    return fetch(`${API}/forum/management/threads`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: FRONTEND,
        'X-Forwarded-For': `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`,
      },
      body: JSON.stringify({
        courseCode: 'DX-ISO9-010',
        sessionCode: '37',
        title: `XFF probe ${i}`,
        body: 'rate-limit probe',
      }),
    }).then((r) => r.status);
  });
  const statuses = await Promise.all(batch);
  xffSent += statuses.length;
  limited += statuses.filter((s) => s === 429).length;
  await probeXffRotation(offset + 40);
}
await probeXffRotation(0);
report.check(
  'write limiter survives X-Forwarded-For rotation',
  limited > 0,
  `${limited} x 429 across ${xffSent} rotated-XFF writes`
);

report.finish();
process.exit(report.failed ? 1 : 0);
