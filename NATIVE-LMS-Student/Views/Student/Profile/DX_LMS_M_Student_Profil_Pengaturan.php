<?php
/**
 * Tampilan Pengaturan Akun - DENSO Learning Student Portal.
 * Preferensi notifikasi tersimpan ke database MySQL dan langsung menyaring
 * notifikasi inbox, badge belum dibaca, dan popup real-time.

 * @var mixed $profile
 * @var mixed $loginHistory
 * @var mixed $notificationPrefs
 * @var mixed $stats
 * @var string $base_path
 */
$active_tab = 'profil';
$p = $profile ?? [];
$lh = $loginHistory ?? [];
$prefs = array_merge(
    [
        'notif_course' => true,
        'notif_remind' => true,
        'notif_quiz'   => true,
        'notif_system' => true,
        'notif_forum'  => false,
    ],
    is_array($notificationPrefs ?? null) ? $notificationPrefs : []
);
$notifPrefs = [
    [
        'id'    => 'notif_course',
        'icon'  => 'school',
        'label' => 'Notifikasi Course Baru',
        'desc'  => 'Diberitahu saat ditugaskan course baru',
    ],
    [
        'id'    => 'notif_remind',
        'icon'  => 'alarm',
        'label' => 'Pengingat Belajar',
        'desc'  => 'Reminder untuk melanjutkan course yang tertunda',
    ],
    [
        'id'    => 'notif_quiz',
        'icon'  => 'assignment_turned_in',
        'label' => 'Hasil Quiz & Assessment',
        'desc'  => 'Pemberitahuan saat hasil quiz/assessment keluar',
    ],
    [
        'id'    => 'notif_system',
        'icon'  => 'campaign',
        'label' => 'Pengumuman Sistem',
        'desc'  => 'Pemeliharaan server, update, dan info penting',
    ],
    [
        'id'    => 'notif_forum',
        'icon'  => 'forum',
        'label' => 'Forum Diskusi',
        'desc'  => 'Balasan dan mention di forum diskusi',
    ],
];
?>
<!DOCTYPE html>
<html lang="id">

<head>
    <?php
    $page_title = 'Pengaturan | DENSO Learning';
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php';
    ?>
    <style>
        .toggle-track {
            width: 44px;
            height: 24px;
            border-radius: 9999px;
            position: relative;
            cursor: pointer;
            border: none;
            padding: 0;
            transition: background-color 0.2s ease, opacity 0.15s ease;
            background-color: #d4d4d4;
            flex-shrink: 0;
        }
        html.dark .toggle-track:not(.active) {
            background-color: #3f3f3f;
        }
        .toggle-track.active {
            background-color: #d71920;
        }
        .toggle-track:disabled {
            opacity: 0.6;
            cursor: wait;
        }
        .toggle-thumb {
            width: 20px;
            height: 20px;
            border-radius: 50%;
            background: #ffffff;
            position: absolute;
            top: 2px;
            left: 2px;
            transition: transform 0.2s ease;
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
        }
        .toggle-track.active .toggle-thumb {
            transform: translateX(20px);
        }
    </style>
</head>

<body class="dls-app-shell antialiased min-h-screen">
    <?php
    $header_title = 'Pengaturan';
    $show_back = true;
    $back_url = '?route=/student/profil';
    $notif_count = isset($stats['unread_notifs']) ? $stats['unread_notifs'] : 0;
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php';
    ?>

    <main class="dls-main">
    <div class="w-full max-w-none grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

            <!-- ===== SECTION 1: PREFERENSI NOTIFIKASI ===== -->
            <section class="lg:col-span-7 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] overflow-hidden">
                <div class="px-5 py-4 border-b border-[#e2dfda] dark:border-[#2e2e2e] flex items-center justify-between gap-3">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <span class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-[#8f8f8f]" aria-hidden="true">notifications</span>
                        <h2 class="text-[15px] font-bold text-[#25292e] dark:text-[#ededed]">Preferensi Notifikasi</h2>
                    </div>
                    <span id="notifPrefStatus" role="status" aria-live="polite" class="text-xs font-medium text-[#666d75] dark:text-[#8f8f8f]">Tersimpan otomatis</span>
                </div>
                <div class="divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e]" id="notifPrefsList" data-csrf="<?= e(csrfToken()) ?>">
                    <?php foreach ($notifPrefs as $np) :
                        $isOn = !empty($prefs[$np['id']]);
                        ?>
                    <div class="flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                        <div class="flex items-start gap-3.5 min-w-0 flex-1">
                            <span class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-[#8f8f8f] shrink-0 mt-0.5" aria-hidden="true"><?= e($np['icon']) ?></span>
                            <div class="min-w-0">
                                <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]"><?= e($np['label']) ?></p>
                                <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f]"><?= e($np['desc']) ?></p>
                            </div>
                        </div>
                        <button type="button"
                                data-dls-action-ignore="true"
                                class="toggle-track <?= $isOn ? 'active' : '' ?>"
                                data-pref-key="<?= e($np['id']) ?>"
                                data-pref-label="<?= e($np['label']) ?>"
                                role="switch"
                                aria-checked="<?= $isOn ? 'true' : 'false' ?>"
                                aria-label="<?= e($np['label']) ?>">
                            <span class="toggle-thumb"></span>
                        </button>
                    </div>
                    <?php endforeach; ?>
                </div>
            </section>

            <!-- Right Column: Keamanan & Tampilan -->
            <div class="lg:col-span-5 flex flex-col gap-5">
            <!-- ===== SECTION 2: KEAMANAN AKUN ===== -->
            <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] overflow-hidden">
                <div class="px-5 py-4 border-b border-[#e2dfda] dark:border-[#2e2e2e] flex items-center gap-2.5">
                    <span class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-[#8f8f8f]" aria-hidden="true">shield</span>
                    <h2 class="text-[15px] font-bold text-[#25292e] dark:text-[#ededed]">Keamanan Akun</h2>
                </div>
                <div class="p-5 space-y-4">
                    <div class="rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#242424] p-4">
                        <h3 class="text-sm font-semibold text-[#25292e] dark:text-[#ededed] flex items-center gap-2">
                            <span class="material-symbols-outlined text-[18px] text-[#666d75] dark:text-[#8f8f8f]" aria-hidden="true">key</span>
                            <span>Ubah Password</span>
                        </h3>
                        <p class="mt-1.5 text-xs leading-relaxed text-[#666d75] dark:text-[#8f8f8f]" role="status">
                            Password dikelola oleh akun DENSO terpusat. Hubungi Admin LMS untuk mengubahnya.
                        </p>
                    </div>

                    <!-- Mutually Exclusive 2FA Card (Sidik Jari WebAuthn OR OTP Email) -->
                    <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4 space-y-3" id="twoFactorCard" data-csrf="<?= e(csrfToken()) ?>">
                        <div class="flex items-start justify-between gap-3">
                            <div class="min-w-0">
                                <h3 class="text-sm font-semibold text-[#25292e] dark:text-[#ededed] flex items-center gap-2">
                                    <span class="material-symbols-outlined text-[18px] text-[#d71920]" aria-hidden="true">security</span>
                                    <span>Verifikasi 2FA (Pilih Salah Satu)</span>
                                </h3>
                                <p class="mt-1 text-xs leading-relaxed text-[#666d75] dark:text-[#8f8f8f]">
                                    Aktifkan salah satu metode setelah login. 3× gagal berturut-turut mengunci akses sementara (5m, 10m, 20m, dst).
                                </p>
                            </div>
                            <span id="twoFactorActiveBadge" class="shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-[#f3f1ee] text-[#666d75] dark:bg-[#242424] dark:text-[#8f8f8f]">Nonaktif</span>
                        </div>

                        <!-- 3-Way Method Selector -->
                        <div class="grid grid-cols-3 gap-1.5 rounded-lg bg-[#f3f1ee] dark:bg-[#121212] p-1">
                            <button type="button" data-dls-action-ignore="true" data-2fa-method="none" class="twofa-tab rounded-md py-1.5 text-[11px] font-semibold transition cursor-pointer">Nonaktif</button>
                            <button type="button" data-dls-action-ignore="true" data-2fa-method="webauthn" class="twofa-tab rounded-md py-1.5 text-[11px] font-semibold transition cursor-pointer">Sidik Jari</button>
                            <button type="button" data-dls-action-ignore="true" data-2fa-method="email_otp" class="twofa-tab rounded-md py-1.5 text-[11px] font-semibold transition cursor-pointer">OTP Email</button>
                        </div>

                        <div id="twoFactorStatusMsg" class="hidden rounded-lg border px-3 py-2 text-xs font-medium" role="status"></div>

                        <!-- Panel: Sidik Jari (WebAuthn) -->
                        <div id="twoFactorWebauthnPanel" class="hidden space-y-2.5 pt-1">
                            <div id="twoFactorDevicesList" class="space-y-2"></div>
                            <div class="flex flex-col sm:flex-row gap-2">
                                <label for="twoFactorDeviceLabel" class="sr-only">Nama perangkat</label>
                                <input type="text" id="twoFactorDeviceLabel" aria-label="Nama perangkat" maxlength="60" placeholder="Nama perangkat (mis. Laptop Chrome)"
                                       class="h-9 flex-1 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-[#f8f7f5] dark:bg-[#121212] px-3 text-xs text-[#25292e] dark:text-[#ededed] outline-none focus:border-[#d71920]">
                                <button type="button" id="btnRegisterFingerprint" data-dls-action-ignore="true"
                                        class="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#d71920] px-3.5 text-xs font-semibold text-white transition hover:bg-[#b8141a] disabled:opacity-50 cursor-pointer">
                                    <span class="material-symbols-outlined text-[16px]">fingerprint</span>
                                    <span>Daftar Sidik Jari</span>
                                </button>
                            </div>
                        </div>

                        <!-- Panel: OTP Email -->
                        <div id="twoFactorEmailPanel" class="hidden space-y-2.5 pt-1">
                            <div class="rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#242424] px-3 py-2.5 text-xs">
                                <p class="text-[#666d75] dark:text-[#8f8f8f]">Kode OTP 6 digit akan dikirim ke email akun:</p>
                                <p id="twoFactorMaskedEmail" class="mt-0.5 font-semibold text-[#25292e] dark:text-[#ededed]">—</p>
                            </div>
                            <div id="twoFactorEmailConfirmBox" class="hidden space-y-2">
                                <div class="flex gap-2">
                                    <label for="twoFactorSetupOtpInput" class="sr-only">Kode OTP 6 digit</label>
                                    <input type="text" id="twoFactorSetupOtpInput" aria-label="Kode OTP 6 digit" inputmode="numeric" maxlength="6" placeholder="6 digit OTP"
                                           class="h-9 flex-1 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-[#f8f7f5] dark:bg-[#121212] px-3 text-center text-sm font-bold tracking-[0.25em] tabular-nums text-[#25292e] dark:text-[#ededed] outline-none focus:border-[#d71920]">
                                    <button type="button" id="btnConfirmEmailOtp" data-dls-action-ignore="true"
                                            class="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer">
                                        Verifikasi &amp; Aktifkan
                                    </button>
                                </div>
                            </div>
                            <button type="button" id="btnEnableEmailOtp" data-dls-action-ignore="true"
                                    class="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#d71920] px-3.5 text-xs font-semibold text-white transition hover:bg-[#b8141a] disabled:opacity-50 cursor-pointer">
                                <span class="material-symbols-outlined text-[16px]">mail</span>
                                <span id="btnEnableEmailOtpText">Kirim OTP Verifikasi ke Email</span>
                            </button>
                        </div>
                    </div>
                </div>
            </section>

            <!-- ===== SECTION 3: TAMPILAN ===== -->
            <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] overflow-hidden">
                <div class="px-5 py-4 border-b border-[#e2dfda] dark:border-[#2e2e2e] flex items-center gap-2.5">
                    <span class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-[#8f8f8f]" aria-hidden="true">palette</span>
                    <h2 class="text-[15px] font-bold text-[#25292e] dark:text-[#ededed]">Tampilan</h2>
                </div>
                <div class="px-5 py-4 flex items-center justify-between gap-4 cursor-pointer hover:bg-[#f8f7f5] dark:hover:bg-[#242424] transition"
                     id="darkModeRow"
                     role="button"
                     tabindex="0"
                     onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();window.toggleStudentTheme && window.toggleStudentTheme();}"
                     onclick="window.toggleStudentTheme && window.toggleStudentTheme()">
                    <div class="flex items-start gap-3.5 min-w-0">
                        <span class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-[#8f8f8f] shrink-0 mt-0.5" id="settingThemeIcon" aria-hidden="true">dark_mode</span>
                        <div>
                            <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Mode Tampilan</p>
                            <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f]" id="settingThemeDesc">Aktifkan tema gelap untuk kenyamanan mata</p>
                        </div>
                    </div>
                    <div class="toggle-track" id="settingDarkToggle" role="switch" aria-checked="false" aria-label="Mode Gelap">
                        <span class="toggle-thumb"></span>
                    </div>
                </div>
                <div class="border-t border-[#f3f1ee] dark:border-[#2e2e2e] px-5 py-4 flex items-center justify-between gap-4">
                    <div class="flex items-start gap-3.5 min-w-0">
                        <span class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-[#8f8f8f] shrink-0 mt-0.5" aria-hidden="true">translate</span>
                        <div>
                            <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]"><?= class_exists('Lang') ? _e('Bahasa Antarmuka') : 'Bahasa Antarmuka' ?></p>
                            <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f]"><?= class_exists('Lang') ? _e('Pilih bahasa tampilan Portal Student') : 'Pilih bahasa tampilan Portal Student' ?></p>
                        </div>
                    </div>
                    <?= class_exists('Lang') ? Lang::switcherHtml() : '' ?>
                </div>
            </section>
            </div>

        </div>
    </main>

    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php'; ?>

    <script src="assets/js/dls-webauthn.js"></script>
    <script src="<?= htmlspecialchars(($base_path ?? '') . 'assets/js/pages/DX_LMS_M_Student_Settings.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_M_Student_Settings.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
</body>

</html>
