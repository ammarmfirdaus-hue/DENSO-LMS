<?php
/**
 * Kelas Pengontrol Rincian Pelatihan (Course Detail Controller).
 *
 * Bertanggung jawab untuk menyajikan antarmuka rincian dari sebuah pelatihan spesifik,
 * mengelola navigasi antar tab (Materi, Kuis, Forum), dan memastikan kelengkapan sesi
 * sebelum memperbolehkan akses ke fitur evaluasi (Kuis/Assessment).
 */
class DX_LMS_M_Student_Course_Detail extends DX_LMS_M_Controller
{
    /**
     * Menampilkan Halaman Rincian Pelatihan (Detail Course).
     *
     * Memuat objek data pelatihan secara spesifik berdasarkan parameter ID (course_id).
     * Metode ini juga mengevaluasi kemajuan (progress) dari seluruh sesi pembelajaran
     * dan meneruskan konfirmasi (flag) ke View untuk mengontrol visibilitas tab.
     *
     * @return void Merender antarmuka detail pelatihan lengkap dengan sesi dan materi.
     */
    public function index()
    {
        startAppSession();

        /** Mengambil ID course hanya dari parameter URL yang valid. */
        $publicCourseId = $_GET['id'] ?? '';
        $tab = $_GET['tab'] ?? 'materi';
        $courseId = resolveCourseId($publicCourseId) ?? '';
        if (!is_string($tab) || !in_array($tab, ['materi', 'quiz', 'forum', 'capaian'], true)) $tab = 'materi';
        $course = DX_LMS_M_Student_Data::getCourseById($courseId, true);

        if (!$course) {
            require_once dirname(__DIR__, 3) . '/includes/StudentApi.php';
            $pubStatus = apiGetCoursePublishStatus((string) $courseId);
            if ($pubStatus['found'] && !$pubStatus['published']) {
                $titleParam = $pubStatus['title'] !== '' ? '&course_title=' . rawurlencode($pubStatus['title']) : '';
                header('Location: ?route=/student/courses&course_unpublished=1' . $titleParam, true, 303);
                exit();
            }
            header('Location: ?route=/student/courses');
            exit();
        }
        $course['public_id'] = publicCourseId((string) $course['id']);

        if (empty($course['has_access']) && !empty($_SESSION['student_id'])) {
            $courseCategory = strtolower(trim((string) ($course['category'] ?? '')));
            if (!in_array($courseCategory, ['pilihan', 'opsional', 'optional'], true)) {
                header('Location: ?route=/student/courses&access_denied=1', true, 303);
                exit();
            }
            try {
                require_once dirname(__DIR__, 3) . '/includes/StudentApi.php';
                apiInstantEnrollOptionalCourse((string) $course['id'], (int) $_SESSION['student_id']);
                $reloaded = DX_LMS_M_Student_Data::getCourseById($courseId, true);
                if ($reloaded) {
                    $course = $reloaded;
                    $course['public_id'] = publicCourseId((string) $course['id']);
                }
            } catch (Throwable $error) {
                error_log('Direct student course access failed: ' . $error->getMessage());
                header('Location: ?route=/student/courses&access_denied=1', true, 303);
                exit();
            }
        }

        // Normalize assessment data because live course records can omit fields
        // that the legacy course-detail view expects.
        $course['quiz'] = array_replace(
            ['status' => 'terkunci', 'questions' => [], 'history' => [], 'score' => null],
            is_array($course['quiz'] ?? null) ? $course['quiz'] : [],
        );
        $course['quiz']['questions'] = is_array($course['quiz']['questions'] ?? null) ? $course['quiz']['questions'] : [];
        $course['quiz']['history'] = is_array($course['quiz']['history'] ?? null) ? $course['quiz']['history'] : [];

        $course['final_assessment'] = array_replace(
            ['status' => 'terkunci', 'questions' => [], 'history' => [], 'nilai' => null],
            is_array($course['final_assessment'] ?? null) ? $course['final_assessment'] : [],
        );
        $course['final_assessment']['questions'] = is_array($course['final_assessment']['questions'] ?? null)
            ? $course['final_assessment']['questions']
            : [];
        $course['final_assessment']['history'] = is_array($course['final_assessment']['history'] ?? null)
            ? $course['final_assessment']['history']
            : [];

        $course['sessions'] = is_array($course['sessions'] ?? null) ? $course['sessions'] : [];
        foreach ($course['sessions'] as &$session) {
            if (!is_array($session)) {
                $session = ['status' => 'terkunci', 'materials' => []];
                continue;
            }
            $session['status'] = $session['status'] ?? 'terkunci';
            $session['materials'] = is_array($session['materials'] ?? null) ? $session['materials'] : [];
        }
        unset($session);

        /** Memeriksa apakah seluruh sesi pembelajaran telah diselesaikan. */
        $all_sessions_completed = true;
        if (!empty($course['sessions'])) {
            foreach ($course['sessions'] as $session) {
                if ($session['status'] !== 'selesai') {
                    $all_sessions_completed = false;
                    break;
                }
            }
        } else {
            $all_sessions_completed = false; /** Jika tidak terdapat sesi, sistem menganggap pembelajaran belum selesai sesuai logika bisnis. */
        }

        $stats = DX_LMS_M_Student_Data::getStats();

        $data = [
            'course' => $course,
            'tab' => $tab,
            'all_sessions_completed' => $all_sessions_completed,
            'stats' => $stats,
        ];

        $this->view('DX_LMS_M_Student_Course_Detail', $data);
    }

    /**
     * Endpoint JSON real-time untuk memverifikasi status publikasi course saat student sedang belajar/quiz.
     */
    public function status()
    {
        startAppSession();
        $publicCourseId = $_GET['id'] ?? '';
        $courseId = resolveCourseId($publicCourseId) ?? '';
        if (!is_string($courseId) || $courseId === '') {
            jsonResponse(['ok' => false, 'published' => false, 'title' => '', 'message' => 'Course tidak valid.'], 400);
        }
        require_once dirname(__DIR__, 3) . '/includes/StudentApi.php';
        $pubStatus = apiGetCoursePublishStatus($courseId);
        jsonResponse([
            'ok' => true,
            'found' => $pubStatus['found'],
            'published' => $pubStatus['found'] ? $pubStatus['published'] : true,
            'title' => $pubStatus['title'],
            'message' => !$pubStatus['published'] && $pubStatus['found']
                ? 'Course ini baru saja ditarik sementara dari publikasi oleh Admin/Trainer untuk pembaruan materi/soal. Progres belajar Anda tetap tersimpan aman.'
                : ''
        ]);
    }
}
