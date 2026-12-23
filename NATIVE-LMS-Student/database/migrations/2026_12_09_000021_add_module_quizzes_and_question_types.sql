-- Add module-level quizzes (per session) and multi-type questions (pg, essay, file_upload) idempotently

SET @add_q_session_sql = IF(
  EXISTS(
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_quizzes' AND COLUMN_NAME = 'session_id'
  ),
  'SELECT 1',
  'ALTER TABLE course_quizzes ADD COLUMN session_id BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER course_id'
);
PREPARE stmt_q_session FROM @add_q_session_sql;
EXECUTE stmt_q_session;
DEALLOCATE PREPARE stmt_q_session;

SET @add_q_type_sql = IF(
  EXISTS(
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_quizzes' AND COLUMN_NAME = 'quiz_type'
  ),
  'SELECT 1',
  'ALTER TABLE course_quizzes ADD COLUMN quiz_type ENUM(''post_test'', ''module_quiz'') NOT NULL DEFAULT ''post_test'' AFTER session_id'
);
PREPARE stmt_q_type FROM @add_q_type_sql;
EXECUTE stmt_q_type;
DEALLOCATE PREPARE stmt_q_type;

SET @add_uq_scope_sql = IF(
  EXISTS(
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_quizzes' AND INDEX_NAME = 'uq_course_quiz_scope'
  ),
  'SELECT 1',
  'CREATE UNIQUE INDEX uq_course_quiz_scope ON course_quizzes (course_id, quiz_type, session_id)'
);
PREPARE stmt_uq_scope FROM @add_uq_scope_sql;
EXECUTE stmt_uq_scope;
DEALLOCATE PREPARE stmt_uq_scope;

SET @drop_uq_old_sql = IF(
  EXISTS(
    SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_quizzes' AND INDEX_NAME = 'uq_course_quiz'
  ),
  'DROP INDEX uq_course_quiz ON course_quizzes',
  'SELECT 1'
);
PREPARE stmt_drop_uq FROM @drop_uq_old_sql;
EXECUTE stmt_drop_uq;
DEALLOCATE PREPARE stmt_drop_uq;

SET @add_qt_sql = IF(
  EXISTS(
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_quiz_questions' AND COLUMN_NAME = 'question_type'
  ),
  'SELECT 1',
  'ALTER TABLE course_quiz_questions ADD COLUMN question_type ENUM(''pg'', ''essay'', ''file_upload'') NOT NULL DEFAULT ''pg'' AFTER quiz_id'
);
PREPARE stmt_qt FROM @add_qt_sql;
EXECUTE stmt_qt;
DEALLOCATE PREPARE stmt_qt;

SET @add_ak_sql = IF(
  EXISTS(
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'course_quiz_questions' AND COLUMN_NAME = 'answer_key'
  ),
  'SELECT 1',
  'ALTER TABLE course_quiz_questions ADD COLUMN answer_key TEXT NULL AFTER correct_option'
);
PREPARE stmt_ak FROM @add_ak_sql;
EXECUTE stmt_ak;
DEALLOCATE PREPARE stmt_ak;
