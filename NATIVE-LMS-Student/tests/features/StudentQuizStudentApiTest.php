<?php

declare(strict_types=1);

// Feature tests for course quiz submission validation guards and legacy/live quiz controller flows.

use PHPUnit\Framework\TestCase;

final class StudentQuizStudentApiTest extends TestCase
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
        $_SERVER['REQUEST_URI'] = '/?route=/student/quiz';
        startAppSession();
        $_SESSION = [
            'student_id' => 1,
            'student_npk' => '400001',
            'role' => 'student',
            'user' => ['id' => 1, 'npk' => '400001', 'role' => 'student'],
        ];
        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
    }

    // Verifies session, material-completion, missing-PG, partial auto-submit, and duplicate-attempt guards in apiSubmitStudentCourseQuiz.
    public function testApiSubmitStudentQuizAttempts(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Student_Api.php';

        // Seed course + active quiz with PG + Essay questions via clean PDO fixture
        $pdo = db();
        $pdo->exec('DELETE FROM course_quiz_attempts');
        $pdo->exec('DELETE FROM course_quiz_attempt_sessions');
        $pdo->exec('DELETE FROM course_quiz_questions');
        $pdo->exec('DELETE FROM course_quizzes');
        $pdo->exec('DELETE FROM material_progress');

        $courseId = (int) $pdo->query("SELECT course_id FROM courses WHERE course_code = 'DX-K3-001' LIMIT 1")->fetchColumn();
        if ($courseId < 1) {
            $pdo->exec("INSERT INTO courses (course_code, title, description, category, status) VALUES ('DX-K3-001', 'LOTO', 'Desc', 'Wajib', 'active')");
            $courseId = (int) $pdo->lastInsertId();
        }
        $pdo->prepare("INSERT IGNORE INTO course_enrollments (course_id, student_id, enrollment_status) VALUES (?, 1, 'active')")->execute([$courseId]);
        $pdo->prepare("INSERT INTO course_quizzes (course_id, session_id, quiz_type, title, passing_score, max_tab_violations, status) VALUES (?, 0, 'post_test', 'Post Test K3', 70, 3, 'published')")
            ->execute([$courseId]);
        $quizId = (int) $pdo->lastInsertId();

        $pdo->prepare("INSERT INTO course_quiz_questions (quiz_id, question_type, question_text, options, correct_option, points, sort_order) VALUES (?, 'pg', 'Apa fungsi LOTO?', ?, 0, 50, 1)")
            ->execute([$quizId, json_encode(['Mengunci energi', 'Membuka katup'])]);
        $q1 = (int) $pdo->lastInsertId();

        $pdo->prepare("INSERT INTO course_quiz_questions (quiz_id, question_type, question_text, options, correct_option, points, sort_order) VALUES (?, 'essay', 'Jelaskan prosedur isolasi.', '[]', 0, 50, 2)")
            ->execute([$quizId]);
        $q2 = (int) $pdo->lastInsertId();

        // 1. Invalid student ID throws
        try {
            apiSubmitStudentCourseQuiz('DX-K3-001', 0, []);
            $this->fail('Expected RuntimeException');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('Sesi Student', $e->getMessage());
        }

        // 2. Uncompleted material requirement throws for post_test
        $pdo->exec("DELETE FROM course_materials WHERE session_id IN (SELECT session_id FROM course_sessions WHERE course_id = {$courseId})");
        $pdo->exec("DELETE FROM course_sessions WHERE course_id = {$courseId}");
        $pdo->prepare("INSERT INTO course_sessions (course_id, title, sort_order, status) VALUES (?, 'Sesi 1', 1, 'active')")->execute([$courseId]);
        $sessId = (int) $pdo->lastInsertId();
        $pdo->prepare("INSERT INTO course_materials (session_id, title, material_type, content, is_active, sort_order) VALUES (?, 'Mat 1', 'text', '<p>ok</p>', 1, 1)")->execute([$sessId]);
        $matId = (int) $pdo->lastInsertId();

        try {
            apiSubmitStudentCourseQuiz('DX-K3-001', 1, [(string) $q1 => '0', (string) $q2 => 'Isolasi energi'], $quizId);
            $this->fail('Expected uncompleted materials guard');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('materi', $e->getMessage());
        }

        // Complete material & verify partial PG missing throws when allowPartial=false
        $pdo->prepare("INSERT INTO material_progress (material_id, student_id, progress_status, completed_at) VALUES (?, 1, 'completed', UTC_TIMESTAMP())")->execute([$matId]);
        try {
            apiSubmitStudentCourseQuiz('DX-K3-001', 1, [(string) $q2 => 'Jawaban'], $quizId, [], false);
            $this->fail('Expected missing PG error');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('pilihan ganda', $e->getMessage());
        }

        // 3. Partial auto-submit succeeds with essay pending manual review
        $res = apiSubmitStudentCourseQuiz('DX-K3-001', 1, [(string) $q1 => '0', (string) $q2 => 'Tutup valve lalu gembok'], $quizId, [], true);
        $this->assertTrue($res['has_manual_questions']);
        $this->assertFalse($res['score_released']);
        $this->assertSame(1, $res['correct_count']);

        // 4. Duplicate attempt guard
        try {
            apiSubmitStudentCourseQuiz('DX-K3-001', 1, [(string) $q1 => '0', (string) $q2 => 'Ulang'], $quizId);
            $this->fail('Expected already attempted error');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('sudah pernah', $e->getMessage());
        }
    }

    // Verifies quiz controller violation beacon JSON response and GET quiz review rendering.
    public function testQuizControllerViolationsAndSubmit(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Student_Api.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Learning/DX_LMS_T_Student_Quiz.php';

        $ctrl = new DxLmsTStudentQuiz();

        // Violation beacon JSON response for live course post_test
        $pdo = db();
        $courseId = (int) $pdo->query("SELECT course_id FROM courses WHERE course_code = 'DX-K3-001' LIMIT 1")->fetchColumn();
        $quizId = (int) $pdo->query("SELECT quiz_id FROM course_quizzes WHERE course_id = {$courseId} LIMIT 1")->fetchColumn();
        $token = '11111111-1111-1111-1111-111111111111';
        $expiresAt = gmdate('Y-m-d H:i:s', time() + 3600);
        $pdo->prepare('INSERT IGNORE INTO course_quiz_attempt_sessions (quiz_id, student_id, session_token, started_at, expires_at, violation_count) VALUES (?, 1, ?, UTC_TIMESTAMP(), ?, 0)')
            ->execute([$quizId, $token, $expiresAt]);

        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_SESSION['csrf_token'] = 'csrf-q-1';
        $_GET = ['id' => 'DX-K3-001', 'type' => 'quiz', 'action' => 'record_violation'];
        $_POST = ['_csrf' => 'csrf-q-1', '_quiz_session' => $token, 'violation_type' => 'tab_switch', 'reason' => 'blur'];
        try {
            $ctrl->index();
            $this->fail('Expected JSON exit');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(200, $e->status);
        }

        // Render GET quiz review page
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_GET = ['id' => 'DX-K3-001', 'type' => 'quiz'];
        $_POST = [];
        ob_start();
        $ctrl->index();
        $html = (string) ob_get_clean();
        $this->assertStringContainsString('Post Test', $html);
    }
}
