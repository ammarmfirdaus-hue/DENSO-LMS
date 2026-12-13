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

        /** Mengambil seluruh kursus terlebih dahulu agar status penyelesaian 100% tersinkron sebelum menghitung statistik & riwayat. */
        $allCourses = DX_LMS_M_Student_Data::getCourses();
        $completedCourses = DX_LMS_M_Student_Data::getCompletedCourses();
        $stats = DX_LMS_M_Student_Data::getStats();
        $stats['completed_count'] = count($completedCourses);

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
            'stats' => $stats,
            'quickResumeCourse' => $quickResumeCourse,
            'quickResumeCoursePublicId' => $quickResumeCoursePublicId,
        ];

        $this->view('DX_LMS_T_Student_Riwayat', $data);
    }
}
