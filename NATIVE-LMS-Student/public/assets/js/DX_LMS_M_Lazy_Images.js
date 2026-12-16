/**
 * DENSO LMS — Staggered Progressive Lazy Image Loader (Student Portal)
 *
 * Memuat gambar secara perlahan dan bertahap hanya saat pertama kali dilihat:
 * - Off-screen images tidak diunduh sama sekali (0 request jaringan sampai di-scroll).
 * - Gambar yang belum pernah dimuat dibatasi maks 2 bersamaan dengan jeda 90ms agar ringan.
 * - Gambar yang sudah pernah dimuat (cache sesi / Service Worker) langsung tampil instan
 *   tanpa menunggu antrean atau shimmer ulang.
 */
(function () {
    'use strict';

    var MAX_CONCURRENT = 2;
    var STAGGER_MS = 90;
    var SLOT_TIMEOUT_MS = 10000;
    var SESSION_CACHE_KEY = 'dls_student_img_loaded_v1';
    var MAX_TRACKED_URLS = 400;

    var activeLoads = 0;
    var lastDispatchAt = 0;
    var scheduleTimer = null;
    var queue = [];
    var observer = null;
    var loadedUrls = new Set();

    try {
        var saved = sessionStorage.getItem(SESSION_CACHE_KEY);
        if (saved) {
            var parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) {
                for (var idx = 0; idx < parsed.length; idx += 1) {
                    if (typeof parsed[idx] === 'string' && parsed[idx]) {
                        loadedUrls.add(parsed[idx]);
                    }
                }
            }
        }
    } catch (_) {
        // Abaikan jika sessionStorage tidak tersedia
    }

    function isLoadedBefore(url) {
        return typeof url === 'string' && url.length > 0 && loadedUrls.has(url);
    }

    function markLoadedUrl(url) {
        if (typeof url !== 'string' || !url || url.indexOf('blob:') === 0 || url.indexOf('data:') === 0) return;
        if (loadedUrls.has(url)) return;
        if (loadedUrls.size >= MAX_TRACKED_URLS) {
            var first = loadedUrls.values().next().value;
            if (first) loadedUrls.delete(first);
        }
        loadedUrls.add(url);
        try {
            sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(Array.from(loadedUrls)));
        } catch (_) {
            // Abaikan kuota penuh
        }
    }

    function markVisualLoaded(img) {
        img.dataset.dlsLazyState = 'loaded';
        img.classList.add('is-loaded');
        var host = img.parentElement;
        if (host && host.classList.contains('dls-lazy-host')) {
            host.classList.add('is-loaded');
        }
    }

    function pumpQueue() {
        if (scheduleTimer) {
            clearTimeout(scheduleTimer);
            scheduleTimer = null;
        }
        while (activeLoads < MAX_CONCURRENT && queue.length > 0) {
            var now = Date.now();
            var wait = Math.max(0, STAGGER_MS - (now - lastDispatchAt));
            if (wait > 0) {
                scheduleTimer = setTimeout(pumpQueue, wait);
                return;
            }
            var img = queue.shift();
            if (!img || !img.isConnected || img.dataset.dlsLazyState === 'loaded' || img.dataset.dlsLazyState === 'error') {
                continue;
            }
            loadSingleImage(img, false);
        }
    }

    function loadSingleImage(img, fastCached) {
        var realSrc = img.getAttribute('data-src');
        if (!realSrc) return;

        if (!fastCached) {
            activeLoads += 1;
            lastDispatchAt = Date.now();
        }
        img.dataset.dlsLazyState = 'loading';

        var settled = false;
        var timeoutId = fastCached ? null : setTimeout(function () {
            finish();
        }, SLOT_TIMEOUT_MS);

        function finish() {
            if (settled) return;
            settled = true;
            if (timeoutId) clearTimeout(timeoutId);
            if (!fastCached) {
                activeLoads = Math.max(0, activeLoads - 1);
                pumpQueue();
            }
        }

        img.addEventListener('load', function onImgLoad() {
            markLoadedUrl(realSrc);
            markVisualLoaded(img);
            finish();
        }, { once: true });

        img.addEventListener('error', function onImgError() {
            img.dataset.dlsLazyState = 'error';
            var host = img.parentElement;
            if (host && host.classList.contains('dls-lazy-host')) {
                host.classList.add('is-loaded');
            }
            if (img.getAttribute('data-fallback-next') === '1') {
                img.style.display = 'none';
                var nextEl = img.nextElementSibling;
                if (nextEl) {
                    nextEl.classList.remove('hidden');
                    nextEl.style.display = img.getAttribute('data-fallback-display') || 'flex';
                }
            }
            finish();
        }, { once: true });

        img.setAttribute('decoding', 'async');
        img.setAttribute('fetchpriority', fastCached ? 'auto' : 'low');
        img.setAttribute('src', realSrc);

        if (img.complete && img.naturalWidth > 0) {
            markLoadedUrl(realSrc);
            markVisualLoaded(img);
            finish();
        }
    }

    function enqueue(img) {
        if (!img || img.dataset.dlsLazyState) return;
        var realSrc = img.getAttribute('data-src');
        if (isLoadedBefore(realSrc)) {
            loadSingleImage(img, true);
            return;
        }
        img.dataset.dlsLazyState = 'queued';
        queue.push(img);
        pumpQueue();
    }

    function ensureObserver() {
        if (observer || typeof IntersectionObserver === 'undefined') return observer;
        observer = new IntersectionObserver(function (entries) {
            for (var i = 0; i < entries.length; i += 1) {
                var entry = entries[i];
                if (entry.isIntersecting || entry.intersectionRatio > 0) {
                    observer.unobserve(entry.target);
                    enqueue(entry.target);
                }
            }
        }, { rootMargin: '80px 0px', threshold: 0.01 });
        return observer;
    }

    function observeImages(root) {
        var scope = root && root.querySelectorAll ? root : document;
        var imgs = scope.querySelectorAll('img[data-src]');
        if (!imgs.length) return;
        var obs = ensureObserver();
        for (var i = 0; i < imgs.length; i += 1) {
            var img = imgs[i];
            if (img.dataset.dlsLazyObserved === '1' || img.dataset.dlsLazyState) continue;
            img.dataset.dlsLazyObserved = '1';
            var realSrc = img.getAttribute('data-src');
            if (isLoadedBefore(realSrc)) {
                loadSingleImage(img, true);
                continue;
            }
            if (obs) {
                obs.observe(img);
            } else {
                enqueue(img);
            }
        }
    }

    function boot() {
        observeImages(document);
        if (typeof MutationObserver !== 'undefined' && document.body) {
            var mo = new MutationObserver(function (mutations) {
                for (var i = 0; i < mutations.length; i += 1) {
                    var added = mutations[i].addedNodes;
                    for (var j = 0; j < added.length; j += 1) {
                        var node = added[j];
                        if (node && node.nodeType === 1) {
                            if (node.tagName === 'IMG' && node.hasAttribute('data-src')) {
                                observeImages(node.parentElement || document);
                            } else if (node.querySelector && node.querySelector('img[data-src]')) {
                                observeImages(node);
                            }
                        }
                    }
                }
            });
            mo.observe(document.body, { childList: true, subtree: true });
        }
    }

    window.DLS_LAZY_IMG = { observe: observeImages };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
