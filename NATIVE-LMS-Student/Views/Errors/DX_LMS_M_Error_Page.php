<?php

/**
 * Halaman Error Terpadu (Laravel-style) — DENSO LMS.
 * Mendukung kode status: 400, 401, 403, 404, 413, 419, 429, 500, 503.
 */

// Renders the HTTP error page view.
function dlsRenderViewDxLmsMErrorPage(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $statusCode = (int) ($error_code ?? 404);
    $errorTuples = [
        401 => ['Tidak Terautentikasi', 'Sesi Anda belum aktif atau telah berakhir. Silakan masuk kembali untuk melanjutkan.'],
        403 => ['Akses Ditolak', 'Anda tidak memiliki izin untuk mengakses halaman atau melakukan tindakan ini.'],
        400 => ['Permintaan Tidak Valid', 'Format permintaan tidak valid atau tidak dapat dibaca. Periksa kembali input Anda.'],
        413 => ['Request Terlalu Besar', 'Ukuran data yang dikirim melebihi batas server. Kurangi ukuran lalu coba lagi.'],
        404 => ['Halaman Tidak Ditemukan', 'Halaman yang Anda cari tidak tersedia, telah dipindahkan, atau alamat URL tidak valid.'],
        419 => ['Sesi Halaman Kedaluwarsa', 'Token keamanan formulir telah kedaluwarsa. Muat ulang halaman lalu coba kembali.'],
        429 => ['Terlalu Banyak Permintaan', 'Anda mengirim terlalu banyak permintaan dalam waktu singkat. Silakan tunggu beberapa saat.'],
        500 => ['Kesalahan Server Internal', 'Terjadi gangguan pada server saat memproses permintaan Anda. Tim kami sedang menanganinya.'],
        503 => ['Layanan Sedang Tidak Tersedia', 'Server sedang dalam pemeliharaan atau kelebihan beban. Silakan coba beberapa saat lagi.'],
    ];
    [$metaTitle, $metaMessage] = $errorTuples[$statusCode] ?? ['Terjadi Kesalahan', 'Permintaan Anda tidak dapat diproses saat ini.'];
    $rawTitle = trim((string) ($error_title ?? ''));
    $rawMessage = trim((string) ($error_message ?? ''));
    $displayTitle = $rawTitle !== '' ? $rawTitle : $metaTitle;
    $displayMessage = $rawMessage !== '' ? $rawMessage : $metaMessage;
    $translatedTitle = class_exists('Lang') ? Lang::get($displayTitle) : $displayTitle;
    $isAuthed = !empty($_SESSION['user']);
    $homeHref = $isAuthed ? '?route=/student/courses' : '?route=/login';
    $homeLabel = $isAuthed ? 'Ke My Course' : 'Ke Halaman Login';
    $langCode = class_exists('Lang') ? Lang::locale() : 'id';
    $titleOut = class_exists('Lang') ? Lang::get($displayTitle) : $displayTitle;
    $msgOut = class_exists('Lang') ? Lang::get($displayMessage) : $displayMessage;
    $backOut = class_exists('Lang') ? Lang::get('Kembali') : 'Kembali';
    $homeOut = class_exists('Lang') ? Lang::get($homeLabel) : $homeLabel;
    ?>
<!DOCTYPE html>
<html lang="<?= $langCode ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex, nofollow">
    <title><?= htmlspecialchars((string) $statusCode, ENT_QUOTES, 'UTF-8') ?> - <?= htmlspecialchars($translatedTitle, ENT_QUOTES, 'UTF-8') ?> | DENSO LMS</title>
    <link rel="icon" type="image/png" href="assets/img/icon/denso-vector-logo.png">
    <link rel="stylesheet" href="assets/css/DX_LMS_M_Tailwind_Output.css">
    <?php if (class_exists('Lang') && Lang::locale() === 'en') :
        $i18nVer = (int) @filemtime(__DIR__ . '/../../public/assets/js/dls-i18n.js'); ?>
    <script>window.DLS_I18N={locale:"en",dict:<?= json_encode(Lang::all('en'), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?>};</script>
    <script src="assets/js/dls-i18n.js?v=<?= $i18nVer ?>" defer></script>
    <?php endif; ?>
    <script>
        (function () {
            try {
                if (localStorage.getItem('dls_theme_light_init') !== '1') {
                    localStorage.setItem('dls_theme_light_init', '1');
                    localStorage.setItem('dls_theme', 'light');
                    localStorage.setItem('theme', 'light');
                    localStorage.removeItem('dls_theme_explicit');
                }
                var isExplicit = localStorage.getItem('dls_theme_explicit') === '1';
                var saved = localStorage.getItem('dls_theme') || localStorage.getItem('theme');
                var isDark = isExplicit && saved === 'dark';
                document.documentElement.classList.toggle('dark', isDark);
                document.documentElement.classList.toggle('light', !isDark);
                document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
                document.documentElement.setAttribute('data-swal2-theme', isDark ? 'dark' : 'light');
                document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
            } catch (e) {}
        })();
    </script>
</head>
<body class="min-h-screen bg-[#f8f7f5] dark:bg-[#121212] text-[#25292e] dark:text-slate-100 font-sans antialiased flex items-center justify-center p-6">
    <div class="fixed top-4 right-4 z-50">
        <?= class_exists('Lang') ? Lang::switcherHtml() : '' ?>
    </div>
    <main class="w-full max-w-lg rounded-2xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-8 sm:p-10 shadow-sm text-center">
        <div class="mb-6 flex justify-center">
            <img src="assets/img/icon/denso-vector-logo.png" alt="Logo DENSO" class="h-10 w-auto object-contain dark:hidden">
            <img src="assets/img/icon/denso-vector-logo-dark.png" alt="Logo DENSO" class="hidden h-10 w-auto object-contain dark:block">
        </div>

        <div class="mx-auto mb-4 inline-flex items-center gap-3 rounded-full border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-4 py-1.5 text-[#d71920] dark:text-red-400">
            <span class="font-mono text-sm font-bold tracking-widest">ERROR <?= htmlspecialchars((string) $statusCode, ENT_QUOTES, 'UTF-8') ?></span>
        </div>

        <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            <?= htmlspecialchars($titleOut, ENT_QUOTES, 'UTF-8') ?>
        </h1>

        <p class="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            <?= htmlspecialchars($msgOut, ENT_QUOTES, 'UTF-8') ?>
        </p>

        <div class="mt-8 flex flex-col-reverse sm:flex-row items-center justify-center gap-3">
            <button
                type="button"
                onclick="if (window.history.length > 1) { window.history.back(); } else { window.location.assign('<?= htmlspecialchars($homeHref, ENT_QUOTES, 'UTF-8') ?>'); }"
                class="w-full sm:w-auto inline-flex h-10 items-center justify-center rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-5 text-sm font-semibold text-slate-700 dark:text-slate-200 transition hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
                <?= htmlspecialchars($backOut, ENT_QUOTES, 'UTF-8') ?>
            </button>
            <a
                href="<?= htmlspecialchars($homeHref, ENT_QUOTES, 'UTF-8') ?>"
                class="w-full sm:w-auto inline-flex h-10 items-center justify-center rounded-full bg-[#d71920] hover:bg-[#b9141b] px-6 text-sm font-semibold text-white transition"
            >
                <?= htmlspecialchars($homeOut, ENT_QUOTES, 'UTF-8') ?>
            </a>
        </div>

        <p class="mt-8 border-t border-slate-100 dark:border-slate-800 pt-4 text-xs text-slate-400">
            DENSO Learning Management System · Kode Status HTTP <?= htmlspecialchars((string) $statusCode, ENT_QUOTES, 'UTF-8') ?>
        </p>
    </main>
</body>
</html>
    <?php
}
