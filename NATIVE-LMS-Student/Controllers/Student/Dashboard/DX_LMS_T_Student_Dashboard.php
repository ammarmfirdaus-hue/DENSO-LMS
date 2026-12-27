<?php

// Renders the student home dashboard; enforces profile completion before first access.
class DX_LMS_T_Student_Dashboard extends DX_LMS_M_Controller
{
    // Loads accessible courses and summary stats, redirecting incomplete profiles to the detail form.
    public function index()
    {
        startAppSession();
        if (!isset($_SESSION['user']) || ($_SESSION['user']['role'] ?? '') !== 'student') {
            redirectTo('?route=/login');
        }

        if (!empty($_SESSION['student_id']) && ($_SESSION['sso_mode'] ?? '') !== 'teacher_student') {
            $profile = DX_LMS_M_Student_Data::getEmployeeProfile();
            if (
                trim((string) ($profile['fullname'] ?? '')) === '' ||
                trim((string) ($profile['email'] ?? '')) === '' ||
                trim((string) ($profile['department'] ?? '')) === '' ||
                trim((string) ($profile['position'] ?? '')) === ''
            ) {
                redirectTo('?route=/student/profil/detail&complete_profile=1', 303);
            }
        }

        $allCourses = DX_LMS_M_Student_Data::getCourses();
        $courses = array_values(array_filter($allCourses, static fn (array $c): bool => !empty($c['has_access'])));
        $stats = DX_LMS_M_Student_Data::getStats();
        $userName = (string) ($_SESSION['student_name'] ?? ($_SESSION['user']['name'] ?? 'Siswa DENSO'));

        $this->view('DX_LMS_T_Student_Dashboard', [
            'active_tab' => 'beranda',
            'base_path' => '',
            'userName' => $userName,
            'courses' => $courses,
            'all_courses' => $allCourses,
            'stats' => $stats,
        ]);
    }
}
