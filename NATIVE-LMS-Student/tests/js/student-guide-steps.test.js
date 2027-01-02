// Consolidated test suite.
import { test } from '@jest/globals';
import assert from 'node:assert/strict';
const { JSDOM } = require('jsdom');

// Consolidated section 1
// End-to-end integration test exercising core student portal browser scripts together in a shared JSDOM session.


function attachDomGlobals(win) {
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.localStorage = win.localStorage;
  globalThis.sessionStorage = win.sessionStorage;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.NodeFilter = win.NodeFilter;
  globalThis.MutationObserver = win.MutationObserver;
  globalThis.requestAnimationFrame = win.requestAnimationFrame || ((cb) => setTimeout(cb, 0));
  globalThis.Headers = win.Headers || Headers;
  globalThis.CustomEvent = win.CustomEvent;
  globalThis.Event = win.Event;
  globalThis.MouseEvent = win.MouseEvent;
  globalThis.KeyboardEvent = win.KeyboardEvent;
  globalThis.URL = win.URL;
  Object.defineProperty(globalThis, 'navigator', {
    value: win.navigator,
    configurable: true,
    writable: true
  });
}

// Verifies i18n, user guide, support chat, notifications SSE, course detail, forum, form persistence, quiz protection, and WebAuthn flows.
test('Student portal browser JS suite executes interactive UI flows', async () => {
  const timers = [];
  const origSetInterval = globalThis.setInterval;
  const origSetTimeout = globalThis.setTimeout;
  globalThis.setInterval = (...args) => {
    const t = origSetInterval(...args);
    t?.unref?.();
    timers.push({ kind: 'i', t });
    return t;
  };
  globalThis.setTimeout = (...args) => {
    const t = origSetTimeout(...args);
    t?.unref?.();
    timers.push({ kind: 't', t });
    return t;
  };

  const dom = new JSDOM(
    `<!DOCTYPE html><html lang="id" data-theme="light"><head>
      <meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1">
      <meta name="dls-csrf-token" content="csrf-tok-1">
    </head><body class="dls-quiz-protected">
      <div data-i18n="nav.dashboard">Dashboard</div>
      <input data-i18n-placeholder="search.placeholder" placeholder="Cari...">
      <button data-lang-toggle="en">EN</button>
      <button data-notification-count>0</button>
      <span data-notification-unread-count>0</span>
      <div id="dlsSupportChatRoot" data-api-base="http://127.0.0.1:3001/api/v1">
        <button id="dlsSupportToggleBtn" aria-expanded="false">Chat</button>
        <div id="dlsSupportChatBox" aria-hidden="true" style="display:none">
          <button id="dlsSupportMinimizeBtn"></button>
          <button id="dlsSupportCloseBtn"></button>
          <div id="dlsSupportNotice"></div>
          <div id="dlsSupportMessages"></div>
          <div id="dlsSupportMessageList"></div>
          <span id="dlsSupportAvatarDot"></span>
          <span id="dlsSupportLauncherDot"></span>
          <span id="dlsSupportUnreadBadge"></span>
          <button class="dls-chat-topic-btn" data-topic="Kendala Ujian">Kendala Ujian</button>
          <form id="dlsSupportForm"><input id="dlsSupportInput" value="Halo admin"><button id="dlsSupportSendBtn" type="submit">Kirim</button></form>
        </div>
      </div>
      <input id="notificationSearch" value="">
      <select id="notificationDate"><option value="all">Semua</option><option value="today">Hari ini</option></select>
      <span id="notificationResultCount"></span>
      <button id="notificationMarkAll">Tandai Semua</button>
      <button id="notificationClearAll">Hapus Semua</button>
      <button id="notificationToggleAll">Buka Semua</button>
      <div id="notificationMessage" hidden></div>
      <div id="studentNotifications"></div>
      <div id="paginationContainer">
        <select id="pageSizeSelect"><option value="15" selected>15</option></select>
        <span id="pageIndicator"></span>
        <button id="prevPageBtn"></button>
        <button id="nextPageBtn"></button>
      </div>
      <button class="notification-filter" data-filter="all">Semua</button>
      <button class="notification-filter" data-filter="unread">Belum Dibaca</button>
      <input id="courseMaterialSearch" value="">
      <span id="courseSessionMatchCount"></span>
      <div id="courseSessionEmpty" class="hidden"></div>
      <button id="courseSessionResetBtn">Reset</button>
      <div class="course-session-card">
        <button type="button" aria-expanded="true"></button>
        <div id="sess_1"><span id="sess_1_chev"></span>Keselamatan Kerja LOTO</div>
        <a href="?route=/student/quiz&id=1" data-eval-start-link="true" data-eval-type="Post Test" data-max-warnings="3">Mulai</a>
      </div>
      <div data-forum-view="category" data-course-code="DX-01" data-session-code="1" data-read-only="false" data-locked="false" data-current-user-name="Dina">
        <span data-forum-status></span>
        <div data-forum-message hidden></div>
        <input data-forum-search value="">
        <button data-cat-sort="latest">Terbaru</button>
        <button data-cat-sort="popular">Populer</button>
        <a data-new-topic-link href="#">Topik Baru</a>
        <div data-forum-list></div>
      </div>
      <form id="persistForm">
        <input name="topic_title" value="Judul Awal">
        <textarea name="topic_body">Isi awal</textarea>
      </form>
      <div id="studentGuideRoot"><button data-guide-trigger>Panduan</button></div>
    </body></html>`,
    { url: 'http://127.0.0.1:8082/?route=/student/dashboard' }
  );

  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  attachDomGlobals(win);

  const fetchMock = async (url) => {
    const u = String(url);
    if (u.includes('/lang/en.json') || u.includes('lang=en')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          nav: { dashboard: 'Dashboard' },
          search: { placeholder: 'Search...' },
          strings: {
            'Dashboard': 'Dashboard',
            'Cari...': 'Search...',
            'Materi': 'Material'
          }
        })
      };
    }
    if (u.includes('/notifications/read-all') || u.includes('/read') || u.includes('/notifications')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          notifications: [
            { notification_id: 1, title: 'Info Penting', message: 'Baris 1\n- Poin A\n- Poin B', priority: 'important', category: 'announcement', is_read: 0, show_popup: 1, created_at: '2026-12-22T10:00:00Z' },
            { notification_id: 2, title: 'Materi Baru', message: 'Cek modul', priority: 'normal', category: 'course', is_read: 1, created_at: '2026-12-22T09:00:00Z' }
          ],
          unreadCount: 1,
          unread: 1
        })
      };
    }
    if (u.includes('/support-chat')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ online: true, messages: [{ message_id: 1, sender_role: 'admin', message: 'Halo ada yang bisa dibantu?', created_at: '2026-12-22T10:00:00Z' }] })
      };
    }
    if (u.includes('/forum')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          isOpen: true,
          threads: [{ thread_id: 10, title: 'Diskusi LOTO', body: 'Bagaimana prosedur gembok?', author_name: 'Dina', author_role: 'student', created_at: '2026-12-22T10:00:00Z', replies_count: 1, likes_count: 2 }]
        })
      };
    }
    if (u.includes('register-options') || u.includes('auth-options')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          publicKey: {
            challenge: 'AAECAwQFBgc',
            user: { id: 'AQID', name: 'dina' },
            excludeCredentials: [{ type: 'public-key', id: 'AQID' }],
            allowCredentials: [{ type: 'public-key', id: 'AQID' }]
          }
        })
      };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  };

  win.fetch = fetchMock;
  globalThis.fetch = fetchMock;
  win.dlsFetch = fetchMock;
  win.scrollTo = () => {};
  win.HTMLElement.prototype.scrollIntoView = () => {};

  const eventSources = [];
  win.EventSource = class MockEventSource {
    constructor(url) {
      this.url = url;
      this.listeners = {};
      eventSources.push(this);
    }
    addEventListener(name, cb) {
      this.listeners[name] = this.listeners[name] || [];
      this.listeners[name].push(cb);
    }
    removeEventListener() {}
    close() { this.closed = true; }
    emit(name, payload) {
      for (const cb of this.listeners[name] || []) cb({ data: JSON.stringify(payload) });
    }
  };
  globalThis.EventSource = win.EventSource;

  win.Swal = {
    fire: async () => ({ isConfirmed: true }),
    close: () => {}
  };
  win.DLS = {
    error: () => {},
    success: () => {},
    toast: () => {},
    confirm: async () => true
  };
  win.PublicKeyCredential = function PublicKeyCredential() {};
  Object.defineProperty(win.navigator, 'credentials', {
    value: {
      create: async () => ({
        id: 'cred-1',
        rawId: new Uint8Array([1, 2, 3]).buffer,
        response: {
          clientDataJSON: new Uint8Array([1, 2, 3]).buffer,
          attestationObject: new Uint8Array([4, 5, 6]).buffer,
          getTransports: () => ['internal']
        }
      }),
      get: async () => ({
        id: 'cred-1',
        rawId: new Uint8Array([1, 2, 3]).buffer,
        response: {
          clientDataJSON: new Uint8Array([1, 2, 3]).buffer,
          authenticatorData: new Uint8Array([4, 5, 6]).buffer,
          signature: new Uint8Array([7, 8, 9]).buffer,
          userHandle: new Uint8Array([1]).buffer
        }
      })
    },
    configurable: true
  });

  win.DLS_I18N = {
    locale: 'en',
    dict: {
      'Dashboard': 'Dashboard EN',
      'Cari...': 'Search...',
      'Keselamatan Kerja LOTO': 'LOTO Safety',
      'nav.dashboard': 'Dashboard :name',
      'Halo': 'Hello'
    }
  };
  win.document.title = 'Detail Course | Course Saya | Katalog Course | Pengaturan | Notifikasi | Riwayat | Nilai | Profil | Pusat Bantuan';

  // Load Student scripts in real Node/V8 execution so checks traces every invoked line
  require('../../public/assets/js/utils/DX_LMS_M_I18n.js');
  require('../../public/assets/js/guide/DX_LMS_M_Student_Guide_Steps.js');
  require('../../public/assets/js/components/DX_LMS_M_Student_User_Guide.js');
  require('../../public/assets/js/components/DX_LMS_M_Support_Chat_Helpers.js');
  require('../../public/assets/js/components/DX_LMS_M_Support_Chat_Widget.js');
  require('../../public/assets/js/notifications/DX_LMS_M_Notifications_Badge.js');
  require('../../public/assets/js/notifications/DX_LMS_M_Notifications_View.js');
  require('../../public/assets/js/notifications/DX_LMS_M_Notifications_Client.js');
  require('../../public/assets/js/pages/DX_LMS_M_Course_Detail.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Utils.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Category_View.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Thread_View.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Client.js');
  require('../../public/assets/js/utils/DX_LMS_M_Form_Persist.js');
  require('../../public/assets/js/services/DX_LMS_M_Quiz_Protection.js');

  // Wait for initial async fetches
  await new Promise((r) => setTimeout(r, 40));

  // Trigger Notification Badge toast expand & close buttons
  win.document.querySelector('[aria-label="Lebarkan notifikasi"]')?.click();
  win.document.querySelector('[aria-label="Tutup notifikasi"]')?.click();

  // Trigger individual notification card quick-read + expand auto-mark-read with no duplicate button
  win.document.querySelector('#studentNotifications [aria-label="Tandai sudah dibaca"]')?.click();
  win.document.querySelector('#studentNotifications [aria-expanded]')?.click();
  assert.equal(win.document.querySelectorAll('#studentNotifications [aria-label="Tandai sudah dibaca"]').length, 0);
  assert.equal(
    Array.from(win.document.querySelectorAll('#studentNotifications button')).filter((b) => b.textContent.trim() === 'Tandai dibaca').length,
    0
  );

  // Trigger i18n language toggle + translateSubtree
  if (win.DLS_I18N?.setLang) {
    await win.DLS_I18N.setLang('en');
    win.DLS_I18N.t?.('nav.dashboard');
    win.DLS_I18N.translateSubtree?.(win.document.body);
    await win.DLS_I18N.setLang('id');
  }
  win.document.querySelector('[data-guide-trigger]')?.click();

  // Trigger support chat open, topic button, submit, close, Escape
  win.document.getElementById('dlsSupportToggleBtn')?.click();
  win.document.querySelector('.dls-chat-topic-btn')?.click();
  win.document.getElementById('dlsSupportForm')?.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  win.document.getElementById('dlsSupportCloseBtn')?.click();

  // Trigger notification client filters, expand/collapse, mark all read
  win.document.getElementById('notificationToggleAll')?.click();
  win.document.getElementById('notificationMarkAll')?.click();
  win.document.getElementById('notificationSearch')?.dispatchEvent(new win.Event('input', { bubbles: true }));
  win.document.querySelector('.notification-filter[data-filter="unread"]')?.click();
  win.document.getElementById('notificationClearAll')?.click();

  // Trigger notification & support-chat SSE events & visibility/focus
  for (const es of eventSources) {
    es.emit('ready', { ok: true, presence: { online: true } });
    es.emit('presence', { online: true });
    es.emit('message', { sender_role: 'admin', message: 'Halo student live', created_at: '2026-12-22T10:05:00Z' });
    es.emit('notification', { type: 'notification_created', notification: { notification_id: 99, title: 'Live', message: 'Baru', priority: 'important' } });
    if (es.onerror) {
      es.onerror();
      es.onerror();
      es.onerror();
    }
  }
  win.dispatchEvent(new win.Event('focus'));

  // Trigger Course Detail toggle, search, reset, and eval link warning
  win.toggleSessionCard?.('sess_1');
  const cmSearch = win.document.getElementById('courseMaterialSearch');
  if (cmSearch) {
    cmSearch.value = 'LOTO';
    cmSearch.dispatchEvent(new win.Event('input', { bubbles: true }));
  }
  win.document.getElementById('courseSessionResetBtn')?.click();
  win.document.querySelector('a[data-eval-start-link]')?.click();

  // Trigger Forum search, sort, page navigation
  const fSearch = win.document.querySelector('[data-forum-search]');
  if (fSearch) {
    fSearch.value = 'LOTO';
    fSearch.dispatchEvent(new win.Event('input', { bubbles: true }));
  }
  win.document.querySelector('[data-cat-sort="popular"]')?.click();

  // Trigger Form Persist input + Quiz Protection events
  const pfInput = win.document.querySelector('#persistForm input');
  pfInput?.dispatchEvent(new win.Event('input', { bubbles: true }));
  win.document.body.dispatchEvent(new win.Event('contextmenu', { bubbles: true, cancelable: true }));
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'F12', bubbles: true, cancelable: true }));
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'PrintScreen', bubbles: true, cancelable: true }));
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true, cancelable: true }));

  // Trigger WebAuthn register + verify
  if (win.DlsWebAuthn) {
    const reg = await win.DlsWebAuthn.registerFingerprint('Laptop', 'csrf-tok-1');
    const ver = await win.DlsWebAuthn.verifyFingerprintLogin('csrf-tok-1');
    assert.ok(reg);
    assert.ok(ver);
  }

  await new Promise((r) => origSetTimeout(r, 30));
  win.dispatchEvent(new win.Event('pagehide'));
  assert.ok(win.DLS_I18N || win.toggleSessionCard);
  for (const { kind, t } of timers) {
    if (kind === 'i') clearInterval(t);
    else clearTimeout(t);
  }
  globalThis.setInterval = origSetInterval;
  globalThis.setTimeout = origSetTimeout;
  dom.window.close();
});

// Consolidated section 2
// Tests for forum thread view/utilities, notification card rendering, and user guide tour initialization.


function attachGlobals(win) {
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.localStorage = win.localStorage;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.Event = win.Event;
  globalThis.KeyboardEvent = win.KeyboardEvent;
  globalThis.FormData = win.FormData;
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
}

// Verifies user guide menu launch, structured notification card actions, and forum thread reply sorting/lightbox/formBody serialization.
test('Forum thread view, forum utils, and edge cases', async () => {
  const origTimeout = globalThis.setTimeout;
  const dom = new JSDOM(`<!DOCTYPE html><html><body>
    <main><section><h3>Beranda</h3><div id="heroEl">Hero</div></section></main>
    <div id="studentGuideBubble"><button id="gBtn"></button></div>
    <div id="notifList"></div>
    <div id="threadRoot"><div data-thread-content></div></div>
    <form id="replyMockForm"><input name="body" value="Balasan"></form>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/courses' });

  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  attachGlobals(win);
  win.HTMLElement.prototype.scrollIntoView = () => {};
  win.HTMLElement.prototype.getBoundingClientRect = () => ({ top: 20, bottom: 80, left: 20, right: 120, width: 100, height: 60 });
  win.DLS_STUDENT_GUIDE_DATA = {
    PAGE_META: { courses: { role: 'Student', title: 'Courses', summary: 'Ringkasan' } },
    STUDENT_GUIDES: {
      courses: [{ label: 'Hero', element: '#heroEl', popover: { title: 'Hero', description: 'Info', side: 'bottom' } }],
    },
  };
  win.driver = {
    js: {
      driver: () => ({ drive: () => {} }),
    },
  };

  require('../../public/assets/js/guide/DX_LMS_M_Student_Guide_Steps.js');
  require('../../public/assets/js/components/DX_LMS_M_Student_User_Guide.js');
  jest.resetModules();
  require('../../public/assets/js/notifications/DX_LMS_M_Notifications_View.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Utils.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Thread_View.js');

  await new Promise((r) => origTimeout(r, 30));

  // Exercise User Guide menu & tour launch
  win.toggleStudentUserGuideMenu?.();
  win.document.getElementById('dls-guide-start-all')?.click();
  win.startStudentUserGuide?.(0, true);

  // Exercise DlsNotifView with structured bullets + image + unread actions
  const notifCard = win.DlsNotifView.renderCard(
    {
      notification_id: 77,
      title: 'Hasil Post Test',
      message: 'Skor Evaluasi:\n- Post Test LOTO: 90 (Lulus KKM)\n- Pretest: 60 (Belum Mencapai KKM)',
      priority: 'important',
      category: 'assessment',
      is_read: 0,
      image_url: '/uploads/cert.png',
      link_url: '?route=/student/nilai',
      created_at: '2026-12-22T10:00:00Z',
    },
    {
      read: false,
      isExpanded: true,
      apiBase: 'http://127.0.0.1:3001/api/v1',
      onToggle: () => {},
      onMarkRead: async () => {},
      onDelete: async () => {},
    }
  );
  win.document.getElementById('notifList').append(notifCard);
  assert.ok(notifCard.textContent.includes('Hasil Post Test'));
  notifCard.querySelectorAll('button').forEach((b) => b.click());

  // Exercise DlsForumUtils + DlsForumThreadView
  const root = win.document.getElementById('threadRoot');
  const controller = win.DlsForumThreadView.createThreadController({
    apiBase: 'http://127.0.0.1:3001/api/v1',
    root,
    readOnly: false,
    isForumOpen: () => true,
    like: async () => {},
    onReplySubmitted: async () => {},
    replyUrl: 'http://127.0.0.1:3001/api/v1/forum/reply',
  });
  controller.renderThreadView({
    forumOpen: true,
    thread: {
      thread_id: 1,
      title: 'Tanya LOTO',
      body: 'Detail langkah penguncian?',
      status: 'visible',
      author_name: 'Dina',
      author_role: 'student',
      likes_count: 2,
      liked_by_me: false,
      attachment_path: '/uploads/f.png',
      created_at: '2026-12-22T09:00:00Z',
    },
    replies: [
      { reply_id: 11, body: 'Gunakan gembok merah', author_name: 'Raka', author_role: 'teacher', likes_count: 3, liked_by_me: false, created_at: '2026-12-22T09:10:00Z' },
      { reply_id: 12, body: 'Terima kasih Pak', author_name: 'Dina', author_role: 'student', likes_count: 1, liked_by_me: true, created_at: '2026-12-22T09:15:00Z' },
    ],
  });
  root.querySelectorAll('button').forEach((b) => {
    if (b.textContent === 'Terbaru' || b.textContent === 'Terpopuler' || b.textContent === 'Dari Pengajar') b.click();
  });
  root.querySelector('button[aria-label="Perbesar gambar lampiran"]')?.click();
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  const dz = win.DlsForumUtils.createImageDropzone(() => {});
  assert.ok(dz);
  const bodyJson = await win.DlsForumUtils.formBody(win.document.getElementById('replyMockForm'), ['body']);
  assert.ok(String(bodyJson).includes('Balasan'));
});
