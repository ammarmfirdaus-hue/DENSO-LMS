# Database migrations

The applications use two independent databases and SQL dialects:

| Target | Engine | Connection settings |
| --- | --- | --- |
| Admin/Teacher API | Microsoft SQL Server | `Backend-LMS-Admin-Teacher/.env`: `DB_SERVER`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` |
| Native Student | MySQL 8+ | `Backend-LMS-Admin-Teacher/.env`: `STUDENT_DB_HOST`, `STUDENT_DB_PORT`, `STUDENT_DB_NAME`, `STUDENT_DB_USER`, `STUDENT_DB_PASSWORD` |

Set both databases in the backend `.env` before running the CLI. Keep the runtime accounts (`DB_USER` and `STUDENT_DB_USER`) restricted to application access. The migrator accepts optional, separate DDL credentials: `MIGRATION_DB_USER` / `MIGRATION_DB_PASSWORD` for SQL Server and `MIGRATION_STUDENT_DB_USER` / `MIGRATION_STUDENT_DB_PASSWORD` for MySQL. If unset, it falls back to the matching app credentials, which must then have DDL rights. Databases must already exist; the CLI deliberately does not create databases or change credentials. The Student app `.env` must point to the same MySQL database.

For SQL Server, create a dedicated login/user using an administrative SSMS session, then grant database-scoped migration rights. Replace the password before executing:

```sql
USE master;
GO
IF SUSER_ID(N'dls_lms_migrator') IS NULL
  CREATE LOGIN dls_lms_migrator WITH PASSWORD = N'<STRONG_PASSWORD>', CHECK_POLICY = ON;
GO
USE DX_LMS_AdminTeacher;
GO
IF DATABASE_PRINCIPAL_ID(N'dls_lms_migrator') IS NULL
  CREATE USER dls_lms_migrator FOR LOGIN dls_lms_migrator;
GO
GRANT CREATE TABLE TO dls_lms_migrator;
GRANT ALTER ON SCHEMA::dbo TO dls_lms_migrator;
GRANT REFERENCES ON SCHEMA::dbo TO dls_lms_migrator;
GRANT SELECT ON SCHEMA::dbo TO dls_lms_migrator;
IF OBJECT_ID(N'dbo.schema_migrations', N'U') IS NOT NULL
  GRANT SELECT, INSERT ON dbo.schema_migrations TO dls_lms_migrator;
GO
```

For MySQL, grant migration privileges to a dedicated account on only the Student database (replace host/password as appropriate):

```sql
CREATE USER IF NOT EXISTS 'dls_student_migrator'@'localhost' IDENTIFIED BY '<STRONG_PASSWORD>';
GRANT CREATE, ALTER, INDEX, REFERENCES, SELECT, INSERT, UPDATE ON dls_student.* TO 'dls_student_migrator'@'localhost';
```

Put the migrator credentials in the backend `.env` under the optional names above, then retry `node database/migrate.js up admin` (or `student`). The existing API user can remain restricted to its application permissions. SQL Server migrations are transactional, so a failed SQL Server migration rolls back; MySQL DDL may be partially applied and should be inspected before retrying.

If `schema_migrations` already exists and the CLI reports `SELECT permission was denied` for a table during constraint validation, grant read access to the migration account in SSMS as a database administrator. Keep the tracking table insert grant as well:

```sql
USE DX_LMS_AdminTeacher;
GO
GRANT SELECT ON SCHEMA::dbo TO dls_lms_migrator;
GRANT INSERT ON dbo.schema_migrations TO dls_lms_migrator;
GO
```

Run from the repository root:

```powershell
node database/migrate.js status all
node database/migrate.js up all
```

Run only one database with `admin` or `student` as the final argument. The backend also exposes `npm run db:migrate` and `npm run db:migrate:status` for the Admin/Teacher SQL Server database. Applied filenames are stored separately in each database's `schema_migrations` table. `up` skips recorded migrations; review SQL changes before deploying, and back up production databases first. SQL Server migrations run in a transaction. MySQL commits DDL as required by MySQL and records a migration after successful execution; failed partially applied MySQL DDL must be inspected and repaired before retrying.

## Current application schema inventory

The migration set is based on the tables actually queried by the two current apps and the existing feature migration scripts, rather than the separate legacy `DX_LMS_W_DDL.sql` schema.

### Admin/Teacher SQL Server

- `employee_accounts`: staff identity, credentials, admin/teacher/reviewer role, reviewer profile, `avatar_path`, active status, and timestamps.
- `courses`: catalog, category/status, `enrollment_scope` (`all`/`specific`), `review_status`, course-level reviewer/publish metadata, cover thumbnail path, creator/updater, and assigned trainer.
- `course_target_students`, `course_review_links`: targeted student assignments for `specific` courses and hashed one-use course-level review links.
- `course_sessions`, `course_materials`: course structure (with `session_category`: `pretest`, `modul`, `posttest`) and published learning content (including `original_file_name`).
- `activity_logs`, `student_progress_snapshots`: staff activity and synchronized student progress, automatic quiz scores, editable course scores (0–100), feedback, grader, and grading time.
- `material_submissions`, `material_review_links`: material submission, moderation state, reviewer assignment, hashed one-use review links, comments, and publication reference.
- `forum_threads`, `forum_replies`, `forum_likes`, `forum_session_settings`: real-time discussion, attachments, visibility, likes, and per-session write state.
- `lms_notifications`, `lms_notification_reads`, `lms_notification_email_outbox`: role-targeted and student-specific notifications, per-recipient read state, and retryable email delivery.
- `lms_admin_jobs`, `lms_admin_job_events`: persistent Admin/Teacher bulk queues, ordered per-item results, stop/resume state, and refresh-safe progress. Job payloads are AES-GCM encrypted with a key derived from `JWT_SECRET`; completed jobs clear their payload.
- `lms_system_settings`: Admin-managed shared API URL for the Admin/Teacher portal and Native PHP Student, with editor identity and update timestamp. Student reads it through the public runtime-config endpoint; it stores no Student database credentials.
- `dashboard_daily_snapshots`: daily LMS telemetry snapshots (`snapshot_date`, `scope_key`, course/user/session/material/progress/activity counters) for Chart.js dashboard trends alongside reporting indexes on `activity_logs`, `student_progress_snapshots`, `material_submissions`, and `course_materials`.
- `lms_role_definitions`, `lms_role_permissions`, `lms_role_audit_logs`: configurable RBAC role definitions, granular per-role permission switches, staff-portal access control, and change audit history.
- `schema_migrations`: applied migration versions for this database.

### Student MySQL

- `student_accounts`: Student identity, credentials, profile fields, `avatar_path`, `account_type` (`student` or non-login `teacher_shadow`), status, and timestamps. Teacher study mode uses the shadow identity to preserve course history without changing the SQL Server employee role.
- `courses`, `course_enrollments`: synchronized catalog (including `enrollment_scope`) and per-student enrollment/progress/completion, separate course and quiz scores, feedback, and grading time.
- `course_enrollment_requests`: Student access requests and Teacher recommendations, Admin decision and reason, request history, and a unique generated key that prevents two pending requests for the same student-course pair.
- `course_quizzes`, `course_quiz_questions`, `course_quiz_attempts`: course post-tests and per-session module quizzes (`quiz_type`, `session_id`), multi-type questions (`pg`, `essay`, `file_upload`, `image_path`, `answer_key`), and attempts per student/quiz.
- `course_sessions`, `course_materials`: synchronized course structure/content (including `session_category`: `pretest`, `modul`, `posttest`), unique source IDs, and an active marker that archives removed source materials without erasing learning history.
- `material_progress`: per-student material completion state.
- `activity_logs`: Student activity history.
- `login_rate_limits`: hashed-IP login throttling window and lock state.
- `schema_migrations`: applied migration versions for this database.

Course quiz definitions and attempts are persisted in the Student MySQL database. Admin/Teacher create them through the Backend API; the Native Student portal unlocks them after all active course materials are marked complete. The old pre-test and post-test flows have been removed from the Student experience.

## File structure and migration order

Migrations use Laravel-style sortable names: `YYYY_MM_DD_HHMMSS_action_table.sql`. SQL Server files are under `database/migrations/sqlserver`; MySQL files are under `database/migrations/mysql`. Each table has its own `create_<table>_table` file, and schema changes use `add_...` files. The numeric suffix keeps files written at the same timestamp in deterministic dependency order. The runner only loads files matching this timestamped pattern.

The current Admin/Teacher order is employee accounts; courses; sessions; course materials; activity logs; progress snapshots; forum threads, replies, likes, and session settings; reviewer/trainer fields; material submissions and review links; notifications, reads, email outbox, delivery indexes; grade fields and student-targeted notifications; persistent job and job-event tables; synchronized student quiz score field; then Admin/Teacher API settings. Foreign-key parents are created before their dependent tables.

The current Student order is student accounts; courses; enrollments; sessions; materials; material progress; activity logs; login rate limits; compatibility for catalog-sync source IDs and material types; course grade fields; quiz score on enrollments; course quizzes; ordered quiz questions; unique student quiz attempts; the course material active marker; the account type for Student/teacher-shadow identities; then course enrollment requests. The last migration depends on `student_accounts` and `courses` and must run before using course-access approvals.

Earlier combined SQL migrations were moved intact to `database/migrations/legacy` for reference. The runner maps their recorded filenames to the new per-table files, so an already migrated database does not execute the split schema a second time. Files under `legacy` are not executed. Keep adding timestamped files in dependency order; never edit an applied migration in a shared environment.
