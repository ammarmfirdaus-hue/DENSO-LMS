<?php
/**
 * Komponen Unified Head — Learning Management System.
 *
 * Menyediakan elemen <head> standar untuk seluruh halaman aplikasi,
 * termasuk pemuatan Tailwind CSS (build dari CLI) dan konfigurasi font lokal (Inter, Material Symbols).
 *
 * Variabel yang Diterima:
 *   $page_title  - string  : Judul halaman untuk elemen <title>.
 *   $base_path   - string  : (opsional) Jalur relatif menuju direktori root.
 *
 * CATATAN DEVELOPER:
 * File ini menggunakan Tailwind CLI (bukan CDN).
 * Jika Anda menambahkan class Tailwind baru yang di-assign secara dinamis via PHP variable,
 * tambahkan class tersebut ke dalam "safelist" di tailwind.config.js,
 * lalu jalankan: npm run build
 */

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
<link rel="icon" type="image/png" href="<?= htmlspecialchars($icon_path, ENT_QUOTES, 'UTF-8') ?>">
<link rel="shortcut icon" type="image/png" href="<?= htmlspecialchars($icon_path, ENT_QUOTES, 'UTF-8') ?>">
<link rel="apple-touch-icon" sizes="180x180" href="<?= htmlspecialchars($base_path . 'assets/img/icon/dls-student-pwa-180.png', ENT_QUOTES, 'UTF-8') ?>">
<link rel="manifest" href="<?= htmlspecialchars($base_path . 'manifest.webmanifest', ENT_QUOTES, 'UTF-8') ?>">
<link rel="stylesheet" href="<?= htmlspecialchars($base_path . 'assets/css/DX_LMS_M_Pwa_Install.css', ENT_QUOTES, 'UTF-8') ?>">
<?php if (defined('APP_ENV') && APP_ENV === 'development'): ?>
<script src="http://127.0.0.1:47821/client.js" defer></script>
<?php endif; ?>
<title><?= htmlspecialchars($page_title) ?></title>

<!-- =====================================================
     CRITICAL RESOURCE PRELOADING
     Mencegah FOUT (Flash of Unstyled Text)
     ===================================================== -->
<link rel="preload" href="<?= $base_path ?>assets/fonts/DX_LMS_M_Inter_Regular.ttf" as="font" type="font/ttf" crossorigin="anonymous">
<link rel="preload" href="<?= $base_path ?>assets/fonts/DX_LMS_M_Inter_Medium.ttf" as="font" type="font/ttf" crossorigin="anonymous">
<link rel="preload" href="<?= $base_path ?>assets/fonts/DX_LMS_M_Inter_Bold.ttf" as="font" type="font/ttf" crossorigin="anonymous">
<link rel="preload" href="<?= $base_path ?>assets/fonts/DX_LMS_M_MaterialSymbolsOutlined.ttf" as="font" type="font/ttf" crossorigin="anonymous">

<!-- =====================================================
     FONT FACE DECLARATIONS
     Font swap menjaga teks tetap terbaca sebelum font lokal selesai dimuat
     ===================================================== -->
<style>
    @font-face {
        font-family: 'Inter';
        font-style: normal;
        font-weight: 400;
        font-display: swap;
        src: url('<?= $base_path ?>assets/fonts/DX_LMS_M_Inter_Regular.ttf') format('truetype');
    }
    @font-face {
        font-family: 'Inter';
        font-style: normal;
        font-weight: 500;
        font-display: swap;
        src: url('<?= $base_path ?>assets/fonts/DX_LMS_M_Inter_Medium.ttf') format('truetype');
    }
    @font-face {
        font-family: 'Inter';
        font-style: normal;
        font-weight: 700;
        font-display: swap;
        src: url('<?= $base_path ?>assets/fonts/DX_LMS_M_Inter_Bold.ttf') format('truetype');
    }
    @font-face {
        font-family: 'Material Symbols Outlined';
        font-style: normal;
        font-weight: 400;
        font-display: swap;
        src: url('<?= $base_path ?>assets/fonts/DX_LMS_M_MaterialSymbolsOutlined.ttf') format('truetype');
    }

    /* Sembunyikan tombol cancel/clear bawaan browser (Chromium/Safari/Edge) agar tidak terjadi duplikasi tombol 'X' */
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
     Tailwind CSS - Dimuat secara SYNCHRONOUS
     Mencegah FOUC (Flash of Unstyled Content) secara alami
     ===================================================== -->
<link rel="stylesheet" href="<?= $base_path ?>assets/css/DX_LMS_M_Dls_Tokens.css">
<link rel="stylesheet" href="<?= $base_path ?>assets/css/DX_LMS_M_Dls_Layout.css">
<link rel="stylesheet" href="<?= $base_path ?>assets/css/DX_LMS_M_Dls_Components.css">
<link rel="stylesheet" href="<?= $base_path ?>assets/css/DX_LMS_M_Tailwind_Output.css?v=<?= @filemtime(APP_ROOT . '/public/assets/css/DX_LMS_M_Tailwind_Output.css') ?: '1' ?>">
<link rel="stylesheet" href="<?= $base_path ?>assets/css/DX_LMS_M_Responsive_Redesign.css?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/css/DX_LMS_M_Responsive_Redesign.css') ?>">
<link rel="stylesheet" href="<?= $base_path ?>assets/css/DX_LMS_M_Coursera_Theme.css?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/css/DX_LMS_M_Coursera_Theme.css') ?>">
<link rel="stylesheet" href="<?= $base_path ?>assets/css/DX_LMS_M_Student_Experience.css">
<link rel="stylesheet" href="<?= $base_path ?>assets/css/DX_LMS_M_FoodDash_Theme.css">
<link rel="stylesheet" href="<?= $base_path ?>assets/css/DX_LMS_M_Modern_Lms_Theme.css?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/css/DX_LMS_M_Modern_Lms_Theme.css') ?>">
<link rel="stylesheet" href="<?= $base_path ?>assets/vendor/driverjs/driver.css">
<script src="<?= $base_path ?>assets/vendor/driverjs/driver.js.iife.js" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Student_User_Guide.js" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Network.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Network.js') ?>" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Student_Api.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Student_Api.js') ?>" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_SweetAlert2.min.js" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Helpers.js" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Form_Persist.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Form_Persist.js') ?>" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Image_Preview.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Image_Preview.js') ?>" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Notifications_Badge.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Notifications_Badge.js') ?>" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Action_Controls.js" defer></script>
<script src="<?= $base_path ?>assets/js/DX_LMS_M_Table_Scroll_Hint.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Table_Scroll_Hint.js') ?>" defer></script>
<script src="<?= htmlspecialchars($base_path . 'assets/js/DX_LMS_M_Pwa_Install.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Pwa_Install.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>

<!-- =====================================================
     Dark Mode Early Initialization (Prevent FOUC) & DLS Theme Controller
     ===================================================== -->
<script>
(function() {
    'use strict';
    try {
        var isExplicit = localStorage.getItem('dls_theme_explicit') === '1';
        var savedTheme = localStorage.getItem('dls_theme') || localStorage.getItem('theme');
        if (isExplicit && savedTheme === 'dark') {
            document.documentElement.classList.add('dark');
            document.documentElement.classList.remove('light');
            document.documentElement.setAttribute('data-theme', 'dark');
        } else {
            document.documentElement.classList.remove('dark');
            document.documentElement.classList.add('light');
            document.documentElement.setAttribute('data-theme', 'light');
        }
    } catch(e) {}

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
            if (theme === 'dark') {
                document.documentElement.classList.add('dark');
                document.documentElement.classList.remove('light');
                document.documentElement.setAttribute('data-theme', 'dark');
            } else {
                document.documentElement.classList.remove('dark');
                document.documentElement.classList.add('light');
                document.documentElement.setAttribute('data-theme', 'light');
            }
            localStorage.setItem('dls_theme', theme);
            localStorage.setItem('theme', theme);
            localStorage.setItem('dls_theme_explicit', '1');
            window.dispatchEvent(new CustomEvent('dls_theme_change', { detail: { theme: theme } }));
        }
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
$__devHost = strtolower((string) parse_url('http://' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST));
$__isDevAutoReload = getenv('APP_ENV') !== 'production'
    && in_array((string) ($_SERVER['REMOTE_ADDR'] ?? ''), ['127.0.0.1', '::1'], true)
    && in_array($__devHost, ['127.0.0.1', 'localhost'], true);
if ($__isDevAutoReload):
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


