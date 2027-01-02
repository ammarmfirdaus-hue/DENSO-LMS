<?php

// Serves the course detail view (materials, quizzes, forum, achievements) and live publish-status endpoint.
class DxLmsMStudentCourseDetail extends DxLmsMController
{
    private const ROUTE_COURSES = '?route=/student/courses';
    private const STUDENT_API_PATH = '/includes/services/DX_LMS_M_Student_Api.php';

    private function autoEnrollOptionalCourse(array $course, string $courseId): array
    {
        if (!empty($course['has_access']) || empty($_SESSION['student_id'])) {
            return $course;
        }
        $courseCategory = strtolower(trim((string) ($course['category'] ?? '')));
        if (!in_array($courseCategory, ['pilihan', 'opsional', 'optional'], true)) {
            redirectTo(self::ROUTE_COURSES . '&access_denied=1', 303);
        }
        try {
            require_once dirname(__DIR__, 3) . self::STUDENT_API_PATH;
            apiInstantEnrollOptionalCourse((string) $course['id'], (int) $_SESSION['student_id']);
            $reloaded = DxLmsMStudentData::getCourseById($courseId, true);
            if ($reloaded) {
                $course = $reloaded;
                $course['public_id'] = publicCourseId((string) $course['id']);
            }
        } catch (Throwable $error) {
            error_log('Direct student course access failed: ' . $error->getMessage());
            redirectTo(self::ROUTE_COURSES . '&access_denied=1', 303);
        }
        return $course;
    }

    private function normalizeCoursePayload(array $course): array
    {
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
        return $course;
    }

    private function areAllSessionsCompleted(array $sessions): bool
    {
        if (empty($sessions)) {
            return false;
        }
        foreach ($sessions as $session) {
            if (($session['status'] ?? '') !== 'selesai') {
                return false;
            }
        }
        return true;
    }

    // Resolves the course, auto-enrolls optional courses on first visit, normalizes quiz/session arrays, and renders the view.
    public function index()
    {
        startAppSession();

        $publicCourseId = $_GET['id'] ?? '';
        $tab = $_GET['tab'] ?? 'materi';
        $courseId = resolveCourseId($publicCourseId) ?? '';
        if (!is_string($tab) || !in_array($tab, ['materi', 'quiz', 'forum', 'capaian'], true)) {
            $tab = 'materi';
        }
        $course = DxLmsMStudentData::getCourseById($courseId, true);

        if (!$course) {
            require_once dirname(__DIR__, 3) . self::STUDENT_API_PATH;
            $pubStatus = apiGetCoursePublishStatus((string) $courseId);
            if ($pubStatus['found'] && !$pubStatus['published']) {
                $titleParam = $pubStatus['title'] !== '' ? '&course_title=' . rawurlencode($pubStatus['title']) : '';
                redirectTo(self::ROUTE_COURSES . '&course_unpublished=1' . $titleParam, 303);
            }
            redirectTo(self::ROUTE_COURSES);
        }
        $course['public_id'] = publicCourseId((string) $course['id']);
        $course = $this->autoEnrollOptionalCourse($course, $courseId);
        $course = $this->normalizeCoursePayload($course);

        $this->view('DX_LMS_M_Student_Course_Detail', [
            'course' => $course,
            'tab' => $tab,
            'all_sessions_completed' => $this->areAllSessionsCompleted($course['sessions']),
            'stats' => DxLmsMStudentData::getStats(),
        ]);
    }

    // JSON endpoint polled by learning/quiz pages to detect mid-session course unpublishing.
    public function status()
    {
        startAppSession();
        $publicCourseId = $_GET['id'] ?? '';
        $courseId = resolveCourseId($publicCourseId) ?? '';
        if (!is_string($courseId) || $courseId === '') {
            jsonResponse(['ok' => false, 'published' => false, 'title' => '', 'message' => 'Course tidak valid.'], 400);
        }
        require_once dirname(__DIR__, 3) . '/includes/services/DX_LMS_M_Student_Api.php';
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
