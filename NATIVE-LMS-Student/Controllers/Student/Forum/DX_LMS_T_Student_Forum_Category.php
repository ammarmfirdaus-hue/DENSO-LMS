<?php

// Renders forum thread listings scoped to a course session (currently material discussions).
class DxLmsTStudentForumCategory extends DxLmsMController
{
    private function detailForumUrl(string $courseId): string
    {
        return '?route=/student/course/detail&id=' . urlencode(publicCourseId($courseId)) . '&tab=forum';
    }

    private function findCourseSession(array $sessions, string $sessionId): ?array
    {
        foreach ($sessions as $sess) {
            if (($sess['id'] ?? '') === $sessionId) {
                return $sess;
            }
        }
        return null;
    }

    // Handles /student/forum shortcuts by forwarding to the first accessible course's forum tab or courses list.
    public function hub(): void
    {
        $courses = DxLmsMStudentData::getCourses();
        foreach ($courses as $course) {
            if (!empty($course['has_access']) && !empty($course['id'])) {
                redirectTo($this->detailForumUrl((string) $course['id']), 303);
            }
        }
        redirectTo('?route=/student/courses', 303);
    }

    // Validates route parameters, verifies course access, and renders threads for the requested session.
    public function index()
    {
        $rawCourseId = $_GET['course_id'] ?? '';
        $courseId = resolveCourseId($rawCourseId) ?? '';
        $categoryType = $_GET['category_type'] ?? '';
        $sessionId = resolveSessionId($_GET['session_id'] ?? '') ?? '';
        $isRiwayat = isset($_GET['is_riwayat']) && $_GET['is_riwayat'] === 'true';

        if (
            !is_string($courseId) || !preg_match('/^[A-Za-z0-9_-]{1,80}$/', $courseId)
            || !is_string($categoryType) || !in_array($categoryType, ['materi', 'quiz', 'final_assessment'], true)
            || !is_string($sessionId) || $sessionId === '' || $courseId === ''
        ) {
            redirectTo('?route=' . ($isRiwayat ? '/student/riwayat' : '/student/courses'));
        }
        if ($categoryType !== 'materi') {
            redirectTo($this->detailForumUrl($courseId), 303);
        }

        $course = DxLmsMStudentData::getCourseById($courseId);
        if (!$course || empty($course['has_access'])) {
            redirectTo('?route=' . ($isRiwayat ? '/student/riwayat' : '/student/courses'));
        }

        $sessionData = $this->findCourseSession($course['sessions'] ?? [], $sessionId);
        if (!$sessionData) {
            redirectTo($this->detailForumUrl($courseId));
        }

        $forumsMateri = $course['forums']['materi'] ?? [];
        $forumData = $forumsMateri[$sessionId] ?? ['has_created_thread' => false, 'threads' => []];

        $this->view('DX_LMS_T_Student_Forum_Category', [
            'courseId' => $courseId,
            'categoryType' => $categoryType,
            'sessionId' => $sessionId,
            'isRiwayat' => $isRiwayat,
            'course' => $course,
            'categoryTitle' => $sessionData['title'],
            'isLocked' => false,
            'hasCreatedThread' => $forumData['has_created_thread'] ?? false,
            'threads' => $forumData['threads'] ?? [],
        ]);
    }
}
