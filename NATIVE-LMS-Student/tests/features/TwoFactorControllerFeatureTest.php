<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/Controllers/Auth/DX_LMS_M_TwoFactor.php';
require_once APP_ROOT . '/includes/WebAuthn.php';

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
    // Verifies dX_LMS_M_TwoFactor settings, Email OTP confirm, toggle, and WebAuthn device.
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
        $this->assertSame(true, (bool) ($st['payload']['has_email'] ?? false));

        // 2. setMethod invalid / none / webauthn-without-device / email_otp without SMTP
        $this->assertSame(400, invokeTwoFactorJson($ctrl, 'setMethod', ['method' => 'sms'])['status']);
        $this->assertSame(200, invokeTwoFactorJson($ctrl, 'setMethod', ['method' => 'none'])['status']);
        $this->assertSame(400, invokeTwoFactorJson($ctrl, 'setMethod', ['method' => 'webauthn'])['status']);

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

        // 4. toggle off/on & registerOptions / registerVerify validation / deleteDevice
        $this->assertSame(400, invokeTwoFactorJson($ctrl, 'toggle', ['enabled' => true])['status']);
        $regOpts = invokeTwoFactorJson($ctrl, 'registerOptions', []);
        $this->assertSame(200, $regOpts['status']);
        $this->assertTrue(!empty($regOpts['payload']['publicKey']['challenge']));

        // Expired challenge branch on registerVerify
        $_SESSION['webauthn_reg_challenge_at'] = time() - 300;
        $this->assertSame(400, invokeTwoFactorJson($ctrl, 'registerVerify', [])['status']);

        // Fresh challenge with invalid payload hits verifyRegistration exception branch
        invokeTwoFactorJson($ctrl, 'registerOptions', []);
        $this->assertSame(400, invokeTwoFactorJson($ctrl, 'registerVerify', ['attestationObject' => 'bad', 'clientDataJSON' => 'bad'])['status']);

        // Seed passkey row to exercise webauthn enable, toggle(true), and deleteDevice cleanup
        $keyPair = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
        $pubPem = (openssl_pkey_get_details($keyPair))['key'];
        $credId = DlsWebAuthn::base64UrlEncode(random_bytes(16));
        $pdo->prepare('INSERT INTO student_webauthn_credentials (student_id, credential_id, public_key_pem, cose_alg, sign_count, device_label, transports) VALUES (1, :cid, :pem, -7, 1, :lbl, :tr)')
            ->execute(['cid' => $credId, 'pem' => $pubPem, 'lbl' => 'Security Key Test', 'tr' => 'internal']);
        $credRowId = (int) $pdo->lastInsertId();

        $this->assertSame(200, invokeTwoFactorJson($ctrl, 'setMethod', ['method' => 'webauthn'])['status']);
        $this->assertSame(200, invokeTwoFactorJson($ctrl, 'toggle', ['enabled' => true])['status']);
        $this->assertSame(400, invokeTwoFactorJson($ctrl, 'deleteDevice', ['id' => 0])['status']);
        $delRes = invokeTwoFactorJson($ctrl, 'deleteDevice', ['id' => $credRowId]);
        $this->assertSame(200, $delRes['status']);
        $this->assertSame(0, (int) ($delRes['payload']['remaining'] ?? -1));
        $this->assertSame(200, invokeTwoFactorJson($ctrl, 'toggle', ['enabled' => false])['status']);
    }

    // Verifies dX_LMS_M_TwoFactor pending login Email OTP & WebAuthn challenge verificatio.
    public function testDxLmsMTwofactorPendingLogin(): void
    {

        @startAppSession();
        $_SESSION['csrf_token'] = bin2hex(random_bytes(16));
        $_SERVER['HTTP_X_CSRF_TOKEN'] = $_SESSION['csrf_token'];

        $pdo = db();
        $ctrl = new DxLmsMTwoFactor();
        DlsWebAuthn::resetLockout($pdo, 1);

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

        // Refresh CSRF token after createStudentSession() before testing WebAuthn assertion
        $_SESSION['csrf_token'] = bin2hex(random_bytes(16));
        $_SERVER['HTTP_X_CSRF_TOKEN'] = $_SESSION['csrf_token'];

        // Seed WebAuthn assertion challenge flow
        $keyPair = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
        $pubPem = (openssl_pkey_get_details($keyPair))['key'];
        $credId = DlsWebAuthn::base64UrlEncode(random_bytes(16));
        $pdo->prepare('INSERT INTO student_webauthn_credentials (student_id, credential_id, public_key_pem, cose_alg, sign_count, device_label, transports) VALUES (1, :cid, :pem, -7, 0, :lbl, :tr)')
            ->execute(['cid' => $credId, 'pem' => $pubPem, 'lbl' => 'Phone Key', 'tr' => 'internal']);
        $credRowId = (int) $pdo->lastInsertId();

        $_SESSION['pending_2fa'] = [
            'claims' => ['sub' => '400001', 'student_id' => 1, 'name' => 'Dina Rahmawati', 'role' => 'student'],
            'sso_token' => $ssoToken,
            'remember_me' => false,
            'method' => 'webauthn',
            'created_at' => time(),
        ];
        $opts = invokeTwoFactorJson($ctrl, 'assertOptions', []);
        $this->assertSame(200, $opts['status']);
        $this->assertNotSame('', (string) ($opts['payload']['publicKey']['challenge'] ?? ''));

        // Failure report & bad credential id increment attempts
        $this->assertSame(401, invokeTwoFactorJson($ctrl, 'verifyAssertion', ['failed' => true])['status']);
        $this->assertSame(400, invokeTwoFactorJson($ctrl, 'verifyAssertion', [])['status']);

        // Real ECDSA signed WebAuthn assertion -> 200 OK
        invokeTwoFactorJson($ctrl, 'assertOptions', []);
        $challenge = (string) $_SESSION['webauthn_auth_challenge'];
        $origins = DlsWebAuthn::allowedOrigins();
        $clientDataJson = json_encode(['type' => 'webauthn.get', 'challenge' => $challenge, 'origin' => $origins[0]], JSON_THROW_ON_ERROR);
        $rpHash = hash('sha256', DlsWebAuthn::rpId(), true);
        $authData = $rpHash . chr(0x05) . pack('N', 5);
        $signedBytes = $authData . hash('sha256', $clientDataJson, true);
        openssl_sign($signedBytes, $sig, $keyPair, OPENSSL_ALGO_SHA256);

        $okAssert = invokeTwoFactorJson($ctrl, 'verifyAssertion', [
            'id' => $credId,
            'authenticatorData' => DlsWebAuthn::base64UrlEncode($authData),
            'clientDataJSON' => DlsWebAuthn::base64UrlEncode($clientDataJson),
            'signature' => DlsWebAuthn::base64UrlEncode($sig),
        ]);
        $this->assertSame(200, $okAssert['status']);
        $this->assertSame(true, (bool) ($okAssert['payload']['ok'] ?? false));

        // Clean up temporary credential & restore default unlocked non-2FA state
        $pdo->prepare('DELETE FROM student_webauthn_credentials WHERE id = :id')->execute(['id' => $credRowId]);
        $pdo->prepare("UPDATE student_accounts SET two_factor_enabled = 0, two_factor_method = 'none' WHERE student_id = 1")->execute();
        DlsWebAuthn::resetLockout($pdo, 1);
    }

}
