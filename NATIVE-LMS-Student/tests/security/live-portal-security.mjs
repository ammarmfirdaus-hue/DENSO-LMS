/**
 * live-portal-security.mjs — live security checks against the Native PHP Student Portal.
 *
 * Covers: CSRF token exposure & enforcement, SQLi / time-based SQLi on login,
 * session cookie flags (HttpOnly + SameSite), unauthenticated /student redirect,
 * session fixation prevention (session ID rotation on login), security headers
 * (CSP, X-Frame-Options, nosniff), and dotfile non-exposure.
 *
 * Usage: `npm run test:security:live` (expects Student Portal running on :8082).
 */

const PORTAL = process.env.PORTAL_BASE || 'http://127.0.0.1:8082';
const STUDENT = {
  npk: process.env.STUDENT_TEST_NPK || '400001',
  password: process.env.STUDENT_TEST_PASSWORD || '1995-03-14'
};

const results = [];
function check(label, pass, detail = '') {
  const ok = Boolean(pass);
  results.push({ label, pass: ok, detail });
  const suffix = detail ? ` — ${detail}` : '';
  console.log(`  ${ok ? '[PASS]' : '[FAIL]'} ${label}${suffix}`);
}

async function getCsrf(route = '/login') {
  const res = await fetch(`${PORTAL}/?route=${route}`);
  const html = await res.text();
  const match = /name="_csrf" value="([^"]+)"/.exec(html);
  const setCookie = res.headers.getSetCookie?.() ?? [];
  const session = setCookie.find(c => c.startsWith('DLS_STUDENT='))?.split(';')[0];
  return { token: match?.[1], session, status: res.status };
}

async function postLogin(npk, password, token, session) {
  const body = new URLSearchParams({ _csrf: token, npk, password });
  return fetch(`${PORTAL}/?route=/auth/process`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(session ? { Cookie: session } : {})
    },
    body,
    redirect: 'manual'
  });
}

// --- 1. Login page & CSRF token ---
const loginPage = await getCsrf('/login');
check('login page returns 200 with CSRF token', loginPage.status === 200 && Boolean(loginPage.token),
  `HTTP ${loginPage.status}, token ${loginPage.token ? 'found' : 'missing'}`);

// --- 2. SQLi on login NPK ---
const sqliRes = await postLogin("' OR '1'='1' -- ", 'anything', loginPage.token, loginPage.session);
const sqliLocation = sqliRes.headers.get('location') ?? '';
const sqliBypassed = [302, 303].includes(sqliRes.status) && /student/i.test(sqliLocation);
check('SQLi on npk does not bypass login', !sqliBypassed,
  `HTTP ${sqliRes.status}, location ${sqliLocation || 'n/a'}`);

// --- 3. Time-based SQLi probe ---
const t0 = Date.now();
const sleepRes = await postLogin(`${STUDENT.npk}' AND SLEEP(3) -- `, 'x', loginPage.token, loginPage.session);
await sleepRes.text();
const elapsed = Date.now() - t0;
check('time-based SQLi probe not exploitable', elapsed < 3000,
  `response in ${elapsed}ms`);

// --- 4. Session cookie flags ---
const cookieRes = await fetch(`${PORTAL}/?route=/login`);
const sessionCookie = (cookieRes.headers.getSetCookie?.() ?? []).find(c => c.startsWith('DLS_STUDENT=')) ?? '';
const httpOnly = /httponly/i.test(sessionCookie);
const sameSite = /samesite=(lax|strict)/i.test(sessionCookie);
check('session cookie HttpOnly + SameSite', httpOnly && sameSite,
  `HttpOnly=${httpOnly} SameSite=${sameSite}`);

// --- 5. Direct /student access without session ---
const directRes = await fetch(`${PORTAL}/?route=/student`, { redirect: 'manual' });
const directLocation = directRes.headers.get('location') ?? '';
check('direct /student access without session redirects to login',
  [302, 303].includes(directRes.status) && /login/i.test(directLocation),
  `HTTP ${directRes.status}, location ${directLocation || 'n/a'}`);

// --- 6. Login POST without CSRF token rejected ---
const noCsrfRes = await fetch(`${PORTAL}/?route=/auth/process`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ npk: STUDENT.npk, password: STUDENT.password }),
  redirect: 'manual'
});
check('login POST without CSRF token rejected (403)', noCsrfRes.status === 403,
  `HTTP ${noCsrfRes.status}`);

// --- 7. Valid login + session fixation check ---
const validRes = await postLogin(STUDENT.npk, STUDENT.password, loginPage.token, loginPage.session);
const validLocation = validRes.headers.get('location') ?? '';
check('valid login succeeds (redirect to /student or /auth/2fa)',
  [302, 303].includes(validRes.status) && /student|2fa/i.test(validLocation),
  `HTTP ${validRes.status}, location ${validLocation || 'n/a'}`);

const preRes = await fetch(`${PORTAL}/?route=/login`);
const preCookie = (preRes.headers.getSetCookie?.() ?? []).find(c => c.startsWith('DLS_STUDENT='))?.split(';')[0];
const preHtml = await preRes.text();
const preToken = /name="_csrf" value="([^"]+)"/.exec(preHtml)?.[1] ?? '';
const postRes = await postLogin(STUDENT.npk, STUDENT.password, preToken, preCookie);
const postCookie = (postRes.headers.getSetCookie?.() ?? []).find(c => c.startsWith('DLS_STUDENT='))?.split(';')[0];
const rotated = Boolean(preCookie && postCookie) && preCookie.split('=')[1] !== postCookie.split('=')[1];
check('session id rotated on login (no fixation)', rotated,
  rotated ? 'session id changed after login' : 'could not verify session id rotation');

// --- 8. Portal security headers & dotfile protection ---
const headerRes = await fetch(`${PORTAL}/?route=/login`);
const csp = headerRes.headers.get('content-security-policy') ?? '';
const xfo = headerRes.headers.get('x-frame-options') ?? '';
const nosniff = headerRes.headers.get('x-content-type-options') ?? '';
check('portal sets CSP, X-Frame-Options: DENY, nosniff',
  csp.includes("default-src 'self'") && xfo === 'DENY' && /nosniff/i.test(nosniff),
  `CSP=${csp ? 'yes' : 'no'} XFO=${xfo || 'none'} nosniff=${nosniff || 'none'}`);

const envRes = await fetch(`${PORTAL}/.env`);
const envBody = await envRes.text();
check('/.env not served on portal', envRes.status >= 400 || !/^(?:DB_|SSO_|JWT_|APP_ENV|MYSQL_|SQLSRV_|SMTP_)=/m.test(envBody),
  `HTTP ${envRes.status}`);
const gitRes = await fetch(`${PORTAL}/.git/config`);
const gitBody = await gitRes.text();
check('/.git/config not served on portal', gitRes.status >= 400 || !/\[core\]|\[remote/i.test(gitBody),
  `HTTP ${gitRes.status}`);

const passed = results.filter(r => r.pass).length;
const failed = results.length - passed;
console.log(`  => live-portal-security: ${passed} pass / ${failed} fail`);
process.exit(failed ? 1 : 0);
