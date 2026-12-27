<?php

declare(strict_types=1);

// Tests base controller view/model resolution, certificate card rendering, and student course catalog flows.

use PHPUnit\Framework\TestCase;

final class StudentCourseTest extends TestCase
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

    // Verifies base controller view rendering and rejects directory traversal in model names.
    public function testControllerViewAndModelResolution(): void
    {
        $ctrl = new class () extends DX_LMS_M_Controller {
            public function probeView(string $view, array $data = []): void
            {
                $this->view($view, $data);
            }

            public function probeModel(string $model)
            {
                return $this->model($model);
            }
        };

        $html = $this->captureOutput(fn () => $ctrl->probeView('DX_LMS_M_Student_Profil_Detail', [
            'stats' => ['totalCourses' => 1, 'completedCourses' => 0, 'inProgressCourses' => 1, 'avgScore' => 80, 'unreadNotifications' => 0],
            'profile' => ['id' => 1, 'npk' => '400001', 'fullname' => 'Dina Student', 'email' => 'dina@denso.co.id', 'department' => 'Engineering', 'position_name' => 'Operator', 'phone_number' => '', 'birth_date' => '', 'birth_place' => '', 'plant' => 'Fajar', 'avatar_path' => '', 'status' => 'active'],
            'careerHistory' => [],
            'golonganMap' => [],
            'learningStats' => [],
            'orgDepartments' => [],
            'orgPositions' => [],
            'profileError' => '',
            'profileSaved' => false,
        ]));
        $this->assertStringContainsString('Dina Student', $html);

        $this->expectException(InvalidArgumentException::class);
        $ctrl->probeModel('../bad');
    }

    // Verifies the certificate card component renders titles, course names, and download links for all award types.
    public function testCertificateCardTypesRendering(): void
    {
        foreach (['certificate', 'award', 'document'] as $type) {
            $cert = [
                'certificate_id' => 42,
                'award_type' => $type,
                'title' => 'Juara ' . ucfirst($type),
                'certificate_no' => 'NO-' . strtoupper($type),
                'course_title' => 'Safety First',
                'issued_by_name' => 'HRD DENSO',
                'original_filename' => 'cert-' . $type . '.pdf',
                'description' => 'Sertifikat kelulusan resmi',
                'file_size' => 2048,
                'issued_at' => '2026-10-01 00:00:00',
            ];
            $html = $this->captureOutput(function () use ($cert) {
                require APP_ROOT . '/includes/components/DX_LMS_M_Certificate_Card.php';
            });
            $this->assertStringContainsString('Juara ' . ucfirst($type), $html);
            $this->assertStringContainsString('Safety First', $html);
            $this->assertStringContainsString('?route=/student/certificates/file&amp;id=42&amp;download=1', $html);
        }
    }

    // Verifies StudentCourseController index and catalog actions render pages for an authenticated student.
    public function testStudentCourseControllerIndexCatalogAndEnrollFlows(): void
    {
        require_once APP_ROOT . '/includes/Database.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Courses/DX_LMS_M_Student_Course.php';

        $origSession = $_SESSION ?? [];
        $origCookie = $_COOKIE;
        $origPost = $_POST;
        $origServer = $_SERVER;

        try {
            startAppSession();
            $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
            $_SESSION = [
                'student_id' => 1,
                'student_npk' => '400001',
                'student_name' => 'Dina Student',
                'role' => 'student',
                'csrf_token' => 'csrf-course-deep',
                'user' => ['id' => 1, 'npk' => '400001', 'name' => 'Dina Student', 'role' => 'student'],
            ];

            $ctrl = new DX_LMS_M_Student_Course();
            $myHtml = $this->captureOutput(fn () => $ctrl->index());
            $this->assertStringContainsString('Course', $myHtml);

            $catHtml = $this->captureOutput(fn () => $ctrl->catalog());
            $this->assertStringContainsString('Catalog', $catHtml);
        } finally {
            $_SESSION = $origSession;
            $_COOKIE = $origCookie;
            $_POST = $origPost;
            $_SERVER = $origServer;
        }
    }
}
