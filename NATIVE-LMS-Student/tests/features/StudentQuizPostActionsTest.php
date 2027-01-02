<?php

declare(strict_types=1);

// Feature tests for invalid quiz type redirects, violation recording, and excess-violation auto-submission.

use PHPUnit\Framework\TestCase;

final class StudentQuizPostActionsTest extends TestCase
{
    protected function setUp(): void
    {
        $_GET = [];
        $_POST = [];
        $_FILES = [];
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
        $_SERVER['HTTP_HOST'] = '127.0.0.1:8082';
        $_SERVER['REQUEST_URI'] = '/?route=/student/quiz';
        unset($_SERVER['HTTP_X_CSRF_TOKEN'], $_SERVER['HTTP_X_REQUESTED_WITH']);
        startAppSession();
        $_SESSION = [
            'student_id' => 1,
            'student_npk' => '400001',
            'student_name' => 'Dina Student',
            'role' => 'student',
            'csrf_token' => 'csrf-quiz-actions',
            'user' => [
                'id' => 1,
                'npk' => '400001',
                'fullname' => 'Dina Student',
                'name' => 'Dina Student',
                'role' => 'student',
            ],
        ];
        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
    }

    // Verifies invalid quiz types redirect and exceeding the tab-violation threshold triggers a 303 auto-submit redirect on reload.
    public function testInvalidTypeRedirectsAndLiveViolationAutoSubmits(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Student_Api.php';
        require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Learning/DX_LMS_T_Student_Quiz.php';

        $ctrl = new DxLmsTStudentQuiz();

        // 1. Invalid quiz type redirects to student courses
        $_GET = ['id' => 'DX-K3-001', 'type' => 'invalid_type'];
        try {
            $ctrl->index();
            $this->fail('Expected redirect on invalid quiz type');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(302, $e->status);
        }

        $pdo = db();
        $pdo->exec('DELETE FROM course_quiz_attempts WHERE student_id = 1');
        $pdo->exec('DELETE FROM course_quiz_attempt_sessions WHERE student_id = 1');
        $pdo->exec("INSERT INTO material_progress (student_id, material_id, progress_status)
                    SELECT 1, m.material_id, 'completed'
                    FROM course_materials m JOIN course_sessions s ON s.session_id = m.session_id
                    WHERE s.course_id = 10
                    ON DUPLICATE KEY UPDATE progress_status = 'completed'");

        // 2. GET starts session; excess violation count on reload auto-submits immediately
        $session = apiStartStudentCourseQuiz('DX-K3-001', 1, 301);
        $token = (string) ($session['session_token'] ?? '');
        $this->assertNotSame('', $token);

        // Record violation via controller POST action=record_violation
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_GET = ['id' => 'DX-K3-001', 'type' => 'quiz', 'quiz_id' => '301', 'action' => 'record_violation'];
        $_POST = [
            '_csrf' => 'csrf-quiz-actions',
            '_quiz_session' => $token,
            'violation_type' => 'blur',
            'reason' => 'Window switched'
        ];
        ob_start();
        try {
            $ctrl->index();
            ob_end_clean();
            $this->fail('Expected JSON response exit from record_violation');
        } catch (DlsTestJsonExitException $e) {
            ob_end_clean();
            $this->assertSame(200, $e->status);
            $this->assertTrue(isset($e->payload['violation_count']) || isset($e->payload['recorded']));
        }

        // Force violation count past limit (3) and verify GET auto-submits
        $pdo->prepare('UPDATE course_quiz_attempt_sessions SET violation_count = 10 WHERE session_token = :t')
            ->execute(['t' => $token]);
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_GET = ['id' => 'DX-K3-001', 'type' => 'quiz', 'quiz_id' => '301'];
        $_POST = [];
        ob_start();
        try {
            $ctrl->index();
            ob_end_clean();
            $this->fail('Expected 303 auto_submitted redirect');
        } catch (DlsTestJsonExitException $e) {
            ob_end_clean();
            $this->assertSame(303, $e->status);
            $this->assertStringContainsString('auto_submitted=1', (string) ($e->payload['redirect'] ?? ''));
        }

        // Clean up test state
        $pdo->exec('DELETE FROM course_quiz_attempts WHERE student_id = 1');
        $pdo->exec('DELETE FROM course_quiz_attempt_sessions WHERE student_id = 1');
    }
}
