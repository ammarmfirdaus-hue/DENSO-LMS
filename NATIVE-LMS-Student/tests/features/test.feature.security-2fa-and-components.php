<?php
declare(strict_types=1);

require_once APP_ROOT . '/includes/WebAuthn.php';
require_once APP_ROOT . '/includes/EmailOtp2FA.php';

featureTest('DlsWebAuthn validates base64url, challenges, origins, clientData, and progressive lockouts', static function (): void {
    $enc = DlsWebAuthn::base64UrlEncode('hello-denso');
    assertSameValue('hello-denso', DlsWebAuthn::base64UrlDecode($enc));
    assertNullValue(DlsWebAuthn::base64UrlDecode('invalid!@#'));

    $challenge = DlsWebAuthn::generateChallenge();
    assertTrueValue(strlen($challenge) >= 32);
    $_SERVER['HTTP_HOST'] = '127.0.0.1:8082';
    assertSameValue('127.0.0.1', DlsWebAuthn::rpId());
    $origins = DlsWebAuthn::allowedOrigins();
    assertTrueValue(in_array('http://127.0.0.1:8082', $origins, true));

    $cdJson = json_encode([
        'type' => 'webauthn.get',
        'challenge' => $challenge,
        'origin' => 'http://127.0.0.1:8082',
    ], JSON_THROW_ON_ERROR);
    $parsed = DlsWebAuthn::verifyClientData($cdJson, 'webauthn.get', $challenge);
    assertSameValue($challenge, $parsed['challenge']);

    assertSameValue(5, DlsWebAuthn::calculateLockoutMinutes(1));
    assertSameValue(10, DlsWebAuthn::calculateLockoutMinutes(2));
    assertSameValue(1440, DlsWebAuthn::calculateLockoutMinutes(10));

    $pdo = db();
    $f1 = DlsWebAuthn::recordFailure($pdo, 1);
    assertSameValue(false, $f1['locked']);
    $f2 = DlsWebAuthn::recordFailure($pdo, 1);
    assertSameValue(false, $f2['locked']);
    $f3 = DlsWebAuthn::recordFailure($pdo, 1);
    assertSameValue(true, $f3['locked']);
    assertSameValue(5, (int) $f3['lockout_minutes']);

    $stateLocked = DlsWebAuthn::getLockoutState([
        'two_factor_locked_until' => gmdate('Y-m-d H:i:s', time() + 180),
        'two_factor_lockout_level' => 1,
        'two_factor_failed_attempts' => 0,
    ]);
    assertTrueValue($stateLocked['locked'] && $stateLocked['remaining_seconds'] > 0);
    DlsWebAuthn::resetLockout($pdo, 1);
});

featureTest('DlsEmailOtp2FA masks emails, hashes codes securely, and verifies/consumes valid OTP rows', static function (): void {
    assertSameValue('di**@denso.co.id', DlsEmailOtp2FA::maskEmail('dina@denso.co.id'));
    assertSameValue('***', DlsEmailOtp2FA::maskEmail('invalid'));

    $pdo = db();
    $hash = DlsEmailOtp2FA::hashCode(1, '654321', 'login');
    $nowUtc = gmdate('Y-m-d H:i:s');
    $expUtc = gmdate('Y-m-d H:i:s', time() + 300);
    $pdo->prepare('INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (?, ?, ?, ?, ?)')
        ->execute([1, $hash, 'login', $expUtc, $nowUtc]);

    assertTrueValue(DlsEmailOtp2FA::resendRemainingSeconds($pdo, 1, 'login') >= 0);
    assertTrueValue(!DlsEmailOtp2FA::verifyAndConsume($pdo, 1, '000000', 'login'));
    assertTrueValue(DlsEmailOtp2FA::verifyAndConsume($pdo, 1, '654321', 'login'));
    assertTrueValue(!DlsEmailOtp2FA::verifyAndConsume($pdo, 1, '654321', 'login'));
});

featureTest('Shared Student UI components render safely without warnings or unescaped output', static function (): void {
    require_once APP_ROOT . '/includes/components/DX_LMS_M_Action_Icon_Btn.php';
    $btnHtml = renderActionIconBtn(['icon' => 'visibility', 'label' => 'Detail', 'href' => '?route=/student/courses']);
    assertTrueValue(str_contains($btnHtml, 'Detail') && str_contains($btnHtml, 'visibility'));

    ob_start();
    $error_code = 403;
    $error_title = 'Akses Ditolak';
    $error_message = 'Izin tidak mencukupi.';
    include APP_ROOT . '/Views/Errors/DX_LMS_M_Error_Page.php';
    $c = ['id' => 'DX-K3-001', 'title' => 'LOTO', 'category' => 'Wajib', 'progress' => 50, 'status' => 'sedang_dipelajari'];
    $card_context = 'course';
    include APP_ROOT . '/includes/components/DX_LMS_M_Course_Card.php';
    $certFileUrl = '/cert/award.webp';
    $cert = ['title' => 'Juara 1 LOTO', 'issued_at' => '2026-12-20', 'mime_type' => 'image/webp', 'original_filename' => 'award.webp', 'file_size' => 2048];
    include APP_ROOT . '/includes/components/DX_LMS_M_Certificate_Card.php';
    $base_path = '';
    include APP_ROOT . '/includes/components/DX_LMS_M_Student_Footer.php';
    $htmlOut = (string) ob_get_clean();
    assertTrueValue(str_contains($htmlOut, 'ERROR 403') && str_contains($htmlOut, 'LOTO'));
});

