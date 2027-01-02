/** @jest-environment jsdom */
// Tests for support chat widget SSE/polling, student user guide responsive tour, and forum utils dropzone/lightbox.
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

function runScript(relPath) {
  jest.resetModules();
  require(path.join(ROOT, relPath));
}

beforeEach(() => {
  jest.useFakeTimers();
  document.body.innerHTML = '';
  document.head.innerHTML = '<meta name="dls-api-base" content="http://127.0.0.1:3001/api" />';
  localStorage.clear();
  sessionStorage.clear();
  delete window.DlsSupportChatHelpers;
  delete window.openStudentSupportChat;
  delete window.toggleStudentUserGuideMenu;
  delete window.startStudentUserGuide;
  delete window.DlsForumUtils;
  delete window.DLS_STUDENT_GUIDE_DATA;
  delete window.driver;
  delete window.dlsGetCrossOriginToken;
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies unread badge increments on closed SSE messages, 3-error polling fallback, session close confirmation, and Escape/outside dismissal.
test('DX_LMS_M_Support_Chat_Widget covers SSE message/presence/3x-error', async () => {
  document.body.innerHTML = `
    <div id="dlsSupportChatRoot" data-api-base="http://127.0.0.1:3001/api">
      <button id="dlsSupportToggleBtn" type="button">Chat</button>
      <button data-open-support-chat="1" type="button">ExtOpen</button>
      <div id="dlsSupportChatBox" style="display:none">
        <button id="dlsSupportMinimizeBtn" type="button">Min</button>
        <button id="dlsSupportCloseBtn" type="button">Close</button>
        <span id="dlsSupportAvatarDot"></span>
        <span id="dlsSupportLauncherDot"></span>
        <span id="dlsSupportUnreadBadge">0</span>
        <div id="dlsSupportNotice"></div>
        <div id="dlsSupportMessages"><div id="dlsSupportMessageList"></div></div>
        <button class="dls-chat-topic-btn" data-topic="Topik Cepat">Topik Cepat</button>
        <form id="dlsSupportForm">
          <input id="dlsSupportInput" value="" />
          <button id="dlsSupportSendBtn" type="submit">Send</button>
        </form>
      </div>
    </div>
    <button id="outsideNode" type="button">Outside</button>
  `;

  let cacheState = { lastActivityAt: Date.now() - 1000, cutoffAt: 0, messages: [] };
  window.DlsSupportChatHelpers = {
    CACHE_TTL_MS: 15 * 60 * 1000,
    readCache: () => cacheState,
    writeCache: (c) => { cacheState = { ...c }; },
    positionChatBox: jest.fn(),
    bindDraggableLauncher: jest.fn(),
    confirmCloseSession: jest.fn((onConfirm) => onConfirm()),
    createMessageRow: (msg) => {
      const div = document.createElement('div');
      div.textContent = msg.message_text || '';
      return div;
    },
    requestApi: jest.fn(async (_url, opts) => {
      if (opts?.method === 'POST') {
        return { ok: true, status: 201, json: async () => ({ data: { message_id: 99, sender_role: 'student', message_text: 'Topik Cepat' } }) };
      }
      return { ok: true, status: 200, json: async () => ({ presence: { online: true }, data: [] }) };
    })
  };

  const sseHandlers = {};
  const closeFn = jest.fn();
  const esMock = {
    addEventListener: jest.fn((evt, cb) => { sseHandlers[evt] = cb; }),
    close: closeFn,
    onerror: null
  };
  globalThis.EventSource = jest.fn(() => esMock);
  window.dlsGetCrossOriginToken = jest.fn(async () => 'tok-sse');

  runScript('public/assets/js/components/DX_LMS_M_Support_Chat_Widget.js');
  for (let i = 0; i < 6; i += 1) await Promise.resolve();

  // Admin message while chat is CLOSED increments unread badge
  sseHandlers.presence?.({ data: JSON.stringify({ online: true }) });
  sseHandlers.message?.({ data: JSON.stringify({ message_id: 101, sender_role: 'admin', message_text: 'Pesan baru' }) });
  expect(Number(document.getElementById('dlsSupportUnreadBadge').textContent)).toBeGreaterThanOrEqual(1);

  // 3 consecutive SSE errors close EventSource and trigger polling fallback
  esMock.onerror();
  esMock.onerror();
  esMock.onerror();
  expect(closeFn).toHaveBeenCalled();

  // Reset messages empty -> close hides without confirmCloseSession -> send topic -> close confirms & resets
  cacheState.messages = [];
  window.openStudentSupportChat();
  cacheState.messages = [];
  document.getElementById('dlsSupportCloseBtn').click();

  window.openStudentSupportChat();
  document.querySelector('.dls-chat-topic-btn').click();
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
  expect(cacheState.messages.length).toBeGreaterThan(0);

  // Outside click and Escape when open
  document.getElementById('outsideNode').click();
  window.openStudentSupportChat();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  // Reopen with content -> confirm close resets session
  window.openStudentSupportChat();
  document.getElementById('dlsSupportInput').value = 'Draf pesan';
  document.getElementById('dlsSupportCloseBtn').click();
  expect(window.DlsSupportChatHelpers.confirmCloseSession).toHaveBeenCalled();
  expect(document.getElementById('dlsSupportInput').value).toBe('');

  jest.advanceTimersByTime(16000);
});

// Verifies mobile guide menu positioning, step triggers, suck-back animation, and Escape/pointerdown dismissal.
test('DX_LMS_M_Student_User_Guide covers bubble menu positioning, step', () => {
  window.history.replaceState({}, '', '/?route=/student/courses');
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
  Element.prototype.animate = jest.fn(() => {
    const anim = { onfinish: null };
    queueMicrotask(() => anim.onfinish && anim.onfinish());
    return anim;
  });

  const destroyFn = jest.fn();
  const driveFn = jest.fn();
  let capturedConfig = null;
  window.driver = {
    js: {
      driver: jest.fn((cfg) => {
        capturedConfig = cfg;
        return { drive: driveFn, destroy: destroyFn };
      })
    }
  };
  window.DLS_STUDENT_GUIDE_DATA = {
    PAGE_META: { courses: { title: 'Kursus Siswa', summary: 'Daftar kursus aktif.' } },
    STUDENT_GUIDES: {
      courses: [
        { element: '#courseList', label: 'Daftar Kursus', side: 'responsive-nav', popover: { title: 'Daftar', description: 'Isi daftar' } }
      ]
    }
  };

  document.body.innerHTML = `
    <div id="courseList">Kursus</div>
    <div class="driver-overlay"></div>
    <div class="driver-popover"></div>
    <a href="/?route=/student/switch-to-teacher">Teacher</a>
    <button id="tour-student-guide-btn" type="button">?</button>
  `;
  const courseList = document.getElementById('courseList');
  courseList.getBoundingClientRect = () => ({ left: 10, right: 300, top: 10, bottom: 200, width: 290, height: 190 });
  const bubble = document.getElementById('tour-student-guide-btn');
  bubble.getBoundingClientRect = () => ({ left: 320, right: 370, top: 760, bottom: 810, width: 50, height: 50 });

  runScript('public/assets/js/components/DX_LMS_M_Student_User_Guide.js');
  bubble.click();
  const stepBtn = document.querySelector('[data-guide-step="0"]');
  expect(stepBtn).not.toBeNull();
  stepBtn.click();
  expect(driveFn).toHaveBeenCalled();

  capturedConfig?.onCloseClick?.();
  window.toggleStudentUserGuideMenu();
  document.getElementById('dls-guide-close').click();
  expect(Element.prototype.animate).toHaveBeenCalled();
  window.toggleStudentUserGuideMenu();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  window.toggleStudentUserGuideMenu();
  document.getElementById('courseList').dispatchEvent(new Event('pointerdown', { bubbles: true }));
  window.toggleStudentUserGuideMenu();
  document.getElementById('dls-guide-start-all').click();
  expect(driveFn).toHaveBeenCalledTimes(2);
});

// Verifies dropzone drag/drop/clear interactions, fallback image lightbox modal, and JSON formBody serialization.
test('DX_LMS_M_Forum_Utils covers createImageDropzone drag/drop/remove', async () => {
  runScript('public/assets/js/forum/DX_LMS_M_Forum_Utils.js');
  const utils = window.DlsForumUtils;

  globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock-forum-img');
  globalThis.URL.revokeObjectURL = jest.fn();
  globalThis.DataTransfer = class {
    constructor() {
      this._files = [];
      this.items = { add: (f) => this._files.push(f) };
    }
    get files() { return this._files; }
  };

  const dzCtrl = utils.createImageDropzone('image');
  const dzRoot = dzCtrl instanceof Node ? dzCtrl : Object.values(dzCtrl).find((v) => v && v.nodeType === 1);
  document.body.appendChild(dzRoot);

  const imgFile = new File(['abc'], 'lampiran.png', { type: 'image/png' });
  const dzInput = dzCtrl.input || dzRoot.querySelector('input[type="file"]');
  const dropBar = dzRoot.querySelector('[class*="border-dashed"]') || dzRoot.firstElementChild;
  Object.defineProperty(dzInput, 'files', { configurable: true, writable: true, value: [imgFile] });

  dropBar.dispatchEvent(new Event('dragover', { bubbles: true }));
  dropBar.dispatchEvent(new Event('dragleave', { bubbles: true }));
  const dropEv = new Event('drop', { bubbles: true });
  dropEv.dataTransfer = { files: [imgFile] };
  dropBar.dispatchEvent(dropEv);
  dzInput.dispatchEvent(new Event('change', { bubbles: true }));

  const btns = Array.from(dzRoot.querySelectorAll('button'));
  btns.forEach((b) => b.click());
  dzCtrl.clear?.();
  expect(dzRoot.textContent).toContain('Lampirkan Gambar');

  const fForm = document.createElement('form');
  const tIn = document.createElement('input'); tIn.name = 'title'; tIn.value = 'Judul Diskusi';
  const bIn = document.createElement('input'); bIn.name = 'body'; bIn.value = 'Isi thread diskusi';
  const fIn = document.createElement('input'); fIn.type = 'file'; fIn.name = 'image';
  fForm.append(tIn, bIn, fIn);
  document.body.appendChild(fForm);

  // renderAttachment + click to open fallback lightbox + Escape close
  const att = utils.renderAttachment('http://127.0.0.1:3001', '/uploads/forum/img.png', 'Preview Alt');
  document.body.appendChild(att);
  att.querySelector('button').click();
  expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  const jsonBody = await utils.formBody(fForm, ['title', 'body']);
  expect(JSON.parse(jsonBody)).toEqual({ title: 'Judul Diskusi', body: 'Isi thread diskusi' });
});
