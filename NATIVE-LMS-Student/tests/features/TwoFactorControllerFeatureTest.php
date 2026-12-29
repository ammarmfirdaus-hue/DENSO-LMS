<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/Controllers/Auth/DX_LMS_M_TwoFactor.php';

if (!defined('DLS_TEST_THROW_JSON_RESPONSE')) {
    define('DLS_TEST_THROW_JSON_RESPONSE', true);
}

// Helper to invoke a DX_LMS_M_TwoFactor JSON endpoint in-process via DlsTestJsonExitException.
function invokeTwoFactorJson(DxLmsMTwoFactor $ctrl, string $method, array $body = [], string $httpMethod = 'POST'): array
{
    $_SERVER['REQUEST_METHOD'] = $httpMethod;
    $GLOBALS['__DLS_TEST_JSON_BODY'] = $body;
    ob_start();
    try {
        $ctrl->$method();
        return ['status' => 200, 'payload' => []];
    } catch (DlsTestJsonExitException $e) {
        return ['status' => $e->status, 'payload' => $e->payload];
    } finally {
        ob_end_clean();
        unset($GLOBALS['__DLS_TEST_JSON_BODY']);
    }
}

final class TwoFactorControllerFeatureTest extends TestCase
{
    // Verifies DX_LMS_M_TwoFactor settings, Email OTP confirm, and toggle endpoints.
    public function testDxLmsMTwofactorSettingsEmail(): void
    {
        @startAppSession();
        $_SESSION['student_id'] = 1;
        $_SESSION['student_npk'] = '400001';
        $_SESSION['student_name'] = 'Dina Rahmawati';
        $_SESSION['role'] = 'student';
        $_SESSION['sso_mode'] = '';
        $_SESSION['user'] = ['npk' => '400001', 'name' => 'Dina Rahmawati', 'role' => 'student', 'mode' => ''];
        $_SESSION['csrf_token'] = bin2hex(random_bytes(16));
        $_SERVER['HTTP_X_CSRF_TOKEN'] = $_SESSION['csrf_token'];
        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();

        $pdo = db();
        $ctrl = new DxLmsMTwoFactor();

        // 1. status() returns masked email & method
        $st = invokeTwoFactorJson($ctrl, 'status', [], 'GET');
        $this->assertSame(200, $st['status']);
        $this->assertTrue((bool) ($st['payload']['has_email'] ?? false));

        // 2. setMethod rejects unknown methods (including deprecated webauthn) and disables cleanly
        $this->assertSame(400, invokeTwoFactorJson($ctrl, 'setMethod', ['method' => 'sms'])['status']);
        $this->assertSame(400, invokeTwoFactorJson($ctrl, 'setMethod', ['method' => 'webauthn'])['status']);
        $this->assertSame(200, invokeTwoFactorJson($ctrl, 'setMethod', ['method' => 'none'])['status']);

        // 3. emailConfirmEnable validates format, bad code, and valid OTP consumption
        $this->assertSame(400, invokeTwoFactorJson($ctrl, 'emailConfirmEnable', ['code' => '12'])['status']);
        $this->assertSame(400, invokeTwoFactorJson($ctrl, 'emailConfirmEnable', ['code' => '999999'])['status']);

        $validCode = '778899';
        $pdo->prepare('INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (:sid, :h, :p, :exp, :sent)')
            ->execute([
                'sid' => 1,
                'h' => DlsEmailOtp2FA::hashCode(1, $validCode, 'enable_verify'),
                'p' => 'enable_verify',
                'exp' => gmdate('Y-m-d H:i:s', time() + 300),
                'sent' => gmdate('Y-m-d H:i:s', time() - 5),
            ]);
        $confirmRes = invokeTwoFactorJson($ctrl, 'emailConfirmEnable', ['code' => $validCode]);
        $this->assertSame(200, $confirmRes['status']);
        $this->assertSame('email_otp', (string) ($confirmRes['payload']['method'] ?? ''));

        // 4. toggle(true) guides user to OTP setup; toggle(false) disables 2FA
        $this->assertSame(400, invokeTwoFactorJson($ctrl, 'toggle', ['enabled' => true])['status']);
        $this->assertSame(200, invokeTwoFactorJson($ctrl, 'toggle', ['enabled' => false])['status']);
    }

    // Verifies DX_LMS_M_TwoFactor pending login Email OTP challenge verification & lockout.
    public function testDxLmsMTwofactorPendingLogin(): void
    {
        @startAppSession();
        $_SESSION['csrf_token'] = bin2hex(random_bytes(16));
        $_SERVER['HTTP_X_CSRF_TOKEN'] = $_SESSION['csrf_token'];

        $pdo = db();
        $ctrl = new DxLmsMTwoFactor();
        DlsEmailOtp2FA::resetLockout($pdo, 1);

        // Unauthenticated without pending_2fa -> 401
        unset($_SESSION['pending_2fa']);
        $this->assertSame(401, invokeTwoFactorJson($ctrl, 'emailVerify', ['code' => '123456'])['status']);

        // Bad CSRF -> 403
        $_SERVER['HTTP_X_CSRF_TOKEN'] = 'wrong';
        $this->assertSame(403, invokeTwoFactorJson($ctrl, 'emailVerify', ['code' => '123456'])['status']);
        $_SERVER['HTTP_X_CSRF_TOKEN'] = $_SESSION['csrf_token'];

        // Seed pending Email OTP login session
        $ssoToken = signStudentCookieForTest();
        $_SESSION['pending_2fa'] = [
            'claims' => ['sub' => '400001', 'student_id' => 1, 'name' => 'Dina Rahmawati', 'role' => 'student'],
            'sso_token' => $ssoToken,
            'remember_me' => false,
            'method' => 'email_otp',
            'created_at' => time(),
        ];
        $this->assertSame(400, invokeTwoFactorJson($ctrl, 'emailVerify', ['code' => 'bad'])['status']);
        $this->assertSame(401, invokeTwoFactorJson($ctrl, 'emailVerify', ['code' => '000000'])['status']);
        $this->assertSame(429, invokeTwoFactorJson($ctrl, 'emailResend', [])['status']);

        $loginCode = '445566';
        $pdo->prepare('INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (1, :h, :p, :exp, :sent)')
            ->execute([
                'h' => DlsEmailOtp2FA::hashCode(1, $loginCode, 'login'),
                'p' => 'login',
                'exp' => gmdate('Y-m-d H:i:s', time() + 300),
                'sent' => gmdate('Y-m-d H:i:s', time() - 5),
            ]);
        $okOtp = invokeTwoFactorJson($ctrl, 'emailVerify', ['code' => $loginCode]);
        $this->assertSame(200, $okOtp['status']);
        $this->assertTrue(str_contains((string) ($okOtp['payload']['redirect'] ?? ''), 'route=/student'));

        $pdo->prepare("UPDATE student_accounts SET two_factor_enabled = 0, two_factor_method = 'none' WHERE student_id = 1")->execute();
        DlsEmailOtp2FA::resetLockout($pdo, 1);
    }
}
