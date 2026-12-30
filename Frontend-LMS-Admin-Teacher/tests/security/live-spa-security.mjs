/**
 * live-spa-security.mjs — live security header, origin, and static-exposure
 * checks for the DENSO-LMS Staff SPA (Admin / Teacher / Reviewer).
 *
 * Usage: `npm run test:security:live` (expects Vite/preview running on :5173).
 */

const FRONTEND = process.env.FRONTEND_BASE || 'http://127.0.0.1:5173';
const API = process.env.API_BASE || 'http://127.0.0.1:3001/api/v1';

const results = [];
function check(label, pass, detail = '') {
  const ok = Boolean(pass);
  results.push({ label, pass: ok, detail });
  const suffix = detail ? ` — ${detail}` : '';
  console.log(`  ${ok ? '[PASS]' : '[FAIL]'} ${label}${suffix}`);
}

const rootRes = await fetch(`${FRONTEND}/`);
check('SPA root returns 200', rootRes.status === 200, `HTTP ${rootRes.status}`);

const xfo = rootRes.headers.get('x-frame-options') || '';
const csp = rootRes.headers.get('content-security-policy') || '';
const nosniff = rootRes.headers.get('x-content-type-options') || '';
const referrer = rootRes.headers.get('referrer-policy') || '';

const frameOk = Boolean(xfo) || /frame-ancestors/i.test(csp);
check(
  'SPA sends frame protection (X-Frame-Options or CSP frame-ancestors)',
  frameOk,
  `XFO=${xfo || 'none'}, CSP=${csp ? 'present' : 'none'}`
);
check('SPA sends X-Content-Type-Options: nosniff', /nosniff/i.test(nosniff), `nosniff=${nosniff || 'none'}`);
check('SPA sends Referrer-Policy', Boolean(referrer), `Referrer-Policy=${referrer || 'none'}`);

const envRes = await fetch(`${FRONTEND}/.env`);
const envBody = await envRes.text();
check(
  'SPA does not expose /.env secrets',
  envRes.status >= 400 || !/VITE_|SECRET|PASSWORD|DB_/i.test(envBody),
  `HTTP ${envRes.status}`
);

const gitRes = await fetch(`${FRONTEND}/.git/config`);
const gitBody = await gitRes.text();
check(
  'SPA does not expose /.git/config',
  gitRes.status >= 400 || !/\[core\]|\[remote/i.test(gitBody),
  `HTTP ${gitRes.status}`
);

// Verify backend CORS accepts trusted SPA origin and rejects untrusted origins.
const allowedCors = await fetch(`${API}/courses`, {
  method: 'OPTIONS',
  headers: { Origin: FRONTEND, 'Access-Control-Request-Method': 'GET' },
});
check(
  'Backend CORS permits Staff SPA origin',
  allowedCors.headers.get('access-control-allow-origin') === FRONTEND,
  `ACAO=${allowedCors.headers.get('access-control-allow-origin') || 'none'}`
);

const evilCors = await fetch(`${API}/courses`, {
  method: 'OPTIONS',
  headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'GET' },
});
check(
  'Backend CORS denies arbitrary foreign origin',
  evilCors.headers.get('access-control-allow-origin') !== 'https://evil.example',
  `ACAO=${evilCors.headers.get('access-control-allow-origin') || 'none'}`
);

const passed = results.filter((r) => r.pass).length;
const failed = results.length - passed;
console.log(`  => live-spa-security: ${passed} pass / ${failed} fail`);
process.exit(failed ? 1 : 0);
