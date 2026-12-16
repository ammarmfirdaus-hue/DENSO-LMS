<?php
/**
 * Kelas Pengontrol Modul Pembelajaran (Student Course Controller).
 *
 * Memisahkan tampilan My Course (course Mandatory + Opsional yang sudah diikuti)
 * dan Catalog (course Opsional yang belum diikuti dengan pendaftaran instan).
 */
class DX_LMS_M_Student_Course extends DX_LMS_M_Controller
{
    public function index()
    {
        $this->renderCourseList('my_course');
    }

    public function catalog()
    {
        $this->renderCourseList('catalog');
    }

    /**
     * Pendaftaran instan 1-klik untuk course Opsional (Catalog) tanpa persetujuan admin.
     */
    public function enroll()
    {
        startAppSession();
        if (!isset($_SESSION['user']) || ($_SESSION['user']['role'] ?? '') !== 'student') {
            header('Location: ?route=/login');
            exit();
        }
        if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !verifyCsrf()) {
            renderStudentErrorPage(419, 'Sesi Halaman Kedaluwarsa', 'Permintaan tidak valid atau token keamanan telah kedaluwarsa. Muat ulang halaman lalu coba kembali.');
        }
        $courseCode = trim((string) ($_POST['course_code'] ?? ''));
        $publicId = trim((string) ($_POST['public_id'] ?? ''));
        if ($courseCode === '') {
            header('Location: ?route=/student/catalog', true, 303);
            exit();
        }
        try {
            require_once dirname(__DIR__, 3) . '/includes/StudentApi.php';
            apiInstantEnrollOptionalCourse($courseCode, (int) ($_SESSION['student_id'] ?? 0));
            header('Location: ?route=/student/courses&enrolled=1', true, 303);
            exit();
        } catch (Throwable $error) {
            error_log('Instant optional enroll failed: ' . $error->getMessage());
            $reason = rawurlencode($error->getMessage());
            header('Location: ?route=/student/catalog&enroll_error=1&reason=' . $reason, true, 303);
            exit();
        }
    }

    private function renderCourseList(string $mode): void
    {
        startAppSession();
        if (!isset($_SESSION['user']) || ($_SESSION['user']['role'] ?? '') !== 'student') {
            header('Location: ?route=/login');
            exit();
        }

        $allCourses = DX_LMS_M_Student_Data::getCourses();
        $isCatalog = $mode === 'catalog';

        $courses = array_values(
            array_filter($allCourses, static function ($c) use ($isCatalog) {
                $hasAccess = !empty($c['has_access']);
                if ($isCatalog) {
                    $category = strtolower(trim((string) ($c['category'] ?? '')));
                    $scope = strtolower(trim((string) ($c['enrollment_scope'] ?? 'all')));
                    $isOptional = in_array($category, ['pilihan', 'opsional', 'optional'], true);
                    return !$hasAccess && $isOptional && ($scope === '' || $scope === 'all');
                }
                return $hasAccess && ($c['status'] ?? '') !== 'selesai';
            }),
        );

        usort($courses, static function ($a, $b) use ($isCatalog) {
            $timeA = strtotime((string) ($a['enrolled_at'] ?? ($a['created_at'] ?? ($a['updated_at'] ?? ''))) . ' UTC') ?: 0;
            $timeB = strtotime((string) ($b['enrolled_at'] ?? ($b['created_at'] ?? ($b['updated_at'] ?? ''))) . ' UTC') ?: 0;
            if ($isCatalog) {
                return $timeB <=> $timeA;
            }
            $isNewA = ($a['status'] ?? '') === 'belum_dimulai' && empty($a['opened_at']);
            $isNewB = ($b['status'] ?? '') === 'belum_dimulai' && empty($b['opened_at']);
            if ($isNewA !== $isNewB) {
                return $isNewB <=> $isNewA;
            }
            if ($timeA !== $timeB) {
                return $timeB <=> $timeA;
            }
            $statusOrder = ['belum_dimulai' => 1, 'sedang_dipelajari' => 2];
            $orderA = $statusOrder[$a['status'] ?? ''] ?? 3;
            $orderB = $statusOrder[$b['status'] ?? ''] ?? 3;
            if ($orderA !== $orderB) {
                return $orderA <=> $orderB;
            }
            return ($b['progress'] ?? 0) <=> ($a['progress'] ?? 0);
        });

        $allFilters = [];
        foreach ($courses as $c) {
            if (!empty($c['filters'])) {
                foreach ($c['filters'] as $f) {
                    $allFilters[] = $f;
                }
            }
        }
        $allFilters = array_unique(array_filter($allFilters, static fn($f) => strtolower((string) $f) !== 'semua'));
        sort($allFilters, SORT_NATURAL | SORT_FLAG_CASE);
        $quickFilters = array_slice(array_values($allFilters), 0, 6);

        $stats = DX_LMS_M_Student_Data::getStats();

        $this->view('DX_LMS_M_Student_Course', [
            'active_tab' => $isCatalog ? 'catalog' : 'course',
            'page_mode' => $mode,
            'base_path' => '',
            'filters' => $quickFilters,
            'courses' => $courses,
            'all_courses' => $allCourses,
            'stats' => $stats,
        ]);
    }
}
