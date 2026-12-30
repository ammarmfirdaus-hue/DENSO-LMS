/**
 * live-runner.mjs — executes all Backend live security scripts sequentially.
 * Usage: `npm run test:security:live` (requires live API on 127.0.0.1:3001).
 */

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
// Run non-flooding suites first; rate-limit / XFF saturation suites run last.
const scripts = [
  'live-01-auth.mjs',
  'live-02-authz-jwt.mjs',
  'live-03-injection.mjs',
  'live-04-idor.mjs',
  'live-06-session-and-hardening.mjs',
  'live-05-rate-limit.mjs',
];

let passed = 0;
const failed = [];

for (const script of scripts) {
  console.log(`\n=== ${script} ===`);
  const res = spawnSync(process.execPath, [join(dir, script)], { stdio: 'inherit' });
  if (res.status === 0) {
    passed += 1;
  } else {
    failed.push(script);
  }
}

console.log(`\nBackend live security suites: ${passed}/${scripts.length} passed`);
if (failed.length) {
  console.error(`Failed suites: ${failed.join(', ')}`);
  process.exit(1);
}
