-- High-scale composite indexes for concurrent student dashboards, catalogs, and exam progress lookups (idempotent)
SET @sql_idx1 = IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='course_sessions' AND INDEX_NAME='idx_sessions_course_status_cat_sort')=0,
  'CREATE INDEX idx_sessions_course_status_cat_sort ON course_sessions(course_id, status, session_category, sort_order, session_id)',
  'SELECT 1'
);
PREPARE st_idx1 FROM @sql_idx1; EXECUTE st_idx1; DEALLOCATE PREPARE st_idx1;

SET @sql_idx2 = IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='course_materials' AND INDEX_NAME='idx_materials_session_active_sort')=0,
  'CREATE INDEX idx_materials_session_active_sort ON course_materials(session_id, is_active, sort_order, material_id)',
  'SELECT 1'
);
PREPARE st_idx2 FROM @sql_idx2; EXECUTE st_idx2; DEALLOCATE PREPARE st_idx2;

SET @sql_idx3 = IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='course_quizzes' AND INDEX_NAME='idx_quizzes_course_status_session')=0,
  'CREATE INDEX idx_quizzes_course_status_session ON course_quizzes(course_id, status, session_id, quiz_type)',
  'SELECT 1'
);
PREPARE st_idx3 FROM @sql_idx3; EXECUTE st_idx3; DEALLOCATE PREPARE st_idx3;

SET @sql_idx4 = IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='course_enrollments' AND INDEX_NAME='idx_enrollments_student_status_updated')=0,
  'CREATE INDEX idx_enrollments_student_status_updated ON course_enrollments(student_id, enrollment_status, updated_at)',
  'SELECT 1'
);
PREPARE st_idx4 FROM @sql_idx4; EXECUTE st_idx4; DEALLOCATE PREPARE st_idx4;

SET @sql_idx5 = IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='material_progress' AND INDEX_NAME='idx_material_progress_student_status')=0,
  'CREATE INDEX idx_material_progress_student_status ON material_progress(student_id, progress_status, material_id)',
  'SELECT 1'
);
PREPARE st_idx5 FROM @sql_idx5; EXECUTE st_idx5; DEALLOCATE PREPARE st_idx5;

