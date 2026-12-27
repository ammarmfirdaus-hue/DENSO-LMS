<?php

// Renders forum thread listings scoped to a course session (currently material discussions).
class DX_LMS_T_Student_Forum_Category extends DX_LMS_M_Controller
{
    // Validates route parameters, verifies course access, and renders threads for the requested session.
    public function index()
    {
        $rawCourseId = $_GET['course_id'] ?? '';
        $courseId = resolveCourseId($rawCourseId) ?? '';
        $categoryType = $_GET['category_type'] ?? ''; // Module scope: materi, quiz, or final_assessment.
        $sessionId = resolveSessionId($_GET['session_id'] ?? '') ?? '';
        $isRiwayat = isset($_GET['is_riwayat']) && $_GET['is_riwayat'] === 'true';

        // Validate required route parameters before querying course data.
        if (
            !is_string($courseId) || !preg_match('/^[A-Za-z0-9_-]{1,80}$/', $courseId)
            || !is_string($categoryType) || !in_array($categoryType, ['materi', 'quiz', 'final_assessment'], true)
            || !is_string($sessionId) || $sessionId === '' || $courseId === ''
        ) {
            redirectTo('?route=' . ($isRiwayat ? '/student/riwayat' : '/student/courses'));
            exit();
        }
        if ($categoryType !== 'materi') {
            redirectTo('?route=/student/course/detail&id=' . urlencode(publicCourseId($courseId)) . '&tab=forum', 303);
        }

        // Fetch course record and enforce enrollment access.
        $course = DX_LMS_M_Student_Data::getCourseById($courseId);

        if (!$course || empty($course['has_access'])) {
            redirectTo('?route=' . ($isRiwayat ? '/student/riwayat' : '/student/courses'));
        }

        // Load forum metadata based on selected category type.
        $forumData = null;
        $categoryTitle = '';
        $isLocked = false;
        $hasCreatedThread = false;

        if ($categoryType === 'materi') {
            if (empty($sessionId)) {
                redirectTo('?route=/student/course/detail&id=' . urlencode(publicCourseId($courseId)) . '&tab=forum');
            }

            // Locate matching session in the course payload.
            $sessionData = null;
            foreach ($course['sessions'] as $sess) {
                if ($sess['id'] === $sessionId) {
                    $sessionData = $sess;
                    break;
                }
            }

            if (!$sessionData) {
                redirectTo('?route=/student/course/detail&id=' . urlencode(publicCourseId($courseId)) . '&tab=forum');
            }

            $categoryTitle = $sessionData['title'];
            // Posting access is controlled by the Admin/Teacher session forum switch.
            // Course completion should not silently override that moderation setting.
            $isLocked = false;

            $forumsMateri = $course['forums']['materi'] ?? [];
            $forumData = $forumsMateri[$sessionId] ?? ['has_created_thread' => false, 'threads' => []];
            $hasCreatedThread = $forumData['has_created_thread'] ?? false;
        } elseif ($categoryType === 'quiz') {
            $categoryTitle = 'Forum Quiz Course';
            $quizStatus = $course['quiz']['status'] ?? 'terkunci';
            $isLocked = $quizStatus !== 'selesai' && !$isRiwayat;
            $forumData = $course['forums']['quiz'] ?? ['threads' => [], 'has_created_thread' => false];
            $hasCreatedThread = $forumData['has_created_thread'] ?? false;
        } elseif ($categoryType === 'final_assessment') {
            $categoryTitle = 'Forum Final Assessment';
            $finalStatus = $course['final_assessment']['status'] ?? 'terkunci';
            $isLocked = $finalStatus !== 'selesai' && !$isRiwayat;
            $forumData = $course['forums']['final_assessment'] ?? ['threads' => [], 'has_created_thread' => false];
            $hasCreatedThread = $forumData['has_created_thread'] ?? false;
        } else {
            redirectTo('?route=/student/course/detail&id=' . urlencode(publicCourseId($courseId)) . '&tab=forum');
        }

        $threads = $forumData['threads'] ?? [];

        $this->view('DX_LMS_T_Student_Forum_Category', [
            'courseId' => $courseId,
            'categoryType' => $categoryType,
            'sessionId' => $sessionId,
            'isRiwayat' => $isRiwayat,
            'course' => $course,
            'categoryTitle' => $categoryTitle,
            'isLocked' => $isLocked,
            'hasCreatedThread' => $hasCreatedThread,
            'threads' => $threads
        ]);
    }
}
