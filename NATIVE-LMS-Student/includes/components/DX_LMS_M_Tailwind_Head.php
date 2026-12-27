<?php
// Shared <head> fragment loading local Tailwind CSS build and fonts.

$page_title = $page_title ?? 'LMS - Learning Management System';
$base_path = $base_path ?? '';
$icon_path = $base_path . 'assets/img/icon/denso-vector-logo.png';
?>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="description" content="Learning Management System DENSO untuk pembelajaran dan pelatihan.">
<meta name="application-name" content="DENSO LMS">
<meta name="theme-color" content="#d71920">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="DENSO LMS">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="dls-api-base" content="<?= htmlspecialchars(SSO_API_URL, ENT_QUOTES, 'UTF-8') ?>">
<meta property="og:type" content="website">
<meta property="og:site_name" content="DENSO LMS">
<meta property="og:title" content="<?= htmlspecialchars($page_title, ENT_QUOTES, 'UTF-8') ?>">
<meta property="og:description" content="Learning Management System DENSO untuk pembelajaran dan pelatihan.">
<meta property="og:image" content="<?= htmlspecialchars($icon_path, ENT_QUOTES, 'UTF-8') ?>">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="<?= htmlspecialchars($page_title, ENT_QUOTES, 'UTF-8') ?>">
<meta name="twitter:description" content="Learning Management System DENSO untuk pembelajaran dan pelatihan.">
<meta name="twitter:image" content="<?= htmlspecialchars($icon_path, ENT_QUOTES, 'UTF-8') ?>">
<?php
$__reqUri = (string) ($_SERVER['REQUEST_URI'] ?? '/');
$__scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$__host = (string) ($_SERVER['HTTP_HOST'] ?? '127.0.0.1:8082');
$__canonicalUrl = $__scheme . '://' . $__host . $__reqUri;
?>
<link rel="canonical" href="<?= htmlspecialchars($__canonicalUrl, ENT_QUOTES, 'UTF-8') ?>">
<meta name="robots" content="index, follow">
<link rel="icon" type="image/png" href="<?= htmlspecialchars($icon_path, ENT_QUOTES, 'UTF-8') ?>">
<link rel="shortcut icon" type="image/png" href="<?= htmlspecialchars($icon_path, ENT_QUOTES, 'UTF-8') ?>">
<link rel="apple-touch-icon" sizes="180x180" href="<?= htmlspecialchars($base_path . 'assets/img/icon/dls-student-pwa-180.png', ENT_QUOTES, 'UTF-8') ?>">
<link rel="manifest" href="<?= htmlspecialchars($base_path . 'manifest.webmanifest', ENT_QUOTES, 'UTF-8') ?>">
<link rel="stylesheet" href="<?= htmlspecialchars($base_path . 'assets/css/DX_LMS_M_Pwa_Install.css', ENT_QUOTES, 'UTF-8') ?>" media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" href="<?= htmlspecialchars($base_path . 'assets/css/DX_LMS_M_Pwa_Install.css', ENT_QUOTES, 'UTF-8') ?>"></noscript>
<?php if (class_exists('Lang')) :
    $activeLocale = Lang::locale(); ?>
<script>window.DLS_I18N={locale:<?= json_encode($activeLocale) ?>,dict:<?= $activeLocale === 'en' ? json_encode(Lang::all('en'), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : '{}' ?>};</script>
    <?php if ($activeLocale === 'en') : ?>
<script src="<?= htmlspecialchars($base_path . 'assets/js/dls-i18n.js?v=' . (int) @filemtime(__DIR__ . '/../../public/assets/js/dls-i18n.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php endif;
endif; ?>
<title><?= htmlspecialchars($page_title) ?></title>

<!-- Inter and Material Symbols load via @font-face (font-display: swap) without blocking LCP image bandwidth. -->
<?php if (empty($skip_heavy_plugins)) : ?>
<link rel="preload" href="<?= $base_path ?>assets/fonts/DX_LMS_M_MaterialSymbolsOutlined.woff2" as="font" type="font/woff2" crossorigin="anonymous">
<?php endif; ?>

<!-- =====================================================
     FONT FACE DECLARATIONS (WOFF2 for ~66% smaller download)
     ===================================================== -->
<style>
    @font-face {
        font-family: 'Inter';
        font-style: normal;
        font-weight: 400;
        font-display: swap;
        src: url('<?= $base_path ?>assets/fonts/DX_LMS_M_Inter_Regular.woff2') format('woff2');
    }
    @font-face {
        font-family: 'Inter';
        font-style: normal;
        font-weight: 500;
        font-display: swap;
        src: url('<?= $base_path ?>assets/fonts/DX_LMS_M_Inter_Medium.woff2') format('woff2');
    }
    @font-face {
        font-family: 'Inter';
        font-style: normal;
        font-weight: 700;
        font-display: swap;
        src: url('<?= $base_path ?>assets/fonts/DX_LMS_M_Inter_Bold.woff2') format('woff2');
    }
    @font-face {
        font-family: 'Material Symbols Outlined';
        font-style: normal;
        font-weight: 400;
        font-display: swap;
        src: url('<?= $base_path ?>assets/fonts/DX_LMS_M_MaterialSymbolsOutlined.woff2') format('woff2');
    }

    /* Hide native browser cancel/clear buttons (Chromium/Safari/Edge) to avoid duplicate 'X' buttons. */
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

<!-- =====================================================
     Single Unified Stylesheet Stack (Zero Legacy Overrides)
     ===================================================== -->
<link rel="stylesheet" href="<?= $base_path ?>assets/css/DX_LMS_M_Tailwind_Output.css?v=<?= @filemtime(APP_ROOT . '/public/assets/css/DX_LMS_M_Tailwind_Output.css') ?: '1' ?>">
<?php if (empty($skip_heavy_plugins)) : ?>
<link rel="stylesheet" href="<?= $base_path ?>assets/css/DX_LMS_M_SmartEd_Clean.css?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/css/DX_LMS_M_SmartEd_Clean.css') ?>">
<link rel="stylesheet" href="<?= $base_path ?>assets/css/smarted/DX_LMS_M_Dark_Mode.css?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/css/smarted/DX_LMS_M_Dark_Mode.css') ?>" media="print" onload="this.media='all'">
<link rel="stylesheet" href="<?= $base_path ?>assets/css/smarted/DX_LMS_M_Support_Chat.css?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/css/smarted/DX_LMS_M_Support_Chat.css') ?>" media="print" onload="this.media='all'">
<link rel="stylesheet" href="<?= $base_path ?>assets/css/smarted/DX_LMS_M_Driver_And_Actions.css?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/css/smarted/DX_LMS_M_Driver_And_Actions.css') ?>" media="print" onload="this.media='all'">
<link rel="stylesheet" href="<?= $base_path ?>assets/vendor/driverjs/driver.css" media="print" onload="this.media='all'">
<noscript>
<link rel="stylesheet" href="<?= $base_path ?>assets/css/smarted/DX_LMS_M_Dark_Mode.css?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/css/smarted/DX_LMS_M_Dark_Mode.css') ?>">
<link rel="stylesheet" href="<?= $base_path ?>assets/css/smarted/DX_LMS_M_Support_Chat.css?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/css/smarted/DX_LMS_M_Support_Chat.css') ?>">
<link rel="stylesheet" href="<?= $base_path ?>assets/css/smarted/DX_LMS_M_Driver_And_Actions.css?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/css/smarted/DX_LMS_M_Driver_And_Actions.css') ?>">
<link rel="stylesheet" href="<?= $base_path ?>assets/vendor/driverjs/driver.css">
</noscript>
<script src="<?= $base_path ?>assets/vendor/driverjs/driver.js.iife.js" defer></script>
<script src="<?= $base_path ?>assets/js/guide/DX_LMS_M_Student_Guide_Steps.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/guide/DX_LMS_M_Student_Guide_Steps.js') ?>" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Student_User_Guide.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Student_User_Guide.js') ?>" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Network.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Network.js') ?>" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Student_Api.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Student_Api.js') ?>" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_SweetAlert2.min.js" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Helpers.js" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Form_Persist.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Form_Persist.js') ?>" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Image_Preview.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Image_Preview.js') ?>" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Notifications_Badge.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Notifications_Badge.js') ?>" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Action_Controls.js" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Table_Scroll_Hint.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Table_Scroll_Hint.js') ?>" defer></script>
<?php endif; ?>
<script src="<?= htmlspecialchars($base_path . 'assets/js/DX_LMS_M_Pwa_Install.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Pwa_Install.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>

<?php
require_once APP_ROOT . '/includes/DX_LMS_M_Notification_Prefs.php';
$__dlsNotifPrefs = dlsGetNotificationPrefs((int) ($_SESSION['student_id'] ?? 0));
?>
<script>
(function() {
    'use strict';
    window.DLS_NOTIF_PREFS = <?= json_encode($__dlsNotifPrefs, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?>;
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

<!-- =====================================================
     Dark Mode Early Initialization (Prevent FOUC) & DLS Theme Controller
     ===================================================== -->
<script>
(function() {
    'use strict';
    function applyRootTheme(theme) {
        var root = document.documentElement;
        var isDark = theme === 'dark';
        root.classList.toggle('dark', isDark);
        root.classList.toggle('light', !isDark);
        root.setAttribute('data-theme', isDark ? 'dark' : 'light');
        root.setAttribute('data-swal2-theme', isDark ? 'dark' : 'light');
        root.style.colorScheme = isDark ? 'dark' : 'light';
    }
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

    window.DLS_Theme = {
        get: function() {
            return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
        },
        toggle: function() {
            var next = this.get() === 'dark' ? 'light' : 'dark';
            this.set(next);
            return next;
        },
        set: function(theme) {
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

<!-- =====================================================
     Non-blocking Initialization Scripts
     ===================================================== -->
<script>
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
        document.addEventListener('DOMContentLoaded', function() {
            setTimeout(initializeApp, 1);
        });
    } else {
        setTimeout(initializeApp, 1);
    }
})();
</script>
<?php
$__devHost = strtolower((string) parse_url('https://' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST));
$__isDevAutoReload = getenv('APP_ENV') !== 'production'
    && in_array((string) ($_SERVER['REMOTE_ADDR'] ?? ''), ['127.0.0.1', '::1'], true)
    && in_array($__devHost, ['127.0.0.1', 'localhost'], true);
if ($__isDevAutoReload) :
    ?>
<script>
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
[data-dls-content-skeleton] {
    display: none !important;
}
html.dls-page-loading [data-dls-content-skeleton] {
    display: grid !important;
}
html.dls-page-loading [data-dls-content-target] {
    display: none !important;
}
.dls-skel-box {
    background: #E2E8F0;
    border-radius: 10px;
}
html.dark .dls-skel-box {
    background: #1E293B;
}
.dls-skel-panel {
    background: #E2E8F0;
    border-radius: 14px;
}
html.dark .dls-skel-panel {
    background: #1E293B;
}
</style>
<script>
(function() {
    var root = document.documentElement;
    var safetyTimer = null;
    var swapTimer = null;

    function hasContentSkeleton() {
        return Boolean(document.querySelector('[data-dls-content-skeleton]'));
    }

    function hideSkeleton() {
        clearTimeout(safetyTimer);
        root.classList.remove('dls-page-loading');
    }

    window.dlsScheduleListSwap = function(callback, delayMs) {
        var wait = typeof delayMs === 'number' ? delayMs : 110;
        clearTimeout(swapTimer);
        if (!hasContentSkeleton()) {
            if (typeof callback === 'function') callback();
            return;
        }
        root.classList.add('dls-page-loading');
        swapTimer = setTimeout(function() {
            try {
                if (typeof callback === 'function') callback();
            } finally {
                root.classList.remove('dls-page-loading');
            }
        }, wait);
    };

    if (document.readyState === 'loading') {
        root.classList.add('dls-page-loading');
        safetyTimer = setTimeout(hideSkeleton, 600);
        document.addEventListener('DOMContentLoaded', function() {
            if (hasContentSkeleton()) {
                setTimeout(hideSkeleton, 90);
            } else {
                hideSkeleton();
            }
        });
        window.addEventListener('load', hideSkeleton);
    }

    window.addEventListener('pageshow', hideSkeleton);

    document.addEventListener('click', function(evt) {
        var anchor = evt.target && evt.target.closest ? evt.target.closest('a[href]') : null;
        if (!anchor) return;
        if (evt.metaKey || evt.ctrlKey || evt.shiftKey || evt.altKey) return;
        if (anchor.target && anchor.target !== '_self') return;
        if (anchor.closest('[role="dialog"], .swal2-container')) return;
        var href = anchor.getAttribute('href') || '';
        if (!href || href.charAt(0) === '#' || href.indexOf('javascript:') === 0) return;
        if (href.indexOf('?route=') !== -1 || href.charAt(0) === '/') {
            if (hasContentSkeleton()) {
                root.classList.add('dls-page-loading');
                clearTimeout(safetyTimer);
                safetyTimer = setTimeout(hideSkeleton, 1200);
            }
        }
    });
})();
</script>
<style>
.dls-lazy-host {
    background-color: #E2E8F0;
}
html.dark .dls-lazy-host {
    background-color: #1E293B;
}
.dls-lazy-host.is-loaded {
    background-color: transparent;
}
img.dls-lazy-img {
    opacity: 0;
}
img.dls-lazy-img.is-loaded {
    opacity: 1;
}
</style>
<script src="<?= htmlspecialchars($base_path . 'assets/js/DX_LMS_M_Lazy_Images.js', ENT_QUOTES, 'UTF-8') ?>" defer></script>


