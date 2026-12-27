# DENSO-LMS Load Testing

Two options for testing backend scalability across **hundreds of concurrent users**:

| Script | Tool | Prerequisites | Best For |
|---|---|---|---|
| `node-load-test.mjs` | Built-in Node.js | **Zero install** (`node` only) | Quick local API read throughput & p95 baseline |
| `exam-concurrency-test.mjs` | Built-in Node.js | Running Docker stack (`3001`, `8082`, `mysql`) | Full 150-200+ concurrent distinct logins & live exam submissions |
| `student-load-test.mjs` | Built-in Node.js | Seeded LOAD-xxxx students (`scripts/seed-load-test-students.php`) | Sustained thousands-of-students mix: login storm + browse + exam loop |
| `k6/lms-load-test.js` | [k6](https://k6.io) | `k6 run ...` | CI/staging runs, threshold reports |

## 1. High-Concurrency Login & Exam Simulator

Provisions isolated virtual student accounts in MySQL, fires 150-200+ concurrent logins (`:3001`) while monitoring `/health`, blasts authenticated API reads, executes simultaneous PHP Student Portal logins + quiz sessions + exam submissions (`:8082`), verifies 100% persisted attempts, and removes temporary test accounts afterward.

```bash
# Default: 150 concurrent users logging in & taking an exam
VUS=150 node loadtest/exam-concurrency-test.mjs

# Stress test with 200 concurrent users
VUS=200 node loadtest/exam-concurrency-test.mjs
```

## 2. Student Portal Sustained Load Simulator

```bash
# Seed load-test students first (default 300; override with LOAD_STUDENT_COUNT).
# Re-running is idempotent and resets quiz attempts so each run starts fresh:
docker exec -e LOAD_STUDENT_COUNT=2000 denso-lms-student php scripts/seed-load-test-students.php

# Default: 500 concurrent students for 45s (login storm, then browse + exam loop)
VUS=500 node loadtest/student-load-test.mjs

# Thousands of concurrent students:
VUS=2000 DURATION_SEC=90 THINK_MS=150 node loadtest/student-load-test.mjs

# Realistic staggered exam start (students log in over 60s, not all at once):
VUS=2000 DURATION_SEC=90 RAMP_SEC=60 THINK_MS=150 node loadtest/student-load-test.mjs
```

Each virtual student logs in through the PHP portal (CSRF + session), then loops
browse (`/student`, `/student/courses`) and exam submissions (`/student/quiz`)
until the deadline. Reports per-phase p95/p99, RPS, and an SLO verdict
(p95 < 1000 ms, error < 2%). Env vars: `PORTAL`, `VUS`, `DURATION_SEC`, `RAMP_SEC` (0 = all VUs start at once; N = starts spread over N seconds), `THINK_MS`.

## 3. Zero-Dependency API Read Simulator

```bash
# Default: 120 VUs, 30 seconds, seeded admin account
node loadtest/node-load-test.mjs

# Custom: 150 users, 45 seconds
BASE_URL=http://127.0.0.1:3001 VUS=150 DURATION_SEC=45 node loadtest/node-load-test.mjs
```

Supported env vars: `BASE_URL`, `VUS`, `DURATION_SEC`, `NPK`, `PASSWORD`, `THINK_MS`.

Output includes throughput (RPS), error rate, **p50/p90/p95/p99** latencies, separate login latency (bcrypt CPU work), per-endpoint breakdown, and pass/fail checks against target thresholds (p95 < 500 ms, error rate < 1%).

## 4. k6 Suite (CI & Staging)

```bash
# Install k6 (https://k6.io/docs/get-started/installation/)
k6 run loadtest/k6/lms-load-test.js

# Custom target & VUs
BASE_URL=http://127.0.0.1:3001 VUS=150 k6 run loadtest/k6/lms-load-test.js
```

Covers two concurrent scenarios: **login_burst** (ramp 0 to 100+ VUs) and **browse** (100 constant VUs hitting read endpoints). Built-in thresholds fail the run if `p(95) >= 500ms` or error rate `>= 1%`.

## Performance Tuning Applied

| Layer | Setting | Where |
|---|---|---|
| PHP portal | `PHP_CLI_SERVER_WORKERS=1024` (parallel workers, I/O-bound on SSO + MariaDB) | `NATIVE-LMS-Student/Dockerfile`, `docker-compose.yml` |
| PHP portal | opcache CLI: `opcache.enable_cli=1`, 192 MB memory, 20000 files, 16 MB interned strings | `NATIVE-LMS-Student/Dockerfile` CMD flags |
| PHP portal | SSO call timeout `60s` (login-storm p95 without false `error=sso`) | `Controllers/Auth/DX_LMS_M_Auth.php` |
| Backend | `node:cluster` fork of `min(max(2, cpus), 8)` workers + auto-respawn on crash | `src/server.js` |
| Backend | native `bcrypt` (C addon) + worker-thread pool, cost 10 | `src/services/bcrypt-pool.js`, `package.json` |
| Backend | TCP listen backlog `4096` (absorbs login storms) | `src/server.js` |
| Backend | `apiLimiter` 10000 req/min per IP (school NAT safe) | `src/middleware/rate-limit.js` |
| Backend | SQL pool `DB_POOL_MAX=150` per worker | `.env` |
| MySQL (student DB) | `--max-connections=1200`, `--innodb-buffer-pool-size=512M` | `docker-compose.yml` |

## Covered Scenarios

- **Login burst** — exercises native bcrypt cost 10 hashing and JWT issuance under load.
- **Browse** — `GET /courses`, `/dashboard/summary`, `/notifications`, `/certificates`, `/auth/me`.
- **SSE fan-out** — verify manually by opening multiple tabs and monitoring `X-Response-Time`.

## Target SLOs

| Metric | Target |
|---|---|
| p95 latency | < 500 ms |
| p99 latency | < 1000 ms |
| Error rate | < 1% |
| Event loop lag | < 100 ms |

## Interpreting Results

- **High p95 with low errors** -> compute or query bottleneck; add worker replicas (`PM2` cluster / `docker-compose.scale.yml`) or database indexes.
- **High error rate** -> check `logs/backend-error.log`, inspect `pool.max` in `src/config/database.js`, and check rate limits (`429`).
- **High login p95** -> bcrypt is CPU-intensive; the backend uses native `bcrypt` with a worker-thread pool. Scale horizontally across cores if p95 stays high.

> See `docs/ARCHITECTURE.md` for full horizontal scaling guidelines (nginx, PM2, Redis).
