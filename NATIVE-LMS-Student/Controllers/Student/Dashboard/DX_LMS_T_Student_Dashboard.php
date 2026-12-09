<?php
/**
 * Kelas Pengontrol Dasbor Siswa (Student Dashboard Controller).
 *
 * Berperan sebagai pusat informasi utama (Beranda) setelah siswa berhasil masuk (login).
 * Menyajikan statistik belajar ringkas serta daftar pelatihan yang sedang aktif dipelajari.
 */
class DX_LMS_T_Student_Dashboard extends DX_LMS_M_Controller
{
    /**
     * Menampilkan Halaman Beranda (Dashboard).
     *
     * Mengambil matriks statistik pembelajaran siswa dan daftar pelatihan
     * berstatus aktif (sedang dipelajari) dari basis data utama, lalu merendernya
     * ke antarmuka beranda siswa. Memvalidasi bahwa pengguna yang mengakses memiliki peran 'student'.
     *
     * @return void Merender tampilan dasbor siswa atau mengalihkan ke login jika sesi tidak valid.
     */
    public function index()
    {
        startAppSession();
        if (!isset($_SESSION['user']) || ($_SESSION['user']['role'] ?? '') !== 'student') {
            header('Location: ?route=/login');
            exit();
        }

        if (!empty($_SESSION['student_id'])) {
            $profile = DX_LMS_M_Student_Data::getEmployeeProfile();
            if (
                trim((string) ($profile['fullname'] ?? '')) === '' ||
                trim((string) ($profile['email'] ?? '')) === '' ||
                trim((string) ($profile['department'] ?? '')) === '' ||
                trim((string) ($profile['position'] ?? '')) === ''
            ) {
                header('Location: ?route=/student/profil/detail&complete_profile=1', true, 303);
                exit();
            }
        }

        /** Mengambil data dari basis data terpusat (Single Source of Truth). */
        $stats = DX_LMS_M_Student_Data::getStats();
        $allCourses = DX_LMS_M_Student_Data::getCourses();

        /** Memfilter tampilan untuk hanya menampilkan kursus yang sedang aktif atau sedang dipelajari. */
        $progressCourses = array_values(
            array_filter($allCourses, function ($c) {
                return $c['status'] === 'sedang_dipelajari';
            }),
        );

        /** Mengurutkan daftar kursus berdasarkan waktu akses terakhir secara menurun (descending). */
        usort($progressCourses, function ($a, $b) {
            $timeA = $a['last_accessed'] ? strtotime($a['last_accessed']) : 0;
            $timeB = $b['last_accessed'] ? strtotime($b['last_accessed']) : 0;

            /** Memprioritaskan kursus dengan kemajuan belajar jika waktu akses terakhir sama. */
            if ($timeA === $timeB) {
                return $b['progress'] <=> $a['progress'];
            }

            return $timeB <=> $timeA;
        });

        $data = [
            'active_tab' => 'beranda',
            'base_path' => '',
            'stats' => $stats,
            'courses' => $progressCourses,
        ];

        $this->view('DX_LMS_T_Student_Dashboard', $data);
    }
}
