// Burst N concurrent logins against the backend API, report latency percentiles.
const N = Number(process.env.N || 1000);
const url = process.env.URL || 'http://127.0.0.1:3001/api/v1/auth/login';
const body = JSON.stringify({ npk: process.env.NPK || '100001', password: process.env.PASSWORD || '1988-04-12' });
const times = [];
let ok = 0, fail = 0, limited = 0;
const start = Date.now();
await Promise.all(Array.from({ length: N }, async () => {
  const t0 = process.hrtime.bigint();
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    const dt = Number(process.hrtime.bigint() - t0) / 1e6;
    times.push(dt);
    if (res.status === 200) ok++;
    else if (res.status === 429) limited++;
    else fail++;
  } catch { fail++; }
}));
const total = Date.now() - start;
times.sort((a, b) => a - b);
const p = q => times[Math.min(times.length - 1, Math.floor(times.length * q))].toFixed(0);
console.log(`N=${N} ok=${ok} fail=${fail} limited429=${limited} total=${total}ms p50=${p(0.5)}ms p95=${p(0.95)}ms p99=${p(0.99)}ms`);
