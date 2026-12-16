<?php
/**
 * Kelas Pengontrol Pembelajaran Interaktif (Student Learning Controller).
 *
 * Merupakan mesin utama (core engine) saat siswa sedang berada dalam mode "Belajar"
 * (menonton video materi atau membaca modul). Kelas ini secara cerdas mengatur
 * rute (routing) ke materi berikutnya (next) atau materi sebelumnya (prev),
 * serta memastikan navigasi antar materi tetap berurutan.
 */
class DX_LMS_T_Student_Learning extends DX_LMS_M_Controller
{
    /**
     * Menampilkan Antarmuka Mode Belajar (Learning Mode).
     *
     * Mengambil parameter dari URL (ID Pelatihan, ID Sesi, Indeks Materi),
     * memvalidasi ketersediaannya, dan secara dinamis menghitung rute (URL)
     * untuk tombol "Sebelumnya" dan "Selanjutnya".
     *
     * @return void Merender antarmuka mode fokus belajar (Learning Viewer).
     */
    public function index()
    {
        startAppSession();

        $publicCourseId = $_GET['id'] ?? '';
        $id = resolveCourseId($publicCourseId);
        $rawSessionId = $_GET['session_id'] ?? '';
        $sessionId = resolveSessionId($rawSessionId);
        $materialIndexRaw = $_GET['material_index'] ?? '0';
        if (!is_string($id) || $id === '' || !is_string($sessionId) || $sessionId === ''
            || !is_string($materialIndexRaw) || !ctype_digit($materialIndexRaw)) {
            header('Location: ?route=/student/courses');
            exit();
        }
        $materialIndex = (int) $materialIndexRaw;

        $course = DX_LMS_M_Student_Data::getCourseById($id, true);

        if (!$course) {
            require_once APP_ROOT . '/includes/StudentApi.php';
            $pubStatus = apiGetCoursePublishStatus((string) $id);
            if ($pubStatus['found'] && !$pubStatus['published']) {
                $titleParam = $pubStatus['title'] !== '' ? '&course_title=' . rawurlencode($pubStatus['title']) : '';
                header('Location: ?route=/student/courses&course_unpublished=1' . $titleParam, true, 303);
                exit();
            }
            header('Location: ?route=/student/courses');
            exit();
        }
        $course['public_id'] = publicCourseId((string) $course['id']);

        if (empty($course['has_access'])) {
            header('Location: ?route=/student/course/detail&id=' . rawurlencode((string) $course['public_id']), true, 303);
            exit();
        }

        /** Melakukan pencarian data sesi pembelajaran. */
        $currentSession = null;
        $sessionIndex = -1;
        foreach ($course['sessions'] as $index => $session) {
            if ($session['id'] === $sessionId) {
                $currentSession = $session;
                $sessionIndex = $index;
                break;
            }
        }

        if (!$currentSession || !isset($currentSession['materials'][$materialIndex])) {
            if ($course['status'] === 'selesai') {
                header('Location: ?route=/student/riwayat/detail&id=' . rawurlencode((string) $course['public_id']));
            } else {
                header('Location: ?route=/student/course/detail&id=' . rawurlencode((string) $course['public_id']));
            }
            exit();
        }

        $currentMaterial = $currentSession['materials'][$materialIndex];
        if (($currentMaterial['status'] ?? '') === 'terkunci') {
            header('Location: ?route=/student/course/detail&id=' . rawurlencode((string) $course['public_id']) . '&tab=materi', true, 303);
            exit();
        }
        $isCompleted = $course['status'] === 'selesai';
        $encodedCourseId = rawurlencode((string) $course['public_id']);
        $encodedSessionId = rawurlencode(publicSessionId($sessionId));
        $isLiveCourse = !empty($course['is_live']);
        $materialIsCompleted = ($currentMaterial['status'] ?? '') === 'selesai';
        $completionError = '';

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            if (!$isLiveCourse || !verifyCsrf()) {
                http_response_code(403);
                exit('Permintaan tidak valid. Muat ulang halaman lalu coba kembali.');
            }
            require_once APP_ROOT . '/includes/StudentApi.php';
            $pubStatus = apiGetCoursePublishStatus((string) $id);
            if ($pubStatus['found'] && !$pubStatus['published']) {
                $titleParam = $pubStatus['title'] !== '' ? '&course_title=' . rawurlencode($pubStatus['title']) : '';
                header('Location: ?route=/student/courses&course_unpublished=1' . $titleParam, true, 303);
                exit();
            }
            try {
                $saved = apiCompleteStudentMaterial($id, (int) ($currentMaterial['material_id'] ?? 0), (int) ($_SESSION['student_id'] ?? 0));
                if (!$saved) throw new RuntimeException('Materi ini tidak dapat ditandai selesai. Muat ulang course lalu coba lagi.');
                header('Location: ?route=/student/learning&id=' . $encodedCourseId . '&session_id=' . $encodedSessionId . '&material_index=' . $materialIndex . '&completed=1', true, 303);
                exit();
            } catch (InvalidArgumentException $validationError) {
                $completionError = $validationError->getMessage();
            } catch (Throwable $error) {
                error_log('Student material completion failed: ' . $error->getMessage());
                $completionError = 'Materi belum dapat disimpan. Coba lagi sebentar.';
            }
        }

        $readingState = [
            'reading_seconds' => (int) ($currentMaterial['reading_seconds'] ?? 0),
            'required_seconds' => (int) ($currentMaterial['required_seconds'] ?? 60),
            'min_read_minutes' => (int) ($currentMaterial['min_read_minutes'] ?? 1),
            'completed' => $materialIsCompleted,
        ];
        if ($isLiveCourse && !$materialIsCompleted && !$isCompleted && (int) ($currentMaterial['material_id'] ?? 0) > 0) {
            try {
                require_once APP_ROOT . '/includes/StudentApi.php';
                $readingState = apiTouchMaterialReading(
                    (string) $id,
                    (int) ($currentMaterial['material_id'] ?? 0),
                    (int) ($_SESSION['student_id'] ?? 0),
                    false,
                    false
                );
            } catch (Throwable $error) {
                error_log('Material reading start failed: ' . $error->getMessage());
            }
        }

        /** Menentukan tautan (URL) halaman sebelumnya. */
        $prevUrl = '';
        if ($materialIndex > 0) {
            $prevUrl =
                "?route=/student/learning&id={$encodedCourseId}&session_id={$encodedSessionId}&material_index=" . ($materialIndex - 1);
        } else {
            if ($isCompleted) {
                /** Logika ketika kursus selesai: arahkan kembali ke halaman detail riwayat. */
                $prevUrl = "?route=/student/riwayat/detail&id={$encodedCourseId}&tab=materi";
            } else {
                $prevUrl = '?route=/student/course/detail&id=' . $encodedCourseId;
            }
        }

        $courseSequence = [];
        $courseMaterialIndex = -1;
        if ($isLiveCourse) {
            foreach ($course['sessions'] as $sequenceSession) {
                foreach ($sequenceSession['materials'] as $sequenceMaterialIndex => $sequenceMaterial) {
                    $courseSequence[] = [
                        'session_id' => (string) $sequenceSession['id'],
                        'material_index' => $sequenceMaterialIndex,
                    ];
                    if ((string) $sequenceSession['id'] === (string) $sessionId && $sequenceMaterialIndex === $materialIndex) {
                        $courseMaterialIndex = count($courseSequence) - 1;
                    }
                }
            }
            if ($courseMaterialIndex >= 0) {
                if ($courseMaterialIndex === 0) {
                    $prevUrl = $isCompleted
                        ? '?route=/student/riwayat/detail&id=' . $encodedCourseId . '&tab=materi'
                        : '?route=/student/course/detail&id=' . $encodedCourseId;
                } else {
                    $previousMaterial = $courseSequence[$courseMaterialIndex - 1];
                    $prevUrl = '?route=/student/learning&id=' . $encodedCourseId . '&session_id=' . rawurlencode(publicSessionId($previousMaterial['session_id'])) . '&material_index=' . $previousMaterial['material_index'];
                }
            }
        }

        /** Menentukan tautan (URL) halaman berikutnya. */
        $nextUrl = '';
        $isNextDifferentModule = false;
        if ($isLiveCourse && $courseMaterialIndex >= 0 && isset($courseSequence[$courseMaterialIndex + 1])) {
            $nextMaterial = $courseSequence[$courseMaterialIndex + 1];
            $isNextDifferentModule = (string) $nextMaterial['session_id'] !== (string) $sessionId;
            $nextUrl = '?route=/student/learning&id=' . $encodedCourseId . '&session_id=' . rawurlencode(publicSessionId($nextMaterial['session_id'])) . '&material_index=' . $nextMaterial['material_index'];
        } elseif ($isLiveCourse && $courseMaterialIndex >= 0) {
            $nextUrl = $isCompleted
                ? "?route=/student/riwayat/detail&id={$encodedCourseId}&tab=materi"
                : '?route=/student/course/detail&id=' . $encodedCourseId;
        } elseif (isset($currentSession['materials'][$materialIndex + 1])) {
            $nextUrl =
                "?route=/student/learning&id={$encodedCourseId}&session_id={$encodedSessionId}&material_index=" . ($materialIndex + 1);
        } else {
            if ($isCompleted) {
                /** Logika ketika kursus selesai: arahkan kembali ke halaman detail riwayat. */
                $nextUrl = "?route=/student/riwayat/detail&id={$encodedCourseId}&tab=materi";
            } else {
                $nextUrl = '?route=/student/course/detail&id=' . $encodedCourseId;
            }
        }

        $data = [
            'course' => $course,
            'session' => $currentSession,
            'sessionNumber' => $sessionIndex + 1,
            'material' => $currentMaterial,
            'materialIndex' => $materialIndex,
            'totalMaterials' => count($currentSession['materials']),
            'displayMaterialIndex' => $isLiveCourse && $courseMaterialIndex >= 0 ? $courseMaterialIndex + 1 : $materialIndex + 1,
            'totalCourseMaterials' => $isLiveCourse ? count($courseSequence) : count($currentSession['materials']),
            'isFirstCourseMaterial' => $isLiveCourse && $courseMaterialIndex >= 0 ? $courseMaterialIndex === 0 : $materialIndex === 0,
            'isLastCourseMaterial' => $isLiveCourse && $courseMaterialIndex >= 0 ? $courseMaterialIndex === count($courseSequence) - 1 : $materialIndex === count($currentSession['materials']) - 1,
            'isNextDifferentModule' => $isNextDifferentModule,
            'isLiveCourse' => $isLiveCourse,
            'materialIsCompleted' => $materialIsCompleted,
            'readingState' => $readingState,
            'completionError' => $completionError,
            'prevUrl' => $prevUrl,
            'nextUrl' => $nextUrl,
        ];

        $this->view('DX_LMS_T_Student_Learning', $data);
    }

    /**
     * Endpoint AJAX/sendBeacon untuk sinkronisasi waktu baca aktif & jeda saat keluar halaman.
     */
    public function heartbeat()
    {
        startAppSession();
        if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !verifyCsrf()) {
            jsonResponse(['ok' => false, 'error' => 'Permintaan tidak valid.'], 403);
        }
        $studentId = (int) ($_SESSION['student_id'] ?? 0);
        $publicCourseId = (string) ($_POST['course_id'] ?? $_GET['id'] ?? '');
        $id = resolveCourseId($publicCourseId);
        $materialId = (int) ($_POST['material_id'] ?? 0);
        $pause = ((string) ($_POST['pause'] ?? '0')) === '1';
        $resume = ((string) ($_POST['resume'] ?? '0')) === '1';
        $creditElapsed = !$resume;

        if ($studentId < 1 || !is_string($id) || $id === '' || $materialId < 1) {
            jsonResponse(['ok' => false, 'error' => 'Parameter materi tidak valid.'], 400);
        }

        try {
            require_once APP_ROOT . '/includes/StudentApi.php';
            $pubStatus = apiGetCoursePublishStatus((string) $id);
            if ($pubStatus['found'] && !$pubStatus['published']) {
                jsonResponse([
                    'ok' => false,
                    'course_unpublished' => true,
                    'title' => $pubStatus['title'],
                    'message' => 'Course ini baru saja ditarik sementara dari publikasi oleh Admin/Trainer untuk pembaruan materi/soal. Progres belajar Anda tetap tersimpan aman.'
                ]);
            }
            $state = apiTouchMaterialReading($id, $materialId, $studentId, $creditElapsed, $pause);
            jsonResponse(['ok' => true] + $state);
        } catch (Throwable $error) {
            error_log('Material heartbeat failed: ' . $error->getMessage());
            jsonResponse(['ok' => false, 'error' => 'Gagal mencatat waktu baca.'], 500);
        }
    }
}
