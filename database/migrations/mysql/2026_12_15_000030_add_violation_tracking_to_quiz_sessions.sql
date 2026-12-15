-- Migration: Add server-side proctoring violation counter & audit logs to course_quiz_attempt_sessions
-- Date: 2026-12-15

SET @db := DATABASE();

SET @c1 := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @db
    AND TABLE_NAME = 'course_quiz_attempt_sessions'
    AND COLUMN_NAME = 'violation_count'
);
SET @sql1 := IF(
  @c1 = 0,
  'ALTER TABLE course_quiz_attempt_sessions ADD COLUMN violation_count INT UNSIGNED NOT NULL DEFAULT 0 AFTER status',
  'SELECT 1'
);
PREPARE s1 FROM @sql1; EXECUTE s1; DEALLOCATE PREPARE s1;

SET @c2 := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @db
    AND TABLE_NAME = 'course_quiz_attempt_sessions'
    AND COLUMN_NAME = 'violation_logs'
);
SET @sql2 := IF(
  @c2 = 0,
  'ALTER TABLE course_quiz_attempt_sessions ADD COLUMN violation_logs LONGTEXT NULL AFTER violation_count',
  'SELECT 1'
);
PREPARE s2 FROM @sql2; EXECUTE s2; DEALLOCATE PREPARE s2;

