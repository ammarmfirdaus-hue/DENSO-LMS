-- Adds mutually exclusive 2FA method selector ('none' | 'webauthn' | 'email_otp') and hashed Email OTP table.

SET @has_method := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_accounts' AND COLUMN_NAME = 'two_factor_method'
);
SET @sql_method := IF(@has_method = 0,
  "ALTER TABLE student_accounts
     ADD COLUMN two_factor_method VARCHAR(20) NOT NULL DEFAULT 'none' AFTER two_factor_enabled",
  'SELECT 1'
);
PREPARE stmt_method FROM @sql_method;
EXECUTE stmt_method;
DEALLOCATE PREPARE stmt_method;

UPDATE student_accounts
SET two_factor_method = 'webauthn'
WHERE two_factor_enabled = 1 AND two_factor_method = 'none';

CREATE TABLE IF NOT EXISTS student_2fa_email_otps (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT UNSIGNED NOT NULL,
  code_hash CHAR(64) NOT NULL,
  purpose VARCHAR(30) NOT NULL DEFAULT 'login',
  expires_at DATETIME NOT NULL,
  consumed_at DATETIME NULL,
  sent_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_2fa_otp_lookup (student_id, purpose, consumed_at, expires_at),
  CONSTRAINT fk_2fa_otp_student FOREIGN KEY (student_id)
    REFERENCES student_accounts(student_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

