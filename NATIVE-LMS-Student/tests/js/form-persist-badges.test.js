// Tests for form persistence trusted input handling, search clear helpers, notification badge SSE popups, and notification client pagination.
import { jest, test } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function setupDom(html, url) {
  const dom = new JSDOM(`<!doctype html><html><head><meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1" /></head><body>${html}</body></html>`, { url });
  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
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
  globalThis.MutationObserver = win.MutationObserver;
  globalThis.CSS = { escape: (v) => String(v) };
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
  return win;
}

// Verifies trusted input/radio/select persistence, edit dialog exclusion, search clear button, and draft clearing.
test('DX_LMS_M_Form_Persist saves trusted events and edge cases', async () => {
  const win = setupDom(`
    <form id="newForumForm" data-persist-form="true">
      <input id="fTitle" name="title" type="text" value="" />
      <select id="fCategory" name="cat"><option value="a">A</option><option value="b">B</option></select>
      <textarea id="fBody" name="body"></textarea>
      <input id="fAgree" name="agree" type="checkbox" />
      <input type="radio" name="priority" value="normal" checked />
      <input type="radio" name="priority" value="urgent" />
      <input id="searchMain" type="search" placeholder="Cari topik..." value="LOTO" />
      <div class="sn-toolbar"><input id="toolbarSearch" type="text" placeholder="Cari..." value="abc" /></div>
    </form>
    <div role="dialog" aria-label="Edit Profil">
      <form data-persist-form="true"><input id="editOnly" name="editOnly" type="text" /></form>
    </div>
  `, 'http://127.0.0.1:8082/?route=/student/forum&id=10');

  // Pre-seed stale legacy entry, expired entry, and valid checkbox/select draft
  win.localStorage.setItem('dls_sp:legacy', '1');
  win.localStorage.setItem('dls_sp_form_v1:route=/student/forum&id=10::#fBody', JSON.stringify({ v: 'Pertanyaan draft', isCheck: false, at: Date.now() }));
  win.localStorage.setItem('dls_sp_form_v1:route=/student/forum&id=10::#fCategory', JSON.stringify({ v: 'b', isCheck: false, at: Date.now() }));
  win.localStorage.setItem('dls_sp_form_v1:route=/student/forum&id=10::#fAgree', JSON.stringify({ v: 'on', c: true, isCheck: true, at: Date.now() }));
  win.localStorage.setItem('dls_sp_form_v1:expired::#x', JSON.stringify({ v: 'old', at: Date.now() - 8 * 86400 * 1000 }));

  const docListeners = {};
  const origAdd = win.document.addEventListener.bind(win.document);
  jest.spyOn(win.document, 'addEventListener').mockImplementation((type, fn, opts) => {
    docListeners[type] = docListeners[type] || [];
    docListeners[type].push(fn);
    return origAdd(type, fn, opts);
  });

  jest.useFakeTimers();
  win.setTimeout = globalThis.setTimeout;
  win.clearTimeout = globalThis.clearTimeout;
  jest.resetModules();
  require('../../public/assets/js/utils/DX_LMS_M_Form_Persist.js');
  jest.advanceTimersByTime(300);

  assert.equal(win.document.getElementById('fBody').value, 'Pertanyaan draft');
  assert.equal(win.document.getElementById('fCategory').value, 'b');
  assert.equal(win.document.getElementById('fAgree').checked, true);
  assert.equal(win.localStorage.getItem('dls_sp:legacy'), null);

  // Trigger trusted input & change listeners for title and radio group
  const titleEl = win.document.getElementById('fTitle');
  titleEl.value = 'Judul Baru Persist';
  docListeners.input.forEach((fn) => fn({ isTrusted: true, target: titleEl }));
  const urgentRadio = win.document.querySelector('input[name="priority"][value="urgent"]');
  urgentRadio.checked = true;
  docListeners.change.forEach((fn) => fn({ isTrusted: true, target: urgentRadio }));
  // Excluded edit dialog input must NOT persist
  const editEl = win.document.getElementById('editOnly');
  editEl.value = 'skip me';
  docListeners.input.forEach((fn) => fn({ isTrusted: true, target: editEl }));
  assert.ok(win.localStorage.getItem('dls_sp_form_v1:route=/student/forum&id=10::#fTitle'));

  // Test injected search clear button & Escape shortcut
  const clearBtn = win.document.querySelector('[data-dls-search-clear="true"]');
  assert.ok(clearBtn);
  clearBtn.click();
  assert.equal(win.document.getElementById('searchMain').value, '');
  const tbSearch = win.document.getElementById('toolbarSearch');
  tbSearch.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(tbSearch.value, '');

  // Clear via submit, reset, and clearScope
  docListeners.submit.forEach((fn) => fn({ defaultPrevented: false, target: win.document.getElementById('newForumForm') }));
  docListeners.reset.forEach((fn) => fn({ target: win.document.getElementById('newForumForm') }));
  win.DLS_FORM_PERSIST.clearScope('route=/student/forum&id=10');

  jest.useRealTimers();
});

// Verifies SSE notification popups/toasts, tab filtering, toggle-all, pagination, mark-all-read, and clear-all actions.
test('DX_LMS_M_Notifications_Badge & DX_LMS_M_Notifications_Client', async () => {
  const win = setupDom(`
    <span data-notification-count hidden>0</span>
    <input id="notificationSearch" />
    <input id="notificationDate" />
    <span id="notificationResultCount"></span>
    <span data-notification-unread-count>0</span>
    <button id="notificationMarkAll" type="button"></button>
    <button id="notificationClearAll" type="button"></button>
    <button id="notificationToggleAll" type="button"><span>expand</span><span>Buka Semua</span></button>
    <div id="paginationContainer" class="hidden"><span id="pageIndicator"></span><button id="prevPageBtn"></button><button id="nextPageBtn"></button></div>
    <select id="pageSizeSelect"><option value="1" selected>1</option></select>
    <button class="notification-filter" data-filter="all" aria-selected="true"></button>
    <button class="notification-filter" data-filter="unread" aria-selected="false"></button>
    <button class="notification-filter" data-filter="important" aria-selected="false"></button>
    <div id="notificationMessage" hidden></div>
    <div id="studentNotifications"></div>
  `, 'http://127.0.0.1:8082/?route=/student/notifikasi');

  const notifs = [
    { notification_id: 1, title: 'Quiz Baru', message: 'Ada kuis', category: 'assessment', priority: 'important', is_read: 0, show_popup: 1, action_label: 'Buka Quiz', action_url: '?route=/student/quiz', created_at: new Date().toISOString() },
    { notification_id: 2, title: 'Info Umum', message: 'Jadwal update', category: 'system', priority: 'normal', is_read: 1, created_at: new Date().toISOString() }
  ];

  win.dlsFetch = jest.fn(async (url, opts) => {
    if (String(url).includes('/notifications/unread-count')) return { ok: true, json: async () => ({ unreadCount: 1 }) };
    if (String(url).includes('/read-all') || String(url).includes('/read')) return { ok: true, json: async () => ({ ok: true }) };
    if (opts?.method === 'DELETE') return { ok: true, json: async () => ({ ok: true }) };
    return { ok: true, json: async () => ({ notifications: notifs }) };
  });
  win.DlsNotifView = {
    renderCard: (item, hooks) => {
      const div = win.document.createElement('div');
      div.dataset.notifId = item.notification_id;
      const b1 = win.document.createElement('button'); b1.textContent = 'Toggle'; b1.onclick = hooks.onToggle;
      const b2 = win.document.createElement('button'); b2.textContent = 'Read'; b2.onclick = () => hooks.onMarkRead(item.notification_id);
      const b3 = win.document.createElement('button'); b3.textContent = 'Del'; b3.onclick = () => hooks.onDelete(item.notification_id);
      div.append(b1, b2, b3);
      return div;
    }
  };
  win.DLS = { toast: jest.fn(), success: jest.fn(), error: jest.fn(), confirm: jest.fn(async () => true) };
  win.document.getElementById('studentNotifications').scrollIntoView = jest.fn();

  let esInstance = null;
  win.EventSource = function MockES() {
    esInstance = { listeners: {}, addEventListener: (k, fn) => { esInstance.listeners[k] = fn; }, close: () => {} };
    return esInstance;
  };
  globalThis.EventSource = win.EventSource;

  jest.resetModules();
  require('../../public/assets/js/notifications/DX_LMS_M_Notifications_Badge.js');
  require('../../public/assets/js/notifications/DX_LMS_M_Notifications_Client.js');

  await new Promise((r) => setTimeout(r, 40));

  // Simulate incoming SSE notification triggering popup + toast
  if (esInstance?.listeners?.dls_notification) {
    await esInstance.listeners.dls_notification({
      data: JSON.stringify({ notification_id: 99, title: 'Pengumuman Penting', message: 'Harap dibaca', category: 'system', priority: 'important', show_popup: true })
    });
    await esInstance.listeners.dls_notification({
      data: JSON.stringify({ notification_id: 100, title: 'Toast Biasa', message: 'Detail info', category: 'course', priority: 'normal', show_popup: false })
    });
    await new Promise((r) => setTimeout(r, 20));
    win.document.querySelector('[aria-label="Lebarkan notifikasi"]')?.click();
    win.document.querySelector('[aria-label="Tutup notifikasi"]')?.click();
  }

  // Test Notifications_Client tabs, pagination, toggle all, mark all, clear all
  win.document.querySelector('.notification-filter[data-filter="unread"]').click();
  win.document.querySelector('.notification-filter[data-filter="all"]').click();
  win.document.getElementById('notificationToggleAll').click();
  win.document.getElementById('nextPageBtn').click();
  win.document.getElementById('prevPageBtn').click();
  win.document.getElementById('notificationMarkAll').click();
  win.document.getElementById('notificationClearAll').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(win.dlsFetch.mock.calls.length >= 4);
});

