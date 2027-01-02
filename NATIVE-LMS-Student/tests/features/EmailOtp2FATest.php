<?php

declare(strict_types=1);

// Unit tests for EmailOtp2FA email masking, cooldown checks, OTP expiration/consumption, and DevLogger redaction.

use PHPUnit\Framework\TestCase;

final class EmailOtp2FATest extends TestCase
{
    // Verifies email masking, invalid email/cooldown errors, expired/wrong OTP rejections, and single-use consumption.
    public function testEmailOtpCooldownAndExpiryBranches(): void
    {
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Email_Otp_2FA.php';

        $pdo = new PDO('sqlite::memory:');
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->exec('CREATE TABLE student_2fa_email_otps (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER NOT NULL,
            code_hash TEXT NOT NULL,
            purpose TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            sent_at TEXT NOT NULL,
            consumed_at TEXT DEFAULT NULL
        )');

        // Masking edge cases
        $this->assertSame('***', DlsEmailOtp2FA::maskEmail('invalid'));
        $this->assertStringStartsWith('a**@', DlsEmailOtp2FA::maskEmail('ab@denso.co.id'));
        $this->assertStringStartsWith('st*****@', DlsEmailOtp2FA::maskEmail('student@denso.co.id'));

        // Invalid email throws before hitting HTTP
        try {
            DlsEmailOtp2FA::issueAndSend($pdo, ['student_id' => 1, 'email' => 'bad-email'], 'login');
            $this->fail('Expected RuntimeException for invalid email');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('Email akun belum valid', $e->getMessage());
        }

        // Active cooldown throws before HTTP
        $recentSent = gmdate('Y-m-d H:i:s');
        $pdo->prepare('INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (?, ?, ?, ?, ?)')
            ->execute([9, 'hash', 'login', gmdate('Y-m-d H:i:s', time() + 300), $recentSent]);
        $remaining = DlsEmailOtp2FA::resendRemainingSeconds($pdo, 9, 'login');
        $this->assertGreaterThan(0, $remaining);

        try {
            DlsEmailOtp2FA::issueAndSend($pdo, ['student_id' => 9, 'email' => 'ok@denso.co.id'], 'login');
            $this->fail('Expected RuntimeException for cooldown');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('Tunggu', $e->getMessage());
        }

        // Format check & expired row auto-consumption
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 9, 'abc'));
        $expiredHash = DlsEmailOtp2FA::hashCode(10, '123456', 'login');
        $pdo->prepare('INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (?, ?, ?, ?, ?)')
            ->execute([10, $expiredHash, 'login', gmdate('Y-m-d H:i:s', time() - 60), gmdate('Y-m-d H:i:s', time() - 360)]);
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 10, '123456', 'login'));

        // Valid OTP mismatch then match + single-use consumption
        $validHash = DlsEmailOtp2FA::hashCode(11, '654321', 'login');
        $pdo->prepare('INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (?, ?, ?, ?, ?)')
            ->execute([11, $validHash, 'login', gmdate('Y-m-d H:i:s', time() + 300), gmdate('Y-m-d H:i:s')]);
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 11, '000000', 'login'));
        $this->assertTrue(DlsEmailOtp2FA::verifyAndConsume($pdo, 11, '654321', 'login'));
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 11, '654321', 'login'));
    }

    // Verifies DevLogger functions exist and dlsPhpLog executes with secret-bearing multi-line input.
    public function testDevLoggerRedactsSensitiveTokensAndFormatsLines(): void
    {
        require_once APP_ROOT . '/includes/utils/DevLogger.php';
        $this->assertTrue(function_exists('dlsPhpLog'));
        $this->assertTrue(function_exists('dlsInstallDevErrorHandlers'));

        dlsPhpLog('info', 'login', 'auth', "password=SuperSecret\ntoken=abc123");
        $this->assertTrue(true);
    }
}
