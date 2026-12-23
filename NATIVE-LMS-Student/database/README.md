# Student Portal Database (MySQL / MariaDB)

Laravel-style versioned migrations and modular seeders for `dls_student`.

## Structure
- `migrate.php` — Pure PHP PDO CLI runner (`status`, `migrate`, `migrate:fresh`, `seed`, `fresh:seed`)
- `migrations/` — Timestamped MySQL/MariaDB migrations (`YYYY_MM_DD_HHMMSS_action_table.sql`)
- `seeders/`
  - `DatabaseSeeder.php` — Master orchestrator (departments, positions, 15 students, 10 published courses, unique quizzes, varied progress, auto-submit/violation attempts, enrollment requests, activity logs)
  - `ProvisionStudentSeeder.php` — Single student provisioning via `STUDENT_*` env vars
  - `data/catalog.php` — Shared student, course, course-specific quiz bank, and varied progress matrix
- `init-mysql.sql` — Idempotent database bootstrap for Docker MariaDB init

## Commands
```bash
php database/migrate.php status
php database/migrate.php migrate
php database/migrate.php migrate:fresh
php database/migrate.php seed
php database/migrate.php fresh:seed
```
> Default login password for seeded students is their `birth_date` (`YYYY-MM-DD`, e.g. NPK `400001` / `1995-03-14`) unless `SEED_DEMO_PASSWORD` is set.

