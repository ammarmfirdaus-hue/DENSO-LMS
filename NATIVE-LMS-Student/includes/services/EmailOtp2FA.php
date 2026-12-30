<?php

declare(strict_types=1);

require_once __DIR__ . '/../exceptions/DlsExceptions.php';

/**
 * Email OTP 2FA engine for Student Portal:
 * - 6-digit CSPRNG code hashed with HMAC-SHA256 (never stored plaintext)
 * - 5-minute expiration, single-use consumption, 60-second resend cooldown
 * - Dispatches real SMTP emails via Backend internal endpoint protected by HMAC secret.
 */
class DlsEmailOtp2FA
{
    public const EXPIRES_MINUTES = 5;
    public const RESEND_COOLDOWN_SECONDS = 60;
    public const MAX_ATTEMPTS_PER_WINDOW = 3;
    public const BASE_LOCKOUT_MINUTES = 5;
    public const MAX_LOCKOUT_MINUTES = 1440;
    private const SQL_DATETIME_FORMAT = 'Y-m-d H:i:s';

    public static function hashCode(int $studentId, string $code, string $purpose): string
    {
        return hash_hmac('sha256', $studentId . '|' . $purpose . '|' . $code, SSO_JWT_SECRET . '|dls-email-otp-2fa');
    }

    public static function maskEmail(string $email): string
    {
        $email = trim($email);
        if (!str_contains($email, '@')) {
            return '***';
        }
        [$local, $domain] = explode('@', $email, 2);
        $visible = strlen($local) <= 2 ? substr($local, 0, 1) : substr($local, 0, 2);
        return $visible . str_repeat('*', max(2, strlen($local) - strlen($visible))) . '@' . $domain;
    }

    public static function resendRemainingSeconds(PDO $pdo, int $studentId, string $purpose = 'login'): int
    {
        $stmt = $pdo->prepare(
            'SELECT sent_at FROM student_2fa_email_otps
             WHERE student_id = :sid AND purpose = :purpose
             ORDER BY id DESC LIMIT 1'
        );
        $stmt->execute(['sid' => $studentId, 'purpose' => $purpose]);
        $row = $stmt->fetch();
        if (!$row || empty($row['sent_at'])) {
            return 0;
        }
        $elapsed = time() - (int) strtotime((string) $row['sent_at'] . ' UTC');
        return max(0, self::RESEND_COOLDOWN_SECONDS - $elapsed);
    }

    /**
     * Generates a fresh 6-digit OTP, invalidates prior unused OTPs for the same purpose,
     * persists only its HMAC hash, and dispatches the email via backend SMTP.
     */
    public static function issueAndSend(PDO $pdo, array $student, string $purpose = 'login'): array
    {
        $studentId = (int) ($student['student_id'] ?? 0);
        $email = trim((string) ($student['email'] ?? ''));
        if ($studentId < 1 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new DlsSecurityException('Email akun belum valid. Perbarui email profil Anda terlebih dahulu.');
        }

        $cooldown = self::resendRemainingSeconds($pdo, $studentId, $purpose);
        if ($cooldown > 0) {
            throw new DlsSecurityException("Tunggu {$cooldown} detik sebelum mengirim ulang kode OTP.");
        }

        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $hash = self::hashCode($studentId, $code, $purpose);
        $nowUtc = gmdate(self::SQL_DATETIME_FORMAT);
        $expiresUtc = gmdate(self::SQL_DATETIME_FORMAT, time() + (self::EXPIRES_MINUTES * 60));

        // Send via backend SMTP first so failed delivery never consumes user's cooldown or old valid OTP.
        $secret = hash_hmac('sha256', 'dls-internal-2fa-otp', SSO_JWT_SECRET);
        $payload = json_encode([
            'to' => $email,
            'fullname' => (string) ($student['fullname'] ?? 'Student'),
            'npk' => (string) ($student['npk'] ?? '-'),
            'code' => $code,
            'purpose' => $purpose,
            'expiresMinutes' => self::EXPIRES_MINUTES,
        ], JSON_THROW_ON_ERROR);

        $context = stream_context_create([
            'http' => [
                'method' => 'POST',
                'header' => "Content-Type: application/json\r\nAccept: application/json\r\nX-Internal-Secret: {$secret}\r\nConnection: close\r\n",
                'content' => $payload,
                'timeout' => 15,
                'ignore_errors' => true,
            ],
            'ssl' => ['verify_peer' => true, 'verify_peer_name' => true],
        ]);
        $respBody = @file_get_contents(SSO_INTERNAL_API_URL . '/auth/internal/send-2fa-otp', false, $context);
        $status = 0;
        foreach (($http_response_header ?? []) as $h) {
            if (preg_match('/^HTTP\/\S+\s+(\d{3})/', $h, $m)) {
                $status = (int) $m[1];
            }
        }
        if ($status !== 200) {
            $decoded = is_string($respBody) ? json_decode($respBody, true) : null;
            $errMsg = (string) ($decoded['error']['message'] ?? 'Layanan email OTP sedang tidak tersedia.');
            throw new DlsSecurityException($errMsg);
        }

        // Invalidate previous unconsumed OTPs for this purpose and save the new hashed code.
        $pdo->prepare(
            'UPDATE student_2fa_email_otps SET consumed_at = :now
             WHERE student_id = :sid AND purpose = :purpose AND consumed_at IS NULL'
        )->execute(['now' => $nowUtc, 'sid' => $studentId, 'purpose' => $purpose]);

        $pdo->prepare(
            'INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at)
             VALUES (:sid, :hash, :purpose, :expires, :sent)'
        )->execute([
            'sid' => $studentId,
            'hash' => $hash,
            'purpose' => $purpose,
            'expires' => $expiresUtc,
            'sent' => $nowUtc,
        ]);

        return [
            'masked_email' => self::maskEmail($email),
            'cooldown_seconds' => self::RESEND_COOLDOWN_SECONDS,
            'expires_minutes' => self::EXPIRES_MINUTES,
        ];
    }

    /**
     * Verifies a 6-digit OTP code in constant time and marks it consumed atomically.
     */
    public static function verifyAndConsume(PDO $pdo, int $studentId, string $code, string $purpose = 'login'): bool
    {
        $code = preg_replace('/\D+/', '', $code) ?? '';
        $isValid = false;
        if (preg_match('/^\d{6}$/', $code)) {
            $expectedHash = self::hashCode($studentId, $code, $purpose);
            $nowUtc = gmdate(self::SQL_DATETIME_FORMAT);
            $stmt = $pdo->prepare(
                'SELECT id, code_hash, expires_at FROM student_2fa_email_otps
                 WHERE student_id = :sid AND purpose = :purpose AND consumed_at IS NULL
                 ORDER BY id DESC LIMIT 1'
            );
            $stmt->execute(['sid' => $studentId, 'purpose' => $purpose]);
            $row = $stmt->fetch();
            if ($row && strtotime((string) $row['expires_at'] . ' UTC') < time()) {
                $pdo->prepare('UPDATE student_2fa_email_otps SET consumed_at = :now WHERE id = :id')
                    ->execute(['now' => $nowUtc, 'id' => (int) $row['id']]);
            } elseif ($row && hash_equals((string) $row['code_hash'], $expectedHash)) {
                $upd = $pdo->prepare('UPDATE student_2fa_email_otps SET consumed_at = :now WHERE id = :id AND consumed_at IS NULL');
                $upd->execute(['now' => $nowUtc, 'id' => (int) $row['id']]);
                $isValid = $upd->rowCount() === 1;
            }
        }
        return $isValid;
    }

    // Returns current 2FA progressive lockout status for a student_accounts row.
    public static function getLockoutState(array $row): array
    {
        $lockedUntilRaw = (string) ($row['two_factor_locked_until'] ?? '');
        $lockedUntilTs = $lockedUntilRaw !== '' ? (int) strtotime($lockedUntilRaw . ' UTC') : 0;
        $remaining = max(0, $lockedUntilTs - time());
        return [
            'locked' => $remaining > 0,
            'remaining_seconds' => $remaining,
            'lockout_level' => (int) ($row['two_factor_lockout_level'] ?? 0),
            'failed_attempts' => (int) ($row['two_factor_failed_attempts'] ?? 0),
            'max_attempts' => self::MAX_ATTEMPTS_PER_WINDOW,
        ];
    }

    // Calculates exponential lockout minutes (5m, 10m, 20m, ... capped at 24h).
    public static function calculateLockoutMinutes(int $level): int
    {
        $safeLevel = max(1, min(10, $level));
        return min(self::MAX_LOCKOUT_MINUTES, self::BASE_LOCKOUT_MINUTES * (2 ** ($safeLevel - 1)));
    }

    // Atomically records a failed 2FA OTP attempt and locks the account at threshold.
    public static function recordFailure(PDO $pdo, int $studentId): array
    {
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare('SELECT two_factor_failed_attempts, two_factor_lockout_level, two_factor_locked_until FROM student_accounts WHERE student_id = :id FOR UPDATE');
            $stmt->execute(['id' => $studentId]);
            $row = $stmt->fetch();
            if (!$row) {
                $pdo->rollBack();
                return ['locked' => false, 'remaining_seconds' => 0, 'lockout_level' => 0, 'failed_attempts' => 0, 'max_attempts' => self::MAX_ATTEMPTS_PER_WINDOW];
            }

            $attempts = (int) ($row['two_factor_failed_attempts'] ?? 0) + 1;
            $level = (int) ($row['two_factor_lockout_level'] ?? 0);
            $lockedUntil = null;
            $justLocked = false;
            $lockMinutes = 0;

            if ($attempts >= self::MAX_ATTEMPTS_PER_WINDOW) {
                $level += 1;
                $lockMinutes = self::calculateLockoutMinutes($level);
                $lockedUntil = gmdate(self::SQL_DATETIME_FORMAT, time() + ($lockMinutes * 60));
                $attempts = 0;
                $justLocked = true;
            }

            $pdo->prepare(
                'UPDATE student_accounts
                 SET two_factor_failed_attempts = :attempts,
                     two_factor_lockout_level = :level,
                     two_factor_locked_until = :locked_until
                 WHERE student_id = :id'
            )->execute([
                'attempts' => $attempts,
                'level' => $level,
                'locked_until' => $lockedUntil,
                'id' => $studentId,
            ]);
            $pdo->commit();

            return [
                'locked' => $justLocked,
                'lockout_minutes' => $lockMinutes,
                'remaining_seconds' => $justLocked ? ($lockMinutes * 60) : 0,
                'lockout_level' => $level,
                'failed_attempts' => $attempts,
                'attempts_left' => $justLocked ? 0 : (self::MAX_ATTEMPTS_PER_WINDOW - $attempts),
                'max_attempts' => self::MAX_ATTEMPTS_PER_WINDOW,
            ];
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    // Resets 2FA failure and lockout counters upon successful verification or disable.
    public static function resetLockout(PDO $pdo, int $studentId): void
    {
        $pdo->prepare(
            'UPDATE student_accounts
             SET two_factor_failed_attempts = 0,
                 two_factor_lockout_level = 0,
                 two_factor_locked_until = NULL
             WHERE student_id = :id'
        )->execute(['id' => $studentId]);
    }
}
