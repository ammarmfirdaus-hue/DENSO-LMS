-- Add min_read_minutes to course_materials and reading_seconds / last_active_at to material_progress
SET @add_mat_min_read = IF(
  EXISTS(
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_materials' AND COLUMN_NAME = 'min_read_minutes'
  ),
  'SELECT 1',
  'ALTER TABLE course_materials ADD COLUMN min_read_minutes INT UNSIGNED NOT NULL DEFAULT 1 AFTER material_type'
);
PREPARE stmt_mat_min_read FROM @add_mat_min_read;
EXECUTE stmt_mat_min_read;
DEALLOCATE PREPARE stmt_mat_min_read;

SET @add_prog_sec = IF(
  EXISTS(
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'material_progress' AND COLUMN_NAME = 'reading_seconds'
  ),
  'SELECT 1',
  'ALTER TABLE material_progress ADD COLUMN reading_seconds INT UNSIGNED NOT NULL DEFAULT 0 AFTER progress_status'
);
PREPARE stmt_prog_sec FROM @add_prog_sec;
EXECUTE stmt_prog_sec;
DEALLOCATE PREPARE stmt_prog_sec;

SET @add_prog_active = IF(
  EXISTS(
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'material_progress' AND COLUMN_NAME = 'last_active_at'
  ),
  'SELECT 1',
  'ALTER TABLE material_progress ADD COLUMN last_active_at DATETIME NULL AFTER reading_seconds'
);
PREPARE stmt_prog_active FROM @add_prog_active;
EXECUTE stmt_prog_active;
DEALLOCATE PREPARE stmt_prog_active;

