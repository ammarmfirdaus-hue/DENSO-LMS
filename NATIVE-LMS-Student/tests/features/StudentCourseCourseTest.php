<?php

declare(strict_types=1);

// Tests student course catalog, course detail, and profile controllers alongside 2FA and view helpers.

use PHPUnit\Framework\TestCase;

final class StudentCourseCourseTest extends TestCase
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
        $_SERVER['REQUEST_URI'] = '/?route=/student';
        startAppSession();
        $_SESSION = [
            'student_id' => 1,
            'student_npk' => '400001',
            'role' => 'student',
            'csrf_token' => 'csrf-deep-ctrl',
            'user' => [
                'id' => 1,
                'npk' => '400001',
                'fullname' => 'Dina Rahmawati',
                'email' => 'dina@denso.co.id',
                'department' => 'Engineering',
                'position' => 'Operator',
                'plant' => 'Fajar',
                'role' => 'student',
            ],
        ];
        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
    }

    // Verifies course catalog, course detail, and profile controller actions render non-empty HTML for an enrolled student.
    public function testCourseDetailCourseCatalogAndProfilControllersRender(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Courses/DX_LMS_M_Student_Course.php';
        require_once APP_ROOT . '/Controllers/Student/Courses/DX_LMS_M_Student_Course_Detail.php';
        require_once APP_ROOT . '/Controllers/Student/Profile/DX_LMS_M_Student_Profil.php';

        // Seed course + sessions in SQLite shim
        $pdo = db();
        $courseId = (int) $pdo->query("SELECT course_id FROM courses WHERE course_code = 'DX-K3-001' LIMIT 1")->fetchColumn();
        if ($courseId < 1) {
            $pdo->exec("INSERT INTO courses (course_code, title, description, category, status) VALUES ('DX-K3-001', 'Keselamatan Kerja LOTO', 'Panduan isolasi energi', 'Wajib', 'active')");
            $courseId = (int) $pdo->lastInsertId();
        }
        $pdo->prepare("INSERT IGNORE INTO course_enrollments (course_id, student_id, enrollment_status) VALUES (?, 1, 'active')")->execute([$courseId]);

        $courseCtrl = new DxLmsMStudentCourse();
        ob_start();
        try {
            $courseCtrl->index();
            $catalogHtml = (string) ob_get_contents();
        } finally {
            ob_end_clean();
        }
        $this->assertNotEmpty($catalogHtml);

        $detailCtrl = new DxLmsMStudentCourseDetail();
        $_GET = ['id' => 'DX-K3-001', 'tab' => 'materi'];
        ob_start();
        try {
            $detailCtrl->index();
            $detailHtml = (string) ob_get_contents();
        } finally {
            ob_end_clean();
        }
        $this->assertStringContainsString('Keselamatan Kerja LOTO', $detailHtml);

        $profilCtrl = new DxLmsMStudentProfil();
        $_GET = [];
        foreach (['index', 'pengaturan'] as $method) {
            ob_start();
            try {
                $profilCtrl->{$method}();
                $pHtml = (string) ob_get_contents();
            } finally {
                ob_end_clean();
            }
            $this->assertNotEmpty($pHtml);
        }
        try {
            $profilCtrl->detail();
            $this->fail('Expected redirect to /student/profil');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        }
    }

    // Verifies EmailOtp2FA lockout & hashing helpers and completed course detail view rendering.
    public function testTwoFactorHelpersAndCourseDetailView(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Email_Otp_2FA.php';

        $lockAfterReset = DlsEmailOtp2FA::getLockoutState(['two_factor_failed_attempts' => 0, 'two_factor_lockout_level' => 0, 'two_factor_locked_until' => null]);
        $this->assertFalse($lockAfterReset['locked']);

        // EmailOtp2FA hashCode returns 64-char sha256 hmac
        $hash = DlsEmailOtp2FA::hashCode(1, '123456', 'login');
        $this->assertSame(64, strlen($hash));

        // Render DX_LMS_M_Student_Course_Detail view directly with completed sessions & evaluations
        $baseCtrl = new DxLmsMController();
        $viewMethod = new ReflectionMethod($baseCtrl, 'view');
        $renderPublic = static function (string $viewName, array $data = []) use ($baseCtrl, $viewMethod): string {
            ob_start();
            try {
                $viewMethod->invoke($baseCtrl, $viewName, $data);
                return (string) ob_get_contents();
            } finally {
                ob_end_clean();
            }
        };
        $html = $renderPublic('DX_LMS_M_Student_Course_Detail', [
            'course' => [
                'id' => 'DX-K3-001',
                'public_id' => 'pub_k3',
                'title' => 'Keselamatan LOTO Complete',
                'description' => 'Deskripsi lengkap',
                'category' => 'Wajib',
                'is_live' => true,
                'progress' => 100,
                'status' => 'selesai',
                'sessions' => [[
                    'id' => '1',
                    'public_id' => 's1',
                    'title' => 'Modul 1',
                    'session_category' => 'modul',
                    'status' => 'selesai',
                    'materials' => [['id' => '1', 'public_id' => 'm1', 'title' => 'PDF Intro', 'type' => 'pdf', 'status' => 'selesai', 'completed' => true]],
                ]],
                'quiz' => ['has_quiz' => true, 'status' => 'selesai', 'score' => 95, 'passing_score' => 75],
            ],
        ]);
        $this->assertStringContainsString('Keselamatan LOTO Complete', $html);
    }
}
