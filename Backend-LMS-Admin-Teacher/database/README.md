# Admin / Teacher / Reviewer Database (SQL Server)

Laravel-style versioned migrations and modular seeders for `DX_LMS_AdminTeacher`.

## Structure

- `migrate.js` — CLI runner (`status`, `migrate`, `migrate:fresh`, `seed`, `fresh:seed`)
- `migrations/` — Timestamped SQL Server migrations (`YYYY_MM_DD_HHMMSS_action_table.sql`)
- `seeders/`
  - `DatabaseSeeder.js` — Master orchestrator (syncs live Student MySQL progress into snapshots & certificates)
  - `OrgUnitSeeder.js` — Departments & positions
  - `CertificateSeeder.js` — Landscape PDF certificates/awards for verified 100% completions
  - `EngagementSeeder.js` — Forum threads/replies/likes, notifications, support chat, activity logs, 14-day dashboard snapshots
  - `AdminAccountSeeder.js` — Single staff account provisioning via `SEED_*` env vars
  - `data/catalog.js` — Staff (7), courses (12), clean geometric WebP covers, and multi-page SOP PDFs
- `init-sqlserver.{sql,sh,js}` — Idempotent container/login bootstrap

## Commands

```bash
npm run db:migrate:status
npm run db:migrate
npm run db:migrate:fresh
npm run db:seed
npm run db:fresh:seed
```

> Run the **Student** `fresh:seed` first so `student_progress_snapshots`, `student_certificates`, and `support_chat_messages` link to live MySQL `student_id`s.
