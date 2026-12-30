/**
 * live-03-injection.mjs — stored XSS, SQLi, and payload-size checks against live API.
 * Cleans up test threads via PATCH status=hidden at completion.
 */

import { ACCOUNTS, ORIGINS, api, login, createReport } from '../helpers/live-security.helper.mjs';

const report = createReport('live-03-injection');

const XSS = '<script>alert("DLS-PENTEST-XSS")</script>';
const XSS_SVG = '<svg/onload=alert("DLS-PENTEST-XSS")><img src=x onerror=alert(1)>';
const SQLI = "' AND 1=1--";
const SQLI_TIME = "' AND SLEEP(5)--";

const staff = await login(ACCOUNTS.teacher.npk, ACCOUNTS.teacher.password, 'staff');
const student = await login(ACCOUNTS.student.npk, ACCOUNTS.student.password, 'student');

const courses = await api('/forum/management/courses', { token: staff.token });
const first = courses.json?.sessions?.[0];
if (!first) {
  report.check('found a forum-capable course/session', false, 'no sessions returned');
  report.finish();
  process.exit(1);
}
report.check('found a forum-capable course/session', true, `${first.course_code} / ${first.session_code}`);

const createdThreadIds = [];

const xssThread = await api('/forum/management/threads', {
  method: 'POST',
  token: staff.token,
  body: {
    courseCode: first.course_code,
    sessionCode: String(first.session_code),
    title: `PENTEST ${XSS}`,
    body: `Body with ${XSS_SVG} and ${XSS}`,
  },
});
report.check('staff thread with XSS payload accepted (201)', xssThread.status === 201, `HTTP ${xssThread.status}`);
if (xssThread.status === 201) createdThreadIds.push(xssThread.json?.thread_id);

if (createdThreadIds[0]) {
  const reply = await api(`/forum/threads/${createdThreadIds[0]}/replies`, {
    method: 'POST',
    token: staff.token,
    body: { body: `Reply with ${XSS} and ${SQLI}` },
  });
  report.check('XSS+SQLi reply accepted (201)', reply.status === 201, `HTTP ${reply.status}`);
}

const studentThread = await api('/forum/courses/DX-ISO9-010/sessions/37/threads', {
  method: 'POST',
  token: student.token,
  origin: ORIGINS.student,
  body: { title: `Student ${XSS_SVG}`, body: XSS },
});
report.check(
  'student thread with XSS payload accepted (201)',
  studentThread.status === 201,
  `HTTP ${studentThread.status}`
);
if (studentThread.status === 201) createdThreadIds.push(studentThread.json?.thread_id);

if (createdThreadIds[0]) {
  const detail = await api(`/forum/threads/${createdThreadIds[0]}`, { token: staff.token });
  const title = detail.json?.thread?.title || '';
  const body = detail.json?.thread?.body || '';
  const rawScript = /<script>/i.test(title + body);
  const rawSvg = /<svg/i.test(title + body);
  report.check(
    'stored XSS sanitized in thread',
    !rawScript && !rawSvg,
    `title="${title.slice(0, 60)}" scriptTag=${rawScript} svgTag=${rawSvg}`
  );
  const reply = detail.json?.replies?.[0]?.body || '';
  report.check('stored XSS sanitized in reply', !/<script>/i.test(reply), `reply excerpt="${reply.slice(0, 60)}"`);
}

const sqliCourse = await api(`/forum/courses/${encodeURIComponent(SQLI)}/sessions/${encodeURIComponent(SQLI)}`, {
  token: staff.token,
});
report.check(
  'SQLi in courseCode handled safely',
  [400, 404].includes(sqliCourse.status),
  `HTTP ${sqliCourse.status} ${sqliCourse.json?.error?.code || ''}`
);

const sqliLogin = await api('/auth/login', {
  method: 'POST',
  body: { npk: `${ACCOUNTS.admin.npk}${SQLI}`, password: ACCOUNTS.admin.password },
});
report.check(
  'SQLi in login npk does not authenticate',
  sqliLogin.status === 401,
  `HTTP ${sqliLogin.status} ${sqliLogin.json?.error?.code || ''}`
);

const t0 = Date.now();
await api(`/forum/courses/${encodeURIComponent(SQLI_TIME)}/sessions/${encodeURIComponent(SQLI_TIME)}`, {
  token: staff.token,
});
const elapsed = Date.now() - t0;
report.check('time-based SQLi probe not exploitable', elapsed < 3000, `elapsed ${elapsed}ms`);

const oversized = await api('/forum/management/threads', {
  method: 'POST',
  token: staff.token,
  body: {
    courseCode: first.course_code,
    sessionCode: String(first.session_code),
    title: 'Oversized test thread',
    body: 'A'.repeat(5000),
  },
});
report.check(
  'oversized forum body rejected (400)',
  oversized.status === 400,
  `HTTP ${oversized.status} ${oversized.json?.error?.code || ''}`
);

const profile = await api('/auth/profile', {
  method: 'PUT',
  token: staff.token,
  body: { fullname: `Pentest ${XSS}` },
});
report.check('profile update with XSS payload handled', [200, 400].includes(profile.status), `HTTP ${profile.status}`);

const admin = await login(ACCOUNTS.admin.npk, ACCOUNTS.admin.password, 'staff');
const validThreadIds = createdThreadIds.filter(Boolean);
const hideResults = await Promise.all(
  validThreadIds.map((id) =>
    api(`/forum/${id}/status`, {
      method: 'PATCH',
      token: admin.token,
      body: { status: 'hidden' },
    })
  )
);
const hidden = hideResults.filter((res) => res.status === 200).length;
report.info('cleanup', `hid ${hidden}/${validThreadIds.length} test threads via PATCH status`);

report.finish();
process.exit(report.failed ? 1 : 0);
