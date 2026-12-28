<?php

declare(strict_types=1);

// Feature tests for login input boundary guards and rendering student learning, grades, profile, and history views.

use PHPUnit\Framework\TestCase;

final class AuthStudentTest extends TestCase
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
            'csrf_token' => 'csrf-view-test',
        ];
        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
    }

    // Verifies oversized/null-byte password rejection and learning view rendering across video, PDF, image, and text types.
    public function testStudentAuthGuardBranchesAndLearningViewRender(): void
    {
        require_once APP_ROOT . '/Controllers/Auth/DX_LMS_M_Auth.php';
        $auth = new DxLmsMAuth();

        // processLogin rejects >200 char password & NUL byte via redirect 303
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST = ['_csrf' => 'csrf-view-test', 'npk' => '400001', 'password' => str_repeat('a', 205)];
        try {
            $auth->processLogin();
            $this->fail('Expected redirect for oversized password');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        }

        $_POST = ['_csrf' => 'csrf-view-test', 'npk' => '400001', 'password' => "bad\0pass"];
        try {
            $auth->processLogin();
            $this->fail('Expected redirect for null byte password');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
        }

        // Render DX_LMS_T_Student_Learning view across material types (video youtube, pdf, image, text)
        $_SERVER['REQUEST_METHOD'] = 'GET';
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
        foreach (['video', 'pdf', 'image', 'text'] as $idx => $matType) {
            $content = match ($matType) {
                'video' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
                'text' => '<p>Bacaan</p>',
                default => '',
            };
            $fileUrl = match ($matType) {
                'pdf' => '/file.pdf',
                'image' => '/img.png',
                default => '',
            };
            $matItem = [
                'id' => (string) ($idx + 1),
                'public_id' => 'mat_' . ($idx + 1),
                'title' => 'Materi ' . $matType,
                'type' => $matType,
                'content' => $content,
                'file_url' => $fileUrl,
                'min_read_minutes' => 1,
                'reading_seconds' => 10,
                'status' => $idx === 3 ? 'selesai' : 'berjalan',
                'completed' => $idx === 3,
            ];
            $sessItem = [
                'id' => '1',
                'public_id' => 'sess_1',
                'title' => 'Modul 1',
                'status' => 'berjalan',
                'materials' => [$matItem],
            ];
            $html = $renderPublic('DX_LMS_T_Student_Learning', [
                'course' => [
                    'id' => 'DX-K3-001',
                    'public_id' => 'pub_k3',
                    'title' => 'Keselamatan LOTO',
                    'is_live' => true,
                    'sessions' => [$sessItem],
                ],
                'session' => $sessItem,
                'material' => $matItem,
                'materialIndex' => 0,
                'isFirstCourseMaterial' => true,
                'prevUrl' => '?route=/student/courses',
                'nextUrl' => '?route=/student/courses',
            ]);
            $this->assertStringContainsString('Materi ' . $matType, $html);
        }
    }

    // Verifies grades, profile detail, and course history detail views render seeded evaluation and career data.
    public function testGradesProfileAndCourseDetailViews(): void
    {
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

        // Grades view with completed row
        $nilaiHtml = $renderPublic('DX_LMS_T_Student_Nilai', [
            'grades' => [
                [
                    'course_id' => '10',
                    'public_id' => 'pub_10',
                    'course_code' => 'DX-01',
                    'course_title' => 'Safety LOTO',
                    'category' => 'Wajib',
                    'progress' => 100,
                    'completed_materials' => 3,
                    'total_materials' => 3,
                    'score' => 92,
                    'passing_score' => 75,
                    'status' => 'Lulus',
                    'opened_at' => '2026-12-01 08:00:00',
                    'completed_at' => '2026-12-02 09:00:00',
                    'evaluations' => [['eval_type' => 'Post Test', 'quiz_title' => 'Post Test 1', 'score' => 92, 'passing_score' => 75, 'score_released' => true, 'has_attempt' => true, 'grader_feedback' => 'Sangat baik']],
                ],
            ],
            'stats' => ['total' => 1, 'passed' => 1, 'avg_score' => 92],
        ]);
        $this->assertStringContainsString('Safety LOTO', $nilaiHtml);

        // Profile detail view
        $profilHtml = $renderPublic('DX_LMS_M_Student_Profil_Detail', [
            'profile' => [
                'name' => 'Dina Rahmawati',
                'fullname' => 'Dina Rahmawati',
                'npk' => '400001',
                'email' => 'dina@denso.co.id',
                'department' => 'Engineering',
                'position' => 'Operator',
                'plant' => 'Fajar',
                'join_date' => '2022-01-10',
            ],
            'careerHistory' => [['period_start' => '2022-01-10', 'position' => 'Operator', 'department' => 'Engineering', 'description' => 'Masuk']],
            'learningStats' => ['total_courses' => 2, 'completed_courses' => 1, 'avg_score' => 88, 'certificates_count' => 1],
            'golonganMap' => [],
            'stats' => [],
            'orgDepartments' => [['name' => 'Engineering']],
            'orgPositions' => [['name' => 'Operator', 'department_name' => 'Engineering']],
        ]);
        $this->assertStringContainsString('Dina Rahmawati', $profilHtml);

        // History detail view
        $riwayatHtml = $renderPublic('DX_LMS_T_Student_Riwayat_Detail', [
            'course' => ['id' => '10', 'public_id' => 'pub_10', 'code' => 'DX-01', 'title' => 'Safety LOTO', 'category' => 'Wajib', 'progress' => 100],
            'sessions' => [['title' => 'Modul 1', 'status' => 'selesai', 'materials' => [['title' => 'PDF 1', 'type' => 'pdf', 'completed' => true]]]],
            'attempt' => ['score' => 90, 'passed' => true, 'passing_score' => 75, 'submitted_at' => '2026-12-02 09:00:00'],
        ]);
        $this->assertStringContainsString('Safety LOTO', $riwayatHtml);
    }
}
