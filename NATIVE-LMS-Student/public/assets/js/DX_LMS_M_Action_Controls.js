// Auto-decorates buttons and action links with matching Material Symbols icons and 2x2 grid classes.
(function () {
    'use strict';

    var actionIcons = [
        { pattern: /hapus|delete|remove|nonaktifkan|keluar|logout/i, icon: 'delete' },
        { pattern: /edit|ubah|perbarui|update/i, icon: 'edit' },
        { pattern: /tambah|buat|create|add|baru/i, icon: 'add' },
        { pattern: /simpan|save|perbarui akun/i, icon: 'save' },
        { pattern: /kirim|send|publikasi|ajukan/i, icon: 'send' },
        { pattern: /export|ekspor|download|unduh/i, icon: 'download' },
        { pattern: /upload|unggah|pilih berkas/i, icon: 'upload' },
        { pattern: /cari|search/i, icon: 'search' },
        { pattern: /filter/i, icon: 'filter_list' },
        { pattern: /tutup|close|batal|cancel/i, icon: 'close' },
        { pattern: /masuk|login/i, icon: 'login' },
        { pattern: /lihat|buka|detail|preview|pratinjau/i, icon: 'visibility' },
        { pattern: /notifikasi|notification/i, icon: 'notifications' },
        { pattern: /forum|diskusi|balas|reply/i, icon: 'forum' },
        { pattern: /course|kursus|materi|pelajaran/i, icon: 'menu_book' },
        { pattern: /nilai|grade|skor/i, icon: 'grade' },
        { pattern: /lebih|selengkapnya|tampilkan semua|sembunyikan/i, icon: 'expand_more' },
        { pattern: /quiz|ujian|asesmen|assessment/i, icon: 'quiz' },
        { pattern: /tandai.*dibaca|selesai|setuju|approved|lulus/i, icon: 'check_circle' },
        { pattern: /password|kata sandi|tampilkan password/i, icon: 'visibility' },
        { pattern: /sebelumnya|kembali|back/i, icon: 'arrow_back' },
        { pattern: /berikutnya|lanjut|next/i, icon: 'arrow_forward' },
        { pattern: /profil|pengguna|akun|user/i, icon: 'person' }
    ];
    var actionSelector = 'button,a[role="button"],input[type="submit"],input[type="button"]';

    // Matches control text against Indonesian/English keywords to pick an icon name.
    function iconFor(label) {
        for (var entry of actionIcons) {
            if (entry.pattern.test(label)) return entry.icon;
        }
        return '';
    }

    var iconOnlyPattern = /^(detail|lihat|buka|pratinjau|preview|edit|ubah|perbarui|hapus|delete|remove|unduh|download|salin|copy|lihat detail|buka lagi|detail nilai)$/i;

    // Collapses compact row action buttons without numeric counts into icon-only squares with tooltips.
    var ICON_SELECTOR = 'svg,img,.material-symbol,.material-symbols-outlined,.material-icons';
    var ATTR_ARIA_LABEL = 'aria-label';
    function maybeCollapseToIconOnly(control, visibleText) {
        if (control.tagName === 'INPUT') return;
        if (control.dataset.dlsKeepLabel === 'true') return;
        if (!visibleText || /\d/.test(visibleText)) return;
        if (!control.closest('td, .dls-action-row, [data-dls-icon-actions="true"]')) return;
        if (!iconOnlyPattern.test(visibleText)) return;
        if (!control.querySelector(ICON_SELECTOR)) return;

        if (!control.getAttribute('title')) control.setAttribute('title', visibleText);
        if (!control.getAttribute(ATTR_ARIA_LABEL)) control.setAttribute(ATTR_ARIA_LABEL, visibleText);
        Array.prototype.slice.call(control.childNodes).forEach(function (node) {
            if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
                node.textContent = '';
            } else if (node.nodeType === Node.ELEMENT_NODE) {
                var isIcon = node.matches(ICON_SELECTOR) || node.querySelector(ICON_SELECTOR);
                if (!isIcon && node.textContent.trim()) node.classList.add('sr-only');
            } else {
                // Ignore comment and non-text/element nodes.
            }
        });
        control.classList.add('dls-action-icon-only');
    }

    function ensureButtonIcon(control, label) {
        var hasIcon = control.querySelector(ICON_SELECTOR);
        if (hasIcon || !label || control.tagName === 'INPUT') return;
        var iconName = iconFor(label);
        if (!iconName) return;
        var icon = document.createElement('span');
        icon.className = 'material-symbols-outlined dls-action-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = iconName;
        control.prepend(icon);
    }

    function applySolidFallback(control) {
        var match = /rgba?\(([^)]+)\)/.exec(getComputedStyle(control).backgroundColor);
        var channels = match ? match[1].split(',').map(Number) : null;
        var alpha = channels?.length === 4 ? channels[3] : 1;
        if (channels && alpha >= 0.85) return;
        var text = /rgba?\(([^)]+)\)/.exec(getComputedStyle(control).color);
        var rgb = text ? text[1].split(',').map(Number) : [];
        var lightText = rgb.length >= 3 && rgb.slice(0, 3).every(function (value) { return value > 220; });
        control.classList.add(lightText ? 'dls-action-solid-primary' : 'dls-action-solid-neutral');
    }

    // Prepends an icon (if missing), collapses row actions without counts, and ensures solid fallback styles.
    function decorate(control) {
        if (control.dataset.dlsActionIgnore === 'true') return;
        if (control.closest('[data-dls-action-ignore="true"], #bottomNavBar, [role="tablist"], .driver-popover, #dls-student-guide-menu, .swal2-container')) return;
        if (control.matches('[role="tab"], .dls-mobile-profile-trigger')) return;
        if (control.dataset.dlsActionDecorated === 'true') return;
        control.dataset.dlsActionDecorated = 'true';
        control.classList.add('dls-action-control');
        var visibleText = (control.innerText || control.value || '').replace(/\s+/g, ' ').trim();
        var label = [control.getAttribute(ATTR_ARIA_LABEL), control.getAttribute('title'), visibleText]
            .filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
        ensureButtonIcon(control, label);
        maybeCollapseToIconOnly(control, visibleText);
        applySolidFallback(control);
    }

    function isActionVisible(control) {
        for (var element = control; element?.nodeType === Node.ELEMENT_NODE; element = element.parentElement) {
            var style = getComputedStyle(element);
            if (element.hidden || style.display === 'none' || style.visibility === 'hidden') return false;
        }
        return true;
    }

    // Keeps icon-only groups inline; uses a 2x2 grid only for 4 labeled action controls.
    function updateActionGroup(group) {
        if (group?.nodeType !== Node.ELEMENT_NODE) return;

        var controls = Array.prototype.slice.call(group.children);
        var containsOnlyActions = controls.length > 0 && controls.every(function (control) {
            return control.matches(actionSelector);
        });
        var hasIconOnly = controls.some(function (control) {
            return control.classList.contains('dls-action-icon-only');
        });
        var visibleCount = containsOnlyActions ? controls.filter(isActionVisible).length : 0;
        group.classList.toggle('dls-action-grid-2x2', visibleCount === 4 && !hasIconOnly);
        if (containsOnlyActions && hasIconOnly) group.classList.add('dls-action-icon-group');
    }

    // Scans a DOM subtree (or the whole document) and decorates matching action controls.
    function scan(root) {
        root = root || document;
        var controls = Array.prototype.slice.call(root.querySelectorAll(actionSelector));
        if (root.matches?.(actionSelector)) controls.unshift(root);
        controls.forEach(decorate);
        controls.forEach(function (control) { updateActionGroup(control.parentElement); });
    }

    scan();
    new MutationObserver(function (records) {
        records.forEach(function (record) {
            updateActionGroup(record.target);
            record.addedNodes.forEach(function (node) {
                if (node.nodeType === Node.ELEMENT_NODE) scan(node);
            });
        });
    }).observe(document.documentElement, { childList: true, subtree: true });

    // Universal centered-spinner & rate-limit controller for processing, submit, fetch, and CTA controls.
    var PROCESS_VERBS = new Set([
        'masuk', 'login', 'daftar', 'enroll', 'simpan', 'save', 'kirim', 'send',
        'hapus', 'delete', 'remove', 'edit', 'ubah', 'perbarui', 'update', 'buat',
        'tambah', 'create', 'add', 'unduh', 'download', 'export', 'ekspor', 'cetak',
        'print', 'cari', 'search', 'filter', 'reset', 'muat', 'load', 'lacak',
        'refresh', 'sinkron', 'sync', 'pulihkan', 'restore', 'setuju', 'setujui',
        'approve', 'tolak', 'reject', 'mulai', 'lanjut', 'lanjutkan', 'selesai',
        'koreksi', 'verify', 'verifikasi', 'ajukan', 'publikasi', 'publish',
        'aktivasi', 'nonaktif', 'nonaktifkan', 'arsip', 'tandai', 'salin', 'copy',
        'otp', 'keluar', 'logout', 'uji', 'test'
    ]);
    var PROCESS_PHRASES = ['buka portal', 'kembali ke', 'lihat detail', 'lihat riwayat'];
    var CLOSE_LABEL_WORDS = new Set(['tutup', 'batal', 'cancel', 'close', 'tutup modal', 'batal modal']);
    var SPIN_IGNORE_CONTAINERS = '[data-dls-spin-ignore="true"], #bottomNavBar, #studentMobileProfileDropup, #dlsSidebarShowBtn, #dlsRightPanel, #curriculumDropdown, .eb-nav-aside, #dlsAdminSidebar, aside nav, nav.fixed.bottom-0, .driver-popover, #dls-student-guide-menu, #dlsImagePreviewOverlay';
    var PROCESSING_CLASS = 'dls-btn-processing';
    var processClickSelector = 'button, a[role="button"], a[href], input[type="submit"], input[type="button"]';
    var activeButtonStates = new WeakMap();
    var activeControls = new Set();
    var recentInteractContext = null;

    function resolveControlLabel(control) {
        var visible = (control.innerText || control.textContent || control.value || '').replace(/\s+/g, ' ').trim();
        return [control.getAttribute(ATTR_ARIA_LABEL), control.getAttribute('title'), visible]
            .filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    }

    function hasProcessVerb(label) {
        var normalized = String(label || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
        if (!normalized) return false;
        var tokens = normalized.split(/\s+/);
        if (tokens.some(function (t) { return PROCESS_VERBS.has(t); })) return true;
        var joined = tokens.join(' ');
        return PROCESS_PHRASES.some(function (phrase) { return joined.includes(phrase); });
    }

    function isSpinIgnoredControl(control) {
        if (!control || control.closest(SPIN_IGNORE_CONTAINERS)) return true;
        if (control.getAttribute('aria-disabled') === 'true') return true;
        var role = control.getAttribute('role');
        if (role === 'switch' || role === 'tab' || control.classList.contains('dls-toggle-switch') || control.classList.contains('toggle-track')) return true;
        if ('epTab' in (control.dataset || {}) || 'schedTab' in (control.dataset || {})) return true;
        if (control.classList.contains('dls-ep-close') || control.classList.contains('sn-modal-close') || control.id === 'dls-guide-close') return true;
        var isSubmit = control.getAttribute('type') === 'submit';
        if (!isSubmit && CLOSE_LABEL_WORDS.has(resolveControlLabel(control).toLowerCase())) return true;
        return !isSubmit && (control.id === 'togglePassword' || /password|kata sandi/i.test(control.getAttribute(ATTR_ARIA_LABEL) || ''));
    }

    function isNavigationCtaAnchor(control) {
        if (control.tagName !== 'A') return false;
        if (control.hasAttribute('download') || (control.target && control.target !== '_self')) return false;
        var href = control.getAttribute('href') || '';
        if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) {
            return false;
        }
        return control.classList.contains('dls-btn')
            || control.classList.contains('fd-btn')
            || control.classList.contains('dls-action-control')
            || control.classList.contains('dls-action-icon-btn')
            || control.getAttribute('role') === 'button'
            || control.classList.contains('rounded-lg')
            || control.classList.contains('rounded-xl')
            || control.classList.contains('rounded-full');
    }

    function isProcessActionControl(control) {
        if (isSpinIgnoredControl(control)) return false;
        if (control.getAttribute('type') === 'submit') return true;
        if (control.tagName === 'BUTTON' && !control.getAttribute('type') && Boolean(control.closest('form'))) return true;
        if (isNavigationCtaAnchor(control)) return true;
        if (control.classList.contains('dls-action-icon-only') || control.classList.contains('dls-action-icon-btn')) return true;
        if (control.hasAttribute('aria-pressed') || control.hasAttribute('aria-expanded')) return false;
        return hasProcessVerb(resolveControlLabel(control));
    }

    function injectSpinnerOverlay(control) {
        if (control.tagName === 'INPUT') return;
        if (control.querySelector(':scope > .dls-btn-spinner-wrap')) return;
        var wrap = document.createElement('span');
        wrap.className = 'dls-btn-spinner-wrap';
        wrap.setAttribute('aria-hidden', 'true');
        var spinner = document.createElement('span');
        spinner.className = 'dls-btn-spinner';
        wrap.appendChild(spinner);
        control.appendChild(wrap);
    }

    function finalizeStop(control) {
        var state = activeButtonStates.get(control);
        if (!state) return;
        if (state.releaseTimer) window.clearTimeout(state.releaseTimer);
        if (state.safetyTimer) window.clearTimeout(state.safetyTimer);
        activeButtonStates.delete(control);
        activeControls.delete(control);
        control.classList.remove(PROCESSING_CLASS);
        delete control.dataset.dlsProcessing;
        control.style.removeProperty('--dls-spinner-color');
        control.removeAttribute('aria-busy');
        if (control.tagName === 'BUTTON' || control.tagName === 'INPUT') {
            control.disabled = state.originallyDisabled;
        }
        var wrap = control.querySelector(':scope > .dls-btn-spinner-wrap[aria-hidden="true"]');
        if (wrap) wrap.remove();
        control.dataset.dlsCooldownUntil = String(Date.now() + 260);
    }

    function scheduleRelease(control, immediate) {
        var state = activeButtonStates.get(control);
        if (!state) return;
        if (!immediate && state.pendingPromises.size > 0) return;
        var remaining = immediate ? 0 : Math.max(0, state.minUntil - Date.now());
        if (state.releaseTimer) window.clearTimeout(state.releaseTimer);
        if (remaining === 0) {
            finalizeStop(control);
            return;
        }
        state.releaseTimer = window.setTimeout(function () { finalizeStop(control); }, remaining);
    }

    function startControlProcessing(control, options) {
        if (!control?.isConnected || isSpinIgnoredControl(control)) return;
        var opts = options || {};
        var existing = activeButtonStates.get(control);
        var now = Date.now();
        var minMs = typeof opts.minMs === 'number' ? opts.minMs : 320;
        var timeoutMs = typeof opts.timeoutMs === 'number' ? opts.timeoutMs : 30000;
        if (existing) {
            existing.minUntil = Math.max(existing.minUntil, now + minMs);
            return;
        }
        var computedColor = getComputedStyle(control).color || '#ffffff';
        var state = {
            originallyDisabled: Boolean(control.disabled),
            minUntil: now + minMs,
            pendingPromises: new Set(),
            releaseTimer: null,
            safetyTimer: window.setTimeout(function () { finalizeStop(control); }, timeoutMs)
        };
        activeButtonStates.set(control, state);
        activeControls.add(control);
        control.style.setProperty('--dls-spinner-color', computedColor);
        control.dataset.dlsProcessing = 'true';
        control.setAttribute('aria-busy', 'true');
        control.classList.add(PROCESSING_CLASS);
        injectSpinnerOverlay(control);
        if (control.tagName === 'BUTTON' || control.tagName === 'INPUT') {
            control.disabled = true;
        }
    }

    function recordRecentInteraction(control) {
        if (!control || isSpinIgnoredControl(control)) return;
        if (recentInteractContext?.clearTimer) window.clearTimeout(recentInteractContext.clearTimer);
        recentInteractContext = {
            control: control,
            at: Date.now(),
            fetchStarted: false,
            clearTimer: window.setTimeout(function () {
                if (recentInteractContext?.control === control) recentInteractContext = null;
            }, 60)
        };
    }

    function trackFetchForControl(control, promise) {
        startControlProcessing(control, { minMs: 280, timeoutMs: 30000 });
        var state = activeButtonStates.get(control);
        if (!state) return;
        state.pendingPromises.add(promise);
        Promise.resolve(promise).then(
            function () { state.pendingPromises.delete(promise); scheduleRelease(control, false); },
            function () { state.pendingPromises.delete(promise); scheduleRelease(control, false); }
        );
    }

    function installGlobalFetchTracker() {
        if (typeof window.fetch !== 'function' || window.fetch.__dlsWrapped) return;
        var nativeFetch = window.fetch.bind(window);
        var wrappedFetch = function dlsTrackedFetch(input, init) {
            var promise = nativeFetch(input, init);
            if (recentInteractContext && Date.now() - recentInteractContext.at <= 60) {
                recentInteractContext.fetchStarted = true;
                trackFetchForControl(recentInteractContext.control, promise);
            }
            return promise;
        };
        wrappedFetch.__dlsWrapped = true;
        window.fetch = wrappedFetch;
    }

    function handleActionClickCapture(event) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        var control = event.target?.closest?.(processClickSelector);
        if (!control || isSpinIgnoredControl(control)) return;
        var cooldownUntil = Number(control.dataset.dlsCooldownUntil || 0);
        if (control.dataset.dlsProcessing === 'true' || Date.now() < cooldownUntil) {
            event.preventDefault();
            event.stopImmediatePropagation();
            return;
        }
        recordRecentInteraction(control);
        if (!isProcessActionControl(control)) return;
        var isNavLink = isNavigationCtaAnchor(control);
        window.setTimeout(function () {
            if (!control.isConnected || control.dataset.dlsProcessing === 'true' || control.disabled) return;
            if (recentInteractContext?.control === control && recentInteractContext.fetchStarted) return;
            startControlProcessing(control, { minMs: isNavLink ? 1200 : 420, timeoutMs: 12000 });
            if (!isNavLink) scheduleRelease(control, false);
        }, 0);
    }

    function resolveSubmitControl(form, event) {
        if (event.submitter instanceof HTMLElement) return event.submitter;
        return form.querySelector('button[type="submit"], button:not([type]), input[type="submit"]');
    }

    function handleFormSubmitCapture(event) {
        var form = event.target;
        if (form?.tagName !== 'FORM') return;
        var submitter = resolveSubmitControl(form, event);
        if (!submitter || isSpinIgnoredControl(submitter)) return;
        recordRecentInteraction(submitter);
    }

    function handleFormSubmitBubble(event) {
        var form = event.target;
        if (form?.tagName !== 'FORM') return;
        var submitter = resolveSubmitControl(form, event);
        if (!submitter || isSpinIgnoredControl(submitter)) return;
        if (!event.defaultPrevented) {
            startControlProcessing(submitter, { minMs: 1500, timeoutMs: 25000 });
            return;
        }
        window.setTimeout(function () {
            if (!submitter.isConnected || submitter.dataset.dlsProcessing === 'true') return;
            if (recentInteractContext?.control === submitter && recentInteractContext.fetchStarted) return;
            startControlProcessing(submitter, { minMs: 360, timeoutMs: 10000 });
            scheduleRelease(submitter, false);
        }, 0);
    }

    function releaseAllControls() {
        Array.from(activeControls).forEach(function (control) {
            finalizeStop(control);
        });
    }

    installGlobalFetchTracker();
    document.addEventListener('click', handleActionClickCapture, true);
    document.addEventListener('submit', handleFormSubmitCapture, true);
    document.addEventListener('submit', handleFormSubmitBubble, false);
    window.addEventListener('pageshow', releaseAllControls);

    window.dlsButtonLoading = {
        start: function (control, opts) { startControlProcessing(control, opts); },
        stop: function (control) { scheduleRelease(control, true); },
        withLock: function (control, asyncFn) {
            startControlProcessing(control, { minMs: 280, timeoutMs: 30000 });
            return Promise.resolve().then(asyncFn).finally(function () { scheduleRelease(control, false); });
        }
    };
}());
