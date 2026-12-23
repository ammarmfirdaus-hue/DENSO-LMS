// Driver.js interactive section-by-section tour and floating guide menu for the Student portal.
(function() {
    'use strict';

    var guideData = window.DLS_STUDENT_GUIDE_DATA || {};
    var PAGE_META = guideData.PAGE_META || {};
    var STUDENT_GUIDES = guideData.STUDENT_GUIDES || {};

    // Maps the active ?route= query parameter to its guide configuration key.
    function getActiveTab() {
        var urlParams = new URLSearchParams(window.location.search);
        var route = urlParams.get('route') || '/student';
        if (route.indexOf('/courses/detail') !== -1) return 'course-detail';
        if (route.indexOf('/courses/access') !== -1) return 'course-access';
        if (route.indexOf('/courses') !== -1) return 'courses';
        if (route.indexOf('/filters') !== -1) return 'filters';
        if (route.indexOf('/nilai') !== -1) return 'nilai';
        if (route.indexOf('/riwayat/detail') !== -1) return 'riwayat-detail';
        if (route.indexOf('/riwayat') !== -1) return 'riwayat';
        if (route.indexOf('/notifikasi') !== -1) return 'notifikasi';
        if (route.indexOf('/forum') !== -1) return 'forum';
        if (route.indexOf('/profil/detail') !== -1) return 'profil-detail';
        if (route.indexOf('/profil/pengaturan') !== -1) return 'profil-pengaturan';
        if (route.indexOf('/profil/bantuan') !== -1) return 'profil-bantuan';
        if (route.indexOf('/profil') !== -1) return 'profil';
        return 'beranda';
    }

    function isElementVisible(el) {
        if (!el) return false;
        var style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || Number.parseFloat(style.opacity) === 0) {
            return false;
        }
        var rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    }

    function findVisibleElement(selectorOrEl) {
        if (!selectorOrEl) return null;
        if (typeof selectorOrEl !== 'string') {
            return isElementVisible(selectorOrEl) ? selectorOrEl : null;
        }
        var nodes = document.querySelectorAll(selectorOrEl);
        for (var i = 0; i < nodes.length; i++) {
            if (isElementVisible(nodes[i])) return nodes[i];
        }
        return null;
    }

    function resolveResponsiveSide(side) {
        var isMobile = window.innerWidth < 1024;
        if (side === 'responsive-nav') {
            return isMobile ? 'top' : 'right';
        }
        if (isMobile && (side === 'left' || side === 'right')) {
            return 'bottom';
        }
        return side || 'bottom';
    }

    // Filters guide steps to visible DOM elements, falling back to main sections when none match.
    function getAvailableSteps(activeTab) {
        var raw = STUDENT_GUIDES[activeTab] || STUDENT_GUIDES['beranda'] || [];
        var steps = [];
        for (var i = 0; i < raw.length; i++) {
            var s = raw[i];
            var el = s.element ? findVisibleElement(s.element) : null;
            if (!s.element || el) {
                steps.push({
                    label: s.label,
                    element: el || undefined,
                    popover: {
                        title: s.popover.title,
                        description: s.popover.description,
                        side: resolveResponsiveSide(s.popover.side),
                        align: s.popover.align || 'start'
                    }
                });
            }
        }
        if (!steps.length) {
            var secs = Array.prototype.slice.call(document.querySelectorAll('main section, main form'), 0, 6);
            secs.forEach(function(sec) {
                if (!isElementVisible(sec)) return;
                var h = sec.querySelector('h1, h2, h3');
                var label = (h && h.textContent) ? h.textContent.trim() : ('Bagian ' + (steps.length + 1));
                steps.push({
                    label: label,
                    element: sec,
                    popover: {
                        title: label,
                        description: 'Bagian ini menampilkan informasi, filter, atau fitur utama pada halaman aktif.',
                        side: 'top',
                        align: 'start'
                    }
                });
            });
        }
        return steps;
    }

    var activeStudentDriver = null;
    var isDestroyingStudentTour = false;

    function pulseStudentBubble(bubbleEl) {
        if (!bubbleEl || typeof bubbleEl.animate !== 'function') return;
        bubbleEl.animate(
            [
                { transform: 'scale(1)' },
                { transform: 'scale(1.22)', offset: 0.45 },
                { transform: 'scale(0.92)', offset: 0.75 },
                { transform: 'scale(1)' }
            ],
            { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
    }

    // Animates the Driver.js popover shrinking back into the header guide button on close.
    function animateStudentTourSuckBack(driverInstance) {
        if (isDestroyingStudentTour) return;
        isDestroyingStudentTour = true;

        var finishDestroy = function() {
            try { driverInstance.destroy(); } catch (e) {}
            if (activeStudentDriver === driverInstance) activeStudentDriver = null;
            isDestroyingStudentTour = false;
        };

        var popoverEl = document.querySelector('.driver-popover');
        var overlayEl = document.querySelector('.driver-overlay');
        var bubbleEl = document.getElementById('tour-student-guide-btn');

        if (!popoverEl || typeof popoverEl.animate !== 'function') {
            finishDestroy();
            return;
        }

        popoverEl.style.pointerEvents = 'none';
        var popRect = popoverEl.getBoundingClientRect();
        var targetRect = bubbleEl
            ? bubbleEl.getBoundingClientRect()
            : { left: window.innerWidth - 44, top: window.innerHeight - 44, width: 44, height: 44 };

        var dx = targetRect.left + targetRect.width / 2 - (popRect.left + popRect.width / 2);
        var dy = targetRect.top + targetRect.height / 2 - (popRect.top + popRect.height / 2);

        if (overlayEl && typeof overlayEl.animate === 'function') {
            overlayEl.animate([{ opacity: 1 }, { opacity: 0 }], {
                duration: 360,
                easing: 'ease-out',
                fill: 'forwards'
            });
        }

        var anim = popoverEl.animate(
            [
                { transform: 'translate3d(0px, 0px, 0) scale(1)', opacity: 1, filter: 'blur(0px)' },
                { transform: 'translate3d(' + (dx * 0.45) + 'px, ' + (dy * 0.45) + 'px, 0) scale(0.55)', opacity: 0.85, offset: 0.45 },
                { transform: 'translate3d(' + dx + 'px, ' + dy + 'px, 0) scale(0.06)', opacity: 0, filter: 'blur(2px)' }
            ],
            {
                duration: 400,
                easing: 'cubic-bezier(0.32, 0, 0.24, 1)',
                fill: 'forwards'
            }
        );

        if (bubbleEl) {
            window.setTimeout(function() { pulseStudentBubble(bubbleEl); }, 280);
        }

        anim.onfinish = finishDestroy;
        anim.oncancel = finishDestroy;
    }

    window.startStudentUserGuide = function(startIndex, includeBubble) {
        if (typeof window.driver === 'undefined' || typeof window.driver.js === 'undefined') {
            console.warn('Driver.js belum siap atau gagal dimuat.');
            return;
        }
        if (activeStudentDriver) {
            try { activeStudentDriver.destroy(); } catch (e) {}
            activeStudentDriver = null;
        }
        isDestroyingStudentTour = false;

        var activeTab = getActiveTab();
        var steps = getAvailableSteps(activeTab).slice();

        if (includeBubble !== false && isElementVisible(document.getElementById('tour-student-guide-btn'))) {
            steps.push(['Tombol Panduan (?)', '#tour-student-guide-btn', 'Tombol Panduan Interaktif', 'Klik ikon ini kapan saja untuk membuka panduan bagian halaman aktif.', 'top', 'end']);
        }

        if (!steps.length) return;
        var idx = typeof startIndex === 'number' ? Math.min(Math.max(0, startIndex), steps.length - 1) : 0;

        var driverInstance = window.driver.js.driver({
            showProgress: true,
            animate: true,
            allowClose: true,
            disableActiveInteraction: false,
            overlayColor: 'rgba(15, 23, 42, 0.72)',
            popoverOffset: 10,
            stagePadding: 6,
            stageRadius: 10,
            nextBtnText: 'Lanjut',
            prevBtnText: 'Kembali',
            doneBtnText: 'Selesai',
            progressText: '{{current}} / {{total}}',
            onHighlightStarted: function(element) {
                if (element && typeof element.scrollIntoView === 'function') {
                    try {
                        element.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
                    } catch (e) {}
                }
            },
            onDestroyStarted: function() {
                animateStudentTourSuckBack(driverInstance);
            },
            steps: steps
        });

        activeStudentDriver = driverInstance;
        driverInstance.drive(idx);
    };

    // Wires the header guide button to a floating section-picker menu and keyboard dismissal.
    function initStudentFloatingBubble() {
        var existingHeaderBtn = document.getElementById('tour-student-guide-btn');
        if (!existingHeaderBtn) return;
        var bubble = existingHeaderBtn;

        var menu = document.createElement('div');
        menu.id = 'dls-student-guide-menu';
        menu.setAttribute('data-dls-action-ignore', 'true');
        menu.style.cssText = [
            'display:none', 'position:fixed', 'z-index:10050',
            'width:min(330px, calc(100vw - 24px))', 'background:#ffffff',
            'color:#0f172a', 'border:1px solid #cbd5e1', 'border-radius:12px',
            'padding:14px', 'box-shadow:0 16px 36px rgba(15,23,42,0.22)', 'font-family:inherit'
        ].join(';');
        document.body.appendChild(menu);

        var isClosingMenu = false;
        function closeMenu(immediate) {
            if (menu.style.display === 'none' || isClosingMenu) return;
            if (immediate || typeof menu.animate !== 'function') {
                menu.style.display = 'none';
                return;
            }
            isClosingMenu = true;
            var mRect = menu.getBoundingClientRect();
            var bRect = bubble.getBoundingClientRect();
            var dx = bRect.left + bRect.width / 2 - (mRect.left + mRect.width / 2);
            var dy = bRect.top + bRect.height / 2 - (mRect.top + mRect.height / 2);
            var anim = menu.animate(
                [
                    { transform: 'translate3d(0px, 0px, 0) scale(1)', opacity: 1 },
                    { transform: 'translate3d(' + dx + 'px, ' + dy + 'px, 0) scale(0.08)', opacity: 0 }
                ],
                { duration: 260, easing: 'cubic-bezier(0.32, 0, 0.24, 1)', fill: 'forwards' }
            );
            window.setTimeout(function() { pulseStudentBubble(bubble); }, 170);
            var done = function() {
                isClosingMenu = false;
                menu.style.display = 'none';
                try { anim.cancel(); } catch (e) {}
            };
            anim.onfinish = done;
            anim.oncancel = done;
        }

        function openMenu() {
            var activeTab = getActiveTab();
            var meta = PAGE_META[activeTab] || { title: 'Portal Siswa', summary: 'Panduan bagian halaman aktif.' };
            var isTeacherMode = Boolean(document.querySelector('[action*="teacher-mode"], [href*="switch-to-teacher"]'));
            var roleText = isTeacherMode ? 'Mode Simulasi Teacher' : 'Peserta (Student)';
            var steps = getAvailableSteps(activeTab);

            var rect = bubble.getBoundingClientRect();
            var isSmallScreen = window.innerWidth < 640;
            var openUp = rect.top > window.innerHeight / 2;
            if (isSmallScreen) {
                menu.style.left = '12px';
                menu.style.right = '12px';
                menu.style.width = 'auto';
                menu.style.top = openUp ? 'auto' : Math.max(12, rect.bottom + 8) + 'px';
                menu.style.bottom = openUp ? Math.max(84, window.innerHeight - rect.top + 10) + 'px' : 'auto';
            } else {
                var openLeft = rect.left > window.innerWidth / 2;
                menu.style.width = 'min(330px, calc(100vw - 24px))';
                menu.style.left = openLeft ? 'auto' : Math.max(12, rect.left) + 'px';
                menu.style.right = openLeft ? Math.max(12, window.innerWidth - rect.right) + 'px' : 'auto';
                menu.style.top = openUp ? 'auto' : Math.max(12, rect.bottom + 10) + 'px';
                menu.style.bottom = openUp ? Math.max(12, window.innerHeight - rect.top + 10) + 'px' : 'auto';
            }

            var listHtml = steps.map(function(s, i) {
                var lbl = (s.label || (s.popover && s.popover.title) || ('Bagian ' + (i + 1))).replace(/</g, '&lt;');
                return '<button type="button" data-guide-step="' + i + '" style="display:flex;width:100%;align-items:center;justify-content:space-between;padding:7px 10px;margin-bottom:4px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;color:#0f172a;font-size:12px;font-weight:500;cursor:pointer;text-align:left;">' +
                    '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + lbl + '</span>' +
                    '<span style="margin-left:8px;color:#b91c1c;font-size:11px;font-weight:600;">Lihat &rarr;</span>' +
                    '</button>';
            }).join('');

            menu.innerHTML =
                '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">' +
                    '<div>' +
                        '<span style="display:inline-block;background:#fee2e2;color:#b91c1c;font-size:11px;font-weight:700;padding:2px 8px;border-radius:6px;">' + roleText + '</span>' +
                        '<h3 style="margin:6px 0 0;font-size:14px;font-weight:700;">' + meta.title + '</h3>' +
                    '</div>' +
                    '<button type="button" id="dls-guide-close" data-dls-action-ignore="true" aria-label="Tutup" style="border:none;background:transparent;font-size:14px;cursor:pointer;color:#64748b;padding:2px 6px;">&#10005;</button>' +
                '</div>' +
                '<p style="margin:6px 0 10px;font-size:12px;line-height:1.45;color:#475569;">' + meta.summary + '</p>' +
                (steps.length ? '<div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;margin-bottom:6px;">Sorot Bagian Halaman (Interaktif)</div><div style="max-height:185px;overflow-y:auto;">' + listHtml + '</div>' : '') +
                '<button type="button" id="dls-guide-start-all" style="margin-top:8px;width:100%;padding:8px 12px;border:none;border-radius:8px;background:#dc2626;color:#ffffff;font-size:12px;font-weight:700;cursor:pointer;">Mulai Tur Lengkap Halaman Ini</button>';

            menu.style.display = 'block';

            var closeBtn = document.getElementById('dls-guide-close');
            if (closeBtn) closeBtn.addEventListener('click', function() { closeMenu(false); });

            var startAllBtn = document.getElementById('dls-guide-start-all');
            if (startAllBtn) {
                startAllBtn.addEventListener('click', function() {
                    closeMenu(true);
                    window.startStudentUserGuide(0, true);
                });
            }

            Array.prototype.forEach.call(menu.querySelectorAll('[data-guide-step]'), function(btn) {
                btn.addEventListener('click', function() {
                    var idx = Number.parseInt(btn.getAttribute('data-guide-step'), 10) || 0;
                    closeMenu(true);
                    window.startStudentUserGuide(idx, false);
                });
            });
        }

        function toggleMenu() {
            if (menu.style.display === 'none' || !menu.style.display) openMenu();
            else closeMenu();
        }
        window.toggleStudentUserGuideMenu = toggleMenu;

        document.addEventListener('pointerdown', function(e) {
            if (menu.style.display === 'block' && !menu.contains(e.target) && !bubble.contains(e.target)) {
                closeMenu();
            }
        });
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape') closeMenu();
        });

        bubble.addEventListener('click', function(e) {
            e.stopPropagation();
            if (bubble.dataset.guideBoundInline === '1') return;
            toggleMenu();
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initStudentFloatingBubble);
    } else {
        initStudentFloatingBubble();
    }
})();
