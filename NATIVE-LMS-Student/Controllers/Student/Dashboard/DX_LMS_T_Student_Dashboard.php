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

        header('Location: ?route=/student/courses', true, 302);
        exit();
    }
}
