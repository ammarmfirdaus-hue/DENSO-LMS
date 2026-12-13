-- Add opened_at timestamps to course_enrollments and material_progress so admins/teachers
-- can inspect exact course open time, material open time, and material completion time.

SET @has_ce_opened := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_enrollments' AND COLUMN_NAME = 'opened_at'
);
SET @sql_ce := IF(
  @has_ce_opened = 0,
  'ALTER TABLE course_enrollments ADD COLUMN opened_at DATETIME NULL AFTER enrollment_status',
  'SELECT 1'
);
PREPARE stmt_ce FROM @sql_ce;
EXECUTE stmt_ce;
DEALLOCATE PREPARE stmt_ce;

SET @has_mp_opened := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'material_progress' AND COLUMN_NAME = 'opened_at'
);
SET @sql_mp := IF(
  @has_mp_opened = 0,
  'ALTER TABLE material_progress ADD COLUMN opened_at DATETIME NULL AFTER progress_status',
  'SELECT 1'
);
PREPARE stmt_mp FROM @sql_mp;
EXECUTE stmt_mp;
DEALLOCATE PREPARE stmt_mp;

-- Backfill opened_at for existing material_progress records that were already opened/completed
UPDATE material_progress
SET opened_at = COALESCE(opened_at, last_active_at, updated_at, completed_at)
WHERE progress_status IN ('in_progress', 'completed') AND opened_at IS NULL;

-- Backfill opened_at for existing course_enrollments using earliest material open time or enrollment created_at
UPDATE course_enrollments e
LEFT JOIN (
  SELECT mp.student_id, cs.course_id, MIN(COALESCE(mp.opened_at, mp.updated_at, mp.completed_at)) AS first_mat_opened
  FROM material_progress mp
  JOIN course_materials cm ON cm.material_id = mp.material_id
  JOIN course_sessions cs ON cs.session_id = cm.session_id
  WHERE mp.progress_status IN ('in_progress', 'completed')
  GROUP BY mp.student_id, cs.course_id
) m ON m.student_id = e.student_id AND m.course_id = e.course_id
SET e.opened_at = COALESCE(e.opened_at, m.first_mat_opened, IF(e.progress > 0 OR e.enrollment_status = 'completed', e.created_at, NULL))
WHERE e.opened_at IS NULL;

