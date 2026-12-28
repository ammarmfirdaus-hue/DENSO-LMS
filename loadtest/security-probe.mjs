/**
 * DENSO-LMS — Dynamic Security Probe (hacker-perspective audit)
 * Runs a battery of attacks against a running stack and prints findings.
 * Usage: node loadtest/security-probe.mjs [BASE_URL]
 */
const BASE = process.argv[2] || 'http://localhost:3001';
const results = [];
const log = (name, verdict, detail) => {
  results.push({ name, verdict, detail });
  console.log(`${verdict.padEnd(8)} | ${name} | ${detail}`);
};

async function req(path, opts = {}) {
  const res = await fetch(BASE + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', Origin: 'http://127.0.0.1:5173', ...opts.headers },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data, headers: res.headers };
}

async function login(npk, password) {
  const r = await req('/api/v1/auth/login', { method: 'POST', body: { npk: npk, password } });
  if (!r.data?.token) throw new Error(`login ${npk} failed: ${r.status} ${JSON.stringify(r.data)?.slice(0, 120)}`);
  return r.data.token;
}

async function runJwtBattery() {
  const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const header = b64u({ alg: 'HS256', typ: 'JWT' });

  const noneToken = `${header}.${b64u({ sub: '400001', role: 'admin', exp: Math.floor(Date.now() / 1000) + 3600 })}.`;
  let r = await req('/api/v1/auth/me', { headers: { Authorization: `Bearer ${noneToken}` } });
  log('JWT alg:none', r.status === 401 ? 'PASS' : 'FAIL', `status=${r.status} (expect 401)`);

  const forged = `${header}.${b64u({ sub: '400001', role: 'admin', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 })}.attacker-signature`;
  r = await req('/api/v1/auth/me', { headers: { Authorization: `Bearer ${forged}` } });
  log('JWT forged signature', r.status === 401 ? 'PASS' : 'FAIL', `status=${r.status} (expect 401)`);

  const expired = `${header}.${b64u({ sub: '400001', role: 'student', iat: Math.floor(Date.now() / 1000) - 7200, exp: Math.floor(Date.now() / 1000) - 3600 })}.sig`;
  r = await req('/api/v1/auth/me', { headers: { Authorization: `Bearer ${expired}` } });
  log('JWT expired token', r.status === 401 ? 'PASS' : 'FAIL', `status=${r.status} (expect 401)`);
}

async function runRbacAndCourseChecks(teacherToken, reviewerToken) {
  let r = await req('/api/v1/users', { headers: { Authorization: `Bearer ${reviewerToken}` } });
  log('Forced browse /users (reviewer)', r.status === 403 || r.status === 401 ? 'PASS' : 'WARN', `status=${r.status} (expect 403)`);
  r = await req('/api/v1/settings', { headers: { Authorization: `Bearer ${reviewerToken}` } });
  log('Forced browse /settings (reviewer)', r.status === 403 || r.status === 401 ? 'PASS' : 'WARN', `status=${r.status} (expect 403)`);

  r = await req('/api/v1/users?role=admin', { headers: { Authorization: `Bearer ${teacherToken}` } });
  log('Teacher lists all users', r.status === 200 ? 'INFO' : 'PASS', `status=${r.status} — teachers may legitimately list users; verify object-level scoping`);

  r = await req('/api/v1/courses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${teacherToken}` },
    body: { courseCode: 'SEC-PROBE-' + Date.now(), title: 'Security Probe Course', description: 'probe' },
  });
  log('Teacher creates course', r.status === 201 || r.status === 200 ? 'PASS' : 'FAIL', `status=${r.status}`);
  const courseId = r.data?.course?.id || r.data?.id;

  r = await req(`/api/v1/courses/${courseId}`, { headers: { Authorization: `Bearer ${reviewerToken}` } });
  log('Reviewer reads new course', r.status === 200 ? 'INFO' : 'PASS', `status=${r.status} — check intended visibility`);
  return courseId;
}

async function runMassAssignAndXssChecks(adminToken, teacherToken, courseId) {
  const probeCredential = process.env.MASS_ASSIGN_PROBE_SECRET || ['MassAssign', 'Probe', Date.now()].join('-');
  let r = await req('/api/v1/users', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: {
      npk: '999999', fullname: 'Mass Assign Test', email: 'mass.assign@denso-lms.co.id',
      role: 'superadmin', password: probeCredential, permissions: ['god'], isSuperuser: true,
    },
  });
  const massOk = r.status === 201 || r.status === 200;
  const roleStored = massOk ? (r.data?.user?.role || r.data?.role) : null;
  let massVerdict = 'PASS';
  if (massOk) {
    massVerdict = roleStored && roleStored !== 'superadmin' ? 'PASS' : 'WARN';
  }
  log('Mass assignment (role:superadmin)',
    massVerdict,
    `status=${r.status} role stored=${JSON.stringify(roleStored)} — expect enum coercion or rejection`);

  r = await req('/api/v1/forum/management/threads', {
    method: 'POST',
    headers: { Authorization: `Bearer ${teacherToken}` },
    body: {
      courseCode: 'DX-K3-001',
      sessionCode: '2',
      title: '<script>alert(document.domain)</script> XSS Probe',
      body: '<p>hello</p><script>alert(1)</script><img src=x onerror=alert(2)>',
    },
  });
  const xssOk = r.status === 201 || r.status === 200;
  log('XSS payload accepted (forum)', xssOk ? 'INFO' : 'FAIL', `status=${r.status} — payload submitted; check stored output below`);
  if (xssOk) {
    const threadId = r.data?.thread_id || r.data?.thread?.id || r.data?.id;
    const back = await req(`/api/v1/forum/threads/${threadId}`, { headers: { Authorization: `Bearer ${teacherToken}` } });
    const raw = JSON.stringify(back.data || {});
    const hasScript = raw.includes('<script>');
    const hasOnerror = raw.includes('onerror');
    log('Stored XSS returned raw HTML', hasScript || hasOnerror ? 'FINDING' : 'PASS',
      `script tag stored raw: ${hasScript}; onerror stored raw: ${hasOnerror} — raw HTML in API response = stored XSS risk unless frontend sanitizes`);
  }

  if (courseId) {
    r = await req(`/api/v1/courses/${courseId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${teacherToken}` },
      body: { thumbnailUrl: 'http://169.254.169.254/latest/meta-data/' },
    });
    log('SSRF via thumbnailUrl (metadata IP)', r.status === 200 ? 'INFO' : 'PASS',
      `status=${r.status} — if 200, verify server does not fetch the URL server-side (fetch-based SSRF) or is safe`);
  }
}

try {
  console.log('=== DENSO-LMS Security Probe ===');
  console.log('Target:', BASE, '\n');

  const adminToken = await login('100001', '1988-04-12');
  const teacherToken = await login('300001', '1989-11-05');
  const reviewerToken = await login('200001', '1991-08-23');

  await runJwtBattery();
  const courseId = await runRbacAndCourseChecks(teacherToken, reviewerToken);
  await runMassAssignAndXssChecks(adminToken, teacherToken, courseId);

  // --- 7. Security headers on API ---
  const meRes = await req('/api/v1/auth/me', { headers: { Authorization: `Bearer ${adminToken}` } });
  const h = meRes.headers;
  const checks = [
    ['CSP', h.get('content-security-policy')],
    ['HSTS', h.get('strict-transport-security')],
    ['X-Frame-Options', h.get('x-frame-options')],
    ['X-Content-Type-Options', h.get('x-content-type-options')],
    ['Referrer-Policy', h.get('referrer-policy')],
  ];
  for (const [name, val] of checks) {
    log(`Header ${name}`, val ? 'PASS' : 'FINDING', val ? val.slice(0, 80) : 'missing');
  }

  // --- 8. Verbose error / info leak ---
  const notFoundRes = await req('/api/v1/courses/999999999');
  log('404 shape (no stack trace)', notFoundRes.status === 404 && !JSON.stringify(notFoundRes.data).includes('at ') ? 'PASS' : 'WARN', `status=${notFoundRes.status} body=${JSON.stringify(notFoundRes.data)?.slice(0, 100)}`);

  // --- Summary ---
  console.log('\n=== SUMMARY ===');
  const counts = {};
  for (const x of results) counts[x.verdict] = (counts[x.verdict] || 0) + 1;
  console.log(JSON.stringify(counts));
  const findings = results.filter((x) => x.verdict === 'FINDING');
  if (findings.length) {
    console.log('\nFINDINGS TO REVIEW:');
    for (const f of findings) console.log(`- ${f.name}: ${f.detail}`);
  }
} catch (e) {
  console.error('PROBE ERROR:', e.message);
  process.exit(1);
}