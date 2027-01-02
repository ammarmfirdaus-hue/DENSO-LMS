<?php

declare(strict_types=1);

// Integration tests for student auth login/logout, quiz attempt submission, and learning/certificate controllers.

use PHPUnit\Framework\TestCase;

final class AuthControllerTest extends TestCase
{
    protected function setUp(): void
    {
        $_GET = [];
        $_POST = [];
        $_COOKIE = [];
        unset($_SERVER['HTTP_X_CSRF_TOKEN'], $_SERVER['HTTP_X_REQUESTED_WITH'], $_SERVER['HTTP_ACCEPT']);
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
        $_SERVER['HTTP_USER_AGENT'] = 'PHPUnit';
        startAppSession();
        $_SESSION = [];
    }

    // Verifies login rendering, empty/rate-limited login redirects, email OTP consumption, and POST logout.
    public function testAuthControllerLoginViewProcessEmail2FaAndLogout(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Email_Otp_2FA.php';
        require_once APP_ROOT . '/Controllers/Auth/DX_LMS_M_Auth.php';

        $auth = new DxLmsMAuth();
        $level = ob_get_level();

        // 1. GET login page renders cleanly when unauthenticated
        try {
            ob_start();
            $auth->login();
            $loginHtml = (string) ob_get_clean();
        } finally {
            while (ob_get_level() > $level) {
                ob_end_clean();
            }
        }
        $this->assertStringContainsString('Masuk ke Portal', $loginHtml);

        // 2. processLogin() with empty NPK redirects 303 to /login&error=invalid
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_SESSION['csrf_token'] = csrfToken();
        $_POST = ['_csrf' => $_SESSION['csrf_token'], 'npk' => '', 'password' => ''];
        try {
            $auth->processLogin();
            $this->fail('Expected redirect');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        }

        // 2b. Rate-limited account lockout triggers error=rate redirect
        $pdo = db();
        $ipAndAccount = '127.0.0.1' . "\0" . '400001';
        $ipHash = hash_hmac('sha256', $ipAndAccount, DB_NAME . DB_PASSWORD);
        $pdo->prepare('INSERT OR REPLACE INTO login_rate_limits (ip_hash, attempts, window_started_at, locked_until) VALUES (?, 8, ?, ?)')
            ->execute([$ipHash, gmdate('Y-m-d H:i:s'), gmdate('Y-m-d H:i:s', time() + 600)]);
        $_POST = ['_csrf' => $_SESSION['csrf_token'], 'npk' => '400001', 'password' => 'anypass'];
        try {
            $auth->processLogin();
            $this->fail('Expected rate-limit redirect');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        } finally {
            $pdo->prepare('DELETE FROM login_rate_limits WHERE ip_hash = ?')->execute([$ipHash]);
        }

        // 3. Valid email OTP flow inside EmailOtp2FA (issue -> verify success & consume)
        $pdo = db();
        $pdo->exec('DELETE FROM student_2fa_email_otps WHERE student_id = 1');
        $now = gmdate('Y-m-d H:i:s');
        $exp = gmdate('Y-m-d H:i:s', time() + 300);
        $codeHash = DlsEmailOtp2FA::hashCode(1, '654321', 'login');
        $stmt = $pdo->prepare("INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (1, ?, 'login', ?, ?)");
        $stmt->execute([$codeHash, $exp, $now]);

        $this->assertGreaterThan(0, DlsEmailOtp2FA::resendRemainingSeconds($pdo, 1, 'login'));
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 1, '000000', 'login'));
        $this->assertTrue(DlsEmailOtp2FA::verifyAndConsume($pdo, 1, '654321', 'login'));
        // Re-using consumed OTP must fail
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 1, '654321', 'login'));

        // 4. Logout clears session and redirects to /login
        $_SESSION['student_id'] = 1;
        $_SESSION['csrf_token'] = csrfToken();
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST['_csrf'] = $_SESSION['csrf_token'];
        try {
            $auth->logout();
            $this->fail('Expected logout redirect');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        }
    }

    // Verifies quiz page session token generation and successful POST quiz answer submission.
    public function testStudentQuizAttemptSubmissionAndAttemptReview(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Student_Api.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Learning/DX_LMS_T_Student_Quiz.php';

        $pdo = db();
        $pdo->exec('DELETE FROM course_quiz_attempts WHERE student_id = 1');

        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
        $_SESSION = [
            'student_id' => 1,
            'student_npk' => '400001',
            'student_name' => 'Dina Student',
            'role' => 'student',
            'csrf_token' => bin2hex(random_bytes(16)),
            'user' => ['id' => 1, 'npk' => '400001', 'name' => 'Dina Student', 'role' => 'student'],
        ];

        $ctrl = new DxLmsTStudentQuiz();
        $level = ob_get_level();
        $_GET = ['id' => 'DX-K3-001', 'type' => 'quiz', 'quiz_id' => '301', 'session_id' => '101'];
        $_SERVER['REQUEST_METHOD'] = 'GET';

        try {
            ob_start();
            $ctrl->index();
            $html = (string) ob_get_clean();
        } finally {
            while (ob_get_level() > $level) {
                ob_end_clean();
            }
        }
        $token = '';
        if (preg_match('/"examSessionToken":"([^"]+)"/', $html, $m)) {
            $token = (string) $m[1];
        }
        $this->assertNotEmpty($token);

        // Submit valid quiz answer through controller POST handler
        $qRows = $pdo->query('SELECT question_id, correct_option FROM course_quiz_questions WHERE quiz_id = 301')->fetchAll();
        $ans = [];
        foreach ($qRows as $qr) {
            $ans[(string) $qr['question_id']] = (string) ($qr['correct_option'] ?? 0);
        }

        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST = [
            '_csrf' => $_SESSION['csrf_token'],
            'quiz_id' => '301',
            '_quiz_session' => $token,
            'answers' => $ans,
        ];
        try {
            $ctrl->index();
            $this->fail('Expected post-submit redirect');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        }
        $pdo->exec('DELETE FROM course_quiz_attempts WHERE student_id = 1');
    }

    // Verifies video material rendering, completion redirect, and certificate file 404 guard on invalid ID.
    public function testLearningVideoAndCertFileGuards(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Learning/DX_LMS_T_Student_Learning.php';
        require_once APP_ROOT . '/Controllers/Student/History/DX_LMS_T_Student_Certificate_File.php';

        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
        $_SESSION = [
            'student_id' => 1,
            'student_npk' => '400001',
            'student_name' => 'Dina Student',
            'role' => 'student',
            'csrf_token' => bin2hex(random_bytes(16)),
            'user' => ['id' => 1, 'npk' => '400001', 'name' => 'Dina Student', 'role' => 'student'],
        ];

        $pdo = db();
        $pdo->exec('DELETE FROM material_progress WHERE student_id = 1 AND material_id = 202');
        $pdo->exec("INSERT OR REPLACE INTO material_progress (student_id, material_id, progress_status) VALUES (1, 201, 'completed')");
        $pdo->exec("INSERT INTO course_quiz_attempts (quiz_id, student_id, score, score_released, correct_count, total_questions, answers) VALUES (301, 1, 100, 1, 1, 1, '{\"401\":\"0\"}')");

        $learn = new DxLmsTStudentLearning();
        $level = ob_get_level();
        // Material index 1 is video type in seeded fixtures
        $_GET = ['id' => 'DX-K3-001', 'session_id' => '102', 'material_index' => '1'];
        $_SERVER['REQUEST_METHOD'] = 'GET';
        try {
            ob_start();
            $learn->index();
            $videoHtml = (string) ob_get_clean();
        } finally {
            while (ob_get_level() > $level) {
                ob_end_clean();
            }
        }
        $this->assertStringContainsString('Video Simulasi', $videoHtml);

        // POST completion for material index 1 redirects back with completed=1
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST = ['_csrf' => $_SESSION['csrf_token']];
        try {
            $learn->index();
            $this->fail('Expected redirect on material completion');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        } finally {
            $pdo->exec('DELETE FROM course_quiz_attempts WHERE student_id = 1 AND quiz_id = 301');
            $pdo->exec('DELETE FROM material_progress WHERE student_id = 1 AND material_id = 202');
        }

        // Certificate file controller invalid ID & missing token guards
        $certCtrl = new DxLmsTStudentCertificateFile();
        $_GET = ['id' => '0'];
        try {
            ob_start();
            $certCtrl->file();
            $this->fail('Expected 404');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(404, $e->status);
        } finally {
            while (ob_get_level() > $level) {
                ob_end_clean();
            }
        }
    }
}
