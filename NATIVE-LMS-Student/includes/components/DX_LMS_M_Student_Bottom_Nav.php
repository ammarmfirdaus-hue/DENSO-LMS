<?php

/**
 * Komponen Navigasi Bawah (Bottom Navigation Bar) & Sidebar Desktop — DLS.
 *
 * Menyajikan navigasi responsif: bottom bar di mobile dan sidebar di desktop.
 */

// Fetches a stored avatar path from MySQL for the active student.
function dlsFetchAvatarPathFromDb(string $studentNpk): string
{
    $photoPath = '';
    $hasId = !empty($_SESSION['student_id']);
    if (defined('APP_ROOT') && ($hasId || ($studentNpk !== '' && $studentNpk !== 'Student'))) {
        try {
            require_once APP_ROOT . '/includes/config/Database.php';
            $sql = $hasId
                ? 'SELECT avatar_path FROM student_accounts WHERE student_id = ? LIMIT 1'
                : 'SELECT avatar_path FROM student_accounts WHERE npk = ? LIMIT 1';
            $stmt = db()->prepare($sql);
            $stmt->execute([$hasId ? (int) $_SESSION['student_id'] : $studentNpk]);
            $photoPath = trim((string) ($stmt->fetchColumn() ?: ''));
        } catch (Throwable) {
            $photoPath = '';
        }
    }
    return $photoPath;
}

// Resolves a fresh student avatar URL from DB or session.
function dlsResolveStudentAvatarPhoto(string $studentNpk): string
{
    $photo = dlsFetchAvatarPathFromDb($studentNpk);
    if ($photo === '') {
        $photo = trim((string) ($_SESSION['user']['photo_url'] ?? ''));
    }
    if ($photo !== '' && !preg_match('#^(https?:)?//#i', $photo) && !str_starts_with($photo, '/uploads/')) {
        $defaultApiUrl = defined('SSO_API_URL') ? (string) SSO_API_URL : '';
        if (function_exists('dlsBrowserApiBase')) {
            $defaultApiUrl = dlsBrowserApiBase();
        }
        $apiBase = rtrim((string) (getenv('ADMIN_API_BASE_URL') ?: $defaultApiUrl), '/');
        $photo = $apiBase . (str_starts_with($photo, '/') ? $photo : '/' . $photo);
    }
    return $photo;
}

// Builds two-letter initials from a student name.
function dlsBuildStudentInitials(string $studentName): string
{
    $parts = preg_split('/\s+/', trim($studentName)) ?: [];
    $initials = '';
    foreach (array_slice($parts, 0, 2) as $sp) {
        if ($sp !== '') {
            $initials .= strtoupper(mb_substr($sp, 0, 1));
        }
    }
    return $initials !== '' ? $initials : 'ST';
}

// Renders the mobile-only bottom-sheet menu trigger (IG-style avatar + red dot + label).
function dlsRenderBottomNavProfileTrigger(
    string $activeTab,
    bool $showNotifDot,
    string|int $notifCountText,
    string $hiddenAttr,
    string $sbPhoto = '',
    string $sbInitials = 'ST'
): void {
    $isActive = $activeTab === 'profil';
    $isMenuActive = in_array($activeTab, ['riwayat', 'notifikasi', 'profil'], true);
    ?>
    <button type="button"
       class="dls-mobile-profile-trigger <?= $isMenuActive ? 'is-active' : '' ?>"
       id="nav-profil"
       onclick="window.toggleStudentMobileProfileMenu()"
       title="Menu"
       aria-label="Menu"
       aria-haspopup="true"
       aria-expanded="false"
        <?= $isActive ? 'aria-current="page"' : '' ?>
       aria-controls="studentMobileProfileDropup">
        <span class="dls-nav-icon-pill">
            <span class="dls-nav-avatar-ring<?= $isMenuActive ? ' is-active' : '' ?>" aria-hidden="true">
                <?php if ($sbPhoto !== '') : ?>
                    <img
                        src="<?= htmlspecialchars($sbPhoto, ENT_QUOTES, 'UTF-8') ?>"
                        alt=""
                        width="22"
                        height="22"
                        class="dls-nav-avatar-img"
                        loading="lazy"
                        decoding="async"
                        data-img-fallback="remove-show-next">
                <?php endif; ?>
                <span class="dls-nav-avatar-fallback"<?= $sbPhoto !== '' ? ' style="display:none;"' : '' ?>><?= htmlspecialchars($sbInitials, ENT_QUOTES, 'UTF-8') ?></span>
            </span>
            <span data-notification-count class="dls-profile-nav-badge" aria-hidden="true"<?= $showNotifDot ? '' : $hiddenAttr ?>><?= $notifCountText ?></span>
        </span>
        <span class="dls-nav-label">Menu</span>
    </button>
    <?php
}

// Renders a single navigation anchor item for both desktop sidebar and mobile bottom bar.
function dlsRenderBottomNavLink(array $tab, string $activeTab, bool $showNotifDot, string|int $notifCountText, string $hiddenAttr, array $mobileShortLabels): void
{
    $isActive = $activeTab === $tab['id'];
    $activeClass = $isActive
        ? 'is-active text-primary dark:text-primary-fixed bg-primary-container-light lg:bg-transparent font-semibold'
        : 'text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-high dark:hover:bg-surface-variant';
    $tabNavPrefix = $tab['id'] === 'notifikasi' ? 'dls-mobile-nav-notifications ' : '';
    $tabNavCls = $tabNavPrefix . 'dls-nav-item flex-1 lg:flex-none flex flex-col lg:flex-row items-center '
        . 'lg:justify-start justify-center rounded-xl py-2 lg:w-full transition-transform duration-200 '
        . 'active:scale-95 relative ' . $activeClass;
    $labelEsc = htmlspecialchars($tab['label'], ENT_QUOTES, 'UTF-8');
    $shortLabel = $mobileShortLabels[$tab['id']] ?? null;
    ?>
    <a href="<?= $tab['href'] ?>"
       class="<?= $tabNavCls ?>"
       id="nav-<?= $tab['id'] ?>"
       title="<?= $labelEsc ?>"
       aria-label="<?= $tab['label'] ?>"<?= $isActive ? ' aria-current="page"' : '' ?>>
        <span class="dls-nav-icon-pill">
            <span class="material-symbols-outlined dls-nav-icon-default text-[20px] mb-1 lg:mb-0"
                  style="font-variation-settings: 'FILL' <?= $isActive ? '1' : '0' ?>;"
            ><?= $tab['icon'] ?></span>
        </span>
        <?php if ($tab['id'] === 'catalog') : ?>
        <span class="material-symbols-outlined dls-nav-icon-center" aria-hidden="true">explore</span>
        <?php endif; ?>
        <span class="dls-nav-label whitespace-nowrap"><?php
        if ($shortLabel !== null) :
            ?><span class="lg:hidden"><?= $shortLabel ?></span><span class="hidden lg:inline"><?= $labelEsc ?></span><?php
        else :
            ?><?= $labelEsc ?><?php
        endif; ?></span>
        <span class="dls-nav-active-dot" aria-hidden="true"></span>

        <?php if ($tab['id'] === 'notifikasi') : ?>
        <span data-notification-count class="dls-sidebar-notif-pill" aria-hidden="true"<?= $showNotifDot ? '' : $hiddenAttr ?>><?= $notifCountText ?></span>
        <?php endif; ?>
    </a>
    <?php
}

// Renders individual navigation links and the mobile menu trigger button.
function dlsRenderBottomNavTabs(
    array $tabs,
    string $activeTab,
    int $notifCount,
    string $hiddenAttr,
    string $sbPhoto = '',
    string $sbInitials = 'ST'
): void {
    $notifCountText = $notifCount > 99 ? '99+' : $notifCount;
    $showNotifDot = ($notifCount > 0 && $activeTab !== 'notifikasi');
    $mobileShortLabels = ['beranda' => 'Beranda', 'course' => 'Kursus', 'catalog' => 'Katalog', 'nilai' => 'Nilai'];

    foreach ($tabs as $tab) {
        if ($tab['id'] === 'profil') {
            dlsRenderBottomNavProfileTrigger($activeTab, $showNotifDot, $notifCountText, $hiddenAttr, $sbPhoto, $sbInitials);
        } else {
            dlsRenderBottomNavLink($tab, $activeTab, $showNotifDot, $notifCountText, $hiddenAttr, $mobileShortLabels);
        }
    }
}

// Renders the mobile bottom-sheet profile & quick menu drawer.
function dlsRenderMobileProfileMenu(array $menuVars): void
{
    $activeTab = $menuVars['active_tab'];
    $notifCount = $menuVars['notif_count'];
    $hiddenAttr = $menuVars['hidden_attr'];
    $tilePadding = ' px-2 py-2 text-[11.5px] font-semibold';
    $menuTileBaseCls = 'flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl border ';
    $menuTileIdleCls = 'border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] text-[#25292e] dark:text-slate-100';
    $menuTileActiveCls = 'border-[#fecdd3] bg-[#fff1f2] text-[#d71920]';

    $riwayatTileCls = $menuTileBaseCls . ($activeTab === 'riwayat' ? $menuTileActiveCls : $menuTileIdleCls) . $tilePadding;
    $notifTileCls = 'relative ' . $menuTileBaseCls . ($activeTab === 'notifikasi' ? $menuTileActiveCls : $menuTileIdleCls) . $tilePadding;
    $mobileMenuNotifHidden = ($notifCount > 0 && $activeTab !== 'notifikasi') ? '' : $hiddenAttr;
    $mobileMenuNotifText = $notifCount > 99 ? '99+' : $notifCount;
    $menuLinkCls = 'flex min-h-10 items-center gap-3 rounded-xl px-3 py-1.5 text-sm font-medium '
        . 'text-[#25292e] dark:text-slate-100 hover:bg-[#f8f7f5] dark:hover:bg-[#242424]';
    $themeBtnCls = 'flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border '
        . 'border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#242424] px-3 text-xs '
        . 'font-semibold text-[#25292e] dark:text-slate-100';
    $logoutBtnCls = 'flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border '
        . 'border-[#fecdd3] bg-[#fff1f2] dark:bg-red-950/30 px-3 text-xs font-semibold text-[#d71920]';
    $mobileAvatarWrapCls = 'relative flex size-10 shrink-0 items-center justify-center overflow-hidden '
        . 'rounded-full border border-[#fecdd3] bg-[#fff1f2] text-sm font-bold text-[#d71920]';
    $sbPhoto = $menuVars['sb_photo'];
    ?>
    <div id="studentMobileMenuBackdrop" class="dls-mobile-menu-backdrop hidden" aria-hidden="true"></div>
    <div id="studentMobileProfileDropup" class="dls-mobile-profile-menu hidden flex-col gap-2" role="menu" aria-label="Menu & Profil">
        <div class="mx-auto mb-0.5 h-1 w-10 rounded-full bg-[#e2dfda] dark:bg-[#3f3f3f]" aria-hidden="true"></div>
        <a href="?route=/student/profil" class="flex items-center justify-between gap-3 rounded-xl bg-[#f8f7f5] dark:bg-[#242424] px-3 py-2.5 transition hover:border-[#d71920]" role="menuitem">
            <div class="flex items-center gap-3 min-w-0">
                <div class="<?= $mobileAvatarWrapCls ?>">
                    <?php if ($sbPhoto !== '') : ?>
                        <img
                            src="<?= htmlspecialchars($sbPhoto, ENT_QUOTES, 'UTF-8') ?>"
                            alt=""
                            class="absolute inset-0 size-full rounded-full object-cover"
                            loading="lazy"
                            data-img-fallback="remove-show-next">
                    <?php endif; ?>
                    <span<?= $sbPhoto !== '' ? ' style="display:none;"' : '' ?>><?= htmlspecialchars($menuVars['sb_initials'], ENT_QUOTES, 'UTF-8') ?></span>
                </div>
                <div class="min-w-0">
                    <p class="truncate text-sm font-bold text-[#25292e] dark:text-white"><?= htmlspecialchars($menuVars['student_name'], ENT_QUOTES, 'UTF-8') ?></p>
                    <p class="truncate text-xs text-[#666d75] dark:text-slate-400">NPK <?= htmlspecialchars($menuVars['student_npk'], ENT_QUOTES, 'UTF-8') ?> &middot; Profil</p>
                </div>
            </div>
            <span class="material-symbols-outlined shrink-0 text-[18px] text-[#8f8f8f]" aria-hidden="true">chevron_right</span>
        </a>
        <div class="grid grid-cols-2 gap-2">
            <a href="?route=/student/riwayat" class="<?= $riwayatTileCls ?>" role="menuitem">
                <span class="material-symbols-outlined text-[20px] text-[#d71920]" aria-hidden="true">history</span>
                <span>Riwayat</span>
            </a>
            <a href="?route=/student/notifikasi" class="<?= $notifTileCls ?>" role="menuitem">
                <span class="material-symbols-outlined text-[20px] text-[#d71920]" aria-hidden="true">notifications</span>
                <span class="truncate">Notifikasi</span>
                <span data-notification-count class="dls-mobile-profile-unread absolute right-1.5 top-1.5"<?= $mobileMenuNotifHidden ?>><?= $mobileMenuNotifText ?></span>
            </a>
        </div>
        <div class="flex flex-col gap-0.5 border-t border-[#e2dfda] dark:border-[#2e2e2e] pt-1.5">
            <a href="?route=/student/profil/pengaturan" class="<?= $menuLinkCls ?>" role="menuitem">
                <span class="material-symbols-outlined text-[19px] text-[#666d75]" aria-hidden="true">settings</span>
                <span>Pengaturan</span>
            </a>
            <a href="?route=/student/profil/bantuan" class="<?= $menuLinkCls ?>" role="menuitem">
                <span class="material-symbols-outlined text-[19px] text-[#666d75]" aria-hidden="true">help</span>
                <span>Bantuan</span>
            </a>
            <div class="grid grid-cols-2 gap-2 pt-1.5">
                <button type="button" onclick="window.toggleStudentTheme()" class="<?= $themeBtnCls ?>" role="menuitem">
                    <span id="mobileMenuThemeIcon" class="material-symbols-outlined text-[18px] text-[#666d75] dark:text-[#b8b8b8]" aria-hidden="true">dark_mode</span>
                    <span id="mobileMenuThemeLabel">Ganti Tema</span>
                </button>
                <button type="button" onclick="window.confirmStudentLogout()" class="<?= $logoutBtnCls ?>" role="menuitem">
                    <span class="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>
                    <span>Keluar</span>
                </button>
            </div>
        </div>
    </div>
    <?php
}

// Renders the shared Student bottom navigation bar, desktop sidebar, footer, and chat widget.
function dlsRenderComponentDxLmsMStudentBottomNav(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $activeTab = (string) ($active_tab ?? 'course');
    $basePath = (string) ($base_path ?? '');
    $notifCountVal = (int) ($notif_count ?? 0);
    $studentName = (string) ($_SESSION['student_name'] ?? ($_SESSION['user']['name'] ?? 'Siswa DENSO'));
    $studentNpk = (string) ($_SESSION['student_npk'] ?? ($_SESSION['user']['npk'] ?? 'Student'));

    $tabSpecs = [
        ['beranda', 'dashboard', 'Beranda', ''],
        ['course', 'menu_book', 'Kursus Saya', '/courses'],
        ['catalog', 'explore', 'Katalog', '/catalog'],
        ['nilai', 'workspace_premium', 'Nilai', '/nilai'],
        ['riwayat', 'history', 'Riwayat', '/riwayat'],
        ['notifikasi', 'notifications', 'Notifikasi', '/notifikasi'],
        ['profil', 'person', 'Profile', '/profil'],
    ];
    $tabs = array_map(
        static fn (array $spec): array => [
            'id' => $spec[0],
            'icon' => $spec[1],
            'label' => $spec[2],
            'href' => '?route=/student' . $spec[3],
        ],
        $tabSpecs
    );

    $sbFirstName = trim((string) explode(' ', trim($studentName))[0]);
    $sbInitials = dlsBuildStudentInitials($studentName);
    $sbPhoto = dlsResolveStudentAvatarPhoto($studentNpk);
    $hiddenAttr = ' hidden';

    $bottomNavCls = 'fixed bottom-0 left-0 w-full z-50 flex items-stretch px-0 h-[76px] '
        . 'shadow-[0_-4px_12px_0_rgba(0,0,0,0.05)] dark:shadow-none bg-surface dark:bg-on-background '
        . 'rounded-t-xl lg:h-screen lg:flex-col lg:justify-start lg:top-0 lg:left-0 lg:rounded-none '
        . 'border-t border-outline-variant dark:border-outline lg:border-t-0 lg:p-5 lg:gap-1.5 '
        . 'transition-all duration-300';
    $logoLightSrc = htmlspecialchars($basePath . 'assets/img/icon/denso-vector-logo.png', ENT_QUOTES, 'UTF-8');
    $logoDarkSrc = htmlspecialchars($basePath . 'assets/img/icon/denso-vector-logo-dark.png', ENT_QUOTES, 'UTF-8');
    $brandTitleCls = 'whitespace-nowrap text-[12.5px] font-extrabold tracking-tight';
    $desktopLogoutCls = 'flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 '
        . 'text-[12.5px] font-semibold text-[#d71920] hover:bg-[#fff1f2] dark:hover:bg-red-950/40 '
        . 'transition cursor-pointer';
    ?>
<form id="studentNavLogoutForm" class="hidden" method="POST" action="?route=/auth/logout" aria-hidden="true">
    <input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>">
</form>
<nav class="<?= $bottomNavCls ?>" id="bottomNavBar" data-dls-action-ignore="true" data-dls-spin-ignore="true">
    <div class="dls-nav-notch-bg lg:hidden" aria-hidden="true">
        <span class="dls-nav-notch-wing dls-nav-notch-left"></span>
        <svg class="dls-nav-notch-svg" viewBox="0 0 96 62" fill="none" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none">
            <path class="dls-nav-notch-path" d="M0 0C16 0 18 32 48 32C78 32 80 0 96 0V62H0V0Z"/>
        </svg>
        <span class="dls-nav-notch-wing dls-nav-notch-right"></span>
    </div>
    <div class="dls-sidebar-brand-row hidden lg:flex items-center justify-start gap-2 pb-2 pt-1">
        <a href="?route=/student" class="dls-nav-brand flex items-center gap-2 min-w-0 text-decoration-none" id="dlsNavBrand">
            <img src="<?= $logoLightSrc ?>" alt="Logo DENSO" width="28" height="28" class="size-7 object-contain shrink-0 dark:hidden">
            <img src="<?= $logoDarkSrc ?>" alt="Logo DENSO" width="28" height="28" class="size-7 object-contain shrink-0 hidden dark:block">
            <strong class="<?= $brandTitleCls ?>"><span style="color:var(--se-primary-text);">DENSO</span> <span class="text-[#111111] dark:text-[#ededed]">LEARNING</span></strong>
        </a>
    </div>

    <a href="?route=/student/profil" class="se-sidebar-profile transition hover:opacity-90" title="Buka Profil Saya">
        <div class="se-avatar-ring" aria-hidden="true">
            <?php if ($sbPhoto !== '') : ?>
                <img
                    src="<?= htmlspecialchars($sbPhoto, ENT_QUOTES, 'UTF-8') ?>"
                    alt=""
                    width="40"
                    height="40"
                    class="se-avatar-photo"
                    loading="lazy"
                    decoding="async"
                    data-img-fallback="remove-show-next">
            <?php endif; ?>
            <span class="se-avatar-inner"<?= $sbPhoto !== '' ? ' style="display:none;"' : '' ?>><?= htmlspecialchars($sbInitials, ENT_QUOTES, 'UTF-8') ?></span>
        </div>
        <p class="se-hello-text">Hello, <?= htmlspecialchars($sbFirstName, ENT_QUOTES, 'UTF-8') ?></p>
        <p class="se-role-sub">NPK <?= htmlspecialchars($studentNpk, ENT_QUOTES, 'UTF-8') ?></p>
    </a>

    <?php
    dlsRenderBottomNavTabs($tabs, $activeTab, $notifCountVal, $hiddenAttr, $sbPhoto, $sbInitials);
    ?>

    <div class="hidden lg:flex flex-col mt-auto w-full pt-2 border-t border-[#e2dfda] dark:border-[#2e2e2e]">
        <button type="button" onclick="window.confirmStudentLogout()" class="<?= $desktopLogoutCls ?>" title="Keluar Akun">
            <span class="material-symbols-outlined text-[18px]">logout</span>
            <span>Keluar</span>
        </button>
    </div>
</nav>
<?php
    dlsRenderMobileProfileMenu([
        'active_tab' => $activeTab,
        'notif_count' => $notifCountVal,
        'hidden_attr' => $hiddenAttr,
        'sb_photo' => $sbPhoto,
        'sb_initials' => $sbInitials,
        'student_name' => $studentName,
        'student_npk' => $studentNpk,
    ]);
?>
<div id="dlsSidebarEdgeZone" aria-hidden="true"></div>
<button type="button"
        id="dlsSidebarShowBtn"
        data-dls-action-ignore="true"
        data-dls-spin-ignore="true"
        onclick="window.toggleStudentSidebar()"
        title="Buka / Sematkan Sidebar"
        aria-label="Buka / Sematkan Sidebar">
    <span class="material-symbols-outlined text-[20px]" aria-hidden="true">menu</span>
</button>
    <?php
    if (empty($hide_footer)) {
        dlsRenderComponent('DX_LMS_M_Student_Footer', $dlsVars);
    }
    $currentRoute = strtolower((string) ($_GET['route'] ?? ''));
    $isFocusStudyRoute = str_starts_with($currentRoute, '/student/learning')
        || str_starts_with($currentRoute, '/student/quiz');
    if (empty($hide_support_chat) && !$isFocusStudyRoute) {
        dlsRenderComponent('DX_LMS_M_Support_Chat_Widget', $dlsVars);
    }
    $navJsVer = (int) @filemtime(APP_ROOT . '/public/assets/js/components/DX_LMS_M_Student_Nav.js');
    ?>
<script src="<?= htmlspecialchars($basePath . 'assets/js/components/DX_LMS_M_Student_Nav.js?v=' . $navJsVer, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php
}
