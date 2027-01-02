<?php

declare(strict_types=1);

// Feature tests for student quiz submission APIs, quiz controller violation recording, and profile/learning controllers.

use PHPUnit\Framework\TestCase;

final class StudentQuizApiTest extends TestCase
{
    protected function setUp(): void
    {
        $_GET = [];
        $_POST = [];
        $_FILES = [];
        unset($_SERVER['HTTP_X_CSRF_TOKEN'], $_SERVER['HTTP_X_REQUESTED_WITH'], $_SERVER['HTTP_ACCEPT']);
        $_SERVER['REQUEST_METHOD'] = 'GET';
        startAppSession();
        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
        $_SESSION = [
            'student_id' => 1,
            'student_npk' => '400001',
            'student_name' => 'Dina Student',
            'user' => ['id' => 1, 'npk' => '400001', 'name' => 'Dina Student', 'role' => 'student'],
        ];
    }

    // Verifies module quiz auto-grading, duplicate attempt blocking, and post-test submission with essay questions.
    public function testApiSubmitModuleAndPostTestQuiz(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Student_Api.php';
        $pdo = db();

        $pdo->exec('DELETE FROM course_quiz_attempts WHERE student_id = 1');
        $pdo->exec('DELETE FROM material_progress WHERE student_id = 1');
        $pdo->exec("INSERT INTO material_progress (student_id, material_id, progress_status)
                    SELECT 1, m.material_id, 'completed'
                    FROM course_materials m JOIN course_sessions s ON s.session_id = m.session_id
                    WHERE s.course_id = 10");

        $qRows301 = $pdo->query('SELECT question_id, question_type, correct_option FROM course_quiz_questions WHERE quiz_id = 301')->fetchAll();
        $answers301 = [];
        foreach ($qRows301 as $qr) {
            $answers301[(string) $qr['question_id']] = (string) ($qr['correct_option'] ?? 0);
        }

        // 1. Module quiz (301) pure PG auto-graded pass
        $modResult = apiSubmitStudentCourseQuiz('DX-K3-001', 1, $answers301, 301);
        $this->assertGreaterThan(0.0, (float) $modResult['score']);
        $this->assertTrue((bool) $modResult['passed']);

        // Duplicate attempt blocked
        try {
            apiSubmitStudentCourseQuiz('DX-K3-001', 1, $answers301, 301);
            $this->fail('Expected duplicate attempt rejection');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('sudah pernah', $e->getMessage());
        }

        // 2. Post test (302) answers built dynamically by question_type
        $qRows302 = $pdo->query('SELECT question_id, question_type, correct_option FROM course_quiz_questions WHERE quiz_id = 302')->fetchAll();
        $answers302 = [];
        foreach ($qRows302 as $qr) {
            $qt = strtolower((string) ($qr['question_type'] ?? 'pg'));
            $answers302[(string) $qr['question_id']] = $qt === 'essay'
                ? 'Gunakan helm, sepatu safety, dan sarung tangan sesuai SOP.'
                : (string) ($qr['correct_option'] ?? 0);
        }
        $postResult = apiSubmitStudentCourseQuiz('DX-K3-001', 1, $answers302, 302);
        $this->assertTrue(!empty($postResult['needs_manual_grading']) || array_key_exists('score', $postResult));
        $pdo->exec('DELETE FROM course_quiz_attempts WHERE student_id = 1');
    }

    // Verifies missing course ID redirects, quiz view rendering, and POST record_violation JSON responses.
    public function testStudentQuizControllerRendersAndRecordsViolation(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Student_Api.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Learning/DX_LMS_T_Student_Quiz.php';

        $ctrl = new DxLmsTStudentQuiz();

        // Missing course id redirects cleanly
        try {
            $ctrl->index();
            $this->fail('Expected redirect exit');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(302, $e->status);
        }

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
        $this->assertNotEmpty($html);

        // Extract active examSessionToken created by GET load and POST valid record_violation
        $token = '';
        if (preg_match('/"examSessionToken":"([^"]+)"/', $html, $m)) {
            $token = (string) $m[1];
        }
        $csrf = csrfToken();
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST = ['_csrf' => $csrf, 'action' => 'record_violation', 'violation_type' => 'tab_switch', 'reason' => 'Pindah tab', '_quiz_session' => $token];
        try {
            ob_start();
            $ctrl->index();
            $this->fail('Expected JSON exit');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(200, $e->status);
        } finally {
            while (ob_get_level() > $level) {
                ob_end_clean();
            }
        }
    }

    // Verifies profile hub/AJAX updates, learning view rendering, and learning heartbeat POST responses.
    public function testStudentProfilAndLearningControllers(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Profile/DX_LMS_M_Student_Profil.php';
        require_once APP_ROOT . '/Controllers/Student/Learning/DX_LMS_T_Student_Learning.php';

        $level = ob_get_level();
        $profil = new DxLmsMStudentProfil();
        try {
            ob_start();
            $profil->index();
            $hubHtml = (string) ob_get_clean();
        } finally {
            while (ob_get_level() > $level) {
                ob_end_clean();
            }
        }
        $this->assertStringContainsString('Profil', $hubHtml);

        $csrf = csrfToken();
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_SERVER['HTTP_X_REQUESTED_WITH'] = 'XMLHttpRequest';
        $_SERVER['HTTP_ACCEPT'] = 'application/json';
        $_POST = ['_csrf' => $csrf, 'fullname' => '', 'email' => 'bad', 'department' => '', 'position' => ''];
        try {
            ob_start();
            $profil->detail();
            $this->fail('Expected JSON 422 exit');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(422, $e->status);
        } finally {
            while (ob_get_level() > $level) {
                ob_end_clean();
            }
        }

        $_POST = [
            '_csrf' => $csrf,
            'fullname' => 'Dina Student Updated',
            'email' => 'dina@denso.co.id',
            'department' => 'IT',
            'position' => 'Operator',
            'phone_number' => '+62 81234567',
        ];
        try {
            ob_start();
            $profil->detail();
            $this->fail('Expected JSON 200 exit');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(200, $e->status);
        } finally {
            while (ob_get_level() > $level) {
                ob_end_clean();
            }
        }

        unset($_SERVER['HTTP_X_REQUESTED_WITH'], $_SERVER['HTTP_ACCEPT']);
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_GET = ['id' => 'DX-K3-001', 'session_id' => '102', 'material_index' => '0'];
        $learn = new DxLmsTStudentLearning();
        try {
            ob_start();
            $learn->index();
            $learnHtml = (string) ob_get_clean();
        } finally {
            while (ob_get_level() > $level) {
                ob_end_clean();
            }
        }
        $this->assertNotEmpty($learnHtml);

        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST = ['_csrf' => $csrf, 'course_id' => 'DX-K3-001', 'material_id' => '201', 'pause' => '1'];
        try {
            ob_start();
            $learn->heartbeat();
            $this->fail('Expected JSON exit');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(200, $e->status);
        } finally {
            while (ob_get_level() > $level) {
                ob_end_clean();
            }
        }
    }
}
