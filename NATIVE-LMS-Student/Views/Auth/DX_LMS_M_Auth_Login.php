<?php
/**
 * Halaman Masuk LMS (LMS Login Page).
 *
 * Antarmuka autentikasi pengguna. Meminta masukan NPK dan kata sandi
 * untuk memverifikasi identitas pengguna sebelum mengakses sistem.
 *
 * Ref: login_screen_clean_header
 */

$page_title = 'Login - Learning Management System';
$base_path = '';
?>


<!DOCTYPE html>
<html lang="id" class="dls-login-page">

<head>
    <?php include __DIR__ . '/../../includes/components/DX_LMS_M_Tailwind_Head.php'; ?>
    <style>
        /* Unify root scale, typography, and colors with Admin/Teacher Login Page */
        html.dls-login-page {
            --font-sans: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
            font-size: 16px !important;
            font-family: var(--font-sans) !important;
            line-height: 1.5 !important;
            background-color: #ffffff !important;
            color: #1e293b !important;
        }

        html.dls-login-page.dark {
            background-color: #020617 !important;
            color: #f1f5f9 !important;
        }

        html.dls-login-page body {
            font-family: var(--font-sans) !important;
            font-size: 16px !important;
            line-height: 1.5 !important;
            background-color: #ffffff !important;
            color: #1e293b !important;
            margin: 0;
        }

        html.dls-login-page.dark body {
            background-color: #020617 !important;
            color: #f1f5f9 !important;
        }

        html.dls-login-page body > div:has(#loginForm) {
            background-color: #ffffff !important;
            color: #1e293b !important;
        }

        html.dls-login-page.dark body > div:has(#loginForm) {
            background-color: #020617 !important;
            color: #f1f5f9 !important;
        }

        @media (max-width: 1023px) {
            html.dls-login-page .dls-login-right-panel {
                background-color: #0b0e14 !important;
            }
            html.dls-login-page .dls-login-card {
                background-color: rgba(255, 255, 255, 0.80) !important;
                color: #1e293b !important;
            }
            html.dls-login-page.dark .dls-login-card {
                background-color: rgba(2, 6, 23, 0.78) !important;
                color: #f1f5f9 !important;
            }
        }

        @media (min-width: 1024px) {
            html.dls-login-page .dls-login-right-panel {
                background-color: #ffffff !important;
                color: #1e293b !important;
            }
            html.dls-login-page.dark .dls-login-right-panel {
                background-color: #020617 !important;
                color: #f1f5f9 !important;
            }
            html.dls-login-page .dls-login-card {
                background-color: transparent !important;
            }
        }

        html.dls-login-page.dark #loginForm label {
            color: #cbd5e1 !important;
        }

        html.dls-login-page.dark #loginForm .dls-login-input-icon,
        html.dls-login-page.dark #loginForm #togglePassword,
        html.dls-login-page.dark #loginForm #togglePassword .material-symbols-outlined {
            color: #64748b !important;
        }

        html.dls-login-page h1,
        html.dls-login-page h2 {
            font-family: var(--font-sans) !important;
            letter-spacing: -0.025em !important;
        }

        html.dls-login-page #loginForm input[type="text"],
        html.dls-login-page #loginForm input[type="password"] {
            height: 46px !important;
            min-height: 46px !important;
            background-color: #ffffff !important;
            border: 1px solid oklch(0.869 0.022 252.894) !important;
            border-radius: 12px !important;
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08) !important;
            font-family: var(--font-sans) !important;
            font-size: 14px !important;
            color: #0f172a !important;
        }

        html.dls-login-page.dark #loginForm input[type="text"],
        html.dls-login-page.dark #loginForm input[type="password"] {
            background-color: #0f172a !important;
            border-color: #334155 !important;
            color: #f1f5f9 !important;
        }

        html.dls-login-page #loginForm input[type="text"]:focus,
        html.dls-login-page #loginForm input[type="password"]:focus {
            border-color: #DC2626 !important;
            box-shadow: 0 0 0 2px rgba(220, 38, 38, 0.2) !important;
            outline: none !important;
        }

        html.dls-login-page #loginForm input[type="checkbox"] {
            width: 16px !important;
            height: 16px !important;
            min-width: 16px !important;
            min-height: 16px !important;
            padding: 0 !important;
            margin: 0 !important;
            border-radius: 4px !important;
            box-shadow: none !important;
            accent-color: #DC2626 !important;
        }

        html.dls-login-page #loginForm button[type="submit"] {
            height: 50px !important;
            min-height: 50px !important;
            background: #DC2626 !important;
            background-color: #DC2626 !important;
            border-radius: 9999px !important;
            font-family: var(--font-sans) !important;
            font-size: 16px !important;
            font-weight: 600 !important;
            color: #ffffff !important;
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08) !important;
        }

        html.dls-login-page #loginForm button[type="submit"]:hover:not(:disabled) {
            background: #B91C1C !important;
            background-color: #B91C1C !important;
        }

        html.dls-login-page .material-symbols-outlined {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            line-height: 1;
            font-variation-settings: 'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24;
        }

        /* Force hide Edge/Chrome password reveal icons */
        input::-ms-reveal,
        input::-ms-clear,
        input::-webkit-credentials-auto-fill-button,
        input::-webkit-contacts-auto-fill-button {
            display: none !important;
            visibility: hidden;
            pointer-events: none;
        }
    </style>
</head>

<body class="bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans antialiased">

    <div class="min-h-[100dvh] flex flex-col lg:flex-row bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans antialiased w-full">
        <!-- Left Image Panel / Branding Area (Identical to Admin/Teacher Portal) -->
        <div class="hidden lg:flex flex-col w-full lg:flex-1 bg-[#0b0e14] relative overflow-hidden min-h-[600px] lg:min-h-[100dvh]">
            <!-- Background Image -->
            <div class="absolute inset-0 bg-cover bg-left bg-no-repeat z-0 opacity-100" style="background-image: url('<?= $base_path ?>assets/img/login/DX_LMS_M_Login.png');"></div>

            <!-- Premium Dark Overlay -->
            <div class="absolute inset-0 bg-gradient-to-t from-[#0b0e14]/95 from-[20%] via-[#0b0e14]/70 to-[#0b0e14]/10 z-10"></div>

            <!-- Content -->
            <div class="relative z-20 flex flex-col justify-end h-full p-8 md:p-12 lg:p-16 lg:px-20 w-full max-w-2xl mx-auto lg:mx-0 lg:ml-auto xl:ml-0 pb-10 lg:pb-12">

                <div class="mt-auto mb-6">
                    <!-- Title & Logo (Side by side) -->
                    <div class="flex items-center gap-4 mb-6">
                        <!-- Logo -->
                        <img src="<?= e($base_path) ?>assets/img/icon/denso-vector-logo-dark.png" alt="Logo DENSO" class="size-16 shrink-0 object-contain">
                        <!-- Title -->
                        <h2 class="font-sans text-2xl lg:text-[28px] font-bold text-white tracking-tight leading-tight">
                            Learning Management System
                        </h2>
                    </div>

                    <!-- Description (Justified) -->
                    <p class="text-[14px] lg:text-[15px] text-gray-200 leading-relaxed max-w-[460px] text-justify mb-10">
                        Platform pembelajaran digital terintegrasi untuk meningkatkan kompetensi, produktivitas, dan standar kualitas operasional secara berkelanjutan.
                    </p>

                    <!-- Highlights Grid with Dividers -->
                    <div class="flex flex-row items-stretch max-w-[460px] gap-0 divide-x divide-white/20">
                        <div class="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left pr-4">
                            <span class="material-symbols-outlined text-[#DC2626] text-[28px] mb-2 drop-shadow-md" style="font-size:28px;">menu_book</span>
                            <span class="text-[11px] lg:text-[12px] font-semibold text-white/90">Learning<br>Path</span>
                        </div>
                        <div class="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left px-4">
                            <span class="material-symbols-outlined text-[#DC2626] text-[28px] mb-2 drop-shadow-md" style="font-size:28px;">assignment_turned_in</span>
                            <span class="text-[11px] lg:text-[12px] font-semibold text-white/90">Assessment</span>
                        </div>
                        <div class="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left px-4">
                            <span class="material-symbols-outlined text-[#DC2626] text-[28px] mb-2 drop-shadow-md" style="font-size:28px;">insights</span>
                            <span class="text-[11px] lg:text-[12px] font-semibold text-white/90">Progress<br>Tracking</span>
                        </div>
                        <div class="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left pl-4">
                            <span class="material-symbols-outlined text-[#DC2626] text-[28px] mb-2 drop-shadow-md" style="font-size:28px;">workspace_premium</span>
                            <span class="text-[11px] lg:text-[12px] font-semibold text-white/90">Certification</span>
                        </div>
                    </div>
                </div>

                <!-- Footer -->
                <div>
                    <div class="w-12 h-[1px] bg-white/30 mb-4"></div>
                    <p class="text-[11px] lg:text-xs text-gray-300 font-medium">© Learning Management System</p>
                </div>
            </div>
        </div>

        <!-- Right Login Form (Identical to Admin/Teacher Portal) -->
        <div class="dls-login-right-panel relative overflow-hidden flex-1 w-full flex flex-col justify-center items-center px-4 py-10 sm:px-8 lg:p-8 bg-[#0b0e14] lg:bg-white lg:dark:bg-slate-950 transition-colors">
            <!-- Mobile Background Image + Dark Overlay -->
            <div class="lg:hidden absolute inset-0 bg-cover bg-center bg-no-repeat z-0" style="background-image: url('<?= $base_path ?>assets/img/login/DX_LMS_M_Login.png');"></div>
            <div class="lg:hidden absolute inset-0 bg-gradient-to-b from-[#0b0e14]/75 via-[#0b0e14]/80 to-[#0b0e14]/90 z-10"></div>

            <!-- Login Card (Elevated on Mobile, Flat on Desktop) -->
            <div class="dls-login-card relative z-20 w-full max-w-md flex flex-col items-center rounded-2xl bg-white/80 dark:bg-slate-950/78 backdrop-blur-md shadow-2xl border border-white/40 dark:border-slate-700/60 px-6 py-8 sm:px-8 sm:py-9 lg:max-w-none lg:rounded-none lg:bg-transparent lg:dark:bg-transparent lg:backdrop-blur-none lg:shadow-none lg:border-0 lg:p-0">
                <!-- Logo -->
            <div class="text-center mb-8">
                <img src="<?= e($base_path) ?>assets/img/icon/denso-vector-logo.png" alt="Logo DENSO" class="mx-auto mb-3 size-20 object-contain dark:hidden">
                <img src="<?= e($base_path) ?>assets/img/icon/denso-vector-logo-dark.png" alt="Logo DENSO" class="mx-auto mb-3 hidden size-20 object-contain dark:block">
                <div class="font-sans text-[11px] font-medium text-slate-500 dark:text-slate-400 tracking-[0.15em] mt-1">
                    LEARNING MANAGEMENT SYSTEM
                </div>
            </div>

            <!-- Heading -->
            <div class="text-center mb-8 w-full max-w-md">
                <h1 class="font-sans text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Selamat datang!</h1>
                <p class="text-[14px] text-slate-600 dark:text-slate-400 mt-1">Gunakan NPK atau email dan kata sandi akun DENSO Anda</p>
            </div>

            <!-- Login Form -->
            <form class="w-full max-w-sm space-y-4" method="POST" action="?route=/auth/process" id="loginForm">
                <input type="hidden" name="_csrf" value="<?= e($csrf_token ?? '') ?>">
                <?php
                $loginErrorCode = isset($_GET['error']) && is_string($_GET['error']) ? trim($_GET['error']) : '';
                $inlineAlertMap = [
                    '1' => [
                        'class' => 'bg-[#FEE2E2] dark:bg-red-950/40 text-[#EF4444] dark:text-red-400 border border-red-200 dark:border-red-900/50',
                        'icon' => 'error',
                        'message' => 'NPK/email atau password salah.'
                    ],
                    'invalid' => [
                        'class' => 'bg-[#FEF3C7] dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300 border border-amber-200 dark:border-amber-900/50',
                        'icon' => 'warning',
                        'message' => 'Harap isi kolom NPK/email dan kata sandi dengan format yang benar.'
                    ],
                    'rate' => [
                        'class' => 'bg-[#FEF3C7] dark:bg-amber-950/40 text-[#B45309] dark:text-amber-300 border border-amber-200 dark:border-amber-900/50',
                        'icon' => 'warning',
                        'message' => 'Terlalu banyak percobaan masuk. Silakan tunggu 15 menit.'
                    ],
                    'sso' => [
                        'class' => 'bg-[#FEE2E2] dark:bg-red-950/40 text-[#EF4444] dark:text-red-400 border border-red-200 dark:border-red-900/50',
                        'icon' => 'error',
                        'message' => 'Layanan masuk tunggal tidak tersedia. Coba lagi beberapa saat.'
                    ],
                    'timeout' => [
                        'class' => 'bg-[#E0F2FE] dark:bg-sky-950/40 text-[#0369A1] dark:text-sky-300 border border-sky-200 dark:border-sky-900/50',
                        'icon' => 'info',
                        'message' => 'Sesi Anda telah berakhir karena tidak ada aktivitas. Silakan masuk kembali.'
                    ],
                    'unauthorized' => [
                        'class' => 'bg-[#E0F2FE] dark:bg-sky-950/40 text-[#0369A1] dark:text-sky-300 border border-sky-200 dark:border-sky-900/50',
                        'icon' => 'info',
                        'message' => 'Silakan masuk menggunakan akun siswa Anda untuk melanjutkan.'
                    ],
                ];
                $inlineAlert = $inlineAlertMap[$loginErrorCode] ?? null;
                ?>
                <?php if ($inlineAlert !== null): ?>
                <div class="flex items-center gap-[12px] rounded-[12px] p-[12px] <?= $inlineAlert['class'] ?>">
                    <span class="material-symbols-outlined shrink-0 text-[20px]" style="font-size:20px;"><?= $inlineAlert['icon'] ?></span>
                    <span class="text-[13px] font-medium leading-[18px]"><?= e($inlineAlert['message']) ?></span>
                </div>
                <?php endif; ?>

                <!-- NPK / Email Input -->
                <div class="w-full">
                    <label for="inputNpk" class="block text-[13px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">NPK atau Email</label>
                    <div class="relative w-full">
                        <span class="dls-login-input-icon material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 text-[20px]" style="font-size:20px;" aria-hidden="true">person</span>
                        <input
                            type="text"
                            class="w-full h-[46px] pl-11 pr-4 rounded-[12px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[14px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-[0_1px_3px_rgba(0,0,0,0.08)] outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/20 transition"
                            name="npk"
                            id="inputNpk"
                            placeholder="Contoh: 123456 atau nama@denso.co.id"
                            value="<?= e((string) ($_POST['npk'] ?? '')) ?>"
                            autocomplete="username"
                            required
                        >
                    </div>
                </div>

                <!-- Password Input -->
                <div class="w-full">
                    <label for="inputPassword" class="block text-[13px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Kata Sandi</label>
                    <div class="relative w-full">
                        <span class="dls-login-input-icon material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 text-[20px]" style="font-size:20px;" aria-hidden="true">lock</span>
                        <input
                            type="password"
                            class="w-full h-[46px] pl-11 pr-12 rounded-[12px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[14px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-[0_1px_3px_rgba(0,0,0,0.08)] outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/20 transition"
                            name="password"
                            id="inputPassword"
                            placeholder="Masukkan kata sandi"
                            value=""
                            autocomplete="current-password"
                            required
                        >
                        <button
                            type="button"
                            data-dls-action-ignore="true"
                            class="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex size-8 items-center justify-center text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
                            id="togglePassword"
                            aria-label="Tampilkan password"
                            aria-pressed="false"
                        >
                            <span class="material-symbols-outlined text-[20px] leading-none" style="font-size:20px;">visibility_off</span>
                        </button>
                    </div>
                </div>

                <!-- Remember Me -->
                <div class="flex items-center">
                    <label for="inputRememberMe" class="inline-flex items-center gap-2 cursor-pointer select-none text-[13px] font-medium text-slate-700 dark:text-slate-300">
                        <input type="checkbox" name="remember_me" id="inputRememberMe" value="1" class="size-4 accent-[#DC2626] cursor-pointer rounded">
                        <span>Ingat saya</span>
                    </label>
                </div>

                <!-- Submit Button (Identical Pill LG CTA) -->
                <button
                    type="submit"
                    data-dls-action-ignore="true"
                    class="w-full h-[50px] rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-[16px] font-semibold text-white shadow-[0_1px_3px_rgba(0,0,0,0.08)] flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.99] disabled:opacity-60 disabled:cursor-wait"
                    id="btnLogin"
                >
                    <span>Masuk ke Portal</span>
                </button>
            </form>

                <!-- Footer -->
                <div class="mt-[24px] text-center">
                    <button
                        type="button"
                        data-dls-action-ignore="true"
                        id="btnContactAdmin"
                        class="text-[13px] leading-[18px] text-slate-600 dark:text-slate-400 hover:text-[#DC2626] dark:hover:text-red-400 transition cursor-pointer bg-transparent border-0 p-0"
                    >
                        Belum punya akun? Hubungi Admin LMS untuk pembuatan akses.
                    </button>
                </div>
            </div>
        </div>
    </div>

    <!-- Login JS -->
    <script>
        document.addEventListener('DOMContentLoaded', function() {
            const toggleBtn = document.getElementById('togglePassword');
            const passwordInput = document.getElementById('inputPassword');

            if (toggleBtn && passwordInput) {
                toggleBtn.addEventListener('click', function() {
                    const icon = this.querySelector('.material-symbols-outlined');
                    if (passwordInput.type === 'password') {
                        passwordInput.type = 'text';
                        icon.textContent = 'visibility';
                        toggleBtn.setAttribute('aria-pressed', 'true');
                    } else {
                        passwordInput.type = 'password';
                        icon.textContent = 'visibility_off';
                        toggleBtn.setAttribute('aria-pressed', 'false');
                    }
                });
            }

            const form = document.getElementById('loginForm');
            const npkInput = document.getElementById('inputNpk');
            const rememberInput = document.getElementById('inputRememberMe');
            const inputs = form.querySelectorAll('input[required]');
            const submitButton = document.getElementById('btnLogin');

            try {
                const rememberedNpk = localStorage.getItem('dls_student_remember_npk');
                if (rememberedNpk && npkInput && !npkInput.value) {
                    npkInput.value = rememberedNpk;
                    if (rememberInput) rememberInput.checked = true;
                }
                form.addEventListener('submit', function() {
                    if (rememberInput && rememberInput.checked && npkInput && npkInput.value.trim()) {
                        localStorage.setItem('dls_student_remember_npk', npkInput.value.trim());
                    } else {
                        localStorage.removeItem('dls_student_remember_npk');
                    }
                });
            } catch {}

            inputs.forEach(input => {
                input.addEventListener('blur', function() {
                    if (this.value.trim() === '') {
                        this.classList.add('border-red-500');
                        this.classList.remove('border-slate-300');
                    } else {
                        this.classList.remove('border-red-500');
                        this.classList.add('border-slate-300');
                    }
                });

                input.addEventListener('focus', function() {
                    this.classList.remove('border-red-500');
                    this.classList.add('border-slate-300');
                });
            });

            const contactAdminBtn = document.getElementById('btnContactAdmin');
            if (contactAdminBtn) {
                contactAdminBtn.addEventListener('click', function() {
                    const showHelp = function(DLS) {
                        if (DLS && typeof DLS.info === 'function') {
                            DLS.info(
                                'Bantuan Akses LMS',
                                'Pembuatan akun dan hak akses dikelola terpusat oleh Admin LMS DENSO. Hubungi tim LMS untuk bantuan aktivasi.'
                            );
                        }
                    };
                    if (window.DLS) showHelp(window.DLS);
                    else window.addEventListener('DLSReady', function() { showHelp(window.DLS); }, { once: true });
                });
            }

            form.addEventListener('submit', function(event) {
                if (!form.reportValidity()) {
                    event.preventDefault();
                    return;
                }
                submitButton.disabled = true;
                submitButton.setAttribute('aria-busy', 'true');
                submitButton.innerHTML = '<span>Memproses...</span>';
            });

            window.addEventListener('pageshow', function() {
                if (submitButton) {
                    submitButton.disabled = false;
                    submitButton.removeAttribute('aria-busy');
                    submitButton.innerHTML = '<span>Masuk ke Portal</span>';
                }
            });

            <?php
            $authModalPayload = null;
            if (isset($_GET['logged_out'])) {
                $authModalPayload = [
                    'type' => 'success',
                    'title' => 'Anda Berhasil Logout',
                    'text' => 'Sesi pembelajaran Anda telah diakhiri dengan aman. Silakan masuk kembali kapan saja.',
                    'confirmText' => 'Oke, Mengerti',
                    'footer' => 'Terima kasih telah belajar di DENSO Learning Portal'
                ];
            } elseif (isset($_GET['error']) && is_string($_GET['error']) && trim($_GET['error']) !== '') {
                $errCode = trim($_GET['error']);
                $errorMap = [
                    '1' => [
                        'type' => 'error',
                        'title' => 'NPK atau Kata Sandi Salah',
                        'text' => 'Kombinasi NPK/email dan kata sandi tidak cocok. Periksa kembali penulisan huruf besar/kecil Anda.',
                        'confirmText' => 'Coba Lagi',
                        'footer' => 'Pastikan Caps Lock tidak aktif sebelum mengetik kata sandi'
                    ],
                    'invalid' => [
                        'type' => 'warning',
                        'title' => 'Data Login Belum Lengkap',
                        'text' => 'Harap isi kolom NPK/email dan kata sandi dengan format yang benar.',
                        'confirmText' => 'Perbaiki Input'
                    ],
                    'rate' => [
                        'type' => 'warning',
                        'title' => 'Terlalu Banyak Percobaan Masuk',
                        'text' => 'Demi keamanan akun, akses login dibatasi sementara selama 15 menit setelah beberapa kali percobaan gagal.',
                        'confirmText' => 'Saya Mengerti',
                        'footer' => 'Silakan tunggu 15 menit atau hubungi Admin LMS'
                    ],
                    'sso' => [
                        'type' => 'error',
                        'title' => 'Layanan Autentikasi Sibuk',
                        'text' => 'Layanan masuk tunggal (SSO) sedang tidak dapat dihubungi. Mohon coba beberapa saat lagi.',
                        'confirmText' => 'Tutup'
                    ],
                    'timeout' => [
                        'type' => 'info',
                        'title' => 'Sesi Berakhir Otomatis',
                        'text' => 'Sesi Anda telah berakhir karena tidak ada aktivitas. Silakan masuk kembali untuk melanjutkan belajar.',
                        'confirmText' => 'Masuk Kembali'
                    ],
                    'unauthorized' => [
                        'type' => 'info',
                        'title' => 'Perlu Masuk Terlebih Dahulu',
                        'text' => 'Silakan masuk menggunakan akun siswa Anda untuk mengakses halaman tersebut.',
                        'confirmText' => 'Baik'
                    ]
                ];
                $authModalPayload = $errorMap[$errCode] ?? null;
            }
            if ($authModalPayload !== null):
            ?>
            (function showAuthModal() {
                if (window.history && window.history.replaceState) {
                    window.history.replaceState(null, '', './?route=/login');
                }
                var payload = <?= json_encode($authModalPayload, JSON_UNESCAPED_UNICODE) ?>;
                var run = function(DLS) {
                    if (!DLS) return;
                    var fn = DLS[payload.type] || DLS.info;
                    fn(payload.title, payload.text, {
                        confirmText: payload.confirmText,
                        footer: payload.footer
                    });
                };
                if (window.DLS) run(window.DLS);
                else window.addEventListener('DLSReady', function() { run(window.DLS); }, { once: true });
            })();
            <?php endif; ?>
        });
    </script>

</body>

</html>
