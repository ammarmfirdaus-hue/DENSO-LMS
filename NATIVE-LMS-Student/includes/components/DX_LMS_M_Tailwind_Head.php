<?php

/**
 * Shared <head> fragment loading local Tailwind CSS build, fonts, i18n, and theme init.
 */

// Memoizes static asset mtimes per PHP-FPM worker to avoid repeated stat() syscalls on every page render.
function dlsAssetMtime(string $fullPath): int
{
    static $mtimes = [];
    if (!array_key_exists($fullPath, $mtimes)) {
        $mtimes[$fullPath] = (int) @filemtime($fullPath);
    }
    return $mtimes[$fullPath];
}

// Emits document metadata, OpenGraph/Twitter tags, canonical link, and <title>.
function dlsRenderTailwindHeadMeta(string $pageTitle, string $basePath, string $iconPath, bool $skipHeadTitle, bool $skipI18n = false): void
{
    $reqUri = (string) ($_SERVER['REQUEST_URI'] ?? '/');
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host = (string) ($_SERVER['HTTP_HOST'] ?? '127.0.0.1:8082');
    $canonicalUrl = $scheme . '://' . $host . $reqUri;
    $apiBase = function_exists('dlsBrowserApiBase') ? dlsBrowserApiBase() : SSO_API_URL;
    $apiOrigin = '';
    $apiParts = parse_url($apiBase);
    if (isset($apiParts['scheme'], $apiParts['host'])) {
        $apiOrigin = $apiParts['scheme'] . '://' . $apiParts['host'] . (isset($apiParts['port']) ? ':' . $apiParts['port'] : '');
    }
    ?>
<meta charset="UTF-8">
<base href="<?= htmlspecialchars($basePath === '' ? '/' : $basePath, ENT_QUOTES, 'UTF-8') ?>">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="description" content="Learning Management System DENSO untuk pembelajaran dan pelatihan.">
<meta name="application-name" content="DENSO LMS">
<meta name="theme-color" content="#d71920">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="DENSO LMS">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="dls-api-base" content="<?= htmlspecialchars($apiBase, ENT_QUOTES, 'UTF-8') ?>">
    <?php if ($apiOrigin !== '' && strcasecmp($apiOrigin, $scheme . '://' . $host) !== 0) : ?>
<link rel="preconnect" href="<?= htmlspecialchars($apiOrigin, ENT_QUOTES, 'UTF-8') ?>" crossorigin>
    <?php endif; ?>
<meta property="og:type" content="website">
<meta property="og:site_name" content="DENSO LMS">
<meta property="og:title" content="<?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?>">
<meta property="og:description" content="Learning Management System DENSO untuk pembelajaran dan pelatihan.">
<meta property="og:image" content="<?= htmlspecialchars($iconPath, ENT_QUOTES, 'UTF-8') ?>">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="<?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?>">
<meta name="twitter:description" content="Learning Management System DENSO untuk pembelajaran dan pelatihan.">
<meta name="twitter:image" content="<?= htmlspecialchars($iconPath, ENT_QUOTES, 'UTF-8') ?>">
<link rel="canonical" href="<?= htmlspecialchars($canonicalUrl, ENT_QUOTES, 'UTF-8') ?>">
<meta name="robots" content="index, follow">
<link rel="icon" type="image/png" href="<?= htmlspecialchars($iconPath, ENT_QUOTES, 'UTF-8') ?>">
<link rel="shortcut icon" type="image/png" href="<?= htmlspecialchars($iconPath, ENT_QUOTES, 'UTF-8') ?>">
<link rel="apple-touch-icon" sizes="180x180" href="<?= htmlspecialchars($basePath . 'assets/img/icon/dls-student-pwa-180.png', ENT_QUOTES, 'UTF-8') ?>">
<link rel="manifest" href="<?= htmlspecialchars($basePath . 'manifest.webmanifest', ENT_QUOTES, 'UTF-8') ?>">
<link rel="stylesheet" href="<?= htmlspecialchars($basePath . 'assets/css/components/DX_LMS_M_Pwa_Install.css', ENT_QUOTES, 'UTF-8') ?>" media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" href="<?= htmlspecialchars($basePath . 'assets/css/components/DX_LMS_M_Pwa_Install.css', ENT_QUOTES, 'UTF-8') ?>"></noscript>
    <?php
    if (!$skipI18n && class_exists('Lang')) :
        $activeLocale = Lang::locale();
        $dictJson = $activeLocale === 'en' ? json_encode(Lang::all('en'), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '{}';
        ?>
<script nonce="<?= function_exists('dlsCspNonce') ? htmlspecialchars(dlsCspNonce(), ENT_QUOTES, 'UTF-8') : '' ?>">window.DLS_I18N={locale:<?= json_encode($activeLocale) ?>,dict:<?= $dictJson ?>};</script>
        <?php if ($activeLocale === 'en') : ?>
<script src="<?= htmlspecialchars($basePath . 'assets/js/utils/dls-i18n.js?v=' . (int) @filemtime(__DIR__ . '/../../public/assets/js/utils/dls-i18n.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
        <?php endif;
    endif;
    if (!$skipHeadTitle) : ?>
<title><?= htmlspecialchars($pageTitle) ?></title>
    <?php endif;
}

// Emits @font-face declarations, search-clear resets, and Tailwind/SmartEd CSS links.
function dlsRenderTailwindHeadStyles(string $basePath, bool $skipHeavyPlugins): void
{
    $twOutputVer = dlsAssetMtime(APP_ROOT . '/public/assets/css/DX_LMS_M_Tailwind_Output.css') ?: '1';
    $twCleanVer = dlsAssetMtime(APP_ROOT . '/public/assets/css/DX_LMS_M_SmartEd_Clean.css');
    $twDarkVer = dlsAssetMtime(APP_ROOT . '/public/assets/css/smarted/DX_LMS_M_Dark_Mode.css');
    $chatCssVer = dlsAssetMtime(APP_ROOT . '/public/assets/css/smarted/DX_LMS_M_Support_Chat.css');
    $driverCssVer = dlsAssetMtime(APP_ROOT . '/public/assets/css/smarted/DX_LMS_M_Driver_And_Actions.css');

    if (!$skipHeavyPlugins) : ?>
<link rel="preload" href="<?= $basePath ?>assets/fonts/DX_LMS_M_MaterialSymbolsOutlined.woff2" as="font" type="font/woff2" crossorigin="anonymous">
    <?php endif; ?>
<style>
    @font-face {
        font-family: 'Inter';
        font-style: normal;
        font-weight: 400;
        font-display: swap;
        src: url('<?= $basePath ?>assets/fonts/DX_LMS_M_Inter_Regular.woff2') format('woff2');
    }
    @font-face {
        font-family: 'Inter';
        font-style: normal;
        font-weight: 500;
        font-display: swap;
        src: url('<?= $basePath ?>assets/fonts/DX_LMS_M_Inter_Medium.woff2') format('woff2');
    }
    @font-face {
        font-family: 'Inter';
        font-style: normal;
        font-weight: 700;
        font-display: swap;
        src: url('<?= $basePath ?>assets/fonts/DX_LMS_M_Inter_Bold.woff2') format('woff2');
    }
    @font-face {
        font-family: 'Material Symbols Outlined';
        font-style: normal;
        font-weight: 400;
        font-display: swap;
        src: url('<?= $basePath ?>assets/fonts/DX_LMS_M_MaterialSymbolsOutlined.woff2') format('woff2');
    }
    input[type="search"]::-webkit-search-cancel-button,
    input[type="search"]::-webkit-search-decoration,
    input[type="search"]::-webkit-search-results-button,
    input[type="search"]::-webkit-search-results-decoration {
        -webkit-appearance: none !important;
        appearance: none !important;
        display: none !important;
        width: 0 !important;
        height: 0 !important;
    }
    input[type="search"]::-ms-clear,
    input[type="search"]::-ms-reveal {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
    }
</style>
<link rel="stylesheet" href="<?= $basePath ?>assets/css/DX_LMS_M_Tailwind_Output.css?v=<?= $twOutputVer ?>">
    <?php if (!$skipHeavyPlugins) : ?>
<link rel="stylesheet" href="<?= $basePath ?>assets/css/DX_LMS_M_SmartEd_Clean.css?v=<?= $twCleanVer ?>">
<link rel="stylesheet" href="<?= $basePath ?>assets/css/smarted/DX_LMS_M_Dark_Mode.css?v=<?= $twDarkVer ?>" media="print" onload="this.media='all'">
<link rel="stylesheet" href="<?= $basePath ?>assets/css/smarted/DX_LMS_M_Support_Chat.css?v=<?= $chatCssVer ?>" media="print" onload="this.media='all'">
<link rel="stylesheet" href="<?= $basePath ?>assets/css/smarted/DX_LMS_M_Driver_And_Actions.css?v=<?= $driverCssVer ?>" media="print" onload="this.media='all'">
<link rel="stylesheet" href="<?= $basePath ?>assets/vendor/driverjs/driver.css" media="print" onload="this.media='all'">
<noscript>
<link rel="stylesheet" href="<?= $basePath ?>assets/css/smarted/DX_LMS_M_Dark_Mode.css?v=<?= $twDarkVer ?>">
<link rel="stylesheet" href="<?= $basePath ?>assets/css/smarted/DX_LMS_M_Support_Chat.css?v=<?= $chatCssVer ?>">
<link rel="stylesheet" href="<?= $basePath ?>assets/css/smarted/DX_LMS_M_Driver_And_Actions.css?v=<?= $driverCssVer ?>">
<link rel="stylesheet" href="<?= $basePath ?>assets/vendor/driverjs/driver.css">
</noscript>
    <?php endif;
}

// Emits core client scripts, notification prefs, early dark-mode init, and skeleton swapper.
function dlsRenderTailwindHeadScripts(string $basePath, bool $skipHeavyPlugins, bool $forceLight = false): void
{
    if (!$skipHeavyPlugins) : ?>
<script src="<?= $basePath ?>assets/vendor/driverjs/driver.js.iife.js" defer></script>
<script src="<?= $basePath ?>assets/js/guide/DX_LMS_M_Student_Guide_Steps.js?v=<?= dlsAssetMtime(APP_ROOT . '/public/assets/js/guide/DX_LMS_M_Student_Guide_Steps.js') ?>" defer></script>
<script src="<?= $basePath ?>assets/js/components/DX_LMS_M_Student_User_Guide.js?v=<?= dlsAssetMtime(APP_ROOT . '/public/assets/js/components/DX_LMS_M_Student_User_Guide.js') ?>" defer></script>
<script src="<?= $basePath ?>assets/js/services/DX_LMS_M_Network.js?v=<?= dlsAssetMtime(APP_ROOT . '/public/assets/js/services/DX_LMS_M_Network.js') ?>" defer></script>
<script src="<?= $basePath ?>assets/js/services/DX_LMS_M_Student_Api.js?v=<?= dlsAssetMtime(APP_ROOT . '/public/assets/js/services/DX_LMS_M_Student_Api.js') ?>" defer></script>
<script src="<?= $basePath ?>assets/js/vendor/DX_LMS_M_SweetAlert2.min.js" defer></script>
<script src="<?= $basePath ?>assets/js/utils/DX_LMS_M_Helpers.js" defer></script>
<script src="<?= $basePath ?>assets/js/utils/DX_LMS_M_Form_Persist.js?v=<?= dlsAssetMtime(APP_ROOT . '/public/assets/js/utils/DX_LMS_M_Form_Persist.js') ?>" defer></script>
<script src="<?= $basePath ?>assets/js/components/DX_LMS_M_Image_Preview.js?v=<?= dlsAssetMtime(APP_ROOT . '/public/assets/js/components/DX_LMS_M_Image_Preview.js') ?>" defer></script>
<script src="<?= $basePath ?>assets/js/notifications/DX_LMS_M_Notifications_Badge.js?v=<?= dlsAssetMtime(APP_ROOT . '/public/assets/js/notifications/DX_LMS_M_Notifications_Badge.js') ?>" defer></script>
<script src="<?= $basePath ?>assets/js/utils/DX_LMS_M_Table_Scroll_Hint.js?v=<?= dlsAssetMtime(APP_ROOT . '/public/assets/js/utils/DX_LMS_M_Table_Scroll_Hint.js') ?>" defer></script>
    <?php endif; ?>
<script src="<?= htmlspecialchars($basePath . 'assets/js/utils/DX_LMS_M_Top_Progress.js?v=' . dlsAssetMtime(APP_ROOT . '/public/assets/js/utils/DX_LMS_M_Top_Progress.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
<script src="<?= htmlspecialchars($basePath . 'assets/js/utils/DX_LMS_M_Modal_Lock.js?v=' . dlsAssetMtime(APP_ROOT . '/public/assets/js/utils/DX_LMS_M_Modal_Lock.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php if (!$skipHeavyPlugins) : ?>
<script src="<?= htmlspecialchars($basePath . 'assets/js/utils/DX_LMS_M_Soft_Nav.js?v=' . dlsAssetMtime(APP_ROOT . '/public/assets/js/utils/DX_LMS_M_Soft_Nav.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php endif; ?>
<script src="<?= htmlspecialchars($basePath . 'assets/js/utils/DX_LMS_M_Action_Controls.js?v=' . dlsAssetMtime(APP_ROOT . '/public/assets/js/utils/DX_LMS_M_Action_Controls.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
<script src="<?= htmlspecialchars($basePath . 'assets/js/components/DX_LMS_M_Pwa_Install.js?v=' . dlsAssetMtime(APP_ROOT . '/public/assets/js/components/DX_LMS_M_Pwa_Install.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php
    require_once APP_ROOT . '/includes/services/DX_LMS_M_Notification_Prefs.php';
    $notifPrefs = dlsGetNotificationPrefs((int) ($_SESSION['student_id'] ?? 0));
    ?>
<script nonce="<?= function_exists('dlsCspNonce') ? htmlspecialchars(dlsCspNonce(), ENT_QUOTES, 'UTF-8') : '' ?>">
(function() {
    'use strict';
    window.DLS_NOTIF_PREFS = <?= json_encode($notifPrefs, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?>;
    window.dlsShouldShowNotification = function(item) {
        var p = window.DLS_NOTIF_PREFS;
        if (!p || typeof p !== 'object' || !item) return true;
        var cat = String(item.category || '').toLowerCase();
        var text = (String(item.title || '') + ' ' + String(item.message || '')).toLowerCase();
        if (cat === 'forum') return p.notif_forum !== false;
        if (cat === 'assessment') return p.notif_quiz !== false;
        if (cat === 'reminder' || (cat === 'course' && /pengingat|reminder|tenggat|deadline|belum selesai|lanjutkan belajar/.test(text))) {
            return p.notif_remind !== false;
        }
        if (cat === 'course') return p.notif_course !== false;
        if (cat === 'system' || cat === 'announcement') return p.notif_system !== false;
        return true;
    };
})();
</script>
<script nonce="<?= function_exists('dlsCspNonce') ? htmlspecialchars(dlsCspNonce(), ENT_QUOTES, 'UTF-8') : '' ?>">
(function() {
    'use strict';
    var forceLight = <?= $forceLight ? 'true' : 'false' ?>;
    function applyRootTheme(theme) {
        var root = document.documentElement;
        var isDark = !forceLight && theme === 'dark';
        root.classList.toggle('dark', isDark);
        root.classList.toggle('light', !isDark);
        root.setAttribute('data-theme', isDark ? 'dark' : 'light');
        root.setAttribute('data-swal2-theme', isDark ? 'dark' : 'light');
        root.style.colorScheme = isDark ? 'dark' : 'light';
    }
    if (forceLight) {
        applyRootTheme('light');
    } else {
        try {
            if (localStorage.getItem('dls_theme_light_init') !== '1') {
                localStorage.setItem('dls_theme_light_init', '1');
                localStorage.setItem('dls_theme', 'light');
                localStorage.setItem('theme', 'light');
                localStorage.removeItem('dls_theme_explicit');
            }
            var isExplicit = localStorage.getItem('dls_theme_explicit') === '1';
            var savedTheme = localStorage.getItem('dls_theme') || localStorage.getItem('theme');
            applyRootTheme(isExplicit && savedTheme === 'dark' ? 'dark' : 'light');
        } catch(e) {
            applyRootTheme('light');
        }
    }

    window.DLS_Theme = {
        get: function() {
            return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
        },
        toggle: function() {
            if (forceLight) {
                applyRootTheme('light');
                return 'light';
            }
            var next = this.get() === 'dark' ? 'light' : 'dark';
            this.set(next);
            return next;
        },
        set: function(theme) {
            if (forceLight) {
                applyRootTheme('light');
                return;
            }
            var resolved = theme === 'dark' ? 'dark' : 'light';
            applyRootTheme(resolved);
            try {
                localStorage.setItem('dls_theme', resolved);
                localStorage.setItem('theme', resolved);
                localStorage.setItem('dls_theme_explicit', '1');
                localStorage.setItem('dls_theme_light_init', '1');
            } catch (e) {}
            window.dispatchEvent(new CustomEvent('dls_theme_change', { detail: { theme: resolved } }));
        }
    };
    window.dlsToggleTheme = function() {
        return window.DLS_Theme.toggle();
    };
})();
</script>
    <?php
}

// Emits timezone cookie initializer, localhost dev auto-reload, skeleton styles, and lazy images script.
function dlsRenderTailwindHeadRuntime(string $basePath): void
{
    $devHost = strtolower((string) parse_url('https://' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST));
    $isDevAutoReload = getenv('APP_ENV') !== 'production'
        && in_array((string) ($_SERVER['REMOTE_ADDR'] ?? ''), ['127.0.0.1', '::1'], true)
        && in_array($devHost, ['127.0.0.1', 'localhost'], true);
    ?>
<script nonce="<?= function_exists('dlsCspNonce') ? htmlspecialchars(dlsCspNonce(), ENT_QUOTES, 'UTF-8') : '' ?>">
(function() {
    'use strict';
    function initializeApp() {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (!document.cookie.includes('user_timezone')) {
            document.cookie = "user_timezone=" + tz + "; path=/; max-age=31536000";
        }
    }
    if ('requestIdleCallback' in window) {
        requestIdleCallback(initializeApp);
    } else if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function() { setTimeout(initializeApp, 1); });
    } else {
        setTimeout(initializeApp, 1);
    }
})();
</script>
    <?php if ($isDevAutoReload) : ?>
<script nonce="<?= function_exists('dlsCspNonce') ? htmlspecialchars(dlsCspNonce(), ENT_QUOTES, 'UTF-8') : '' ?>">
(function() {
    var currentVersion = null;
    var timer = null;
    function checkReload() {
        if (document.visibilityState === 'hidden') return;
        fetch('/__dev_reload_stamp', { cache: 'no-store' })
            .then(function(res) { return res.ok ? res.json() : null; })
            .then(function(data) {
                if (!data || !data.version) return;
                if (currentVersion === null) {
                    currentVersion = data.version;
                } else if (data.version !== currentVersion) {
                    clearInterval(timer);
                    window.location.reload();
                }
            })
            .catch(function() {});
    }
    checkReload();
    timer = setInterval(checkReload, 1500);
})();
</script>
    <?php endif; ?>
<style>
[data-dls-content-skeleton] { display: none !important; }
html.dls-page-loading [data-dls-content-skeleton] { display: grid !important; }
html.dls-page-loading [data-dls-content-target] { display: none !important; }
.dls-skel-box { background: #E2E8F0; border-radius: 10px; }
html.dark .dls-skel-box { background: #1E293B; }
.dls-skel-panel { background: #E2E8F0; border-radius: 14px; }
html.dark .dls-skel-panel { background: #1E293B; }
.dls-lazy-host { background-color: #E2E8F0; }
html.dark .dls-lazy-host { background-color: #1E293B; }
.dls-lazy-host.is-loaded { background-color: transparent; }
img.dls-lazy-img { opacity: 0; }
img.dls-lazy-img.is-loaded { opacity: 1; }
</style>
<script nonce="<?= function_exists('dlsCspNonce') ? htmlspecialchars(dlsCspNonce(), ENT_QUOTES, 'UTF-8') : '' ?>">
(function() {
    var root = document.documentElement;
    var safetyTimer = null;
    var swapTimer = null;
    function hasContentSkeleton() { return Boolean(document.querySelector('[data-dls-content-skeleton]')); }
    function hideSkeleton() { clearTimeout(safetyTimer); root.classList.remove('dls-page-loading'); }
    // Ensure SSR HTML renders immediately on load/refresh/back without getting stuck behind skeletons.
    hideSkeleton();
    window.dlsScheduleListSwap = function(callback, delayMs) {
        var wait = typeof delayMs === 'number' ? Math.min(delayMs, 250) : 110;
        clearTimeout(swapTimer);
        clearTimeout(safetyTimer);
        if (!hasContentSkeleton()) {
            hideSkeleton();
            if (typeof callback === 'function') callback();
            return;
        }
        root.classList.add('dls-page-loading');
        safetyTimer = setTimeout(hideSkeleton, 300);
        swapTimer = setTimeout(function() {
            try { if (typeof callback === 'function') callback(); } finally { hideSkeleton(); }
        }, wait);
    };
    document.addEventListener('DOMContentLoaded', hideSkeleton);
    window.addEventListener('load', hideSkeleton);
    window.addEventListener('pageshow', hideSkeleton);
})();
</script>
<script src="<?= htmlspecialchars($basePath . 'assets/js/utils/DX_LMS_M_Lazy_Images.js', ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php
}

// Renders the shared <head> fragment inside document head.
function dlsRenderComponentDxLmsMTailwindHead(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $pageTitle = (string) ($page_title ?? 'LMS - Learning Management System');
    $basePath = (string) ($base_path ?? '');
    $iconPath = $basePath . 'assets/img/icon/denso-vector-logo.png';
    $skipHeadTitle = !empty($skip_head_title);
    $skipHeavyPlugins = !empty($skip_heavy_plugins);
    $forceLight = !empty($force_light);
    $skipI18n = !empty($skip_i18n);

    dlsRenderTailwindHeadMeta($pageTitle, $basePath, $iconPath, $skipHeadTitle, $skipI18n);
    dlsRenderTailwindHeadStyles($basePath, $skipHeavyPlugins);
    dlsRenderTailwindHeadScripts($basePath, $skipHeavyPlugins, $forceLight);
    dlsRenderTailwindHeadRuntime($basePath);
}
