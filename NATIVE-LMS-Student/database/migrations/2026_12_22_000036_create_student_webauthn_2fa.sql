-- Adds WebAuthn (fingerprint/biometric) 2FA columns to student_accounts and stores registered device credentials.
-- Progressive lockout: 3 failed attempts -> 5m, then 10m, 20m, 40m, ... (capped at 24h).

SET @has_2fa := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'student_accounts' AND COLUMN_NAME = 'two_factor_enabled'
);
SET @sql_2fa := IF(@has_2fa = 0,
  'ALTER TABLE student_accounts
     ADD COLUMN two_factor_enabled TINYINT(1) NOT NULL DEFAULT 0 AFTER status,
     ADD COLUMN two_factor_failed_attempts INT UNSIGNED NOT NULL DEFAULT 0 AFTER two_factor_enabled,
     ADD COLUMN two_factor_lockout_level INT UNSIGNED NOT NULL DEFAULT 0 AFTER two_factor_failed_attempts,
     ADD COLUMN two_factor_locked_until DATETIME NULL AFTER two_factor_lockout_level',
  'SELECT 1'
);
PREPARE stmt_2fa FROM @sql_2fa;
EXECUTE stmt_2fa;
DEALLOCATE PREPARE stmt_2fa;

CREATE TABLE IF NOT EXISTS student_webauthn_credentials (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  student_id BIGINT UNSIGNED NOT NULL,
  credential_id VARCHAR(512) NOT NULL,
  public_key_pem TEXT NOT NULL,
  cose_alg INT NOT NULL DEFAULT -7,
  sign_count INT UNSIGNED NOT NULL DEFAULT 0,
  device_label VARCHAR(120) NOT NULL DEFAULT 'Perangkat Biometrik',
  transports VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_used_at DATETIME NULL,
  UNIQUE KEY uq_webauthn_credential_id (credential_id),
  KEY idx_webauthn_student_id (student_id),
  CONSTRAINT fk_webauthn_student FOREIGN KEY (student_id)
    REFERENCES student_accounts(student_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
