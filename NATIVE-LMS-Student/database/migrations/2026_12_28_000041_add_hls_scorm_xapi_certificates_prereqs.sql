-- Adds HLS manifest, SCORM/xAPI, certificate verification_code/expires_at, and course prerequisites columns.
SET @has_mat_hls = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_materials' AND COLUMN_NAME = 'hls_manifest_path');
SET @sql_mat_hls = IF(@has_mat_hls = 0, 'ALTER TABLE course_materials ADD COLUMN hls_manifest_path VARCHAR(500) NULL', 'SELECT 1');
PREPARE s1 FROM @sql_mat_hls; EXECUTE s1; DEALLOCATE PREPARE s1;

SET @has_crs_valid = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'courses' AND COLUMN_NAME = 'validity_days');
SET @sql_crs_valid = IF(@has_crs_valid = 0, 'ALTER TABLE courses ADD COLUMN validity_days INT NULL, ADD COLUMN prerequisite_course_ids TEXT NULL', 'SELECT 1');
PREPARE s2 FROM @sql_crs_valid; EXECUTE s2; DEALLOCATE PREPARE s2;

SET @has_enr_cert = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_enrollments' AND COLUMN_NAME = 'certificate_verification_code');
SET @sql_enr_cert = IF(@has_enr_cert = 0, 'ALTER TABLE course_enrollments ADD COLUMN certificate_verification_code VARCHAR(64) NULL, ADD COLUMN certificate_expires_at DATETIME NULL', 'SELECT 1');
PREPARE s3 FROM @sql_enr_cert; EXECUTE s3; DEALLOCATE PREPARE s3;
