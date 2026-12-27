<?php

// Renders a single forum thread view; replies are hydrated client-side via DX_LMS_M_Forum_Client.js.
class DX_LMS_T_Student_Forum_Thread extends DX_LMS_M_Controller
{
    // Validates thread/course/session tokens and checks enrollment before rendering.
    public function index()
    {
        $isRiwayat = isset($_GET['is_riwayat']) && $_GET['is_riwayat'] === 'true';
        $threadId = resolveThreadId($_GET['id'] ?? '');
        $rawCourseId = $_GET['course_id'] ?? '';
        $courseId = resolveCourseId($rawCourseId) ?? '';
        $sessionId = resolveSessionId($_GET['session_id'] ?? '') ?? '';
        if (!$threadId || !is_string($courseId) || $courseId === '' || $sessionId === '') {
            redirectTo('?route=/student/courses', 303);
        }
        $course = DX_LMS_M_Student_Data::getCourseById($courseId);
        if (!$course || empty($course['has_access'])) {
            redirectTo('?route=/student/courses', 303);
        }
        $this->view('DX_LMS_T_Student_Forum_Thread', [
            'isRiwayat' => $isRiwayat, 'threadId' => $threadId,
            'courseId' => $courseId, 'sessionId' => $sessionId, 'course' => $course
        ]);
    }
}
