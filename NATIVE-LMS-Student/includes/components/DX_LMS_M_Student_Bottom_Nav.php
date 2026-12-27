<?php
/**
 * Komponen Navigasi Bawah (Bottom Navigation Bar) â€” DLS.
 *
 * Menyajikan bilah navigasi bawah dengan 5 tab utama yang sesuai
 * dengan desain referensi Student: Beranda, Course, Riwayat, Notifikasi, Profil.
 *
 * Variabel yang Diterima:
 *   $active_tab  - string : Nama tab aktif ('beranda'|'course'|'riwayat'|'notifikasi'|'profil').
 *   $base_path   - string : Jalur relatif menuju direktori root (misal: '' atau '../').

 * @var int $notif_count
 */

$active_tab = $active_tab ?? 'course';
$base_path = $base_path ?? '';
$route_prefix = '/student';
$student_name = $_SESSION['student_name'] ?? ($_SESSION['user']['name'] ?? 'Siswa DENSO');
$student_npk = $_SESSION['student_npk'] ?? ($_SESSION['user']['npk'] ?? 'Student');

$tabSpecs = [
    ['beranda', 'dashboard', 'Home', ''],
    ['course', 'menu_book', 'Course Saya', '/courses'],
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
        'href' => '?route=' . $route_prefix . $spec[3],
    ],
    $tabSpecs
);

$hari_list = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
$bulan_list = [1 => 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
$current_day_name = $hari_list[(int)date('w')];
$current_day_num  = date('j');
$current_month_name = $bulan_list[(int)date('n')];
$current_year     = date('Y');
$current_date_str = "{$current_day_name}, {$current_day_num} {$current_month_name} {$current_year}";
?>
<form id="studentNavLogoutForm" class="hidden" method="POST" action="?route=/auth/logout" aria-hidden="true">
    <input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>">
</form>
<nav class="fixed bottom-0 left-0 w-full z-50 flex items-stretch px-0 h-[76px] shadow-[0_-4px_12px_0_rgba(0,0,0,0.05)] dark:shadow-none bg-surface dark:bg-on-background rounded-t-xl lg:h-screen lg:flex-col lg:justify-start lg:top-0 lg:left-0 lg:rounded-none border-t border-outline-variant dark:border-outline lg:border-t-0 lg:p-5 lg:gap-1.5 transition-all duration-300" id="bottomNavBar">

    <!-- Smart Ed Centered Profile Greeting (Desktop Sidebar) -->
    <?php
    $sb_first_name = trim((string) explode(' ', trim((string) $student_name))[0]);
    $sb_parts = preg_split('/\s+/', trim((string) $student_name)) ?: [];
    $sb_initials = '';
    foreach (array_slice($sb_parts, 0, 2) as $sp) {
        if ($sp !== '') {
            $sb_initials .= strtoupper(mb_substr($sp, 0, 1));
        }
    }
    if ($sb_initials === '') {
        $sb_initials = 'ST';
    }

    // Resolve the student's profile photo from DB first (stays fresh after updates), falling back to session.
    $sb_photo = '';
    if (defined('APP_ROOT') && (!empty($_SESSION['student_id']) || (!empty($student_npk) && $student_npk !== 'Student'))) {
        try {
            require_once APP_ROOT . '/includes/Database.php';
            if (!empty($_SESSION['student_id'])) {
                $sb_photoStmt = db()->prepare('SELECT avatar_path FROM student_accounts WHERE student_id = ? LIMIT 1');
                $sb_photoStmt->execute([(int) $_SESSION['student_id']]);
            } else {
                $sb_photoStmt = db()->prepare('SELECT avatar_path FROM student_accounts WHERE npk = ? LIMIT 1');
                $sb_photoStmt->execute([$student_npk]);
            }
            $sb_photo = trim((string) ($sb_photoStmt->fetchColumn() ?: ''));
        } catch (Throwable $sb_photoError) {
            $sb_photo = '';
        }
    }
    if ($sb_photo === '') {
        $sb_photo = trim((string) ($_SESSION['user']['photo_url'] ?? ''));
    }
    if ($sb_photo !== '' && !preg_match('#^(https?:)?//#i', $sb_photo) && !str_starts_with($sb_photo, '/uploads/')) {
        $sb_apiBase = rtrim((string) (getenv('ADMIN_API_BASE_URL') ?: (defined('SSO_API_URL') ? SSO_API_URL : 'http://127.0.0.1:3001/api/v1')), '/');
        $sb_photo = $sb_apiBase . (str_starts_with($sb_photo, '/') ? $sb_photo : '/' . $sb_photo);
    }
    ?>
    <div class="dls-sidebar-brand-row hidden lg:flex items-center justify-start gap-2 pb-2 pt-1">
        <a href="?route=/student" class="dls-nav-brand flex items-center gap-2 min-w-0 text-decoration-none" id="dlsNavBrand">
            <img src="<?= htmlspecialchars($base_path . 'assets/img/icon/denso-vector-logo.png', ENT_QUOTES, 'UTF-8') ?>" alt="Logo DENSO" width="28" height="28" class="size-7 object-contain shrink-0 dark:hidden">
            <img src="<?= htmlspecialchars($base_path . 'assets/img/icon/denso-vector-logo-dark.png', ENT_QUOTES, 'UTF-8') ?>" alt="Logo DENSO" width="28" height="28" class="size-7 object-contain shrink-0 hidden dark:block">
            <strong class="whitespace-nowrap text-[12.5px] font-extrabold tracking-tight"><span style="color:var(--se-primary-text);">DENSO</span> <span class="text-[#111111] dark:text-[#ededed]">LEARNING</span></strong>
        </a>
    </div>

    <a href="?route=/student/profil" class="se-sidebar-profile transition hover:opacity-90" title="Buka Profil Saya">
        <div class="se-avatar-ring" aria-hidden="true">
            <?php if ($sb_photo !== ''): ?>
                <img src="<?= htmlspecialchars($sb_photo, ENT_QUOTES, 'UTF-8') ?>" alt="" width="40" height="40" class="se-avatar-photo" loading="lazy" decoding="async" onerror="var s=this.nextElementSibling;if(s)s.style.display='';this.remove();">
            <?php endif; ?>
            <span class="se-avatar-inner"<?= $sb_photo !== '' ? ' style="display:none;"' : '' ?>><?= htmlspecialchars($sb_initials, ENT_QUOTES, 'UTF-8') ?></span>
        </div>
        <p class="se-hello-text">Hello, <?= htmlspecialchars($sb_first_name, ENT_QUOTES, 'UTF-8') ?></p>
        <p class="se-role-sub">NPK <?= htmlspecialchars((string) $student_npk, ENT_QUOTES, 'UTF-8') ?></p>
    </a>

    <?php foreach ($tabs as $tab) : ?>
        <?php
        $is_active = $active_tab === $tab['id'];
        $is_mobile_profile_active = $tab['id'] === 'profil' && $active_tab === 'profil';
        $active_class = $is_active
        ? 'is-active text-primary dark:text-primary-fixed bg-primary-container-light lg:bg-transparent font-semibold'
        : 'text-on-surface-variant dark:text-surface-variant hover:bg-surface-container-high dark:hover:bg-surface-variant';
        ?>
        <?php if ($tab['id'] === 'profil') : ?>
            <?php $is_menu_active = in_array($active_tab, ['catalog', 'riwayat', 'notifikasi', 'profil'], true); ?>
    <button type="button"
       class="dls-mobile-profile-trigger <?= $is_menu_active ? 'is-active' : '' ?>"
       id="nav-profil"
       onclick="window.toggleStudentMobileProfileMenu()"
       title="Menu"
       aria-label="Menu"
       aria-haspopup="true"
       aria-expanded="false"
            <?= $is_mobile_profile_active ? 'aria-current="page"' : '' ?>
       aria-controls="studentMobileProfileDropup">
        <span class="dls-nav-icon-pill">
            <span class="material-symbols-outlined" style="font-size:21px;font-variation-settings: 'FILL' <?= $is_menu_active ? '1' : '0' ?>;">grid_view</span>
            <span data-notification-count class="dls-profile-nav-badge" aria-hidden="true"<?= ((int) ($notif_count ?? 0) > 0 && $active_tab !== 'notifikasi') ? '' : ' hidden' ?>><?= (int) ($notif_count ?? 0) > 99 ? '99+' : (int) ($notif_count ?? 0) ?></span>
        </span>
        <span class="dls-nav-label">Menu</span>
    </button>
        <?php else : ?>
    <a href="<?= $tab['href'] ?>" 
       class="<?= $tab['id'] === 'notifikasi' ? 'dls-mobile-nav-notifications ' : '' ?>dls-nav-item flex-1 lg:flex-none flex flex-col lg:flex-row items-center lg:justify-start justify-center rounded-xl py-2 lg:w-full transition-transform duration-200 active:scale-95 relative <?= $active_class ?>"
       id="nav-<?= $tab['id'] ?>"
       title="<?= htmlspecialchars($tab['label'], ENT_QUOTES, 'UTF-8') ?>"
       aria-label="<?= $tab['label'] ?>"<?= $is_active ? ' aria-current="page"' : '' ?>>
        
        <span class="dls-nav-icon-pill">
            <span class="material-symbols-outlined dls-nav-icon-default text-[20px] mb-1 lg:mb-0"
                  style="font-variation-settings: 'FILL' <?= $is_active ? '1' : '0' ?>;"
            ><?= $tab['icon'] ?></span>
        </span>
            <?php if ($tab['id'] === 'catalog') : ?>
        <span class="material-symbols-outlined dls-nav-icon-center" aria-hidden="true">add</span>
            <?php endif; ?>
        
        <span class="dls-nav-label whitespace-nowrap"><?php
        $mobile_short_labels = ['beranda' => 'Home', 'course' => 'Course', 'catalog' => 'Catalog', 'nilai' => 'Nilai'];
        if (isset($mobile_short_labels[$tab['id']])) :
            ?><span class="lg:hidden"><?= $mobile_short_labels[$tab['id']] ?></span><span class="hidden lg:inline"><?= htmlspecialchars($tab['label'], ENT_QUOTES, 'UTF-8') ?></span><?php
        else :
            ?><?= htmlspecialchars($tab['label'], ENT_QUOTES, 'UTF-8') ?><?php
        endif; ?></span>

            <?php if ($tab['id'] === 'notifikasi') : ?>
        <span data-notification-count class="dls-sidebar-notif-pill" aria-hidden="true"<?= ((int) ($notif_count ?? 0) > 0 && $active_tab !== 'notifikasi') ? '' : ' hidden' ?>><?= (int) ($notif_count ?? 0) > 99 ? '99+' : (int) ($notif_count ?? 0) ?></span>
            <?php endif; ?>
    </a>
        <?php endif; ?>
    <?php endforeach; ?>

    <!-- Mobile Menu & Profile Bottom Sheet -->
    <div id="studentMobileMenuBackdrop" class="dls-mobile-menu-backdrop hidden" onclick="window.toggleStudentMobileProfileMenu(false)" aria-hidden="true"></div>
    <div id="studentMobileProfileDropup" class="dls-mobile-profile-menu hidden flex-col gap-2" role="menu" aria-label="Menu & Profil">
        <div class="mx-auto mb-0.5 h-1 w-10 rounded-full bg-[#e2dfda] dark:bg-[#3f3f3f]" aria-hidden="true"></div>
        <a href="?route=/student/profil" class="flex items-center justify-between gap-3 rounded-xl bg-[#f8f7f5] dark:bg-[#242424] px-3 py-2.5 transition hover:border-[#d71920]" role="menuitem">
            <div class="flex items-center gap-3 min-w-0">
                <div class="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#fecdd3] bg-[#fff1f2] text-sm font-bold text-[#d71920]">
                    <?php if ($sb_photo !== ''): ?>
                        <img src="<?= htmlspecialchars($sb_photo, ENT_QUOTES, 'UTF-8') ?>" alt="" class="absolute inset-0 size-full rounded-full object-cover" loading="lazy" onerror="var s=this.nextElementSibling;if(s)s.style.display='';this.remove();">
                    <?php endif; ?>
                    <span<?= $sb_photo !== '' ? ' style="display:none;"' : '' ?>><?= htmlspecialchars($sb_initials, ENT_QUOTES, 'UTF-8') ?></span>
                </div>
                <div class="min-w-0">
                    <p class="truncate text-sm font-bold text-[#25292e] dark:text-white"><?= htmlspecialchars($student_name, ENT_QUOTES, 'UTF-8') ?></p>
                    <p class="truncate text-xs text-[#666d75] dark:text-slate-400">NPK <?= htmlspecialchars($student_npk, ENT_QUOTES, 'UTF-8') ?> &middot; Profil</p>
                </div>
            </div>
            <span class="material-symbols-outlined shrink-0 text-[18px] text-[#8f8f8f]" aria-hidden="true">chevron_right</span>
        </a>
        <div class="grid grid-cols-3 gap-2">
            <a href="?route=/student/catalog" class="flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl border <?= $active_tab === 'catalog' ? 'border-[#fecdd3] bg-[#fff1f2] text-[#d71920]' : 'border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] text-[#25292e] dark:text-slate-100' ?> px-2 py-2 text-[11.5px] font-semibold" role="menuitem">
                <span class="material-symbols-outlined text-[20px] text-[#d71920]" aria-hidden="true">explore</span>
                <span>Katalog</span>
            </a>
            <a href="?route=/student/riwayat" class="flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl border <?= $active_tab === 'riwayat' ? 'border-[#fecdd3] bg-[#fff1f2] text-[#d71920]' : 'border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] text-[#25292e] dark:text-slate-100' ?> px-2 py-2 text-[11.5px] font-semibold" role="menuitem">
                <span class="material-symbols-outlined text-[20px] text-[#d71920]" aria-hidden="true">history</span>
                <span>Riwayat</span>
            </a>
            <a href="?route=/student/notifikasi" class="relative flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl border <?= $active_tab === 'notifikasi' ? 'border-[#fecdd3] bg-[#fff1f2] text-[#d71920]' : 'border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] text-[#25292e] dark:text-slate-100' ?> px-2 py-2 text-[11.5px] font-semibold" role="menuitem">
                <span class="material-symbols-outlined text-[20px] text-[#d71920]" aria-hidden="true">notifications</span>
                <span class="truncate">Notifikasi</span>
                <span data-notification-count class="dls-mobile-profile-unread absolute right-1.5 top-1.5"<?= ((int) ($notif_count ?? 0) > 0 && $active_tab !== 'notifikasi') ? '' : ' hidden' ?>><?= (int) ($notif_count ?? 0) > 99 ? '99+' : (int) ($notif_count ?? 0) ?></span>
            </a>
        </div>
        <div class="flex flex-col gap-0.5 border-t border-[#e2dfda] dark:border-[#2e2e2e] pt-1.5">
            <a href="?route=/student/profil/pengaturan" class="flex min-h-10 items-center gap-3 rounded-xl px-3 py-1.5 text-sm font-medium text-[#25292e] dark:text-slate-100 hover:bg-[#f8f7f5] dark:hover:bg-[#242424]" role="menuitem">
                <span class="material-symbols-outlined text-[19px] text-[#666d75]" aria-hidden="true">settings</span>
                <span>Pengaturan</span>
            </a>
            <a href="?route=/student/profil/bantuan" class="flex min-h-10 items-center gap-3 rounded-xl px-3 py-1.5 text-sm font-medium text-[#25292e] dark:text-slate-100 hover:bg-[#f8f7f5] dark:hover:bg-[#242424]" role="menuitem">
                <span class="material-symbols-outlined text-[19px] text-[#666d75]" aria-hidden="true">help</span>
                <span>Bantuan</span>
            </a>
            <div class="grid grid-cols-2 gap-2 pt-1.5">
                <button type="button" onclick="window.toggleStudentTheme()" class="flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#242424] px-3 text-xs font-semibold text-[#25292e] dark:text-slate-100" role="menuitem">
                    <span id="mobileMenuThemeIcon" class="material-symbols-outlined text-[18px] text-[#666d75] dark:text-[#b8b8b8]" aria-hidden="true">dark_mode</span>
                    <span id="mobileMenuThemeLabel">Ganti Tema</span>
                </button>
                <button type="button" onclick="window.confirmStudentLogout()" class="flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#fecdd3] bg-[#fff1f2] dark:bg-red-950/30 px-3 text-xs font-semibold text-[#d71920]" role="menuitem">
                    <span class="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>
                    <span>Keluar</span>
                </button>
            </div>
        </div>
    </div>

    <!-- Desktop Bottom Account Controls -->
    <div class="hidden lg:flex flex-col mt-auto w-full pt-2 border-t border-[#e2dfda] dark:border-[#2e2e2e]">
        <button type="button" onclick="window.confirmStudentLogout()" class="flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[12.5px] font-semibold text-[#d71920] hover:bg-[#fff1f2] dark:hover:bg-red-950/40 transition cursor-pointer" title="Keluar Akun">
            <span class="material-symbols-outlined text-[18px]">logout</span>
            <span>Keluar</span>
        </button>
    </div>
</nav>
<!-- Left-edge Hover Sensor & Floating Trigger (Desktop only) -->
<div id="dlsSidebarEdgeZone" aria-hidden="true"></div>
<button type="button"
        id="dlsSidebarShowBtn"
        data-dls-action-ignore="true"
        onclick="window.toggleStudentSidebar()"
        title="Buka / Sematkan Sidebar"
        aria-label="Buka / Sematkan Sidebar">
    <span class="material-symbols-outlined text-[20px]" aria-hidden="true">menu</span>
</button>
<?php if (empty($hide_footer)) : ?>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Student_Footer.php'; ?>
<?php endif; ?>
<?php
$_dlsCurrentRoute = strtolower((string) ($_GET['route'] ?? ''));
$_dlsIsFocusStudyRoute = str_starts_with($_dlsCurrentRoute, '/student/learning')
    || str_starts_with($_dlsCurrentRoute, '/student/quiz');
if (empty($hide_support_chat) && !$_dlsIsFocusStudyRoute) :
    include APP_ROOT . '/includes/components/DX_LMS_M_Support_Chat_Widget.php';
endif;
?>

<script src="<?= htmlspecialchars($base_path . 'assets/js/DX_LMS_M_Student_Nav.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Student_Nav.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
