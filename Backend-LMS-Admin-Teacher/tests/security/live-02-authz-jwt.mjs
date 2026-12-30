/**
 * live-02-authz-jwt.mjs — authorization and JWT tampering checks against live API.
 */

import crypto from 'node:crypto';
import { ACCOUNTS, api, login, loadJwtSecret, createReport } from '../helpers/live-security.helper.mjs';

const report = createReport('live-02-authz-jwt');

/** Minimal HS256/none JWT signer for verification tests. */
function signJwt(payload, secret, algorithm = 'HS256') {
  const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const header = algorithm === 'none' ? { alg: 'none', typ: 'JWT' } : { alg: algorithm, typ: 'JWT' };
  const data = `${b64url(header)}.${b64url(payload)}`;
  if (algorithm === 'none') return `${data}.`;
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

const tokens = {};
await Promise.all(
  Object.entries(ACCOUNTS).map(async ([role, acc]) => {
    const session = await login(acc.npk, acc.password, role === 'student' ? 'student' : 'staff');
    tokens[role] = session.token;
    report.check(`issued token for ${role}`, Boolean(session.token), `role claim=${session.user?.role || '?'}`);
  })
);

const anon = await api('/courses');
report.check('anonymous blocked from /courses', anon.status === 401, `HTTP ${anon.status}`);
const anonMe = await api('/auth/me');
report.check('anonymous blocked from /auth/me', anonMe.status === 401, `HTTP ${anonMe.status}`);

const secret = await loadJwtSecret();

const noneToken = signJwt({ sub: '100001', role: 'admin' }, '', 'none');
const algNone = await api('/auth/me', { headers: { Authorization: `Bearer ${noneToken}` } });
report.check('alg=none token rejected', algNone.status === 401, `HTTP ${algNone.status}`);

const wrongSecret = signJwt({ sub: '100001', role: 'admin' }, 'wrong-secret-99999999999999999999999999999');
const wrongSecretRes = await api('/auth/me', { headers: { Authorization: `Bearer ${wrongSecret}` } });
report.check('wrong-secret token rejected', wrongSecretRes.status === 401, `HTTP ${wrongSecretRes.status}`);

const realClaims = JSON.parse(Buffer.from(tokens.admin.split('.')[1], 'base64url').toString());
const wrongIssuer = signJwt({ ...realClaims, iss: 'attacker-issuer' }, secret);
const wrongIssuerRes = await api('/auth/me', { headers: { Authorization: `Bearer ${wrongIssuer}` } });
report.check('wrong-issuer token rejected', wrongIssuerRes.status === 401, `HTTP ${wrongIssuerRes.status}`);

const wrongAud = signJwt({ ...realClaims, aud: 'attacker-audience' }, secret);
const wrongAudRes = await api('/auth/me', { headers: { Authorization: `Bearer ${wrongAud}` } });
report.check('wrong-audience token rejected', wrongAudRes.status === 401, `HTTP ${wrongAudRes.status}`);

const studentCourses = await api('/courses', { token: tokens.student });
report.check(
  'student token blocked from /courses',
  studentCourses.status === 403 || studentCourses.status === 401,
  `HTTP ${studentCourses.status}`
);

const reviewerDashboard = await api('/dashboard/analytics', { token: tokens.reviewer });
report.check(
  'reviewer checked against dashboard scope',
  [200, 403].includes(reviewerDashboard.status),
  `HTTP ${reviewerDashboard.status} (403 expected if permission missing)`
);

const teacherUsers = await api('/auth/me', { token: tokens.teacher });
report.check('teacher /auth/me works', teacherUsers.status === 200, `HTTP ${teacherUsers.status}`);

const escalated = signJwt({ ...realClaims, role: 'admin', sub: '100001' }, secret);
const escalatedRes = await api('/auth/me', { headers: { Authorization: `Bearer ${escalated}` } });
report.check(
  'self-signed admin token accepted only with valid secret',
  escalatedRes.status === 200,
  `HTTP ${escalatedRes.status}`
);

report.finish();
process.exit(report.failed ? 1 : 0);
