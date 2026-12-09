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
<html lang="id">

<head>
    <?php include __DIR__ . '/../../includes/components/DX_LMS_M_Tailwind_Head.php'; ?>
    <style>
        .login-wrapper {
            min-height: 100dvh;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding: 24px 16px;
        }

        @media (min-width: 768px) {
            .login-wrapper {
                flex-direction: row;
                padding: 0;
            }
        }

        .login-logo {
            text-align: center;
            margin-bottom: 32px;
        }

        .login-logo-subtitle {
            font-family: 'Inter', sans-serif;
            font-size: 11px;
            font-weight: 500;
            color: var(--dls-on-surface-variant);
            letter-spacing: 0.15em;
            margin-top: 4px;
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

<body class="bg-surface text-on-surface font-sans antialiased">

    <div class="min-h-[100dvh] flex flex-col lg:flex-row bg-surface w-full">
        <!-- Left Image Panel / Branding Area -->
        <div class="hidden lg:flex flex-col w-full lg:flex-1 bg-[#0b0e14] relative overflow-hidden min-h-[600px] lg:min-h-[100dvh]">
            <!-- Background Image -->
            <!-- Changed to bg-left to ensure the worker's body is fully visible -->
            <div class="absolute inset-0 bg-cover bg-left bg-no-repeat z-0 opacity-100" style="background-image: url('<?= $base_path ?>assets/img/login/DX_LMS_M_Login.png');"></div>

            <!-- Premium Dark Overlay (More transparent at bottom) -->
            <div class="absolute inset-0 bg-gradient-to-t from-[#0b0e14]/95 from-[20%] via-[#0b0e14]/70 to-[#0b0e14]/10 z-10"></div>

            <!-- Content -->
            <div class="relative z-20 flex flex-col justify-end h-full p-8 md:p-12 lg:p-16 lg:px-20 w-full max-w-2xl mx-auto lg:mx-0 lg:ml-auto xl:ml-0 pb-10 lg:pb-12">

                <div class="mt-auto mb-6">
                    <!-- Title & Logo (Side by side) -->
                    <div class="flex items-center gap-4 mb-6">
                        <!-- Logo -->
                        <div class="grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white p-1.5 shadow-lg"><img src="<?= e($base_path) ?>assets/img/icon/denso-vector-logo.png" alt="Logo DENSO" class="size-full object-contain"></div>
                        <!-- Title -->
                        <h2 class="text-2xl lg:text-3xl font-bold text-white tracking-tight leading-tight">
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
                            <span class="material-symbols-outlined text-primary-container text-[28px] mb-2 drop-shadow-md">menu_book</span>
                            <span class="text-[11px] lg:text-[12px] font-semibold text-white/90">Learning<br>Path</span>
                        </div>
                        <div class="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left px-4">
                            <span class="material-symbols-outlined text-primary-container text-[28px] mb-2 drop-shadow-md">assignment_turned_in</span>
                            <span class="text-[11px] lg:text-[12px] font-semibold text-white/90">Assessment</span>
                        </div>
                        <div class="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left px-4">
                            <span class="material-symbols-outlined text-primary-container text-[28px] mb-2 drop-shadow-md">insights</span>
                            <span class="text-[11px] lg:text-[12px] font-semibold text-white/90">Progress<br>Tracking</span>
                        </div>
                        <div class="flex-1 flex flex-col items-center lg:items-start text-center lg:text-left pl-4">
                            <span class="material-symbols-outlined text-primary-container text-[28px] mb-2 drop-shadow-md">workspace_premium</span>
                            <span class="text-[11px] lg:text-[12px] font-semibold text-white/90">Certification</span>
                        </div>
                    </div>
                </div>

                <!-- Footer -->
                <div class="">
                    <div class="w-12 h-[1px] bg-white/30 mb-4"></div>
                    <p class="text-[11px] lg:text-xs text-gray-300 font-medium">© Learning Management System</p>
                </div>
            </div>
        </div>

        <!-- Right Login Form -->
        <div class="flex-1 w-full flex flex-col justify-center items-center p-8 bg-surface py-16 lg:py-8">
            <!-- Logo -->
            <div class="login-logo">
            <img src="<?= e($base_path) ?>assets/img/icon/denso-vector-logo.png" alt="Logo DENSO" class="mx-auto mb-3 size-20 rounded-2xl bg-white object-contain shadow-sm ring-1 ring-black/5">
            <div class="login-logo-subtitle">LEARNING MANAGEMENT SYSTEM</div>
            </div>

            <!-- Heading -->
            <div class="text-center mb-8 w-full max-w-sm">
                <h1 class="text-headline-md font-bold text-on-surface">Selamat datang!</h1>
                <p class="text-body-md text-on-surface-variant mt-1">Gunakan NPK atau email dan kata sandi akun DENSO Anda</p>
            </div>

            <!-- Login Form -->
            <form class="w-full max-w-sm space-y-4" method="POST" action="?route=/auth/process" id="loginForm">
                <input type="hidden" name="_csrf" value="<?= e($csrf_token ?? '') ?>">
                <?php
                $loginErrorCode = isset($_GET['error']) && is_string($_GET['error']) ? trim($_GET['error']) : '';
                $inlineAlertMap = [
                    '1' => [
                        'style' => 'background-color:#FEE2E2;color:#DC2626;',
                        'icon' => 'error',
                        'message' => 'NPK/email atau password salah.'
                    ],
                    'invalid' => [
                        'style' => 'background-color:#FEF3C7;color:#B45309;',
                        'icon' => 'warning',
                        'message' => 'Harap isi kolom NPK/email dan kata sandi dengan format yang benar.'
                    ],
                    'rate' => [
                        'style' => 'background-color:#FEF3C7;color:#B45309;',
                        'icon' => 'warning',
                        'message' => 'Terlalu banyak percobaan masuk. Silakan tunggu 15 menit.'
                    ],
                    'sso' => [
                        'style' => 'background-color:#FEE2E2;color:#DC2626;',
                        'icon' => 'error',
                        'message' => 'Layanan masuk tunggal tidak tersedia. Coba lagi beberapa saat.'
                    ],
                    'timeout' => [
                        'style' => 'background-color:#E0F2FE;color:#0369A1;',
                        'icon' => 'info',
                        'message' => 'Sesi Anda telah berakhir karena tidak ada aktivitas. Silakan masuk kembali.'
                    ],
                    'unauthorized' => [
                        'style' => 'background-color:#E0F2FE;color:#0369A1;',
                        'icon' => 'info',
                        'message' => 'Silakan masuk menggunakan akun siswa Anda untuk melanjutkan.'
                    ],
                ];
                $inlineAlert = $inlineAlertMap[$loginErrorCode] ?? null;
                ?>
                <?php if ($inlineAlert !== null): ?>
                <div class="flex items-center gap-[12px] rounded-[12px] p-[12px]" style="<?= $inlineAlert['style'] ?>">
                    <span class="material-symbols-outlined shrink-0" style="font-size:20px;"><?= $inlineAlert['icon'] ?></span>
                    <span class="text-[13px] font-medium leading-[18px]"><?= e($inlineAlert['message']) ?></span>
                </div>
                <?php endif; ?>

                <!-- NPK / Email Input -->
                <div class="w-full">
                    <label for="inputNpk" class="fd-label">NPK atau Email</label>
                    <div class="relative w-full">
                        <span class="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-[#737373] dark:text-slate-400" style="font-size:20px;" aria-hidden="true">person</span>
                        <input type="text" class="fd-input w-full h-[46px] pl-11 pr-4 rounded-[12px] border border-[#E5E5E5] bg-white text-[14px] text-[#171717] placeholder:text-[#737373] shadow-[0_1px_3px_rgba(0,0,0,0.08)]" style="padding-left:44px;padding-right:16px;" name="npk" id="inputNpk" placeholder="Contoh: 123456 atau nama@denso.co.id" value="<?= e((string) ($_POST['npk'] ?? '')) ?>" autocomplete="username" required>
                    </div>
                </div>

                <!-- Password Input -->
                <div class="w-full">
                    <label for="inputPassword" class="fd-label">Kata Sandi</label>
                    <div class="relative w-full">
                        <span class="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-[#737373] dark:text-slate-400" style="font-size:20px;" aria-hidden="true">lock</span>
                        <input type="password" class="fd-input w-full h-[46px] pl-11 pr-12 rounded-[12px] border border-[#E5E5E5] bg-white text-[14px] text-[#171717] placeholder:text-[#737373] shadow-[0_1px_3px_rgba(0,0,0,0.08)]" style="padding-left:44px;padding-right:48px;" name="password" id="inputPassword" placeholder="Masukkan kata sandi" value="" autocomplete="current-password" required>
                        <button type="button" class="absolute right-3 top-1/2 z-10 -translate-y-1/2 text-[#737373] hover:bg-[#F5F5F5] dark:text-slate-300 dark:hover:bg-neutral-700 p-1.5 rounded-full transition-colors" id="togglePassword" aria-label="Tampilkan password" aria-pressed="false">
                            <span class="material-symbols-outlined" style="font-size:20px;">visibility_off</span>
                        </button>
                    </div>
                </div>

                <!-- Remember Me & Forgot Password -->
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <label for="inputRememberMe" style="display:inline-flex;align-items:center;gap:8px;cursor:pointer;user-select:none;" class="text-[13px] font-medium text-[#404040] dark:text-slate-300">
                        <input type="checkbox" name="remember_me" id="inputRememberMe" value="1" style="width:16px;height:16px;min-width:16px;min-height:16px;padding:0;margin:0;border:none;background:transparent;box-shadow:none;outline:none;accent-color:#DC2626;cursor:pointer;flex-shrink:0;">
                        <span>Ingat saya</span>
                    </label>
                    <p class="text-[12px] leading-[18px] text-[#737373] dark:text-slate-400">Perlu reset password? Hubungi Admin LMS.</p>
                </div>

                <!-- Submit Button (FoodDash Pill LG CTA) -->
                <button type="submit" class="fd-btn fd-btn-primary fd-btn-lg w-full h-[50px] rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-[16px] font-semibold text-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]" id="btnLogin">
                    Masuk ke Portal Belajar
                </button>
            </form>

            <!-- Footer -->
            <div class="mt-[24px] text-center">
                <p class="text-[13px] leading-[18px] text-[#525252]">Belum punya akun? Hubungi Admin LMS untuk pembuatan akses.</p>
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
                        this.classList.add('border-error');
                        this.classList.remove('border-outline-variant');
                    } else {
                        this.classList.remove('border-error');
                        this.classList.add('border-outline-variant');
                    }
                });

                input.addEventListener('focus', function() {
                    this.classList.remove('border-error');
                    this.classList.add('border-outline-variant');
                });
            });

            form.addEventListener('submit', function(event) {
                if (!form.reportValidity()) {
                    event.preventDefault();
                    return;
                }
                submitButton.disabled = true;
                submitButton.setAttribute('aria-busy', 'true');
                submitButton.textContent = 'Memproses...';
            });

            window.addEventListener('pageshow', function() {
                if (submitButton) {
                    submitButton.disabled = false;
                    submitButton.removeAttribute('aria-busy');
                    submitButton.textContent = 'Masuk ke Portal Belajar';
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

    <!-- SweetAlert2 & DLS Helpers (loaded with defer for optimal performance) -->
    <script src="<?= $base_path ?>assets/js/DX_LMS_M_SweetAlert2.min.js" defer></script>
    <script src="<?= $base_path ?>assets/js/DX_LMS_M_Helpers.js" defer></script>

</body>

</html>
