-- BCNF / 1NF / Referential Integrity / Data-Type Normalization Migration (SQL Server)
-- Note: Deliberate audit snapshot columns added by 2026_12_27_000042 (e.g. *_name on deleted-account logs/history) are preserved.

-- 1. Unique constraints on dbo.positions (prevent duplicate position names within a department or globally)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.positions') AND name = N'uq_positions_dept_name')
BEGIN
  WITH dupes AS (
    SELECT position_id, ROW_NUMBER() OVER (PARTITION BY department_id, name ORDER BY position_id) AS rn
    FROM dbo.positions WHERE department_id IS NOT NULL
  )
  DELETE FROM dbo.positions WHERE position_id IN (SELECT position_id FROM dupes WHERE rn > 1);
  CREATE UNIQUE INDEX uq_positions_dept_name ON dbo.positions(department_id, name) WHERE department_id IS NOT NULL;
END;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.positions') AND name = N'uq_positions_global_name')
BEGIN
  WITH dupes AS (
    SELECT position_id, ROW_NUMBER() OVER (PARTITION BY name ORDER BY position_id) AS rn
    FROM dbo.positions WHERE department_id IS NULL
  )
  DELETE FROM dbo.positions WHERE position_id IN (SELECT position_id FROM dupes WHERE rn > 1);
  CREATE UNIQUE INDEX uq_positions_global_name ON dbo.positions(name) WHERE department_id IS NULL;
END;
GO

-- 2. Unique constraint on dbo.course_target_students (course_id, student_npk)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.course_target_students') AND name = N'uq_course_target_student')
   AND NOT EXISTS (SELECT 1 FROM sys.key_constraints WHERE parent_object_id = OBJECT_ID(N'dbo.course_target_students') AND type = 'UQ')
BEGIN
  WITH dupes AS (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY course_id, student_npk ORDER BY id) AS rn
    FROM dbo.course_target_students
  )
  DELETE FROM dbo.course_target_students WHERE id IN (SELECT id FROM dupes WHERE rn > 1);
  ALTER TABLE dbo.course_target_students ADD CONSTRAINT uq_course_target_student UNIQUE (course_id, student_npk);
END;
GO

-- 3. 1NF Fix: normalize courses.prerequisite_course_ids into dbo.course_prerequisites junction table
IF OBJECT_ID(N'dbo.course_prerequisites', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.course_prerequisites (
    course_id BIGINT NOT NULL,
    prerequisite_course_id BIGINT NOT NULL,
    created_at DATETIME2 NOT NULL CONSTRAINT df_course_prereq_created DEFAULT SYSUTCDATETIME(),
    CONSTRAINT pk_course_prerequisites PRIMARY KEY (course_id, prerequisite_course_id),
    CONSTRAINT fk_cprereq_course FOREIGN KEY (course_id) REFERENCES dbo.courses(course_id) ON DELETE CASCADE,
    CONSTRAINT fk_cprereq_prereq FOREIGN KEY (prerequisite_course_id) REFERENCES dbo.courses(course_id) ON DELETE NO ACTION,
    CONSTRAINT ck_course_prereq_not_self CHECK (course_id <> prerequisite_course_id)
  );
  CREATE INDEX idx_course_prereq_target ON dbo.course_prerequisites(prerequisite_course_id);
END;
GO

-- Backfill existing prerequisite_course_ids (JSON array or comma-separated IDs) into dbo.course_prerequisites, then drop column
IF COL_LENGTH(N'dbo.courses', N'prerequisite_course_ids') IS NOT NULL
BEGIN
  INSERT INTO dbo.course_prerequisites (course_id, prerequisite_course_id)
  SELECT DISTINCT c.course_id, target.course_id
  FROM dbo.courses c
  CROSS APPLY (
    SELECT TRY_CAST(j.value AS BIGINT) AS prereq_id
    FROM OPENJSON(
      CASE WHEN ISJSON(c.prerequisite_course_ids) = 1 THEN c.prerequisite_course_ids ELSE N'[]' END
    ) j
    UNION
    SELECT TRY_CAST(LTRIM(RTRIM(s.value)) AS BIGINT) AS prereq_id
    FROM STRING_SPLIT(
      CASE WHEN ISJSON(c.prerequisite_course_ids) = 0 AND c.prerequisite_course_ids IS NOT NULL THEN c.prerequisite_course_ids ELSE N'' END,
      ','
    ) s
  ) parsed
  INNER JOIN dbo.courses target ON target.course_id = parsed.prereq_id
  WHERE parsed.prereq_id IS NOT NULL
    AND target.course_id <> c.course_id
    AND NOT EXISTS (
      SELECT 1 FROM dbo.course_prerequisites cp
      WHERE cp.course_id = c.course_id AND cp.prerequisite_course_id = target.course_id
    );

  DECLARE @dropPrereqSql NVARCHAR(MAX) = N'';
  SELECT @dropPrereqSql += N'ALTER TABLE dbo.courses DROP CONSTRAINT ' + QUOTENAME(dc.name) + N';'
  FROM sys.default_constraints dc
  INNER JOIN sys.columns col ON col.object_id = dc.parent_object_id AND col.column_id = dc.parent_column_id
  WHERE dc.parent_object_id = OBJECT_ID(N'dbo.courses') AND col.name = N'prerequisite_course_ids';
  IF @dropPrereqSql <> N'' EXEC sp_executesql @dropPrereqSql;

  ALTER TABLE dbo.courses DROP COLUMN prerequisite_course_ids;
END;
GO

-- 4. 3NF/BCNF Fix: normalized org master FKs on employee_accounts & courses
IF COL_LENGTH(N'dbo.employee_accounts', N'department_id') IS NULL
  ALTER TABLE dbo.employee_accounts ADD department_id INT NULL;
IF COL_LENGTH(N'dbo.employee_accounts', N'position_id') IS NULL
  ALTER TABLE dbo.employee_accounts ADD position_id INT NULL;
IF COL_LENGTH(N'dbo.employee_accounts', N'plant_id') IS NULL
  ALTER TABLE dbo.employee_accounts ADD plant_id INT NULL;
IF COL_LENGTH(N'dbo.courses', N'target_department_id') IS NULL
  ALTER TABLE dbo.courses ADD target_department_id INT NULL;
GO

UPDATE e SET
  e.department_id = d.department_id,
  e.plant_id = pl.plant_id
FROM dbo.employee_accounts e
LEFT JOIN dbo.departments d ON d.name = e.department
LEFT JOIN dbo.plants pl ON pl.name = e.plant;

UPDATE e SET e.position_id = p.position_id
FROM dbo.employee_accounts e
INNER JOIN dbo.positions p ON p.name = e.position
  AND (p.department_id = e.department_id OR p.department_id IS NULL);

UPDATE c SET c.target_department_id = d.department_id
FROM dbo.courses c
INNER JOIN dbo.departments d ON d.name = c.target_division
WHERE c.target_division IS NOT NULL;
GO

IF OBJECT_ID(N'dbo.fk_emp_department', N'F') IS NULL
  ALTER TABLE dbo.employee_accounts ADD CONSTRAINT fk_emp_department FOREIGN KEY (department_id) REFERENCES dbo.departments(department_id) ON DELETE SET NULL;
IF OBJECT_ID(N'dbo.fk_emp_position', N'F') IS NULL
  ALTER TABLE dbo.employee_accounts ADD CONSTRAINT fk_emp_position FOREIGN KEY (position_id) REFERENCES dbo.positions(position_id) ON DELETE SET NULL;
IF OBJECT_ID(N'dbo.fk_emp_plant', N'F') IS NULL
  ALTER TABLE dbo.employee_accounts ADD CONSTRAINT fk_emp_plant FOREIGN KEY (plant_id) REFERENCES dbo.plants(plant_id) ON DELETE SET NULL;
IF OBJECT_ID(N'dbo.fk_courses_target_dept', N'F') IS NULL
  ALTER TABLE dbo.courses ADD CONSTRAINT fk_courses_target_dept FOREIGN KEY (target_department_id) REFERENCES dbo.departments(department_id) ON DELETE SET NULL;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.employee_accounts') AND name = N'idx_emp_department')
  CREATE INDEX idx_emp_department ON dbo.employee_accounts(department_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.employee_accounts') AND name = N'idx_emp_position')
  CREATE INDEX idx_emp_position ON dbo.employee_accounts(position_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.employee_accounts') AND name = N'idx_emp_plant')
  CREATE INDEX idx_emp_plant ON dbo.employee_accounts(plant_id);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.courses') AND name = N'idx_courses_target_dept')
  CREATE INDEX idx_courses_target_dept ON dbo.courses(target_department_id);
GO

-- 5. Fix INT -> BIGINT data type mismatches to match dbo.courses(course_id BIGINT)
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.courses') AND name = N'recertify_course_id' AND system_type_id <> TYPE_ID(N'bigint'))
  ALTER TABLE dbo.courses ALTER COLUMN recertify_course_id BIGINT NULL;

IF EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.scorm_packages') AND name = N'idx_scorm_packages_course')
  DROP INDEX idx_scorm_packages_course ON dbo.scorm_packages;
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.scorm_packages') AND name = N'course_id' AND system_type_id <> TYPE_ID(N'bigint'))
  ALTER TABLE dbo.scorm_packages ALTER COLUMN course_id BIGINT NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.scorm_packages') AND name = N'idx_scorm_packages_course')
  CREATE INDEX idx_scorm_packages_course ON dbo.scorm_packages(course_id);

IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.xapi_statements') AND name = N'course_id' AND system_type_id <> TYPE_ID(N'bigint'))
  ALTER TABLE dbo.xapi_statements ALTER COLUMN course_id BIGINT NULL;
GO

-- Clean orphan references (if any) before enforcing strict Foreign Keys
UPDATE dbo.courses SET recertify_course_id = NULL
WHERE recertify_course_id IS NOT NULL AND (recertify_course_id = course_id OR recertify_course_id NOT IN (SELECT course_id FROM dbo.courses));
UPDATE dbo.xapi_statements SET course_id = NULL
WHERE course_id IS NOT NULL AND course_id NOT IN (SELECT course_id FROM dbo.courses);
UPDATE dbo.student_certificates SET course_id = NULL
WHERE course_id IS NOT NULL AND course_id NOT IN (SELECT course_id FROM dbo.courses);
UPDATE dbo.material_submissions SET published_material_id = NULL
WHERE published_material_id IS NOT NULL AND published_material_id NOT IN (SELECT material_id FROM dbo.course_materials);
DELETE FROM dbo.scorm_attempts WHERE package_id NOT IN (SELECT package_id FROM dbo.scorm_packages);
DELETE FROM dbo.scorm_packages WHERE course_id NOT IN (SELECT course_id FROM dbo.courses);
DELETE FROM dbo.auth_refresh_sessions WHERE employee_npk NOT IN (SELECT employee_npk FROM dbo.employee_accounts);
DELETE FROM dbo.staff_2fa_email_otps WHERE employee_npk NOT IN (SELECT employee_npk FROM dbo.employee_accounts);
DELETE FROM dbo.support_admin_presence WHERE admin_npk NOT IN (SELECT employee_npk FROM dbo.employee_accounts);
DELETE FROM dbo.lms_role_audit_logs WHERE role_key NOT IN (SELECT role_key FROM dbo.lms_role_definitions);
GO

-- 6. Missing Foreign Keys across operational, SCORM, xAPI, auth, and audit tables
IF OBJECT_ID(N'dbo.fk_courses_recertify', N'F') IS NULL
  ALTER TABLE dbo.courses ADD CONSTRAINT fk_courses_recertify FOREIGN KEY (recertify_course_id) REFERENCES dbo.courses(course_id) ON DELETE NO ACTION;
IF OBJECT_ID(N'dbo.fk_scorm_packages_course', N'F') IS NULL
  ALTER TABLE dbo.scorm_packages ADD CONSTRAINT fk_scorm_packages_course FOREIGN KEY (course_id) REFERENCES dbo.courses(course_id) ON DELETE CASCADE;
IF OBJECT_ID(N'dbo.fk_scorm_attempts_package', N'F') IS NULL
  ALTER TABLE dbo.scorm_attempts ADD CONSTRAINT fk_scorm_attempts_package FOREIGN KEY (package_id) REFERENCES dbo.scorm_packages(package_id) ON DELETE CASCADE;
IF OBJECT_ID(N'dbo.fk_xapi_statements_course', N'F') IS NULL
  ALTER TABLE dbo.xapi_statements ADD CONSTRAINT fk_xapi_statements_course FOREIGN KEY (course_id) REFERENCES dbo.courses(course_id) ON DELETE SET NULL;
IF OBJECT_ID(N'dbo.fk_student_certificates_course', N'F') IS NULL
  ALTER TABLE dbo.student_certificates ADD CONSTRAINT fk_student_certificates_course FOREIGN KEY (course_id) REFERENCES dbo.courses(course_id) ON DELETE SET NULL;
IF OBJECT_ID(N'dbo.fk_material_submissions_published', N'F') IS NULL
  ALTER TABLE dbo.material_submissions ADD CONSTRAINT fk_material_submissions_published FOREIGN KEY (published_material_id) REFERENCES dbo.course_materials(material_id) ON DELETE SET NULL;
IF OBJECT_ID(N'dbo.fk_progress_snapshots_course', N'F') IS NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.student_progress_snapshots WHERE course_code NOT IN (SELECT course_code FROM dbo.courses))
  ALTER TABLE dbo.student_progress_snapshots ADD CONSTRAINT fk_progress_snapshots_course FOREIGN KEY (course_code) REFERENCES dbo.courses(course_code) ON DELETE NO ACTION;
IF OBJECT_ID(N'dbo.fk_refresh_sessions_employee', N'F') IS NULL
  ALTER TABLE dbo.auth_refresh_sessions ADD CONSTRAINT fk_refresh_sessions_employee FOREIGN KEY (employee_npk) REFERENCES dbo.employee_accounts(employee_npk) ON DELETE CASCADE;
IF OBJECT_ID(N'dbo.fk_staff_2fa_otps_employee', N'F') IS NULL
  ALTER TABLE dbo.staff_2fa_email_otps ADD CONSTRAINT fk_staff_2fa_otps_employee FOREIGN KEY (employee_npk) REFERENCES dbo.employee_accounts(employee_npk) ON DELETE CASCADE;
IF OBJECT_ID(N'dbo.fk_support_presence_admin', N'F') IS NULL
  ALTER TABLE dbo.support_admin_presence ADD CONSTRAINT fk_support_presence_admin FOREIGN KEY (admin_npk) REFERENCES dbo.employee_accounts(employee_npk) ON DELETE CASCADE;
IF OBJECT_ID(N'dbo.fk_role_audit_role', N'F') IS NULL
  ALTER TABLE dbo.lms_role_audit_logs ADD CONSTRAINT fk_role_audit_role FOREIGN KEY (role_key) REFERENCES dbo.lms_role_definitions(role_key) ON DELETE CASCADE;
GO

-- 7. Domain CHECK constraints for data integrity
IF OBJECT_ID(N'dbo.ck_courses_validity_positive', N'C') IS NULL
  ALTER TABLE dbo.courses ADD CONSTRAINT ck_courses_validity_positive CHECK (validity_days IS NULL OR validity_days > 0);
IF OBJECT_ID(N'dbo.ck_courses_recert_not_self', N'C') IS NULL
  ALTER TABLE dbo.courses ADD CONSTRAINT ck_courses_recert_not_self CHECK (recertify_course_id IS NULL OR recertify_course_id <> course_id);
IF OBJECT_ID(N'dbo.ck_snapshots_progress_range', N'C') IS NULL
  ALTER TABLE dbo.student_progress_snapshots ADD CONSTRAINT ck_snapshots_progress_range CHECK (progress BETWEEN 0 AND 100);
IF OBJECT_ID(N'dbo.ck_snapshots_score_range', N'C') IS NULL
  ALTER TABLE dbo.student_progress_snapshots ADD CONSTRAINT ck_snapshots_score_range CHECK (score IS NULL OR (score >= 0 AND score <= 100));
IF OBJECT_ID(N'dbo.ck_snapshots_quiz_score_range', N'C') IS NULL
  ALTER TABLE dbo.student_progress_snapshots ADD CONSTRAINT ck_snapshots_quiz_score_range CHECK (quiz_score IS NULL OR (quiz_score >= 0 AND quiz_score <= 100));
IF OBJECT_ID(N'dbo.ck_materials_min_read_nonneg', N'C') IS NULL
  ALTER TABLE dbo.course_materials ADD CONSTRAINT ck_materials_min_read_nonneg CHECK (min_read_minutes >= 0);
IF OBJECT_ID(N'dbo.ck_submissions_min_read_nonneg', N'C') IS NULL
  ALTER TABLE dbo.material_submissions ADD CONSTRAINT ck_submissions_min_read_nonneg CHECK (min_read_minutes >= 0);
GO
