// Registers the PWA service worker on HTTPS or localhost origins, skipping HTTP LAN origins.
export function registerPwaServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  if (!window.isSecureContext && !isLocalHost) return;

  const base = import.meta.env.BASE_URL || '/';
  navigator.serviceWorker.register(`${base}sw.js`, { scope: base, updateViaCache: 'none' }).catch((error) => {
    console.debug('PWA service worker tidak aktif pada origin ini.', error);
  });
}
