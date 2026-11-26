'use strict';

const CACHE_PREFIX = 'dls-student-static-';
const CACHE_NAME = CACHE_PREFIX + 'v2';
const SCOPE_PATH = new URL(self.registration.scope).pathname.replace(/\/?$/, '/');
const OFFLINE_URL = SCOPE_PATH + 'offline.html';
const MANIFEST_URL = SCOPE_PATH + 'manifest.webmanifest';
const ASSETS_PREFIX = SCOPE_PATH + 'assets/';
const SW_URL = SCOPE_PATH + 'sw.js';

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll([
                OFFLINE_URL,
                MANIFEST_URL,
                ASSETS_PREFIX + 'img/icon/dls-student-pwa-192.png'
            ]))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys
                .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
                .map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    const url = new URL(request.url);

    if (request.method !== 'GET' || url.origin !== self.location.origin) return;
    if (url.pathname.startsWith(SCOPE_PATH + 'api/') || url.pathname.startsWith('/api/') || url.pathname === SW_URL) return;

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
