/**
 * ExamBro strict integrity watchdog & countdown controller.
 * Tracks tab switches, window focus loss, split-screen resizing, docked DevTools,
 * duplicate tabs via BroadcastChannel, and triggers auto-submit past tolerance.
 */
(function () {
    'use strict';

    function playWarningBeep() {
        try {
            var AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            var ctx = new AudioCtx();
            [880, 660].forEach(function (freq, idx) {
                var osc = ctx.createOscillator();
                var gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);
                gain.gain.setValueAtTime(0.14, ctx.currentTime + idx * 0.14);
                gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.12);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(ctx.currentTime + idx * 0.14);
                osc.stop(ctx.currentTime + idx * 0.14 + 0.13);
            });
        } catch (_) {}
    }

    function escapeText(str) {
        var div = document.createElement('div');
        div.textContent = String(str || '');
        return div.innerHTML;
    }

    function sendBrowserDesktopNotification(title, body) {
        if (!('Notification' in window) || window.Notification.permission !== 'granted') return;
        try {
            var n = new window.Notification(title, {
                body: body,
                tag: 'dls-exam-violation',
                renotify: true,
                requireInteraction: true
            });
            n.onclick = function () {
                try { window.focus(); } catch (_) {}
                try { n.close(); } catch (_) {}
            };
        } catch (_) {}
    }

    function initCountdown(onExpired) {
        var countdownPill = document.getElementById('examCountdownPill');
        var countdownText = document.getElementById('examCountdownText');
        if (!countdownPill || !countdownText) return;
        var expiresSec = Number(countdownPill.dataset.expires || 0);
        var tickTimer = function () {
            var left = Math.max(0, expiresSec - Math.floor(Date.now() / 1000));
            var mins = Math.floor(left / 60);
            var secs = left % 60;
            countdownText.textContent = String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
            countdownPill.classList.toggle('is-warning', left > 180 && left <= 600);
            countdownPill.classList.toggle('is-urgent', left <= 180);
            if (left <= 0 && typeof onExpired === 'function') {
                onExpired();
            }
        };
        tickTimer();
        setInterval(tickTimer, 1000);
    }

    function initStrictProctoring(form, cfg) {
        var isSubmitting = false;
        var filePickerOpen = false;
        var exitConfirmOpen = false;
        var isAwayLocked = false;
        var violationCooldownUntil = 0;
        var modalOpenAt = 0;
        var titleBlinkTimer = null;
        var originalDocTitle = document.title;
        var maxViolations = Number(cfg.maxViolations) >= 0 ? Number(cfg.maxViolations) : 3;
        var serverKnownCount = Math.max(0, Number(cfg.serverViolationCount) || 0);
        var evalLabelText = String(cfg.evalLabel || 'Evaluasi');
        var examSessionToken = String(cfg.examSessionToken || 'active');
        var violationStorageKey = String(cfg.draftKey || '') + ':violations:' + examSessionToken;
        var violationEndpoint = form.action + (form.action.indexOf('?') !== -1 ? '&' : '?') + 'action=record_violation';
        var csrfTokenVal = (form.querySelector('input[name="_csrf"]') || {}).value || '';
        var violationMetaEl = document.getElementById('examViolationMeta');
        var autoFlag = document.getElementById('autoSubmitFlag');

        function ensureNotificationPermission() {
            if ('Notification' in window && window.Notification.permission === 'default') {
                try { void window.Notification.requestPermission().catch(function () {}); } catch (_) {}
            }
        }
        document.addEventListener('pointerdown', ensureNotificationPermission, { once: true });

        function stopTitleAlert() {
            if (titleBlinkTimer) {
                clearInterval(titleBlinkTimer);
                titleBlinkTimer = null;
            }
            document.title = originalDocTitle;
        }

        function isEnLocale() {
            return !!(window.DLS_I18N && window.DLS_I18N.locale === 'en');
        }

        function translateViolationReason(reason) {
            if (!isEnLocale()) return reason;
            var map = {
                'berpindah tab, membuka tab baru, atau meminimalkan browser': 'switching tabs, opening a new tab, or minimizing the browser',
                'membuka jendela baru, aplikasi lain, atau klik di luar halaman evaluasi': 'opening a new window, another application, or clicking outside the assessment page',
                'keluar fokus ke jendela atau aplikasi lain': 'losing focus to another window or application',
                'membuka panel Developer Tools / Inspect Element di browser': 'opening browser Developer Tools / Inspect Element',
                'menggunakan mode layar terbagi (split-screen) atau memperkecil jendela secara drastis': 'using split-screen mode or drastically shrinking the window',
                'melakukan tindakan yang dilarang selama evaluasi berlangsung': 'performing a prohibited action during the assessment'
            };
            return map[reason] || reason;
        }

        function startTitleAlert(count) {
            stopTitleAlert();
            var flip = false;
            var alertTitle = (isEnLocale()
                ? '⚠️ WARNING (' + count + '/' + maxViolations + ') - Return to Exam!'
                : '⚠️ PERINGATAN (' + count + '/' + maxViolations + ') - Kembali ke Ujian!');
            document.title = alertTitle;
            titleBlinkTimer = setInterval(function () {
                flip = !flip;
                document.title = flip ? alertTitle : originalDocTitle;
            }, 700);
        }

        function readViolationCount() {
            try {
                var raw = Number.parseInt(localStorage.getItem(violationStorageKey) || '0', 10);
                var localVal = Number.isFinite(raw) && raw > 0 ? raw : 0;
                return Math.max(localVal, serverKnownCount);
            } catch (_) {
                return serverKnownCount;
            }
        }

        function writeViolationCount(count) {
            var safeCount = Math.max(serverKnownCount, Math.max(0, Number(count) || 0));
            serverKnownCount = safeCount;
            try { localStorage.setItem(violationStorageKey, String(safeCount)); } catch (_) {}
            if (violationMetaEl) violationMetaEl.textContent = safeCount + ' / ' + maxViolations;
            return safeCount;
        }

        writeViolationCount(readViolationCount());

        function triggerAutoSubmit() {
            if (isSubmitting) return;
            isSubmitting = true;
            if (autoFlag) autoFlag.value = '1';
            form.dataset.confirmedSubmit = '1';
            form.querySelectorAll('[required]').forEach(function (el) { el.removeAttribute('required'); });
            try { localStorage.removeItem(violationStorageKey); } catch (_) {}
            try {
                form.submit();
            } catch (_) {
                try {
                    var fd = new FormData(form);
                    void fetch(form.action, { method: 'POST', body: fd, credentials: 'same-origin', keepalive: true }).catch(function () {});
                } catch (_) {}
            }
        }

        function syncViolationToServer(violationType, reason) {
            if (!examSessionToken || examSessionToken === 'active') return;
            try {
                var fd = new FormData();
                fd.append('_csrf', csrfTokenVal);
                fd.append('_quiz_session', examSessionToken);
                fd.append('action', 'record_violation');
                fd.append('violation_type', String(violationType || 'focus_lost'));
                fd.append('reason', String(reason || ''));
                void fetch(violationEndpoint, {
                    method: 'POST',
                    body: fd,
                    credentials: 'same-origin',
                    keepalive: true
                })
                    .then(function (res) { return res.ok ? res.json() : null; })
                    .then(function (data) {
                        if (!data || !data.ok) return;
                        var synced = writeViolationCount(Number(data.violation_count || 0));
                        if (data.must_auto_submit || synced > maxViolations) {
                            triggerAutoSubmit();
                        }
                    })
                    .catch(function () {});
            } catch (_) {}
        }

        function showViolationModal(count, reason) {
            if (isSubmitting) return;
            var isEn = isEnLocale();
            var displayReason = translateViolationReason(reason);
            var remaining = Math.max(0, maxViolations - count);
            var isLastWarning = remaining === 0;
            var safeReason = escapeText(displayReason);
            var modalTitle = isEn
                ? (isLastWarning ? 'Final Warning! (' + count + ' / ' + maxViolations + ')' : 'Violation Warning (' + count + ' / ' + maxViolations + ')')
                : (isLastWarning ? 'Peringatan Terakhir! (' + count + ' / ' + maxViolations + ')' : 'Peringatan Pelanggaran (' + count + ' / ' + maxViolations + ')');
            var nextLimitText = isEn
                ? ('Violation #' + (maxViolations + 1) + ' will immediately auto-submit your ' + evalLabelText + ' answers.')
                : ('Pelanggaran ke-' + (maxViolations + 1) + ' akan langsung mengirim jawaban ' + evalLabelText + ' secara otomatis (auto-submit).');
            var desktopBody = isEn
                ? (isLastWarning ? 'Detected: ' + displayReason + '. Warnings left: 0! Next violation auto-submits.' : 'Detected: ' + displayReason + '. Warnings left: ' + remaining + '.')
                : (isLastWarning ? 'Terdeteksi ' + reason + '. Sisa toleransi: 0! Pelanggaran berikutnya langsung auto-submit.' : 'Terdeteksi ' + reason + '. Sisa toleransi: ' + remaining + ' peringatan lagi.');
            var detailHtml = isEn
                ? (isLastWarning
                    ? '<div style="text-align:left;font-size:13.5px;line-height:1.65;">'
                        + '<p style="margin:0 0 8px;">The system detected you <strong>' + safeReason + '</strong>.</p>'
                        + '<p style="margin:0;color:#b9141b;font-weight:700;">Remaining warning allowance: 0. One more violation will immediately auto-submit your answers!</p>'
                        + '</div>'
                    : '<div style="text-align:left;font-size:13.5px;line-height:1.65;">'
                        + '<p style="margin:0 0 8px;">The system detected you <strong>' + safeReason + '</strong>.</p>'
                        + '<p style="margin:0;">Remaining warnings: <strong>' + remaining + ' left</strong> (out of ' + maxViolations + '). ' + nextLimitText + '</p>'
                        + '</div>')
                : (isLastWarning
                    ? '<div style="text-align:left;font-size:13.5px;line-height:1.65;">'
                        + '<p style="margin:0 0 8px;">Sistem mendeteksi Anda <strong>' + safeReason + '</strong>.</p>'
                        + '<p style="margin:0;color:#b9141b;font-weight:700;">Sisa batas peringatan: 0. Jika terdeteksi pelanggaran 1 kali lagi, jawaban langsung dikirim otomatis!</p>'
                        + '</div>'
                    : '<div style="text-align:left;font-size:13.5px;line-height:1.65;">'
                        + '<p style="margin:0 0 8px;">Sistem mendeteksi Anda <strong>' + safeReason + '</strong>.</p>'
                        + '<p style="margin:0;">Sisa batas peringatan Anda: <strong>' + remaining + ' peringatan lagi</strong> (dari maksimal ' + maxViolations + '). ' + nextLimitText + '</p>'
                        + '</div>');
            modalOpenAt = Date.now();
            playWarningBeep();
            startTitleAlert(count);
            sendBrowserDesktopNotification('⚠️ ' + modalTitle, desktopBody);
            if (window.Swal) {
                void window.Swal.fire({
                    icon: 'warning',
                    title: modalTitle,
                    html: detailHtml,
                    confirmButtonText: isEn ? 'I Understand, Return to Exam' : 'Saya Mengerti, Kembali Mengerjakan',
                    confirmButtonColor: '#d71920',
                    allowOutsideClick: false,
                    allowEscapeKey: false
                }).then(function () {
                    stopTitleAlert();
                    violationCooldownUntil = Date.now() + 700;
                });
            } else if (!document.hidden) {
                window.alert(isEn
                    ? (modalTitle + '\n' + displayReason + '\nWarnings left: ' + remaining + '. ' + nextLimitText)
                    : (modalTitle + '\n' + reason + '\nSisa peringatan: ' + remaining + '. ' + nextLimitText));
                stopTitleAlert();
                violationCooldownUntil = Date.now() + 700;
            }
        }

        function registerViolation(violationType, reason, lockAway) {
            if (typeof lockAway === 'undefined') lockAway = true;
            if (isSubmitting || filePickerOpen || exitConfirmOpen) return;
            var now = Date.now();
            if ((lockAway && isAwayLocked) || now < violationCooldownUntil) return;
            if (lockAway) isAwayLocked = true;
            violationCooldownUntil = now + 900;
            var nextCount = writeViolationCount(readViolationCount() + 1);
            syncViolationToServer(violationType, reason);
            if (nextCount > maxViolations) {
                stopTitleAlert();
                playWarningBeep();
                var isEn = isEnLocale();
                sendBrowserDesktopNotification(
                    isEn ? ('🚨 ' + evalLabelText + ' Auto-Submitted') : ('🚨 ' + evalLabelText + ' Dikirim Otomatis'),
                    isEn
                        ? ('Warning limit (' + maxViolations + 'x) exceeded due to ' + translateViolationReason(reason) + '. Your answers have been automatically submitted.')
                        : ('Batas peringatan (' + maxViolations + 'x) terlampaui karena ' + reason + '. Jawaban langsung dikirim otomatis.')
                );
                triggerAutoSubmit();
                return;
            }
            showViolationModal(nextCount, reason);
        }

        form.querySelectorAll('input[type="file"]').forEach(function (fi) {
            fi.addEventListener('click', function () {
                filePickerOpen = true;
                setTimeout(function () { filePickerOpen = false; }, 15000);
            });
            fi.addEventListener('change', function () { filePickerOpen = false; });
        });

        form.addEventListener('submit', function (e) {
            if (e.defaultPrevented) return;
            if (form.dataset.confirmedSubmit === '1' || (autoFlag && autoFlag.value === '1')) {
                isSubmitting = true;
            }
        });

        document.addEventListener('visibilitychange', function () {
            if (document.hidden) {
                registerViolation('tab_switch', 'berpindah tab, membuka tab baru, atau meminimalkan browser', true);
            } else {
                setTimeout(function () { isAwayLocked = false; }, 250);
            }
        });

        window.addEventListener('blur', function () {
            setTimeout(function () {
                if (isSubmitting || filePickerOpen || exitConfirmOpen) return;
                if (Date.now() - modalOpenAt < 400) return;
                if (!document.hasFocus() && !document.hidden) {
                    registerViolation('window_blur', 'membuka jendela baru, aplikasi lain, atau klik di luar halaman evaluasi', true);
                }
            }, 180);
        });

        window.addEventListener('focus', function () {
            setTimeout(function () {
                filePickerOpen = false;
                isAwayLocked = false;
            }, 250);
        });

        setInterval(function () {
            if (isSubmitting || filePickerOpen || exitConfirmOpen || isAwayLocked) return;
            if (Date.now() - modalOpenAt < 500) return;
            if (!document.hidden && !document.hasFocus()) {
                registerViolation('focus_watchdog', 'keluar fokus ke jendela atau aplikasi lain', true);
            }
        }, 800);

        var baseInnerW = window.innerWidth;
        var baseChromeW = Math.max(0, (window.outerWidth || window.innerWidth) - window.innerWidth);
        var baseChromeH = Math.max(0, (window.outerHeight || window.innerHeight) - window.innerHeight);
        setTimeout(function () {
            baseInnerW = window.innerWidth;
            baseChromeW = Math.max(0, (window.outerWidth || window.innerWidth) - window.innerWidth);
            baseChromeH = Math.max(0, (window.outerHeight || window.innerHeight) - window.innerHeight);
        }, 600);

        function inspectWindowLayout() {
            if (isSubmitting || filePickerOpen || exitConfirmOpen || document.hidden) return;
            var curInnerW = window.innerWidth;
            var curOuterW = window.outerWidth || curInnerW;
            var curOuterH = window.outerHeight || window.innerHeight;
            var curChromeW = Math.max(0, curOuterW - curInnerW);
            var curChromeH = Math.max(0, curOuterH - window.innerHeight);

            if (curOuterW >= 480 && curOuterH >= 420 && ((curChromeW - baseChromeW) > 150 || (curChromeH - baseChromeH) > 160)) {
                baseChromeW = curChromeW;
                baseChromeH = curChromeH;
                registerViolation('devtools_dock', 'membuka panel Developer Tools / Inspect Element di browser', false);
                return;
            }
            if (curChromeW < baseChromeW) baseChromeW = curChromeW;
            if (curChromeH < baseChromeH) baseChromeH = curChromeH;

            var availW = (window.screen && window.screen.availWidth) ? window.screen.availWidth : 0;
            if (availW >= 900 && baseInnerW >= availW * 0.72 && (baseInnerW - curInnerW) >= 260 && curInnerW < availW * 0.72) {
                baseInnerW = curInnerW;
                registerViolation('split_screen', 'menggunakan mode layar terbagi (split-screen) atau memperkecil jendela secara drastis', false);
                return;
            }
            if (curInnerW > baseInnerW) baseInnerW = curInnerW;
        }

        var resizeCheckTimer = null;
        window.addEventListener('resize', function () {
            if (resizeCheckTimer) clearTimeout(resizeCheckTimer);
            resizeCheckTimer = setTimeout(inspectWindowLayout, 280);
        });
        setInterval(inspectWindowLayout, 1300);

        document.addEventListener('dls:quiz-violation', function (ev) {
            var detail = (ev && ev.detail) || {};
            registerViolation(
                detail.type || 'restricted_action',
                detail.reason || 'melakukan tindakan yang dilarang selama evaluasi berlangsung',
                false
            );
        });

        if (examSessionToken && examSessionToken !== 'active' && typeof BroadcastChannel === 'function') {
            var myTabId = Math.random().toString(36).slice(2) + '_' + Date.now();
            var examChannel = new BroadcastChannel('denso_exam_lock_' + examSessionToken);
            examChannel.onmessage = function (ev) {
                var msg = ev && ev.data;
                if (!msg || msg.tabId === myTabId) return;
                if (msg.kind === 'ping') {
                    examChannel.postMessage({ kind: 'conflict', tabId: myTabId });
                    registerViolation('duplicate_tab', 'membuka halaman evaluasi yang sama di lebih dari satu tab atau jendela', false);
                } else if (msg.kind === 'conflict') {
                    registerViolation('duplicate_tab', 'membuka halaman evaluasi yang sama di tab atau jendela ganda', false);
                }
            };
            examChannel.postMessage({ kind: 'ping', tabId: myTabId });
        }

        var backLink = document.getElementById('examBackLink');
        if (backLink) {
            backLink.addEventListener('click', function (e) {
                if (isSubmitting) return;
                e.preventDefault();
                exitConfirmOpen = true;
                var goLeave = function () {
                    exitConfirmOpen = false;
                    triggerAutoSubmit();
                };
                var cancelLeave = function () {
                    exitConfirmOpen = false;
                    violationCooldownUntil = Date.now() + 700;
                };
                if (window.Swal) {
                    void window.Swal.fire({
                        icon: 'warning',
                        title: 'Keluar dari ' + evalLabelText + '?',
                        text: 'Jika Anda keluar sekarang, jawaban ' + evalLabelText + ' yang sudah terisi akan langsung dikirim otomatis (auto-submit) dan tidak dapat diulang.',
                        showCancelButton: true,
                        confirmButtonText: 'Ya, Kirim & Keluar',
                        cancelButtonText: 'Lanjutkan Mengerjakan',
                        confirmButtonColor: '#d71920'
                    }).then(function (res) {
                        if (res.isConfirmed) goLeave();
                        else cancelLeave();
                    });
                } else if (window.confirm('Keluar sekarang akan langsung mengirim jawaban ' + evalLabelText + ' Anda secara otomatis. Lanjutkan?')) {
                    goLeave();
                } else {
                    cancelLeave();
                }
            });
        }

        return { triggerAutoSubmit: triggerAutoSubmit };
    }

    window.DlsQuizProctoring = {
        initCountdown: initCountdown,
        initStrict: initStrictProctoring
    };
}());

