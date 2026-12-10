<?php
/**
 * Kumpulan Fungsi Bantuan Global (Global Helper Functions).
 *
 * Berisi pustaka fungsi-fungsi yang dapat dipanggil dari mana saja
 * (Views, Controllers, atau Models) untuk mempermudah pemformatan data,
 * pengaturan waktu, antarmuka pengguna, dan penanganan logika umum.
 */

/**
 * Mendapatkan Sapaan Waktu.
 *
 * Menghasilkan kalimat sapaan ("Selamat pagi", "Selamat siang", dsb.)
 * berdasarkan jam pada peladen saat ini.
 *
 * @return string Teks sapaan.
 */
function getGreeting(): string
{
    $hour = (int) date('H');
    if ($hour >= 5 && $hour < 12) {
        return 'Selamat pagi';
    } elseif ($hour >= 12 && $hour < 15) {
        return 'Selamat siang';
    } elseif ($hour >= 15 && $hour < 18) {
        return 'Selamat sore';
    } else {
        return 'Selamat malam';
    }
}

/**
 * Memformat Waktu Relatif (Time Ago Format).
 *
 * Menerjemahkan rekam waktu absolut (timestamp) menjadi format waktu relatif
 * yang lebih ramah bagi pengguna ("Baru saja", "2 jam yang lalu", dsb.).
 *
 * @param string $datetime String waktu aktual yang valid (misalnya: 'YYYY-MM-DD HH:MM:SS').
 * @return string Teks representasi waktu relatif dalam bahasa Indonesia.
 */
function timeAgo(string $datetime): string
{
    $now = new DateTime();
    $past = new DateTime($datetime);
    $diff = $now->diff($past);

    if ($diff->y > 0) {
        return $diff->y . ' tahun yang lalu';
    }
    if ($diff->m > 0) {
        return $diff->m . ' bulan yang lalu';
    }
    if ($diff->d > 0) {
        if ($diff->d === 1) {
            return 'Kemarin';
        }
        return $diff->d . ' hari yang lalu';
    }
    if ($diff->h > 0) {
        return $diff->h . ' jam yang lalu';
    }
    if ($diff->i > 0) {
        return $diff->i . ' menit yang lalu';
    }
    return 'Baru saja';
}

/**
 * Memformat Tanggal Berbahasa Indonesia.
 *
 * Mengubah format tanggal dasar menjadi penulisan bahasa Indonesia baku
 * lengkap dengan nama bulan tekstual (contoh: "17 Agustus 1945").
 *
 * @param string $date String tanggal aktual.
 * @return string Tanggal yang telah terformat dalam tata bahasa Indonesia.
 */
function formatDateID(string $date): string
{
    $months = [
        1 => 'Januari',
        2 => 'Februari',
        3 => 'Maret',
        4 => 'April',
        5 => 'Mei',
        6 => 'Juni',
        7 => 'Juli',
        8 => 'Agustus',
        9 => 'September',
        10 => 'Oktober',
        11 => 'November',
        12 => 'Desember',
    ];

    $dt = new DateTime($date);
    $day = $dt->format('j');
    $month = $months[(int) $dt->format('n')];
    $year = $dt->format('Y');

    return "$day $month $year";
}

/**
 * Menyaring Data Masukan Pengguna (Sanitize HTML Output).
 *
 * Melindungi dari serangan Cross-Site Scripting (XSS) dengan mengubah karakter-karakter
 * khusus ke dalam entitas HTML yang aman untuk dicetak di tampilan web.
 *
 * @param string $str String atau teks mentah yang akan diproses.
 * @return string Teks yang telah dibersihkan.
 */
function e(string $str): string
{
    return htmlspecialchars($str, ENT_QUOTES, 'UTF-8');
}

/**
 * Menghitung Persentase Perkembangan (Calculate Progress Percentage).
 *
 * Menerima jumlah bagian yang telah rampung dan total keseluruhannya,
 * lalu mengkalkulasikan nilai bulat persentase progres (0 - 100).
 *
 * @param int $completed Angka kuantitatif target yang diselesaikan.
 * @param int $total Total nilai dari seluruh target.
 * @return int Nilai numerik bulat maksimal hingga 100%.
 */
function calcProgress(int $completed, int $total): int
{
    if ($total <= 0) {
        return 0;
    }
    return min(100, (int) round(($completed / $total) * 100));
}

/**
 * Mengambil Kelas Warna Lencana (Badge Color Class).
 *
 * Memetakan string status menjadi format CSS/kelas HTML untuk memberikan label visual
 * berwarna pada komponen lencana (badge) di antarmuka.
 *
 * @param string $status Teks yang menggambarkan status aktivitas/sistem.
 * @return string String kelas nama CSS yang sesuai standar komponen LMS.
 */
function getStatusBadgeClass(string $status): string
{
    return match (strtolower($status)) {
        'selesai', 'completed' => 'dls-badge-success',
        'aktif', 'active', 'tersedia', 'available' => 'dls-badge-secondary',
        'terkunci', 'locked' => 'dls-badge-surface',
        'gagal', 'failed' => 'dls-badge-primary',
        default => 'dls-badge-surface',
    };
}

/**
 * Mendapatkan Properti Ikon Notifikasi (Notification Icon Properties).
 *
 * Mencocokkan tipe pemberitahuan untuk menetapkan ikon Material Symbols
 * beserta gaya pewarnaan (kelas CSS) khusus bagi notifikasi terkait.
 *
 * @param string $type Jenis data/tipe dari notifikasi (misalnya: 'materi', 'quiz').
 * @return array Larik konfigurasi yang berisi: [nama_ikon, kelas_latar, kelas_teks].
 */
function getNotifIcon(string $type): array
{
    return match ($type) {
        'materi' => ['menu_book', 'bg-secondary-container-light', 'text-secondary'],
        'course' => ['school', 'bg-tertiary-container-light', 'text-tertiary'],
        'quiz' => ['assignment_turned_in', 'bg-primary-container-light', 'text-primary'],
        'video' => ['play_circle', 'bg-secondary-container-light', 'text-secondary'],
        default => ['notifications', 'bg-surface-container', 'text-on-surface-variant'],
    };
}

/**
 * Merender pill status badge yang konsisten di seluruh portal Student.
 */
function renderStatusBadge(string $status, ?string $label = null, bool $dot = false, string $extraClass = ''): string
{
    $key = strtolower(preg_replace('/[\s-]+/', '_', trim($status)) ?? 'neutral');
    $chipClass = match ($key) {
        'not_created', 'belum_dibuat', 'belum_ada', 'not_started', 'belum_mulai', 'unassigned', 'empty', 'none' => 'fd-chip-not-created',
        'active', 'aktif', 'open', 'terbuka', 'published', 'terbit', 'completed', 'selesai', 'lulus', 'passed', 'success', 'berhasil', 'sent', 'terkirim', 'visible' => 'fd-chip-success',
        'pending', 'pending_admin', 'waiting', 'menunggu', 'warning', 'under_review', 'retry', 'scheduled', 'terjadwal' => 'fd-chip-warning',
        'in_review', 'pending_review', 'in_progress', 'processing', 'running', 'berjalan', 'info', 'teacher', 'document' => 'fd-chip-info',
        'approved', 'disetujui', 'reviewer', 'integrated' => 'fd-chip-purple',
        'rejected', 'ditolak', 'failed', 'gagal', 'remedial', 'locked', 'terkunci', 'error', 'danger', 'important', 'penting', 'wajib' => 'fd-chip-error',
        default => 'fd-chip-neutral',
    };
    $defaultLabels = [
        'not_created' => 'Belum dibuat',
        'belum_dibuat' => 'Belum dibuat',
        'not_started' => 'Belum dimulai',
        'active' => 'Aktif',
        'aktif' => 'Aktif',
        'inactive' => 'Nonaktif',
        'nonaktif' => 'Nonaktif',
        'pending' => 'Menunggu',
        'in_progress' => 'Berlangsung',
        'completed' => 'Selesai',
        'lulus' => 'Lulus',
        'passed' => 'Lulus',
        'remedial' => 'Remedial',
        'rejected' => 'Ditolak',
        'locked' => 'Terkunci',
        'draft' => 'Draf',
    ];
    $text = $label ?? ($defaultLabels[$key] ?? $status);
    $dotHtml = $dot ? '<span class="fd-chip-dot" aria-hidden="true"></span>' : '';
    $classes = trim('fd-chip ' . $chipClass . ' ' . $extraClass);
    return '<span class="' . e($classes) . '">' . $dotHtml . '<span>' . e($text) . '</span></span>';
}

/**
 * Merender halaman error standar (401, 403, 404, 419, 429, 500, 503).
 */
function renderStudentErrorPage(int $statusCode = 404, string $title = '', string $message = ''): void
{
    http_response_code($statusCode);
    $error_code = $statusCode;
    $error_title = $title;
    $error_message = $message;
    $viewFile = APP_ROOT . '/Views/Errors/DX_LMS_M_Error_Page.php';
    if (file_exists($viewFile)) {
        include $viewFile;
    } else {
        echo htmlspecialchars((string) $statusCode, ENT_QUOTES, 'UTF-8') . ' — Terjadi Kesalahan';
    }
    exit;
}
