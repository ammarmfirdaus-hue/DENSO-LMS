-- Add session_category ('pretest', 'modul', 'posttest') to dbo.course_sessions
IF COL_LENGTH('dbo.course_sessions', 'session_category') IS NULL
BEGIN
  ALTER TABLE dbo.course_sessions
    ADD session_category NVARCHAR(30) NOT NULL
      CONSTRAINT DF_course_sessions_session_category DEFAULT 'modul';
END
GO

