// Global image lightbox modal capturing clicks on content images (zoom, rotate, gallery nav, download).
(function () {
    'use strict';

    var EXCLUDED_SRC_RE = /(denso-vector-logo|dls-admin-teacher-|dls-student-pwa-|brand-placeholder)/i;
    var MIN_ZOOM = 0.5;
    var MAX_ZOOM = 3;
    var DEFAULT_PREVIEW_TITLE = 'Pratinjau Gambar';
    var ATTR_ACTION_IGNORE = 'data-dls-action-ignore';

    var state = {
        items: [],
        index: 0,
        zoom: 1,
        rotation: 0,
        width: 0,
        height: 0,
        backdrop: null,
        imgEl: null,
        titleEl: null,
        metaEl: null,
        zoomBtn: null,
        zoomOutBtn: null,
        zoomInBtn: null,
        prevBtn: null,
        nextBtn: null,
        prevOverflow: ''
    };

    function isLogoAlt(alt) {
        var clean = String(alt || '').trim();
        return /^logo\b/i.test(clean) || /^denso(\s+lms|\s+learning)?$/i.test(clean);
    }

    function isPreviewableImage(img) {
        if (img?.tagName !== 'IMG') return false;
        if (!img.complete || img.naturalWidth === 0) return false;
        if (img.closest('[data-dls-image-preview-modal], [data-no-preview="true"], .dls-pwa-banner, .dls-mobile-brand, .dls-chat-widget, footer, .driver-popover')) {
            return false;
        }
        if (img.closest('header, aside, nav') && !img.closest('dialog, [role="dialog"], .dls-rt-card, .dls-ep-modal')) {
            return false;
        }
        var rawSrc = img.currentSrc || img.getAttribute('src') || '';
        if (!rawSrc || EXCLUDED_SRC_RE.test(rawSrc)) return false;
        if (isLogoAlt(img.getAttribute('alt'))) return false;

        var rect = img.getBoundingClientRect();
        if (rect.width < 20 && rect.height < 20) return false;
        return true;
    }

    function resolveLabel(img) {
        return String(
            img.dataset.previewTitle ||
            img.getAttribute('alt') ||
            img.getAttribute('title') ||
            DEFAULT_PREVIEW_TITLE
        ).trim();
    }

    // Collects unique previewable sibling images inside the same modal/main scope for next/prev navigation.
    function collectGallery(clickedImg) {
        var scope =
            clickedImg.closest('dialog, [role="dialog"], .dls-rt-card, .dls-ep-modal') ||
            clickedImg.closest('main') ||
            document.body;
        var all = scope.querySelectorAll('img');
        var items = [];
        var seen = Object.create(null);

        for (var el of all) {
            if (!isPreviewableImage(el)) continue;
            var src = el.currentSrc || el.getAttribute('src') || '';
            if (!src || seen[src]) continue;
            seen[src] = true;
            items.push({
                src: src,
                alt: resolveLabel(el),
                width: el.naturalWidth || 0,
                height: el.naturalHeight || 0
            });
        }

        var clickedSrc = clickedImg.currentSrc || clickedImg.getAttribute('src') || '';
        var idx = -1;
        for (var j = 0; j < items.length; j += 1) {
            if (items[j].src === clickedSrc) {
                idx = j;
                break;
            }
        }
        if (idx === -1 && clickedSrc) {
            items.unshift({
                src: clickedSrc,
                alt: resolveLabel(clickedImg),
                width: clickedImg.naturalWidth || 0,
                height: clickedImg.naturalHeight || 0
            });
            idx = 0;
        }
        return { items: items, index: Math.max(0, idx) };
    }

    function ensureStyles() {
        if (document.getElementById('dlsImgPreviewStyles')) return;
        var style = document.createElement('style');
        style.id = 'dlsImgPreviewStyles';
        style.textContent =
            'main img:not([data-no-preview="true"]):not(.dls-pwa-icon):not([alt^="Logo"]),' +
            'dialog:not([data-dls-image-preview-modal="true"]) img:not([data-no-preview="true"]):not(.dls-pwa-icon):not([alt^="Logo"]),' +
            '[role="dialog"]:not([data-dls-image-preview-modal="true"]) img:not([data-no-preview="true"]):not(.dls-pwa-icon):not([alt^="Logo"]),' +
            '.dls-rt-card img:not([data-no-preview="true"]):not([alt^="Logo"]),' +
            '.dls-ep-modal img:not([data-no-preview="true"]):not([alt^="Logo"]) { cursor: zoom-in; }' +
            '.dls-course-hero .dls-course-hero-overlay, .dls-course-hero .dls-course-hero-fallback { pointer-events: none; }' +
            '#dlsImgPreviewBackdrop {' +
            '  position: fixed; inset: 0; z-index: 10200; display: flex; flex-direction: column;' +
            '  background: rgba(2, 6, 23, 0.92); color: #ffffff;' +
            '  backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);' +
            '  font-family: "Inter", system-ui, -apple-system, sans-serif;' +
            '}' +
            '.dls-ip-bar {' +
            '  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;' +
            '  padding: 10px 14px; border-bottom: 1px solid rgba(255,255,255,0.12); background: rgba(2,6,23,0.82); flex-shrink: 0;' +
            '}' +
            '@media (min-width: 640px) { .dls-ip-bar { padding: 12px 20px; } }' +
            '.dls-ip-info { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1 1 200px; }' +
            '.dls-ip-icon { width: 34px; height: 34px; border-radius: 8px; display: grid; place-items: center; background: rgba(255,255,255,0.1); color: #f87171; flex-shrink: 0; }' +
            '.dls-ip-title { font-size: 13px; font-weight: 600; color: #fff; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }' +
            '.dls-ip-meta { font-size: 11px; color: #cbd5e1; margin: 2px 0 0; font-family: "Roboto Mono", ui-monospace, monospace; }' +
            '.dls-ip-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }' +
            '.dls-ip-btn {' +
            '  display: inline-flex; align-items: center; justify-content: center; height: 34px; min-width: 34px;' +
            '  padding: 0 8px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.18);' +
            '  background: rgba(255,255,255,0.1); color: #fff; cursor: pointer; font-size: 12px; font-weight: 600;' +
            '  transition: background-color 140ms ease, opacity 140ms ease;' +
            '}' +
            '.dls-ip-btn:hover:not(:disabled) { background: rgba(255,255,255,0.22); }' +
            '.dls-ip-btn:disabled { opacity: 0.4; cursor: not-allowed; }' +
            '.dls-ip-btn-close { background: #dc2626; border-color: rgba(239,68,68,0.5); }' +
            '.dls-ip-btn-close:hover { background: #ef4444 !important; }' +
            '.dls-ip-stage {' +
            '  position: relative; flex: 1 1 auto; min-height: 0; overflow: auto; display: flex; padding: 14px;' +
            '}' +
            '@media (min-width: 640px) { .dls-ip-stage { padding: 28px; } }' +
            '.dls-ip-img {' +
            '  margin: auto; max-height: 78dvh; max-width: 90vw; object-fit: contain; user-select: none;' +
            '  border-radius: 12px; border: 1px solid rgba(255,255,255,0.16); background: rgba(15,23,42,0.72);' +
            '  box-shadow: 0 24px 64px rgba(0,0,0,0.55); transition: transform 140ms ease; cursor: zoom-in;' +
            '}' +
            '.dls-ip-nav {' +
            '  position: fixed; top: 50%; transform: translateY(-50%); z-index: 10210;' +
            '  width: 40px; height: 40px; border-radius: 9999px; border: 1px solid rgba(255,255,255,0.22);' +
            '  background: rgba(15,23,42,0.82); color: #fff; display: grid; place-items: center; cursor: pointer;' +
            '  box-shadow: 0 8px 24px rgba(0,0,0,0.4); transition: background-color 140ms ease;' +
            '}' +
            '.dls-ip-nav:hover { background: rgba(255,255,255,0.22); }' +
            '.dls-ip-nav.is-prev { left: 12px; }' +
            '.dls-ip-nav.is-next { right: 12px; }' +
            '@media (min-width: 640px) { .dls-ip-nav.is-prev { left: 20px; } .dls-ip-nav.is-next { right: 20px; } }' +
            '.dls-ip-foot {' +
            '  display: none; align-items: center; justify-content: center; gap: 6px; padding: 8px 16px;' +
            '  font-size: 11px; color: #cbd5e1; border-top: 1px solid rgba(255,255,255,0.1); background: rgba(2,6,23,0.75);' +
            '}' +
            '@media (min-width: 640px) { .dls-ip-foot { display: flex; } }' +
            '.dls-ip-kbd { padding: 2px 6px; border-radius: 4px; background: rgba(255,255,255,0.14); color: #fff; font-family: monospace; }';
        document.head.appendChild(style);
    }

    function createIconBtn(iconName, label, extraClass) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute(ATTR_ACTION_IGNORE, 'true');
        btn.setAttribute('aria-label', label);
        btn.title = label;
        btn.className = 'dls-ip-btn' + (extraClass ? ' ' + extraClass : '');
        btn.innerHTML = '<span class="material-symbols-outlined" style="font-size:18px;" aria-hidden="true">' + iconName + '</span>';
        return btn;
    }

    function renderState() {
        if (!state.backdrop || !state.items.length) return;
        var current = state.items[state.index] || state.items[0];
        if (!current) return;

        state.titleEl.textContent = current.alt || DEFAULT_PREVIEW_TITLE;
        var w = state.width || current.width || 0;
        var h = state.height || current.height || 0;
        var parts = [];
        parts.push(w > 0 && h > 0 ? w + ' × ' + h + ' px' : 'Gambar');
        if (state.items.length > 1) {
            parts.push((state.index + 1) + ' / ' + state.items.length);
        }
        state.metaEl.textContent = parts.join(' · ');

        if (state.imgEl.getAttribute('src') !== current.src) {
            state.width = current.width || 0;
            state.height = current.height || 0;
            state.imgEl.src = current.src;
        }
        state.imgEl.alt = current.alt || DEFAULT_PREVIEW_TITLE;
        state.imgEl.style.transform = 'scale(' + state.zoom + ') rotate(' + state.rotation + 'deg)';
        state.imgEl.style.cursor = state.zoom > 1 ? 'zoom-out' : 'zoom-in';

        state.zoomBtn.textContent = Math.round(state.zoom * 100) + '%';
        state.zoomOutBtn.disabled = state.zoom <= MIN_ZOOM;
        state.zoomInBtn.disabled = state.zoom >= MAX_ZOOM;

        var multi = state.items.length > 1;
        state.prevBtn.style.display = multi ? 'grid' : 'none';
        state.nextBtn.style.display = multi ? 'grid' : 'none';
    }

    function closeModal() {
        if (!state.backdrop) return;
        window.removeEventListener('keydown', onKeyDown, true);
        state.backdrop.remove();
        state.backdrop = null;
        document.body.style.overflow = state.prevOverflow || '';
        state.prevOverflow = '';
    }

    function stepGallery(delta) {
        if (state.items.length <= 1) return;
        state.index = (state.index + delta + state.items.length) % state.items.length;
        state.zoom = 1;
        state.rotation = 0;
        state.width = 0;
        state.height = 0;
        renderState();
    }

    function setZoom(nextZoom) {
        state.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoom.toFixed(2))));
        renderState();
    }

    // Downloads the active image as a blob (with new-tab fallback for cross-origin restrictions).
    function handleDownload() {
        var current = state.items[state.index];
        if (!current?.src) return;
        fetch(current.src, { credentials: 'include' })
            .then(function (res) {
                if (!res.ok) throw new Error('download');
                return res.blob();
            })
            .then(function (blob) {
                var url = URL.createObjectURL(blob);
                var link = document.createElement('a');
                link.href = url;
                var safeName = String(current.alt || 'gambar-denso-lms')
                    .replace(/[^\w\s.-]+/g, '')
                    .trim()
                    .replace(/\s+/g, '-')
                    .slice(0, 60);
                link.download = safeName || 'gambar-denso-lms';
                document.body.appendChild(link);
                link.click();
                link.remove();
                setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
            })
            .catch(function () {
                window.open(current.src, '_blank', 'noopener,noreferrer');
            });
    }

    function onKeyDown(e) {
        if (!state.backdrop) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closeModal();
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            stepGallery(-1);
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            stepGallery(1);
        } else if (e.key === '+' || e.key === '=') {
            e.preventDefault();
            setZoom(state.zoom + 0.25);
        } else if (e.key === '-') {
            e.preventDefault();
            setZoom(state.zoom - 0.25);
        } else if (e.key === '0') {
            e.preventDefault();
            state.zoom = 1;
            state.rotation = 0;
            renderState();
        } else if (e.key === 'r' || e.key === 'R') {
            e.preventDefault();
            state.rotation = (state.rotation + 90) % 360;
            renderState();
        } else {
            // Ignore unrelated keyboard shortcuts while preview modal is open.
        }
    }

    // Constructs the fullscreen lightbox overlay DOM once per open session and binds keyboard shortcuts.
    function buildModalDOM() {
        ensureStyles();
        if (state.backdrop) return;

        var backdrop = document.createElement('div');
        backdrop.id = 'dlsImgPreviewBackdrop';
        backdrop.dataset.dlsImagePreviewModal = 'true';
        backdrop.setAttribute('role', 'dialog');
        backdrop.setAttribute('aria-modal', 'true');
        backdrop.setAttribute('aria-label', DEFAULT_PREVIEW_TITLE);

        var bar = document.createElement('div');
        bar.className = 'dls-ip-bar';

        var info = document.createElement('div');
        info.className = 'dls-ip-info';

        var iconWrap = document.createElement('span');
        iconWrap.className = 'dls-ip-icon';
        iconWrap.innerHTML = '<span class="material-symbols-outlined" style="font-size:18px;" aria-hidden="true">image</span>';

        var textBox = document.createElement('div');
        textBox.style.minWidth = '0';
        var titleEl = document.createElement('p');
        titleEl.className = 'dls-ip-title';
        var metaEl = document.createElement('p');
        metaEl.className = 'dls-ip-meta';
        textBox.append(titleEl, metaEl);
        info.append(iconWrap, textBox);

        var actions = document.createElement('div');
        actions.className = 'dls-ip-actions';
        actions.setAttribute(ATTR_ACTION_IGNORE, 'true');

        var zoomOutBtn = createIconBtn('zoom_out', 'Perkecil (-)');
        var zoomBtn = document.createElement('button');
        zoomBtn.type = 'button';
        zoomBtn.setAttribute(ATTR_ACTION_IGNORE, 'true');
        zoomBtn.className = 'dls-ip-btn';
        zoomBtn.title = 'Reset zoom & rotasi (0)';
        zoomBtn.style.minWidth = '50px';
        zoomBtn.style.fontFamily = '"Roboto Mono", monospace';
        var zoomInBtn = createIconBtn('zoom_in', 'Perbesar (+)');
        var rotateBtn = createIconBtn('rotate_right', 'Putar 90° (R)');
        var downloadBtn = createIconBtn('download', 'Unduh gambar');
        var closeBtn = createIconBtn('close', 'Tutup pratinjau (Esc)', 'dls-ip-btn-close');

        zoomOutBtn.addEventListener('click', function () { setZoom(state.zoom - 0.25); });
        zoomBtn.addEventListener('click', function () {
            state.zoom = 1;
            state.rotation = 0;
            renderState();
        });
        zoomInBtn.addEventListener('click', function () { setZoom(state.zoom + 0.25); });
        rotateBtn.addEventListener('click', function () {
            state.rotation = (state.rotation + 90) % 360;
            renderState();
        });
        downloadBtn.addEventListener('click', handleDownload);
        closeBtn.addEventListener('click', closeModal);

        actions.append(zoomOutBtn, zoomBtn, zoomInBtn, rotateBtn, downloadBtn, closeBtn);
        bar.append(info, actions);

        var stage = document.createElement('div');
        stage.className = 'dls-ip-stage';
        stage.addEventListener('click', function (e) {
            if (e.target === stage) closeModal();
        });

        var prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.setAttribute(ATTR_ACTION_IGNORE, 'true');
        prevBtn.setAttribute('aria-label', 'Gambar sebelumnya');
        prevBtn.className = 'dls-ip-nav is-prev';
        prevBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:22px;">chevron_left</span>';
        prevBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            stepGallery(-1);
        });

        var nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.setAttribute(ATTR_ACTION_IGNORE, 'true');
        nextBtn.setAttribute('aria-label', 'Gambar berikutnya');
        nextBtn.className = 'dls-ip-nav is-next';
        nextBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:22px;">chevron_right</span>';
        nextBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            stepGallery(1);
        });

        var imgEl = document.createElement('img');
        imgEl.className = 'dls-ip-img';
        imgEl.addEventListener('load', function () {
            if (imgEl.naturalWidth && imgEl.naturalHeight) {
                state.width = imgEl.naturalWidth;
                state.height = imgEl.naturalHeight;
                renderState();
            }
        });
        imgEl.addEventListener('dblclick', function (e) {
            e.stopPropagation();
            setZoom(state.zoom > 1 ? 1 : 1.75);
        });
        imgEl.addEventListener('click', function (e) {
            e.stopPropagation();
        });

        stage.append(prevBtn, imgEl, nextBtn);

        var foot = document.createElement('div');
        foot.className = 'dls-ip-foot';
        foot.innerHTML = 'Klik luar gambar atau tekan <span class="dls-ip-kbd">ESC</span> untuk menutup · Klik 2× pada gambar untuk perbesar';

        backdrop.append(bar, stage, foot);
        backdrop.addEventListener('click', function (e) {
            if (e.target === backdrop) closeModal();
        });

        state.prevOverflow = document.body.style.overflow;
        if (!state.prevOverflow) document.body.style.overflow = 'hidden';

        state.backdrop = backdrop;
        state.imgEl = imgEl;
        state.titleEl = titleEl;
        state.metaEl = metaEl;
        state.zoomBtn = zoomBtn;
        state.zoomOutBtn = zoomOutBtn;
        state.zoomInBtn = zoomInBtn;
        state.prevBtn = prevBtn;
        state.nextBtn = nextBtn;

        document.body.appendChild(backdrop);
        window.addEventListener('keydown', onKeyDown, true);
    }

    function openWithGallery(items, index) {
        if (!items?.length) return;
        state.items = items;
        state.index = Math.max(0, Math.min(index || 0, items.length - 1));
        state.zoom = 1;
        state.rotation = 0;
        var current = state.items[state.index];
        state.width = current.width || 0;
        state.height = current.height || 0;
        buildModalDOM();
        renderState();
    }

    window.DLS_IMAGE_PREVIEW = {
        open: function (src, alt) {
            if (!src) return;
            openWithGallery([{ src: src, alt: alt || DEFAULT_PREVIEW_TITLE, width: 0, height: 0 }], 0);
        },
        close: closeModal
    };

    document.addEventListener(
        'click',
        function (event) {
            if (event.defaultPrevented || event.button !== 0) return;
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            var target = event.target;
            var img = target?.tagName === 'IMG' ? target : null;
            if (!isPreviewableImage(img)) return;

            event.preventDefault();
            event.stopPropagation();

            var gallery = collectGallery(img);
            openWithGallery(gallery.items, gallery.index);
        },
        true
    );

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', ensureStyles);
    } else {
        ensureStyles();
    }
})();

