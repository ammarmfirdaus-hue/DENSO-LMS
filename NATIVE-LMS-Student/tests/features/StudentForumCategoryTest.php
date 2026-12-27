<?php

declare(strict_types=1);

// Tests request middleware security checks, student forum category routing, and student quiz controller guards.

use PHPUnit\Framework\TestCase;

final class StudentForumCategoryTest extends TestCase
{
    private function captureOutput(callable $fn): string
    {
        $level = ob_get_level();
        ob_start();
        try {
            $fn();
            return (string) ob_get_clean();
        } finally {
            while (ob_get_level() > $level) {
                ob_end_clean();
            }
        }
    }

    // Verifies middleware rate-limit tracking on clean requests and recursive detection of traversal, XSS, SQLi, and control bytes.
    public function testMiddlewareInputAndThreatDetectors(): void
    {
        require_once APP_ROOT . '/Core/DX_LMS_M_Request_Middleware.php';

        $origGet = $_GET;
        $origPost = $_POST;
        $origServer = $_SERVER;
        $origSession = $_SESSION ?? [];

        try {
            startAppSession();
            $_SESSION = [];
            $_GET = ['q' => 'materi keselamatan'];
            $_POST = ['title' => 'Topik 1'];
            $_SERVER['REQUEST_METHOD'] = 'GET';
            $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
            $_SERVER['CONTENT_LENGTH'] = '128';
            $_SERVER['HTTP_ORIGIN'] = APP_URL;

            DX_LMS_M_Request_Middleware::handle();
            $this->assertArrayHasKey('_request_limit', $_SESSION);

            $ref = new ReflectionClass(DX_LMS_M_Request_Middleware::class);
            $hasTraversal = $ref->getMethod('hasPathTraversal');
            $hasScript = $ref->getMethod('hasScriptInjection');
            $hasSql = $ref->getMethod('hasSqlInjection');
            $hasCtrl = $ref->getMethod('containsControlByte');

            $this->assertTrue($hasTraversal->invoke(null, ['nested' => '../etc/passwd']));
            $this->assertFalse($hasTraversal->invoke(null, 'aman'));
            $this->assertTrue($hasScript->invoke(null, ['a' => '<script>alert(1)</script>']));
            $this->assertFalse($hasScript->invoke(null, 'teks normal'));
            $this->assertTrue($hasSql->invoke(null, ['q' => '1 UNION SELECT password']));
            $this->assertFalse($hasSql->invoke(null, 'pencarian aman'));
            $this->assertTrue($hasCtrl->invoke(null, ['x' => "bad\x00byte"]));
            $this->assertFalse($hasCtrl->invoke(null, "normal\tline\n"));
        } finally {
            $_GET = $origGet;
            $_POST = $origPost;
            $_SERVER = $origServer;
            $_SESSION = $origSession;
        }
    }

    // Verifies forum category redirects invalid parameters, non-materi categories, and unknown session IDs.
    public function testForumCategoryAndMaterialRoutes(): void
    {
        require_once APP_ROOT . '/includes/Database.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Forum/DX_LMS_T_Student_Forum_Category.php';

        $origGet = $_GET;
        $origSession = $_SESSION ?? [];
        $origCookie = $_COOKIE;

        try {
            startAppSession();
            $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
            $_SESSION = [
                'student_id' => 1,
                'student_npk' => '400001',
                'student_name' => 'Dina Student',
                'role' => 'student',
                'csrf_token' => 'csrf-forum-cat',
                'user' => ['id' => 1, 'npk' => '400001', 'name' => 'Dina Student', 'role' => 'student'],
            ];

            $ctrl = new DX_LMS_T_Student_Forum_Category();

            // Invalid category redirects to courses
            $_GET = ['course_id' => '', 'category_type' => 'invalid', 'session_id' => ''];
            try {
                $ctrl->index();
                $this->fail('Expected redirect for invalid params');
            } catch (DlsTestJsonExitException $e) {
                $this->assertSame(302, $e->status);
            }

            // Valid course with non-materi category redirects to course detail forum tab
            $_GET = ['course_id' => 'DX-K3-001', 'category_type' => 'quiz', 'session_id' => 'ses-1'];
            try {
                $ctrl->index();
                $this->fail('Expected redirect for non-materi forum');
            } catch (DlsTestJsonExitException $e) {
                $this->assertSame(303, $e->status);
            }

            // Unknown session redirects back to course detail forum tab
            $_GET = ['course_id' => 'DX-K3-001', 'category_type' => 'materi', 'session_id' => 'nonexistent-ses'];
            try {
                $ctrl->index();
                $this->fail('Expected redirect for unknown session');
            } catch (DlsTestJsonExitException $e) {
                $this->assertSame(302, $e->status);
            }
        } finally {
            $_GET = $origGet;
            $_SESSION = $origSession;
            $_COOKIE = $origCookie;
        }
    }

    // Verifies StudentQuizController redirects invalid quiz queries and handles final assessment access for a seeded course.
    public function testQuizControllerGuardsAndFinalUnlock(): void
    {
        require_once APP_ROOT . '/includes/Database.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Learning/DX_LMS_T_Student_Quiz.php';

        $origGet = $_GET;
        $origSession = $_SESSION ?? [];
        $origCookie = $_COOKIE;

        try {
            startAppSession();
            $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
            $_SESSION = [
                'student_id' => 1,
                'student_npk' => '400001',
                'student_name' => 'Dina Student',
                'role' => 'student',
                'csrf_token' => 'csrf-quiz-br',
                'user' => ['id' => 1, 'npk' => '400001', 'name' => 'Dina Student', 'role' => 'student'],
            ];

            $ctrl = new DX_LMS_T_Student_Quiz();

            $_GET = ['id' => '', 'type' => 'invalid_type'];
            try {
                $ctrl->index();
                $this->fail('Expected redirect for invalid quiz params');
            } catch (DlsTestJsonExitException $e) {
                $this->assertSame(302, $e->status);
            }

            // Demo/seeded non-live course final_assessment view
            $_GET = ['id' => 'DX-K3-001', 'type' => 'final_assessment'];
            try {
                $html = $this->captureOutput(fn () => $ctrl->index());
                $this->assertNotSame('', $html);
            } catch (DlsTestJsonExitException $e) {
                $this->assertSame(302, $e->status);
            }
        } finally {
            $_GET = $origGet;
            $_SESSION = $origSession;
            $_COOKIE = $origCookie;
        }
    }
}
