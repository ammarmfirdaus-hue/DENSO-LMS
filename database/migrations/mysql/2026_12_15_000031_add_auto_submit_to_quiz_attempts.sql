-- Migration: Persist auto-submit flag & violation count on course_quiz_attempts
-- Date: 2026-12-15

SET @db := DATABASE();

SET @c1 := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'course_quiz_attempts' AND COLUMN_NAME = 'is_auto_submit'
);
SET @sql1 := IF(
  @c1 = 0,
  'ALTER TABLE course_quiz_attempts ADD COLUMN is_auto_submit TINYINT(1) NOT NULL DEFAULT 0 AFTER total_questions',
  'SELECT 1'
);
PREPARE s1 FROM @sql1; EXECUTE s1; DEALLOCATE PREPARE s1;

SET @c2 := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'course_quiz_attempts' AND COLUMN_NAME = 'violation_count'
);
SET @sql2 := IF(
  @c2 = 0,
  'ALTER TABLE course_quiz_attempts ADD COLUMN violation_count INT UNSIGNED NOT NULL DEFAULT 0 AFTER is_auto_submit',
  'SELECT 1'
);
PREPARE s2 FROM @sql2; EXECUTE s2; DEALLOCATE PREPARE s2;

-- Backfill existing attempts from their latest quiz attempt session
UPDATE course_quiz_attempts a
JOIN course_quizzes q ON q.quiz_id = a.quiz_id
LEFT JOIN (
  SELECT s1.quiz_id, s1.student_id, MAX(COALESCE(s1.violation_count, 0)) AS max_viol
  FROM course_quiz_attempt_sessions s1
  GROUP BY s1.quiz_id, s1.student_id
) vs ON vs.quiz_id = a.quiz_id AND vs.student_id = a.student_id
SET a.violation_count = COALESCE(vs.max_viol, a.violation_count),
    a.is_auto_submit = CASE
      WHEN COALESCE(vs.max_viol, 0) > COALESCE(q.max_tab_violations, 3) THEN 1
      ELSE a.is_auto_submit
    END;

