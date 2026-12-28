<?php

declare(strict_types=1);

require_once __DIR__ . '/../../includes/Database.php';
require_once __DIR__ . '/../../includes/Security.php';
require_once __DIR__ . '/../../includes/WebAuthn.php';
require_once __DIR__ . '/../../includes/EmailOtp2FA.php';
require_once __DIR__ . '/two-factor/LoginChallengeTrait.php';
require_once __DIR__ . '/two-factor/SettingsAndRegistrationTrait.php';

/**
 * Handles Student 2FA with mutually exclusive methods:
 * - 'none'      (disabled)
 * - 'webauthn'  (Fingerprint / Biometric passkey)
 * - 'email_otp' (6-digit hashed OTP via SMTP email)
 *
 * Both active methods share the same progressive exponential lockout:
 * 3 consecutive failed attempts -> 5m, 10m, 20m, 40m, ... (capped at 24h).
 */
class DxLmsMTwoFactor extends DxLmsMController
{
    use TwoFactorLoginChallengeTrait;
    use TwoFactorSettingsAndRegistrationTrait;

    protected function requirePending2fa(): array
    {
        startAppSession();
        $pending = $_SESSION['pending_2fa'] ?? null;
        if (!is_array($pending) || empty($pending['claims']['student_id'])) {
            return [];
        }
        if (time() - (int) ($pending['created_at'] ?? 0) > 300) {
            unset($_SESSION['pending_2fa']);
            return [];
        }
        return $pending;
    }

    protected function loadStudent2faRow(int $studentId): ?array
    {
        $stmt = db()->prepare(
            'SELECT student_id, npk, fullname, email, status,
                    two_factor_enabled, two_factor_method,
                    two_factor_failed_attempts, two_factor_lockout_level, two_factor_locked_until
             FROM student_accounts WHERE student_id = :id LIMIT 1'
        );
        $stmt->execute(['id' => $studentId]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    protected function readJsonBody(): array
    {
        if (defined('DLS_TEST_THROW_JSON_RESPONSE') && is_array($GLOBALS['__DLS_TEST_JSON_BODY'] ?? null)) {
            return $GLOBALS['__DLS_TEST_JSON_BODY'];
        }
        $raw = file_get_contents('php://input');
        $data = is_string($raw) ? json_decode($raw, true) : null;
        return is_array($data) ? $data : [];
    }

    protected function completePendingLogin(array $pending, int $studentId): string
    {
        $pdo = db();
        DlsWebAuthn::resetLockout($pdo, $studentId);
        $claims = $pending['claims'];
        $rememberMe = !empty($pending['remember_me']);
        $rawSsoToken = (string) ($pending['sso_token'] ?? '');
        unset($_SESSION['pending_2fa']);

        if ($rawSsoToken !== '') {
            setSsoBrowserCookie($rawSsoToken, $rememberMe);
        }
        createStudentSession($claims, $rememberMe);
        if ($rememberMe && session_id() !== '') {
            setcookie(session_name(), session_id(), [
                'expires' => time() + (30 * 86400),
                'path' => '/',
                'secure' => APP_ENV === 'production',
                'httponly' => true,
                'samesite' => 'Lax',
            ]);
        }
        return APP_BASE_PATH . '/?route=/student';
    }
}
