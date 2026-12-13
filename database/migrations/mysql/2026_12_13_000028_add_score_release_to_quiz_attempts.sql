-- Migration: Add teacher/admin score release & per-question grading columns to course_quiz_attempts
-- Date: 2026-12-13

SET @db := DATABASE();

SET @c1 := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'course_quiz_attempts' AND COLUMN_NAME = 'score_released');
SET @sql1 := IF(@c1 = 0, 'ALTER TABLE course_quiz_attempts ADD COLUMN score_released TINYINT(1) NOT NULL DEFAULT 0 AFTER score', 'SELECT 1');
PREPARE s1 FROM @sql1; EXECUTE s1; DEALLOCATE PREPARE s1;

SET @c2 := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'course_quiz_attempts' AND COLUMN_NAME = 'released_at');
SET @sql2 := IF(@c2 = 0, 'ALTER TABLE course_quiz_attempts ADD COLUMN released_at DATETIME NULL AFTER score_released', 'SELECT 1');
PREPARE s2 FROM @sql2; EXECUTE s2; DEALLOCATE PREPARE s2;

SET @c3 := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'course_quiz_attempts' AND COLUMN_NAME = 'released_by');
SET @sql3 := IF(@c3 = 0, 'ALTER TABLE course_quiz_attempts ADD COLUMN released_by VARCHAR(50) NULL AFTER released_at', 'SELECT 1');
PREPARE s3 FROM @sql3; EXECUTE s3; DEALLOCATE PREPARE s3;

SET @c4 := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'course_quiz_attempts' AND COLUMN_NAME = 'question_scores');
SET @sql4 := IF(@c4 = 0, 'ALTER TABLE course_quiz_attempts ADD COLUMN question_scores LONGTEXT NULL AFTER answers', 'SELECT 1');
PREPARE s4 FROM @sql4; EXECUTE s4; DEALLOCATE PREPARE s4;

SET @c5 := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'course_quiz_attempts' AND COLUMN_NAME = 'grader_feedback');
SET @sql5 := IF(@c5 = 0, 'ALTER TABLE course_quiz_attempts ADD COLUMN grader_feedback TEXT NULL AFTER question_scores', 'SELECT 1');
PREPARE s5 FROM @sql5; EXECUTE s5; DEALLOCATE PREPARE s5;

-- Backfill already-completed historical enrollments so existing completed courses retain published scores
UPDATE course_quiz_attempts a
JOIN course_quizzes q ON q.quiz_id = a.quiz_id
JOIN course_enrollments e ON e.student_id = a.student_id AND e.course_id = q.course_id
SET a.score_released = 1,
    a.released_at = COALESCE(a.released_at, e.graded_at, e.completed_at, a.submitted_at)
WHERE e.enrollment_status = 'completed' AND a.score_released = 0;

