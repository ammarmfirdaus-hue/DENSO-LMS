<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/includes/WebAuthn.php';
require_once APP_ROOT . '/includes/EmailOtp2FA.php';

final class TwoFactorComponentsFeatureTest extends TestCase
{
    // Verifies dlsWebAuthn validates base64url, challenges, origins, clientData, and progr.
    public function testDlswebauthnValidatesBase64urlChallengesOriginsClientdata(): void
    {

        $enc = DlsWebAuthn::base64UrlEncode('hello-denso');
        $this->assertSame('hello-denso', DlsWebAuthn::base64UrlDecode($enc));
        $this->assertNull(DlsWebAuthn::base64UrlDecode('invalid!@#'));

        $challenge = DlsWebAuthn::generateChallenge();
        $this->assertTrue(strlen($challenge) >= 32);
        $_SERVER['HTTP_HOST'] = '127.0.0.1:8082';
        $this->assertSame('127.0.0.1', DlsWebAuthn::rpId());
        $origins = DlsWebAuthn::allowedOrigins();
        $this->assertTrue(in_array('http://127.0.0.1:8082', $origins, true));

        $cdJson = json_encode([
            'type' => 'webauthn.get',
            'challenge' => $challenge,
            'origin' => 'http://127.0.0.1:8082',
        ], JSON_THROW_ON_ERROR);
        $parsed = DlsWebAuthn::verifyClientData($cdJson, 'webauthn.get', $challenge);
        $this->assertSame($challenge, $parsed['challenge']);

        $this->assertSame(5, DlsWebAuthn::calculateLockoutMinutes(1));
        $this->assertSame(10, DlsWebAuthn::calculateLockoutMinutes(2));
        $this->assertSame(1440, DlsWebAuthn::calculateLockoutMinutes(10));

        $pdo = db();
        $f1 = DlsWebAuthn::recordFailure($pdo, 1);
        $this->assertSame(false, $f1['locked']);
        $f2 = DlsWebAuthn::recordFailure($pdo, 1);
        $this->assertSame(false, $f2['locked']);
        $f3 = DlsWebAuthn::recordFailure($pdo, 1);
        $this->assertSame(true, $f3['locked']);
        $this->assertSame(5, (int) $f3['lockout_minutes']);

        $stateLocked = DlsWebAuthn::getLockoutState([
            'two_factor_locked_until' => gmdate('Y-m-d H:i:s', time() + 180),
            'two_factor_lockout_level' => 1,
            'two_factor_failed_attempts' => 0,
        ]);
        $this->assertTrue($stateLocked['locked'] && $stateLocked['remaining_seconds'] > 0);
        DlsWebAuthn::resetLockout($pdo, 1);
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
    }

}
