-- Add enrollment_scope to courses and image_path to course_quiz_questions.

SET @add_scope_sql = IF(
  EXISTS(
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'courses' AND COLUMN_NAME = 'enrollment_scope'
  ),
  'SELECT 1',
  'ALTER TABLE courses ADD COLUMN enrollment_scope ENUM(''all'', ''specific'') NOT NULL DEFAULT ''all'' AFTER category'
);
PREPARE stmt_scope FROM @add_scope_sql;
EXECUTE stmt_scope;
DEALLOCATE PREPARE stmt_scope;

SET @add_qimg_sql = IF(
  EXISTS(
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_quiz_questions' AND COLUMN_NAME = 'image_path'
  ),
  'SELECT 1',
  'ALTER TABLE course_quiz_questions ADD COLUMN image_path VARCHAR(500) NULL AFTER question_text'
);
PREPARE stmt_qimg FROM @add_qimg_sql;
EXECUTE stmt_qimg;
DEALLOCATE PREPARE stmt_qimg;

