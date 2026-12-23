-- Add avatar_path column to student_accounts for student profile photos (idempotent)
SET @add_stu_avatar_sql = IF(
  EXISTS(
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_accounts' AND COLUMN_NAME = 'avatar_path'
  ),
  'SELECT 1',
  'ALTER TABLE student_accounts ADD COLUMN avatar_path VARCHAR(500) NULL AFTER position_name'
);
PREPARE stmt_stu_avatar FROM @add_stu_avatar_sql;
EXECUTE stmt_stu_avatar;
DEALLOCATE PREPARE stmt_stu_avatar;
