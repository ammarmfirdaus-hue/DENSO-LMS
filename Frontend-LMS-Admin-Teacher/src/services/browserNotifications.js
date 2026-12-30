// Browser OS Notification & Web Push (VAPID) helper using ServiceWorkerRegistration.

const PERMISSION_PROMPT_KEY = 'dls_browser_notif_asked_v1';

export function isBrowserNotificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserNotificationPermission() {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestBrowserNotificationPermission() {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    localStorage.setItem(PERMISSION_PROMPT_KEY, '1');
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function hasAskedBrowserNotificationPermission() {
  try {
    return localStorage.getItem(PERMISSION_PROMPT_KEY) === '1';
  } catch {
    return false;
  }
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replaceAll('-', '+').replaceAll('_', '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.codePointAt(i);
  }
  return outputArray;
}

// Subscribes the active Service Worker to Web Push (VAPID) so notifications arrive even when Chrome is closed.
export async function ensureWebPushSubscription(apiClient) {
  if (!isBrowserNotificationSupported() || Notification.permission !== 'granted') return false;
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false;

  try {
    const keyRes = await apiClient('/notifications/push/vapid-public-key');
    if (!keyRes?.enabled || !keyRes?.publicKey) return false;

    const base = import.meta.env?.BASE_URL || '/';
    const reg = (await navigator.serviceWorker.getRegistration(base)) || (await navigator.serviceWorker.ready);
    if (!reg?.pushManager) return false;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyRes.publicKey),
      });
    }

    const json = sub.toJSON();
    await apiClient('/notifications/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys?.p256dh || '',
          auth: json.keys?.auth || '',
        },
      }),
    });
    return true;
  } catch {
    return false;
  }
}

// Displays a native OS/browser notification using the active Service Worker when available.
export async function showBrowserNotification({
  title,
  body,
  tag,
  url = '/notifications',
  icon,
  requireInteraction = false,
}) {
  if (!isBrowserNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const base = import.meta.env?.BASE_URL || '/';
  const resolvedIcon = icon || `${base}assets/img/icon/dls-admin-teacher-192.png`;
  const options = {
    body: String(body || ''),
    icon: resolvedIcon,
    badge: resolvedIcon,
    tag: tag ? String(tag) : undefined,
    renotify: Boolean(tag),
    requireInteraction: Boolean(requireInteraction),
    data: { url },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration(base);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(String(title || 'DENSO LMS'), options);
        return true;
      }
    }
    const notif = new Notification(String(title || 'DENSO LMS'), options);
    notif.onclick = () => {
      window.focus();
      if (url) window.location.assign(url);
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}
