<?php

// Interactive material viewer managing sequential locking, reading-time tracking, and prev/next navigation.
class DxLmsTStudentLearning extends DxLmsMController
{
    private const SESSION_ID_PARAM = '&session_id=';
    private const ROUTE_COURSE_DETAIL = '?route=/student/course/detail&id=';
    private const ROUTE_RIWAYAT_DETAIL = '?route=/student/riwayat/detail&id=';
    private const STUDENT_API_PATH = '/includes/services/DX_LMS_M_Student_Api.php';

    private function buildLearningMaterialUrl(string $encodedCourseId, string $encodedSessionId, int $materialIndex): string
    {
        return '?route=/student/learning&id=' . $encodedCourseId . self::SESSION_ID_PARAM . $encodedSessionId . '&material_index=' . $materialIndex;
    }

    private function findCourseSessionById(array $sessions, string $sessionId): array
    {
        foreach ($sessions as $index => $session) {
            if ($session['id'] === $sessionId) {
                return [$session, $index];
            }
        }
        return [null, -1];
    }

    private function handleMaterialCompletionPost(string $id, array $currentMaterial, bool $isLiveCourse, string $encodedCourseId, string $encodedSessionId, int $materialIndex): string
    {
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            return '';
        }
        if (!$isLiveCourse || !verifyCsrf()) {
            renderStudentErrorPage(
                403,
                'Permintaan Tidak Valid',
                'Token keamanan telah kedaluwarsa atau kursus tidak tersedia. Muat ulang halaman lalu coba kembali.'
            );
        }
        require_once APP_ROOT . self::STUDENT_API_PATH;
        $pubStatus = apiGetCoursePublishStatus($id);
        if ($pubStatus['found'] && !$pubStatus['published']) {
            $titleParam = $pubStatus['title'] !== '' ? '&course_title=' . rawurlencode($pubStatus['title']) : '';
            redirectTo('?route=/student/courses&course_unpublished=1' . $titleParam, 303);
        }
        try {
            $saved = apiCompleteStudentMaterial($id, (int) ($currentMaterial['material_id'] ?? 0), (int) ($_SESSION['student_id'] ?? 0));
            if (!$saved) {
                throw new DlsValidationException('Materi ini tidak dapat ditandai selesai. Muat ulang course lalu coba lagi.');
            }
            redirectTo($this->buildLearningMaterialUrl($encodedCourseId, $encodedSessionId, $materialIndex) . '&completed=1', 303);
        } catch (DlsTestJsonExitException $testExit) {
            throw $testExit;
        } catch (InvalidArgumentException $validationError) {
            return $validationError->getMessage();
        } catch (Throwable $error) {
            error_log('Student material completion failed: ' . $error->getMessage());
            return 'Materi belum dapat disimpan. Coba lagi sebentar.';
        }
    }

    private function fetchInitialReadingState(string $id, array $currentMaterial, bool $isLiveCourse, bool $materialIsCompleted, bool $isCompleted): array
    {
        $readingState = [
            'reading_seconds' => (int) ($currentMaterial['reading_seconds'] ?? 0),
            'required_seconds' => (int) ($currentMaterial['required_seconds'] ?? 60),
            'min_read_minutes' => (int) ($currentMaterial['min_read_minutes'] ?? 1),
            'completed' => $materialIsCompleted,
        ];
        $materialId = (int) ($currentMaterial['material_id'] ?? 0);
        if ($isLiveCourse && !$materialIsCompleted && !$isCompleted && $materialId > 0) {
            try {
                require_once APP_ROOT . self::STUDENT_API_PATH;
                $readingState = apiTouchMaterialReading($id, $materialId, (int) ($_SESSION['student_id'] ?? 0), false, false);
            } catch (Throwable $error) {
                error_log('Material reading start failed: ' . $error->getMessage());
            }
        }
        return $readingState;
    }

    private function flattenLiveMaterialSequence(array $sessions, string $activeSessionId, int $activeMaterialIndex): array
    {
        $courseSequence = [];
        $courseMaterialIndex = -1;
        foreach ($sessions as $sequenceSession) {
            foreach (array_keys($sequenceSession['materials']) as $seqMatIdx) {
                $courseSequence[] = ['session_id' => (string) $sequenceSession['id'], 'material_index' => $seqMatIdx];
                if ((string) $sequenceSession['id'] === $activeSessionId && $seqMatIdx === $activeMaterialIndex) {
                    $courseMaterialIndex = count($courseSequence) - 1;
                }
            }
        }
        return [$courseSequence, $courseMaterialIndex];
    }

    private function resolveMaterialNavigationUrls(array $course, string $sessionId, int $materialIndex, array $currentSession, bool $isLiveCourse, bool $isCompleted): array
    {
        $encodedCourseId = rawurlencode((string) $course['public_id']);
        $encodedSessionId = rawurlencode(publicSessionId($sessionId));
        $courseReturnUrl = $isCompleted
            ? self::ROUTE_RIWAYAT_DETAIL . $encodedCourseId . '&tab=materi'
            : self::ROUTE_COURSE_DETAIL . $encodedCourseId;

        if (!$isLiveCourse) {
            $prevUrl = $materialIndex > 0
                ? $this->buildLearningMaterialUrl($encodedCourseId, $encodedSessionId, $materialIndex - 1)
                : $courseReturnUrl;
            $nextUrl = isset($currentSession['materials'][$materialIndex + 1])
                ? $this->buildLearningMaterialUrl($encodedCourseId, $encodedSessionId, $materialIndex + 1)
                : $courseReturnUrl;
            return [$prevUrl, $nextUrl, [], -1, false];
        }

        [$courseSequence, $courseMaterialIndex] = $this->flattenLiveMaterialSequence($course['sessions'], $sessionId, $materialIndex);
        $prevUrl = $courseReturnUrl;
        if ($courseMaterialIndex > 0) {
            $prevItem = $courseSequence[$courseMaterialIndex - 1];
            $prevUrl = $this->buildLearningMaterialUrl($encodedCourseId, rawurlencode(publicSessionId($prevItem['session_id'])), $prevItem['material_index']);
        }
        $nextUrl = $courseReturnUrl;
        $isNextDifferentModule = false;
        if ($courseMaterialIndex >= 0 && isset($courseSequence[$courseMaterialIndex + 1])) {
            $nextItem = $courseSequence[$courseMaterialIndex + 1];
            $isNextDifferentModule = $nextItem['session_id'] !== $sessionId;
            $nextUrl = $this->buildLearningMaterialUrl($encodedCourseId, rawurlencode(publicSessionId($nextItem['session_id'])), $nextItem['material_index']);
        }
        return [$prevUrl, $nextUrl, $courseSequence, $courseMaterialIndex, $isNextDifferentModule];
    }

    // Renders a single material, enforces sequential locks, handles completion POSTs, and computes prev/next links.
    public function index()
    {
        startAppSession();

        $id = resolveCourseId($_GET['id'] ?? '');
        $sessionId = resolveSessionId($_GET['session_id'] ?? '');
        $materialIndexRaw = $_GET['material_index'] ?? '0';
        if (
            !is_string($id) || $id === '' || !is_string($sessionId) || $sessionId === ''
            || !is_string($materialIndexRaw) || !ctype_digit($materialIndexRaw)
        ) {
            redirectTo('?route=/student/courses');
        }
        $materialIndex = (int) $materialIndexRaw;
        $course = $this->loadAccessibleCourseOrRedirect($id);

        [$currentSession, $sessionIndex] = $this->findCourseSessionById($course['sessions'], $sessionId);
        if (!$currentSession || !isset($currentSession['materials'][$materialIndex])) {
            $fallbackBase = $course['status'] === 'selesai' ? self::ROUTE_RIWAYAT_DETAIL : self::ROUTE_COURSE_DETAIL;
            redirectTo($fallbackBase . rawurlencode((string) $course['public_id']));
        }

        $currentMaterial = $currentSession['materials'][$materialIndex];
        if (($currentMaterial['status'] ?? '') === 'terkunci') {
            redirectTo(self::ROUTE_COURSE_DETAIL . rawurlencode((string) $course['public_id']) . '&tab=materi', 303);
        }
        $isCompleted = $course['status'] === 'selesai';
        $encodedCourseId = rawurlencode((string) $course['public_id']);
        $encodedSessionId = rawurlencode(publicSessionId($sessionId));
        $isLiveCourse = !empty($course['is_live']);
        $materialIsCompleted = ($currentMaterial['status'] ?? '') === 'selesai';

        $completionError = $this->handleMaterialCompletionPost($id, $currentMaterial, $isLiveCourse, $encodedCourseId, $encodedSessionId, $materialIndex);
        $readingState = $this->fetchInitialReadingState($id, $currentMaterial, $isLiveCourse, $materialIsCompleted, $isCompleted);
        [$prevUrl, $nextUrl, $courseSequence, $courseMaterialIndex, $isNextDifferentModule] = $this->resolveMaterialNavigationUrls(
            $course,
            $sessionId,
            $materialIndex,
            $currentSession,
            $isLiveCourse,
            $isCompleted
        );

        $sessionMatCount = count($currentSession['materials']);
        $hasLiveSeq = $isLiveCourse && $courseMaterialIndex >= 0;
        $data = [
            'course' => $course,
            'session' => $currentSession,
            'sessionNumber' => $sessionIndex + 1,
            'material' => $currentMaterial,
            'materialIndex' => $materialIndex,
            'totalMaterials' => $sessionMatCount,
            'displayMaterialIndex' => $hasLiveSeq ? ($courseMaterialIndex + 1) : ($materialIndex + 1),
            'totalCourseMaterials' => $isLiveCourse ? count($courseSequence) : $sessionMatCount,
            'isFirstCourseMaterial' => $hasLiveSeq ? ($courseMaterialIndex === 0) : ($materialIndex === 0),
            'isLastCourseMaterial' => $hasLiveSeq ? ($courseMaterialIndex === count($courseSequence) - 1) : ($materialIndex === $sessionMatCount - 1),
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

    // AJAX/sendBeacon endpoint persisting active reading time and pausing on page exit.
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
            require_once APP_ROOT . self::STUDENT_API_PATH;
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
        } catch (Throwable $error) {
            error_log('Material heartbeat failed: ' . $error->getMessage());
            jsonResponse(['ok' => false, 'error' => 'Gagal mencatat waktu baca.'], 500);
        }
        jsonResponse(['ok' => true] + $state);
    }
}
