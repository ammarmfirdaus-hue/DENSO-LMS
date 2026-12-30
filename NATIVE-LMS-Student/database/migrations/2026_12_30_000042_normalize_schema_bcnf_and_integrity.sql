-- BCNF / 1NF / Collation / Data-Type / Referential Integrity Normalization Migration (MariaDB/MySQL)
-- Note: Deliberate student history snapshot columns added by 2026_12_27_000039 are preserved so account deletion keeps transcripts intact.

SET FOREIGN_KEY_CHECKS = 0;

-- 1. Standardize collation to utf8mb4_unicode_ci across ALL tables (prevents Error 1267 collation mix)
ALTER TABLE activity_logs CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE courses CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE course_enrollments CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE course_enrollment_requests CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE course_materials CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE course_quizzes CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE course_quiz_attempts CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE course_quiz_attempt_sessions CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE course_quiz_questions CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE course_sessions CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE departments CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE login_rate_limits CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE material_progress CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE plants CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE positions CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE student_2fa_email_otps CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE student_accounts CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE student_notification_preferences CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 2. Standardize TIMESTAMP -> DATETIME (avoid Year-2038 limit & timezone drift)
ALTER TABLE plants
  MODIFY COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  MODIFY COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

ALTER TABLE student_2fa_email_otps
  MODIFY COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- 3. Fix student_notification_preferences.student_id INT SIGNED -> BIGINT UNSIGNED + FK ON DELETE CASCADE
DELETE FROM student_notification_preferences
WHERE student_id NOT IN (SELECT student_id FROM student_accounts);

ALTER TABLE student_notification_preferences
  MODIFY COLUMN student_id BIGINT UNSIGNED NOT NULL,
  MODIFY COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

SET @has_fk_np = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'student_notification_preferences' AND CONSTRAINT_NAME = 'fk_notif_prefs_student' AND CONSTRAINT_TYPE = 'FOREIGN KEY');
SET @sql_fk_np = IF(@has_fk_np = 0, 'ALTER TABLE student_notification_preferences ADD CONSTRAINT fk_notif_prefs_student FOREIGN KEY (student_id) REFERENCES student_accounts(student_id) ON DELETE CASCADE', 'SELECT 1');
PREPARE stmt_fk_np FROM @sql_fk_np; EXECUTE stmt_fk_np; DEALLOCATE PREPARE stmt_fk_np;

-- 4. Unique constraint on positions (department_id, name)
DELETE p1 FROM positions p1
INNER JOIN positions p2
  ON p1.position_id > p2.position_id
 AND p1.name = p2.name
 AND ((p1.department_id IS NULL AND p2.department_id IS NULL) OR p1.department_id = p2.department_id);

SET @has_uq_pos = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'positions' AND INDEX_NAME = 'uq_positions_dept_name');
SET @sql_uq_pos = IF(@has_uq_pos = 0, 'CREATE UNIQUE INDEX uq_positions_dept_name ON positions (department_id, name)', 'SELECT 1');
PREPARE stmt_uq_pos FROM @sql_uq_pos; EXECUTE stmt_uq_pos; DEALLOCATE PREPARE stmt_uq_pos;

-- 5. 1NF Fix: normalize courses.prerequisite_course_ids into course_prerequisites junction table
CREATE TABLE IF NOT EXISTS course_prerequisites (
  course_id BIGINT UNSIGNED NOT NULL,
  prerequisite_course_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (course_id, prerequisite_course_id),
  KEY idx_course_prereq_target (prerequisite_course_id),
  CONSTRAINT fk_cprereq_course FOREIGN KEY (course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
  CONSTRAINT fk_cprereq_prereq FOREIGN KEY (prerequisite_course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
  CONSTRAINT ck_course_prereq_not_self CHECK (course_id <> prerequisite_course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @has_prereq_col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'courses' AND COLUMN_NAME = 'prerequisite_course_ids');
SET @sql_drop_prereq = IF(@has_prereq_col > 0, 'ALTER TABLE courses DROP COLUMN prerequisite_course_ids', 'SELECT 1');
PREPARE stmt_dp FROM @sql_drop_prereq; EXECUTE stmt_dp; DEALLOCATE PREPARE stmt_dp;

-- 6. 3NF/BCNF Fix: normalized org master FKs on student_accounts & courses
SET @has_stu_dept = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_accounts' AND COLUMN_NAME = 'department_id');
SET @sql_stu_dept = IF(@has_stu_dept = 0, 'ALTER TABLE student_accounts ADD COLUMN department_id INT UNSIGNED NULL AFTER department, ADD COLUMN position_id INT UNSIGNED NULL AFTER position_name, ADD COLUMN plant_id INT UNSIGNED NULL AFTER plant', 'SELECT 1');
PREPARE stmt_sd FROM @sql_stu_dept; EXECUTE stmt_sd; DEALLOCATE PREPARE stmt_sd;

SET @has_crs_tdept = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'courses' AND COLUMN_NAME = 'target_department_id');
SET @sql_crs_tdept = IF(@has_crs_tdept = 0, 'ALTER TABLE courses ADD COLUMN target_department_id INT UNSIGNED NULL AFTER target_division', 'SELECT 1');
PREPARE stmt_cd FROM @sql_crs_tdept; EXECUTE stmt_cd; DEALLOCATE PREPARE stmt_cd;

UPDATE student_accounts s
LEFT JOIN departments d ON d.name = s.department
LEFT JOIN plants pl ON pl.name = s.plant
SET s.department_id = d.department_id, s.plant_id = pl.plant_id;

UPDATE student_accounts s
INNER JOIN positions p ON p.name = s.position_name
  AND (p.department_id = s.department_id OR p.department_id IS NULL)
SET s.position_id = p.position_id;

UPDATE courses c
INNER JOIN departments d ON d.name = c.target_division
SET c.target_department_id = d.department_id
WHERE c.target_division IS NOT NULL;

SET @has_fk_sd = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'student_accounts' AND CONSTRAINT_NAME = 'fk_stu_department' AND CONSTRAINT_TYPE = 'FOREIGN KEY');
SET @sql_fk_sd = IF(@has_fk_sd = 0, 'ALTER TABLE student_accounts ADD CONSTRAINT fk_stu_department FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE SET NULL', 'SELECT 1');
PREPARE s_fk_sd FROM @sql_fk_sd; EXECUTE s_fk_sd; DEALLOCATE PREPARE s_fk_sd;

SET @has_fk_sp = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'student_accounts' AND CONSTRAINT_NAME = 'fk_stu_position' AND CONSTRAINT_TYPE = 'FOREIGN KEY');
SET @sql_fk_sp = IF(@has_fk_sp = 0, 'ALTER TABLE student_accounts ADD CONSTRAINT fk_stu_position FOREIGN KEY (position_id) REFERENCES positions(position_id) ON DELETE SET NULL', 'SELECT 1');
PREPARE s_fk_sp FROM @sql_fk_sp; EXECUTE s_fk_sp; DEALLOCATE PREPARE s_fk_sp;

SET @has_fk_spl = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'student_accounts' AND CONSTRAINT_NAME = 'fk_stu_plant' AND CONSTRAINT_TYPE = 'FOREIGN KEY');
SET @sql_fk_spl = IF(@has_fk_spl = 0, 'ALTER TABLE student_accounts ADD CONSTRAINT fk_stu_plant FOREIGN KEY (plant_id) REFERENCES plants(plant_id) ON DELETE SET NULL', 'SELECT 1');
PREPARE s_fk_spl FROM @sql_fk_spl; EXECUTE s_fk_spl; DEALLOCATE PREPARE s_fk_spl;

SET @has_fk_ctd = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'courses' AND CONSTRAINT_NAME = 'fk_courses_target_dept' AND CONSTRAINT_TYPE = 'FOREIGN KEY');
SET @sql_fk_ctd = IF(@has_fk_ctd = 0, 'ALTER TABLE courses ADD CONSTRAINT fk_courses_target_dept FOREIGN KEY (target_department_id) REFERENCES departments(department_id) ON DELETE SET NULL', 'SELECT 1');
PREPARE s_fk_ctd FROM @sql_fk_ctd; EXECUTE s_fk_ctd; DEALLOCATE PREPARE s_fk_ctd;

-- 7. Domain CHECK constraints
SET @has_ck_cv = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'courses' AND CONSTRAINT_NAME = 'ck_courses_validity_positive');
SET @sql_ck_cv = IF(@has_ck_cv = 0, 'ALTER TABLE courses ADD CONSTRAINT ck_courses_validity_positive CHECK (validity_days IS NULL OR validity_days > 0)', 'SELECT 1');
PREPARE s_ck_cv FROM @sql_ck_cv; EXECUTE s_ck_cv; DEALLOCATE PREPARE s_ck_cv;

SET @has_ck_ep = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'course_enrollments' AND CONSTRAINT_NAME = 'ck_enrollments_progress_range');
SET @sql_ck_ep = IF(@has_ck_ep = 0, 'ALTER TABLE course_enrollments ADD CONSTRAINT ck_enrollments_progress_range CHECK (progress <= 100)', 'SELECT 1');
PREPARE s_ck_ep FROM @sql_ck_ep; EXECUTE s_ck_ep; DEALLOCATE PREPARE s_ck_ep;

SET @has_ck_es = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'course_enrollments' AND CONSTRAINT_NAME = 'ck_enrollments_scores_range');
SET @sql_ck_es = IF(@has_ck_es = 0, 'ALTER TABLE course_enrollments ADD CONSTRAINT ck_enrollments_scores_range CHECK ((score IS NULL OR (score >= 0 AND score <= 100)) AND (quiz_score IS NULL OR (quiz_score >= 0 AND quiz_score <= 100)))', 'SELECT 1');
PREPARE s_ck_es FROM @sql_ck_es; EXECUTE s_ck_es; DEALLOCATE PREPARE s_ck_es;

SET @has_ck_qp = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'course_quizzes' AND CONSTRAINT_NAME = 'ck_quizzes_passing_score_range');
SET @sql_ck_qp = IF(@has_ck_qp = 0, 'ALTER TABLE course_quizzes ADD CONSTRAINT ck_quizzes_passing_score_range CHECK (passing_score >= 0 AND passing_score <= 100)', 'SELECT 1');
PREPARE s_ck_qp FROM @sql_ck_qp; EXECUTE s_ck_qp; DEALLOCATE PREPARE s_ck_qp;

SET @has_ck_qa = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'course_quiz_attempts' AND CONSTRAINT_NAME = 'ck_quiz_attempts_valid');
SET @sql_ck_qa = IF(@has_ck_qa = 0, 'ALTER TABLE course_quiz_attempts ADD CONSTRAINT ck_quiz_attempts_valid CHECK (score >= 0 AND score <= 100 AND correct_count <= total_questions)', 'SELECT 1');
PREPARE s_ck_qa FROM @sql_ck_qa; EXECUTE s_ck_qa; DEALLOCATE PREPARE s_ck_qa;

SET @has_ck_qq = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'course_quiz_questions' AND CONSTRAINT_NAME = 'ck_quiz_questions_points_nonneg');
SET @sql_ck_qq = IF(@has_ck_qq = 0, 'ALTER TABLE course_quiz_questions ADD CONSTRAINT ck_quiz_questions_points_nonneg CHECK (points >= 0)', 'SELECT 1');
PREPARE s_ck_qq FROM @sql_ck_qq; EXECUTE s_ck_qq; DEALLOCATE PREPARE s_ck_qq;

SET FOREIGN_KEY_CHECKS = 1;
