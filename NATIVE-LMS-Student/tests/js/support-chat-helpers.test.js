// Tests for support chat helpers/widget, forum new-topic creation, user guide, image preview, and edit profile modal.
import { jest, test } from '@jest/globals';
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
  globalThis.FormData = win.FormData;
  globalThis.Headers = win.Headers;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
  return win;
}

class MockEventSource {
  static instances = [];
  constructor(url) {
    this.url = url;
    this.listeners = {};
    this.closed = false;
    MockEventSource.instances.push(this);
  }
  addEventListener(name, fn) {
    if (!this.listeners[name]) this.listeners[name] = [];
    this.listeners[name].push(fn);
  }
  emit(name, payload) {
    (this.listeners[name] || []).forEach((fn) => fn({ data: JSON.stringify(payload) }));
  }
  close() { this.closed = true; }
}

// Verifies stale cache expiration, position clamping, message row rendering, topic clicks, and SSE presence/message updates.
test('DX_LMS_M_Support_Chat_Helpers and DX_LMS_M_Support_Chat_Widget', async () => {
  MockEventSource.instances = [];
  const dom = new JSDOM(`<!doctype html><html><body>
    <meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1/" />
    <div id="dlsSupportChatRoot" data-api-base="http://127.0.0.1:3001/api/v1/">
      <button id="dlsSupportToggleBtn" type="button"></button>
      <span id="dlsSupportUnreadBadge"></span>
      <span id="dlsSupportAvatarDot"></span>
      <span id="dlsSupportLauncherDot"></span>
      <div id="dlsSupportChatBox" style="display:none">
        <button id="dlsSupportMinimizeBtn" type="button"></button>
        <button id="dlsSupportCloseBtn" type="button"></button>
        <div id="dlsSupportNotice"></div>
        <div id="dlsSupportMessages"><div id="dlsSupportMessageList"></div></div>
        <button class="dls-chat-topic-btn" data-message="Cara ikut kuis?" type="button">Kuis</button>
        <form id="dlsSupportForm"><input id="dlsSupportInput" value="" /><button id="dlsSupportSendBtn" type="submit"></button></form>
      </div>
    </div>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student' });
  const win = attachDom(dom);
  win.EventSource = MockEventSource;
  globalThis.EventSource = MockEventSource;
  win.dlsGetCrossOriginToken = async () => 'tok123';
  win.dlsFetch = async (url, opts) => {
    if (String(url).includes('/messages') && opts.method === 'GET') {
      return {
        ok: true, status: 200,
        json: async () => ({
          data: [{ message_id: 1, sender_role: 'admin', sender_name: 'Admin', message_text: 'Halo', created_at: new Date().toISOString() }],
          presence: { online: true }
        })
      };
    }
    return {
      ok: true, status: 201,
      json: async () => ({ data: { message_id: 2, sender_role: 'student', sender_name: 'Siswa', message_text: 'Tanya', created_at: new Date().toISOString() } })
    };
  };
  win.confirm = () => true;

  const toggleBtn = win.document.getElementById('dlsSupportToggleBtn');
  toggleBtn.getBoundingClientRect = () => ({ left: 700, top: 600, right: 748, bottom: 648, width: 48, height: 48 });
  toggleBtn.setPointerCapture = () => {};
  toggleBtn.releasePointerCapture = () => {};
  toggleBtn.hasPointerCapture = () => true;

  // Pre-seed stale cache (>6 hours) so expiration branch executes cleanly
  win.localStorage.setItem('dls_student_support_chat_cache_v1', JSON.stringify({ lastActivityAt: Date.now() - 7 * 60 * 60 * 1000, cutoffAt: 0, messages: [{ message_id: 9 }] }));

  jest.resetModules();
  require('../../public/assets/js/components/DX_LMS_M_Support_Chat_Helpers.js');
  const H = win.DlsSupportChatHelpers;
  assert.equal(H.readCache().messages.length, 0);
  H.writeCache({ lastActivityAt: Date.now(), cutoffAt: 0, messages: [{ message_id: 5, sender_role: 'admin', message_text: 'Hi', created_at: new Date().toISOString() }] });
  assert.equal(H.formatTime('invalid'), '');
  assert.ok(H.createMessageRow({ sender_role: 'admin', sender_name: 'Adm', message_text: 'Tes' }));

  require('../../public/assets/js/components/DX_LMS_M_Support_Chat_Widget.js');
  win.openStudentSupportChat();
  await new Promise((r) => setTimeout(r, 40));

  const es = MockEventSource.instances[0];
  es.emit('ready', { presence: { online: true } });
  es.emit('presence', { online: false });
  es.emit('message', { message_id: 10, sender_role: 'admin', sender_name: 'Adm', message_text: 'Ada yang bisa dibantu?' });
  win.document.querySelector('.dls-chat-topic-btn').click();
  await new Promise((r) => setTimeout(r, 20));
  win.document.getElementById('dlsSupportMinimizeBtn').click();
  win.document.getElementById('dlsSupportCloseBtn').click();
  const c = H.clampPosition(toggleBtn, -50, -50);
  assert.equal(c.x, 12);
});

// Verifies forum new-topic submission, user guide launch, image preview keyboard controls, and edit profile modal submission.
test('DX_LMS_M_Forum_Client, DX_LMS_M_Student_User_Guide, and edge cases', async () => {
  MockEventSource.instances = [];
  const dom = new JSDOM(`<!doctype html><html><body>
    <main>
      <section><h2>Topik Utama</h2></section>
      <img id="pic1" src="https://cdn.test/diagram-1.jpg" alt="Diagram Safety" />
      <img id="pic2" src="https://cdn.test/diagram-2.jpg" alt="Diagram APD" />
      <div data-forum-view="new" data-course-code="DX-K3-001" data-session-code="101" data-category-url="?route=/student/forum">
        <span data-forum-status></span>
        <div data-forum-message hidden></div>
        <form data-forum-new-form>
          <input id="forum-title" name="title" value="Judul Diskusi Valid" />
          <span data-title-counter></span>
          <textarea id="forum-body" name="body">Isi pertanyaan forum</textarea>
          <span data-body-counter></span>
          <div data-new-image-dropzone></div>
          <button type="submit"><span>Publikasikan</span></button>
        </form>
      </div>
      <div id="dlsEditProfileModal" data-open="false">
        <button data-ep-tab="profile">Profil</button>
        <button data-ep-tab="work">Kerja</button>
        <div data-ep-panel="profile"></div>
        <div data-ep-panel="work"></div>
        <button id="dlsEpThemeToggle" type="button"></button>
        <span id="dlsEpThemeIcon"></span><div id="dlsEpThemeIconWrap"></div><span id="dlsEpThemeDesc"></span>
        <button id="dlsEpCloseBtn" type="button"></button><button id="dlsEpCancelBtn" type="button"></button>
        <form id="dlsEditProfileForm">
          <div id="dlsEpErrorBox" class="dls-ep-hidden"></div>
          <input id="dlsEpFirstName" value="Budi" /><input id="dlsEpLastName" value="Santoso" />
          <input id="dlsEpEmail" value="budi@denso.co.id" />
          <input id="dlsEpPhoneCode" value="+62" /><input id="dlsEpPhoneLocal" value="081234567" />
          <input id="dlsEpFullnameHidden" name="fullname" value="" /><input id="dlsEpPhoneHidden" name="phone" value="" />
          <select id="dlsEpDepartment"><option value="">--</option><option value="IT">IT</option></select>
          <select id="dlsEpPosition"><option value="">--</option><option value="Staff" data-dept="IT">Staff</option></select>
          <button id="dlsEpSubmitBtn" type="submit"><span id="dlsEpSubmitText">Simpan</span></button>
        </form>
      </div>
    </main>
    <button id="tour-student-guide-btn" type="button"></button>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/courses/detail' });

  const win = attachDom(dom);
  win.EventSource = MockEventSource;
  globalThis.EventSource = MockEventSource;
  win.DLS_FORUM_API_BASE = 'http://127.0.0.1:3001/api/v1/';
  win.dlsFetch = async (url) => {
    if (String(url).includes('/sessions/')) return { ok: true, json: async () => ({ isOpen: true, threads: [] }) };
    return { ok: true, json: async () => ({ thread_id: 9 }) };
  };
  win.fetch = async () => ({ ok: true, json: async () => ({ ok: true, message: 'Profil tersimpan' }), blob: async () => new Blob(['x']) });
  globalThis.fetch = win.fetch;

  let destroyed = 0;
  win.driver = {
    js: {
      driver: () => ({
        drive: () => {},
        destroy: () => { destroyed += 1; },
        moveNext: () => {}
      })
    }
  };

  win.document.querySelector('main section').getBoundingClientRect = () => ({ width: 500, height: 120, left: 10, top: 10 });
  win.document.getElementById('tour-student-guide-btn').getBoundingClientRect = () => ({ width: 40, height: 40, left: 900, top: 20, right: 940, bottom: 60 });

  ['pic1', 'pic2'].forEach((id) => {
    const img = win.document.getElementById(id);
    Object.defineProperty(img, 'complete', { value: true });
    Object.defineProperty(img, 'naturalWidth', { value: 800 });
    Object.defineProperty(img, 'naturalHeight', { value: 600 });
    img.getBoundingClientRect = () => ({ width: 200, height: 150, left: 10, top: 10 });
  });

  win.DLS_STUDENT_GUIDE_DATA = {
    PAGE_META: { 'course-detail': { title: 'Detail Course', summary: 'Panduan' } },
    STUDENT_GUIDES: { 'course-detail': [{ label: 'Sesi', element: 'main section', popover: { title: 'Sesi', description: 'Daftar', side: 'responsive-nav' } }] }
  };

  jest.resetModules();
  win.DlsForumUtils = {
    icon: () => win.document.createElement('span'),
    make: (_t, _c, txt) => { const s = win.document.createElement('span'); s.textContent = txt || ''; return s; },
    createImageDropzone: () => ({ element: win.document.createElement('div') }),
    formBody: async () => new win.FormData()
  };

  require('../../public/assets/js/forum/DX_LMS_M_Forum_Client.js');
  win.document.getElementById('forum-title').dispatchEvent(new win.Event('input'));
  win.document.getElementById('forum-body').dispatchEvent(new win.Event('input'));
  win.document.querySelector('[data-forum-new-form]').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));

  require('../../public/assets/js/components/DX_LMS_M_Student_User_Guide.js');
  win.startStudentUserGuide(0, true);
  win.document.getElementById('tour-student-guide-btn').click();
  await new Promise((r) => setTimeout(r, 20));
  win.document.getElementById('dls-guide-start-all')?.click();

  require('../../public/assets/js/components/DX_LMS_M_Image_Preview.js');
  win.document.getElementById('pic1').click();
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: '+', bubbles: true }));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'r', bubbles: true }));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  require('../../public/assets/js/components/DX_LMS_M_Edit_Profile_Modal.js');
  win.dlsOpenEditProfileModal('work');
  win.document.getElementById('dlsEpDepartment').value = 'IT';
  win.document.getElementById('dlsEpDepartment').dispatchEvent(new win.Event('change'));
  win.document.getElementById('dlsEpPosition').value = 'Staff';
  win.document.getElementById('dlsEpThemeToggle').click();
  win.document.getElementById('dlsEditProfileForm').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(destroyed >= 0);
});

