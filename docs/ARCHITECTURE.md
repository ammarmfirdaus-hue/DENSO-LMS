# DENSO-LMS — Architecture & Scalability Strategy

Technical specification covering multi-service topology, data & SSO flows, security posture, and horizontal scaling guidelines for hundreds of concurrent users.

---

## 1. Architecture Overview

DENSO-LMS is an internal multi-service LMS built for manufacturing workforce training across three core runtimes and a **dual-database** topology:

```mermaid
flowchart LR
    A["Admin/Teacher SPA<br/>React 19 + Vite<br/>:5173"] -->|"REST + JWT (HttpOnly cookie)"| B["Backend API<br/>Express 5 + Node 20<br/>:3001"]
    S["Student Portal<br/>PHP 8 MVC<br/>:8082"] -->|"Internal SSO API"| B
    B -->|"mssql (parameterized)"| DB1[("SQL Server<br/>DX_LMS_AdminTeacher")]
    B -->|"mysql2 (catalog sync)"| DB2[("MySQL / MariaDB<br/>dls_student")]
    S -->|"PDO (parameterized)"| DB2
```

| Service | Stack | Port | Database |
|---|---|---|---|
| `Backend-LMS-Admin-Teacher` | Node.js 20+, Express 5, JWT `HS256` | 3001 | SQL Server |
| `Frontend-LMS-Admin-Teacher` | React 19, Vite 7, Tailwind CSS 4 | 5173 | — (REST client) |
| `NATIVE-LMS-Student` | PHP 8.1+ MVC, Tailwind CSS | 8082 | MySQL/MariaDB |

**Dynamic RBAC:** 31 permissions across 8 categories and 4 roles (`admin`, `teacher`, `student`, `reviewer`).

## 2. Data & SSO Flow

- Staff authentication issues `HS256` JWTs in `HttpOnly` SSO cookies (`SameSite=Lax`).
- The PHP Student Portal shares `SSO_JWT_SECRET` with the Backend so SSO tokens verify consistently across portals, while Student accounts also support 2FA (Email OTP and WebAuthn passkeys).
- Background workers synchronize courses, sessions, and published materials from SQL Server into Student MySQL (`student-sync`), and replicate learner progress/quiz snapshots back into SQL Server.
- Heavy workloads (bulk user/enrollment mutations, mail delivery, JSON backups, PDF generation, and 6-hour support chat retention cleanup) run asynchronously inside background workers.

## 3. Built-in Scalability Foundations

| Foundation | Implementation |
|---|---|
| SQL Server connection pool | `pool: { max: 10 }` in `src/config/database.js` |
| HTTP gzip compression | Custom async gzip middleware for JSON >= 1 KB in `src/server.js` |
| Request throttling | `apiLimiter`, `writeLimiter`, `loginLimiter`, `uploadLimiter` |
| Asynchronous workers | `admin-jobs`, mail workers, backup job, support-chat cleanup |
| Indexed hot tables | Composite indexes on forum, notifications, jobs, certificates, dashboard |
| Real-time & pagination | SSE streams (`forum`, `notifications`, `jobs`, `support-chat`) & `paginationMiddleware` |
| Graceful lifecycle | `SIGTERM` connection drain, `/health` probe, `X-Response-Time` header |
| Frontend bundle splitting | Route-level `React.lazy()` and Vite `manualChunks` |

## 4. Scaling Strategy for High Concurrency

### 4.1 Horizontal scaling (primary lever)
Because Node.js runs on one thread per process, run **2 to 4 instances** behind nginx:
- **PM2 cluster mode**: `deploy/pm2/ecosystem.config.js` (`instances: 'max'`).
- **Docker Compose**: `deploy/docker-compose.scale.yml` (replicas + nginx LB).
- **nginx**: `deploy/nginx/denso-lms.conf` (`denso_backend` upstream with `least_conn`, gzip, immutable asset cache).

### 4.2 Distributed cache (Redis)
Rate limiters, support-chat presence, and role-permission caches are currently in-memory per process. Multi-replica deployments should use **Redis** (or sticky sessions at nginx) to keep state synchronized across workers.

### 4.3 Database pool tuning
- Tune `pool.max` in SQL Server (default `10`, raise to `20-30` if connection wait queues appear under load).
- Monitor Student `mysql2` connection pool utilization simultaneously.

### 4.4 Load test baseline (120 concurrent VUs)
Measured with `loadtest/node-load-test.mjs` against a single local instance:
- Fast API handlers: **6.8 ms** p95 latency and **226 req/s** throughput for permitted requests.
- Rate-limiter saturation: single-IP burst hit `apiLimiter` (`600 req/min` per IP), returning `429` for burst traffic from one NAT/proxy IP.
- CPU-bound login: **2621 ms** login p95 under `120` simultaneous bcrypt (cost 12) logons.

**Tuning recommendations**:
- Tune `apiLimiter` threshold or move counters to Redis when users share a corporate NAT gateway.
- Keep `trust proxy` aligned with nginx/Cloudflare hops so real client IPs drive throttling.

## 5. Security Posture Summary

| Area | Control |
|---|---|
| Authentication | `HS256` JWT (`exp`/`iss`/`aud`), `HttpOnly` + `SameSite=Lax` cookies, bcrypt (cost 12), Student 2FA (Email OTP + WebAuthn) |
| Authorization | Dynamic RBAC (`requirePermission`), ownership guards, DB-verified active sessions |
| Injection Defense | Parameterized queries (MSSQL & MySQL), `Zod` schemas, `sanitize-html` & PHP `DOMDocument` allowlist |
| Security Headers | `Helmet` strict CSP, HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` |
| Rate Limiting | `loginLimiter`, `apiLimiter`, `writeLimiter`, `uploadLimiter` |
| Encryption | `AES-256-GCM` for bulk job payloads and encrypted Student public route tokens |
| CSRF & Uploads | CSRF tokens on PHP POST forms, browser origin verification, magic-byte file checks, UUID filenames |

## 6. Verification & Measurement

- **Load testing**: Run `node loadtest/node-load-test.mjs` or `k6 run loadtest/k6/lms-load-test.js`.
- **Target SLOs**: `p95 < 500 ms`, `error rate < 1%`, event loop lag `< 100 ms`.
- **Observability**: Track `X-Response-Time`, `/health`, and structured logs (`app-logger`).

> See [`loadtest/README.md`](../loadtest/README.md) for load-test usage details.
