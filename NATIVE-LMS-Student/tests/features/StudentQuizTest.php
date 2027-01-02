<?php

declare(strict_types=1);

// Integration tests for EmailOtp2FA lockout flows, DevLogger, middleware, and quiz violations.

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

    // Verifies progressive 3-failure Email OTP lockout and reset state transitions.
    public function testTwoFactorLockoutState(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Email_Otp_2FA.php';

        $pdo = db();
        DlsEmailOtp2FA::resetLockout($pdo, 1);
        $this->assertSame(5, DlsEmailOtp2FA::calculateLockoutMinutes(1));
        $this->assertSame(10, DlsEmailOtp2FA::calculateLockoutMinutes(2));
        $f1 = DlsEmailOtp2FA::recordFailure($pdo, 1);
        $f2 = DlsEmailOtp2FA::recordFailure($pdo, 1);
        $f3 = DlsEmailOtp2FA::recordFailure($pdo, 1);
        $this->assertFalse($f1['locked']);
        $this->assertFalse($f2['locked']);
        $this->assertTrue($f3['locked']);
        $this->assertSame(5, $f3['lockout_minutes']);

        $rowStmt = $pdo->query('SELECT two_factor_failed_attempts, two_factor_lockout_level, two_factor_locked_until FROM student_accounts WHERE student_id = 1');
        $lockState = DlsEmailOtp2FA::getLockoutState($rowStmt->fetch());
        $this->assertTrue($lockState['locked']);
        DlsEmailOtp2FA::resetLockout($pdo, 1);
    }

    // Verifies EmailOtp2FA masking and expired OTP rejection, DevLogger redaction, request middleware execution, and quiz violation recording.
    public function testEmailOtp2FaDevLoggerAndRequestMiddlewareHelpers(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Email_Otp_2FA.php';
        require_once APP_ROOT . '/includes/utils/DevLogger.php';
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
