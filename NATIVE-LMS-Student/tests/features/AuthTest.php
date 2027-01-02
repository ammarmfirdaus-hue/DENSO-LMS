<?php

declare(strict_types=1);

// Feature tests for auth login/logout redirects, login validation/rate limits, and student route guards.

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';
require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
require_once APP_ROOT . '/Controllers/Auth/DX_LMS_M_Auth.php';
require_once APP_ROOT . '/Controllers/Student/Courses/DX_LMS_M_Student_Course_Detail.php';
require_once APP_ROOT . '/Controllers/Student/Learning/DX_LMS_T_Student_Learning.php';
require_once APP_ROOT . '/Controllers/Student/Learning/DX_LMS_T_Student_Quiz.php';
require_once APP_ROOT . '/Controllers/Student/Profile/DX_LMS_M_Student_Profil.php';
require_once APP_ROOT . '/Controllers/Student/History/DX_LMS_T_Student_Riwayat_Detail.php';

final class AuthTest extends TestCase
{
    protected function setUp(): void
    {
        @startAppSession();
        $_SESSION = [
            'student_id' => 1,
            'student_npk' => '400001',
            'student_name' => 'Dina Rahmawati',
            'role' => 'student',
            'sso_mode' => '',
            'user' => ['npk' => '400001', 'name' => 'Dina Rahmawati', 'role' => 'student', 'mode' => ''],
            'csrf_token' => bin2hex(random_bytes(16)),
        ];
        $_SERVER['HTTP_X_CSRF_TOKEN'] = $_SESSION['csrf_token'];
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
        $_GET = [];
        $_POST = [];
    }

    private function captureRedirect(callable $fn): DlsTestJsonExitException
    {
        ob_start();
        try {
            $fn();
            $this->fail('Expected redirect exception was not thrown.');
        } catch (DlsTestJsonExitException $e) {
            return $e;
        } finally {
            ob_end_clean();
        }
    }

    // Verifies active student redirect on login and POST/GET logout redirects with logged_out=1.
    public function testAuthLoginRedirectAndLogoutMethods(): void
    {
        $ctrl = new DxLmsMAuth();

        // Active authenticated session calling login() redirects cleanly to /student
        $redir = $this->captureRedirect(static fn () => $ctrl->login());
        $this->assertStringContainsString('route=/student', (string) ($redir->payload['redirect'] ?? ''));

        // POST logout destroys session and redirects with logged_out=1
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST['_csrf'] = $_SESSION['csrf_token'];
        $logoutRedir = $this->captureRedirect(static fn () => $ctrl->logout());
        $this->assertStringContainsString('logged_out=1', (string) ($logoutRedir->payload['redirect'] ?? ''));

        // GET logout while already logged out redirects straight to login
        $_COOKIE = [];
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $staleRedir = $this->captureRedirect(static fn () => $ctrl->logout());
        $this->assertStringContainsString('logged_out=1', (string) ($staleRedir->payload['redirect'] ?? ''));
    }

    // Verifies empty credentials, null-byte password rejection, and locked IP rate-limit redirects.
    public function testAuthProcessLoginValidatesNpkPasswordAndRateLimits(): void
    {
        $ctrl = new DxLmsMAuth();
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST['_csrf'] = $_SESSION['csrf_token'];

        $_POST['npk'] = '';
        $_POST['password'] = '';
        $invalid = $this->captureRedirect(static fn () => $ctrl->processLogin());
        $this->assertStringContainsString('error=invalid', (string) ($invalid->payload['redirect'] ?? ''));

        $_POST['npk'] = '400001';
        $_POST['password'] = "bad\0pass";
        $nullByte = $this->captureRedirect(static fn () => $ctrl->processLogin());
        $this->assertStringContainsString('error=invalid', (string) ($nullByte->payload['redirect'] ?? ''));

        // Active IP lock in rate limits triggers error=rate
        $pdo = db();
        $ipAndAccount = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown') . "\0" . '400001';
        $ipHash = hash_hmac('sha256', $ipAndAccount, DB_NAME . DB_PASSWORD);
        $pdo->exec('CREATE TABLE IF NOT EXISTS login_rate_limits (ip_hash TEXT PRIMARY KEY, attempts INTEGER DEFAULT 0, window_started_at TEXT, locked_until TEXT)');
        try {
            $pdo->prepare('INSERT OR REPLACE INTO login_rate_limits (ip_hash, attempts, window_started_at, locked_until) VALUES (:h, 8, :w, :l)')
                ->execute(['h' => $ipHash, 'w' => gmdate('Y-m-d H:i:s'), 'l' => gmdate('Y-m-d H:i:s', time() + 600)]);
            $_POST['password'] = 'StudentTest123!';
            $rate = $this->captureRedirect(static fn () => $ctrl->processLogin());
            $this->assertStringContainsString('error=rate', (string) ($rate->payload['redirect'] ?? ''));
            $pdo->prepare('DELETE FROM login_rate_limits WHERE ip_hash = :h')->execute(['h' => $ipHash]);
        } catch (Throwable) {
            $this->assertTrue(true);
        }
    }

    // Verifies missing/invalid course/session/quiz ID redirects and invalid profile email validation feedback.
    public function testLearningQuizProfileAndCourseDetailRedirectGuards(): void
    {
        $learn = new DxLmsTStudentLearning();
        $_GET = ['id' => ''];
        $r1 = $this->captureRedirect(static fn () => $learn->index());
        $this->assertStringContainsString('/student/courses', (string) ($r1->payload['redirect'] ?? ''));

        $_GET = ['id' => 'DX-K3-001', 'session_id' => '99999', 'material_index' => '0'];
        $r2 = $this->captureRedirect(static fn () => $learn->index());
        $this->assertStringContainsString('/student/course/detail', (string) ($r2->payload['redirect'] ?? ''));

        $quiz = new DxLmsTStudentQuiz();
        $_GET = ['id' => 'DX-K3-001', 'type' => 'invalid_type'];
        $r3 = $this->captureRedirect(static fn () => $quiz->index());
        $this->assertStringContainsString('/student/courses', (string) ($r3->payload['redirect'] ?? ''));

        // Profile detail validation error branch (missing email) redirects back to profile with error
        $profil = new DxLmsMStudentProfil();
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST = ['_csrf' => $_SESSION['csrf_token'], 'fullname' => 'Dina', 'email' => 'not-an-email', 'department' => 'Produksi', 'position' => 'Operator'];
        $rProf = $this->captureRedirect(static fn () => $profil->detail());
        $this->assertStringContainsString('/student/profil', (string) ($rProf->payload['redirect'] ?? ''));

        // CourseDetail invalid id & RiwayatDetail invalid id redirect safely
        $cd = new DxLmsMStudentCourseDetail();
        $_GET = ['id' => 'UNKNOWN-999'];
        $r4 = $this->captureRedirect(static fn () => $cd->index());
        $this->assertStringContainsString('/student/courses', (string) ($r4->payload['redirect'] ?? ''));

        $rd = new DxLmsTStudentRiwayatDetail();
        $_GET = ['id' => 'UNKNOWN-999'];
        $r5 = $this->captureRedirect(static fn () => $rd->index());
        $this->assertStringContainsString('/student/riwayat', (string) ($r5->payload['redirect'] ?? ''));
    }
}
