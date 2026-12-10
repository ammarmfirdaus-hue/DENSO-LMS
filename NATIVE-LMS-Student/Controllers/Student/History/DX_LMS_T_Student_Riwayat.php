<?php
/**
 * Kelas Pengontrol Riwayat Pembelajaran (Student History Controller).
 *
 * Menangani rekapitulasi data pelatihan yang telah diselesaikan (lulus) oleh siswa
 * beserta representasi statistik performa belajarnya.
 */
class DX_LMS_T_Student_Riwayat extends DX_LMS_M_Controller
{
    /**
     * Menampilkan Halaman Riwayat Belajar.
     *
     * Mengambil daftar pelatihan dengan status penyelesaian 100% (selesai)
     * dari basis data siswa, dan menampilkan antarmuka riwayat lengkap.
     *
     * @return void
     */
    public function index()
    {
        startAppSession();

        /** Mengambil daftar kursus yang telah diselesaikan beserta statistik dari basis data. */
        $completedCourses = DX_LMS_M_Student_Data::getCompletedCourses();
        $stats = DX_LMS_M_Student_Data::getStats();
        $allCourses = DX_LMS_M_Student_Data::getCourses();

        $progressCourses = array_values(
            array_filter($allCourses, function ($c) {
                return ($c['status'] ?? '') === 'sedang_dipelajari';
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

        $quickResumeCourse = $progressCourses[0] ?? ($allCourses[0] ?? null);
        $quickResumeCoursePublicId = $quickResumeCourse
            ? publicCourseId((string) ($quickResumeCourse['id'] ?? ''))
            : '';

        $data = [
            'active_tab' => 'riwayat',
            'completedCourses' => $completedCourses,
            'stats' => $stats,
            'quickResumeCourse' => $quickResumeCourse,
            'quickResumeCoursePublicId' => $quickResumeCoursePublicId,
        ];

        $this->view('DX_LMS_T_Student_Riwayat', $data);
    }
}
