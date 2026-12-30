<?php

declare(strict_types=1);

// Tests language switcher rendering, in-process student view rendering, and request middleware input checks.

use PHPUnit\Framework\TestCase;

final class RequestMiddlewareTest extends TestCase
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
            'student_name' => 'Dina Student',
            'role' => 'student',
            'csrf_token' => 'csrf-inproc',
            'user' => [
                'id' => 1,
                'npk' => '400001',
                'fullname' => 'Dina Student',
                'name' => 'Dina Student',
                'email' => 'dina@denso.co.id',
                'department' => 'Engineering',
                'position' => 'Operator',
                'plant' => 'Fajar',
                'role' => 'student',
                'photo_url' => '',
            ],
        ];
    }

    // Verifies Lang switcher HTML output, safe redirect filtering against external URLs, and translation helpers.
    public function testLangLocalizationSwitcherAndSafeRedirectTargets(): void
    {
        require_once APP_ROOT . '/includes/utils/Lang.php';
        Lang::setLocale('en');
        $this->assertSame('en', Lang::locale());
        $htmlEn = Lang::switcherHtml('mt-1');
        $this->assertStringContainsString('aria-label="Language"', $htmlEn);
        $this->assertStringContainsString('data-dls-lang="en"', $htmlEn);

        Lang::setLocale('id');
        $this->assertSame('id', Lang::locale());
        $htmlId = Lang::switcherHtml();
        $this->assertStringContainsString('data-dls-lang="id"', $htmlId);

        $this->assertSame('/?route=/student', Lang::safeRedirectTarget('https://evil.com/phish'));
        $this->assertSame('/?route=/student', Lang::safeRedirectTarget('//evil.com/phish'));
        $this->assertSame('/?route=/student/courses', Lang::safeRedirectTarget('/?route=/student/courses'));

        $this->assertNotSame('', Lang::get('nav.beranda'));
        $this->assertNotSame('', Lang::esc('nav.beranda'));
    }

    // Verifies student profile detail, grades, and history detail views render expected content with sample data.
    public function testProfileGradesAndHistoryViewsRender(): void
    {
        $stats = [
            'totalCourses' => 3,
            'completedCourses' => 1,
            'inProgressCourses' => 2,
            'avgScore' => 88,
            'unreadNotifications' => 1,
        ];
        $profile = [
            'id' => 1,
            'npk' => '400001',
            'fullname' => 'Dina Student',
            'email' => 'dina@denso.co.id',
            'department' => 'Engineering',
            'position_name' => 'Operator',
            'phone_number' => '08123456',
            'birth_date' => '1999-05-10',
            'birth_place' => 'Bekasi',
            'plant' => 'Fajar',
            'avatar_path' => '',
            'status' => 'active',
        ];
        $careerHistory = [['year' => '2024', 'role' => 'Operator', 'department' => 'Engineering']];
        $golonganMap = ['Operator' => 'Gol 2'];
        $learningStats = ['hours' => 12, 'certificates' => 1];
        $orgDepartments = [['department_id' => 1, 'name' => 'Engineering']];
        $orgPositions = [['position_id' => 1, 'department_id' => 1, 'department_name' => 'Engineering', 'name' => 'Operator']];
        $profileError = '';
        $profileSaved = true;

        ob_start();
        dlsRenderViewFile(APP_ROOT . '/Views/Student/Profile/DX_LMS_M_Student_Profil_Detail.php', 'DX_LMS_M_Student_Profil_Detail', get_defined_vars());
        $detailHtml = (string) ob_get_clean();
        $this->assertStringContainsString('Dina Student', $detailHtml);

        $data = [
            'stats' => $stats,
            'profile' => $profile,
            'courses' => [
                [
                    'course_id' => 10,
                    'course_code' => 'LOTO-01',
                    'title' => 'Keselamatan LOTO',
                    'category' => 'Wajib',
                    'progress' => 100,
                    'enrollment_status' => 'completed',
                    'completed_materials' => 3,
                    'total_materials' => 3,
                    'evaluations' => [
                        ['eval_type' => 'Pretest', 'quiz_title' => 'Pre', 'score' => 70, 'passing_score' => 75, 'score_released' => true, 'has_attempt' => true, 'grader_feedback' => 'Cukup'],
                        ['eval_type' => 'Post Test', 'quiz_title' => 'Post', 'score' => 92, 'passing_score' => 75, 'score_released' => true, 'has_attempt' => true, 'grader_feedback' => 'Bagus'],
                    ],
                ],
            ],
            'history' => [
                'course_id' => 10,
                'course_code' => 'LOTO-01',
                'title' => 'Keselamatan LOTO',
                'category' => 'Wajib',
                'completed_at' => '2026-01-10',
                'progress' => 100,
                'score' => 92,
                'certificate_url' => '',
                'evaluations' => [
                    ['eval_type' => 'Post Test', 'quiz_title' => 'Post', 'score' => 92, 'passing_score' => 75, 'score_released' => true, 'has_attempt' => true, 'grader_feedback' => 'Lulus'],
                ],
            ],
        ];
        $courses = $data['courses'];
        $history = $data['history'];

        ob_start();
        dlsRenderViewFile(APP_ROOT . '/Views/Student/Grades/DX_LMS_T_Student_Nilai.php', 'DX_LMS_T_Student_Nilai', get_defined_vars());
        $nilaiHtml = (string) ob_get_clean();
        $this->assertStringContainsString('Nilai Saya', $nilaiHtml);

        $course = [
            'id' => 'LOTO-01',
            'public_id' => 'LOTO-01',
            'title' => 'Keselamatan Kerja LOTO',
            'category' => 'Wajib',
            'progress' => 100,
            'completed_at' => '2026-01-10 08:00:00',
            'sessions' => [
                [
                    'id' => 1,
                    'title' => 'Sesi 1',
                    'materials' => [['id' => 1, 'title' => 'Materi 1', 'type' => 'pdf', 'is_completed' => true]],
                ],
            ],
            'certificate' => ['id' => 1, 'certificate_code' => 'CERT-001', 'issued_at' => '2026-01-10 08:00:00'],
        ];

        ob_start();
        dlsRenderViewFile(APP_ROOT . '/Views/Student/History/DX_LMS_T_Student_Riwayat_Detail.php', 'DX_LMS_T_Student_Riwayat_Detail', get_defined_vars());
        $riwHtml = (string) ob_get_clean();
        $this->assertStringContainsString('<html', $riwHtml);
    }

    // Verifies request middleware handles clean requests and detects path traversal, XSS, SQLi, and control bytes.
    public function testRequestMiddlewareHelpersInProcess(): void
    {
        require_once APP_ROOT . '/Core/DX_LMS_M_Request_Middleware.php';
        $_SERVER['HTTP_HOST'] = '127.0.0.1:8082';
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_GET = ['q' => 'safe_value'];
        DxLmsMRequestMiddleware::handle();

        foreach ([
            ['hasPathTraversal', '../etc/passwd', true],
            ['hasPathTraversal', 'normal/path.pdf', false],
            ['hasScriptInjection', '<script>alert(1)</script>', true],
            ['hasScriptInjection', 'normal text', false],
            ['hasSqlInjection', "admin' OR 1=1--", true],
            ['hasSqlInjection', 'regular search', false],
            ['containsControlByte', "bad\x01str", true],
            ['containsControlByte', "clean\nstr", false],
        ] as [$method, $input, $expected]) {
            $rm = new ReflectionMethod(DxLmsMRequestMiddleware::class, $method);
            $rm->setAccessible(true);
            $this->assertSame($expected, $rm->invoke(null, $input));
        }
    }
}
