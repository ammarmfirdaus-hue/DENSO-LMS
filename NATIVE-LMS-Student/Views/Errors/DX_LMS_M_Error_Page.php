<?php
/**
 * Halaman Error Terpadu (Laravel-style) — DENSO LMS.
 * Mendukung kode status: 401, 403, 404, 419, 429, 500, 503.
 */
$statusCode = (int) ($error_code ?? 404);
$errorCatalog = [
    401 => [
        'title' => 'Tidak Terautentikasi',
        'message' => 'Sesi Anda belum aktif atau telah berakhir. Silakan masuk kembali untuk melanjutkan.',
        'icon' => 'lock_person',
    ],
    403 => [
        'title' => 'Akses Ditolak',
        'message' => 'Anda tidak memiliki izin untuk mengakses halaman atau melakukan tindakan ini.',
        'icon' => 'gpp_bad',
    ],
    404 => [
        'title' => 'Halaman Tidak Ditemukan',
        'message' => 'Halaman yang Anda cari tidak tersedia, telah dipindahkan, atau alamat URL tidak valid.',
        'icon' => 'search_off',
    ],
    419 => [
        'title' => 'Sesi Halaman Kedaluwarsa',
        'message' => 'Token keamanan formulir telah kedaluwarsa. Muat ulang halaman lalu coba kembali.',
        'icon' => 'timer_off',
    ],
    429 => [
        'title' => 'Terlalu Banyak Permintaan',
        'message' => 'Anda mengirim terlalu banyak permintaan dalam waktu singkat. Silakan tunggu beberapa saat.',
        'icon' => 'speed',
    ],
    500 => [
        'title' => 'Kesalahan Server Internal',
        'message' => 'Terjadi gangguan pada server saat memproses permintaan Anda. Tim kami sedang menanganinya.',
        'icon' => 'dns',
    ],
    503 => [
        'title' => 'Layanan Sedang Tidak Tersedia',
        'message' => 'Server sedang dalam pemeliharaan atau kelebihan beban. Silakan coba beberapa saat lagi.',
        'icon' => 'cloud_off',
    ],
];
$meta = $errorCatalog[$statusCode] ?? [
    'title' => 'Terjadi Kesalahan',
    'message' => 'Permintaan Anda tidak dapat diproses saat ini.',
    'icon' => 'error_outline',
];
$displayTitle = trim((string) ($error_title ?? '')) !== '' ? (string) $error_title : $meta['title'];
$displayMessage = trim((string) ($error_message ?? '')) !== '' ? (string) $error_message : $meta['message'];
$displayIcon = $meta['icon'];
$homeHref = !empty($_SESSION['user']) ? '?route=/student/courses' : '?route=/login';
$homeLabel = !empty($_SESSION['user']) ? 'Ke My Course' : 'Ke Halaman Login';
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= htmlspecialchars((string) $statusCode, ENT_QUOTES, 'UTF-8') ?> - <?= htmlspecialchars($displayTitle, ENT_QUOTES, 'UTF-8') ?> | DENSO LMS</title>
    <link rel="icon" type="image/png" href="assets/img/icon/denso-vector-logo.png">
    <link rel="stylesheet" href="assets/css/DX_LMS_M_Tailwind_Output.css">
    <script>
        (function () {
            try {
                var isExplicit = localStorage.getItem('dls_theme_explicit') === '1';
                var saved = localStorage.getItem('dls_theme') || localStorage.getItem('theme');
                if (isExplicit && saved === 'dark') {
                    document.documentElement.classList.add('dark');
                }
            } catch (e) {}
        })();
    </script>
</head>
<body class="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans antialiased flex items-center justify-center p-6">
    <main class="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-10 shadow-sm text-center">
        <div class="mb-6 flex justify-center">
            <img src="assets/img/icon/denso-vector-logo.png" alt="Logo DENSO" class="h-10 w-auto object-contain dark:hidden">
            <img src="assets/img/icon/denso-vector-logo-dark.png" alt="Logo DENSO" class="hidden h-10 w-auto object-contain dark:block">
        </div>

        <div class="mx-auto mb-4 inline-flex items-center gap-3 rounded-full border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-4 py-1.5 text-[#DC2626] dark:text-red-400">
            <span class="font-mono text-sm font-bold tracking-widest">ERROR <?= htmlspecialchars((string) $statusCode, ENT_QUOTES, 'UTF-8') ?></span>
        </div>

        <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            <?= htmlspecialchars($displayTitle, ENT_QUOTES, 'UTF-8') ?>
        </h1>

        <p class="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            <?= htmlspecialchars($displayMessage, ENT_QUOTES, 'UTF-8') ?>
        </p>

        <div class="mt-8 flex flex-col-reverse sm:flex-row items-center justify-center gap-3">
            <button
                type="button"
                onclick="if (window.history.length > 1) { window.history.back(); } else { window.location.assign('<?= htmlspecialchars($homeHref, ENT_QUOTES, 'UTF-8') ?>'); }"
                class="w-full sm:w-auto inline-flex h-10 items-center justify-center rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-5 text-sm font-semibold text-slate-700 dark:text-slate-200 transition hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
                Kembali
            </button>
            <a
                href="<?= htmlspecialchars($homeHref, ENT_QUOTES, 'UTF-8') ?>"
                class="w-full sm:w-auto inline-flex h-10 items-center justify-center rounded-full bg-[#DC2626] hover:bg-[#B91C1C] px-6 text-sm font-semibold text-white transition"
            >
                <?= htmlspecialchars($homeLabel, ENT_QUOTES, 'UTF-8') ?>
            </a>
        </div>

        <p class="mt-8 border-t border-slate-100 dark:border-slate-800 pt-4 text-xs text-slate-400">
            DENSO Learning Management System · Kode Status HTTP <?= htmlspecialchars((string) $statusCode, ENT_QUOTES, 'UTF-8') ?>
        </p>
    </main>
</body>
</html>

