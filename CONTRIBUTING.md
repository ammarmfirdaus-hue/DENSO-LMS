# Contributing to DENSO-LMS

Contribution guide covering local test execution, linters, SonarQube verification, and branch workflow.

---

## 1. Prerequisites

- **Node.js 20+** and npm (Backend & Frontend)
- **PHP 8.1+** (recommended 8.4 with `pdo_sqlite` / `pcov` for tests and coverage) + **Composer**
- **Git**

---

## 2. Repository & Test Structure

```
DENSO-LMS/
├── Backend-LMS-Admin-Teacher/    # Express API (Jest + ESLint + Prettier)
├── Frontend-LMS-Admin-Teacher/   # React SPA (Jest + Vite + ESLint + Prettier)
├── NATIVE-LMS-Student/           # PHP Student Portal (PHPUnit + Jest + PHP-CS-Fixer + PHPCS)
├── deploy/                       # nginx + PM2 + docker-compose scale manifests
├── loadtest/                     # Node & k6 load testing + security probe
├── database/                     # SQL Server & MySQL migrations
└── docs/                         # Architecture, secrets, flowcharts, and implementation paper
```

---

## 3. Running Tests

| Stack | Command | Working Directory |
|---|---|---|
| Backend (Jest) | `npm test` / `npm run test:coverage` | `Backend-LMS-Admin-Teacher/` |
| Backend (security) | `npm run test:security` | `Backend-LMS-Admin-Teacher/` |
| Frontend (Jest + build) | `npm test` / `npm run test:coverage` / `npm run build` | `Frontend-LMS-Admin-Teacher/` |
| Frontend (security) | `npm run test:security` | `Frontend-LMS-Admin-Teacher/` |
| Student Portal (PHPUnit) | `php tools/phpunit.phar -c phpunit.xml` | `NATIVE-LMS-Student/` |
| Student Portal (Jest JS) | `npm test` / `npm run test:coverage` | `NATIVE-LMS-Student/` |

---

## 4. Running Linters & Formatters

### JavaScript (Backend & Frontend)
```bash
npm run lint          # Run ESLint check
npm run lint:fix      # Run ESLint auto-fix
npm run format        # Apply Prettier formatting
npm run format:check  # Check Prettier formatting
```

### PHP (Student Portal)
```bash
composer install      # Install php-cs-fixer and phpcs
composer lint         # Check code style with PHP CS Fixer (dry-run)
composer lint:fix     # Apply PHP CS Fixer changes
composer cs           # Check PSR-12 standards with PHP_CodeSniffer
```

> Configuration files: `eslint.config.js` + `.prettierrc.json` (JS), `.php-cs-fixer.php` + `phpcs.xml` (PHP), `.editorconfig` (root).

---

## 5. SonarQube (Static Analysis)

Local SonarQube runs at `http://127.0.0.1:9000` (project key: `denso-lms`).

```bash
sonar-scanner \
  -Dsonar.projectKey=denso-lms \
  -Dsonar.host.url=http://127.0.0.1:9000 \
  -Dsonar.token=<SONAR_TOKEN>
```

Coverage reports are read from `*/coverage/lcov.info` (JS) and `NATIVE-LMS-Student/coverage-clover.xml` (PHP); run `test:coverage` before scanning.

---

## 6. Automated CI/CD

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push/PR to `main`, `erlan`, `bambas`, and `latihan`:
1. **backend-test** — Backend Jest suite + coverage (`lcov`).
2. **frontend-test** — Frontend Jest suite + `vite build` + coverage (`lcov`).
3. **student-test** — Student Jest (`lcov`) + PHPUnit Clover coverage (`coverage-clover.xml`).
4. **lint** — ESLint + Prettier (JS) and PHP-CS-Fixer + PHPCS (PHP).
5. **sonarqube** — SonarQube analysis (requires `SONAR_HOST_URL` and `SONAR_TOKEN` repository secrets).

---

## 7. Branch Governance

| Branch | Role |
|---|---|
| `main` | Stable branch protected by review & CI status checks |
| `erlan`, `bambas`, `latihan` | Active feature/team working branches |

- Rebase active working branches onto `main` regularly to avoid large merge conflicts.
- Merge into `main` via Pull Requests after all CI checks pass.

---

## 8. Commit Convention

```
feat:     new feature
fix:      bug fix
refactor: code restructuring without behavior change
test:     adding or updating tests
chore:    maintenance tasks, dependencies, or configuration
docs:     documentation updates
```

---

## 9. Pre-Push Checklist

- [ ] `npm test` passes across Backend and Frontend.
- [ ] `php tools/phpunit.phar -c phpunit.xml` and `npm test` pass in `NATIVE-LMS-Student/`.
- [ ] `npm run lint` and `npm run format:check` are clean.
- [ ] Coverage stays above target quality gate thresholds without fake exclusions.
- [ ] Working tree excludes `.env`, `coverage*`, `node_modules/`, and `.scannerwork/`.
