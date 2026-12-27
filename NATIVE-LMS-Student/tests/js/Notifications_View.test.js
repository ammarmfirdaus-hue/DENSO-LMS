// Tests for WebAuthn, user guide menu, form draft persistence, forum category view, and notification card rendering.
import { test } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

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

  let webAuthnMode = 'ok';
  win.PublicKeyCredential = function PublicKeyCredential() {};
  Object.defineProperty(win.navigator, 'credentials', {
    configurable: true,
    value: {
      create: async () => (webAuthnMode === 'cancel' ? null : {
        response: {
          clientDataJSON: new Uint8Array([1, 2, 3]).buffer,
          attestationObject: new Uint8Array([4, 5, 6]).buffer,
          getTransports: () => ['internal'],
        },
      }),
      get: async () => (webAuthnMode === 'cancel' ? null : {
        id: 'cred-1',
        rawId: new Uint8Array([7, 8]).buffer,
        response: {
          clientDataJSON: new Uint8Array([1, 2]).buffer,
          authenticatorData: new Uint8Array([3, 4]).buffer,
          signature: new Uint8Array([5, 6]).buffer,
          userHandle: new Uint8Array([9]).buffer,
        },
      }),
    },
  });

  win.fetch = async (url) => {
    const u = String(url);
    if (u.includes('register-options') || u.includes('assert-options')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          publicKey: {
            challenge: 'YWJj',
            user: { id: 'MTIz' },
            excludeCredentials: [{ type: 'public-key', id: 'ZGVm' }],
            allowCredentials: [{ type: 'public-key', id: 'ZGVm', transports: ['internal'] }],
          },
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, message: 'Berhasil' }) };
  };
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

  require('../../public/assets/js/dls-webauthn.js');
  require('../../public/assets/js/DX_LMS_M_Student_User_Guide.js');
  require('../../public/assets/js/DX_LMS_M_Form_Persist.js');
  require('../../public/assets/js/notifications/DX_LMS_M_Notifications_View.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Utils.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Category_View.js');
  require('../../public/assets/js/DX_LMS_M_Forum_Client.js');

  await new Promise((r) => origTimeout(r, 40));

  // WebAuthn registration + verification
  const regOut = await win.DLSWebAuthn.registerFingerprint('Pixel 9', 'csrf-1');
  assert.equal(regOut.ok, true);
  const verOut = await win.DLSWebAuthn.verifyFingerprintLogin('csrf-1');
  assert.equal(verOut.ok, true);
  webAuthnMode = 'cancel';
  await assert.rejects(() => win.DLSWebAuthn.registerFingerprint('Pixel 9', 'csrf-1'));
  await assert.rejects(() => win.DLSWebAuthn.verifyFingerprintLogin('csrf-1'));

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
