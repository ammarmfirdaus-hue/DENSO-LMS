<?php

// Displays the course category filter view for active (incomplete) courses.
class DxLmsMStudentFilters extends DxLmsMController
{
    // Collects unique filter tags across incomplete courses and renders the filter page.
    public function index()
    {
        startAppSession();
        if (!isset($_SESSION['user']) || ($_SESSION['user']['role'] ?? '') !== 'student') {
            redirectTo('?route=/login');
        }

        $allCourses = DxLmsMStudentData::getCourses();
        $activeCourses = array_values(
            array_filter($allCourses, function ($c) {
                return $c['status'] !== 'selesai';
            }),
        );

        // Filter labels must come from the same tags used by each course card.
        $allCategories = [];
        foreach ($activeCourses as $course) {
            foreach ($course['filters'] ?? [] as $filter) {
                $allCategories[$filter] = $filter;
            }
        }
        natcasesort($allCategories);

        $data = [
            'active_tab' => 'course',
            'base_path' => '',
            'categories' => array_values($allCategories),
            'courses' => $activeCourses,
        ];

        $this->view('DX_LMS_M_Student_Filters', $data);
    }
}
