-- Preserves historical snapshots, course authorship, review trails, and logs when an employee or student account is permanently deleted (idempotent)
IF COL_LENGTH(N'dbo.student_progress_snapshots', N'student_name') IS NULL
  ALTER TABLE dbo.student_progress_snapshots ADD student_name NVARCHAR(150) NULL;
IF COL_LENGTH(N'dbo.student_progress_snapshots', N'student_department') IS NULL
  ALTER TABLE dbo.student_progress_snapshots ADD student_department NVARCHAR(100) NULL;
IF COL_LENGTH(N'dbo.student_progress_snapshots', N'student_position') IS NULL
  ALTER TABLE dbo.student_progress_snapshots ADD student_position NVARCHAR(100) NULL;
IF COL_LENGTH(N'dbo.student_progress_snapshots', N'graded_by_name') IS NULL
  ALTER TABLE dbo.student_progress_snapshots ADD graded_by_name NVARCHAR(150) NULL;
GO

IF COL_LENGTH(N'dbo.courses', N'created_by_name') IS NULL
  ALTER TABLE dbo.courses ADD created_by_name NVARCHAR(150) NULL;
IF COL_LENGTH(N'dbo.courses', N'assigned_trainer_name') IS NULL
  ALTER TABLE dbo.courses ADD assigned_trainer_name NVARCHAR(150) NULL;
IF COL_LENGTH(N'dbo.courses', N'reviewer_name') IS NULL
  ALTER TABLE dbo.courses ADD reviewer_name NVARCHAR(150) NULL;
GO

IF COL_LENGTH(N'dbo.material_submissions', N'submitter_name') IS NULL
  ALTER TABLE dbo.material_submissions ADD submitter_name NVARCHAR(150) NULL;
IF COL_LENGTH(N'dbo.material_submissions', N'reviewer_name') IS NULL
  ALTER TABLE dbo.material_submissions ADD reviewer_name NVARCHAR(150) NULL;
GO

IF COL_LENGTH(N'dbo.activity_logs', N'employee_name') IS NULL
  ALTER TABLE dbo.activity_logs ADD employee_name NVARCHAR(150) NULL;
GO

-- Backfill existing display names from employee_accounts
UPDATE c SET
  c.created_by_name = COALESCE(c.created_by_name, creator.fullname),
  c.assigned_trainer_name = COALESCE(c.assigned_trainer_name, trainer.fullname),
  c.reviewer_name = COALESCE(c.reviewer_name, rev.fullname)
FROM dbo.courses c
LEFT JOIN dbo.employee_accounts creator ON creator.employee_npk = c.created_by
LEFT JOIN dbo.employee_accounts trainer ON trainer.employee_npk = c.assigned_trainer_npk
LEFT JOIN dbo.employee_accounts rev ON rev.employee_npk = c.reviewer_npk;

UPDATE ms SET
  ms.submitter_name = COALESCE(ms.submitter_name, sub.fullname),
  ms.reviewer_name = COALESCE(ms.reviewer_name, rev.fullname)
FROM dbo.material_submissions ms
LEFT JOIN dbo.employee_accounts sub ON sub.employee_npk = ms.submitted_by
LEFT JOIN dbo.employee_accounts rev ON rev.employee_npk = ms.reviewer_npk;

UPDATE s SET s.graded_by_name = COALESCE(s.graded_by_name, g.fullname)
FROM dbo.student_progress_snapshots s
LEFT JOIN dbo.employee_accounts g ON g.employee_npk = s.graded_by
WHERE s.graded_by IS NOT NULL;

UPDATE a SET a.employee_name = COALESCE(a.employee_name, e.fullname)
FROM dbo.activity_logs a
LEFT JOIN dbo.employee_accounts e ON e.employee_npk = a.employee_npk
WHERE a.employee_npk IS NOT NULL;
GO

-- Release NO_ACTION foreign keys on employee_accounts so accounts can be permanently deleted while retaining historical NPK + name snapshots
IF OBJECT_ID(N'dbo.FK_activity_employee', N'F') IS NOT NULL
  ALTER TABLE dbo.activity_logs DROP CONSTRAINT FK_activity_employee;
IF OBJECT_ID(N'dbo.FK_courses_creator', N'F') IS NOT NULL
  ALTER TABLE dbo.courses DROP CONSTRAINT FK_courses_creator;
IF OBJECT_ID(N'dbo.FK_courses_updater', N'F') IS NOT NULL
  ALTER TABLE dbo.courses DROP CONSTRAINT FK_courses_updater;
IF OBJECT_ID(N'dbo.FK_courses_assigned_trainer', N'F') IS NOT NULL
  ALTER TABLE dbo.courses DROP CONSTRAINT FK_courses_assigned_trainer;
IF OBJECT_ID(N'dbo.FK_lms_admin_jobs_creator', N'F') IS NOT NULL
  ALTER TABLE dbo.lms_admin_jobs DROP CONSTRAINT FK_lms_admin_jobs_creator;
IF OBJECT_ID(N'dbo.FK_material_review_links_reviewer', N'F') IS NOT NULL
  ALTER TABLE dbo.material_review_links DROP CONSTRAINT FK_material_review_links_reviewer;
IF OBJECT_ID(N'dbo.FK_material_submissions_submitter', N'F') IS NOT NULL
  ALTER TABLE dbo.material_submissions DROP CONSTRAINT FK_material_submissions_submitter;
IF OBJECT_ID(N'dbo.FK_material_submissions_reviewer', N'F') IS NOT NULL
  ALTER TABLE dbo.material_submissions DROP CONSTRAINT FK_material_submissions_reviewer;
IF OBJECT_ID(N'dbo.FK_student_progress_snapshots_graded_by', N'F') IS NOT NULL
  ALTER TABLE dbo.student_progress_snapshots DROP CONSTRAINT FK_student_progress_snapshots_graded_by;
GO

