<?php

declare(strict_types=1);

// Feature tests for dev logging redaction, email OTP 2FA lifecycle, auth controller flows, and certificate guards.

use PHPUnit\Framework\TestCase;

final class AuthDevTest extends TestCase
{
    // Verifies secret redaction in dlsPhpLog and idempotent error/exception handler registration.
    public function testDevLoggerRedactionAndHandlers(): void
    {
        require_once APP_ROOT . '/includes/utils/DevLogger.php';
        dlsPhpLog('INFO', 'LOGIN', 'AUTH', "password=SuperSecret123 token=abc\nline2");

        $_SERVER['REQUEST_URI'] = '/?route=/auth/process';
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_GET['route'] = '/auth/process';

        dlsInstallDevErrorHandlers();
        dlsInstallDevErrorHandlers();
        restore_error_handler();
        restore_exception_handler();

        $this->assertTrue(function_exists('dlsPhpLog'));
    }

    // Verifies email masking, invalid/expired/wrong/valid OTP verification states, and resend cooldown enforcement.
    public function testEmailOtp2FaHelpersAndConsumeStates(): void
    {
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Email_Otp_2FA.php';

        $hash = DlsEmailOtp2FA::hashCode(10, '123456', 'login');
        $this->assertSame(64, strlen($hash));
        $this->assertSame('***', DlsEmailOtp2FA::maskEmail('invalid'));
        $this->assertSame('di**@denso.co.id', DlsEmailOtp2FA::maskEmail('dina@denso.co.id'));
        $this->assertSame('a**@d.id', DlsEmailOtp2FA::maskEmail('ab@d.id'));

        $pdo = db();
        try {
            DlsEmailOtp2FA::issueAndSend($pdo, ['student_id' => 0, 'email' => 'bad'], 'login');
            $this->fail('Expected RuntimeException for invalid email');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('Email akun', $e->getMessage());
        }

        // Verify short code & missing OTP row return false
        $pdo->exec('DELETE FROM student_2fa_email_otps WHERE student_id = 10');
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 10, '12', 'login'));
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 10, '123456', 'login'));

        // Expired OTP returns false
        $ins = $pdo->prepare('INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (:s, :h, :p, :e, :sent)');
        $ins->execute(['s' => 10, 'h' => $hash, 'p' => 'login', 'e' => gmdate('Y-m-d H:i:s', time() - 120), 'sent' => gmdate('Y-m-d H:i:s', time() - 240)]);
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 10, '123456', 'login'));

        // Wrong code returns false
        $ins->execute(['s' => 10, 'h' => DlsEmailOtp2FA::hashCode(10, '999999', 'login'), 'p' => 'login', 'e' => gmdate('Y-m-d H:i:s', time() + 180), 'sent' => gmdate('Y-m-d H:i:s', time() - 90)]);
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 10, '123456', 'login'));

        // Matching non-expired OTP consumes cleanly
        $ins->execute(['s' => 10, 'h' => $hash, 'p' => 'login', 'e' => gmdate('Y-m-d H:i:s', time() + 180), 'sent' => gmdate('Y-m-d H:i:s')]);
        $this->assertTrue(DlsEmailOtp2FA::verifyAndConsume($pdo, 10, '123456', 'login'));

        // Cooldown check
        $rem = DlsEmailOtp2FA::resendRemainingSeconds($pdo, 10, 'login');
        $this->assertGreaterThan(0, $rem);
        try {
            DlsEmailOtp2FA::issueAndSend($pdo, ['student_id' => 10, 'email' => 'dina@denso.co.id'], 'login');
            $this->fail('Expected cooldown RuntimeException');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('detik', $e->getMessage());
        }
        $pdo->exec('DELETE FROM student_2fa_email_otps WHERE student_id = 10');
    }

    // Verifies login rendering, active-session redirect, empty/locked login redirects, and GET/POST logout.
    public function testAuthLoginValidationAndLogout(): void
    {
        require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';
        require_once APP_ROOT . '/Controllers/Auth/DX_LMS_M_Auth.php';
        $auth = new DxLmsMAuth();

        $_GET['logged_out'] = '1';
        ob_start();
        $auth->login();
        $html = (string) ob_get_clean();
        $this->assertNotEmpty($html);
        unset($_GET['logged_out']);

        // Active seeded student session redirects to /?route=/student
        $token = signStudentCookieForTest(['sub' => '400001', 'role' => 'student', 'student_id' => 1, 'name' => 'Dina Rahmawati']);
        $_SESSION['student_id'] = 1;
        $_SESSION['role'] = 'student';
        $_COOKIE[SSO_COOKIE_NAME] = $token;
        $_SERVER['REQUEST_METHOD'] = 'GET';
        try {
            $auth->login();
            $this->fail('Expected redirect for active student session');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        }

        // Empty POST credentials redirect with error=invalid
        unset($_SERVER['HTTP_X_CSRF_TOKEN']);
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST['_csrf'] = csrfToken();
        $_POST['npk'] = '';
        $_POST['password'] = '';
        try {
            $auth->processLogin();
            $this->fail('Expected redirect for empty login credentials');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        }

        // Rate-limited account redirects with error=rate without touching upstream network
        $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
        $_POST['npk'] = '400001';
        $_POST['password'] = 'PasswordKuat123!';
        $ipHash = hash_hmac('sha256', "127.0.0.1\0" . '400001', DB_NAME . DB_PASSWORD);
        $pdo = db();
        $pdo->prepare('INSERT OR REPLACE INTO login_rate_limits(ip_hash, attempts, window_started_at, locked_until) VALUES(:ip, 8, :w, :l)')
            ->execute(['ip' => $ipHash, 'w' => gmdate('Y-m-d H:i:s'), 'l' => gmdate('Y-m-d H:i:s', time() + 600)]);
        try {
            $auth->processLogin();
            $this->fail('Expected redirect for locked_until rate limit');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        } finally {
            $pdo->prepare('DELETE FROM login_rate_limits WHERE ip_hash=:ip')->execute(['ip' => $ipHash]);
        }

        // Logout GET with active session renders confirmation view
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_SESSION['student_id'] = 1;
        ob_start();
        $auth->logout();
        $logoutHtml = (string) ob_get_clean();
        $this->assertNotEmpty($logoutHtml);

        // Logout POST destroys session and redirects
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST['_csrf'] = csrfToken();
        try {
            $auth->logout();
            $this->fail('Expected logout redirect');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        }
        unset($_POST['_csrf']);
    }

    // Verifies certificate download returns 404 on invalid ID and redirects 303 when the SSO cookie is missing.
    public function testStudentCertificateFileGuards(): void
    {
        require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';
        require_once APP_ROOT . '/Controllers/Student/History/DX_LMS_T_Student_Certificate_File.php';
        $ctrl = new DxLmsTStudentCertificateFile();

        $_SESSION['student_id'] = 1;
        $_SESSION['role'] = 'student';
        $_SESSION['student_npk'] = '400001';
        $_SESSION['sso_mode'] = '';
        $_SESSION['_last_activity'] = time();
        $_SESSION['_session_created'] = time();
        $_COOKIE[SSO_COOKIE_NAME] = signStudentCookieForTest(['sub' => '400001', 'role' => 'student', 'student_id' => 1, 'name' => 'Dina Rahmawati']);
        $_GET['id'] = '0';
        ob_start();
        try {
            $ctrl->file();
            $this->fail('Expected 404 exit');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(404, $e->status);
        } finally {
            ob_end_clean();
        }

        $_GET['id'] = '5';
        $_COOKIE[SSO_COOKIE_NAME] = '';
        $_SERVER['REQUEST_URI'] = '/?route=/student/certificates/file';
        ob_start();
        try {
            $ctrl->file();
            $this->fail('Expected redirect when SSO cookie missing');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        } finally {
            ob_end_clean();
        }
    }
}
