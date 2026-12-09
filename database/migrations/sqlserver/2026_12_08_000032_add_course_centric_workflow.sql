-- Course-centric workflow: enrollment scope (all/specific), course-level review, target students, and direct material filename.

IF COL_LENGTH('dbo.courses', 'enrollment_scope') IS NULL
BEGIN
  ALTER TABLE dbo.courses ADD enrollment_scope VARCHAR(20) NOT NULL
    CONSTRAINT DF_courses_enrollment_scope DEFAULT 'all';
END
GO

IF COL_LENGTH('dbo.courses', 'review_status') IS NULL
BEGIN
  ALTER TABLE dbo.courses ADD review_status VARCHAR(30) NOT NULL
    CONSTRAINT DF_courses_review_status DEFAULT 'published';
END
GO

IF COL_LENGTH('dbo.courses', 'reviewer_npk') IS NULL
BEGIN
  ALTER TABLE dbo.courses ADD reviewer_npk VARCHAR(50) NULL;
END
GO

IF COL_LENGTH('dbo.courses', 'reviewer_comment') IS NULL
BEGIN
  ALTER TABLE dbo.courses ADD reviewer_comment NVARCHAR(1000) NULL;
END
GO

IF COL_LENGTH('dbo.courses', 'admin_comment') IS NULL
BEGIN
  ALTER TABLE dbo.courses ADD admin_comment NVARCHAR(1000) NULL;
END
GO

IF COL_LENGTH('dbo.courses', 'reviewed_at') IS NULL
BEGIN
  ALTER TABLE dbo.courses ADD reviewed_at DATETIME2 NULL;
END
GO

IF COL_LENGTH('dbo.courses', 'published_at') IS NULL
BEGIN
  ALTER TABLE dbo.courses ADD published_at DATETIME2 NULL;
END
GO

IF COL_LENGTH('dbo.courses', 'published_by') IS NULL
BEGIN
  ALTER TABLE dbo.courses ADD published_by VARCHAR(50) NULL;
END
GO

IF COL_LENGTH('dbo.course_materials', 'original_file_name') IS NULL
BEGIN
  ALTER TABLE dbo.course_materials ADD original_file_name NVARCHAR(255) NULL;
END
GO

IF OBJECT_ID(N'dbo.course_target_students', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.course_target_students (
    id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    course_id BIGINT NOT NULL,
    student_npk VARCHAR(50) NOT NULL,
    added_by VARCHAR(50) NOT NULL,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_course_target_students_course FOREIGN KEY (course_id) REFERENCES dbo.courses(course_id) ON DELETE CASCADE,
    CONSTRAINT UQ_course_target_students_pair UNIQUE (course_id, student_npk)
  );
  CREATE INDEX IX_course_target_students_npk ON dbo.course_target_students(student_npk);
END
GO

IF OBJECT_ID(N'dbo.course_review_links', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.course_review_links (
    link_id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    course_id BIGINT NOT NULL,
    reviewer_npk VARCHAR(50) NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at DATETIME2 NOT NULL,
    used_at DATETIME2 NULL,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_course_review_links_course FOREIGN KEY (course_id) REFERENCES dbo.courses(course_id) ON DELETE CASCADE
  );
  CREATE INDEX IX_course_review_links_course ON dbo.course_review_links(course_id, created_at DESC);
END
GO

