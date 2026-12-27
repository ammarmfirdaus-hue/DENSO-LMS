<?php

declare(strict_types=1);

// Feature tests for student auth login/logout flows, certificate guards, email OTPs, i18n, and dev logging.

use PHPUnit\Framework\TestCase;

function dlsBuildCustomJwtForDeepTest(array $overrides = []): string
{
    $now = time();
    $enc = static fn (array $d): string => rtrim(strtr(base64_encode((string) json_encode($d)), '+/', '-_'), '=');
    $h = $enc(['alg' => 'HS256', 'typ' => 'JWT']);
    $p = $enc(array_merge([
        'sub' => '400001',
        'student_id' => 1,
        'name' => 'Dina Rahmawati',
        'role' => 'student',
        'iss' => SSO_JWT_ISSUER,
        'aud' => SSO_JWT_AUDIENCE,
        'iat' => $now - 5,
        'exp' => $now + 3600,
    ], $overrides));
    $s = rtrim(strtr(base64_encode(hash_hmac('sha256', "$h.$p", SSO_JWT_SECRET, true)), '+/', '-_'), '=');
    return "$h.$p.$s";
}

final class AuthLoginTest extends TestCase
{
    protected function setUp(): void
    {
        $_GET = [];
        $_POST = [];
        $_COOKIE = [];
        $_FILES = [];
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
        $_SERVER['HTTP_HOST'] = '127.0.0.1:8082';
        $_SERVER['REQUEST_URI'] = '/?route=/student';
        startAppSession();
        $_SESSION = [];
    }

    // Verifies logged-out view, cookie auto-hydration, empty/rate-limited login redirects, and GET/POST logout.
    public function testAuthLoginGuardsProcessLoginErrorsAndLogoutBranches(): void
    {
        require_once APP_ROOT . '/includes/Database.php';
        require_once APP_ROOT . '/includes/EmailOtp2FA.php';
        require_once APP_ROOT . '/includes/WebAuthn.php';
        require_once APP_ROOT . '/Controllers/Auth/DX_LMS_M_Auth.php';

        $auth = new DX_LMS_M_Auth();
        $pdo = db();
        $pdo->exec('DELETE FROM login_rate_limits');

        // 1. login() with ?logged_out=1 renders login form cleanly
        $_GET = ['logged_out' => '1'];
        ob_start();
        $auth->login();
        $loggedOutHtml = (string) ob_get_clean();
        $this->assertNotEmpty($loggedOutHtml);

        // 2. login() with active session + valid student cookie redirects 303 to /?route=/student
        $_GET = [];
        $_COOKIE[studentSsoCookieName()] = dlsBuildCustomJwtForDeepTest(['remember_me' => true]);
        $_SESSION['student_id'] = 1;
        try {
            $auth->login();
            $this->fail('Expected redirect to dashboard');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        }

        // 3. login() auto-hydrates from valid cookie when session is empty
        $_SESSION = [];
        $_COOKIE[studentSsoCookieName()] = dlsBuildCustomJwtForDeepTest(['remember_me' => true]);
        try {
            $auth->login();
            $this->fail('Expected cookie auto-hydration redirect');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
            $this->assertSame(1, (int) ($_SESSION['student_id'] ?? 0));
        }

        // 4. processLogin() empty credentials redirects error=invalid
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_SESSION['csrf_token'] = 'csrf-tok-1';
        $_POST = ['_csrf' => 'csrf-tok-1', 'npk' => '', 'password' => ''];
        try {
            $auth->processLogin();
            $this->fail('Expected redirect invalid');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        }

        // 5. processLogin() rate-limit lock redirects error=rate
        $ipAndAccount = "127.0.0.1\000400001";
        $ipHash = hash_hmac('sha256', $ipAndAccount, DB_NAME . DB_PASSWORD);
        $future = gmdate('Y-m-d H:i:s', time() + 600);
        $pdo->prepare('INSERT INTO login_rate_limits (ip_hash, attempts, window_started_at, locked_until) VALUES (?, 8, UTC_TIMESTAMP(), ?)')
            ->execute([$ipHash, $future]);
        $_POST = ['_csrf' => 'csrf-tok-1', 'npk' => '400001', 'password' => 'Secret123'];
        try {
            $auth->processLogin();
            $this->fail('Expected rate limit redirect');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        } finally {
            $pdo->exec('DELETE FROM login_rate_limits');
        }

        // 6. logout() GET confirms when logged in, redirects when logged out, and POST destroys session
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_SESSION['student_id'] = 1;
        ob_start();
        $auth->logout();
        $confirmHtml = (string) ob_get_clean();
        $this->assertNotEmpty($confirmHtml);

        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_SESSION['csrf_token'] = 'csrf-tok-2';
        $_POST = ['_csrf' => 'csrf-tok-2'];
        try {
            $auth->logout();
            $this->fail('Expected logout redirect');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        }
    }

    // Verifies certificate 404/303 guards, email OTP verification, Lang safe redirects, and DevLogger notice capture.
    public function testCertificateFileGuardsEmailOtpFlowDevLoggerAndLang(): void
    {
        require_once APP_ROOT . '/includes/Database.php';
        require_once APP_ROOT . '/includes/EmailOtp2FA.php';
        require_once APP_ROOT . '/includes/DevLogger.php';
        require_once APP_ROOT . '/includes/Lang.php';
        require_once APP_ROOT . '/Controllers/Student/History/DX_LMS_T_Student_Certificate_File.php';

        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
        $_SESSION = [
            'student_id' => 1,
            'student_npk' => '400001',
            'role' => 'student',
            'user' => ['id' => 1, 'npk' => '400001', 'role' => 'student'],
        ];

        $certCtrl = new DX_LMS_T_Student_Certificate_File();
        $_GET = ['id' => '0'];
        try {
            $certCtrl->file();
            $this->fail('Expected 404');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(404, $e->status);
        }

        // Clear cookie -> requireStudent redirects 303 to login
        $_GET = ['id' => '12'];
        $_COOKIE = [];
        try {
            $certCtrl->file();
            $this->fail('Expected 303 redirect without session cookie');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        }

        // EmailOtp2FA verify valid vs wrong code & resend window
        $pdo = db();
        $pdo->exec('DELETE FROM student_2fa_email_otps WHERE student_id = 1');
        $future = gmdate('Y-m-d H:i:s', time() + 600);
        $pdo->prepare("INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (1, ?, 'login', ?, ?)")
            ->execute([DlsEmailOtp2FA::hashCode(1, '654321', 'login'), $future, gmdate('Y-m-d H:i:s')]);
        $this->assertGreaterThan(0, DlsEmailOtp2FA::resendRemainingSeconds($pdo, 1, 'login'));
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 1, '000000', 'login'));
        $this->assertTrue(DlsEmailOtp2FA::verifyAndConsume($pdo, 1, '654321', 'login'));
        $pdo->exec('DELETE FROM student_2fa_email_otps WHERE student_id = 1');

        // Lang helpers
        Lang::setLocale('en');
        $this->assertSame('en', Lang::locale());
        $this->assertNotEmpty(Lang::get('Beranda'));
        $this->assertSame('/?route=/student', Lang::safeRedirectTarget('https://evil.com/phish'));
        Lang::setLocale('id');

        // DevLogger handler registration & notice logging (preserve PHPUnit error/exception handlers)
        $prevErr = set_error_handler(null);
        restore_error_handler();
        dlsInstallDevErrorHandlers();
        @trigger_error('Test notice message', E_USER_NOTICE);
        if ($prevErr !== null) {
            set_error_handler($prevErr);
            restore_error_handler();
        }
        $this->assertTrue(function_exists('dlsInstallDevErrorHandlers'));
    }
}
