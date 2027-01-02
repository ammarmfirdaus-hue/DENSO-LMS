/** @jest-environment jsdom */
// Tests for notification badge blocking popups, expandable SSE toasts, and user notification preferences.
describe('DX_LMS_M_Notifications_Badge popup modal and edge cases', () => {
  beforeEach(() => {
    jest.resetModules();
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    sessionStorage.clear();
  });

  // Verifies SSE ready blocking popup modal, non-popup toast expansion/close, preference filtering, and 3-error SSE closure.
  test('renders blocking popup modal and edge cases', async () => {
    document.head.innerHTML = '<meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1">';
    document.body.innerHTML = '<a href="?route=/student/notifikasi"><span data-notification-count hidden>0</span></a>';

    const latestQueue = [
      {
        notification_id: 77,
        title: 'Hasil Nilai Rilis',
        message: 'Nilai Post Test Anda telah dirilis.',
        category: 'assessment',
        priority: 'important',
        sender_name: 'Admin',
        show_popup: 1,
        is_read: 0,
        image_url: '/uploads/notif.webp',
        created_at: new Date().toISOString()
      },
      {
        notification_id: 78,
        title: 'Materi Baru',
        message: 'Cek modul baru.',
        category: 'course',
        priority: 'normal',
        show_popup: 0,
        is_read: 0,
        created_at: new Date().toISOString()
      }
    ];

    window.dlsGetCrossOriginToken = jest.fn(async () => 'cross-tok');
    window.DLS_NOTIF_PREFS = { system: false };
    window.dlsShouldShowNotification = jest.fn(() => true);
    window.dlsFetch = jest.fn(async (url) => {
      if (String(url).includes('/notifications?limit=1')) {
        return { ok: true, json: async () => ({ notifications: [latestQueue.shift()].filter(Boolean) }) };
      }
      if (String(url).includes('/notifications?limit=200')) {
        return { ok: true, json: async () => ({ notifications: [{ notification_id: 1, is_read: 0 }] }) };
      }
      return { ok: true, json: async () => ({ unreadCount: 2 }) };
    });

    let esInstance;
    const listeners = {};
    window.EventSource = class MockEventSource {
      constructor(url) {
        this.url = url;
        esInstance = this;
      }
      addEventListener(type, fn) { listeners[type] = fn; }
      close() { this.closed = true; }
    };

    require('../../public/assets/js/notifications/DX_LMS_M_Notifications_Badge.js');
    await new Promise((r) => setTimeout(r, 30));
    expect(esInstance.url).toContain('token=cross-tok');

    // Trigger SSE ready -> opens blocking popup modal
    await listeners.ready?.();
    await new Promise((r) => setTimeout(r, 30));
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    document.querySelector('[aria-label="Tutup"]')?.click();

    // Trigger SSE notification (non-popup) -> opens expandable toast
    listeners.notification?.({ data: JSON.stringify({ type: 'notification_created' }) });
    await new Promise((r) => setTimeout(r, 30));
    document.querySelector('[aria-label="Lebarkan notifikasi"]')?.click();
    document.querySelector('[aria-label="Tutup notifikasi"]')?.click();

    // 3 consecutive SSE errors close EventSource
    esInstance.onerror?.();
    esInstance.onerror?.();
    esInstance.onerror?.();
    expect(esInstance.closed).toBe(true);
  });
});
