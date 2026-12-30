(function () {
    'use strict';

    if (typeof window === 'undefined' || typeof document === 'undefined' || window.DLS_ModalLock) {
        return;
    }

    var STYLE_ID = 'dls-modal-lock-styles';
    var ATTR_NAME = 'data-dls-modal-open';
    var INERT_ATTR = 'data-dls-bg-inert';
    var lastTouchY = null;
    var activeLocked = false;
    var syncScheduled = false;

    function ensureStyles() {
        if (document.getElementById(STYLE_ID)) return;
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = [
            'html[' + ATTR_NAME + '="true"], html[' + ATTR_NAME + '="true"] body {',
            '  overflow: hidden !important;',
            '  overscroll-behavior: none !important;',
            '  touch-action: none !important;',
            '}',
            'html[' + ATTR_NAME + '="true"] dialog,',
            'html[' + ATTR_NAME + '="true"] .swal2-container,',
            'html[' + ATTR_NAME + '="true"] #curriculumDropdown,',
            'html[' + ATTR_NAME + '="true"] #studentMobileProfileDropup,',
            'html[' + ATTR_NAME + '="true"] #dlsImgPreviewBackdrop {',
            '  overscroll-behavior: contain;',
            '  touch-action: pan-y pinch-zoom;',
            '}'
        ].join('\n');
        (document.head || document.documentElement).appendChild(style);
    }

    function isElementVisible(el) {
        if (!el?.isConnected) return false;
        if (el.hidden || el.classList.contains('hidden')) return false;
        if (el.getAttribute('aria-hidden') === 'true') return false;
        var style = window.getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
    }

    function isDialogOpen(el) {
        if (!el?.isConnected) return false;
        if (el.hasAttribute('open') || el.classList.contains('is-open') || el.dataset?.open === 'true') {
            return true;
        }
        return el.classList.contains('flex') && !el.classList.contains('hidden') && el.getAttribute('aria-hidden') !== 'true';
    }

    function findActiveModalLayer() {
        var swal = document.querySelector('.swal2-container');
        if (swal && isElementVisible(swal)) return swal;

        var imgPrev = document.getElementById('dlsImgPreviewBackdrop');
        if (imgPrev && isElementVisible(imgPrev)) return imgPrev;

        var dialogs = document.querySelectorAll('dialog');
        for (var i = dialogs.length - 1; i >= 0; i -= 1) {
            if (isDialogOpen(dialogs[i])) return dialogs[i];
        }

        if (window.innerWidth < 1024) {
            var curr = document.getElementById('curriculumDropdown');
            if (curr?.dataset?.open === 'true') return curr;
        }

        var dropup = document.getElementById('studentMobileProfileDropup');
        if (dropup && isElementVisible(dropup)) return dropup;

        return null;
    }

    function setBackgroundInert(layer) {
        var targets = [
            document.getElementById('topAppBar'),
            document.querySelector('main.dls-main, main.dls-main-sub'),
            document.getElementById('dlsStudentFooter')
        ];
        targets.forEach(function (el) {
            if (!el) return;
            var shouldLock = Boolean(layer) && !el.contains(layer);
            if (shouldLock) {
                if ('inert' in el) el.inert = true;
                el.setAttribute(INERT_ATTR, 'true');
            } else if (el.getAttribute(INERT_ATTR) === 'true') {
                if ('inert' in el) el.inert = false;
                el.removeAttribute(INERT_ATTR);
            } else {
                // Element was not previously marked inert by modal lock.
            }
        });
    }

    function findScrollableAncestor(target, boundary) {
        var node = target instanceof Element ? target : null;
        while (node && node !== document.body && node !== document.documentElement) {
            var style = window.getComputedStyle(node);
            var canScrollY = (style.overflowY === 'auto' || style.overflowY === 'scroll')
                && node.scrollHeight > node.clientHeight + 1;
            if (canScrollY) return node;
            if (node === boundary) break;
            node = node.parentElement;
        }
        return null;
    }

    function shouldBlockScroll(target, deltaY) {
        var layer = findActiveModalLayer();
        if (!layer) return false;
        if (!layer.contains(target)) return true;

        var scroller = findScrollableAncestor(target, layer);
        if (!scroller) return true;

        if (deltaY < 0 && scroller.scrollTop <= 0) return true;
        return deltaY > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
    }

    function handleWheel(event) {
        if (!activeLocked || event.ctrlKey) return;
        if (shouldBlockScroll(event.target, event.deltaY)) {
            event.preventDefault();
        }
    }

    function handleTouchStart(event) {
        if (!activeLocked || event.touches.length !== 1) {
            lastTouchY = null;
            return;
        }
        lastTouchY = event.touches[0].clientY;
    }

    function handleTouchMove(event) {
        if (!activeLocked || event.touches.length > 1) return;
        var currentY = event.touches[0].clientY;
        var deltaY = lastTouchY === null ? 0 : lastTouchY - currentY;
        lastTouchY = currentY;
        if (shouldBlockScroll(event.target, deltaY)) {
            event.preventDefault();
        }
    }

    function handleTouchEnd() {
        lastTouchY = null;
    }

    function syncLockState() {
        syncScheduled = false;
        var layer = findActiveModalLayer();
        var shouldLock = Boolean(layer);

        if (shouldLock !== activeLocked) {
            activeLocked = shouldLock;
            if (shouldLock) {
                document.documentElement.setAttribute(ATTR_NAME, 'true');
            } else {
                document.documentElement.removeAttribute(ATTR_NAME);
                lastTouchY = null;
            }
        }
        setBackgroundInert(layer);
    }

    function scheduleSync() {
        if (syncScheduled) return;
        syncScheduled = true;
        window.requestAnimationFrame(syncLockState);
    }

    ensureStyles();

    var observer = new MutationObserver(scheduleSync);
    observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'open', 'data-open', 'aria-hidden', 'style']
    });

    document.addEventListener('wheel', handleWheel, { passive: false });
    document.addEventListener('touchstart', handleTouchStart, { passive: true });
    document.addEventListener('touchmove', handleTouchMove, { passive: false });
    document.addEventListener('touchend', handleTouchEnd, { passive: true });
    document.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    window.addEventListener('resize', scheduleSync, { passive: true });
    window.addEventListener('dls:page-changed', scheduleSync);

    syncLockState();

    window.DLS_ModalLock = {
        sync: syncLockState,
        isLocked: function () { return activeLocked; }
    };
})();
