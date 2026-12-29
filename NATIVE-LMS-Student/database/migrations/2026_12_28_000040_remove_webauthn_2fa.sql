-- Removes deprecated WebAuthn / Fingerprint 2FA credentials table and resets any webauthn users to none.
UPDATE student_accounts
SET two_factor_enabled = 0,
    two_factor_method = 'none'
WHERE two_factor_method = 'webauthn';

DROP TABLE IF EXISTS student_webauthn_credentials;
