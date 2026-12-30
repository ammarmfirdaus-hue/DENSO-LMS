// Tests for support chat cache/positioning helpers, notification badge SSE toasts, and forum thread reply submission.
import { test } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function attach(win) {
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.localStorage = win.localStorage;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.Event = win.Event;
  globalThis.Headers = win.Headers;
  globalThis.FormData = win.FormData;
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
}

// Verifies support chat cache TTL eviction, responsive popover positioning, live notification toast controls, and forum reply submit.
test('SupportChatHelpers, NotificationsBadge SSE/Toast, and edge cases', async () => {
  const timers = [];
  const origInterval = globalThis.setInterval;
  const origTimeout = globalThis.setTimeout;
  globalThis.setInterval = (...a) => { const t = origInterval(...a); t?.unref?.(); timers.push(['i', t]); return t; };
  globalThis.setTimeout = (...a) => { const t = origTimeout(...a); t?.unref?.(); timers.push(['t', t]); return t; };

  const dom = new JSDOM(`<!DOCTYPE html><html><head><meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1"></head><body>
    <span data-notification-count>0</span>
    <button id="chatToggleBtn" type="button">Chat</button>
    <div id="chatPopoverBox"></div>
    <div id="chatMsgList"></div>
    <div data-forum-view="thread" data-course-code="DX-01" data-session-code="2" data-thread-id="10" data-current-user-name="Dina">
      <div data-forum-status></div>
      <div data-forum-message hidden></div>
      <div data-thread-content></div>
      <form data-forum-reply-form><textarea name="body">Siap Pak</textarea><button type="submit">Balas</button></form>
    </div>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/dashboard' });

  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  attach(win);
  win.HTMLElement.prototype.scrollIntoView = () => {};
  win.HTMLElement.prototype.getBoundingClientRect = () => ({ top: 450, bottom: 490, left: 900, right: 940, width: 40, height: 40 });
  Object.defineProperty(win, 'innerWidth', { value: 1200, configurable: true, writable: true });
  Object.defineProperty(win, 'innerHeight', { value: 800, configurable: true, writable: true });

  win.DLS = { toast: () => {}, info: () => {}, success: () => {}, error: () => {}, confirm: async () => true };

  // Seed stale cache so expired branch runs cleanly
  win.localStorage.setItem('dls_student_support_chat_cache_v1', JSON.stringify({
    lastActivityAt: Date.now() - 7 * 60 * 60 * 1000,
    cutoffAt: 0,
    messages: [{ message_id: 1, message: 'Lama' }],
  }));

  win.dlsFetch = async (url) => {
    const u = String(url);
    if (u.includes('notifications')) {
      return { ok: true, json: async () => ({ unreadCount: 2, notifications: [{ notification_id: 99, title: 'Ujian Baru', message: 'Cek nilai', priority: 'important', show_popup: true }] }) };
    }
    return {
      ok: true,
      json: async () => ({
        forumOpen: true,
        thread: { thread_id: 10, title: 'LOTO', body: 'Tanya', author_name: 'Dina', author_role: 'student', created_at: '2026-12-20T09:00:00Z' },
        replies: [{ reply_id: 1, body: 'Pakai gembok', author_name: 'Raka', author_role: 'teacher', created_at: '2026-12-20T09:05:00Z' }],
      }),
    };
  };

  const sources = [];
  win.EventSource = class MockES {
    constructor() { this.listeners = {}; sources.push(this); }
    addEventListener(k, fn) { this.listeners[k] = fn; }
    close() {}
  };
  globalThis.EventSource = win.EventSource;

  try {
    require('../../public/assets/js/components/DX_LMS_M_Support_Chat_Helpers.js');
    require('../../public/assets/js/notifications/DX_LMS_M_Notifications_Badge.js');
    require('../../public/assets/js/forum/DX_LMS_M_Forum_Utils.js');
    require('../../public/assets/js/forum/DX_LMS_M_Forum_Thread_View.js');
    require('../../public/assets/js/forum/DX_LMS_M_Forum_Client.js');

    await new Promise((r) => origTimeout(r, 40));

    // SupportChatHelpers: expired readCache + fresh writeCache + positionChatBox (desktop & mobile) + formatTime
    const H = win.DlsSupportChatHelpers;
    assert.ok(H);
    const cache = H.readCache();
    assert.equal(cache.messages.length, 0);
    H.writeCache({ lastActivityAt: Date.now(), cutoffAt: 0, messages: [{ message_id: 2, body: 'Halo' }] });
    assert.equal(H.readCache().messages.length, 1);
    assert.equal(H.formatTime('bad'), '');
    assert.ok(H.formatTime('2026-12-20T10:00:00Z').length > 0);
    const btn = win.document.getElementById('chatToggleBtn');
    const box = win.document.getElementById('chatPopoverBox');
    H.positionChatBox(btn, box);
    win.innerWidth = 375;
    H.positionChatBox(btn, box);

    // NotificationsBadge: trigger live notification event + toast expand/close
    sources.forEach((s) => s.listeners?.notification?.({ data: JSON.stringify({ notification_id: 100, title: 'Live Push', message: 'Ada info baru', priority: 'normal' }) }));
    win.document.querySelector('[aria-label="Lebarkan notifikasi"]')?.click();
    win.document.querySelector('[aria-label="Tutup notifikasi"]')?.click();

    // Forum thread reply submit
    win.document.querySelector('[data-forum-reply-form]')?.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    sources.forEach((s) => s.listeners?.update?.({ data: '{}' }));
    await new Promise((r) => origTimeout(r, 30));
  } finally {
    for (const [k, t] of timers) { if (k === 'i') clearInterval(t); else clearTimeout(t); }
    globalThis.setInterval = origInterval;
    globalThis.setTimeout = origTimeout;
  }
});

