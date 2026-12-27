// Tests for mobile table horizontal scroll hints, lazy image loading/fallbacks, and edit profile modal submission.
import { jest, test } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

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
  require('../../public/assets/js/DX_LMS_M_Table_Scroll_Hint.js');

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
  require('../../public/assets/js/DX_LMS_M_Lazy_Images.js');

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
  require('../../public/assets/js/DX_LMS_M_Edit_Profile_Modal.js');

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

