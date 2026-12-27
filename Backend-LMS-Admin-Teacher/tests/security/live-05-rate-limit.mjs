/**
 * live-05-rate-limit.mjs — rate-limit and flood protection checks against live API.
 */

import { API, BACKEND, ORIGINS, createReport } from '../helpers/live-security.helper.mjs';

const report = createReport('live-05-rate-limit');

const readStatuses = [];
const t0 = Date.now();
for (let i = 0; i < 40; i += 1) {
  const res = await fetch(`${API}/courses`, { headers: { Origin: ORIGINS.staff } });
  readStatuses.push(res.status);
}
const readElapsed = Date.now() - t0;
const read429 = readStatuses.filter(s => s === 429).length;
report.check('40 anonymous reads without 429 storm', read429 === 0,
  `${read429} x 429 of 40, ${readElapsed}ms total`);

const probe = await fetch(`${API}/courses`);
const rl = probe.headers.get('ratelimit');
report.check('RateLimit header exposed (draft-8)', Boolean(rl), rl || 'missing');

let write429 = 0;
let writeSent = 0;
for (let offset = 0; offset < 1200 && write429 === 0; offset += 40) {
  const batch = Array.from({ length: 40 }, () =>
    fetch(`${API}/forum/likes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGINS.staff },
      body: JSON.stringify({ targetType: 'thread', targetId: 1 })
    }).then(r => r.status)
  );
  const statuses = await Promise.all(batch);
  writeSent += statuses.length;
  const hit = statuses.filter(s => s === 429).length;
  if (hit > 0 && write429 === 0) {
    report.info('first 429 on write flood', `within first ${writeSent} POSTs`);
  }
  write429 += hit;
}
report.check('write flood triggers 429', write429 > 0,
  `${write429} x 429 across ${writeSent} POSTs`);

const health = await fetch(`${BACKEND}/health`);
report.check('health endpoint healthy after flood', health.status === 200,
  `HTTP ${health.status}`);

report.finish();
process.exit(report.failed ? 1 : 0);
