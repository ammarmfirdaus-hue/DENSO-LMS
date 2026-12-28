#!/usr/bin/env node
// ============================================================================
// DENSO-LMS — High-Concurrency Login & Simultaneous Exam Simulator
// ----------------------------------------------------------------------------
// Provisions N isolated virtual students (default 150) directly in MySQL,
// exercises:
//   1. Concurrent logins (POST /api/v1/auth/login) while monitoring /health
//   2. Concurrent authenticated API bursts across shared NAT IP
//   3. Concurrent full PHP Student Portal exam journeys (:8082):
//      login + CSRF -> dashboard -> open quiz session -> submit PG answers -> score
// Cleans up all provisioned virtual students and attempts in finally {}.
// ============================================================================
import crypto from 'node:crypto';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../Backend-LMS-Admin-Teacher/package.json', import.meta.url));
const bcrypt = require('bcryptjs');

const VUS = Math.max(10, Math.min(500, Number(process.env.VUS || 150)));
const BACKEND_URL = process.env.BACKEND_URL || 'http://127.0.0.1:3001';
const STUDENT_URL = process.env.STUDENT_URL || 'http://127.0.0.1:8082';
const MYSQL_CONTAINER = process.env.MYSQL_CONTAINER || 'denso-lms-mysql';
const MYSQL_USER = process.env.MYSQL_USER || 'root';
const MYSQL_PASS = process.env.MYSQL_PASS || 'root123';
const MYSQL_DB = process.env.MYSQL_DB || 'dls_student';
const TEST_PASS = '1995-03-14';
const NPK_PREFIX = `LT${crypto.randomInt(100, 899)}`;

const agent = new http.Agent({ keepAlive: true, maxSockets: VUS + 64 });

function runSql(sqlText) {
  return execFileSync(
    '/usr/bin/docker',
    ['exec', '-i', MYSQL_CONTAINER, 'mariadb', `-u${MYSQL_USER}`, `-p${MYSQL_PASS}`, '-N', '-B', MYSQL_DB],
    { input: sqlText, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }
  );
}

function httpReq(baseUrl, method, path, { headers = {}, body = null, jar = null } = {}) {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    const u = new URL(baseUrl + path);
    const reqHeaders = { Accept: '*/*', ...headers };
    if (jar && jar.size > 0) {
      reqHeaders.Cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    }
    let payload = body;
    if (payload && typeof payload === 'object' && !Buffer.isBuffer(payload)) {
      payload = JSON.stringify(payload);
      reqHeaders['Content-Type'] ||= 'application/json';
    }
    if (payload !== null && payload !== undefined) {
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request(
      { hostname: u.hostname, port: u.port, path: u.pathname + u.search, method, headers: reqHeaders, agent, timeout: 30000 },
      (res) => {
        if (jar && Array.isArray(res.headers['set-cookie'])) {
          for (const raw of res.headers['set-cookie']) {
            const pair = raw.split(';', 1)[0];
            const eq = pair.indexOf('=');
            if (eq > 0) {
              const name = pair.slice(0, eq).trim();
              const val = pair.slice(eq + 1).trim();
              if (val === 'deleted' || val === '') jar.delete(name);
              else jar.set(name, val);
            }
          }
        }
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { data += c; });
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            latencyMs: Number(process.hrtime.bigint() - start) / 1e6,
            body: data
          });
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('ETIMEDOUT')));
    req.on('error', (err) => {
      resolve({ status: 0, headers: {}, latencyMs: Number(process.hrtime.bigint() - start) / 1e6, body: '', error: err.code || err.message });
    });
    if (payload !== null && payload !== undefined) req.write(payload);
    req.end();
  });
}

function pct(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.min(Math.max(idx, 0), sorted.length - 1)];
}

function summarize(name, samples, errors, statuses) {
  const s = [...samples].sort((a, b) => a - b);
  const avg = s.length ? s.reduce((a, b) => a + b, 0) / s.length : 0;
  const stSummary = [...statuses.entries()].map(([k, v]) => `${k || 'ERR'}x${v}`).join(' ');
  console.log(
    `  ${name.padEnd(32)} count=${String(s.length).padStart(4)} err=${String(errors).padStart(3)} ` +
    `avg=${avg.toFixed(1).padStart(6)}ms p95=${pct(s, 95).toFixed(1).padStart(6)}ms max=${pct(s, 100).toFixed(1).padStart(6)}ms [${stSummary}]`
  );
}

function track(latArr, statusMap, errCounter, res, isErrFn) {
  latArr.push(res.latencyMs);
  statusMap.set(res.status, (statusMap.get(res.status) || 0) + 1);
  if (isErrFn(res)) errCounter.count += 1;
}

function provisionUsers(courseId, count) {
  const hash = bcrypt.hashSync(TEST_PASS, 12);
  const npks = [];
  const accValues = [];
  for (let i = 1; i <= count; i++) {
    const npk = `${NPK_PREFIX}${String(i).padStart(3, '0')}`;
    npks.push(npk);
    accValues.push(`('${npk}','LoadTest Student ${i}','${npk.toLowerCase()}@loadtest.local','${hash}','active','student','IT','Operator')`);
  }
  const sql = `
INSERT INTO student_accounts (npk, fullname, email, password_hash, status, account_type, department, position_name)
VALUES ${accValues.join(',\n')};
INSERT INTO course_enrollments (student_id, course_id, enrollment_status, progress)
SELECT student_id, ${Number(courseId)}, 'active', 0 FROM student_accounts WHERE npk LIKE '${NPK_PREFIX}%';
`;
  runSql(sql);
  return npks;
}

function cleanupUsers() {
  runSql(`
DELETE a FROM course_quiz_attempts a JOIN student_accounts s ON s.student_id=a.student_id WHERE s.npk LIKE '${NPK_PREFIX}%';
DELETE q FROM course_quiz_attempt_sessions q JOIN student_accounts s ON s.student_id=q.student_id WHERE s.npk LIKE '${NPK_PREFIX}%';
DELETE m FROM material_progress m JOIN student_accounts s ON s.student_id=m.student_id WHERE s.npk LIKE '${NPK_PREFIX}%';
DELETE e FROM course_enrollments e JOIN student_accounts s ON s.student_id=e.student_id WHERE s.npk LIKE '${NPK_PREFIX}%';
DELETE FROM student_accounts WHERE npk LIKE '${NPK_PREFIX}%';
`);
}

function discoverQuiz() {
  const raw = runSql(`
SELECT c.course_id, c.course_code, q.quiz_id,
  GROUP_CONCAT(CONCAT(qq.question_id, ':', qq.correct_option) ORDER BY qq.sort_order SEPARATOR ',') AS qlist
FROM course_quizzes q
JOIN courses c ON c.course_id = q.course_id
JOIN course_quiz_questions qq ON qq.quiz_id = q.quiz_id
WHERE c.status='active' AND q.status='published' AND q.quiz_type='module_quiz'
GROUP BY c.course_id, c.course_code, q.quiz_id
HAVING SUM(CASE WHEN qq.question_type NOT IN ('pg','multiple_choice','pilgan') THEN 1 ELSE 0 END) = 0
   AND COUNT(*) >= 1
ORDER BY q.quiz_id ASC LIMIT 1;
`).trim();
  if (!raw) throw new Error('No published PG module_quiz found for load test');
  const [courseId, courseCode, quizId, qlist] = raw.split('\t');
  const answers = {};
  for (const pair of qlist.split(',')) {
    const [qid, opt] = pair.split(':');
    answers[qid] = opt;
  }
  return { courseId: Number(courseId), courseCode, quizId: Number(quizId), answers };
}

function extractCsrf(html) {
  const m = html.match(/name="_csrf"\s+value="([^"]+)"/i) || html.match(/<meta[^>]+name="csrf-token"[^>]+content="([^"]+)"/i);
  return m ? m[1] : '';
}

function extractQuizSession(html) {
  const m = html.match(/name="_quiz_session"\s+value="([^"]+)"/i);
  return m ? m[1] : '';
}

function formEncode(fields) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) sp.append(k, String(v));
  return sp.toString();
}

async function main() {
  const quiz = discoverQuiz();
  console.log('════════════════════════════════════════════════════════════════════');
  console.log(` DENSO-LMS High-Concurrency Simulation (${VUS} concurrent users)`);
  console.log(` Target Quiz: ${quiz.courseCode} quiz_id=${quiz.quizId} (${Object.keys(quiz.answers).length} PG questions)`);
  console.log('════════════════════════════════════════════════════════════════════');

  let npks = [];
  try {
    const tProv = Date.now();
    npks = provisionUsers(quiz.courseId, VUS);
    console.log(` Provisioned ${npks.length} distinct virtual students in ${Date.now() - tProv}ms.`);

    // -----------------------------------------------------------------------
    // STAGE 1: 150-200 Concurrent Distinct Logins (:3001) + Non-Blocking /health
    // -----------------------------------------------------------------------
    const loginLat = [];
    const loginSt = new Map();
    const loginErr = { count: 0 };
    const healthLat = [];
    const healthSt = new Map();
    const healthErr = { count: 0 };

    const healthState = { stop: false };
    const pollHealth = async () => {
      if (healthState.stop) return;
      const h = await httpReq(BACKEND_URL, 'GET', '/health');
      track(healthLat, healthSt, healthErr, h, r => r.status !== 200);
      await new Promise(r => setTimeout(r, 80));
      await pollHealth();
    };
    const healthLoop = pollHealth();

    const t1 = Date.now();
    const tokens = await Promise.all(npks.map(async (npk) => {
      const res = await httpReq(BACKEND_URL, 'POST', '/api/v1/auth/login', {
        body: { npk, password: TEST_PASS }
      });
      track(loginLat, loginSt, loginErr, res, r => r.status !== 200);
      try { return JSON.parse(res.body).token || null; } catch { return null; }
    }));
    const s1Ms = Date.now() - t1;
    healthState.stop = true;
    await healthLoop;

    console.log(`\n[STAGE 1] ${VUS} Concurrent Logins (:3001/api/v1/auth/login) finished in ${s1Ms}ms`);
    summarize('POST /api/v1/auth/login', loginLat, loginErr.count, loginSt);
    summarize('GET /health during storm', healthLat, healthErr.count, healthSt);

    // -----------------------------------------------------------------------
    // STAGE 2: Concurrent Authenticated API Burst (3 requests per VU = 3*VUS)
    // -----------------------------------------------------------------------
    const apiLat = [];
    const apiSt = new Map();
    const apiErr = { count: 0 };
    const t2 = Date.now();
    await Promise.all(tokens.filter(Boolean).map(async (token) => {
      const eps = ['/api/v1/auth/me', '/api/v1/notifications', '/api/v1/notifications/unread-count'];
      await Promise.all(eps.map(async (ep) => {
        const r = await httpReq(BACKEND_URL, 'GET', ep, {
          headers: { Authorization: `Bearer ${token}`, 'Accept-Encoding': 'gzip' }
        });
        track(apiLat, apiSt, apiErr, r, res => res.status !== 200);
      }));
    }));
    console.log(`\n[STAGE 2] ${tokens.filter(Boolean).length * 3} Concurrent Authenticated API Requests finished in ${Date.now() - t2}ms`);
    summarize('Authenticated API GETs', apiLat, apiErr.count, apiSt);

    // -----------------------------------------------------------------------
    // STAGE 3: Concurrent Full PHP Student Portal Exam Journeys (:8082)
    // -----------------------------------------------------------------------
    const phpLoginLat = []; const phpLoginSt = new Map(); const phpLoginErr = { count: 0 };
    const phpDashLat = []; const phpDashSt = new Map(); const phpDashErr = { count: 0 };
    const phpQuizOpenLat = []; const phpQuizOpenSt = new Map(); const phpQuizOpenErr = { count: 0 };
    const phpQuizSubmitLat = []; const phpQuizSubmitSt = new Map(); const phpQuizSubmitErr = { count: 0 };

    const t3 = Date.now();
    // Phase 3a: All VUS log in cleanly to Student Portal (:8082) & load Dashboard concurrently
    const sessions = await Promise.all(npks.map(async (npk) => {
      const jar = new Map();
      const loginPage = await httpReq(STUDENT_URL, 'GET', '/?route=/login', { jar });
      const csrf = extractCsrf(loginPage.body);
      const authRes = await httpReq(STUDENT_URL, 'POST', '/?route=/auth/process', {
        jar,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: STUDENT_URL },
        body: formEncode({ _csrf: csrf, npk, password: TEST_PASS })
      });
      track(phpLoginLat, phpLoginSt, phpLoginErr, authRes, r => r.status !== 303 && r.status !== 302 && r.status !== 200);

      const dash = await httpReq(STUDENT_URL, 'GET', '/?route=/student', { jar });
      track(phpDashLat, phpDashSt, phpDashErr, dash, r => r.status !== 200 || !r.body.includes('LoadTest Student'));
      return { npk, jar };
    }));

    // Phase 3b: All VUS open the quiz simultaneously (generates _quiz_session + questions)
    const examSessions = await Promise.all(sessions.map(async (s) => {
      const quizPage = await httpReq(
        STUDENT_URL,
        'GET',
        `/?route=/student/quiz&id=${encodeURIComponent(quiz.courseCode)}&type=quiz&quiz_id=${quiz.quizId}`,
        { jar: s.jar }
      );
      const csrf = extractCsrf(quizPage.body);
      const qSession = extractQuizSession(quizPage.body);
      track(phpQuizOpenLat, phpQuizOpenSt, phpQuizOpenErr, quizPage, r => r.status !== 200 || !qSession || !csrf);
      return { ...s, csrf, qSession };
    }));

    // Phase 3c: All VUS submit the exam concurrently at the exact same moment!
    await Promise.all(examSessions.map(async (s) => {
      const formFields = { _csrf: s.csrf, _quiz_session: s.qSession, quiz_id: quiz.quizId };
      for (const [qid, opt] of Object.entries(quiz.answers)) {
        formFields[`answers[${qid}]`] = opt;
      }
      const subRes = await httpReq(
        STUDENT_URL,
        'POST',
        `/?route=/student/quiz&id=${encodeURIComponent(quiz.courseCode)}&type=quiz&quiz_id=${quiz.quizId}`,
        {
          jar: s.jar,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: STUDENT_URL },
          body: formEncode(formFields)
        }
      );
      let ok = (subRes.status === 303 || subRes.status === 302) && String(subRes.headers.location || '').includes('submitted=1');
      if (ok && subRes.headers.location) {
        const resPage = await httpReq(STUDENT_URL, 'GET', '/' + subRes.headers.location.replace(/^\/+/, ''), { jar: s.jar });
        ok = resPage.status === 200 && resPage.body.includes('100');
        subRes.latencyMs += resPage.latencyMs;
      }
      track(phpQuizSubmitLat, phpQuizSubmitSt, phpQuizSubmitErr, subRes, () => !ok);
    }));
    const s3Ms = Date.now() - t3;

    const attemptsRaw = runSql(
      `SELECT COUNT(*) FROM course_quiz_attempts a JOIN student_accounts s ON s.student_id=a.student_id WHERE s.npk LIKE '${NPK_PREFIX}%';`
    ).trim();

    console.log(`\n[STAGE 3] ${VUS} Full Student Portal Logins + Simultaneous Exams (:8082) finished in ${s3Ms}ms`);
    summarize('PHP Login POST /auth/process', phpLoginLat, phpLoginErr.count, phpLoginSt);
    summarize('PHP Student Dashboard GET', phpDashLat, phpDashErr.count, phpDashSt);
    summarize('PHP Open Quiz & Start Session', phpQuizOpenLat, phpQuizOpenErr.count, phpQuizOpenSt);
    summarize('PHP Concurrent Quiz Submit+Grade', phpQuizSubmitLat, phpQuizSubmitErr.count, phpQuizSubmitSt);
    console.log(`  Verified DB recorded attempts   : ${attemptsRaw}/${VUS}`);

    const totalErrs = loginErr.count + healthErr.count + apiErr.count + phpLoginErr.count + phpDashErr.count + phpQuizOpenErr.count + phpQuizSubmitErr.count;
    console.log('\n════════════════════════════════════════════════════════════════════');
    console.log(` OVERALL ERRORS: ${totalErrs}  |  RECORDED ATTEMPTS: ${attemptsRaw}/${VUS}`);
    console.log('════════════════════════════════════════════════════════════════════\n');
    if (totalErrs > 0 || Number(attemptsRaw) !== VUS) process.exitCode = 1;
  } finally {
    if (npks.length) cleanupUsers();
    agent.destroy();
  }
}

try {
  await main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
