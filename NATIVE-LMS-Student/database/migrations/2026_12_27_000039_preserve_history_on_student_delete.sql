-- Preserves student academic history, grades, quiz attempts, and logs after permanent student account deletion (idempotent)

-- 1. Add historical student identity columns on course_enrollments, material_progress, course_quiz_attempts, course_enrollment_requests, activity_logs
SET @q1 = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='course_enrollments' AND COLUMN_NAME='student_npk')=0,
  'ALTER TABLE course_enrollments ADD COLUMN student_npk VARCHAR(50) NULL AFTER student_id, ADD COLUMN student_name VARCHAR(150) NULL AFTER student_npk',
  'SELECT 1'
);
PREPARE s1 FROM @q1; EXECUTE s1; DEALLOCATE PREPARE s1;

SET @q2 = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='material_progress' AND COLUMN_NAME='student_npk')=0,
  'ALTER TABLE material_progress ADD COLUMN student_npk VARCHAR(50) NULL AFTER student_id',
  'SELECT 1'
);
PREPARE s2 FROM @q2; EXECUTE s2; DEALLOCATE PREPARE s2;

SET @q3 = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='course_quiz_attempts' AND COLUMN_NAME='student_npk')=0,
  'ALTER TABLE course_quiz_attempts ADD COLUMN student_npk VARCHAR(50) NULL AFTER student_id, ADD COLUMN student_name VARCHAR(150) NULL AFTER student_npk, ADD COLUMN student_department VARCHAR(100) NULL AFTER student_name, ADD COLUMN student_position VARCHAR(100) NULL AFTER student_department',
  'SELECT 1'
);
PREPARE s3 FROM @q3; EXECUTE s3; DEALLOCATE PREPARE s3;

SET @q4 = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='course_enrollment_requests' AND COLUMN_NAME='student_npk')=0,
  'ALTER TABLE course_enrollment_requests ADD COLUMN student_npk VARCHAR(50) NULL AFTER student_id, ADD COLUMN student_name VARCHAR(150) NULL AFTER student_npk',
  'SELECT 1'
);
PREPARE s4 FROM @q4; EXECUTE s4; DEALLOCATE PREPARE s4;

SET @q5 = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='activity_logs' AND COLUMN_NAME='student_npk')=0,
  'ALTER TABLE activity_logs ADD COLUMN student_npk VARCHAR(50) NULL AFTER student_id, ADD COLUMN student_name VARCHAR(150) NULL AFTER student_npk',
  'SELECT 1'
);
PREPARE s5 FROM @q5; EXECUTE s5; DEALLOCATE PREPARE s5;

-- 2. Backfill identity snapshots for existing rows
UPDATE course_enrollments e
JOIN student_accounts s ON s.student_id = e.student_id
SET e.student_npk = COALESCE(e.student_npk, s.npk),
    e.student_name = COALESCE(e.student_name, s.fullname)
WHERE e.student_npk IS NULL OR e.student_name IS NULL;

UPDATE material_progress mp
JOIN student_accounts s ON s.student_id = mp.student_id
SET mp.student_npk = COALESCE(mp.student_npk, s.npk)
WHERE mp.student_npk IS NULL;

UPDATE course_quiz_attempts a
JOIN student_accounts s ON s.student_id = a.student_id
SET a.student_npk = COALESCE(a.student_npk, s.npk),
    a.student_name = COALESCE(a.student_name, s.fullname),
    a.student_department = COALESCE(a.student_department, s.department),
    a.student_position = COALESCE(a.student_position, s.position_name)
WHERE a.student_npk IS NULL OR a.student_name IS NULL;

UPDATE course_enrollment_requests r
JOIN student_accounts s ON s.student_id = r.student_id
SET r.student_npk = COALESCE(r.student_npk, s.npk),
    r.student_name = COALESCE(r.student_name, s.fullname)
WHERE r.student_npk IS NULL OR r.student_name IS NULL;

UPDATE activity_logs a
JOIN student_accounts s ON s.student_id = a.student_id
SET a.student_npk = COALESCE(a.student_npk, s.npk),
    a.student_name = COALESCE(a.student_name, s.fullname)
WHERE a.student_id IS NOT NULL AND (a.student_npk IS NULL OR a.student_name IS NULL);

-- 3. Switch RESTRICT foreign keys on student_accounts to ON DELETE SET NULL so account rows can be deleted cleanly
SET @fk1_drop = IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='course_enrollments' AND CONSTRAINT_NAME='fk_enroll_student' AND CONSTRAINT_TYPE='FOREIGN KEY')>0,
  'ALTER TABLE course_enrollments DROP FOREIGN KEY fk_enroll_student',
  'SELECT 1'
);
PREPARE sfk1d FROM @fk1_drop; EXECUTE sfk1d; DEALLOCATE PREPARE sfk1d;
ALTER TABLE course_enrollments MODIFY COLUMN student_id BIGINT UNSIGNED NULL;
SET @fk1_add = IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='course_enrollments' AND CONSTRAINT_NAME='fk_enroll_student' AND CONSTRAINT_TYPE='FOREIGN KEY')=0,
  'ALTER TABLE course_enrollments ADD CONSTRAINT fk_enroll_student FOREIGN KEY (student_id) REFERENCES student_accounts(student_id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE sfk1a FROM @fk1_add; EXECUTE sfk1a; DEALLOCATE PREPARE sfk1a;

SET @fk2_drop = IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='material_progress' AND CONSTRAINT_NAME='fk_progress_student' AND CONSTRAINT_TYPE='FOREIGN KEY')>0,
  'ALTER TABLE material_progress DROP FOREIGN KEY fk_progress_student',
  'SELECT 1'
);
PREPARE sfk2d FROM @fk2_drop; EXECUTE sfk2d; DEALLOCATE PREPARE sfk2d;
ALTER TABLE material_progress MODIFY COLUMN student_id BIGINT UNSIGNED NULL;
SET @fk2_add = IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='material_progress' AND CONSTRAINT_NAME='fk_progress_student' AND CONSTRAINT_TYPE='FOREIGN KEY')=0,
  'ALTER TABLE material_progress ADD CONSTRAINT fk_progress_student FOREIGN KEY (student_id) REFERENCES student_accounts(student_id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE sfk2a FROM @fk2_add; EXECUTE sfk2a; DEALLOCATE PREPARE sfk2a;

SET @fk3_drop = IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='course_quiz_attempts' AND CONSTRAINT_NAME='fk_course_quiz_attempt_student' AND CONSTRAINT_TYPE='FOREIGN KEY')>0,
  'ALTER TABLE course_quiz_attempts DROP FOREIGN KEY fk_course_quiz_attempt_student',
  'SELECT 1'
);
PREPARE sfk3d FROM @fk3_drop; EXECUTE sfk3d; DEALLOCATE PREPARE sfk3d;
ALTER TABLE course_quiz_attempts MODIFY COLUMN student_id BIGINT UNSIGNED NULL;
SET @fk3_add = IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='course_quiz_attempts' AND CONSTRAINT_NAME='fk_course_quiz_attempt_student' AND CONSTRAINT_TYPE='FOREIGN KEY')=0,
  'ALTER TABLE course_quiz_attempts ADD CONSTRAINT fk_course_quiz_attempt_student FOREIGN KEY (student_id) REFERENCES student_accounts(student_id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE sfk3a FROM @fk3_add; EXECUTE sfk3a; DEALLOCATE PREPARE sfk3a;

SET @fk4_drop = IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='course_enrollment_requests' AND CONSTRAINT_NAME='fk_enrollment_request_student' AND CONSTRAINT_TYPE='FOREIGN KEY')>0,
  'ALTER TABLE course_enrollment_requests DROP FOREIGN KEY fk_enrollment_request_student',
  'SELECT 1'
);
PREPARE sfk4d FROM @fk4_drop; EXECUTE sfk4d; DEALLOCATE PREPARE sfk4d;
SET @pk_idx_drop = IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='course_enrollment_requests' AND INDEX_NAME='uq_enrollment_request_pending')>0,
  'ALTER TABLE course_enrollment_requests DROP INDEX uq_enrollment_request_pending',
  'SELECT 1'
);
PREPARE spkd FROM @pk_idx_drop; EXECUTE spkd; DEALLOCATE PREPARE spkd;
SET @pk_col_drop = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='course_enrollment_requests' AND COLUMN_NAME='pending_key')>0,
  'ALTER TABLE course_enrollment_requests DROP COLUMN pending_key',
  'SELECT 1'
);
PREPARE spkcd FROM @pk_col_drop; EXECUTE spkcd; DEALLOCATE PREPARE spkcd;
ALTER TABLE course_enrollment_requests MODIFY COLUMN student_id BIGINT UNSIGNED NULL;
SET @pk_col_add = IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='course_enrollment_requests' AND COLUMN_NAME='pending_key')=0,
  'ALTER TABLE course_enrollment_requests ADD COLUMN pending_key VARCHAR(50) GENERATED ALWAYS AS (CASE WHEN status=''pending'' AND student_id IS NOT NULL THEN CONCAT(student_id, '':'', course_id) ELSE NULL END) STORED, ADD UNIQUE KEY uq_enrollment_request_pending(pending_key)',
  'SELECT 1'
);
PREPARE spka FROM @pk_col_add; EXECUTE spka; DEALLOCATE PREPARE spka;
SET @fk4_add = IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='course_enrollment_requests' AND CONSTRAINT_NAME='fk_enrollment_request_student' AND CONSTRAINT_TYPE='FOREIGN KEY')=0,
  'ALTER TABLE course_enrollment_requests ADD CONSTRAINT fk_enrollment_request_student FOREIGN KEY (student_id) REFERENCES student_accounts(student_id)',
  'SELECT 1'
);
PREPARE sfk4a FROM @fk4_add; EXECUTE sfk4a; DEALLOCATE PREPARE sfk4a;

SET @fk5_drop = IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='activity_logs' AND CONSTRAINT_NAME='fk_student_activity' AND CONSTRAINT_TYPE='FOREIGN KEY')>0,
  'ALTER TABLE activity_logs DROP FOREIGN KEY fk_student_activity',
  'SELECT 1'
);
PREPARE sfk5d FROM @fk5_drop; EXECUTE sfk5d; DEALLOCATE PREPARE sfk5d;
SET @fk5_add = IF(
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='activity_logs' AND CONSTRAINT_NAME='fk_student_activity' AND CONSTRAINT_TYPE='FOREIGN KEY')=0,
  'ALTER TABLE activity_logs ADD CONSTRAINT fk_student_activity FOREIGN KEY (student_id) REFERENCES student_accounts(student_id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE sfk5a FROM @fk5_add; EXECUTE sfk5a; DEALLOCATE PREPARE sfk5a;

-- 4. Add lookup indexes on archived student_npk columns
SET @idx1 = IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='course_enrollments' AND INDEX_NAME='idx_enrollments_student_npk')=0,
  'CREATE INDEX idx_enrollments_student_npk ON course_enrollments(student_npk, course_id)',
  'SELECT 1'
);
PREPARE si1 FROM @idx1; EXECUTE si1; DEALLOCATE PREPARE si1;

SET @idx2 = IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='course_quiz_attempts' AND INDEX_NAME='idx_quiz_attempts_student_npk')=0,
  'CREATE INDEX idx_quiz_attempts_student_npk ON course_quiz_attempts(student_npk, quiz_id)',
  'SELECT 1'
);
PREPARE si2 FROM @idx2; EXECUTE si2; DEALLOCATE PREPARE si2;
