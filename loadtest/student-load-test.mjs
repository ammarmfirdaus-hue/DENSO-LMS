#!/usr/bin/env node
// ============================================================================
// DENSO-LMS — student portal load simulator (zero-dependency, Node 20+)
// ----------------------------------------------------------------------------
// Simulates concurrent students against the PHP portal: login storm, then a
// mixed browse + exam-submission loop until the deadline. Prints latency
// percentiles, throughput, error rate, and an SLO verdict per phase.
//
// Prerequisite: run NATIVE-LMS-Student/scripts/seed-load-test-students.php
// to create the LOAD-xxxx accounts and loadtest/load-students.json.
//
// Usage:
//   node loadtest/student-load-test.mjs
//   VUS=1000 DURATION_SEC=60 node loadtest/student-load-test.mjs
//
// Environment variables:
//   PORTAL         Portal origin (default http://127.0.0.1:8082)
//   VUS            Concurrent virtual students (default 500)
//   DURATION_SEC   Test duration in seconds (default 45)
//   THINK_MS       Pause between actions per VU in ms (default 200)
// ============================================================================
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const CONFIG = {
  portal: process.env.PORTAL || 'http://127.0.0.1:8082',
  vus: Number(process.env.VUS || 500),
  durationSec: Number(process.env.DURATION_SEC || 45),
  rampSec: Number(process.env.RAMP_SEC ?? 0),
  thinkMs: Number(process.env.THINK_MS ?? 200)
};

const manifestPath = resolve(import.meta.dirname, 'load-students.json');
if (!existsSync(manifestPath)) {
  console.error('Missing loadtest/load-students.json — run scripts/seed-load-test-students.php first.');
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const students = manifest.students || [];
const courseCode = manifest.courseCode || 'DX-ISO9-010';
const password = manifest.password || '1995-03-14';

const agent = new http.Agent({ keepAlive: true, maxSockets: CONFIG.vus + 40 });

// Executes one request against the portal and measures wall-clock latency.
function request(method, path, { body, headers = {} } = {}) {
  return new Promise((resolveReq) => {
    const start = process.hrtime.bigint();
    const url = new URL(CONFIG.portal + path);
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method,
        headers: { 'Accept-Encoding': 'identity', ...headers }
      },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { data += c; });
        res.on('end', () => resolveReq({
          status: res.statusCode,
          latencyMs: Number(process.hrtime.bigint() - start) / 1e6,
          headers: res.headers,
          body: data
        }));
      }
    );
    req.on('error', (err) => resolveReq({
      status: 0, latencyMs: Number(process.hrtime.bigint() - start) / 1e6,
      error: err.code || err.message, body: '', headers: {}
    }));
    if (body) req.write(body);
    req.end();
  });
}

// --- Metrics ---------------------------------------------------------------
const metrics = {
  login: { latencies: [], errors: 0, count: 0 },
  browse: { latencies: [], errors: 0, count: 0 },
  exam: { latencies: [], errors: 0, count: 0 }
};
const statusCounts = new Map();
// Tally of login redirect reasons (?error=rate / sso / 1 / invalid) so a
// failed-login storm can be attributed to rate limiting vs SSO timeout vs CSRF.
const loginErrorReasons = new Map();

function record(phase, res) {
  const m = metrics[phase];
  m.count += 1;
  const isError = res.status === 0 || res.status >= 400;
  if (isError) m.errors += 1;
  m.latencies.push(res.latencyMs);
  statusCounts.set(res.status, (statusCounts.get(res.status) || 0) + 1);
  if (phase === 'login' && res.status === 303) {
    const reason = /error=([^&]+)/.exec(String(res.headers.location || ''))?.[1];
    if (reason) loginErrorReasons.set(reason, (loginErrorReasons.get(reason) || 0) + 1);
  }
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.min(Math.max(idx, 0), sorted.length - 1)];
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Extracts the CSRF token embedded in a portal form.
function csrfOf(html) {
  return html.match(/name="_csrf" value="([^"]+)"/)?.[1] || '';
}

// Merges Set-Cookie headers from a response into the running cookie jar,
// mirroring browser behaviour. The portal rotates the session ID
// periodically (requireStudent -> session_regenerate_id), so every response
// must be allowed to update the jar or the next POST carries a stale
// session and fails CSRF verification.
function applyCookies(current, res) {
  const sc = res.headers['set-cookie'];
  if (!sc) return current;
  const jar = new Map();
  for (const part of String(current).split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) jar.set(trimmed.slice(0, eq), trimmed.slice(eq + 1));
  }
  for (const c of Array.isArray(sc) ? sc : [sc]) {
    const [pair] = c.split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

async function executeExamStep(cookie, sessionCsrf) {
  const quizPage = await request('GET', `/?route=/student/quiz&id=${courseCode}&type=quiz`, { headers: { Cookie: cookie } });
  record('browse', quizPage);
  let nextCookie = applyCookies(cookie, quizPage);
  if (quizPage.status !== 200 || !quizPage.body.includes('answers[')) {
    return { cookie: nextCookie, sessionCsrf };
  }
  const qSession = quizPage.body.match(/name="_quiz_session" value="([^"]+)"/)?.[1] || '';
  const qIds = [...quizPage.body.matchAll(/name="answers\[(\d+)\]"/g)].map((m) => m[1]);
  const pageCsrf = csrfOf(quizPage.body);
  const nextCsrf = pageCsrf || sessionCsrf;
  const fields = { _csrf: nextCsrf, _quiz_session: qSession };
  for (const qid of (qIds.length ? qIds : ['1', '2', '3'])) fields[`answers[${qid}]`] = '0';
  const submit = await request('POST', `/?route=/student/quiz&id=${courseCode}&type=quiz`, {
    body: new URLSearchParams(fields).toString(),
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: nextCookie,
      Origin: CONFIG.portal
    }
  });
  record('exam', submit);
  nextCookie = applyCookies(nextCookie, submit);
  return { cookie: nextCookie, sessionCsrf: nextCsrf };
}

async function runStudentLoop(deadline, state, examToggle = 0) {
  if (Date.now() >= deadline) return state;
  const doExam = examToggle % 3 === 0; // ~1 in 3 actions is a quiz submission
  const nextToggle = examToggle + 1;
  let nextState;
  if (doExam) {
    nextState = await executeExamStep(state.cookie, state.sessionCsrf);
  } else {
    const page = await request('GET', nextToggle % 2 === 0 ? '/?route=/student' : '/?route=/student/courses', { headers: { Cookie: state.cookie } });
    record('browse', page);
    nextState = { cookie: applyCookies(state.cookie, page), sessionCsrf: state.sessionCsrf };
  }
  if (CONFIG.thinkMs > 0) await sleep(CONFIG.thinkMs);
  return runStudentLoop(deadline, nextState, nextToggle);
}

// --- Virtual student -------------------------------------------------------
async function virtualStudent(id, deadline) {
  const npk = students[id % students.length];
  let cookie = '';

  // Phase 1: login storm.
  const loginPage = await request('GET', '/?route=/login');
  cookie = applyCookies(cookie, loginPage);
  const token = csrfOf(loginPage.body);
  const loginRes = await request('POST', '/?route=/auth/process', {
    body: new URLSearchParams({ _csrf: token, npk, password }).toString(),
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: cookie,
      Origin: CONFIG.portal
    }
  });
  record('login', loginRes);
  if (loginRes.status === 303 && /error=/.test(String(loginRes.headers.location || ''))) {
    metrics.login.errors += 1; // redirect back to login with an error flag = failed login
  }
  cookie = applyCookies(cookie, loginRes);

  // Phase 2/3: browse + exam loop until the deadline.
  await runStudentLoop(deadline, { cookie, sessionCsrf: token }, 0);
}

// --- Runner ----------------------------------------------------------------
async function main() {
  const rampSuffix = CONFIG.rampSec ? `, staggered over ${CONFIG.rampSec}s ramp` : '';
  console.log('════════════════════════════════════════════════════════');
  console.log(' DENSO-LMS Student Portal Load Simulator');
  console.log('════════════════════════════════════════════════════════');
  console.log(` Target   : ${CONFIG.portal}`);
  console.log(` VUs      : ${CONFIG.vus} concurrent students`);
  console.log(` Duration : ${CONFIG.durationSec}s per student${rampSuffix}`);
  console.log(` Accounts : ${students.length} seeded NPKs (LOAD-xxxx)`);
  console.log('────────────────────────────────────────────────────────');

  const t0 = Date.now();
  // RAMP_SEC spreads VU starts over N seconds — the realistic school shape:
  // students log in over minutes, not all within the same second.
  await Promise.all(Array.from({ length: CONFIG.vus }, (_, i) => {
    const startDelay = CONFIG.rampSec > 0 ? Math.round((i / CONFIG.vus) * CONFIG.rampSec * 1000) : 0;
    const deadline = t0 + startDelay + CONFIG.durationSec * 1000;
    return sleep(startDelay).then(() => virtualStudent(i + 1, deadline));
  }));
  const elapsedSec = (Date.now() - t0) / 1000;

  let total = 0, errors = 0;
  console.log('\n RESULTS');
  console.log('────────────────────────────────────────────────────────');
  for (const [phase, m] of Object.entries(metrics)) {
    const sorted = [...m.latencies].sort((a, b) => a - b);
    const avg = m.latencies.length ? m.latencies.reduce((a, b) => a + b, 0) / m.latencies.length : 0;
    const rps = elapsedSec > 0 ? m.count / elapsedSec : 0;
    total += m.count; errors += m.errors;
    console.log(` ${phase.padEnd(7)} ${String(m.count).padStart(5)} req | ${rps.toFixed(1).padStart(6)} req/s | avg ${avg.toFixed(0).padStart(5)}ms | p95 ${percentile(sorted, 95).toFixed(0).padStart(5)}ms | p99 ${percentile(sorted, 99).toFixed(0).padStart(5)}ms | err ${m.errors}`);
  }
  const errRate = total ? (errors / total) * 100 : 0;
  console.log(`\n Total ${total} requests, error rate ${errRate.toFixed(2)}%`);
  console.log(' Status codes:', [...statusCounts.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c || 'ERR'}x${n}`).join(', '));
  if (loginErrorReasons.size) {
    console.log(' Login failure reasons:', [...loginErrorReasons.entries()].sort((a, b) => b[1] - a[1])
      .map(([r, n]) => `${r}x${n}`).join(', '));
    console.log('   (rate=portal per-account limiter, sso=backend SSO timeout/5xx, 1=bad credentials, invalid=bad input)');
  }

  console.log('\n SLO EVALUATION (login storm p95<5000ms; browse/exam p95<1000ms; error<2%):');
  const loginP95 = percentile([...metrics.login.latencies].sort((a, b) => a - b), 95);
  const steadyP95 = Math.max(
    percentile([...metrics.browse.latencies].sort((a, b) => a - b), 95),
    percentile([...metrics.exam.latencies].sort((a, b) => a - b), 95)
  );
  console.log(`   login p95 ${loginP95.toFixed(0)}ms -> ${loginP95 < 5000 ? 'PASS' : 'FAIL'}`);
  console.log(`   browse/exam p95 ${steadyP95.toFixed(0)}ms -> ${steadyP95 < 1000 ? 'PASS' : 'FAIL'}`);
  console.log(`   err ${errRate.toFixed(2)}% -> ${errRate < 2 ? 'PASS' : 'FAIL'}`);
  console.log('════════════════════════════════════════════════════════\n');

  agent.destroy();
  process.exit(0);
}

try {
  await main();
} catch (err) {
  console.error('Load test error:', err);
  process.exit(1);
}