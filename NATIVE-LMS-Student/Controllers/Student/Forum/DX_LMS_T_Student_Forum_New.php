<?php

// Renders the new forum thread creation form for a validated course session.
class DX_LMS_T_Student_Forum_New extends DX_LMS_M_Controller
{
    // Verifies course and session access before displaying the thread composer.
    public function index()
    {
        $rawCourseId = $_GET['course_id'] ?? '';
        $courseId = resolveCourseId($rawCourseId) ?? '';
        $sessionId = resolveSessionId($_GET['session_id'] ?? '') ?? '';
        $categoryType = $_GET['category_type'] ?? 'materi';
        if (
            !is_string($courseId) || $courseId === '' || !preg_match('/^[A-Za-z0-9_-]{1,80}$/', $courseId)
            || !is_string($sessionId) || $sessionId === ''
            || !is_string($categoryType) || !in_array($categoryType, ['materi', 'quiz', 'final_assessment'], true)
        ) {
            redirectTo('?route=/student/courses', 303);
        }
        $course = DX_LMS_M_Student_Data::getCourseById($courseId);
        if (!$course || empty($course['has_access'])) {
            redirectTo('?route=/student/courses', 303);
        }
        $session = null;
        foreach (($course['sessions'] ?? []) as $candidate) {
            if ((string) ($candidate['id'] ?? '') === $sessionId) {
                $session = $candidate;
                break;
            }
        }
        if (!$session) {
            redirectTo('?route=/student/forum/category&course_id=' . rawurlencode(publicCourseId($courseId))
                . '&category_type=' . rawurlencode($categoryType) . '&session_id=' . rawurlencode(publicSessionId($sessionId)), 303);
        }
        $categoryUrl = '?route=/student/forum/category&course_id=' . rawurlencode(publicCourseId($courseId))
            . '&category_type=' . rawurlencode($categoryType) . '&session_id=' . rawurlencode(publicSessionId($sessionId));
        $this->view('DX_LMS_T_Student_Forum_New', compact('courseId', 'sessionId', 'categoryType', 'course', 'session', 'categoryUrl'));
    }
}
