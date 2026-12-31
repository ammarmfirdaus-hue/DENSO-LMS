'use strict';

// Service worker caching static shell assets (stale-while-revalidate) and images (bounded cache-first).
const CACHE_PREFIX = 'dls-student-static-';
const CACHE_NAME = CACHE_PREFIX + 'v8';
const MEDIA_CACHE_PREFIX = 'dls-student-media-';
const MEDIA_CACHE_NAME = MEDIA_CACHE_PREFIX + 'v2';
const MAX_MEDIA_ENTRIES = 240;

const SCOPE_PATH = new URL(self.registration.scope).pathname.replace(/\/?$/, '/');
const OFFLINE_URL = SCOPE_PATH + 'offline.html';
const MANIFEST_URL = SCOPE_PATH + 'manifest.webmanifest';
const ASSETS_PREFIX = SCOPE_PATH + 'assets/';
const SW_URL = SCOPE_PATH + 'sw.js';

const IMAGE_PATH_PATTERNS = [
    /\/assets\/img\//i,
    /\/api\/v1\/courses\/thumbnails\//i,
    /\/api\/v1\/auth\/avatars\//i,
    /\/api\/v1\/quizzes\/images\//i,
    /\/api\/v1\/forum\/uploads\//i,
    /\/api\/v1\/notifications\/uploads\//i,
    /\.(?:png|jpe?g|gif|webp|avif|svg|ico)(?:$|\?)/i
];

// Allow caching for public/UI images while excluding private quiz answers and workflow files.
function isCacheableImageRequest(request, url) {
    if (url.pathname === SW_URL) return false;
    if (url.pathname.includes('/material-workflow/')) return false;
    if (url.pathname.includes('/uploads/quiz-answers/')) return false;
    if (url.pathname.includes('/api/v1/grades/answer-file/')) return false;
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    if (request.destination === 'image') return true;
    return IMAGE_PATH_PATTERNS.some((pattern) => pattern.test(url.pathname));
}

// Evicts oldest media cache entries once MAX_MEDIA_ENTRIES is exceeded.
async function trimMediaCache(cache) {
    const keys = await cache.keys();
    if (keys.length <= MAX_MEDIA_ENTRIES) return;
    const excess = keys.length - MAX_MEDIA_ENTRIES;
    for (let i = 0; i < excess; i += 1) {
        await cache.delete(keys[i]);
    }
}

// Serves images cache-first (supporting opaque cross-origin API responses) and trims overflow asynchronously.
async function handleImageCacheFirst(request) {
    const cache = await caches.open(MEDIA_CACHE_NAME);
    const cached = await cache.match(request, { ignoreVary: true });
    if (cached) return cached;

    const response = await fetch(request);
    if (response && (response.ok || response.type === 'opaque')) {
        await cache.put(request, response.clone()).catch(() => undefined);
        trimMediaCache(cache).catch(() => undefined);
    }
    return response;
}

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll([
                OFFLINE_URL,
                MANIFEST_URL,
                ASSETS_PREFIX + 'img/icon/denso-vector-logo.png',
                ASSETS_PREFIX + 'img/icon/denso-vector-logo-dark.png',
                ASSETS_PREFIX + 'img/icon/dls-student-pwa-192.png'
            ]))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys
                .filter((key) => (
                    (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
                    || (key.startsWith(MEDIA_CACHE_PREFIX) && key !== MEDIA_CACHE_NAME)
                ))
                .map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.pathname === SW_URL) return;

    // Strict cache-first for images (local assets, uploads, and cross-origin API media).
    if (isCacheableImageRequest(request, url)) {
        event.respondWith(handleImageCacheFirst(request));
        return;
    }

    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith(SCOPE_PATH + 'api/') || url.pathname.startsWith('/api/')) return;

    if (request.mode === 'navigate') {
        event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
        return;
    }

    const isStaticAsset = url.pathname.startsWith(ASSETS_PREFIX) || url.pathname === MANIFEST_URL;
    if (!isStaticAsset) return;

    const update = fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
            return caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone())).then(() => response);
        }
        return response;
    });
    event.waitUntil(update.catch(() => undefined));
    event.respondWith(caches.match(request).then((cached) => cached || update));
});

// Handles Web Push payloads sent even when the browser tab/window is closed (requires VAPID push subscription).
self.addEventListener('push', (event) => {
    let payload = {};
    try {
        payload = event.data ? event.data.json() : {};
    } catch {
        payload = { title: 'DENSO LMS Student', body: event.data ? event.data.text() : '' };
    }

    const title = payload.title || 'DENSO LMS Student';
    const options = {
        body: payload.body || payload.message || 'Ada pemberitahuan baru untuk Anda.',
        icon: payload.icon || ASSETS_PREFIX + 'img/icon/dls-student-pwa-192.png',
        badge: payload.badge || ASSETS_PREFIX + 'img/icon/dls-student-pwa-192.png',
        tag: payload.tag || (payload.notification_id ? 'dls-student-notif-' + payload.notification_id : 'dls-student-notif'),
        renotify: true,
        requireInteraction: Boolean(payload.priority === 'important' || payload.requireInteraction),
        data: {
            url: payload.url || SCOPE_PATH + '?route=/student/notifications'
        }
    };

    event.waitUntil(self.registration.showNotification(title, options));
});

// Focuses an existing Student portal tab or opens the notification target URL when clicked.
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetUrl = (event.notification.data && event.notification.data.url) || SCOPE_PATH + '?route=/student/notifications';

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
            for (const client of windowClients) {
                if ('focus' in client) {
                    client.focus();
                    if ('navigate' in client) {
                        return client.navigate(targetUrl).catch(() => undefined);
                    }
                    return undefined;
                }
            }
            if (self.clients.openWindow) {
                return self.clients.openWindow(targetUrl);
            }
            return undefined;
        })
    );
});
