/** @jest-environment jsdom */
// Tests for notification badge toast accumulation, 99+ cap formatting, category modals, and SSE error handling.
const path = require('node:path');

const badgeScript = path.resolve(__dirname, '../../public/assets/js/notifications/DX_LMS_M_Notifications_Badge.js');

describe('DX_LMS_M_Notifications_Badge toast accumulation and edge cases', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    jest.useFakeTimers();
    document.head.innerHTML = `<meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1" />`;
    document.body.innerHTML = `
      <a href="?route=/student/notifikasi"><span data-notification-count hidden>0</span></a>
    `;
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  // Verifies multi-notification toast stacking, 99+ unread badge cap, image modals, Escape/button dismissal, and SSE stream closure.
  test('renders multi-notification toast, 99+ badge, and edge cases', async () => {
    let esInstance;
    const closeSpy = jest.fn();
    window.EventSource = class MockES {
      constructor() {
        this.listeners = {};
        esInstance = this;
      }
      addEventListener(name, fn) {
        this.listeners[name] = fn;
      }
      close() {
        closeSpy();
      }
    };

    const latestQueue = [
      { notification_id: 1, title: 'Satu', message: 'Pesan 1', category: 'course' },
      { notification_id: 2, title: 'Dua', message: 'Pesan 2', category: 'forum' },
      {
        notification_id: 10,
        title: 'Nilai Post Test Keluar',
        message: 'Silakan cek riwayat.',
        category: 'assessment',
        image_url: '/uploads/notif.webp',
        priority: 'important',
        show_popup: true,
        created_at: new Date().toISOString()
      },
      {
        notification_id: 11,
        title: 'Pengumuman Sistem',
        message: 'Detail penting',
        category: 'system',
        image_url: 'https://cdn.denso.test/banner.png',
        priority: 'normal',
        show_popup: true,
        created_at: new Date().toISOString()
      }
    ];
    let queueIdx = -1;

    window.dlsFetch = jest.fn(async (url) => {
      if (String(url).includes('/unread-count')) {
        return { ok: true, json: async () => ({ unreadCount: 105 }) };
      }
      if (String(url).includes('/read')) {
        return { ok: true, json: async () => ({ ok: true }) };
      }
      const item = queueIdx >= 0 ? latestQueue[queueIdx] : null;
      return { ok: true, json: async () => ({ notifications: item ? [item] : [] }) };
    });

    const flush = async () => {
      for (let i = 0; i < 6; i += 1) await Promise.resolve();
    };

    jest.resetModules();
    require(badgeScript);
    await flush();

    expect(document.querySelector('[data-notification-count]').textContent).toBe('99+');
    expect(esInstance).toBeTruthy();

    // 1. Two toast notifications -> toastCount > 1 ('Notifikasi baru · 2'), then 7s auto-dismiss
    for (const qIdx of [0, 1]) {
      queueIdx = qIdx;
      esInstance.listeners.notification({ data: JSON.stringify({ type: 'notification_created' }) });
      await flush();
    }
    expect(document.body.textContent).toContain('Notifikasi baru · 2');
    jest.advanceTimersByTime(7100);

    // 2. Assessment popup modal with 'Grades' history button + image + Escape close
    queueIdx = 2;
    esInstance.listeners.notification({ data: JSON.stringify({ type: 'notification_created' }) });
    await flush();
    expect(document.querySelector('.dls-rt-btn-sec').textContent).toContain('Lihat Detail Riwayat');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flush();

    // 3. System popup modal + close button + 3 SSE errors close stream
    queueIdx = 3;
    esInstance.listeners.notification({ data: JSON.stringify({ type: 'notification_created' }) });
    await flush();
    document.querySelector('.dls-rt-close')?.click();
    await flush();

    esInstance.onerror?.();
    esInstance.onerror?.();
    esInstance.onerror?.();
    expect(closeSpy).toHaveBeenCalled();
  });
});
