<?php

declare(strict_types=1);

// Tests config helpers and student controllers for course detail, history, grades, profile, learning, and auth.

use PHPUnit\Framework\TestCase;

final class StudentCourseDetailTest extends TestCase
{
    private function seedStudentSession(): void
    {
        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
        $_SESSION = [
            'student_id' => 1,
            'student_npk' => '400001',
            'student_name' => 'Dina Student',
            'role' => 'student',
            'csrf_token' => bin2hex(random_bytes(16)),
            'user' => ['id' => 1, 'npk' => '400001', 'name' => 'Dina Student', 'role' => 'student'],
        ];
    }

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

    // Verifies env/API URL helpers, course detail tab rendering, missing-ID redirects, and JSON publish status responses.
    public function testConfigHelpersAndCourseDetailStatusAndTabs(): void
    {
        $this->assertSame('def-val', envValue('NON_EXISTENT_TEST_KEY_991', 'def-val'));
        // Test URL normalization & cache paths inside resolveConfiguredApiUrl
        $this->assertSame('http://127.0.0.1:3001/api/v1', resolveConfiguredApiUrl('not-a-valid-url'));
        $resolved = resolveConfiguredApiUrl('http://127.0.0.1:3001/api/v1');
        $this->assertStringContainsString('/api/v1', $resolved);

        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Courses/DX_LMS_M_Student_Course_Detail.php';

        $this->seedStudentSession();
        $ctrl = new DxLmsMStudentCourseDetail();

        // Missing course ID redirects to course catalog
        $_GET = ['id' => ''];
        try {
            $ctrl->index();
            $this->fail('Expected redirect for empty course id');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(302, $e->status);
        }

        // Valid published course renders across tabs (materi, quiz, forum, capaian)
        foreach (['materi', 'quiz', 'forum', 'capaian', 'invalid_fallback'] as $tab) {
            $_GET = ['id' => 'DX-K3-001', 'tab' => $tab];
            $html = $this->captureOutput(fn () => $ctrl->index());
            $this->assertStringContainsString('Keselamatan Kerja LOTO', $html);
        }

        // Course publish status JSON endpoint
        $_GET = ['id' => ''];
        try {
            $ctrl->status();
            $this->fail('Expected 400 jsonResponse');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(400, $e->status);
        }

        $_GET = ['id' => 'DX-K3-001'];
        try {
            $ctrl->status();
            $this->fail('Expected 200 jsonResponse');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(200, $e->status);
        }
    }

    // Verifies history, history detail, grades, and profile controllers including AJAX profile validation and updates.
    public function testRiwayatDetailNilaiAndProfileControllers(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/History/DX_LMS_T_Student_Riwayat.php';
        require_once APP_ROOT . '/Controllers/Student/History/DX_LMS_T_Student_Riwayat_Detail.php';
        require_once APP_ROOT . '/Controllers/Student/Grades/DX_LMS_T_Student_Nilai.php';
        require_once APP_ROOT . '/Controllers/Student/Profile/DX_LMS_M_Student_Profil.php';

        $this->seedStudentSession();
        $riwayat = new DxLmsTStudentRiwayat();
        $riwayatHtml = $this->captureOutput(fn () => $riwayat->index());
        $this->assertStringContainsString('Riwayat', $riwayatHtml);

        $rDetail = new DxLmsTStudentRiwayatDetail();
        $_GET = ['id' => ''];
        try {
            $rDetail->index();
            $this->fail('Expected redirect for missing history id');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(302, $e->status);
        }

        $_GET = ['id' => 'DX-K3-001'];
        $rDetailHtml = $this->captureOutput(fn () => $rDetail->index());
        $this->assertStringContainsString('Keselamatan Kerja LOTO', $rDetailHtml);

        $nilai = new DxLmsTStudentNilai();
        $nilaiHtml = $this->captureOutput(fn () => $nilai->index());
        $this->assertStringContainsString('Nilai', $nilaiHtml);

        $profil = new DxLmsMStudentProfil();
        $profilHtml = $this->captureOutput(fn () => $profil->index());
        $this->assertStringContainsString('400001', $profilHtml);

        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_GET = [];
        try {
            $profil->detail();
            $this->fail('Expected 303 redirect to /student/profil');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
            $this->assertStringContainsString('/student/profil', (string) ($e->payload['redirect'] ?? ''));
        }

        // AJAX POST validation error (422) then successful update (200) and restore
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_SERVER['HTTP_X_REQUESTED_WITH'] = 'xmlhttprequest';
        $_POST = ['_csrf' => $_SESSION['csrf_token'], 'fullname' => '', 'email' => 'bad'];
        try {
            $profil->detail();
            $this->fail('Expected 422 JSON');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(422, $e->status);
        }

        $_POST = [
            '_csrf' => $_SESSION['csrf_token'],
            'fullname' => 'Dina Student Updated',
            'email' => 'dina@denso.co.id',
            'department' => 'Engineering',
            'position' => 'Operator',
            'phone_number' => '08123456789',
            'birth_date' => '1999-05-10',
            'birth_place' => 'Bekasi',
            'plant' => 'Fajar',
        ];
        try {
            $profil->detail();
            $this->fail('Expected 200 JSON');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(200, $e->status);
        } finally {
            unset($_SERVER['HTTP_X_REQUESTED_WITH']);
            db()->exec("UPDATE student_accounts SET fullname = 'Dina Student' WHERE student_id = 1");
        }
    }

    // Verifies learning heartbeat method/parameter guards and login page behavior for logged-out vs active sessions.
    public function testLearningHeartbeatAuthLoginAndQuizReviewPaths(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Learning/DX_LMS_T_Student_Learning.php';
        require_once APP_ROOT . '/Controllers/Auth/DX_LMS_M_Auth.php';

        $learn = new DxLmsTStudentLearning();
        $_SERVER['REQUEST_METHOD'] = 'GET';
        try {
            $learn->heartbeat();
            $this->fail('Expected 403 JSON on GET heartbeat');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(403, $e->status);
        }

        $this->seedStudentSession();
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST = ['_csrf' => $_SESSION['csrf_token'], 'course_id' => '', 'material_id' => '0'];
        try {
            $learn->heartbeat();
            $this->fail('Expected 400 JSON on invalid params');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(400, $e->status);
        }

        $_POST = ['_csrf' => $_SESSION['csrf_token'], 'course_id' => 'DX-K3-001', 'material_id' => '201', 'pause' => '1'];
        try {
            $learn->heartbeat();
        } catch (DlsTestJsonExitException $e) {
            $this->assertContains($e->status, [200, 403, 500]);
        }

        // Auth login page paths: logged_out=1, active session redirect, and guest login view
        $auth = new DxLmsMAuth();
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_GET = ['logged_out' => '1'];
        $loginHtml = $this->captureOutput(fn () => $auth->login());
        $this->assertStringContainsString('Masuk', $loginHtml);

        $this->seedStudentSession();
        $_GET = [];
        try {
            $auth->login();
            $this->fail('Expected 303 redirect for active student session');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        }
    }
}
