-- Adds stateful staff refresh session rotation (with reuse detection), token_version revocation, and staff Email OTP MFA.
IF COL_LENGTH(N'dbo.employee_accounts', N'token_version') IS NULL
BEGIN
  ALTER TABLE dbo.employee_accounts ADD token_version INT NOT NULL CONSTRAINT df_employee_token_version DEFAULT 1;
END;

IF COL_LENGTH(N'dbo.employee_accounts', N'two_factor_enabled') IS NULL
BEGIN
  ALTER TABLE dbo.employee_accounts ADD two_factor_enabled BIT NOT NULL CONSTRAINT df_employee_2fa_enabled DEFAULT 0;
END;

IF COL_LENGTH(N'dbo.employee_accounts', N'two_factor_method') IS NULL
BEGIN
  ALTER TABLE dbo.employee_accounts ADD two_factor_method VARCHAR(20) NOT NULL CONSTRAINT df_employee_2fa_method DEFAULT 'none';
END;

IF COL_LENGTH(N'dbo.employee_accounts', N'two_factor_failed_attempts') IS NULL
BEGIN
  ALTER TABLE dbo.employee_accounts ADD two_factor_failed_attempts INT NOT NULL CONSTRAINT df_employee_2fa_attempts DEFAULT 0;
END;

IF COL_LENGTH(N'dbo.employee_accounts', N'two_factor_lockout_level') IS NULL
BEGIN
  ALTER TABLE dbo.employee_accounts ADD two_factor_lockout_level INT NOT NULL CONSTRAINT df_employee_2fa_level DEFAULT 0;
END;

IF COL_LENGTH(N'dbo.employee_accounts', N'two_factor_locked_until') IS NULL
BEGIN
  ALTER TABLE dbo.employee_accounts ADD two_factor_locked_until DATETIME2 NULL;
END;

IF OBJECT_ID(N'dbo.auth_refresh_sessions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.auth_refresh_sessions (
    session_id VARCHAR(36) NOT NULL PRIMARY KEY,
    family_id VARCHAR(36) NOT NULL,
    employee_npk VARCHAR(50) NOT NULL,
    user_role VARCHAR(20) NOT NULL,
    token_hash CHAR(64) NOT NULL,
    previous_token_hash CHAR(64) NULL,
    remember_me BIT NOT NULL CONSTRAINT df_refresh_remember DEFAULT 0,
    user_agent NVARCHAR(300) NULL,
    ip_address VARCHAR(64) NULL,
    revoked_at DATETIME2 NULL,
    revoked_reason VARCHAR(120) NULL,
    expires_at DATETIME2 NOT NULL,
    created_at DATETIME2 NOT NULL CONSTRAINT df_refresh_created DEFAULT SYSUTCDATETIME(),
    last_used_at DATETIME2 NOT NULL CONSTRAINT df_refresh_last_used DEFAULT SYSUTCDATETIME()
  );
  CREATE INDEX idx_auth_refresh_npk ON dbo.auth_refresh_sessions (employee_npk, revoked_at);
  CREATE INDEX idx_auth_refresh_family ON dbo.auth_refresh_sessions (family_id);
  CREATE UNIQUE INDEX uq_auth_refresh_token_hash ON dbo.auth_refresh_sessions (token_hash);
END;

IF OBJECT_ID(N'dbo.staff_2fa_email_otps', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.staff_2fa_email_otps (
    otp_id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    employee_npk VARCHAR(50) NOT NULL,
    code_hash CHAR(64) NOT NULL,
    purpose VARCHAR(30) NOT NULL CONSTRAINT df_staff_otp_purpose DEFAULT 'login',
    expires_at DATETIME2 NOT NULL,
    consumed_at DATETIME2 NULL,
    sent_at DATETIME2 NOT NULL CONSTRAINT df_staff_otp_sent DEFAULT SYSUTCDATETIME()
  );
  CREATE INDEX idx_staff_2fa_otp_lookup ON dbo.staff_2fa_email_otps (employee_npk, purpose, consumed_at, otp_id DESC);
END;
