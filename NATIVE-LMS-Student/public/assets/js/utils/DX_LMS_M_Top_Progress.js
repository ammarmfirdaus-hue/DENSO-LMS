(function () {
    'use strict';

    if (typeof window === 'undefined' || typeof document === 'undefined' || window.DLS_TopProgress) {
        return;
    }

    var activeTasks = new Map();
    var nextTaskId = 1;
    var batchTotal = 0;
    var completedCount = 0;
    var progress = 0;
    var visible = false;
    var completing = false;
    var ewmaLatencyMs = 450;
    var latencySeeded = false;

    var rafId = null;
    var showTimer = null;
    var hideTimer = null;
    var navToken = null;
    var navSafetyTimer = null;

    var containerEl = null;
    var barEl = null;

    function nowMs() {
        return (typeof performance !== 'undefined' && typeof performance.now === 'function')
            ? performance.now()
            : Date.now();
    }

    function seedLatencyFromBrowser() {
        if (latencySeeded) return;
        latencySeeded = true;
        try {
            var nav = performance.getEntriesByType?.('navigation')[0];
            var navDuration = nav ? Number(nav.responseEnd) - Number(nav.startTime) : 0;
            if (Number.isFinite(navDuration) && navDuration > 50 && navDuration < 8000) {
                ewmaLatencyMs = Math.max(180, Math.min(3500, navDuration));
            }
            var rtt = Number(navigator.connection?.rtt || 0);
            if (Number.isFinite(rtt) && rtt > 0) {
                ewmaLatencyMs = Math.max(ewmaLatencyMs, Math.min(4000, rtt * 2.5));
            }
        } catch {
            // Keep default estimate when browser timing APIs are unavailable.
        }
    }

    function ensureElements() {
        if (containerEl && barEl) return true;
        if (!document.body && !document.documentElement) return false;

        containerEl = document.getElementById('dlsTopProgressBar');
        if (!containerEl) {
            containerEl = document.createElement('div');
            containerEl.id = 'dlsTopProgressBar';
            containerEl.setAttribute('aria-hidden', 'true');
            containerEl.style.cssText = [
                'position:fixed',
                'top:0',
                'left:0',
                'right:0',
                'height:3px',
                'z-index:99999',
                'pointer-events:none',
                'overflow:hidden',
                'opacity:0',
                'transition:opacity 180ms ease-out'
            ].join(';');

            barEl = document.createElement('div');
            barEl.style.cssText = [
                'width:100%',
                'height:100%',
                'transform:scaleX(0)',
                'transform-origin:left center',
                'will-change:transform',
                'border-radius:0 9999px 9999px 0',
                'background:linear-gradient(90deg,#991b1b 0%,#d71920 65%,#f87171 100%)',
                'box-shadow:0 0 10px rgba(215,25,32,0.55),0 0 4px rgba(239,68,68,0.45)',
                'transition:none'
            ].join(';');

            containerEl.appendChild(barEl);
            (document.body || document.documentElement).appendChild(containerEl);
        } else {
            barEl = containerEl.firstElementChild;
        }
        return Boolean(containerEl && barEl);
    }

    function render() {
        if (!ensureElements()) return;
        var scale = Math.max(0, Math.min(1, progress / 100));
        containerEl.style.opacity = visible ? '1' : '0';
        containerEl.style.transition = visible ? 'opacity 100ms ease-out' : 'opacity 190ms ease-out';
        barEl.style.transition = completing ? 'transform 160ms cubic-bezier(0.22,1,0.36,1)' : 'none';
        barEl.style.transform = 'scaleX(' + scale + ')';
    }

    function stopRaf() {
        if (rafId !== null) {
            window.cancelAnimationFrame(rafId);
            rafId = null;
        }
    }

    function computeTargetProgress(now) {
        var measuredTotal = 0;
        var inFlightSum = 0;
        var expectedMs = Math.max(160, Math.min(10000, ewmaLatencyMs));

        activeTasks.forEach(function (task) {
            if (!task.countsInBatch) return;
            measuredTotal += 1;
            if (typeof task.explicitFraction === 'number') {
                inFlightSum += Math.max(0, Math.min(0.95, task.explicitFraction));
                return;
            }
            var elapsed = Math.max(0, now - task.startedAt);
            var frac = 1 - Math.exp(-elapsed / expectedMs);
            inFlightSum += Math.min(0.92, frac);
        });

        var total = Math.max(batchTotal, completedCount + measuredTotal);
        if (total <= 0) {
            var navTask = navToken !== null ? activeTasks.get(navToken) : null;
            if (navTask) {
                var navElapsed = Math.max(0, now - navTask.startedAt);
                return Math.max(6, Math.min(90, (1 - Math.exp(-navElapsed / expectedMs)) * 90));
            }
            return Math.max(4, Math.min(16, progress || 6));
        }
        var ratio = (completedCount + inFlightSum) / total;
        return Math.max(4, Math.min(94, ratio * 100));
    }

    function scheduleFrame() {
        if (rafId !== null || !visible || completing || activeTasks.size === 0) return;
        rafId = window.requestAnimationFrame(function () {
            rafId = null;
            if (!visible || completing || activeTasks.size === 0) return;
            var target = computeTargetProgress(nowMs());
            if (target > progress) {
                var delta = target - progress;
                progress = Math.min(94, progress + Math.max(delta * 0.18, 0.08));
                render();
            }
            scheduleFrame();
        });
    }

    function revealBar() {
        if (activeTasks.size === 0) return;
        if (hideTimer) {
            window.clearTimeout(hideTimer);
            hideTimer = null;
        }
        if (!visible) {
            visible = true;
            progress = Math.max(progress, computeTargetProgress(nowMs()), 5);
        }
        render();
        scheduleFrame();
    }

    function recordLatencySample(elapsedMs) {
        if (!Number.isFinite(elapsedMs) || elapsedMs < 20 || elapsedMs > 15000) return;
        ewmaLatencyMs = Math.max(120, Math.min(10000, ewmaLatencyMs * 0.65 + elapsedMs * 0.35));
    }

    function start(options) {
        var opts = options || {};
        var immediate = Boolean(opts.immediate);
        var measureLatency = opts.measureLatency !== false;
        var countsInBatch = opts.countsInBatch !== false;
        seedLatencyFromBrowser();

        var id = nextTaskId;
        nextTaskId += 1;
        activeTasks.set(id, {
            startedAt: nowMs(),
            measureLatency: measureLatency,
            countsInBatch: countsInBatch
        });

        if (completing || activeTasks.size === 1) {
            batchTotal = countsInBatch ? 1 : 0;
            completedCount = 0;
            completing = false;
            progress = visible ? Math.max(progress, 4) : 4;
        } else if (countsInBatch) {
            batchTotal += 1;
        } else {
            // Non-batch task (navigation/grace) does not change batchTotal.
        }

        if (hideTimer) {
            window.clearTimeout(hideTimer);
            hideTimer = null;
        }

        if (immediate) {
            if (showTimer) {
                window.clearTimeout(showTimer);
                showTimer = null;
            }
            revealBar();
        } else if (!visible && !showTimer) {
            showTimer = window.setTimeout(function () {
                showTimer = null;
                revealBar();
            }, 70);
        } else if (visible) {
            scheduleFrame();
        } else {
            // Waiting for the existing showTimer to reveal the bar.
        }
        return id;
    }

    function done(token) {
        var task;
        if (token !== undefined && token !== null && activeTasks.has(token)) {
            task = activeTasks.get(token);
            activeTasks.delete(token);
        } else if (activeTasks.size > 0) {
            var firstKey = activeTasks.keys().next().value;
            task = activeTasks.get(firstKey);
            activeTasks.delete(firstKey);
        } else {
            return;
        }

        if (task?.measureLatency) {
            recordLatencySample(nowMs() - task.startedAt);
        }
        if (task?.countsInBatch) {
            completedCount += 1;
        }

        if (activeTasks.size > 0) {
            if (visible) scheduleFrame();
            return;
        }

        if (showTimer) {
            window.clearTimeout(showTimer);
            showTimer = null;
        }
        stopRaf();

        if (!visible) {
            batchTotal = 0;
            completedCount = 0;
            progress = 0;
            completing = false;
            return;
        }

        completing = true;
        progress = 100;
        render();

        hideTimer = window.setTimeout(function () {
            hideTimer = null;
            if (activeTasks.size > 0) return;
            visible = false;
            completing = false;
            progress = 0;
            batchTotal = 0;
            completedCount = 0;
            render();
        }, 190);
    }

    function beginNavigation() {
        if (navSafetyTimer) {
            window.clearTimeout(navSafetyTimer);
            navSafetyTimer = null;
        }
        if (navToken !== null) {
            var prev = navToken;
            navToken = null;
            done(prev);
        }
        navToken = start({ immediate: true, measureLatency: false, countsInBatch: false });
        navSafetyTimer = window.setTimeout(function () {
            navSafetyTimer = null;
            if (navToken !== null) {
                var stale = navToken;
                navToken = null;
                done(stale);
            }
        }, 12000);
    }

    function clearNavigation() {
        if (navSafetyTimer) {
            window.clearTimeout(navSafetyTimer);
            navSafetyTimer = null;
        }
        if (navToken !== null) {
            var current = navToken;
            navToken = null;
            done(current);
        }
    }

    function reset() {
        activeTasks.clear();
        batchTotal = 0;
        completedCount = 0;
        visible = false;
        completing = false;
        progress = 0;
        navToken = null;
        if (showTimer) { window.clearTimeout(showTimer); showTimer = null; }
        if (hideTimer) { window.clearTimeout(hideTimer); hideTimer = null; }
        if (navSafetyTimer) { window.clearTimeout(navSafetyTimer); navSafetyTimer = null; }
        stopRaf();
        render();
    }

    function extractFetchUrl(input) {
        if (typeof input === 'string') return input;
        if (input && typeof input.url === 'string') return input.url;
        return '';
    }

    function getHeaderValue(headers, name) {
        if (!headers) return '';
        if (typeof headers.get === 'function') return headers.get(name) || '';
        if (typeof headers === 'object') {
            var target = String(name).toLowerCase();
            for (var key of Object.keys(headers)) {
                if (key.toLowerCase() === target) return headers[key] || '';
            }
        }
        return '';
    }

    function shouldTrackFetchUrl(input, init) {
        if (init?.keepalive) return false;
        if (init && getHeaderValue(init.headers, 'x-dls-soft-nav') === '1') return false;
        var url = extractFetchUrl(input);
        if (!url) return true;
        if (/\/(?:heartbeat|presence|events|stream|unread-count)(?:[/?#]|$)/i.test(url)) return false;
        if (/\/support-chat\/messages(?:[/?#]|$)/i.test(url) && (!init || !init.method || String(init.method).toUpperCase() === 'GET')) {
            return false;
        }
        return !/text\/event-stream/i.test(String(init ? getHeaderValue(init.headers, 'accept') : ''));
    }

    function wrapFetch() {
        if (typeof window.fetch !== 'function' || window.fetch.__dlsProgressWrapped) return;
        var prevFetch = window.fetch.bind(window);
        var wrapped = function (input, init) {
            if (!shouldTrackFetchUrl(input, init)) {
                return prevFetch(input, init);
            }
            var token = start({ immediate: false, measureLatency: true, countsInBatch: true });
            return Promise.resolve(prevFetch(input, init)).then(
                function (res) {
                    done(token);
                    return res;
                },
                function (err) {
                    done(token);
                    throw err;
                }
            );
        };
        wrapped.__dlsProgressWrapped = true;
        if (prevFetch.__dlsWrapped) wrapped.__dlsWrapped = true;
        window.fetch = wrapped;
    }

    function isInternalNavigationLink(anchor, event) {
        if (!anchor || event.defaultPrevented) return false;
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
        if (anchor.hasAttribute('download')) return false;
        var target = (anchor.getAttribute('target') || '').toLowerCase();
        if (target && target !== '_self') return false;
        var rawHref = anchor.getAttribute('href') || '';
        if (!rawHref || rawHref.charAt(0) === '#' || /^(?:mailto:|tel:|javascript:)/i.test(rawHref)) return false;
        try {
            var dest = new URL(anchor.href, window.location.href);
            if (dest.origin !== window.location.origin) return false;
            if (dest.pathname === window.location.pathname && dest.search === window.location.search && dest.hash) return false;
            return true;
        } catch {
            // Invalid URL format is not an internal navigation link.
            return false;
        }
    }

    // Track initial document load latency until window load completes.
    if (document.readyState !== 'complete') {
        var initToken = start({ immediate: true, measureLatency: true, countsInBatch: true });
        window.addEventListener('load', function () {
            done(initToken);
        }, { once: true });
    }

    document.addEventListener('click', function (event) {
        var target = event.target;
        var anchor = target && typeof target.closest === 'function' ? target.closest('a[href]') : null;
        if (isInternalNavigationLink(anchor, event)) {
            if (window.DLS_SoftNav && typeof window.DLS_SoftNav.isSoftNavRoute === 'function' && window.DLS_SoftNav.isSoftNavRoute(anchor.href)) {
                return;
            }
            beginNavigation();
        }
    });

    document.addEventListener('submit', function (event) {
        if (event.defaultPrevented) return;
        var form = event.target;
        if (form?.tagName !== 'FORM') return;
        var target = (form.getAttribute('target') || '').toLowerCase();
        if (target && target !== '_self') return;
        beginNavigation();
    });

    window.addEventListener('pageshow', function (event) {
        if (event.persisted) reset();
        else clearNavigation();
    });

    function setTaskProgress(token, fraction) {
        if (token === undefined || token === null || !activeTasks.has(token)) return;
        var num = Number(fraction);
        if (!Number.isFinite(num)) return;
        var task = activeTasks.get(token);
        task.explicitFraction = Math.max(task.explicitFraction || 0, Math.max(0, Math.min(0.95, num)));
        if (visible && !completing) {
            var target = computeTargetProgress(nowMs());
            if (target > progress) {
                progress = Math.min(95, target);
                render();
            }
        }
    }

    wrapFetch();

    window.DLS_TopProgress = {
        start: start,
        done: done,
        reset: reset,
        setTaskProgress: setTaskProgress,
        beginNavigation: beginNavigation
    };
})();
