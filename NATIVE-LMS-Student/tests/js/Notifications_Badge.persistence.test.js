/** @jest-environment jsdom */
describe('DX_LMS_M_Notifications_Badge cross-page & refresh persistence', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.useFakeTimers();
    sessionStorage.clear();
    localStorage.clear();
    document.head.innerHTML = '<meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1">';
    document.body.innerHTML = '<a href="?route=/student/notifikasi"><span data-notification-count hidden>0</span></a>';
    document.body.style.overflow = '';
  });

  afterEach(() => {
    jest.useRealTimers();
    document.body.style.overflow = '';
  });

  test('keeps unclosed popup modal and remaining-duration toast for 5s and never re-shows the same ID', async () => {
    const DIALOG_SELECTOR = '[role="dialog"]';
    const latestQueue = [
      { notification_id: 501, title: 'Pengumuman Penting', message: 'Isi pesan', category: 'announcement', priority: 'important', show_popup: 1, is_read: 0, created_at: new Date().toISOString() },
      { notification_id: 502, title: 'Info Kelas', message: 'Materi baru', category: 'course', priority: 'normal', show_popup: 0, is_read: 0, created_at: new Date().toISOString() }
    ];
    let qIdx = -1;

    window.dlsFetch = jest.fn(async (url) => {
      if (String(url).includes('/unread-count')) return { ok: true, json: async () => ({ unreadCount: 2 }) };
      if (String(url).includes('/read')) return { ok: true, json: async () => ({ ok: true }) };
      const item = qIdx >= 0 ? latestQueue[qIdx] : null;
      return { ok: true, json: async () => ({ notifications: item ? [item] : [] }) };
    });

    const listeners = {};
    window.EventSource = class MockES {
      addEventListener(name, fn) { listeners[name] = fn; }
      close() {}
    };

    const flush = async () => {
      for (let i = 0; i < 6; i += 1) await Promise.resolve();
    };

    // Page 1: Receive popup 501 and non-popup toast 502
    require('../../public/assets/js/notifications/DX_LMS_M_Notifications_Badge.js');
    await flush();

    qIdx = 0;
    await listeners.ready?.();
    await flush();
    expect(document.querySelector(DIALOG_SELECTOR)).toBeTruthy();

    qIdx = 1;
    listeners.notification?.({ data: JSON.stringify({ type: 'notification_created' }) });
    await flush();
    expect(document.querySelector('[role="status"]')).toBeTruthy();

    // Advance 3 seconds of the 5s notification duration, then navigate to Page 2 (DOM wiped, sessionStorage kept)
    jest.advanceTimersByTime(3000);
    jest.resetModules();
    document.body.innerHTML = '<a href="?route=/student/notifikasi"><span data-notification-count hidden>0</span></a>';
    qIdx = -1;
    listeners.ready = null;
    listeners.notification = null;

    require('../../public/assets/js/notifications/DX_LMS_M_Notifications_Badge.js');
    await flush();

    // Both unclosed popup modal and toast must restore immediately without waiting for SSE
    expect(document.querySelector(DIALOG_SELECTOR)).toBeTruthy();
    expect(document.querySelector('[role="status"]')).toBeTruthy();

    // Advance remaining 2.1s -> both toast and popup modal auto-close after 5 seconds total
    jest.advanceTimersByTime(2100);
    expect(document.querySelector('[role="status"]')).toBeNull();
    expect(document.querySelector(DIALOG_SELECTOR)).toBeNull();

    // Even in a fresh tab (sessionStorage wiped) where SSE ready sees unread 501, localStorage prevents repeat popup
    sessionStorage.clear();
    jest.resetModules();
    document.body.innerHTML = '<a href="?route=/student/notifikasi"><span data-notification-count hidden>0</span></a>';
    qIdx = 0;
    require('../../public/assets/js/notifications/DX_LMS_M_Notifications_Badge.js');
    await flush();
    await listeners.ready?.();
    await flush();
    expect(document.querySelector(DIALOG_SELECTOR)).toBeNull();
    expect(document.querySelector('[role="status"]')).toBeNull();
  });
});

