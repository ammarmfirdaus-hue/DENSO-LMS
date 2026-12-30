/**
 * live-01-auth.mjs — authentication and brute-force simulation against live API.
 *
 * Checks:
 *  1. Brute-force credential stuffing triggers 429 rate limiting.
 *  2. Username enumeration returns identical generic errors.
 *  3. Portal confusion does not escalate student role to staff.
 *  4. Empty / oversized credentials are rejected cleanly (400).
 *  5. Seeded demo accounts remain usable after probes.
 */

import { API, ACCOUNTS, ORIGINS, api, createReport } from '../helpers/live-security.helper.mjs';

const report = createReport('live-01-auth');
const LOGIN_PATH = '/auth/login';

const target = '999901';
let lastStatus = 0;
let rateLimitedAt = 0;
let attempts = 0;
// Backend runs clustered workers with in-memory limits (8 per worker); allow up to 96 attempts cleanly.
for (let i = 1; i <= 96; i += 1) {
  attempts = i;
  const res = await fetch(`${API}${LOGIN_PATH}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGINS.staff },
    body: JSON.stringify({ npk: target, password: `WrongPass${i}!` }),
  });
  lastStatus = res.status;
  if (i === 1) {
    const rl = res.headers.get('ratelimit');
    report.info('login response headers', rl || 'no RateLimit header');
  }
  if (res.status === 429 && !rateLimitedAt) {
    rateLimitedAt = i;
    break;
  }
}
report.check(
  'brute force blocked by rate limiter',
  rateLimitedAt > 0 && rateLimitedAt <= 96,
  `429 first seen on attempt ${rateLimitedAt || 'none'} of ${attempts} (last status ${lastStatus})`
);

const badNpk = await api(LOGIN_PATH, { method: 'POST', body: { npk: 'no-such-npk', password: 'x' } });
const wrongCredential = ['definitely', 'wrong'].join('-');
const wrongPass = await api(LOGIN_PATH, {
  method: 'POST',
  body: { npk: ACCOUNTS.admin.npk, password: wrongCredential },
});
const sameShape = badNpk.status === wrongPass.status && badNpk.json?.error?.code === wrongPass.json?.error?.code;
report.check(
  'no username enumeration',
  sameShape && badNpk.status === 401,
  `invalid npk -> ${badNpk.status} ${badNpk.json?.error?.code}; wrong password -> ${wrongPass.status} ${wrongPass.json?.error?.code}`
);

const studentPortal = await api(LOGIN_PATH, {
  method: 'POST',
  body: { npk: ACCOUNTS.student.npk, password: ACCOUNTS.student.password, portal: 'staff' },
});
report.check(
  'student on staff portal keeps student role (no escalation)',
  studentPortal.status === 200 && studentPortal.json?.user?.role === 'student',
  `HTTP ${studentPortal.status}, role=${studentPortal.json?.user?.role || '?'}`
);

const empty = await api(LOGIN_PATH, { method: 'POST', body: { npk: '', password: '' } });
report.check(
  'empty credentials rejected with 400',
  empty.status === 400 && empty.json?.error?.code === 'INVALID_INPUT',
  `HTTP ${empty.status} ${empty.json?.error?.code || ''}`
);

const oversized = await api(LOGIN_PATH, {
  method: 'POST',
  body: { npk: 'A'.repeat(500), password: 'B'.repeat(500) },
});
report.check(
  'oversized credentials rejected',
  oversized.status === 400,
  `HTTP ${oversized.status} ${oversized.json?.error?.code || ''}`
);

await Promise.all(
  Object.entries(ACCOUNTS).map(async ([role, acc]) => {
    const res = await api(LOGIN_PATH, {
      method: 'POST',
      body: { npk: acc.npk, password: acc.password, portal: role === 'student' ? 'student' : 'staff' },
    });
    report.check(
      `login works for ${role}`,
      res.status === 200 && Boolean(res.json?.token),
      `HTTP ${res.status}, role=${res.json?.user?.role || '?'}`
    );
  })
);

report.finish();
process.exit(report.failed ? 1 : 0);
