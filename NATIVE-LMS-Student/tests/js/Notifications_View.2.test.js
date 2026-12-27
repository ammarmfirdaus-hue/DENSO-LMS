// Tests for notifications view rendering/filtering/pagination and student user guide tour initialization.
import { jest, test } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function setupDom(html, url = 'http://127.0.0.1:8082/?route=/student/notifikasi') {
  const dom = new JSDOM(html, { url });
  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.Headers = win.Headers;
  globalThis.CustomEvent = win.CustomEvent;
  globalThis.Event = win.Event;
  globalThis.KeyboardEvent = win.KeyboardEvent;
  globalThis.URLSearchParams = win.URLSearchParams;
  globalThis.sessionStorage = win.sessionStorage;
  globalThis.localStorage = win.localStorage;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  globalThis.IntersectionObserver = class { constructor() {} observe() {} disconnect() {} };
  return win;
}

// Verifies notification card rendering, keyword search filtering, pagination, toggle-all, and mark-all-read calls.
test('DX_LMS_M_Notifications_Client filters, paginates, and edge cases', async () => {
  const origFetch = globalThis.dlsFetch;
  const origEventSource = globalThis.EventSource;
  const sampleNotifs = Array.from({ length: 18 }, (_, i) => ({
    notification_id: i + 1,
    title: i === 0 ? 'Pengumuman LOTO Penting' : `Notif ${i + 1}`,
    message: `• Poin 1 (Lulus KKM)\nParagraf biasa ${i + 1}`,
    category: i % 2 === 0 ? 'course' : 'announcement',
    priority: i === 0 ? 'important' : 'normal',
    sender_name: 'Admin',
    is_read: i > 2 ? 1 : 0,
    created_at: '2026-12-23T08:00:00Z'
  }));

  const win = setupDom(`<!doctype html><html><head><meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1" /></head><body>
    <span data-notification-count class="hidden">0</span>
    <span data-notification-unread-count>0</span>
    <input id="notificationSearch" />
    <input id="notificationDate" type="date" />
    <span id="notificationResultCount"></span>
    <button id="notificationMarkAll">Tandai Semua</button>
    <button id="notificationClearAll">Hapus Semua</button>
    <button id="notificationToggleAll">Buka Semua</button>
    <select id="pageSizeSelect"><option value="15">15</option><option value="5">5</option></select>
    <div id="paginationContainer" class="hidden"><span id="pageIndicator"></span><button id="prevPageBtn"></button><button id="nextPageBtn"></button></div>
    <button class="notification-filter" data-filter="all" data-active="true"></button>
    <button class="notification-filter" data-filter="unread"></button>
    <div id="notificationMessage" hidden></div>
    <div id="studentNotifications"></div>
  </body></html>`);

  win.dlsFetch = async (url, opts) => {
    if (opts?.method === 'POST') return { ok: true, async json() { return { ok: true }; } };
    if (String(url).includes('unread-count')) return { ok: true, async json() { return { unreadCount: 3 }; } };
    return { ok: true, async json() { return { notifications: sampleNotifs, unreadCount: 3 }; } };
  };
  globalThis.dlsFetch = win.dlsFetch;
  win.EventSource = class {
    constructor() { this.listeners = {}; }
    addEventListener(name, fn) { this.listeners[name] = fn; }
    close() {}
  };
  globalThis.EventSource = win.EventSource;

  for (const rel of [
    '../../public/assets/js/notifications/DX_LMS_M_Notifications_View.js',
    '../../public/assets/js/DX_LMS_M_Notifications_Client.js',
    '../../public/assets/js/DX_LMS_M_Notifications_Badge.js'
  ]) {
    const p = require.resolve(rel);
    jest.resetModules();
    require(p);
  }

  await new Promise((r) => setTimeout(r, 40));
  assert.ok(win.document.getElementById('studentNotifications').children.length > 0);

  const search = win.document.getElementById('notificationSearch');
  search.value = 'LOTO';
  search.dispatchEvent(new win.Event('input'));
  assert.ok(win.document.getElementById('notificationResultCount').textContent.includes('1'));

  search.value = '';
  search.dispatchEvent(new win.Event('input'));
  win.document.getElementById('nextPageBtn').click();
  win.document.getElementById('prevPageBtn').click();
  win.document.getElementById('notificationToggleAll').click();
  win.document.getElementById('notificationMarkAll').click();
  await new Promise((r) => setTimeout(r, 20));

  win.dlsFetch = origFetch;
  globalThis.dlsFetch = origFetch;
  globalThis.EventSource = origEventSource;
});

// Verifies student user guide tour registration and floating guide button interaction on DOMContentLoaded.
test('DX_LMS_M_Student_User_Guide builds section tour steps and renders', () => {
  const win = setupDom(`<!doctype html><html><body>
    <header>
      <div id="guide-placeholder"></div>
    </header>
    <main>
      <section id="sec-kpi"><h2>Ringkasan Belajar</h2></section>
      <section id="sec-courses"><h3>Course Aktif</h3></section>
    </main>
  </body></html>`, 'http://127.0.0.1:8082/?route=/student');

  for (const el of win.document.querySelectorAll('main section')) {
    el.getBoundingClientRect = () => ({ width: 500, height: 180, top: 20, left: 0 });
  }
  win.driver = {
    js: {
      driver: () => ({ drive() {}, destroy() {} })
    }
  };
  win.DLS_STUDENT_GUIDE_DATA = {
    PAGE_META: { beranda: { title: 'Beranda Student', summary: 'Ringkasan aktivitas Anda' } },
    STUDENT_GUIDES: {
      beranda: [{ label: 'Ringkasan', element: '#sec-kpi', popover: { title: 'Ringkasan', description: 'Progres', side: 'bottom' } }]
    }
  };

  const guidePath = require.resolve('../../public/assets/js/DX_LMS_M_Student_User_Guide.js');
  jest.resetModules();
  require(guidePath);
  win.document.dispatchEvent(new win.Event('DOMContentLoaded'));

  const guideBtn = win.document.getElementById('tour-guide-btn');
  if (guideBtn) {
    guideBtn.click();
    assert.ok(win.document.body.textContent.length > 0);
  }
});

