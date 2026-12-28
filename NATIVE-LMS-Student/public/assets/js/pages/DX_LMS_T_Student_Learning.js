/**
 * Student Learning workspace controller: curriculum drawer/search,
 * server-backed reading timer & heartbeat, evaluation gate warning modal,
 * completion notifications, and keyboard navigation shortcuts.
 */
(function () {
    'use strict';

    function readConfig() {
        var el = document.getElementById('dlsLearningConfig');
        if (!el) return {};
        try {
            return JSON.parse(el.textContent || '{}') || {};
        } catch {
            /* Invalid inline config JSON */
            return {};
        }
    }

    function initCurriculumDrawer() {
        var toggleBtn = document.getElementById('toggleCurriculumBtn');
        var dropdown = document.getElementById('curriculumDropdown');
        var headerWrap = document.getElementById('classroomHeaderWrap');
        var toggleLabel = document.getElementById('toggleCurriculumLabel');
        var sidebarSlot = document.getElementById('classroomSidebarSlot');

        function placeCurriculumDropdown() {
            if (!dropdown) return;
            if (window.innerWidth < 1024) {
                if (dropdown.parentNode !== document.body) {
                    document.body.appendChild(dropdown);
                }
                return;
            }
            if (sidebarSlot && dropdown.parentNode !== sidebarSlot) {
                sidebarSlot.appendChild(dropdown);
            }
        }

        function setDropdownOpen(isOpen) {
            if (!dropdown || !toggleBtn) return;
            placeCurriculumDropdown();
            var backdrop = document.getElementById('curriculumBackdrop');
            dropdown.setAttribute('data-open', isOpen ? 'true' : 'false');
            if (backdrop) backdrop.setAttribute('data-open', isOpen ? 'true' : 'false');
            toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            if (toggleLabel) toggleLabel.textContent = isOpen ? 'Tutup Daftar' : 'Daftar Materi';
            document.body.style.overflow = (isOpen && window.innerWidth < 1024) ? 'hidden' : '';
            if (isOpen) {
                setTimeout(function () {
                    var activeItem = dropdown.querySelector('[data-curriculum-active="true"]');
                    if (activeItem && typeof activeItem.scrollIntoView === 'function') {
                        activeItem.scrollIntoView({ block: 'center', behavior: 'smooth' });
                    }
                }, 90);
            }
        }

        if (!toggleBtn || !dropdown) return;

        var closeCurriculumBtn = document.getElementById('closeCurriculumBtn');
        var curriculumBackdrop = document.getElementById('curriculumBackdrop');
        var currSearchInput = document.getElementById('curriculumSearchInput');
        var currEmpty = document.getElementById('curriculumSearchEmpty');

        if (curriculumBackdrop && curriculumBackdrop.parentNode !== document.body) {
            document.body.appendChild(curriculumBackdrop);
        }

        placeCurriculumDropdown();
        window.addEventListener('resize', function () {
            placeCurriculumDropdown();
            if (dropdown.getAttribute('data-open') === 'true') {
                document.body.style.overflow = window.innerWidth < 1024 ? 'hidden' : '';
            }
        }, { passive: true });

        if (currSearchInput) {
            currSearchInput.addEventListener('input', function () {
                var q = (currSearchInput.value || '').trim().toLowerCase();
                var groups = dropdown.querySelectorAll('.curriculum-session-group');
                var totalVisible = 0;
                groups.forEach(function (group) {
                    var sTitle = group.getAttribute('data-session-title') || '';
                    var items = group.querySelectorAll('.curriculum-mat-item');
                    var groupMatches = 0;
                    items.forEach(function (item) {
                        var mTitle = item.getAttribute('data-mat-title') || '';
                        var show = !q || mTitle.indexOf(q) !== -1 || sTitle.indexOf(q) !== -1;
                        item.style.display = show ? '' : 'none';
                        if (show) groupMatches++;
                    });
                    group.style.display = (!q || groupMatches > 0) ? '' : 'none';
                    if (q && groupMatches > 0) group.setAttribute('open', '');
                    totalVisible += groupMatches;
                });
                if (currEmpty) currEmpty.classList.toggle('hidden', !q || totalVisible > 0);
            });
        }

        toggleBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            setDropdownOpen(dropdown.getAttribute('data-open') !== 'true');
        });
        closeCurriculumBtn?.addEventListener('click', function () { setDropdownOpen(false); });
        curriculumBackdrop?.addEventListener('click', function () { setDropdownOpen(false); });

        document.addEventListener('click', function (e) {
            if (dropdown.getAttribute('data-open') !== 'true') return;
            if (dropdown.contains(e.target) || (headerWrap && headerWrap.contains(e.target))) return;
            setDropdownOpen(false);
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && dropdown.getAttribute('data-open') === 'true') {
                setDropdownOpen(false);
                toggleBtn.focus();
            }
        });
    }

    function initReadingTimer(cfg) {
        if (!cfg.needsTimerGate) return;
        var requiredSeconds = Number(cfg.requiredSeconds) || 0;
        var activeSeconds = Number(cfg.initialReadingSeconds) || 0;
        var completedSent = false;
        var csrfToken = String(cfg.csrfToken || '');
        var coursePublicId = String(cfg.coursePublicId || '');
        var materialId = Number(cfg.materialId) || 0;
        var heartbeatUrl = '?route=/student/learning/heartbeat';

        var submitBtn = document.getElementById('markCompleteBtn');
        var submitIcon = document.getElementById('markCompleteIcon');
        var submitLabel = document.getElementById('markCompleteLabel');
        var isSubmitting = false;
        var isPaused = false;
        var lastTickAt = Date.now();
        var activeHeartbeatCounter = 0;

        function isPageCurrentlyActive() {
            if (document.hidden || document.visibilityState === 'hidden') return false;
            if (typeof document.hasFocus === 'function' && !document.hasFocus()) {
                var activeTag = document.activeElement && document.activeElement.tagName;
                return activeTag === 'IFRAME';
            }
            return true;
        }

        function fmt(total) {
            total = Math.max(0, Math.floor(total));
            var m = Math.floor(total / 60);
            var s = total % 60;
            return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
        }

        function currentElapsed() {
            return Math.max(0, Math.floor(activeSeconds));
        }

        function buildHeartbeatPayload(pauseFlag, resumeFlag) {
            var fd = new FormData();
            fd.append('_csrf', csrfToken);
            fd.append('course_id', coursePublicId);
            fd.append('material_id', String(materialId));
            fd.append('pause', pauseFlag ? '1' : '0');
            if (resumeFlag) fd.append('resume', '1');
            return fd;
        }

        function syncHeartbeat(pauseFlag, resumeFlag) {
            if (materialId < 1 || isSubmitting) return;
            if (pauseFlag && navigator.sendBeacon) {
                navigator.sendBeacon(heartbeatUrl, buildHeartbeatPayload(true, false));
                return;
            }
            fetch(heartbeatUrl, {
                method: 'POST',
                body: buildHeartbeatPayload(Boolean(pauseFlag), Boolean(resumeFlag)),
                credentials: 'same-origin',
                keepalive: Boolean(pauseFlag)
            })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (data) {
                    if (data && data.course_unpublished && typeof window.dlsHandleCourseUnpublished === 'function') {
                        window.dlsHandleCourseUnpublished(data.title, data.message);
                        return;
                    }
                    if (data && data.ok && typeof data.reading_seconds === 'number' && data.reading_seconds > activeSeconds) {
                        activeSeconds = data.reading_seconds;
                        updateRemainingDisplay();
                    }
                })
                .catch(function () {});
        }

        function unlockCompletionUi() {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.className = 'inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13.5px] font-semibold text-white transition shadow-xs bg-[#d71920] hover:bg-[#b9141b] cursor-pointer';
            }
            if (submitIcon) submitIcon.textContent = 'task_alt';
            if (submitLabel) submitLabel.textContent = 'Tandai Selesai';
        }

        function updateRemainingDisplay() {
            var remaining = Math.max(0, requiredSeconds - currentElapsed());
            if (remaining <= 0) {
                unlockCompletionUi();
                if (!completedSent) {
                    completedSent = true;
                    syncHeartbeat(false, false);
                }
                return false;
            }
            var formatted = fmt(remaining);
            if (submitLabel) {
                submitLabel.textContent = (isPaused ? 'Dijeda (' : 'Tunggu (') + formatted + ')';
            }
            return true;
        }

        function pauseReadingTimer() {
            if (completedSent || isSubmitting) return;
            if (!isPaused) {
                isPaused = true;
                updateRemainingDisplay();
                syncHeartbeat(true, false);
            }
        }

        function resumeReadingTimer() {
            if (completedSent || isSubmitting || !isPageCurrentlyActive()) return;
            if (isPaused) {
                isPaused = false;
                lastTickAt = Date.now();
                activeHeartbeatCounter = 0;
                updateRemainingDisplay();
                syncHeartbeat(false, true);
            }
        }

        isPaused = !isPageCurrentlyActive();
        if (updateRemainingDisplay()) {
            var tickTimer = window.setInterval(function () {
                if (!isPageCurrentlyActive()) {
                    pauseReadingTimer();
                    return;
                }
                if (isPaused) {
                    resumeReadingTimer();
                    return;
                }
                var now = Date.now();
                var step = Math.min(2, Math.max(0, Math.floor((now - lastTickAt) / 1000)));
                if (step > 0) {
                    activeSeconds += step;
                    lastTickAt = now;
                    activeHeartbeatCounter += step;
                }
                if (!updateRemainingDisplay()) {
                    window.clearInterval(tickTimer);
                    return;
                }
                if (activeHeartbeatCounter >= 5) {
                    activeHeartbeatCounter = 0;
                    syncHeartbeat(false, false);
                }
            }, 1000);
        }

        document.addEventListener('visibilitychange', function () {
            if (document.hidden || document.visibilityState === 'hidden') {
                pauseReadingTimer();
            } else if (isPageCurrentlyActive()) {
                resumeReadingTimer();
            } else {
                /* Wait for explicit window focus */
            }
        });
        window.addEventListener('blur', function () {
            window.setTimeout(function () {
                if (!isPageCurrentlyActive()) pauseReadingTimer();
            }, 0);
        });
        window.addEventListener('focus', function () {
            if (isPageCurrentlyActive()) resumeReadingTimer();
        });
        window.addEventListener('pagehide', pauseReadingTimer);
        window.addEventListener('pageshow', function (e) {
            if (e.persisted) {
                isPaused = true;
                lastTickAt = Date.now();
                if (isPageCurrentlyActive()) resumeReadingTimer();
                else updateRemainingDisplay();
            }
        });

        document.addEventListener('click', function (e) {
            var anchor = e.target && e.target.closest ? e.target.closest('a[href]') : null;
            if (!anchor) return;
            var href = anchor.getAttribute('href') || '';
            if (!href || href.charAt(0) === '#' || anchor.target === '_blank') return;
            pauseReadingTimer();
        });

        var formEl = document.getElementById('markCompleteForm');
        if (formEl) {
            formEl.addEventListener('submit', function (e) {
                if (currentElapsed() < requiredSeconds) {
                    e.preventDefault();
                    return;
                }
                isSubmitting = true;
            });
        }
    }

    function buildProctorRuleLine(isEn, maxWarnings) {
        if (isEn) {
            return maxWarnings > 0
                ? '<li>Maximum violation tolerance is <strong>' + maxWarnings + ' warnings</strong>. On violation #<strong>' + (maxWarnings + 1) + '</strong>, <strong>your answers will be automatically submitted</strong>.</li>'
                : '<li>Zero warning tolerance (0×): any focus loss or prohibited action will <strong>automatically submit your answers immediately</strong>.</li>';
        }
        return maxWarnings > 0
            ? '<li>Toleransi pelanggaran maksimal <strong>' + maxWarnings + ' kali peringatan</strong>. Pada pelanggaran ke-<strong>' + (maxWarnings + 1) + '</strong>, <strong>jawaban akan langsung dikirim (auto-submit) secara otomatis</strong>.</li>'
            : '<li>Tanpa toleransi peringatan (0×): setiap pelanggaran fokus atau aktivitas terlarang <strong>langsung mengirim jawaban (auto-submit) secara otomatis</strong>.</li>';
    }

    function buildProctorModalHtml(isEn, evalType, maxWarnings) {
        var ruleViolationLine = buildProctorRuleLine(isEn, maxWarnings);
        if (isEn) {
            return '<div style="text-align:left;font-size:13.5px;line-height:1.65;">'
                + '<p style="margin-bottom:8px;">Please review the strict proctoring rules before starting <strong>' + evalType + '</strong>:</p>'
                + '<ul style="padding-left:18px;margin:0;list-style:disc;">'
                + '<li>This assessment can only be attempted <strong>once</strong> and question order is randomized per learner.</li>'
                + '<li><strong>Do not switch tabs, open other windows/apps, use split-screen, open duplicate exam tabs, open Developer Tools / Inspect, print/screenshot, or copy questions.</strong></li>'
                + ruleViolationLine
                + '<li>All violations are logged directly on the server. Ensure your internet connection is stable before starting.</li>'
                + '</ul></div>';
        }
        return '<div style="text-align:left;font-size:13.5px;line-height:1.65;">'
            + '<p style="margin-bottom:8px;">Mohon perhatikan aturan pengawasan ketat sebelum memulai <strong>' + evalType + '</strong>:</p>'
            + '<ul style="padding-left:18px;margin:0;list-style:disc;">'
            + '<li>Evaluasi hanya dapat dikerjakan <strong>1 kali</strong> dan seluruh urutan soal diacak per peserta.</li>'
            + '<li><strong>Dilarang berpindah tab, membuka jendela/aplikasi lain, split-screen, membuka tab evaluasi ganda, Developer Tools / Inspect, Print/Screenshot, maupun menyalin soal.</strong></li>'
            + ruleViolationLine
            + '<li>Seluruh pelanggaran dicatat langsung oleh server. Pastikan koneksi internet stabil sebelum memulai.</li>'
            + '</ul></div>';
    }

    function navigateWithNotificationPrompt(targetUrl) {
        if ('Notification' in window && window.Notification.permission === 'default') {
            try {
                Promise.resolve(window.Notification.requestPermission()).finally(function () {
                    window.location.href = targetUrl;
                });
                return;
            } catch {
                /* Permission API unavailable; proceed directly */
            }
        }
        window.location.href = targetUrl;
    }

    function readEvalLinkMeta(link) {
        var isEn = !!(window.DLS_I18N && window.DLS_I18N.locale === 'en');
        var evalType = link.getAttribute('data-eval-type') || (isEn ? 'Assessment' : 'Evaluasi');
        var parsedMax = Number.parseInt(link.getAttribute('data-max-warnings') || '3', 10);
        return {
            isEn: isEn,
            evalType: evalType,
            maxWarnings: Number.isFinite(parsedMax) && parsedMax >= 0 ? parsedMax : 3
        };
    }

    function handleEvalStartClick(e) {
        var link = e.target?.closest?.('a[data-eval-start-link="true"]');
        if (!link) return;
        e.preventDefault();
        var targetUrl = link.getAttribute('href');
        if (!targetUrl) return;
        var meta = readEvalLinkMeta(link);

        if (window.Swal) {
            void window.Swal.fire({
                icon: 'warning',
                title: (meta.isEn ? 'Notice Before Starting ' : 'Perhatian Sebelum Memulai ') + meta.evalType,
                html: buildProctorModalHtml(meta.isEn, meta.evalType, meta.maxWarnings),
                showCancelButton: true,
                confirmButtonText: (meta.isEn ? 'Yes, I Understand & Start ' : 'Ya, Saya Mengerti & Mulai ') + meta.evalType,
                cancelButtonText: meta.isEn ? 'Cancel' : 'Batal',
                confirmButtonColor: '#d71920',
                cancelButtonColor: '#64748B',
                reverseButtons: true
            }).then(function (result) {
                if (result.isConfirmed) navigateWithNotificationPrompt(targetUrl);
            });
            return;
        }
        var confirmMsg = meta.isEn
            ? ('Notice: ' + meta.evalType + ' can only be taken once (violation warning limit: ' + meta.maxWarnings + 'x). Continue to start?')
            : ('Perhatian: ' + meta.evalType + ' hanya dapat dikerjakan 1 kali (batas peringatan pelanggaran: ' + meta.maxWarnings + 'x). Lanjutkan memulai?');
        if (window.confirm(confirmMsg)) {
            window.location.href = targetUrl;
        }
    }

    function initEvalGateAndShortcuts(cfg) {
        function onDlsReady(fn) {
            if (window.DLS) fn(window.DLS);
            else window.addEventListener('DLSReady', function () { fn(window.DLS); }, { once: true });
        }

        if (cfg.completionError) {
            onDlsReady(function (DLS) {
                DLS.error('Gagal Menyimpan Progres', String(cfg.completionError));
            });
        } else if (cfg.completedToast) {
            onDlsReady(function (DLS) {
                DLS.success('Materi Selesai!', 'Materi berhasil ditandai selesai. Silakan lanjutkan ke materi berikutnya.');
                try {
                    var url = new URL(window.location.href);
                    url.searchParams.delete('completed');
                    window.history.replaceState({}, '', url.toString());
                } catch {
                    /* Ignore history replacement errors */
                }
            });
        } else {
            /* No completion status feedback pending */
        }

        document.addEventListener('click', handleEvalStartClick);

        document.addEventListener('keydown', function (e) {
            var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
            if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) return;
            if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            if (e.key === 'ArrowLeft') {
                var prevEl = document.getElementById('prevLessonLink');
                if (prevEl) prevEl.click();
                return;
            }
            if (e.key === 'ArrowRight') {
                var nextEl = document.getElementById('nextLessonLink');
                if (nextEl) nextEl.click();
            }
        });
    }

    function boot() {
        var cfg = readConfig();
        initCurriculumDrawer();
        initReadingTimer(cfg);
        initEvalGateAndShortcuts(cfg);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
}());

