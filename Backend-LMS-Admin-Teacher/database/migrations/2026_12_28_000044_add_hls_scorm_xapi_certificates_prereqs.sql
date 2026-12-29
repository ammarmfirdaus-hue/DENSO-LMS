-- Adds HLS manifest tracking, SCORM/xAPI tracking, Certificate QR verification, Expiry & Prerequisites.
IF COL_LENGTH(N'dbo.material_submissions', N'hls_manifest_path') IS NULL
  ALTER TABLE dbo.material_submissions ADD hls_manifest_path NVARCHAR(500) NULL;
IF COL_LENGTH(N'dbo.course_materials', N'hls_manifest_path') IS NULL
  ALTER TABLE dbo.course_materials ADD hls_manifest_path NVARCHAR(500) NULL;

IF COL_LENGTH(N'dbo.courses', N'validity_days') IS NULL
  ALTER TABLE dbo.courses ADD validity_days INT NULL;
IF COL_LENGTH(N'dbo.courses', N'prerequisite_course_ids') IS NULL
  ALTER TABLE dbo.courses ADD prerequisite_course_ids NVARCHAR(MAX) NULL;
IF COL_LENGTH(N'dbo.courses', N'recertify_course_id') IS NULL
  ALTER TABLE dbo.courses ADD recertify_course_id INT NULL;

IF COL_LENGTH(N'dbo.student_certificates', N'verification_code') IS NULL
  ALTER TABLE dbo.student_certificates ADD verification_code VARCHAR(64) NULL;
IF COL_LENGTH(N'dbo.student_certificates', N'expires_at') IS NULL
  ALTER TABLE dbo.student_certificates ADD expires_at DATETIME2 NULL;
IF COL_LENGTH(N'dbo.student_certificates', N'recert_notified_at') IS NULL
  ALTER TABLE dbo.student_certificates ADD recert_notified_at DATETIME2 NULL;

IF OBJECT_ID(N'dbo.scorm_packages', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.scorm_packages (
    package_id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    course_id INT NOT NULL,
    title NVARCHAR(200) NOT NULL,
    scorm_version VARCHAR(20) NOT NULL CONSTRAINT df_scorm_ver DEFAULT '1.2',
    launch_url NVARCHAR(500) NOT NULL,
    manifest_xml NVARCHAR(MAX) NULL,
    storage_dir NVARCHAR(500) NOT NULL,
    created_by VARCHAR(50) NULL,
    created_at DATETIME2 NOT NULL CONSTRAINT df_scorm_created DEFAULT SYSUTCDATETIME()
  );
  CREATE INDEX idx_scorm_packages_course ON dbo.scorm_packages (course_id);
END;

IF OBJECT_ID(N'dbo.scorm_attempts', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.scorm_attempts (
    attempt_id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    package_id BIGINT NOT NULL,
    student_npk VARCHAR(50) NOT NULL,
    lesson_status VARCHAR(30) NOT NULL CONSTRAINT df_scorm_status DEFAULT 'incomplete',
    score_raw FLOAT NULL,
    score_max FLOAT NULL,
    total_time VARCHAR(40) NULL,
    cmi_data NVARCHAR(MAX) NOT NULL CONSTRAINT df_scorm_cmi DEFAULT '{}',
    updated_at DATETIME2 NOT NULL CONSTRAINT df_scorm_att_upd DEFAULT SYSUTCDATETIME(),
    CONSTRAINT uq_scorm_attempt_pkg_npk UNIQUE (package_id, student_npk)
  );
END;

IF OBJECT_ID(N'dbo.xapi_statements', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.xapi_statements (
    statement_id VARCHAR(36) NOT NULL PRIMARY KEY,
    actor_npk VARCHAR(50) NOT NULL,
    verb_id NVARCHAR(300) NOT NULL,
    object_id NVARCHAR(500) NOT NULL,
    course_id INT NULL,
    result_json NVARCHAR(MAX) NULL,
    context_json NVARCHAR(MAX) NULL,
    recorded_at DATETIME2 NOT NULL CONSTRAINT df_xapi_recorded DEFAULT SYSUTCDATETIME()
  );
  CREATE INDEX idx_xapi_actor ON dbo.xapi_statements (actor_npk, recorded_at DESC);
END;
