-- High-scale covering & composite indexes for concurrent staff/student API queries (idempotent)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.student_progress_snapshots') AND name=N'IX_student_progress_snapshots_updated')
  CREATE INDEX IX_student_progress_snapshots_updated
    ON dbo.student_progress_snapshots(source_updated_at DESC, student_npk, course_code);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.material_submissions') AND name=N'IX_material_submissions_reviewer_status')
  CREATE INDEX IX_material_submissions_reviewer_status
    ON dbo.material_submissions(reviewer_npk, status);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.courses') AND name=N'IX_courses_status_review_created')
  CREATE INDEX IX_courses_status_review_created
    ON dbo.courses(status, review_status, created_at DESC, course_id DESC);
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.activity_logs') AND name=N'IX_activity_logs_created')
  CREATE INDEX IX_activity_logs_created
    ON dbo.activity_logs(created_at DESC, activity_id DESC);
GO

