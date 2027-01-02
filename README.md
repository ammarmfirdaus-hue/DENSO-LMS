<div align="center">
  <img src="docs/images/banner.png" alt="DENSO LMS — Enterprise Learning Management System" width="100%" />

  <h1>DENSO LMS — Admin, Teacher &amp; Student Portal</h1>
  <p>
    Enterprise multi-service learning management suite, proctored assessment engine, &amp; dual-database synchronization platform for
    <strong>PT DENSO Manufacturing Indonesia</strong>.
  </p>

  <p>
    <a href="https://github.com/ammarmfirdaus-hue/DENSO-LMS/actions/workflows/ci.yml">
      <img src="https://github.com/ammarmfirdaus-hue/DENSO-LMS/actions/workflows/ci.yml/badge.svg" alt="CI" />
    </a>
    <img src="https://img.shields.io/badge/node-20%2B-4cb782" alt="Node.js 20+" />
    <img src="https://img.shields.io/badge/react-19-5e6ad2" alt="React 19" />
    <img src="https://img.shields.io/badge/php-8.1%2B-777bb4" alt="PHP 8.1+" />
    <img src="https://img.shields.io/badge/databases-SQL%20Server%20%2B%20MySQL-d71920" alt="SQL Server + MySQL" />
    <img src="https://img.shields.io/badge/quality%20gate-SonarQube%20Passed-4cb782" alt="SonarQube Passed" />
  </p>
</div>

---

**DENSO LMS** unifies employee training delivery, competency assessments, certification, and analytics across three coordinated services: an **Express 5 REST API (`:3001`)** backed by **Microsoft SQL Server**, a **React 19 + Vite Admin/Teacher/Reviewer SPA (`:5173`)**, and a **PHP 8.1+ MVC Student Learning Portal (`:8082`)** backed by **MySQL / MariaDB**. Every endpoint, sync pipeline, and assessment flow is hardened with defense-in-depth security and benchmarked for high-concurrency exams.

<div align="center">
  <img src="docs/images/architecture-banner.png" alt="DENSO LMS System Architecture Overview" width="100%" />
</div>

## Features

| Area | Capabilities |
| :--- | :--- |
| **Course & Session Authoring** | Full course lifecycle (`All` / `Specific` participant targeting, Excel course & quiz import, division highlighting, WebP cover uploads), structured `Pretest`, `Module`, and `Post Test` sessions, Rich Text, locked Video (URL/Upload with resume & seek guards), and PDF/Office Canvas Viewer. |
| **Proctored Assessments & Grading** | Question Bank supporting Multiple Choice, Essay, and File Upload with Excel round-trip import/export, weighted overall grading, bulk grade release, and Exambro tab-focus/fullscreen violation enforcement. |
| **4-Role Dynamic RBAC** | Granular matrix (31 permissions across 12 modules) spanning **Administrator**, **Teacher**, **Student**, and external **Reviewer** portals (one-time `SHA-256` email review links with `48h` invite token and `2h` isolated review session). |
| **Real-Time Bulk Queues** | Background job processor (`JobsCenter`) with SSE live progress, pause/resume/retry recovery, automatic idle dismissal, and AES-256-GCM encrypted payloads for user CSV/Excel imports, bulk enrollments, and safe cascade deletions. |
| **High-Scale Concurrency & Perf** | Node.js cluster workers + native `bcrypt` worker-thread pool, SQL Server & MySQL composite indexing, single-flight query caches, gzip preview delivery, and `1,024` PHP CLI workers tuned for concurrent login & exam bursts. |
| **Security & Bilingual UI** | `HS256` JWT in `HttpOnly` SSO cookies (`SameSite=Lax`), Student 2FA (Email OTP + WebAuthn passkeys), Zod schema validation, CSRF tokens, HTML sanitization, rate limiting, and zero-reload `ID` / `EN` switching across all portals. |

---

## Student Learning Portal (PHP 8.1+ MVC)

<div align="center">
  <img src="docs/images/student-mockup.png" alt="DENSO LMS Student Learning Portal Mockup" width="100%" />
</div>

### Highlights
- **Focused Learning Experience:**
  1. **Mandatory & Elective Catalog:** Clear split between assigned courses (`My Course`) and optional discovery (`Catalog`), sequential module completion tracking, and batched SQL queries (`7.8 ms` per dashboard catalog fetch).
  2. **Proctored Exambro Mode:** Enforces fullscreen/visibility monitoring, tab-switch violation counters with auto-submit thresholds, and post-submission answer review.
  3. **2FA & Self-Service Profile:** Supports Email OTP, WebAuthn biometric passkeys, PDF certificate downloads, notification preferences, interactive course forums with nested reply branches, and live Help Chat.
- **Bilingual & Light-First UI:** Instant zero-reload **Indonesian / English** UI translation and responsive light-first surfaces (`LCP 131–253 ms`, `CLS 0.00–0.01`, **A11y `100` / Best Practices `100` / SEO `100`**).
- **Teacher Student Mode:** Teachers can switch seamlessly into the Student Portal preview via signed SSO cookie exchange and return to the Staff SPA cleanly.

---

## Portal & Quality Screenshots

| Admin Dashboard | Published Course Catalog |
| :---: | :---: |
| ![Admin Dashboard](docs/images/admin-dashboard.png) | ![Published Course Catalog](docs/images/admin-courses.png) |

| Course Builder & Detail | Student Home (Light Mode) |
| :---: | :---: |
| ![Course Builder & Detail](docs/images/admin-course-detail.png) | ![Student Home](docs/images/student-dashboard.png) |

| Student My Courses | Student Grades & Certificates |
| :---: | :---: |
| ![Student My Courses](docs/images/student-courses.png) | ![Student Grades](docs/images/student-grades.png) |

<div align="center">
  <p><strong>SonarQube Quality Gate (Passed · 0 Open Issues · 82.6% New / 84.0% Overall Coverage)</strong></p>
  <img src="docs/images/sonarqube-overview.png" alt="SonarQube Quality Gate Overview" width="100%" />
</div>

## Quick Start

### 1. Clone & install dependencies

```bash
git clone https://github.com/ammarmfirdaus-hue/DENSO-LMS.git
cd DENSO-LMS

# Linux / macOS: install dependencies across Backend, Frontend, and Student + prepare .env
./Install-Runtime-All.sh
```

<details>
<summary>Windows / PowerShell alternative</summary>

```bat
Install-Runtime-All.bat
powershell -File Start-All-Migration.ps1
powershell -File Start-All-Datadummy.ps1
Start-All-Server.bat
```

</details>

### 2. Migrate, seed, & start all services

```bash
# Apply SQL Server & MySQL migrations
./Start-All-Migration.sh --local

# (Optional) Seed demo employees, courses, quizzes, and enrollments
./Start-All-Datadummy.sh --local

# Start Backend (:3001), Frontend (:5173), and Student Portal (:8082)
./Start-All-Server.sh --local
```

Or run the entire containerized stack (SQL Server, MySQL, Backend, Frontend `vite preview`, and PHP Student Portal):

```bash
docker compose up -d --build
```

> **Note:** Configure `DB_*`, `STUDENT_DB_*`, `JWT_SECRET`, and `SSO_JWT_SECRET` in `Backend-LMS-Admin-Teacher/.env` and `NATIVE-LMS-Student/.env` before running migrations. See [`docs/SECRETS.md`](docs/SECRETS.md).

## Operations, CLI & Load Testing

```bash
# Check database migration status or apply admin/student migrations
node Backend-LMS-Admin-Teacher/database/migrate.js status
node Backend-LMS-Admin-Teacher/database/migrate.js up admin

# Rebuild minified Tailwind CSS for the Student Portal
cd NATIVE-LMS-Student && npm run build:css

# Seed/reset 2,000 virtual students and run sustained portal load (500 concurrent users)
docker exec -e LOAD_STUDENT_COUNT=2000 denso-lms-student php /app/NATIVE-LMS-Student/scripts/seed-load-test-students.php
VUS=500 DURATION_SEC=30 RAMP_SEC=15 THINK_MS=150 node loadtest/student-load-test.mjs

# Run 150 concurrent end-to-end exams (login -> API -> PHP quiz submission + DB check)
VUS=150 node loadtest/exam-concurrency-test.mjs

# Benchmark REST API throughput & run dynamic OWASP/JWT/XSS security probe
VUS=15 DURATION_SEC=12 THINK_MS=120 node loadtest/node-load-test.mjs
node loadtest/security-probe.mjs http://127.0.0.1:3001
```

## Documentation

- [Architecture Overview](docs/ARCHITECTURE.md) — system boundaries, dual-database sync (`SQL Server` + `MySQL`), SSO cookie flow, and RBAC design.
- [Secrets & Hardening Policy](docs/SECRETS.md) — JWT secrets, AES-256-GCM encryption keys, database credentials, and environment hygiene.
- [Database Migrations Guide](Backend-LMS-Admin-Teacher/database/README.md) — versioned migration runner (`migrate.js`) for admin and student schemas.
- [Load Testing Guide](loadtest/README.md) — zero-dependency Node simulators, k6 profiles, concurrency SLOs, and tuning notes.
- [Postman Collection](postman/DENSO-LMS-Backend.postman_collection.json) — full REST API request collection with local environment ([`DENSO-LMS-Local.postman_environment.json`](postman/DENSO-LMS-Local.postman_environment.json)).
- [Role Flowcharts](docs/flowcharts/) — Draw.io diagrams and exported PNG flows for **Admin**, **Teacher**, **Student**, and **Reviewer**.

## Project Structure

```text
DENSO-LMS/
├── Backend-LMS-Admin-Teacher/   # Express 5 REST API, dual-DB sync, queues, Jest tests
│   ├── src/                     # Config, middleware, routes, services, error pages
│   ├── database/                # Migration runner (migrate.js), migrations, seeders
│   └── tests/                   # Jest feature tests & unit/live security suites
├── Frontend-LMS-Admin-Teacher/  # React 19 + Vite SPA (Admin, Teacher & Reviewer UI)
│   ├── src/                     # Features, shared components, layouts, i18n, styles
│   └── tests/                   # React Testing Library suites & live SPA checks
├── NATIVE-LMS-Student/          # PHP 8.1+ MVC Student Learning Portal
│   ├── Controllers/             # Auth (SSO/2FA/WebAuthn), Courses, Quiz, Forum, Chat
│   ├── Core/ & includes/        # Router, middleware, batched student API, components
│   ├── Views/                   # Responsive light-first views & custom error pages
│   └── tests/                   # PHPUnit suites, JS Jest tests & live portal checks
├── database/                    # Initial MySQL container bootstrap schema (dls_student)
├── deploy/                      # Production nginx, PM2, and docker-compose.scale.yml
├── loadtest/                    # Concurrent exam, sustained portal & security probes
├── postman/                     # Backend API Postman collection & environment
└── docs/                        # Architecture, secrets policy, flowcharts & images/ screenshots
```

## Development & Testing

```bash
# Run unit, feature & live security tests across all 3 projects
(cd Backend-LMS-Admin-Teacher && npm test && npm run test:security:live)
(cd Frontend-LMS-Admin-Teacher && npm test && npm run test:security:live)
(cd NATIVE-LMS-Student && npm test && npm run test:security:live)
docker exec denso-lms-student php /app/NATIVE-LMS-Student/tools/phpunit.phar -c /app/NATIVE-LMS-Student/phpunit.xml

# Generate coverage reports for SonarQube analysis (84.0% coverage, Quality Gate Passed)
(cd Backend-LMS-Admin-Teacher && npm run test:coverage)
(cd Frontend-LMS-Admin-Teacher && npm run test:coverage)
(cd NATIVE-LMS-Student && npm run test:coverage)
```

## Disclaimer & Usage

This repository is an enterprise learning management platform built for **PT DENSO Manufacturing Indonesia**. Demo credentials in seeders are intended strictly for local development and automated testing — rotate all secrets and sample accounts before any production deployment per [`docs/SECRETS.md`](docs/SECRETS.md).

## License

Internal / Enterprise Project — **PT DENSO Manufacturing Indonesia** (`DENSO LMS`). Refer to repository documentation for distribution and usage policy.
