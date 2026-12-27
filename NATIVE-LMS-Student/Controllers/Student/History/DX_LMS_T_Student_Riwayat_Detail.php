<?php

// Renders completion summary, scores, and feedback for a finished course.
class DX_LMS_T_Student_Riwayat_Detail extends DX_LMS_M_Controller
{
    // Resolves the course ID from the query string and displays its history detail page.
    public function index()
    {
        startAppSession();
        require_once APP_ROOT . '/includes/DX_LMS_M_Student_Certificates.php';

        // Resolve course identity from the URL token.
        $publicCourseId = $_GET['id'] ?? '';
        $courseId = resolveCourseId($publicCourseId);
        if (!is_string($courseId) || $courseId === '') {
            redirectTo('?route=/student/riwayat');
        }
        $course = DX_LMS_M_Student_Data::getCourseById($courseId);

        // Redirect back if the course is unavailable for this student.
        if (!$course) {
            redirectTo('?route=/student/riwayat');
        }
        $course['public_id'] = publicCourseId((string) $course['id']);
        $courseCode = (string) ($course['course_code'] ?? $course['id'] ?? '');
        $courseCertificates = studentFetchCertificates($courseCode);

        $stats = DX_LMS_M_Student_Data::getStats();

        $data = [
            'course' => $course,
            'courseCertificates' => $courseCertificates,
            'stats' => $stats,
        ];

        $this->view('DX_LMS_T_Student_Riwayat_Detail', $data);
    }
}
