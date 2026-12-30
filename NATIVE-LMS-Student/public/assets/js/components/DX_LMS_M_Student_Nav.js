/* ── Student Desktop Sidebar Auto-Hide, Menu Search, Theme & Logout Controls ── */
(function() {
    var MODE_KEY = 'dls_student_sidebar_mode';
    var SIDEBAR_PEEK_CLASS = 'dls-sidebar-peek';
    var nav = document.getElementById('bottomNavBar');
    var showBtn = document.getElementById('dlsSidebarShowBtn');
    var hideBtn = document.getElementById('dlsSidebarHideBtn');
    var hideIcon = document.getElementById('dlsSidebarHideIcon');
    var edgeZone = document.getElementById('dlsSidebarEdgeZone');
    var isDesktop = function() { return window.innerWidth >= 1024; };
    var isPinned = true;
    var hideTimer = null;

    function syncPinUi() {
        if (hideBtn) {
            hideBtn.title = isPinned ? 'Aktifkan Auto-Hide Sidebar' : 'Sematkan Sidebar Tetap Terbuka';
            hideBtn.setAttribute('aria-label', hideBtn.title);
            hideBtn.setAttribute('aria-expanded', isPinned ? 'true' : 'false');
        }
        if (hideIcon) hideIcon.textContent = isPinned ? 'menu_open' : 'menu';
        if (showBtn) showBtn.setAttribute('aria-expanded', isPinned ? 'true' : 'false');
    }

    function setPeek(peekOpen) {
        if (!isDesktop() || isPinned) {
            document.body.classList.remove(SIDEBAR_PEEK_CLASS);
            return;
        }
        document.body.classList.toggle(SIDEBAR_PEEK_CLASS, Boolean(peekOpen));
        if (nav) nav.setAttribute('aria-hidden', peekOpen ? 'false' : 'true');
    }

    function cancelHideTimer() {
        if (hideTimer) {
            clearTimeout(hideTimer);
            hideTimer = null;
        }
    }

    function scheduleAutoHide(delayMs) {
        cancelHideTimer();
        if (!isDesktop() || isPinned) return;
        hideTimer = setTimeout(function() {
            setPeek(false);
        }, typeof delayMs === 'number' ? delayMs : 280);
    }

    function openPeek() {
        cancelHideTimer();
        if (!isDesktop() || isPinned) return;
        setPeek(true);
    }

    function applyState(pinned, animate) {
        if (!nav) return;
        if (!isDesktop()) {
            document.body.classList.remove('dls-sidebar-hidden', SIDEBAR_PEEK_CLASS);
            nav.classList.remove('dls-sidebar-collapsed', 'dls-sidebar-hover-expand');
            nav.setAttribute('aria-hidden', 'false');
            return;
        }
        if (!animate) {
            nav.style.transition = 'none';
            document.body.classList.add('dls-sidebar-no-anim');
        }
        var hidden = !pinned;
        document.body.classList.toggle('dls-sidebar-hidden', hidden);
        if (pinned) document.body.classList.remove(SIDEBAR_PEEK_CLASS);
        nav.setAttribute('aria-hidden', hidden && !document.body.classList.contains(SIDEBAR_PEEK_CLASS) ? 'true' : 'false');
        syncPinUi();
        if (!animate) {
            nav.offsetHeight;
            nav.style.transition = '';
            document.body.classList.remove('dls-sidebar-no-anim');
        }
    }

    function restoreState() {
        try {
            isPinned = localStorage.getItem(MODE_KEY) !== 'auto';
        } catch {
            isPinned = true;
        }
        applyState(isPinned, false);
    }

    window.toggleStudentSidebar = function() {
        cancelHideTimer();
        isPinned = !isPinned;
        try { localStorage.setItem(MODE_KEY, isPinned ? 'pinned' : 'auto'); } catch { /* Ignore storage errors. */ }
        applyState(isPinned, true);
    };

    if (edgeZone) edgeZone.addEventListener('mouseenter', openPeek);
    if (showBtn) {
        showBtn.addEventListener('mouseenter', openPeek);
        showBtn.addEventListener('focus', openPeek);
    }
    if (nav) {
        nav.addEventListener('mouseenter', cancelHideTimer);
        nav.addEventListener('mouseleave', function(ev) {
            if (!isDesktop() || isPinned) return;
            var toEl = ev && ev.relatedTarget;
            if (toEl && (toEl === showBtn || toEl === edgeZone)) return;
            scheduleAutoHide(260);
        });
    }

    window.addEventListener('resize', function() { applyState(isPinned, false); });
    document.addEventListener('DOMContentLoaded', restoreState);
    if (document.readyState !== 'loading') restoreState();
})();

window.filterStudentMenu = function(query) {
    query = (query || '').toLowerCase().trim();
    var clearBtn = document.getElementById('btnStudentClearSearch');
    if (clearBtn) clearBtn.classList.toggle('hidden', !query);
    var nav = document.getElementById('bottomNavBar');
    if (!nav) return;

    var linkIds = ['nav-beranda', 'nav-course', 'nav-nilai', 'nav-riwayat', 'nav-notifikasi', 'nav-profil-desktop'];
    var matchedCount = 0;

    linkIds.forEach(function(id) {
        var el = document.getElementById(id);
        if (!el) return;
        var text = (el.textContent || '').replace(/[\r\n\t]+/g, ' ').toLowerCase();
        var isMatch = !query || text.indexOf(query) !== -1;
        el.style.display = isMatch ? '' : 'none';
        if (isMatch) matchedCount++;
    });

    var emptyMsg = document.getElementById('studentMenuNoResult');
    if (emptyMsg) emptyMsg.classList.toggle('hidden', !query || matchedCount > 0);
};

window.clearStudentMenuSearch = function() {
    var input = document.getElementById('studentMenuSearch');
    if (input) {
        input.value = '';
        window.filterStudentMenu('');
        input.focus();
    }
};

window.toggleStudentProfileDropup = function() {
    var menu = document.getElementById('studentProfileDropup');
    var chevron = document.getElementById('profileDropupChevron');
    if (!menu) return;
    var isHidden = menu.classList.contains('hidden');
    menu.classList.toggle('hidden', !isHidden);
    menu.classList.toggle('flex', isHidden);
    if (chevron) chevron.classList.toggle('rotate-180', isHidden);
};

window.toggleStudentMobileProfileMenu = function(forceOpen) {
    var menu = document.getElementById('studentMobileProfileDropup');
    var backdrop = document.getElementById('studentMobileMenuBackdrop');
    var trigger = document.getElementById('nav-profil');
    if (!menu || !trigger) return;
    var shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : menu.classList.contains('hidden');
    menu.classList.toggle('hidden', !shouldOpen);
    menu.classList.toggle('flex', shouldOpen);
    if (backdrop) backdrop.classList.toggle('hidden', !shouldOpen);
    trigger.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
};

window.toggleStudentTheme = function() {
    if (window.DLS_Theme) {
        var next = window.DLS_Theme.toggle();
        window.updateThemeUI(next);
    }
};

window.updateThemeUI = function(theme) {
    var fallbackTheme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    var current = theme || (window.DLS_Theme ? window.DLS_Theme.get() : fallbackTheme);
    var isDark = current === 'dark';
    var badge = document.getElementById('themeStatusBadge');
    var icon = document.getElementById('themeIcon');
    var mobileIcon = document.getElementById('mobileMenuThemeIcon');
    var mobileLabel = document.getElementById('mobileMenuThemeLabel');
    if (badge) badge.textContent = isDark ? 'Gelap' : 'Normal';
    if (icon) icon.textContent = isDark ? 'light_mode' : 'dark_mode';
    if (mobileIcon) mobileIcon.textContent = isDark ? 'light_mode' : 'dark_mode';
    if (mobileLabel) mobileLabel.textContent = isDark ? 'Mode Terang' : 'Mode Gelap';
};

window.submitStudentLogout = function() {
    var form = document.getElementById('logoutForm') || document.getElementById('studentNavLogoutForm');
    if (!form) {
        console.error('Form logout aman tidak tersedia pada halaman ini.');
        return;
    }
    if (typeof form.requestSubmit === 'function') form.requestSubmit();
    else form.submit();
};

window.confirmStudentLogout = function() {
    if (window.DLS && window.DLS.confirm) {
        window.DLS.confirm({
            title: 'Konfirmasi Keluar',
            text: 'Apakah Anda yakin ingin mengakhiri sesi pembelajaran ini?',
            confirmText: 'Ya, Keluar',
            cancelText: 'Tetap di Sini',
            danger: true
        }).then(function(confirmed) {
            if (confirmed) window.submitStudentLogout();
        });
    } else if (typeof Swal !== 'undefined') {
        Swal.fire({
            title: 'Konfirmasi Keluar',
            text: 'Apakah Anda yakin ingin mengakhiri sesi pembelajaran ini?',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Ya, Keluar',
            cancelButtonText: 'Batal',
            confirmButtonColor: '#d71920'
        }).then(function(r) {
            if (r.isConfirmed) window.submitStudentLogout();
        });
    } else {
        window.addEventListener('DLSReady', function() {
            window.confirmStudentLogout();
        }, { once: true });
    }
};

document.addEventListener('DOMContentLoaded', function() {
    window.updateThemeUI();
    var backdrop = document.getElementById('studentMobileMenuBackdrop');
    if (backdrop) {
        backdrop.addEventListener('click', function() {
            window.toggleStudentMobileProfileMenu(false);
        });
    }
    document.addEventListener('click', function(e) {
        var mobileMenu = document.getElementById('studentMobileProfileDropup');
        var mobileTrigger = document.getElementById('nav-profil');
        if (mobileMenu && !mobileMenu.classList.contains('hidden') &&
            !mobileMenu.contains(e.target) && mobileTrigger && !mobileTrigger.contains(e.target)) {
            window.toggleStudentMobileProfileMenu(false);
        }

        var menu = document.getElementById('studentProfileDropup');
        var trigger = document.getElementById('btnStudentProfileTrigger');
        if (menu && trigger && !menu.classList.contains('hidden') && !menu.contains(e.target) && !trigger.contains(e.target)) {
            menu.classList.add('hidden');
            menu.classList.remove('flex');
            var chevron = document.getElementById('profileDropupChevron');
            if (chevron) chevron.classList.remove('rotate-180');
        }
    });
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') window.toggleStudentMobileProfileMenu(false);
    });
    window.addEventListener('resize', function() {
        if (window.innerWidth >= 1024) window.toggleStudentMobileProfileMenu(false);
    });
});

