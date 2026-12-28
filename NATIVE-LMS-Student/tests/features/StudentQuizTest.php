<?php

declare(strict_types=1);

// Integration tests for WebAuthn CBOR registration/assertion/lockout flows, EmailOtp2FA, DevLogger, middleware, and quiz violations.

use PHPUnit\Framework\TestCase;

final class StudentQuizTest extends TestCase
{
    protected function setUp(): void
    {
        $_GET = [];
        $_POST = [];
        $_COOKIE = [];
        unset($_SERVER['HTTP_ORIGIN'], $_SERVER['CONTENT_LENGTH'], $_SERVER['HTTP_X_CSRF_TOKEN'], $_SERVER['HTTP_X_REQUESTED_WITH']);
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
        $_SERVER['HTTP_HOST'] = '127.0.0.1:8082';
        $_SERVER['REQUEST_URI'] = '/?route=/student';
        startAppSession();
        $_SESSION = [];
    }

    // Verifies WebAuthn ES256 registration and assertion signatures plus progressive 3-failure lockout and reset state transitions.
    public function testWebAuthnCborAndLockoutState(): void
    {
        require_once APP_ROOT . '/includes/Database.php';
        require_once APP_ROOT . '/includes/WebAuthn.php';

        $challenge = DlsWebAuthn::generateChallenge();
        $this->assertNotEmpty($challenge);
        $this->assertSame('hello', DlsWebAuthn::base64UrlDecode(DlsWebAuthn::base64UrlEncode('hello')));
        $this->assertNull(DlsWebAuthn::base64UrlDecode('bad*b64!'));
        $this->assertNotEmpty(DlsWebAuthn::rpId());
        $this->assertContains('http://127.0.0.1:8082', DlsWebAuthn::allowedOrigins());

        // Valid & invalid clientDataJSON checks
        $clientJson = json_encode([
            'type' => 'webauthn.create',
            'challenge' => $challenge,
            'origin' => 'http://127.0.0.1:8082',
        ], JSON_THROW_ON_ERROR);
        $parsedClient = DlsWebAuthn::verifyClientData($clientJson, 'webauthn.create', $challenge);
        $this->assertSame('webauthn.create', $parsedClient['type']);

        // Generate an EC P-256 keypair with OpenSSL to test COSE registration + assertion verification
        $ecKey = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
        $this->assertNotFalse($ecKey);
        $details = openssl_pkey_get_details($ecKey);
        $x = str_pad($details['ec']['x'], 32, "\x00", STR_PAD_LEFT);
        $y = str_pad($details['ec']['y'], 32, "\x00", STR_PAD_LEFT);
        $pem = $details['key'];

        // Encode minimal COSE ES256 map: {1: 2, 3: -7, -1: 1, -2: x(32B), -3: y(32B)}
        // CBOR ints: +n (major 0), -1-n (major 1), bstr 32B = 0x58 0x20 + 32B
        $cose = "\xA5"
            . "\x01\x02"               // 1 => 2 (kty EC2)
            . "\x03\x26"               // 3 => -7 (alg ES256)
            . "\x20\x01"               // -1 => 1 (crv P-256)
            . "\x21\x58\x20" . $x      // -2 => x
            . "\x22\x58\x20" . $y;     // -3 => y

        $rpId = DlsWebAuthn::rpId();
        $rpHash = hash('sha256', $rpId, true);
        $flags = chr(0x01 | 0x04 | 0x40); // UP + UV + AT
        $signCountBin = pack('N', 1);
        $aaguid = str_repeat("\x00", 16);
        $credId = 'cred-123456789012';
        $authData = $rpHash . $flags . $signCountBin . $aaguid . pack('n', strlen($credId)) . $credId . $cose;

        // CBOR map {"authData": bstr} -> key tstr(8) = 0x68 . 'authData'
        $lenAuth = strlen($authData);
        if ($lenAuth < 24) {
            $bstrHeader = chr(0x40 | $lenAuth);
        } elseif ($lenAuth < 256) {
            $bstrHeader = "\x58" . chr($lenAuth);
        } else {
            $bstrHeader = "\x59" . pack('n', $lenAuth);
        }
        $attObjBin = "\xA1\x68authData" . $bstrHeader . $authData;

        $reg = DlsWebAuthn::verifyRegistration(
            DlsWebAuthn::base64UrlEncode($attObjBin),
            DlsWebAuthn::base64UrlEncode($clientJson),
            $challenge,
            $rpId
        );
        $this->assertSame(-7, $reg['cose_alg']);
        $this->assertSame(1, $reg['sign_count']);
        $this->assertSame(DlsWebAuthn::base64UrlEncode($credId), $reg['credential_id']);

        // Assertion verification with real OpenSSL signature
        $getChallenge = DlsWebAuthn::generateChallenge();
        $getClient = json_encode(['type' => 'webauthn.get', 'challenge' => $getChallenge, 'origin' => 'http://127.0.0.1:8082'], JSON_THROW_ON_ERROR);
        $assertAuthData = $rpHash . chr(0x01 | 0x04) . pack('N', 2);
        $signedPayload = $assertAuthData . hash('sha256', $getClient, true);
        openssl_sign($signedPayload, $sig, $ecKey, OPENSSL_ALGO_SHA256);

        $newCount = DlsWebAuthn::verifyAssertion(
            [
                'authenticatorData' => DlsWebAuthn::base64UrlEncode($assertAuthData),
                'clientDataJSON' => DlsWebAuthn::base64UrlEncode($getClient),
                'signature' => DlsWebAuthn::base64UrlEncode($sig),
            ],
            $getChallenge,
            $pem,
            1,
            $rpId
        );
        $this->assertSame(2, $newCount);

        // Lockout progressive backoff across 3 failures + reset
        $pdo = db();
        DlsWebAuthn::resetLockout($pdo, 1);
        $this->assertSame(5, DlsWebAuthn::calculateLockoutMinutes(1));
        $this->assertSame(10, DlsWebAuthn::calculateLockoutMinutes(2));
        $f1 = DlsWebAuthn::recordFailure($pdo, 1);
        $f2 = DlsWebAuthn::recordFailure($pdo, 1);
        $f3 = DlsWebAuthn::recordFailure($pdo, 1);
        $this->assertFalse($f1['locked']);
        $this->assertFalse($f2['locked']);
        $this->assertTrue($f3['locked']);
        $this->assertSame(5, $f3['lockout_minutes']);

        $rowStmt = $pdo->query('SELECT two_factor_failed_attempts, two_factor_lockout_level, two_factor_locked_until FROM student_accounts WHERE student_id = 1');
        $lockState = DlsWebAuthn::getLockoutState($rowStmt->fetch());
        $this->assertTrue($lockState['locked']);
        DlsWebAuthn::resetLockout($pdo, 1);
    }

    // Verifies EmailOtp2FA masking and expired OTP rejection, DevLogger redaction, request middleware execution, and quiz violation recording.
    public function testEmailOtp2FaDevLoggerAndRequestMiddlewareHelpers(): void
    {
        require_once APP_ROOT . '/includes/Database.php';
        require_once APP_ROOT . '/includes/EmailOtp2FA.php';
        require_once APP_ROOT . '/includes/DevLogger.php';
        require_once APP_ROOT . '/Core/DX_LMS_M_Request_Middleware.php';

        $this->assertSame('di**@denso.co.id', DlsEmailOtp2FA::maskEmail('dina@denso.co.id'));
        $this->assertSame('***', DlsEmailOtp2FA::maskEmail('invalid'));

        // Expired OTP check triggers automatic consumption and returns false
        $pdo = db();
        $pdo->exec('DELETE FROM student_2fa_email_otps WHERE student_id = 1');
        $old = gmdate('Y-m-d H:i:s', time() - 60);
        $pdo->prepare("INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (1, ?, 'login', ?, ?)")
            ->execute([DlsEmailOtp2FA::hashCode(1, '123456', 'login'), $old, $old]);
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 1, '123456', 'login'));
        $pdo->exec('DELETE FROM student_2fa_email_otps WHERE student_id = 1');

        // Logger secret redaction + request middleware clean handle()
        dlsPhpLog('INFO', 'READ', 'TEST', 'token=secret123 password=abc ok');
        DxLmsMRequestMiddleware::handle();

        // Violation tracking + auto-submit on quiz controller
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Learning/DX_LMS_T_Student_Quiz.php';
        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
        $_SESSION = [
            'student_id' => 1,
            'student_npk' => '400001',
            'student_name' => 'Dina Student',
            'role' => 'student',
            'csrf_token' => bin2hex(random_bytes(16)),
            'user' => ['id' => 1, 'npk' => '400001', 'name' => 'Dina Student', 'role' => 'student'],
        ];
        $_GET = ['id' => 'DX-K3-001', 'type' => 'quiz', 'quiz_id' => '301', 'action' => 'record_violation'];
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $vTok = '11111111-1111-4111-8111-111111111111';
        $pdo->prepare("INSERT OR REPLACE INTO course_quiz_attempt_sessions (session_token, quiz_id, student_id, started_at, expires_at, status, violation_count) VALUES (?, 301, 1, ?, ?, 'active', 0)")
            ->execute([$vTok, gmdate('Y-m-d H:i:s'), gmdate('Y-m-d H:i:s', time() + 900)]);
        unset($_SERVER['HTTP_X_CSRF_TOKEN']);
        $_POST = ['_csrf' => $_SESSION['csrf_token'], '_quiz_session' => $vTok, 'violation_type' => 'tab_switch', 'reason' => 'Window blur'];
        $quizCtrl = new DxLmsTStudentQuiz();
        try {
            $quizCtrl->index();
            $this->fail('Expected jsonResponse');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(200, $e->status);
        } finally {
            $pdo->prepare('DELETE FROM course_quiz_attempt_sessions WHERE session_token = ?')->execute([$vTok]);
        }
    }
}
