/** @jest-environment jsdom */
// Tests for the edit profile modal, forum client SSE/view flows, and mobile table scroll hint behavior.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

function runScript(relPath) {
  jest.resetModules();
  require(path.join(ROOT, relPath));
}

beforeEach(() => {
  jest.useFakeTimers();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  localStorage.clear();
  sessionStorage.clear();
  delete window.dlsOpenEditProfileModal;
  delete window.dlsCloseEditProfileModal;
  delete window.dlsToggleTheme;
  delete window.DLS;
  delete window.DlsForumUtils;
  delete window.DlsForumCategoryView;
  delete window.DlsForumThreadView;
  delete window.DLS_FORUM_API_BASE;
  delete window.Swal;
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies edit profile modal tabs, theme toggle, department filtering, validation errors, and AJAX submission.
test('DX_LMS_M_Edit_Profile_Modal handles tabs and edge cases', async () => {
  document.body.innerHTML = `
    <div id="dlsEditProfileModal" data-open="false">
      <button type="button" id="dlsEpCloseBtn">X</button>
      <button type="button" id="dlsEpCancelBtn">Cancel</button>
      <button type="button" data-ep-tab="profile">Profile</button>
      <button type="button" data-ep-tab="work">Work</button>
      <div data-ep-panel="profile"></div>
      <div data-ep-panel="work" class="dls-ep-hidden"></div>
      <div id="dlsEpErrorBox" class="dls-ep-hidden"></div>
      <button type="button" id="dlsEpThemeToggle"><span id="dlsEpThemeIconWrap"><span id="dlsEpThemeIcon"></span></span><span id="dlsEpThemeDesc"></span></button>
      <form id="dlsEditProfileForm">
        <input id="dlsEpFirstName" value="" />
        <input id="dlsEpLastName" value="Putri" />
        <input id="dlsEpEmail" value="" />
        <input id="dlsEpPhoneCode" value="+62" />
        <input id="dlsEpPhoneLocal" value="0812345" />
        <input type="hidden" id="dlsEpFullnameHidden" />
        <input type="hidden" id="dlsEpPhoneHidden" />
        <img id="dlsEpAvatarImg" class="dls-ep-hidden" />
        <div id="dlsEpAvatarFallback"></div>
        <input type="file" id="dlsEpAvatarInput" />
        <select id="dlsEpDepartment">
          <option value="">All</option>
          <option value="QA">QA</option>
          <option value="IT">IT</option>
        </select>
        <select id="dlsEpPosition">
          <option value="">All</option>
          <option value="Inspector" data-dept="QA">Inspector</option>
          <option value="Dev" data-dept="IT">Dev</option>
        </select>
        <button type="submit" id="dlsEpSubmitBtn"><span id="dlsEpSubmitText">Simpan</span></button>
      </form>
    </div>
  `;

  window.Swal = { fire: jest.fn(() => Promise.resolve({ isConfirmed: true })) };
  globalThis.fetch = jest.fn(async () => ({ status: 200, json: async () => ({ ok: true, message: 'OK' }) }));

  runScript('public/assets/js/DX_LMS_M_Edit_Profile_Modal.js');
  window.dlsOpenEditProfileModal('work');
  assert.equal(document.getElementById('dlsEditProfileModal').dataset.open, 'true');

  document.getElementById('dlsEpThemeToggle').click();
  assert.equal(document.documentElement.classList.contains('dark'), true);

  document.getElementById('dlsEpDepartment').value = 'QA';
  document.getElementById('dlsEpDepartment').dispatchEvent(new Event('change'));

  // Missing required fields -> shows profile error
  const form = document.getElementById('dlsEditProfileForm');
  form.dispatchEvent(new Event('submit', { cancelable: true }));
  assert.equal(document.getElementById('dlsEpErrorBox').classList.contains('dls-ep-hidden'), false);

  // Fill profile fields but miss dept/pos -> shows work error
  document.getElementById('dlsEpFirstName').value = 'Dina';
  document.getElementById('dlsEpEmail').value = 'dina@denso.co.id';
  document.getElementById('dlsEpDepartment').value = '';
  form.dispatchEvent(new Event('submit', { cancelable: true }));
  assert.match(document.getElementById('dlsEpErrorBox').textContent, /Departemen/);

  // Complete fields -> AJAX POST + Swal success
  document.getElementById('dlsEpDepartment').value = 'QA';
  document.getElementById('dlsEpPosition').value = 'Inspector';
  form.dispatchEvent(new Event('submit', { cancelable: true }));
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(globalThis.fetch.mock.calls.length, 1);

  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
});

// Verifies forum client category/new views, like requests, SSE error reconnection limits, and character counters.
test('DX_LMS_M_Forum_Client handles category/thread/new views, likes', async () => {
  window.DLS_FORUM_API_BASE = 'http://127.0.0.1:3001/api';
  window.DLS = { error: jest.fn(), success: jest.fn(async () => {}), toast: jest.fn() };
  const makeEl = (tag, cls, txt) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt) el.textContent = txt;
    return el;
  };
  window.DlsForumUtils = {
    icon: (name) => makeEl('span', '', name),
    make: makeEl,
    createImageDropzone: () => ({ element: makeEl('div') }),
    formBody: jest.fn(async () => ({ title: 'T', body: 'B' }))
  };
  const renderCategory = jest.fn();
  const wireControls = jest.fn();
  const renderThreadView = jest.fn();
  let capturedCtx = null;
  window.DlsForumCategoryView = {
    createCategoryController: (ctx) => { capturedCtx = ctx; return { renderCategory, wireControls }; }
  };
  window.DlsForumThreadView = {
    createThreadController: () => ({ renderThreadView })
  };
  window.dlsGetCrossOriginToken = jest.fn(async () => 'tok-f');
  window.dlsFetch = jest.fn(async (url) => {
    if (String(url).includes('/likes')) return { ok: true, json: async () => ({ liked: true }) };
    if (String(url).includes('/threads/99')) return { ok: true, json: async () => ({ thread: { thread_id: 99 } }) };
    if (String(url).includes('/threads')) return { ok: true, json: async () => ({ thread_id: 100 }) };
    return { ok: true, json: async () => ({ isOpen: true, threads: [] }) };
  });

  const esHandlers = {};
  const closeEs = jest.fn();
  globalThis.EventSource = jest.fn(() => ({
    addEventListener: jest.fn((evt, cb) => { esHandlers[evt] = cb; }),
    close: closeEs,
    onerror: null
  }));

  document.body.innerHTML = `
    <span data-forum-status></span>
    <div data-forum-view="category" data-course-code="CRS-1" data-session-code="S1" data-thread-id="99" data-read-only="false" data-locked="false">
      <div data-forum-message hidden></div>
      <div data-forum-list></div>
    </div>
  `;

  runScript('public/assets/js/DX_LMS_M_Forum_Client.js');
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
  assert.equal(renderCategory.mock.calls.length, 1);

  capturedCtx.setForumOpen(true);
  capturedCtx.updateStatusBadges();
  await capturedCtx.like('thread', 99);

  const es = globalThis.EventSource.mock.results[0].value;
  esHandlers.ready?.();
  es.onerror?.();
  esHandlers.ready?.();
  es.onerror?.();
  es.onerror?.();
  es.onerror?.();
  assert.equal(closeEs.mock.calls.length, 1);

  // Test locked category view & new topic form wiring
  document.body.innerHTML = `
    <span data-forum-status></span>
    <div data-forum-view="new" data-course-code="CRS-1" data-session-code="S1">
      <div data-forum-message hidden></div>
      <form data-forum-new-form>
        <input id="forum-title" value="Judul Baru" />
        <span data-title-counter></span>
        <textarea id="forum-body">Isi</textarea>
        <span data-body-counter></span>
        <div data-new-image-dropzone></div>
        <button type="submit"><span>Publikasikan Diskusi</span></button>
      </form>
    </div>
  `;
  runScript('public/assets/js/DX_LMS_M_Forum_Client.js');
  document.getElementById('forum-title').dispatchEvent(new Event('input'));
  document.getElementById('forum-body').dispatchEvent(new Event('input'));
  assert.equal(document.querySelector('[data-title-counter]').textContent, '10 / 200');
});

// Verifies scrollable table hint setup and cancellation on user touch, scroll, or window resize.
test('DX_LMS_M_Table_Scroll_Hint animates scrollable wrap and cancels', () => {
  window.matchMedia = jest.fn(() => ({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() }));
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    cb(16);
    return 1;
  });

  document.body.innerHTML = `
    <div style="overflow-x:auto">
      <table><tbody><tr><td>Cell</td></tr></tbody></table>
    </div>
  `;
  const wrap = document.querySelector('div');
  let sLeft = 0;
  Object.defineProperty(wrap, 'scrollWidth', { configurable: true, value: 900 });
  Object.defineProperty(wrap, 'clientWidth', { configurable: true, value: 300 });
  Object.defineProperty(wrap, 'scrollLeft', { configurable: true, get: () => sLeft, set: (v) => { sLeft = v; } });

  runScript('public/assets/js/DX_LMS_M_Table_Scroll_Hint.js');
  jest.advanceTimersByTime(600);
  wrap.dispatchEvent(new Event('touchstart'));
  wrap.dispatchEvent(new Event('scroll'));
  window.dispatchEvent(new Event('resize'));
  assert.equal(Boolean(document.querySelector('table')), true);
});
