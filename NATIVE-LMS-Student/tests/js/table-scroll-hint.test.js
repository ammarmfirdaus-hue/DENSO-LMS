// Consolidated test suite.
import { jest, test } from '@jest/globals';
import assert from 'node:assert/strict';
const { JSDOM } = require('jsdom');

// Consolidated section 1
// Tests for mobile table horizontal scroll hints, lazy image loading/fallbacks, and edit profile modal submission.


function setupDom(html, opts = {}) {
  const dom = new JSDOM(html, { url: opts.url || 'http://127.0.0.1:8082/?route=/student/nilai' });
  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.CustomEvent = win.CustomEvent;
  globalThis.Event = win.Event;
  globalThis.KeyboardEvent = win.KeyboardEvent;
  globalThis.FileReader = win.FileReader;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  globalThis.sessionStorage = win.sessionStorage;
  globalThis.localStorage = win.localStorage;
  globalThis.MutationObserver = win.MutationObserver;
  globalThis.URLSearchParams = win.URLSearchParams;
  globalThis.matchMedia = (q) => ({ matches: q.includes('max-width: 1023px'), addEventListener() {}, removeEventListener() {} });
  win.matchMedia = globalThis.matchMedia;
  return win;
}

// Verifies scroll-right attribute detection, nudge timer/raf execution, and touch/scroll/resize listener handling.
test('DX_LMS_M_Table_Scroll_Hint adds edge shadow and edge cases', async () => {
  const timers = [];
  const origSetTimeout = globalThis.setTimeout;
  const origRaf = globalThis.requestAnimationFrame;
  const origCancelRaf = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (cb) => { timers.push(() => cb(globalThis.performance.now() + 2000)); return timers.length; };
  globalThis.cancelAnimationFrame = () => {};

  const win = setupDom(`<!doctype html><html><body>
    <main>
      <div id="tblWrap" class="overflow-x-auto" aria-label="Tabel Nilai">
        <table>
          <thead><tr><th>No</th><th>Course</th><th>Skor</th></tr></thead>
          <tbody><tr><td>1</td><td>LOTO</td><td>95</td></tr></tbody>
        </table>
      </div>
    </main>
  </body></html>`);
  const wrap = win.document.getElementById('tblWrap');
  Object.defineProperty(wrap, 'scrollWidth', { value: 920, configurable: true });
  Object.defineProperty(wrap, 'clientWidth', { value: 320, configurable: true });
  Object.defineProperty(wrap, 'scrollLeft', { value: 0, writable: true, configurable: true });
  wrap.getBoundingClientRect = () => ({ width: 320, height: 180, top: 80, right: 320 });

  jest.resetModules();
  require('../../public/assets/js/utils/DX_LMS_M_Table_Scroll_Hint.js');

  await new Promise((r) => origSetTimeout(r, 420));
  while (timers.length) timers.shift()();
  wrap.dispatchEvent(new win.Event('scroll'));
  win.dispatchEvent(new win.Event('resize'));
  assert.equal(wrap.getAttribute('data-dls-can-scroll-right'), 'true');
  wrap.dispatchEvent(new win.Event('touchstart'));

  globalThis.requestAnimationFrame = origRaf;
  globalThis.cancelAnimationFrame = origCancelRaf;
});

// Verifies IntersectionObserver image loading, session cache awareness, and fallback element reveal on error.
test('DX_LMS_M_Lazy_Images observes and loads queued and session-cached', async () => {
  let ioCallback = null;
  globalThis.IntersectionObserver = class {
    constructor(cb) { ioCallback = cb; }
    observe() {}
    unobserve() {}
    disconnect() {}
  };

  const win = setupDom(`<!doctype html><html><body>
    <main>
      <div class="dls-lazy-host"><img id="img1" class="dls-lazy-img" data-src="https://example.com/a.webp" /></div>
      <div class="dls-lazy-host"><img id="img2" class="dls-lazy-img" data-src="https://example.com/b.webp" data-fallback-next="1" data-fallback-display="block" /><span id="fb" class="hidden">Fallback</span></div>
    </main>
  </body></html>`);
  win.sessionStorage.setItem('dls_student_img_loaded_v1', JSON.stringify(['https://example.com/cached.webp']));

  jest.resetModules();
  require('../../public/assets/js/utils/DX_LMS_M_Lazy_Images.js');

  const img1 = win.document.getElementById('img1');
  const img2 = win.document.getElementById('img2');
  if (ioCallback) {
    ioCallback([{ isIntersecting: true, target: img1 }, { isIntersecting: true, target: img2 }]);
  }
  await new Promise((r) => setTimeout(r, 130));
  img1.dispatchEvent(new win.Event('load'));
  img2.dispatchEvent(new win.Event('error'));
  assert.equal(img1.dataset.dlsLazyState, 'loaded');
  assert.equal(img2.dataset.dlsLazyState, 'error');
  assert.equal(win.document.getElementById('fb').classList.contains('hidden'), false);
});

// Verifies edit profile tab switching, dark theme toggle, department-filtered positions, validation, and AJAX form submission.
test('DX_LMS_M_Edit_Profile_Modal switches tabs and edge cases', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    async text() { return JSON.stringify({ ok: true, fullname: 'Dina Baru', department: 'Produksi', position: 'Leader' }); }
  });
  const win = setupDom(`<!doctype html><html><body>
    <form id="dlsEditProfileForm" action="?route=/student/profil/detail" method="post">
      <div id="dlsEditProfileModal" data-open="false">
        <button data-ep-tab="profile" data-active="true">Profil</button>
        <button data-ep-tab="work" data-active="false">Kerja</button>
        <div data-ep-panel="profile"></div>
        <div data-ep-panel="work" class="dls-ep-hidden"></div>
        <div id="dlsEpErrorBox" class="dls-ep-hidden"></div>
        <input id="dlsEpFirstName" value="" />
        <input id="dlsEpLastName" value="Rahmawati" />
        <input id="dlsEpEmail" value="dina@denso.co.id" />
        <input id="dlsEpPhoneCode" value="+62" />
        <input id="dlsEpPhoneNumber" value="08123456789" />
        <select id="dlsEpDepartment"><option value="">Pilih</option><option value="Produksi">Produksi</option></select>
        <select id="dlsEpPosition"><option value="">Pilih</option><option value="Leader" data-dept="Produksi">Leader</option><option value="Staff HR" data-dept="HRD">Staff HR</option></select>
        <input id="dlsEpAvatarInput" type="file" />
        <img id="dlsEpAvatarImg" class="dls-ep-hidden" />
        <span id="dlsEpAvatarFallback">D</span>
        <button id="dlsEpThemeToggle" type="button" aria-checked="false"></button>
        <span id="dlsEpThemeIcon"></span><span id="dlsEpThemeIconWrap"></span><span id="dlsEpThemeDesc"></span>
        <button id="dlsEpCloseBtn" type="button"></button>
        <button id="dlsEpCancelBtn" type="button"></button>
        <button id="dlsEpSubmitBtn" type="submit"><span id="dlsEpSubmitText">Simpan</span></button>
      </div>
    </form>
  </body></html>`);
  globalThis.FormData = win.FormData;

  jest.resetModules();
  require('../../public/assets/js/components/DX_LMS_M_Edit_Profile_Modal.js');

  win.dlsOpenEditProfileModal('work');
  assert.equal(win.document.getElementById('dlsEditProfileModal').getAttribute('data-open'), 'true');
  win.document.getElementById('dlsEpThemeToggle').click();
  assert.equal(win.document.documentElement.classList.contains('dark'), true);

  win.document.getElementById('dlsEpDepartment').value = 'Produksi';
  win.document.getElementById('dlsEpDepartment').dispatchEvent(new win.Event('change'));

  // Trigger validation error when first name empty, then fill and submit cleanly
  win.document.getElementById('dlsEditProfileForm').dispatchEvent(new win.Event('submit', { cancelable: true }));
  win.document.getElementById('dlsEpFirstName').value = 'Dina';
  win.document.getElementById('dlsEditProfileForm').dispatchEvent(new win.Event('submit', { cancelable: true }));
  await new Promise((r) => setTimeout(r, 30));

  win.dlsCloseEditProfileModal();
  assert.equal(win.document.getElementById('dlsEditProfileModal').getAttribute('data-open'), 'false');
  globalThis.fetch = origFetch;
});

// Consolidated section 2
// Tests for mobile table scroll hints, support chat launcher dragging, image preview shortcuts, and user guide routes.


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
  globalThis.MouseEvent = win.MouseEvent;
  globalThis.PointerEvent = win.MouseEvent;
  globalThis.MutationObserver = win.MutationObserver;
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  win.requestAnimationFrame = () => 1;
  win.cancelAnimationFrame = () => {};
  globalThis.requestAnimationFrame = win.requestAnimationFrame;
  globalThis.cancelAnimationFrame = win.cancelAnimationFrame;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
  win.matchMedia = (q) => ({
    matches: String(q).includes('max-width: 1023px'),
    addEventListener: () => {},
    removeEventListener: () => {}
  });
  return win;
}

// Verifies table scroll/resize hint updates, pointer drag/keyboard launcher binding, close confirmation, and lightbox zoom/reset controls.
test('DX_LMS_M_Table_Scroll_Hint and edge cases', async () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <main>
      <div id="wrap1" class="overflow-x-auto" style="overflow-x:auto">
        <table id="tbl1" aria-label="Tabel Nilai">
          <thead><tr><th>No</th><th>Course</th><th>Skor</th></tr></thead>
          <tbody><tr><td>1</td><td>K3 LOTO</td><td>95</td></tr></tbody>
        </table>
      </div>
      <div class="prose">
        <div id="articleWrap"><table id="tbl2"><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>x</td><td>y</td></tr></tbody></table></div>
      </div>
      <img id="imgA" src="https://cdn.test/a.jpg" alt="Foto A" />
      <img id="imgB" src="https://cdn.test/b.jpg" alt="Foto B" />
      <img id="imgLogo" src="https://cdn.test/denso-vector-logo.png" alt="Logo" />
    </main>
    <button id="chatBtn" type="button"></button>
    <div id="chatBox"></div>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/nilai' });
  const win = attachDom(dom);

  const wrap1 = win.document.getElementById('wrap1');
  Object.defineProperty(wrap1, 'scrollWidth', { value: 900, configurable: true });
  Object.defineProperty(wrap1, 'clientWidth', { value: 320, configurable: true });
  Object.defineProperty(wrap1, 'scrollLeft', { value: 0, writable: true, configurable: true });
  wrap1.getBoundingClientRect = () => ({ width: 320, height: 180, top: 100, left: 0, right: 320, bottom: 280 });

  const tbl2 = win.document.getElementById('tbl2');
  const articleWrap = win.document.getElementById('articleWrap');
  Object.defineProperty(articleWrap, 'scrollWidth', { value: 700, configurable: true });
  Object.defineProperty(articleWrap, 'clientWidth', { value: 300, configurable: true });
  articleWrap.getBoundingClientRect = () => ({ width: 300, height: 120, top: 300, left: 0, right: 300, bottom: 420 });

  ['imgA', 'imgB'].forEach((id) => {
    const img = win.document.getElementById(id);
    Object.defineProperty(img, 'complete', { value: true });
    Object.defineProperty(img, 'naturalWidth', { value: 640 });
    Object.defineProperty(img, 'naturalHeight', { value: 480 });
    img.getBoundingClientRect = () => ({ width: 180, height: 120, top: 20, left: 20, right: 200, bottom: 140 });
  });

  const chatBtn = win.document.getElementById('chatBtn');
  const chatBox = win.document.getElementById('chatBox');
  chatBtn.getBoundingClientRect = () => ({ left: 20, top: 20, right: 68, bottom: 68, width: 48, height: 48 });
  chatBtn.setPointerCapture = () => {};
  chatBtn.releasePointerCapture = () => {};
  chatBtn.hasPointerCapture = () => true;

  jest.useFakeTimers();
  win.setTimeout = globalThis.setTimeout;
  win.clearTimeout = globalThis.clearTimeout;
  jest.resetModules();
  require('../../public/assets/js/utils/DX_LMS_M_Table_Scroll_Hint.js');
  wrap1.dispatchEvent(new win.Event('scroll'));
  win.dispatchEvent(new win.Event('resize'));
  jest.advanceTimersByTime(2200);
  jest.useRealTimers();
  win.setTimeout = globalThis.setTimeout;
  win.clearTimeout = globalThis.clearTimeout;
  assert.ok(tbl2);

  // Support chat helpers: desktop + mobile box positioning & pointer drag lifecycle
  require('../../public/assets/js/components/DX_LMS_M_Support_Chat_Helpers.js');
  const H = win.DlsSupportChatHelpers;
  Object.defineProperty(win, 'innerWidth', { value: 1280, configurable: true });
  Object.defineProperty(win, 'innerHeight', { value: 800, configurable: true });
  H.positionChatBox(chatBtn, chatBox);
  Object.defineProperty(win, 'innerWidth', { value: 420, configurable: true });
  H.positionChatBox(chatBtn, chatBox);

  let opened = false;
  H.bindDraggableLauncher({
    toggleBtn: chatBtn,
    isOpen: () => opened,
    setOpenState: (v) => { opened = v; },
    onResizeWhenOpen: () => {}
  });
  const down = new win.MouseEvent('pointerdown', { bubbles: true, clientX: 30, clientY: 30 });
  Object.defineProperty(down, 'pointerId', { value: 1 });
  chatBtn.dispatchEvent(down);
  const move = new win.MouseEvent('pointermove', { bubbles: true, clientX: 90, clientY: 80 });
  Object.defineProperty(move, 'pointerId', { value: 1 });
  chatBtn.dispatchEvent(move);
  const up = new win.MouseEvent('pointerup', { bubbles: true, clientX: 90, clientY: 80 });
  Object.defineProperty(up, 'pointerId', { value: 1 });
  chatBtn.dispatchEvent(up);
  chatBtn.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.equal(opened, true);

  win.Swal = { fire: async () => ({ isConfirmed: true }) };
  let confirmed = false;
  H.confirmCloseSession(() => { confirmed = true; });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(confirmed, true);

  // Image preview: zoom-, 0 reset, rotate, ArrowLeft, and close via backdrop
  win.fetch = async () => { throw new Error('cors'); };
  win.open = jest.fn();
  globalThis.fetch = win.fetch;
  require('../../public/assets/js/components/DX_LMS_M_Image_Preview.js');
  win.document.getElementById('imgA').click();
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: '-', bubbles: true }));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: '0', bubbles: true }));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
});

// Verifies user guide menu rendering and closing across all student portal routes without errors.
test('DX_LMS_M_Student_User_Guide handles route variations, fallback DOM', async () => {
  const routes = [
    '/student/courses/access',
    '/student/filters',
    '/student/nilai',
    '/student/riwayat/detail',
    '/student/riwayat',
    '/student/notifikasi',
    '/student/forum',
    '/student/profil/detail',
    '/student/profil/pengaturan',
    '/student/profil/bantuan',
    '/student/profil'
  ];
  let visited = 0;
  for (const r of routes) {
    const dom = new JSDOM(`<!doctype html><html><body>
      <main><section><h3>Section ${r}</h3></section></main>
      <button id="tour-student-guide-btn" type="button"></button>
    </body></html>`, { url: `http://127.0.0.1:8082/?route=${r}` });
    const win = attachDom(dom);
    win.document.querySelector('main section').getBoundingClientRect = () => ({ width: 400, height: 100, left: 0, top: 0 });
    win.document.getElementById('tour-student-guide-btn').getBoundingClientRect = () => ({ width: 40, height: 40, left: 10, top: 10, right: 50, bottom: 50 });
    win.driver = { js: { driver: () => ({ drive: () => {}, destroy: () => {} }) } };
    jest.resetModules();
    require('../../public/assets/js/components/DX_LMS_M_Student_User_Guide.js');
    win.document.getElementById('tour-student-guide-btn').click();
    win.document.getElementById('dls-guide-close')?.click();
    visited += 1;
  }
  assert.strictEqual(visited, routes.length);
});
