// Staggered IntersectionObserver lazy loader (max 2 concurrent, 90ms stagger; previously loaded URLs bypass the queue).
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

    function restoreLoadedUrls() {
        try {
            var saved = sessionStorage.getItem(SESSION_CACHE_KEY);
            if (!saved) return;
            var parsed = JSON.parse(saved);
            if (!Array.isArray(parsed)) return;
            for (var parsedUrl of parsed) {
                if (typeof parsedUrl === 'string' && parsedUrl) {
                    loadedUrls.add(parsedUrl);
                }
            }
        } catch {
            // Ignore if sessionStorage is unavailable.
        }
    }

    restoreLoadedUrls();

    function isLoadedBefore(url) {
        return typeof url === 'string' && url.length > 0 && loadedUrls.has(url);
    }

    function markLoadedUrl(url) {
        if (typeof url !== 'string' || !url || url.startsWith('blob:') || url.startsWith('data:')) return;
        if (loadedUrls.has(url)) return;
        if (loadedUrls.size >= MAX_TRACKED_URLS) {
            var first = loadedUrls.values().next().value;
            if (first) loadedUrls.delete(first);
        }
        loadedUrls.add(url);
        try {
            sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(Array.from(loadedUrls)));
        } catch {
            // Ignore storage quota errors.
        }
    }

    function markVisualLoaded(img) {
        img.dataset.dlsLazyState = 'loaded';
        img.classList.add('is-loaded');
        var host = img.parentElement;
        if (host?.classList.contains('dls-lazy-host')) {
            host.classList.add('is-loaded');
        }
    }

    // Dispatches queued images while enforcing MAX_CONCURRENT and STAGGER_MS limits.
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
            if (!img?.isConnected || img.dataset.dlsLazyState === 'loaded' || img.dataset.dlsLazyState === 'error') {
                continue;
            }
            loadSingleImage(img, false);
        }
    }

    // Loads a single data-src image and wires load/error fallbacks (fastCached skips concurrency throttling).
    function loadSingleImage(img, fastCached) {
        var realSrc = img.dataset.src;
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
            if (host?.classList.contains('dls-lazy-host')) {
                host.classList.add('is-loaded');
            }
            if (img.dataset.fallbackNext === '1') {
                img.style.display = 'none';
                var nextEl = img.nextElementSibling;
                if (nextEl) {
                    nextEl.classList.remove('hidden');
                    nextEl.style.display = img.dataset.fallbackDisplay || 'flex';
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
        var realSrc = img.dataset.src;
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
            for (var entry of entries) {
                if (entry.isIntersecting || entry.intersectionRatio > 0) {
                    observer.unobserve(entry.target);
                    enqueue(entry.target);
                }
            }
        }, { rootMargin: '80px 0px', threshold: 0.01 });
        return observer;
    }

    function observeImages(root) {
        var scope = root?.querySelectorAll ? root : document;
        var imgs = scope.querySelectorAll('img[data-src]');
        if (!imgs.length) return;
        var obs = ensureObserver();
        for (var img of imgs) {
            if (img.dataset.dlsLazyObserved === '1' || img.dataset.dlsLazyState) continue;
            img.dataset.dlsLazyObserved = '1';
            var realSrc = img.dataset.src;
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
                for (var mut of mutations) {
                    var added = mut.addedNodes;
                    for (var node of added) {
                        if (node?.nodeType === 1) {
                            if (node.tagName === 'IMG' && node.dataset.src !== undefined) {
                                observeImages(node.parentElement || document);
                            } else if (node.querySelector?.('img[data-src]')) {
                                observeImages(node);
                            } else {
                                // Ignore elements without lazy-loaded images.
                            }
                        }
                    }
                }
            });
            mo.observe(document.body, { childList: true, subtree: true });
        }
    }

    window.DLS_LAZY_IMG = { observe: observeImages };

    function swapImgSrcFallback(img) {
        var nextSrc = img.dataset.fallbackSrc;
        delete img.dataset.imgFallback;
        if (nextSrc && img.getAttribute('src') !== nextSrc) {
            img.src = nextSrc;
        }
    }

    function toggleSiblingFallback(img, shouldRemove) {
        var sibling = img.nextElementSibling;
        if (sibling) {
            sibling.style.display = shouldRemove ? '' : (img.dataset.fallbackDisplay || 'flex');
        }
        if (shouldRemove) {
            img.remove();
        } else {
            img.style.display = 'none';
        }
    }

    function toggleTargetClassFallback(img) {
        var hideCls = img.dataset.fallbackClass || 'dls-ep-hidden';
        img.classList.add(hideCls);
        var targetId = img.dataset.fallbackTarget;
        var targetEl = targetId ? document.getElementById(targetId) : null;
        if (targetEl) {
            targetEl.classList.remove(hideCls);
        }
    }

    var IMG_FALLBACK_HANDLERS = {
        'swap-src': swapImgSrcFallback,
        hide: function (img) {
            img.style.display = 'none';
        },
        'hide-show-next': function (img) {
            toggleSiblingFallback(img, false);
        },
        'remove-show-next': function (img) {
            toggleSiblingFallback(img, true);
        },
        'class-target': toggleTargetClassFallback,
    };

    function applyImgFallback(img) {
        if (img?.tagName !== 'IMG') return;
        var handler = IMG_FALLBACK_HANDLERS[img.dataset.imgFallback];
        if (handler) {
            handler(img);
        }
    }

    // Handles declarative image error fallbacks without inline HTML onerror attributes.
    function handleFallbackImgError(evt) {
        applyImgFallback(evt?.target);
    }

    document.addEventListener('error', handleFallbackImgError, true);

    function checkAlreadyBrokenFallbacks() {
        document.querySelectorAll('img[data-img-fallback]').forEach(function (img) {
            if (img.complete && img.naturalWidth === 0) {
                applyImgFallback(img);
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', checkAlreadyBrokenFallbacks);
    } else {
        checkAlreadyBrokenFallbacks();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
