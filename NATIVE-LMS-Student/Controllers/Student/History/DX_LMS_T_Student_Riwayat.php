<?php
// Summarizes completed courses and identifies the best next course for quick resume.
class DX_LMS_T_Student_Riwayat extends DX_LMS_M_Controller
{
    // Syncs 100% completion state, lists completed courses, and picks a quick-resume target.
    public function index()
    {
        startAppSession();
        require_once APP_ROOT . '/includes/DX_LMS_M_Student_Certificates.php';

        // Load all courses first so opportunistic 100% completion sync runs before stats.
        $allCourses = DX_LMS_M_Student_Data::getCourses();
        $completedCourses = DX_LMS_M_Student_Data::getCompletedCourses();
        $certificates = studentFetchCertificates();
        $stats = DX_LMS_M_Student_Data::getStats();
        $stats['completed_count'] = count($completedCourses);
        $stats['certificates_count'] = count($certificates);

        $progressCourses = array_values(
            array_filter($allCourses, function ($c) {
                return ($c['status'] ?? '') === 'sedang_dipelajari' && (int) ($c['progress'] ?? 0) < 100;
            }),
        );
        usort($progressCourses, function ($a, $b) {
            $timeA = !empty($a['last_accessed']) ? strtotime($a['last_accessed']) : 0;
            $timeB = !empty($b['last_accessed']) ? strtotime($b['last_accessed']) : 0;
            if ($timeA === $timeB) {
                return ($b['progress'] ?? 0) <=> ($a['progress'] ?? 0);
            }
            return $timeB <=> $timeA;
        });

        $notStartedCourses = array_values(
            array_filter($allCourses, function ($c) {
                return ($c['status'] ?? '') === 'belum_dimulai';
            }),
        );

        $quickResumeCourse = $progressCourses[0] ?? ($notStartedCourses[0] ?? null);
        $quickResumeCoursePublicId = $quickResumeCourse
            ? publicCourseId((string) ($quickResumeCourse['id'] ?? ''))
            : '';

        $data = [
            'active_tab' => 'riwayat',
            'completedCourses' => $completedCourses,
            'certificates' => $certificates,
            'stats' => $stats,
            'quickResumeCourse' => $quickResumeCourse,
            'quickResumeCoursePublicId' => $quickResumeCoursePublicId,
        ];

        $this->view('DX_LMS_T_Student_Riwayat', $data);
    }
}
