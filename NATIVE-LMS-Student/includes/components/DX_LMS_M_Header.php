<?php
/**
 * Header komponen bersama — Student Portal DENSO Learning.
 * Redesign: bersih, tanpa teks "LMS", layout full-width, konsisten di mobile & desktop.
 */
$show_back    = (bool)   ($show_back    ?? false);
$header_title = (string) ($header_title ?? 'Beranda');
$notif_count  = max(0, (int) ($notif_count ?? 0));
$base_path    = (string) ($base_path    ?? '');
$back_url     = (string) ($back_url     ?? '?route=/student/courses');
$headerTitleEscaped = htmlspecialchars($header_title, ENT_QUOTES, 'UTF-8');
$backUrlEscaped     = htmlspecialchars($back_url,     ENT_QUOTES, 'UTF-8');

$hari_list_hdr = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
$bulan_list_hdr = [1 => 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
$current_header_date = "{$hari_list_hdr[(int)date('w')]}, " . date('j') . " {$bulan_list_hdr[(int)date('n')]} " . date('Y');
?>
<style>
@media (max-width: 1023px) {
    #topAppBar .dls-header-title-group[data-mobile-hide="1"] { display: none !important; }
}
</style>
<header class="dls-app-header" id="topAppBar" role="banner">
    <div class="dls-app-header-inner">

        <!-- LEFT: back button + title OR mobile logo -->
        <div class="dls-header-context<?= !$show_back ? ' flex-1' : '' ?>">
            <?php if ($show_back): ?>
                <a class="dls-header-back" href="<?= $backUrlEscaped ?>" aria-label="Kembali">
                    <span class="material-symbols-outlined" aria-hidden="true">arrow_back</span>
                </a>
            <?php else: ?>
                <a class="inline-flex lg:hidden items-center shrink-0" href="?route=/student/courses" aria-label="DENSO Learning — Beranda">
                    <img src="<?= htmlspecialchars($base_path . 'assets/img/icon/denso-vector-logo.png', ENT_QUOTES, 'UTF-8') ?>"
                         alt="Logo DENSO" width="32" height="32" class="w-8 h-8 object-contain shrink-0 dark:hidden">
                    <img src="<?= htmlspecialchars($base_path . 'assets/img/icon/denso-vector-logo-dark.png', ENT_QUOTES, 'UTF-8') ?>"
                         alt="Logo DENSO" width="32" height="32" class="w-8 h-8 object-contain shrink-0 hidden dark:block">
                </a>
            <?php endif; ?>
            <div class="dls-header-title-group"<?= !$show_back ? ' data-mobile-hide="1"' : '' ?>>
                <span class="dls-header-title"><?= $headerTitleEscaped ?></span>
            </div>
            <!-- Tanggal hari ini di header (Desktop) -->
            <div class="dls-header-date hidden lg:flex shrink-0 items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60 text-xs font-semibold text-slate-600 dark:text-slate-300 ml-3">
                <span class="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">calendar_today</span>
                <span><?= $current_header_date ?></span>
            </div>
        </div>

        <?php if (!$show_back): ?>
        <!-- CENTER brand text (mobile only) -->
        <a class="lg:hidden shrink-0 flex flex-col items-center justify-center text-center leading-none no-underline" href="?route=/student/courses" aria-label="DENSO Learning — Beranda" style="gap:2px;margin:0 auto;">
            <span class="font-extrabold tracking-tight text-[13.5px] leading-none" style="color:#DC2626 !important;">DENSO</span>
            <span class="font-bold tracking-[0.14em] text-[9.5px] leading-none" style="color:#0f172a !important;">LEARNING</span>
        </a>
        <?php endif; ?>

        <!-- RIGHT: notifications & role switcher -->
        <div class="flex items-center justify-end gap-2 shrink-0<?= !$show_back ? ' flex-1 lg:flex-none' : '' ?>">
            <?php if (($_SESSION['sso_mode'] ?? '') === 'teacher_student'): ?>
            <form method="post" action="?route=/auth/teacher-mode" class="dls-teacher-mode-return-form">
                <input type="hidden" name="_csrf" value="<?= htmlspecialchars(csrfToken(), ENT_QUOTES, 'UTF-8') ?>">
                <button type="submit" class="dls-header-teacher-mode" aria-label="Kembali ke Portal Teacher" title="Kembali ke Portal Teacher">
                    <span class="material-symbols-outlined" aria-hidden="true">switch_access_shortcut</span>
                    <span class="dls-teacher-mode-return-label">Portal Teacher</span>
                </button>
            </form>
            <?php endif; ?>
            <a href="?route=/student/notifikasi"
               class="dls-header-notifications"
               aria-label="Notifikasi<?= $notif_count > 0 ? ', ' . $notif_count . ' belum dibaca' : '' ?>"
               title="Notifikasi">
                <span class="material-symbols-outlined" aria-hidden="true">notifications</span>
                <span data-notification-count class="dls-notification-count" aria-hidden="true"<?= $notif_count > 0 ? '' : ' hidden' ?>><?= $notif_count > 99 ? '99+' : $notif_count ?></span>
            </a>
        </div>

    </div>
</header>
