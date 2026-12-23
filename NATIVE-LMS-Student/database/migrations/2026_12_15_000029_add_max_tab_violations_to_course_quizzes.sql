-- Migration: Add configurable max_tab_violations warning limit per quiz/exam
-- Date: 2026-12-15

SET @db := DATABASE();

SET @c1 := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @db
    AND TABLE_NAME = 'course_quizzes'
    AND COLUMN_NAME = 'max_tab_violations'
);
SET @sql1 := IF(
  @c1 = 0,
  'ALTER TABLE course_quizzes ADD COLUMN max_tab_violations INT UNSIGNED NOT NULL DEFAULT 3 AFTER duration_seconds',
  'SELECT 1'
);
PREPARE s1 FROM @sql1; EXECUTE s1; DEALLOCATE PREPARE s1;

