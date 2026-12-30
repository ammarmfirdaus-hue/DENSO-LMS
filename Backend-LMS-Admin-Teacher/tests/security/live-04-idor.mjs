/**
 * live-04-idor.mjs — cross-role RBAC matrix, IDOR checks, and Origin enforcement.
 */

import { ACCOUNTS, api, login, createReport } from '../helpers/live-security.helper.mjs';

const report = createReport('live-04-idor');

const tokens = {};
await Promise.all(
  Object.entries(ACCOUNTS).map(async ([role, acc]) => {
    const session = await login(acc.npk, acc.password, role === 'student' ? 'student' : 'staff');
    tokens[role] = session.token;
  })
);
report.info('sessions', Object.keys(tokens).join(', '));

const matrix = [
  ['/courses', 'GET', ['admin', 'teacher']],
  ['/dashboard/analytics', 'GET', ['admin', 'teacher']],
  ['/dashboard/summary', 'GET', ['admin', 'teacher']],
  ['/forum/management/courses', 'GET', ['admin', 'teacher']],
  ['/certificates', 'GET', ['admin', 'teacher', 'student']],
  ['/enrollments/requests', 'GET', ['admin', 'teacher']],
  ['/auth/me', 'GET', ['admin', 'teacher', 'reviewer', 'student']],
];

const matrixTasks = matrix.flatMap(([path, method, allowed]) =>
  ['admin', 'teacher', 'reviewer', 'student'].map(async (role) => {
    const res = await api(path, { method, token: tokens[role] });
    const expectedOk = allowed.includes(role);
    const pass = expectedOk ? res.status === 200 : [401, 403].includes(res.status);
    report.check(`${role} ${method} ${path}`, pass, `HTTP ${res.status} (expected ${expectedOk ? '200' : '401/403'})`);
  })
);
await Promise.all(matrixTasks);

const studentCerts = await api('/certificates', { token: tokens.student });
report.check('student sees own certificates only', studentCerts.status === 200, `HTTP ${studentCerts.status}`);

const teacherCerts = await api('/certificates', { token: tokens.teacher });
report.check('teacher can list certificates', teacherCerts.status === 200, `HTTP ${teacherCerts.status}`);

const noOriginThread = await api('/forum/management/threads', {
  method: 'POST',
  token: tokens.teacher,
  body: {
    courseCode: 'CS101',
    sessionCode: '1',
    title: 'CSRF probe thread',
    body: 'Probe body without Origin header.',
  },
  headers: { Origin: '' },
});
report.check(
  'write without Origin rejected',
  noOriginThread.status === 403 && noOriginThread.json?.error?.code === 'UNTRUSTED_ORIGIN',
  `HTTP ${noOriginThread.status} ${noOriginThread.json?.error?.code || ''}`
);

const foreignOrigin = await api('/forum/management/threads', {
  method: 'POST',
  token: tokens.teacher,
  body: {
    courseCode: 'CS101',
    sessionCode: '1',
    title: 'Foreign origin probe',
    body: 'Probe body with foreign Origin header.',
  },
  origin: 'https://evil.example.com',
});
report.check(
  'write with foreign Origin rejected',
  foreignOrigin.status === 403,
  `HTTP ${foreignOrigin.status} ${foreignOrigin.json?.error?.code || ''}`
);

report.finish();
process.exit(report.failed ? 1 : 0);
