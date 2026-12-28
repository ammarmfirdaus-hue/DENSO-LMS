#!/usr/bin/env node
// ============================================================================
// DENSO-LMS — zero-dependency load simulator (Node 20+)
// ----------------------------------------------------------------------------
// Simulates 100+ concurrent virtual users against a running backend and prints
// latency percentiles, throughput (RPS), and error rate with zero npm deps.
//
// Usage:
//   node loadtest/node-load-test.mjs
//   BASE_URL=http://127.0.0.1:3001 VUS=150 DURATION_SEC=45 node loadtest/node-load-test.mjs
//
// Environment variables:
//   BASE_URL       Target API origin (default http://127.0.0.1:3001)
//   VUS            Concurrent virtual users (default 120)
//   DURATION_SEC   Test duration in seconds (default 30)
//   NPK / PASSWORD Login credentials (default seeded admin 100001 / 1988-04-12)
//   THINK_MS       Pause between requests per VU in ms (default 50)
// ============================================================================
import http from 'node:http';

const CONFIG = {
  baseUrl: process.env.BASE_URL || 'http://127.0.0.1:3001',
  vus: Number(process.env.VUS || 120),
  durationSec: Number(process.env.DURATION_SEC || 30),
  npk: process.env.NPK || '100001',
  password: process.env.PASSWORD || '1988-04-12',
  thinkMs: Number(process.env.THINK_MS ?? 50)
};

// Weighted read endpoints verified against the live API.
const ENDPOINTS = [
  { method: 'GET', path: '/api/v1/courses', weight: 35 },
  { method: 'GET', path: '/api/v1/dashboard/summary', weight: 20 },
  { method: 'GET', path: '/api/v1/notifications', weight: 15 },
  { method: 'GET', path: '/api/v1/auth/me', weight: 15 },
  { method: 'GET', path: '/api/v1/certificates', weight: 15 }
];
const TOTAL_WEIGHT = ENDPOINTS.reduce((s, e) => s + e.weight, 0);

// Selects an endpoint proportionally according to configured traffic weights.
function weightedPick() {
  let r = Math.random() * TOTAL_WEIGHT;
  for (const ep of ENDPOINTS) {
    r -= ep.weight;
    if (r <= 0) return ep;
  }
  return ENDPOINTS.at(-1);
}

// Keep-alive agent reuses TCP sockets instead of measuring cold TLS/TCP setup.
const agent = new http.Agent({ keepAlive: true, maxSockets: CONFIG.vus + 40 });

// Executes a single HTTP request and measures wall-clock latency in ms.
function request(method, path, { token, body } = {}) {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    const url = new URL(CONFIG.baseUrl + path);
    const headers = { Accept: 'application/json', 'Accept-Encoding': 'gzip' };
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload = null;
    if (body) {
      payload = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request(
      { hostname: url.hostname, port: url.port, path: url.pathname + url.search, method, headers, agent },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { data += c; });
        res.on('end', () => {
          resolve({ status: res.statusCode, latencyMs: Number(process.hrtime.bigint() - start) / 1e6, body: data });
        });
      }
    );
    req.on('error', (err) => {
      resolve({ status: 0, latencyMs: Number(process.hrtime.bigint() - start) / 1e6, error: err.code || err.message });
    });
    if (payload) req.write(payload);
    req.end();
  });
}

// --- Metrics ----------------------------------------------------------------
const latencies = [];
const perEndpoint = new Map();
const statusCounts = new Map();
let totalRequests = 0;
let totalErrors = 0;
const loginLatencies = [];

// Records status, total counts, and per-endpoint latency samples.
function record(ep, res) {
  totalRequests += 1;
  const isError = res.status === 0 || res.status >= 400;
  if (isError) totalErrors += 1;
  latencies.push(res.latencyMs);
  statusCounts.set(res.status, (statusCounts.get(res.status) || 0) + 1);
  if (!perEndpoint.has(ep)) perEndpoint.set(ep, { count: 0, errors: 0, latencies: [] });
  const stat = perEndpoint.get(ep);
  stat.count += 1;
  if (isError) stat.errors += 1;
  stat.latencies.push(res.latencyMs);
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.min(Math.max(idx, 0), sorted.length - 1)];
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runVirtualUserStep(token, deadline) {
  if (Date.now() >= deadline) return;
  const ep = weightedPick();
  const res = await request(ep.method, ep.path, { token });
  record(ep.path, res);
  if (CONFIG.thinkMs > 0) await sleep(CONFIG.thinkMs);
  await runVirtualUserStep(token, deadline);
}

// --- Virtual User -----------------------------------------------------------
async function virtualUser(_id, deadline) {
  // Log in once per VU and track bcrypt login latency separately.
  const loginStart = process.hrtime.bigint();
  const login = await request('POST', '/api/v1/auth/login', {
    body: { npk: CONFIG.npk, password: CONFIG.password }
  });
  loginLatencies.push(Number(process.hrtime.bigint() - loginStart) / 1e6);
  if (login.status !== 200) {
    record('POST /api/v1/auth/login', login);
    return;
  }
  let token;
  try { token = JSON.parse(login.body).token; } catch { token = null; }
  if (!token) { record('POST /api/v1/auth/login', { status: 500, latencyMs: 0 }); return; }

  await runVirtualUserStep(token, deadline);
}

// --- Runner -----------------------------------------------------------------
async function main() {
  console.log('════════════════════════════════════════════════════════');
  console.log(' DENSO-LMS Load Simulator (zero-dependency)');
  console.log('════════════════════════════════════════════════════════');
  console.log(` Target   : ${CONFIG.baseUrl}`);
  console.log(` VUs      : ${CONFIG.vus} concurrent users`);
  console.log(` Duration : ${CONFIG.durationSec}s`);
  console.log(` Account  : ${CONFIG.npk}`);
  console.log(` Think    : ${CONFIG.thinkMs}ms/request`);
  console.log('────────────────────────────────────────────────────────');

  const deadline = Date.now() + CONFIG.durationSec * 1000;
  const t0 = Date.now();
  await Promise.all(Array.from({ length: CONFIG.vus }, (_, i) => virtualUser(i + 1, deadline)));
  const elapsedSec = (Date.now() - t0) / 1000;

  // --- Summary --------------------------------------------------------------
  const sorted = [...latencies].sort((a, b) => a - b);
  const avg = latencies.length ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;
  const rps = elapsedSec > 0 ? totalRequests / elapsedSec : 0;
  const errRate = totalRequests ? (totalErrors / totalRequests) * 100 : 0;

  console.log('\n RESULTS');
  console.log('────────────────────────────────────────────────────────');
  console.log(` Total requests  : ${totalRequests}`);
  console.log(` Throughput      : ${rps.toFixed(1)} req/s`);
  console.log(` Error rate      : ${errRate.toFixed(2)}%  (${totalErrors} errors)`);
  console.log(` Avg latency     : ${avg.toFixed(1)} ms`);
  console.log(` p50 / p90       : ${percentile(sorted, 50).toFixed(1)} / ${percentile(sorted, 90).toFixed(1)} ms`);
  console.log(` p95 / p99       : ${percentile(sorted, 95).toFixed(1)} / ${percentile(sorted, 99).toFixed(1)} ms`);
  const loginSorted = [...loginLatencies].sort((a, b) => a - b);
  if (loginSorted.length) {
    console.log(` Login p95       : ${percentile(loginSorted, 95).toFixed(1)} ms  (bcrypt CPU-heavy)`);
  }

  console.log('\n Status codes:');
  for (const [code, count] of [...statusCounts.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`   ${code || 'ERR'}  x${count}`);
  }

  console.log('\n Per endpoint (count | avg | p95 | errors):');
  for (const [path, stat] of [...perEndpoint.entries()].sort((a, b) => b[1].count - a[1].count)) {
    const s = [...stat.latencies].sort((a, b) => a - b);
    const a = stat.latencies.length ? stat.latencies.reduce((x, y) => x + y, 0) / stat.latencies.length : 0;
    console.log(`   ${path.padEnd(34)} ${String(stat.count).padStart(5)} | ${a.toFixed(1).padStart(7)} | ${percentile(s, 95).toFixed(1).padStart(7)} | ${stat.errors}`);
  }

  // --- Threshold evaluation -------------------------------------------------
  console.log('\n SLO EVALUATION (p95<500ms, error<1%):');
  const p95 = percentile(sorted, 95);
  console.log(`   p95 ${p95.toFixed(1)}ms  -> ${p95 < 500 ? 'PASS' : 'FAIL (consider scaling / Redis / indexes)'}`);
  console.log(`   err ${errRate.toFixed(2)}% -> ${errRate < 1 ? 'PASS' : 'FAIL (inspect backend logs)'}`);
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
