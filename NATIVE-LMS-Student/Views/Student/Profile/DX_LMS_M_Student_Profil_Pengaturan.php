<?php
/**
 * Tampilan Pengaturan Akun - Employee Account Center
 *
 * Halaman pengaturan yang berisi: keamanan akun (ubah password, riwayat login),
 * preferensi notifikasi, tampilan, dan privasi.
 */
$active_tab = 'profil';
$p = $profile ?? [];
$lh = $loginHistory ?? [];
?>
<!DOCTYPE html>
<html lang="id">

<head>
    <?php
    $page_title = 'Pengaturan | DENSO Learning';
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php';
    ?>
    <style>
        .pb-safe {
            padding-bottom: env(safe-area-inset-bottom, 20px);
        }

        .pt-safe {
            padding-top: env(safe-area-inset-top, 44px);
        }

        /* Custom toggle */
        .toggle-track {
            width: 44px;
            height: 24px;
            border-radius: 9999px;
            position: relative;
            cursor: pointer;
            transition: background-color 0.2s;
        }

        .toggle-track.active {
            background-color: #DC2626;
        }

        .toggle-track:not(.active) {
            background-color: #D4D4D4;
        }

        .toggle-thumb {
            width: 20px;
            height: 20px;
            border-radius: 50%;
            background: white;
            position: absolute;
            top: 2px;
            left: 2px;
            transition: transform 0.2s;
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
        }

        .toggle-track.active .toggle-thumb {
            transform: translateX(20px);
        }
    </style>
</head>

<body class="dls-app-shell bg-background text-on-background min-h-screen flex flex-col font-body-md antialiased pt-safe">
    <!-- TopAppBar -->
    <?php
    $header_title = 'Pengaturan';
    $show_back = true;
    $back_url = '?route=/student/profil';
    $notif_count = isset($stats['unread_notifs']) ? $stats['unread_notifs'] : 0;
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php';
    ?>

    <!-- Main Content -->
    <main class="dls-main flex-1 px-container-margin py-5 flex flex-col gap-5 pb-32 mt-14 lg:ml-[240px] lg:w-[calc(100%-240px)]">
        <div class="w-full max-w-none flex flex-col gap-5">

            <!-- ===== SECTION 1: KEAMANAN AKUN ===== -->
            <section class="bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/30 overflow-hidden">
                <div class="p-4 border-b border-outline-variant/20 flex items-center gap-2">
                    <span class="material-symbols-outlined text-primary text-[14px]" style="font-variation-settings:'FILL' 1;">shield</span>
                    <h2 class="font-headline-sm text-on-surface font-bold text-[14px]">Keamanan Akun</h2>
                </div>
                <div class="p-4 flex flex-col gap-4">
                    <!-- Change Password Form -->
                    <div class="bg-surface-container/30 rounded-xl p-4">
                        <h3 class="text-[14px] font-semibold text-on-surface mb-3 flex items-center gap-2">
                            <span class="material-symbols-outlined text-[14px] text-secondary">key</span>
                            Ubah Password
                        </h3>
                        <p class="dls-feature-note" role="status">Password dikelola oleh akun DENSO terpusat. Hubungi Admin LMS untuk mengubahnya.</p>
                        
                    </div>

                    <!-- Logout All Devices -->
                    <div class="flex items-center justify-between p-3.5 bg-surface-container/30 rounded-xl">
                        <div class="flex items-center gap-3">
                            <span class="material-symbols-outlined text-[14px] text-error" style="font-variation-settings:'FILL' 0;">devices</span>
                            <div>
                                <p class="text-[14px] text-on-surface font-semibold">Logout Semua Perangkat</p>
                                <p class="text-[14px] text-on-surface-variant">Keluar dari semua perangkat yang terhubung</p>
                            </div>
                        </div>
                        <button type="button" disabled class="text-error font-label-sm font-bold bg-error/8 px-3 py-1.5 rounded-lg">
                            Belum tersedia
                        </button>
                    </div>

                    <!-- Login History -->
                    <div>
                        <h3 class="text-[14px] font-semibold text-on-surface mb-3 flex items-center gap-2">
                            <span class="material-symbols-outlined text-[14px] text-on-surface-variant">history</span>
                            Riwayat Login (5 Terakhir)
                        </h3>
                        <div class="flex flex-col gap-2">
                            <?php if (empty($lh)): ?><p class="dls-feature-note">Riwayat perangkat belum tersedia pada portal ini.</p><?php endif; ?>
                            <?php foreach ($lh as $login): ?>
                            <div class="flex items-start gap-3 p-3 bg-surface-container/20 rounded-xl border border-outline-variant/15 <?= $login[
                                'current'
                            ]
                                ? 'border-primary/20 bg-primary/[0.02]'
                                : '' ?>">
                                <span class="material-symbols-outlined text-[14px] mt-0.5 shrink-0 <?= $login['current']
                                    ? 'text-primary'
                                    : 'text-on-surface-variant' ?>" style="font-variation-settings:'FILL' 0;">
                                    <?= str_contains($login['device'], 'iPhone') ||
                                    str_contains($login['device'], 'Android')
                                        ? 'smartphone'
                                        : 'computer' ?>
                                </span>
                                <div class="flex-1 min-w-0">
                                    <div class="flex items-center gap-2">
                                        <p class="text-[14px] text-on-surface font-semibold truncate"><?= e(
                                            $login['device'],
                                        ) ?></p>
                                        <?php if ($login['current']): ?>
                                        <span class="text-[9px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded-full shrink-0">SAAT INI</span>
                                        <?php endif; ?>
                                    </div>
                                    <p class="text-[14px] text-on-surface-variant mt-0.5"><?= e(
                                        $login['time'],
                                    ) ?> · <?= e($login['location']) ?></p>
                                    <p class="text-[14px] text-on-surface-variant/60">IP: <?= e($login['ip']) ?></p>
                                </div>
                            </div>
                            <?php endforeach; ?>
                        </div>
                    </div>
                </div>
            </section>

            <!-- ===== SECTION 2: PREFERENSI NOTIFIKASI ===== -->
            <section class="bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/30 overflow-hidden">
                <div class="p-4 border-b border-outline-variant/20 flex items-center gap-2">
                    <span class="material-symbols-outlined text-primary text-[14px]" style="font-variation-settings:'FILL' 1;">notifications</span>
                    <h2 class="font-headline-sm text-on-surface font-bold text-[14px]">Preferensi Notifikasi</h2>
                </div>
                <div class="p-4 flex flex-col gap-1">
                    <?php
                    $notifPrefs = [
                        [
                            'id' => 'notif_course',
                            'icon' => 'school',
                            'label' => 'Notifikasi Course Baru',
                            'desc' => 'Diberitahu saat ditugaskan course baru',
                            'default' => true,
                        ],
                        [
                            'id' => 'notif_remind',
                            'icon' => 'alarm',
                            'label' => 'Pengingat Belajar',
                            'desc' => 'Reminder untuk melanjutkan course yang tertunda',
                            'default' => true,
                        ],
                        [
                            'id' => 'notif_quiz',
                            'icon' => 'assignment_turned_in',
                            'label' => 'Hasil Quiz & Assessment',
                            'desc' => 'Pemberitahuan saat hasil quiz/assessment keluar',
                            'default' => true,
                        ],
                        [
                            'id' => 'notif_system',
                            'icon' => 'campaign',
                            'label' => 'Pengumuman Sistem',
                            'desc' => 'Pemeliharaan server, update, dan info penting',
                            'default' => true,
                        ],
                        [
                            'id' => 'notif_forum',
                            'icon' => 'forum',
                            'label' => 'Forum Diskusi',
                            'desc' => 'Balasan dan mention di forum diskusi',
                            'default' => false,
                        ],
                    ];
                    foreach ($notifPrefs as $np): ?>
                    <div class="flex items-center justify-between p-3 rounded-xl hover:bg-surface-container/20 transition-colors">
                        <div class="flex items-center gap-3 flex-1 min-w-0">
                            <span class="material-symbols-outlined text-[14px] text-on-surface-variant shrink-0" style="font-variation-settings:'FILL' 0;"><?= $np[
                                'icon'
                            ] ?></span>
                            <div class="min-w-0">
                                <p class="text-[14px] text-on-surface font-semibold"><?= $np['label'] ?></p>
                                <p class="text-[14px] text-on-surface-variant truncate"><?= $np['desc'] ?></p>
                            </div>
                        </div>
                        <div class="toggle-track <?= $np['default']
                            ? 'active'
                            : '' ?> shrink-0 ml-3" data-notif-pref="<?= e($np['label']) ?>" onclick="this.classList.toggle('active'); if (window.DLS && window.DLS.toast) { window.DLS.toast(this.dataset.notifPref + (this.classList.contains('active') ? ' diaktifkan' : ' dinonaktifkan'), 'info'); }" role="switch" aria-label="<?= $np[
     'label'
 ] ?>">
                            <div class="toggle-thumb"></div>
                        </div>
                    </div>
                    <?php endforeach;
                    ?>
                </div>
            </section>

            <!-- ===== SECTION 3: TAMPILAN ===== -->
            <section class="bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/30 overflow-hidden">
                <div class="p-4 border-b border-outline-variant/20 flex items-center gap-2">
                    <span class="material-symbols-outlined text-primary text-[14px]" style="font-variation-settings:'FILL' 1;">palette</span>
                    <h2 class="font-headline-sm text-on-surface font-bold text-[14px]">Tampilan</h2>
                </div>
                <div class="p-4 flex flex-col gap-1">
                    <!-- Dark Mode Toggle -->
                    <div class="flex items-center justify-between p-3 rounded-xl hover:bg-surface-container/20 transition-colors cursor-pointer" id="darkModeRow" onclick="window.toggleStudentTheme && window.toggleStudentTheme()">
                        <div class="flex items-center gap-3">
                            <span class="material-symbols-outlined text-[14px] text-on-surface-variant" id="settingThemeIcon" style="font-variation-settings:'FILL' 0;">dark_mode</span>
                            <div>
                                <p class="text-[14px] text-on-surface font-semibold">Mode Tampilan</p>
                                <p class="text-[14px] text-on-surface-variant" id="settingThemeDesc">Aktifkan tema gelap untuk kenyamanan mata</p>
                            </div>
                        </div>
                        <div class="toggle-track shrink-0 ml-3" id="settingDarkToggle" role="switch" aria-label="Mode Gelap">
                            <div class="toggle-thumb"></div>
                        </div>
                    </div>
                </div>
            </section>
            <script>
            (function() {
                function syncSettingThemeUI() {
                    var isDark = document.documentElement.classList.contains('dark');
                    var toggle = document.getElementById('settingDarkToggle');
                    var icon = document.getElementById('settingThemeIcon');
                    var desc = document.getElementById('settingThemeDesc');
                    if (toggle) { toggle.classList.toggle('active', isDark); }
                    if (icon) { icon.textContent = isDark ? 'light_mode' : 'dark_mode'; }
                    if (desc) { desc.textContent = isDark ? 'Tema gelap aktif' : 'Aktifkan tema gelap untuk kenyamanan mata'; }
                }
                document.addEventListener('DOMContentLoaded', syncSettingThemeUI);
                window.addEventListener('dls_theme_change', syncSettingThemeUI);
            })();
            </script>

        </div><!-- /max-w-3xl -->
    </main>

    <!-- Bottom Nav -->
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php'; ?>

    <!-- SweetAlert2 & DLS Helpers (loaded with defer for optimal performance) -->
    <script src="assets/js/DX_LMS_M_SweetAlert2.min.js" defer></script>
    <script src="assets/js/DX_LMS_M_Helpers.js" defer></script>

</body>

</html>
