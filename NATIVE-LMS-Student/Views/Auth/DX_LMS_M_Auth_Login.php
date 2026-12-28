<?php

/**
 * Halaman Masuk LMS (LMS Login Page).
 * Ref: login_screen_clean_header
 */

// Builds the optional SweetAlert modal JSON payload from login query flags.
function dlsLoginAuthModalPayload(): ?array
{
    if (isset($_GET['logged_out'])) {
        return [
            'type' => 'success',
            'title' => 'Anda Berhasil Logout',
            'text' => 'Sesi pembelajaran Anda telah diakhiri dengan aman. Silakan masuk kembali kapan saja.',
            'confirmText' => 'Oke, Mengerti',
            'footer' => 'Terima kasih telah belajar di DENSO Learning Portal',
        ];
    }
    if (!isset($_GET['error']) || !is_string($_GET['error']) || trim($_GET['error']) === '') {
        return null;
    }
    $errorMap = [
        '1' => [
            'type' => 'error',
            'title' => 'NPK atau Kata Sandi Salah',
            'text' => 'Kombinasi NPK/email dan kata sandi tidak cocok. Periksa kembali penulisan huruf besar/kecil Anda.',
            'confirmText' => 'Coba Lagi',
            'footer' => 'Pastikan Caps Lock tidak aktif sebelum mengetik kata sandi',
        ],
        'invalid' => [
            'type' => 'warning',
            'title' => 'Data Login Belum Lengkap',
            'text' => 'Harap isi kolom NPK/email dan kata sandi dengan format yang benar.',
            'confirmText' => 'Perbaiki Input',
        ],
        'rate' => [
            'type' => 'warning',
            'title' => 'Terlalu Banyak Percobaan Masuk',
            'text' => 'Demi keamanan akun, akses login dibatasi sementara selama 15 menit setelah beberapa kali percobaan gagal.',
            'confirmText' => 'Saya Mengerti',
            'footer' => 'Silakan tunggu 15 menit atau hubungi Admin LMS',
        ],
        'sso' => [
            'type' => 'error',
            'title' => 'Layanan Autentikasi Sibuk',
            'text' => 'Layanan masuk tunggal (SSO) sedang tidak dapat dihubungi. Mohon coba beberapa saat lagi.',
            'confirmText' => 'Tutup',
        ],
        'timeout' => [
            'type' => 'info',
            'title' => 'Sesi Berakhir Otomatis',
            'text' => 'Sesi Anda telah berakhir karena tidak ada aktivitas. Silakan masuk kembali untuk melanjutkan belajar.',
            'confirmText' => 'Masuk Kembali',
        ],
        'unauthorized' => [
            'type' => 'info',
            'title' => 'Perlu Masuk Terlebih Dahulu',
            'text' => 'Silakan masuk menggunakan akun siswa Anda untuk mengakses halaman tersebut.',
            'confirmText' => 'Baik',
        ],
    ];
    return $errorMap[trim($_GET['error'])] ?? null;
}

// Resolves inline error banner metadata for the login form.
function dlsLoginInlineAlert(): ?array
{
    $code = isset($_GET['error']) && is_string($_GET['error']) ? trim($_GET['error']) : '';
    $errorRedCls = 'bg-[#FEE2E2] dark:bg-red-950/40 text-[#EF4444] dark:text-red-400 border border-red-200 dark:border-red-900/50';
    $warnAmberCls = 'bg-[#FEF3C7] dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300 border border-amber-200 dark:border-amber-900/50';
    $infoSkyCls = 'bg-[#E0F2FE] dark:bg-sky-950/40 text-[#0369A1] dark:text-sky-300 border border-sky-200 dark:border-sky-900/50';
    $map = [
        '1' => ['class' => $errorRedCls, 'icon' => 'error', 'message' => 'NPK/email atau password salah.'],
        'invalid' => ['class' => $warnAmberCls, 'icon' => 'warning', 'message' => 'Harap isi kolom NPK/email dan kata sandi dengan format yang benar.'],
        'rate' => ['class' => $warnAmberCls, 'icon' => 'warning', 'message' => 'Terlalu banyak percobaan masuk. Silakan tunggu 15 menit.'],
        'sso' => ['class' => $errorRedCls, 'icon' => 'error', 'message' => 'Layanan masuk tunggal tidak tersedia. Coba lagi beberapa saat.'],
        'timeout' => ['class' => $infoSkyCls, 'icon' => 'info', 'message' => 'Sesi Anda telah berakhir karena tidak ada aktivitas. Silakan masuk kembali.'],
        'unauthorized' => ['class' => $infoSkyCls, 'icon' => 'info', 'message' => 'Silakan masuk menggunakan akun siswa Anda untuk melanjutkan.'],
    ];
    return $map[$code] ?? null;
}

// Renders the left branding showcase panel for desktop login.
function dlsRenderLoginBrandingPanel(string $basePath): void
{
    ?>
        <div class="hidden lg:flex flex-col w-full lg:flex-1 bg-[#0b0e14] relative overflow-hidden min-h-[600px] lg:min-h-[100dvh]">
            <img src="<?= e($basePath) ?>assets/img/login/DX_LMS_M_Login.webp" alt="" aria-hidden="true" width="1280" height="960" loading="lazy" decoding="async" class="absolute inset-0 h-full w-full object-cover object-left z-0 opacity-100">
            <div class="absolute inset-0 bg-linear-to-t from-[#0b0e14]/95 from-[20%] via-[#0b0e14]/70 to-[#0b0e14]/10 z-10"></div>

            <div class="relative z-20 flex flex-col justify-end h-full p-8 md:p-12 lg:p-16 lg:px-20 w-full max-w-2xl mx-auto lg:mx-0 lg:ml-auto xl:ml-0 pb-10 lg:pb-12">
                <div class="mt-auto mb-6">
                    <div class="flex items-center gap-4 mb-6">
                        <img src="<?= e($basePath) ?>assets/img/icon/denso-vector-logo-dark.png" alt="Logo DENSO" width="64" height="64" class="size-16 shrink-0 object-contain">
                        <p class="font-sans text-2xl lg:text-[28px] font-bold text-white tracking-tight leading-tight">
                            Learning Management System
                        </p>
                    </div>

                    <p class="text-[14px] lg:text-[15px] text-gray-200 leading-relaxed max-w-[460px] text-justify mb-10">
                        Platform pembelajaran digital terintegrasi untuk meningkatkan kompetensi, produktivitas, dan standar kualitas operasional secara berkelanjutan.
                    </p>

                    <div class="flex flex-row items-stretch max-w-[460px] gap-0 divide-x divide-white/20">
                        <div class="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left pr-4">
                            <span class="material-symbols-outlined text-[#d71920] text-[28px] mb-2 drop-shadow-md" style="font-size:28px;" aria-hidden="true">menu_book</span>
                            <span class="text-[11px] lg:text-[12px] font-semibold text-white/90">Learning<br>Path</span>
                        </div>
                        <div class="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left px-4">
                            <span class="material-symbols-outlined text-[#d71920] text-[28px] mb-2 drop-shadow-md" style="font-size:28px;" aria-hidden="true">assignment_turned_in</span>
                            <span class="text-[11px] lg:text-[12px] font-semibold text-white/90">Assessment</span>
                        </div>
                        <div class="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left px-4">
                            <span class="material-symbols-outlined text-[#d71920] text-[28px] mb-2 drop-shadow-md" style="font-size:28px;" aria-hidden="true">insights</span>
                            <span class="text-[11px] lg:text-[12px] font-semibold text-white/90">Progress<br>Tracking</span>
                        </div>
                        <div class="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left pl-4">
                            <span class="material-symbols-outlined text-[#d71920] text-[28px] mb-2 drop-shadow-md" style="font-size:28px;" aria-hidden="true">workspace_premium</span>
                            <span class="text-[11px] lg:text-[12px] font-semibold text-white/90">Certification</span>
                        </div>
                    </div>
                </div>

                <div>
                    <div class="w-12 h-[1px] bg-white/30 mb-4"></div>
                    <p class="text-[11px] lg:text-xs text-gray-300 font-medium">© Learning Management System</p>
                </div>
            </div>
        </div>
    <?php
}

// Renders the right-hand Student login form panel.
function dlsRenderLoginFormPanel(string $basePath, string $csrfToken, ?array $inlineAlert): void
{
    $inputCls = 'w-full h-[46px] pl-11 rounded-[12px] border border-slate-300 dark:border-slate-700 '
        . 'bg-white dark:bg-slate-900 text-[14px] text-slate-900 dark:text-slate-100 '
        . 'placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-[0_1px_3px_rgba(0,0,0,0.08)] '
        . 'outline-none focus:border-[#d71920] focus:ring-2 focus:ring-[#d71920]/20 transition';
    ?>
        <div class="dls-login-right-panel relative overflow-hidden flex-1 w-full flex flex-col justify-center items-center px-4 py-10 sm:px-8 lg:p-8 bg-[#0b0e14] lg:bg-white lg:dark:bg-slate-950 transition-colors">
            <img src="<?= e($basePath) ?>assets/img/login/DX_LMS_M_Login_Mobile.webp" alt="" aria-hidden="true" width="540" height="405" fetchpriority="high" decoding="async" class="lg:hidden absolute inset-0 h-full w-full object-cover object-center z-0">
            <div class="lg:hidden absolute inset-0 bg-linear-to-b from-[#0b0e14]/75 via-[#0b0e14]/80 to-[#0b0e14]/90 z-10"></div>

            <div class="dls-login-card relative z-20 w-full max-w-md flex flex-col items-center rounded-2xl bg-white/80 dark:bg-slate-950/78 backdrop-blur-md shadow-2xl border border-white/40 dark:border-slate-700/60 px-6 py-8 sm:px-8 sm:py-9 lg:max-w-none lg:rounded-none lg:bg-transparent lg:dark:bg-transparent lg:backdrop-blur-none lg:shadow-none lg:border-0 lg:p-0">
                <div class="text-center mb-8">
                    <img src="<?= e($basePath) ?>assets/img/icon/denso-vector-logo.png" alt="Logo DENSO" width="80" height="80" class="mx-auto mb-3 size-20 object-contain dark:hidden">
                    <img src="<?= e($basePath) ?>assets/img/icon/denso-vector-logo-dark.png" alt="Logo DENSO" width="80" height="80" class="mx-auto mb-3 hidden size-20 object-contain dark:block">
                    <div class="font-sans text-[11px] font-medium text-slate-500 dark:text-slate-400 tracking-[0.15em] mt-1">
                        LEARNING MANAGEMENT SYSTEM
                    </div>
                </div>

                <div class="text-center mb-8 w-full max-w-md">
                    <h1 class="font-sans text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Selamat datang!</h1>
                    <p class="text-[14px] text-slate-600 dark:text-slate-400 mt-1">Gunakan NPK atau email dan kata sandi akun DENSO Anda</p>
                </div>

                <form class="w-full max-w-sm space-y-4" method="POST" action="?route=/auth/process" id="loginForm">
                    <input type="hidden" name="_csrf" value="<?= e($csrfToken) ?>">
                    <?php if ($inlineAlert !== null) : ?>
                    <div class="flex items-center gap-[12px] rounded-[12px] p-[12px] <?= $inlineAlert['class'] ?>">
                        <span class="material-symbols-outlined shrink-0 text-[20px]" style="font-size:20px;"><?= $inlineAlert['icon'] ?></span>
                        <span class="text-[13px] font-medium leading-[18px]"><?= e($inlineAlert['message']) ?></span>
                    </div>
                    <?php endif; ?>

                    <div class="w-full">
                        <label for="inputNpk" class="block text-[13px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">NPK atau Email</label>
                        <div class="relative w-full">
                            <span class="dls-login-input-icon material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 text-[20px]" style="font-size:20px;" aria-hidden="true">person</span>
                            <input type="text" class="<?= $inputCls ?> pr-4" name="npk" id="inputNpk" placeholder="Contoh: 123456 atau nama@denso.co.id" value="<?= e((string) ($_POST['npk'] ?? '')) ?>" autocomplete="username" required>
                        </div>
                    </div>

                    <div class="w-full">
                        <label for="inputPassword" class="block text-[13px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Kata Sandi</label>
                        <div class="relative w-full">
                            <span class="dls-login-input-icon material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 text-[20px]" style="font-size:20px;" aria-hidden="true">lock</span>
                            <input type="password" class="<?= $inputCls ?> pr-12" name="password" id="inputPassword" placeholder="Masukkan kata sandi" value="" autocomplete="current-password" required>
                            <button type="button" data-dls-action-ignore="true" class="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex size-8 items-center justify-center text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer" id="togglePassword" aria-label="Tampilkan password" aria-pressed="false">
                                <span class="material-symbols-outlined text-[20px] leading-none" style="font-size:20px;">visibility_off</span>
                            </button>
                        </div>
                    </div>

                    <div class="flex items-center">
                        <label for="inputRememberMe" class="inline-flex items-center gap-2 cursor-pointer select-none text-[13px] font-medium text-slate-700 dark:text-slate-300">
                            <input type="checkbox" name="remember_me" id="inputRememberMe" value="1" class="size-4 accent-[#d71920] cursor-pointer rounded">
                            <span>Ingat saya</span>
                        </label>
                    </div>

                    <button type="submit" data-dls-action-ignore="true" class="w-full h-[50px] rounded-full bg-[#d71920] hover:bg-[#b9141b] text-[16px] font-semibold text-white shadow-[0_1px_3px_rgba(0,0,0,0.08)] flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.99] disabled:opacity-60 disabled:cursor-wait" id="btnLogin">
                        <span>Masuk ke Portal</span>
                    </button>
                </form>

                <div class="mt-[24px] text-center">
                    <button type="button" data-dls-action-ignore="true" id="btnContactAdmin" class="text-[13px] leading-[18px] text-slate-600 dark:text-slate-400 hover:text-[#d71920] dark:hover:text-red-400 transition cursor-pointer bg-transparent border-0 p-0">
                        Belum punya akun? Hubungi Admin LMS untuk pembuatan akses.
                    </button>
                </div>
            </div>
        </div>
    <?php
}

// Renders the full login page view.
function dlsRenderViewDxLmsMAuthLogin(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $pageTitle = 'Login - Learning Management System';
    $basePath = '';
    $csrfToken = (string) ($csrf_token ?? '');
    $inlineAlert = dlsLoginInlineAlert();
    $authModalPayload = dlsLoginAuthModalPayload();
    $loginCssVer = (int) @filemtime(APP_ROOT . '/public/assets/css/pages/DX_LMS_M_Auth_Login.css');
    $loginJsVer = (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_M_Auth_Login.js');
    ?>
<!DOCTYPE html>
<html lang="<?= class_exists('Lang') ? Lang::locale() : 'id' ?>" class="dls-login-page">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', [
        'page_title' => $pageTitle,
        'base_path' => $basePath,
        'skip_heavy_plugins' => true,
        'skip_head_title' => true,
    ]); ?>
    <link rel="stylesheet" href="<?= htmlspecialchars($basePath . 'assets/css/pages/DX_LMS_M_Auth_Login.css?v=' . $loginCssVer, ENT_QUOTES, 'UTF-8') ?>">
</head>
<body class="bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans antialiased">
    <div class="fixed top-4 right-4 z-50">
        <?= class_exists('Lang') ? Lang::switcherHtml() : '' ?>
    </div>
    <main class="min-h-[100dvh] flex flex-col lg:flex-row bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans antialiased w-full">
        <?php dlsRenderLoginBrandingPanel($basePath); ?>
        <?php dlsRenderLoginFormPanel($basePath, $csrfToken, $inlineAlert); ?>
    </main>
    <?php if ($authModalPayload !== null) : ?>
    <script type="application/json" id="dlsAuthModalPayload"><?= json_encode($authModalPayload, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP) ?></script>
    <?php endif; ?>
    <script src="<?= htmlspecialchars($basePath . 'assets/js/pages/DX_LMS_M_Auth_Login.js?v=' . $loginJsVer, ENT_QUOTES, 'UTF-8') ?>" defer></script>
</body>
</html>
    <?php
}
