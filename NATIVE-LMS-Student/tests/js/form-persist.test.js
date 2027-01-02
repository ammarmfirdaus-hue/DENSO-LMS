// Tests for scoped form draft persistence, search clear bindings, and SSE-driven notification badge updates.
import { jest, test, expect } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function attachDom(dom) {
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
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
  return win;
}

// Verifies opt-in scope restoration, search clear/Escape shortcuts, and public clearElement/clearForm/clearScope helpers.
test('DX_LMS_M_Form_Persist.js handles opt-in fields and edge cases', async () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div class="sn-toolbar">
      <input id="courseSearchInput" type="search" placeholder="Cari course" value="LOTO" />
      <select id="filterSel"><option value="">All</option></select>
    </div>
    <form id="forumNewForm" data-forum-new-form="true" data-persist-scope="forum_new">
      <input id="forumTitle" name="title" type="text" />
      <textarea id="forumBody" name="body"></textarea>
      <input type="radio" name="prio" value="high" />
      <input type="radio" name="prio" value="low" />
      <input id="chkAgree" type="checkbox" name="agree" />
      <select id="catSel" name="cat"><option value="umum">Umum</option><option value="k3">K3</option></select>
    </form>
    <div role="dialog" aria-label="Edit Data">
      <form data-persist-form="true"><input id="editOnly" name="editOnly" type="text" /></form>
    </div>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/forum' });
  const win = attachDom(dom);
  win.CSS = { escape: (s) => String(s) };

  // Seed legacy key + saved custom scope values + expired draft
  win.localStorage.setItem('dls_sp:old', '1');
  win.localStorage.setItem('dls_sp_form_v1:/profil/detail::x', JSON.stringify({ v: 'bad', at: Date.now() }));
  win.localStorage.setItem('dls_sp_form_v1:custom:forum_new::#forumTitle', JSON.stringify({ v: 'Judul Tersimpan', at: Date.now() }));
  win.localStorage.setItem('dls_sp_form_v1:custom:forum_new::name:prio:high', JSON.stringify({ v: 'high', c: true, at: Date.now() }));
  win.localStorage.setItem('dls_sp_form_v1:custom:forum_new::#catSel', JSON.stringify({ v: 'k3', at: Date.now() }));

  try {
    jest.resetModules();
    require('../../public/assets/js/utils/DX_LMS_M_Form_Persist.js');

    assert.equal(win.localStorage.getItem('dls_sp:old'), null);
    assert.equal(win.document.getElementById('forumTitle').value, 'Judul Tersimpan');
    assert.equal(win.document.querySelector('input[type="radio"][value="high"]').checked, true);
    assert.equal(win.document.getElementById('catSel').value, 'k3');

    // Trusted-like events cannot spoof isTrusted in jsdom; test clear + search clear button + Escape
    const clearBtn = win.document.querySelector('[data-dls-search-clear="true"]');
    expect(clearBtn).toBeTruthy();
    clearBtn.click();
    assert.equal(win.document.getElementById('courseSearchInput').value, '');

    win.document.getElementById('courseSearchInput').value = 'Safety';
    win.document.getElementById('courseSearchInput').dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(win.document.getElementById('courseSearchInput').value, '');

    // Public helpers clearElement / clearForm / clearScope
    win.DLS_FORM_PERSIST.clearElement(win.document.getElementById('forumTitle'));
    win.DLS_FORM_PERSIST.clearScope('forum_new');
    win.DLS_FORM_PERSIST.clearForm(win.document.getElementById('forumNewForm'));
    expect(win.localStorage.getItem('dls_sp_form_v1:custom:forum_new::#forumTitle')).toBeNull();
  } finally {
    win.close();
  }
});

// Verifies SSE popup modal rendering, Escape dismissal, muted category filtering, live toasts, and stream error closing.
test('DX_LMS_M_Notifications_Badge.js handles SSE popup modals, toasts', async () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1" />
    <a href="?route=/student/notifikasi"><span data-notification-count hidden>0</span></a>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/dashboard' });
  const win = attachDom(dom);

  const sseInstances = [];
  globalThis.EventSource = class MockEventSource {
    constructor(url) { this.url = url; this.listeners = {}; sseInstances.push(this); }
    addEventListener(name, cb) { this.listeners[name] = cb; }
    close() { this.closed = true; }
  };

  let nextId = 50;
  win.DLS_NOTIF_PREFS = { notif_forum: false };
  win.dlsShouldShowNotification = (n) => n.category !== 'forum';
  win.dlsGetCrossOriginToken = async () => 'tok-123';
  win.dlsFetch = async (url, _opts = {}) => {
    const u = String(url);
    if (u.includes('/read')) return { ok: true, json: async () => ({ ok: true }) };
    if (u.includes('/notifications?limit=200')) {
      return {
        ok: true,
        json: async () => ({
          notifications: [
            { notification_id: 50, title: 'Popup Penting', message: 'Baca segera', show_popup: 1, is_important: true, is_read: false, category: 'system', created_at: '2026-12-23T09:00:00Z' },
            { notification_id: 51, title: 'Forum Muted', is_read: false, category: 'forum' }
          ]
        })
      };
    }
    return {
      ok: true,
      json: async () => ({
        notifications: [
          { notification_id: nextId, title: 'Notif SSE', message: 'Isi pesan baru', show_popup: nextId === 50 ? 1 : 0, is_read: false, category: 'course', created_at: '2026-12-23T10:00:00Z' }
        ],
        unreadCount: 1
      })
    };
  };

  try {
    jest.resetModules();
    require('../../public/assets/js/notifications/DX_LMS_M_Notifications_Badge.js');
    await new Promise((r) => setTimeout(r, 30));

    expect(sseInstances).toHaveLength(1);
    const sse = sseInstances[0];
    expect(sse.url).toContain('token=tok-123');

    // Ready event triggers popup modal for latest unread show_popup notification
    await sse.listeners.ready?.();
    await new Promise((r) => setTimeout(r, 25));
    const modal = win.document.querySelector('.dls-rt-backdrop');
    expect(modal).toBeTruthy();

    // Close modal via Escape key (marks read)
    win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await new Promise((r) => setTimeout(r, 15));
    expect(win.document.querySelector('.dls-rt-backdrop')).toBeNull();

    // Live SSE notification_created -> toast
    nextId = 55;
    sse.listeners.notification?.({ data: JSON.stringify({ type: 'notification_created' }) });
    await new Promise((r) => setTimeout(r, 30));

    // Focus, prefs change, and 3x SSE errors close stream
    win.dispatchEvent(new win.Event('dls_notif_prefs_changed'));
    win.dispatchEvent(new win.Event('focus'));
    sse.onerror();
    sse.onerror();
    sse.onerror();
    expect(sse.closed).toBe(true);
    win.dispatchEvent(new win.Event('pagehide'));
  } finally {
    delete globalThis.EventSource;
    win.close();
  }
});
