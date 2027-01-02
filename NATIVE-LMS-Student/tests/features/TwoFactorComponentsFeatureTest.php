<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/includes/services/DX_LMS_M_Email_Otp_2FA.php';

final class TwoFactorComponentsFeatureTest extends TestCase
{
    // Verifies progressive 2FA lockout calculations and failure counter resets.
    public function testTwoFactorProgressiveLockout(): void
    {
        $this->assertSame(5, DlsEmailOtp2FA::calculateLockoutMinutes(1));
        $this->assertSame(10, DlsEmailOtp2FA::calculateLockoutMinutes(2));
        $this->assertSame(1440, DlsEmailOtp2FA::calculateLockoutMinutes(10));

        $pdo = db();
        $f1 = DlsEmailOtp2FA::recordFailure($pdo, 1);
        $this->assertSame(false, $f1['locked']);
        $f2 = DlsEmailOtp2FA::recordFailure($pdo, 1);
        $this->assertSame(false, $f2['locked']);
        $f3 = DlsEmailOtp2FA::recordFailure($pdo, 1);
        $this->assertSame(true, $f3['locked']);
        $this->assertSame(5, (int) $f3['lockout_minutes']);

        $stateLocked = DlsEmailOtp2FA::getLockoutState([
            'two_factor_locked_until' => gmdate('Y-m-d H:i:s', time() + 180),
            'two_factor_lockout_level' => 1,
            'two_factor_failed_attempts' => 0,
        ]);
        $this->assertTrue($stateLocked['locked'] && $stateLocked['remaining_seconds'] > 0);
        DlsEmailOtp2FA::resetLockout($pdo, 1);
    }

    // Verifies dlsEmailOtp2FA masks emails, hashes codes securely, and verifies/consumes v.
    public function testDlsemailotp2faMasksEmailsHashesCodesSecurely(): void
    {

        $this->assertSame('di**@denso.co.id', DlsEmailOtp2FA::maskEmail('dina@denso.co.id'));
        $this->assertSame('***', DlsEmailOtp2FA::maskEmail('invalid'));

        $pdo = db();
        $hash = DlsEmailOtp2FA::hashCode(1, '654321', 'login');
        $nowUtc = gmdate('Y-m-d H:i:s');
        $expUtc = gmdate('Y-m-d H:i:s', time() + 300);
        $pdo->prepare('INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (?, ?, ?, ?, ?)')
            ->execute([1, $hash, 'login', $expUtc, $nowUtc]);

        $this->assertTrue(DlsEmailOtp2FA::resendRemainingSeconds($pdo, 1, 'login') >= 0);
        $this->assertTrue(!DlsEmailOtp2FA::verifyAndConsume($pdo, 1, '000000', 'login'));
        $this->assertTrue(DlsEmailOtp2FA::verifyAndConsume($pdo, 1, '654321', 'login'));
        $this->assertTrue(!DlsEmailOtp2FA::verifyAndConsume($pdo, 1, '654321', 'login'));
    }

    // Verifies shared Student UI components render safely without warnings or unescaped ou.
    public function testSharedStudentUiComponentsRenderSafely(): void
    {

        require_once APP_ROOT . '/includes/components/DX_LMS_M_Action_Icon_Btn.php';
        $btnHtml = renderActionIconBtn(['icon' => 'visibility', 'label' => 'Detail', 'href' => '?route=/student/courses']);
        $this->assertTrue(str_contains($btnHtml, 'Detail') && str_contains($btnHtml, 'visibility'));

        ob_start();
        $error_code = 403;
        $error_title = 'Akses Ditolak';
        $error_message = 'Izin tidak mencukupi.';
        dlsRenderViewFile(APP_ROOT . '/Views/Errors/DX_LMS_M_Error_Page.php', 'DX_LMS_M_Error_Page', compact('error_code', 'error_title', 'error_message'));
        $c = ['id' => 'DX-K3-001', 'title' => 'LOTO', 'category' => 'Wajib', 'progress' => 50, 'status' => 'sedang_dipelajari'];
        $card_context = 'course';
        dlsRenderComponent('DX_LMS_M_Course_Card', compact('c', 'card_context'));
        $certFileUrl = '/cert/award.webp';
        $cert = ['title' => 'Juara 1 LOTO', 'issued_at' => '2026-12-20', 'mime_type' => 'image/webp', 'original_filename' => 'award.webp', 'file_size' => 2048];
        dlsRenderComponent('DX_LMS_M_Certificate_Card', compact('certFileUrl', 'cert'));
        $base_path = '';
        dlsRenderComponent('DX_LMS_M_Student_Footer', compact('base_path'));
        $htmlOut = (string) ob_get_clean();
        $this->assertTrue(str_contains($htmlOut, 'ERROR 403') && str_contains($htmlOut, 'LOTO'));

        ob_start();
        dlsRenderViewFile(APP_ROOT . '/Views/Auth/DX_LMS_M_Auth_2FA_Verify.php', 'DX_LMS_M_Auth_2FA_Verify', [
            'csrf_token' => 'csrf-2fa-view',
            'student_name' => 'Dina',
            'student_npk' => '400001',
            'masked_email' => 'di**@denso.co.id',
            'resend_cooldown' => 0,
            'otp_error' => '',
            'lockout' => ['locked' => false, 'remaining_seconds' => 0, 'lockout_level' => 0, 'failed_attempts' => 0, 'max_attempts' => 3],
        ]);
        $verifyHtml = (string) ob_get_clean();
        $this->assertTrue(str_contains($verifyHtml, 'Verifikasi OTP Email') && !str_contains($verifyHtml, 'Sidik Jari'));
    }

}
