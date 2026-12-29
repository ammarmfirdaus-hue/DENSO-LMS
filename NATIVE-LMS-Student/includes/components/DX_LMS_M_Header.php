<?php

// Renders the shared top application bar across Student portal views.
function dlsRenderComponentDxLmsMHeader(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $show_back    = (bool)   ($show_back    ?? false);
    $header_title = (string) ($header_title ?? 'Home');
    $notif_count  = max(0, (int) ($notif_count ?? 0));
    $base_path    = (string) ($base_path    ?? '');
    $back_url     = (string) ($back_url     ?? '?route=/student');
    $headerTitleEscaped = htmlspecialchars($header_title, ENT_QUOTES, 'UTF-8');
    $backUrlEscaped     = htmlspecialchars($back_url, ENT_QUOTES, 'UTF-8');
    ?>
<header class="dls-app-header se-topbar" id="topAppBar" role="banner">
    <div class="se-topbar-inner">

        <!-- LEFT: Back / Sidebar Toggle + Bold Page Title -->
        <div class="se-topbar-left">
            <?php if ($show_back) : ?>
                <a class="se-icon-btn" href="<?= $backUrlEscaped ?>" aria-label="Kembali" title="Kembali">
                    <span class="material-symbols-outlined" aria-hidden="true">arrow_back</span>
                </a>
            <?php else : ?>
                <button type="button"
                        class="se-icon-btn se-topbar-hide-sm"
                        data-dls-action-ignore="true"
                        onclick="if(typeof window.toggleStudentSidebar==='function'){window.toggleStudentSidebar();}else{document.body.classList.toggle('dls-sidebar-collapsed');}"
                        aria-label="Toggle Sidebar"
                        title="Toggle Sidebar">
                    <span class="material-symbols-outlined" aria-hidden="true">menu</span>
                </button>
                <a class="inline-flex lg:hidden items-center shrink-0" href="?route=/student" aria-label="DENSO Learning">
                    <img src="<?= htmlspecialchars($base_path . 'assets/img/icon/denso-vector-logo.png', ENT_QUOTES, 'UTF-8') ?>"
                         alt="Logo DENSO" width="28" height="28" class="size-7 object-contain shrink-0 dark:hidden">
                    <img src="<?= htmlspecialchars($base_path . 'assets/img/icon/denso-vector-logo-dark.png', ENT_QUOTES, 'UTF-8') ?>"
                         alt="Logo DENSO" width="28" height="28" class="size-7 object-contain shrink-0 hidden dark:block">
                </a>
            <?php endif; ?>
            <h1 class="se-page-title"><?= class_exists('Lang') ? Lang::esc($header_title) : $headerTitleEscaped ?></h1>
        </div>

        <!-- RIGHT: Language Switcher + Utility Icons (Notifikasi, Pengaturan, Ganti Mode) -->
        <div class="se-topbar-actions">
            <?php if (class_exists('Lang')) {
                echo Lang::switcherHtml('mr-0.5');
            } ?>
            <?php if (($_SESSION['sso_mode'] ?? '') === 'teacher_student') : ?>
            <form method="post" action="?route=/auth/teacher-mode" class="inline-flex">
                <input type="hidden" name="_csrf" value="<?= htmlspecialchars(csrfToken(), ENT_QUOTES, 'UTF-8') ?>">
                <button type="submit" class="se-pill-soft cursor-pointer" title="Kembali ke Portal Teacher">
                    <span class="material-symbols-outlined" style="font-size:16px;" aria-hidden="true">switch_access_shortcut</span>
                    <span class="hidden md:inline">Portal Teacher</span>
                </button>
            </form>
            <?php endif; ?>

            <a href="?route=/student/notifikasi"
               class="se-icon-btn se-icon-btn-red"
               aria-label="Notifikasi<?= $notif_count > 0 ? ', ' . $notif_count . ' belum dibaca' : '' ?>"
               title="Notifikasi">
                <span class="material-symbols-outlined" aria-hidden="true">notifications</span>
                <span data-notification-count class="se-notif-badge" aria-hidden="true"<?= $notif_count > 0 ? '' : ' hidden' ?>><?= $notif_count > 99 ? '99+' : $notif_count ?></span>
            </a>

            <a href="?route=/student/profil/pengaturan"
               class="se-icon-btn se-icon-btn-red"
               aria-label="Pengaturan"
               title="Pengaturan">
                <span class="material-symbols-outlined" aria-hidden="true">settings</span>
            </a>

            <button type="button"
                    id="headerThemeToggleBtn"
                    class="se-icon-btn se-icon-btn-red"
                    data-dls-action-ignore="true"
                    onclick="if(window.DLS_Theme){var n=window.DLS_Theme.toggle();var ic=this.querySelector('span');if(ic)ic.textContent=n==='dark'?'light_mode':'dark_mode';}"
                    aria-label="Ganti Mode Tampilan"
                    title="Ganti Mode">
                <span class="material-symbols-outlined" aria-hidden="true">dark_mode</span>
            </button>
        </div>
        <script>
        (function(){
            var ic=document.querySelector('#headerThemeToggleBtn span');
            if(ic&&document.documentElement.classList.contains('dark')) ic.textContent='light_mode';
            window.addEventListener('dls_theme_change',function(e){
                if(ic) ic.textContent=(e&&e.detail&&e.detail.theme==='dark')?'light_mode':'dark_mode';
            });
        })();
        </script>

    </div>
</header>
    <?php
}

