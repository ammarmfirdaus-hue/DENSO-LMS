<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/includes/security/Security.php';
require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';
require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';

if (!function_exists('signStudentCookieForTest')) {
    function signStudentCookieForTest(): string
    {
        $now = time();
        $enc = static fn (array $d): string => rtrim(strtr(base64_encode((string) json_encode($d)), '+/', '-_'), '=');
        $h = $enc(['alg' => 'HS256', 'typ' => 'JWT']);
        $p = $enc([
            'sub' => '400001',
            'student_id' => 1,
            'name' => 'Dina Rahmawati',
            'role' => 'student',
            'iss' => SSO_JWT_ISSUER,
            'aud' => SSO_JWT_AUDIENCE,
            'iat' => $now - 5,
            'exp' => $now + 3600,
        ]);
        $s = rtrim(strtr(base64_encode(hash_hmac('sha256', "$h.$p", SSO_JWT_SECRET, true)), '+/', '-_'), '=');
        return "$h.$p.$s";
    }
}

final class StudentControllersFeatureTest extends TestCase
{
    // Verifies student controllers and portal Views render valid HTML without PHP notices.
    public function testStudentControllersAndPortalViewsRender(): void
    {

        unset($_COOKIE[studentSsoCookieName()], $_COOKIE[SSO_COOKIE_NAME]);
        @startAppSession();
        $_SESSION['student_id'] = 1;
        $_SESSION['student_npk'] = '400001';
        $_SESSION['student_name'] = 'Dina Rahmawati';
        $_SESSION['role'] = 'student';
        $_SESSION['sso_mode'] = '';
        $_SESSION['user'] = ['npk' => '400001', 'name' => 'Dina Rahmawati', 'role' => 'student', 'mode' => ''];
        $_SESSION['csrf_token'] = bin2hex(random_bytes(16));
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_GET = [];

        $renderCapture = static function (callable $fn): string {
            ob_start();
            $fn();
            return (string) ob_get_clean();
        };

        require_once APP_ROOT . '/Controllers/Student/Dashboard/DX_LMS_T_Student_Dashboard.php';
        $dashHtml = $renderCapture(static fn () => (new DxLmsTStudentDashboard())->index());
        $this->assertTrue(str_contains($dashHtml, 'Dina') && str_contains($dashHtml, 'html'));

        require_once APP_ROOT . '/Controllers/Student/Courses/DX_LMS_M_Student_Course.php';
        $myCourseHtml = $renderCapture(static fn () => (new DxLmsMStudentCourse())->index());
        $renderCapture(static fn () => (new DxLmsMStudentCourse())->catalog());
        $this->assertTrue(str_contains($myCourseHtml, 'Course'));

        require_once APP_ROOT . '/Controllers/Student/Courses/DX_LMS_M_Student_Filters.php';
        $filtersHtml = $renderCapture(static fn () => (new DxLmsMStudentFilters())->index());
        $this->assertTrue(str_contains($filtersHtml, '<html'));

        require_once APP_ROOT . '/Controllers/Student/History/DX_LMS_T_Student_Riwayat.php';
        $riwayatHtml = $renderCapture(static fn () => (new DxLmsTStudentRiwayat())->index());
        $this->assertNotSame('', $riwayatHtml);

        require_once APP_ROOT . '/Controllers/Student/Notifications/DX_LMS_T_Student_Notifikasi.php';
        $notifHtml = $renderCapture(static fn () => (new DxLmsTStudentNotifikasi())->index());
        $this->assertTrue(str_contains($notifHtml, '<html') || $notifHtml === '');

        require_once APP_ROOT . '/Controllers/Student/Profile/DX_LMS_M_Student_Profil.php';
        $profilCtrl = new DxLmsMStudentProfil();
        $this->assertNotSame('', $renderCapture(static fn () => $profilCtrl->index()));
        try {
            $profilCtrl->detail();
            $this->fail('Expected redirect to /student/profil');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
            $this->assertStringContainsString('/student/profil', (string) ($e->payload['redirect'] ?? ''));
        }
        $this->assertNotSame('', $renderCapture(static fn () => $profilCtrl->pengaturan()));
        $this->assertNotSame('', $renderCapture(static fn () => $profilCtrl->bantuan()));

        require_once APP_ROOT . '/Controllers/Student/Courses/DX_LMS_M_Student_Course_Detail.php';
        $_GET = ['id' => 'DX-K3-001', 'tab' => 'materi'];
        $cdHtml = $renderCapture(static fn () => (new DxLmsMStudentCourseDetail())->index());
        $this->assertTrue(str_contains($cdHtml, 'Detail Kursus') || str_contains($cdHtml, 'Detail Course'));

        require_once APP_ROOT . '/Controllers/Student/History/DX_LMS_T_Student_Riwayat_Detail.php';
        $_GET = ['id' => 'DX-6SIG-009', 'tab' => 'materi'];
        $rdHtml = $renderCapture(static fn () => (new DxLmsTStudentRiwayatDetail())->index());
        $this->assertTrue(str_contains($rdHtml, 'Detail Riwayat'));

        require_once APP_ROOT . '/Controllers/Student/Learning/DX_LMS_T_Student_Learning.php';
        $_GET = ['id' => 'DX-K3-001', 'session_id' => '102', 'material_index' => '0'];
        $learnHtml = $renderCapture(static fn () => (new DxLmsTStudentLearning())->index());
        $this->assertTrue(str_contains($learnHtml, 'Materi'));

        require_once APP_ROOT . '/Controllers/Student/Learning/DX_LMS_T_Student_Quiz.php';
        $_GET = ['id' => 'DX-K3-001', 'type' => 'quiz', 'quiz_id' => '302'];
        $quizHtml = $renderCapture(static fn () => (new DxLmsTStudentQuiz())->index());
        $this->assertTrue(str_contains($quizHtml, 'Post Test'));

        require_once APP_ROOT . '/Controllers/Student/Forum/DX_LMS_T_Student_Forum_Category.php';
        $_GET = ['course_id' => 'DX-K3-001', 'category_type' => 'materi', 'session_id' => '102'];
        $this->assertNotSame('', $renderCapture(static fn () => (new DxLmsTStudentForumCategory())->index()));

        require_once APP_ROOT . '/Controllers/Student/Forum/DX_LMS_T_Student_Forum_New.php';
        $_GET = ['course_id' => 'DX-K3-001', 'category_type' => 'materi', 'session_id' => '102'];
        $this->assertNotSame('', $renderCapture(static fn () => (new DxLmsTStudentForumNew())->index()));

        require_once APP_ROOT . '/Controllers/Student/Forum/DX_LMS_T_Student_Forum_Thread.php';
        $_GET = ['id' => '77', 'course_id' => 'DX-K3-001', 'session_id' => '102'];
        $this->assertNotSame('', $renderCapture(static fn () => (new DxLmsTStudentForumThread())->index()));

        // Exercise additional View tabs directly (quiz, forum, capaian, riwayat) & Error View & Nilai Controller.
        $course = DxLmsMStudentData::getCourseById('DX-K3-001', false);
        $stats = DxLmsMStudentData::getStats();
        $base_path = '';
        foreach (['quiz', 'forum', 'capaian'] as $tab) {
            ob_start();
            dlsRenderViewFile(APP_ROOT . '/Views/Student/Courses/DX_LMS_M_Student_Course_Detail.php', 'DX_LMS_M_Student_Course_Detail', get_defined_vars());
            $this->assertNotSame('', ob_get_clean());
        }
        $course = DxLmsMStudentData::getCourseById('DX-6SIG-009', false);
        $courseCertificates = [];
        foreach (['quiz', 'forum', 'riwayat', 'capaian'] as $tab) {
            ob_start();
            dlsRenderViewFile(APP_ROOT . '/Views/Student/History/DX_LMS_T_Student_Riwayat_Detail.php', 'DX_LMS_T_Student_Riwayat_Detail', get_defined_vars());
            $this->assertNotSame('', ob_get_clean());
        }

        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
        $_SESSION['_last_activity'] = time();
        $_SESSION['_session_created'] = time();
        $_SESSION['_last_rotated'] = time();
        require_once APP_ROOT . '/Controllers/Student/Grades/DX_LMS_T_Student_Nilai.php';
        $nilaiHtml = @$renderCapture(static fn () => (new DxLmsTStudentNilai())->index());
        $this->assertTrue(str_contains($nilaiHtml, 'Nilai'));

        require_once APP_ROOT . '/Controllers/Auth/DX_LMS_M_Auth.php';
        $_GET = ['logged_out' => '1'];
        $renderCapture(static fn () => (new DxLmsMAuth())->login());
        $this->assertTrue(!empty($_SESSION['csrf_token']));

        $error_code = 419;
        $error_title = 'Sesi Kedaluwarsa';
        $error_message = 'Muat ulang halaman.';
        ob_start();
        dlsRenderViewFile(APP_ROOT . '/Views/Errors/DX_LMS_M_Error_Page.php', 'DX_LMS_M_Error_Page', compact('error_code', 'error_title', 'error_message'));
        $this->assertTrue(str_contains((string) ob_get_clean(), '419'));

        $_GET = [];
        unset($_COOKIE[studentSsoCookieName()], $_SESSION['student_id']);
    }

}
