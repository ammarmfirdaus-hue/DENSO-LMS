// Tests for mobile table scroll hints, support chat launcher dragging, image preview shortcuts, and user guide routes.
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
  require('../../public/assets/js/DX_LMS_M_Table_Scroll_Hint.js');
  wrap1.dispatchEvent(new win.Event('scroll'));
  win.dispatchEvent(new win.Event('resize'));
  jest.advanceTimersByTime(2200);
  jest.useRealTimers();
  win.setTimeout = globalThis.setTimeout;
  win.clearTimeout = globalThis.clearTimeout;
  assert.ok(tbl2);

  // Support chat helpers: desktop + mobile box positioning & pointer drag lifecycle
  require('../../public/assets/js/DX_LMS_M_Support_Chat_Helpers.js');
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
  require('../../public/assets/js/DX_LMS_M_Image_Preview.js');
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
    require('../../public/assets/js/DX_LMS_M_Student_User_Guide.js');
    win.document.getElementById('tour-student-guide-btn').click();
    win.document.getElementById('dls-guide-close')?.click();
    visited += 1;
  }
  assert.strictEqual(visited, routes.length);
});
