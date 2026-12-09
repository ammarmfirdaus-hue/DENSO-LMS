-- Add session_category ('pretest', 'modul', 'posttest') to MySQL course_sessions (idempotent)
SET @add_sess_cat_sql = IF(
  EXISTS(
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_sessions' AND COLUMN_NAME = 'session_category'
  ),
  'SELECT 1',
  'ALTER TABLE course_sessions ADD COLUMN session_category VARCHAR(30) NOT NULL DEFAULT ''modul'' AFTER title'
);
PREPARE stmt_sess_cat FROM @add_sess_cat_sql;
EXECUTE stmt_sess_cat;
DEALLOCATE PREPARE stmt_sess_cat;

