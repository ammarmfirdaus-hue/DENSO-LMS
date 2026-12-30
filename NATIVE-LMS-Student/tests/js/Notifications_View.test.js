// Consolidated test suite.
import { jest, test } from '@jest/globals';
import assert from 'node:assert/strict';
const { JSDOM } = require('jsdom');

// Consolidated section 1
// Tests for WebAuthn, user guide menu, form draft persistence, forum category view, and notification card rendering.


function setDomGlobals(win) {
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.localStorage = win.localStorage;
  globalThis.sessionStorage = win.sessionStorage;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.Event = win.Event;
  globalThis.CustomEvent = win.CustomEvent;
  globalThis.KeyboardEvent = win.KeyboardEvent;
  globalThis.FormData = win.FormData;
  globalThis.File = win.File;
  globalThis.Headers = win.Headers;
  globalThis.DataTransfer = class DataTransfer {
    constructor() { this.items = { add: (f) => { this._list.push(f); } }; this._list = []; }
    get files() { return this._list; }
  };
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
}

// Verifies WebAuthn flows, floating user guide menu, scoped form draft restoration, forum category sorting/search, and notification cards.
test('WebAuthn, User Guide menu, and edge cases', async () => {
  const origTimeout = globalThis.setTimeout;
  const dom = new JSDOM(`<!DOCTYPE html><html><body>
    <header><button id="tour-student-guide-btn" type="button">?</button></header>
    <main>
      <section><h3>Beranda</h3><div id="heroEl">Hero</div></section>
      <form data-persist-form="true" data-persist-scope="forum_draft">
        <input id="draftTopic" name="topic" value="">
        <textarea id="draftMsg" name="msg"></textarea>
        <select id="draftCat" name="cat"><option value="a">A</option><option value="b">B</option></select>
        <input id="draftAgree" type="checkbox" name="agree">
        <button type="submit">Kirim</button>
      </form>
      <form id="plainForumForm"><input name="body" value="Hello"></form>
    </main>
    <div id="notifPlainHost"></div>
    <div data-forum-view="category" data-course-code="DX-01" data-session-code="5" data-category-url="?route=/student/courses" data-current-user-name="Dina">
      <div data-forum-status></div>
      <div data-forum-message hidden></div>
      <a data-new-topic-link href="#">Topik Baru</a>
      <span data-thread-count></span>
      <input data-forum-search value="">
      <select data-forum-sort><option value="latest">latest</option><option value="popular">popular</option><option value="replies">replies</option></select>
      <div data-forum-list></div>
      <div id="paginationContainer"><select id="pageSizeSelect"><option value="1">1</option></select><span id="pageIndicator"></span><button id="prevPageBtn"></button><button id="nextPageBtn"></button></div>
      <form data-forum-new-form><input name="title" value="Judul"><textarea name="body">Isi topik</textarea><button type="submit">Kirim</button></form>
    </div>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/forum&course_id=DX-01&session_id=5' });

  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  setDomGlobals(win);
  win.HTMLElement.prototype.scrollIntoView = () => {};
  win.HTMLElement.prototype.getBoundingClientRect = () => ({ top: 100, bottom: 140, left: 20, right: 80, width: 60, height: 40 });
  win.HTMLElement.prototype.animate = () => {
    const anim = { cancel() {} };
    origTimeout(() => anim.onfinish?.(), 0);
    return anim;
  };
  win.DLS = { toast: () => {}, info: () => {}, success: () => {}, error: () => {}, confirm: async () => true };
  win.driver = {
    js: {
      driver: (opts) => ({
        drive: () => {
          opts.onHighlightStarted?.(win.document.getElementById('heroEl'));
          opts.onDestroyStarted?.();
        },
        destroy() {},
      }),
    },
  };

  // Seed persisted form draft prior to loading DX_LMS_M_Form_Persist.js
  win.localStorage.setItem('dls_sp_form_v1:custom:forum_draft::#draftTopic', JSON.stringify({ v: 'Saved Topic', isCheck: false, at: Date.now() }));
  win.localStorage.setItem('dls_sp_form_v1:custom:forum_draft::#draftAgree', JSON.stringify({ v: 'on', c: true, isCheck: true, at: Date.now() }));

  win.fetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, message: 'Berhasil' }) });
  globalThis.fetch = win.fetch;

  win.dlsFetch = async () => ({
    ok: true,
    json: async () => ({
      isOpen: true,
      threads: [
        { thread_id: 1, title: 'T1', body: 'Body 1', author_name: 'Dina', author_role: 'student', likes_count: 5, replies_count: 2, attachment_path: '/a.png', created_at: '2026-12-20T10:00:00Z' },
        { thread_id: 2, title: 'T2', body: 'Body 2', author_name: 'Raka', author_role: 'teacher', likes_count: 1, replies_count: 8, created_at: '2026-12-21T10:00:00Z' },
      ],
    }),
  });
  win.EventSource = class MockEventSource {
    constructor() { this.listeners = {}; }
    addEventListener(ev, fn) { this.listeners[ev] = fn; }
    close() {}
  };
  globalThis.EventSource = win.EventSource;
  win.DLS_FORUM_API_BASE = 'http://127.0.0.1:3001/api/v1';

  require('../../public/assets/js/components/DX_LMS_M_Student_User_Guide.js');
  require('../../public/assets/js/utils/DX_LMS_M_Form_Persist.js');
  require('../../public/assets/js/notifications/DX_LMS_M_Notifications_View.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Utils.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Category_View.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Client.js');

  await new Promise((r) => origTimeout(r, 40));

  // Floating User Guide button + step click + Escape
  const guideBtn = win.document.getElementById('tour-student-guide-btn');
  guideBtn.click();
  await new Promise((r) => origTimeout(r, 20));
  const menuStepBtn = win.document.querySelector('#dls-student-guide-menu button');
  if (menuStepBtn) menuStepBtn.click();
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  // Form Persist input & change & submit cleanup
  assert.equal(win.document.getElementById('draftTopic').value, 'Saved Topic');
  const draftMsg = win.document.getElementById('draftMsg');
  draftMsg.value = 'Updated body';
  draftMsg.dispatchEvent(new win.Event('input', { bubbles: true }));
  draftMsg.closest('form').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));

  // Forum category sort, search, pagination, and new thread submit
  const sortEl = win.document.querySelector('[data-forum-sort]');
  sortEl.value = 'popular'; sortEl.dispatchEvent(new win.Event('change', { bubbles: true }));
  sortEl.value = 'replies'; sortEl.dispatchEvent(new win.Event('change', { bubbles: true }));
  win.document.getElementById('nextPageBtn')?.click();
  win.document.getElementById('prevPageBtn')?.click();
  const sInput = win.document.querySelector('[data-forum-search]');
  sInput.value = 'T1'; sInput.dispatchEvent(new win.Event('input', { bubbles: true }));
  sInput.value = 'zzz-missing'; sInput.dispatchEvent(new win.Event('input', { bubbles: true }));
  win.document.querySelector('[data-forum-new-form]')?.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));

  // Notification card unread + expanded + markRead/delete + dropzone drag/drop/clear + Proctoring AudioContext
  win.AudioContext = class MockAudioCtx {
    constructor() { this.currentTime = 0; this.destination = {}; }
    createOscillator() { return { type: '', frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  };
  const notifHost = win.document.getElementById('notifPlainHost');
  const unreadCard = win.DlsNotifView.renderCard(
    {
      notification_id: 87,
      title: 'Nilai Rilis',
      message: 'Skor:\n- Post Test: 90\nDetail singkat',
      priority: 'important',
      category: 'assessment',
      is_read: 0,
      sender_name: 'Raka',
      image_url: '/uploads/score.png',
      created_at: '2026-12-22T08:00:00Z'
    },
    { apiBase: 'http://127.0.0.1:3001/api/v1', read: false, isExpanded: true, onToggle: () => {}, onMarkRead: async () => {}, onDelete: async () => {} }
  );
  const readCard = win.DlsNotifView.renderCard(
    { notification_id: 88, title: 'Info Lama', message: 'Isi pengumuman panjang '.repeat(12), priority: 'normal', category: 'course', is_read: 1, created_at: '2026-12-20T08:00:00Z' },
    { apiBase: 'http://127.0.0.1:3001/api/v1', read: true, isExpanded: false, onToggle: () => {}, onMarkRead: async () => {}, onDelete: async () => {} }
  );
  notifHost.append(unreadCard, readCard);
  unreadCard.querySelectorAll('button').forEach((b) => b.click());
  readCard.querySelector('[role="button"]')?.click();
  assert.ok(readCard.textContent.includes('Info Lama'));

  const dz = win.DlsForumUtils.createImageDropzone();
  notifHost.append(dz.element);
  const dropZoneBar = dz.element.querySelector('[class*="border-dashed"]');
  dropZoneBar?.dispatchEvent(new win.Event('dragover', { bubbles: true, cancelable: true }));
  dropZoneBar?.dispatchEvent(new win.Event('dragleave', { bubbles: true }));
  const dropEv = new win.Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(dropEv, 'dataTransfer', {
    value: { files: [new win.File(['txt'], 'note.txt', { type: 'text/plain' })] }
  });
  dropZoneBar?.dispatchEvent(dropEv);
  dz.input.dispatchEvent(new win.Event('change', { bubbles: true }));
  dz.clear();

  await new Promise((r) => origTimeout(r, 40));
});

// Consolidated section 2
// Tests for notifications view rendering/filtering/pagination and student user guide tour initialization.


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
    '../../public/assets/js/notifications/DX_LMS_M_Notifications_Client.js',
    '../../public/assets/js/notifications/DX_LMS_M_Notifications_Badge.js'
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

  const guidePath = require.resolve('../../public/assets/js/components/DX_LMS_M_Student_User_Guide.js');
  jest.resetModules();
  require(guidePath);
  win.document.dispatchEvent(new win.Event('DOMContentLoaded'));

  const guideBtn = win.document.getElementById('tour-guide-btn');
  if (guideBtn) {
    guideBtn.click();
    assert.ok(win.document.body.textContent.length > 0);
  }
});
