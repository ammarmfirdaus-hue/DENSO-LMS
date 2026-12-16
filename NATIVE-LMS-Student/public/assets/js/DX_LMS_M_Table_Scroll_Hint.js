/**
 * DENSO LMS — Mobile Table Scroll Affordance (Student Portal)
 *
 * Pada layar mobile (<1024px), setiap tabel berisi data yang dapat digeser ke kanan
 * mendapat animasi geser halus 1 kali (0 -> +56px -> 0, tidak berulang) dan bayangan
 * tepi kanan agar pengguna tahu tabel bisa digeser horizontal.
 */
(function () {
    'use strict';

    var SESSION_PREFIX = 'dls_st_tbl_nudge_v1:';
    var observers = new WeakMap();
    var boundScrolls = new WeakSet();

    function isMobileViewport() {
        return typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches;
    }

    function prefersReducedMotion() {
        return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function hasRealRows(table) {
        if (!table || table.closest('[aria-hidden="true"], [data-dls-content-skeleton]')) return false;
        var rows = table.querySelectorAll('tbody tr');
        if (!rows.length) return false;
        if (rows.length === 1) {
            var td = rows[0].querySelector('td');
            if (td && td.hasAttribute('colspan')) return false;
            if (rows[0].querySelector('.dls-skel-box, .animate-pulse')) return false;
        }
        return true;
    }

    function findScrollContainer(table) {
        var node = table.parentElement;
        for (var depth = 0; depth < 3 && node && node !== document.body; depth += 1) {
            var style = window.getComputedStyle(node);
            var ox = style.overflowX;
            if (ox === 'auto' || ox === 'scroll' || node.classList.contains('sn-table-scroll') || node.classList.contains('overflow-x-auto')) {
                return node;
            }
            node = node.parentElement;
        }
        // Fallback aman untuk tabel artikel pembelajaran tanpa wrapper overflow-x
        var articleHost = table.closest('.dls-article-content, .prose, article');
        if (articleHost && table.parentElement && table.parentElement.tagName !== 'BODY') {
            table.parentElement.style.overflowX = 'auto';
            table.parentElement.style.webkitOverflowScrolling = 'touch';
            return table.parentElement;
        }
        return null;
    }

    function getSessionKey(table, wrap) {
        var params = new URLSearchParams(window.location.search || '');
        var route = params.get('route') || window.location.pathname || '';
        var label = wrap.getAttribute('aria-label') || table.getAttribute('aria-label') || '';
        var ths = table.querySelectorAll('thead th');
        var headers = [];
        for (var i = 0; i < ths.length && i < 3; i += 1) {
            var txt = String(ths[i].textContent || '').replace(/\s+/g, ' ').trim();
            if (txt) headers.push(txt);
        }
        var sig = (label || headers.join('|') || 'table').slice(0, 60);
        return SESSION_PREFIX + route + '::' + sig;
    }

    function updateEdgeHint(wrap) {
        if (!wrap || !wrap.isConnected) return;
        var canScrollRight = isMobileViewport() && (wrap.scrollWidth - wrap.clientWidth - wrap.scrollLeft > 8);
        if (canScrollRight) {
            wrap.setAttribute('data-dls-can-scroll-right', 'true');
        } else {
            wrap.removeAttribute('data-dls-can-scroll-right');
        }
    }

    function showFloatingPill(wrap) {
        if (!wrap || !wrap.isConnected) return function () {};
        var rect = wrap.getBoundingClientRect();
        if (rect.width < 120 || rect.height < 40) return function () {};

        var pill = document.createElement('div');
        pill.setAttribute('aria-hidden', 'true');
        pill.className = 'dls-mobile-table-hint-pill';
        pill.textContent = '↔ Geser tabel';
        pill.style.top = Math.round(Math.max(68, Math.min(window.innerHeight - 90, rect.top + 8))) + 'px';
        pill.style.right = Math.round(Math.max(12, window.innerWidth - rect.right + 10)) + 'px';
        document.body.appendChild(pill);

        var removed = false;
        var cleanup = function () {
            if (removed) return;
            removed = true;
            pill.classList.add('is-fading');
            setTimeout(function () { pill.remove(); }, 240);
        };
        var timer = setTimeout(cleanup, 1750);
        return function () {
            clearTimeout(timer);
            cleanup();
        };
    }

    function easeInOutCubic(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }

    function runOneTimeNudge(wrap) {
        var maxScroll = wrap.scrollWidth - wrap.clientWidth;
        if (maxScroll <= 12 || wrap.scrollLeft > 4) return;

        var dismissPill = showFloatingPill(wrap);
        if (prefersReducedMotion()) return;

        var targetX = Math.min(58, maxScroll);
        var prevBehavior = wrap.style.scrollBehavior;
        wrap.style.scrollBehavior = 'auto';

        var rafId = 0;
        var cancelled = false;
        var startWait = 200;
        var forwardMs = 420;
        var pauseMs = 170;
        var backMs = 420;
        var t0 = performance.now();

        function stop() {
            if (cancelled) return;
            cancelled = true;
            if (rafId) cancelAnimationFrame(rafId);
            wrap.style.scrollBehavior = prevBehavior;
            wrap.removeEventListener('touchstart', stop, true);
            wrap.removeEventListener('pointerdown', stop, true);
            wrap.removeEventListener('wheel', stop, true);
            dismissPill();
        }

        wrap.addEventListener('touchstart', stop, { passive: true, capture: true });
        wrap.addEventListener('pointerdown', stop, { passive: true, capture: true });
        wrap.addEventListener('wheel', stop, { passive: true, capture: true });

        function step(now) {
            if (cancelled || !wrap.isConnected) {
                stop();
                return;
            }
            var elapsed = now - t0;
            if (elapsed < startWait) {
                rafId = requestAnimationFrame(step);
                return;
            }
            var animTime = elapsed - startWait;
            if (animTime < forwardMs) {
                wrap.scrollLeft = targetX * easeInOutCubic(animTime / forwardMs);
                rafId = requestAnimationFrame(step);
                return;
            }
            if (animTime < forwardMs + pauseMs) {
                wrap.scrollLeft = targetX;
                rafId = requestAnimationFrame(step);
                return;
            }
            var backTime = animTime - forwardMs - pauseMs;
            if (backTime < backMs) {
                wrap.scrollLeft = targetX * (1 - easeInOutCubic(backTime / backMs));
                rafId = requestAnimationFrame(step);
                return;
            }
            wrap.scrollLeft = 0;
            wrap.style.scrollBehavior = prevBehavior;
            wrap.removeEventListener('touchstart', stop, true);
            wrap.removeEventListener('pointerdown', stop, true);
            wrap.removeEventListener('wheel', stop, true);
        }

        rafId = requestAnimationFrame(step);
    }

    function evaluateTable(table) {
        var wrap = findScrollContainer(table);
        if (!wrap) return;

        if (!boundScrolls.has(wrap)) {
            boundScrolls.add(wrap);
            wrap.addEventListener('scroll', function () { updateEdgeHint(wrap); }, { passive: true });
        }

        updateEdgeHint(wrap);

        if (!isMobileViewport()) return;
        if (!hasRealRows(table)) return;
        if (wrap.scrollWidth <= wrap.clientWidth + 12) return;
        if (wrap.dataset.dlsTableNudged === '1') return;

        var sKey = getSessionKey(table, wrap);
        try {
            if (window.sessionStorage.getItem(sKey) === '1') {
                wrap.dataset.dlsTableNudged = '1';
                return;
            }
        } catch (_e) {}

        if (observers.has(wrap)) return;

        var trigger = function () {
            if (!wrap.isConnected || !isMobileViewport()) return;
            if (!hasRealRows(table) || wrap.scrollWidth <= wrap.clientWidth + 12) return;
            if (wrap.dataset.dlsTableNudged === '1') return;
            wrap.dataset.dlsTableNudged = '1';
            try {
                window.sessionStorage.setItem(sKey, '1');
            } catch (_e) {}
            runOneTimeNudge(wrap);
        };

        if (typeof IntersectionObserver !== 'undefined') {
            var io = new IntersectionObserver(function (entries) {
                for (var i = 0; i < entries.length; i += 1) {
                    if (entries[i].isIntersecting && entries[i].intersectionRatio >= 0.2) {
                        io.disconnect();
                        observers.delete(wrap);
                        trigger();
                        break;
                    }
                }
            }, { threshold: [0.2] });
            observers.set(wrap, io);
            io.observe(wrap);
        } else {
            trigger();
        }
    }

    function scanTables() {
        var tables = document.querySelectorAll('table');
        for (var i = 0; i < tables.length; i += 1) {
            evaluateTable(tables[i]);
        }
    }

    function boot() {
        scanTables();
        setTimeout(scanTables, 280);
        setTimeout(scanTables, 750);

        if (typeof MutationObserver !== 'undefined' && document.body) {
            var timer = null;
            var mo = new MutationObserver(function (mutations) {
                for (var i = 0; i < mutations.length; i += 1) {
                    if (mutations[i].addedNodes && mutations[i].addedNodes.length) {
                        if (timer) clearTimeout(timer);
                        timer = setTimeout(scanTables, 90);
                        break;
                    }
                }
            });
            mo.observe(document.body, { childList: true, subtree: true });
        }

        window.addEventListener('resize', function () { setTimeout(scanTables, 90); }, { passive: true });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();

