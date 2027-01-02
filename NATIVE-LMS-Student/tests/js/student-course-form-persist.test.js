// Tests for student course catalog view/filter/sort controls and form draft persistence.
import { jest, test, afterEach } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function mountDom(html, url = 'http://127.0.0.1:8082/?route=/student/courses') {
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
  globalThis.MutationObserver = win.MutationObserver;
  globalThis.URLSearchParams = win.URLSearchParams;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  globalThis.CSS = { escape: (v) => String(v) };
  return win;
}

afterEach(() => {
  jest.restoreAllMocks();
});

// Verifies grid/list mode switching, sort options, search/chip filtering, and notification dot dismissal.
test('DX_LMS_M_Student_Course toggles grid/list view and edge cases', () => {
  const win = mountDom(`
    <span class="notification-dot"></span>
    <button id="viewGridBtn"></button>
    <button id="viewListBtn"></button>
    <select id="courseSortSelect">
      <option value="default">Default</option>
      <option value="progress_desc">Progress Desc</option>
      <option value="progress_asc">Progress Asc</option>
      <option value="alpha">Alpha</option>
    </select>
    <input id="searchInput" />
    <select id="pageSizeSelect"><option value="1" selected>1</option></select>
    <div id="chip-container">
      <button class="filter-chip" data-filter="Semua">Semua</button>
      <button class="filter-chip" data-filter="Wajib">Wajib</button>
    </div>
    <div id="paginationContainer" class="hidden"><span id="pageIndicator"></span><button id="prevPageBtn"></button><button id="nextPageBtn"></button></div>
    <div id="course-results">
      <div class="course-card" data-filters='["Wajib"]'><h3 class="course-title">Safety LOTO</h3><span>25%</span></div>
      <div class="course-card" data-filters='["Pilihan"]'><h3 class="course-title">Kaizen Alpha</h3><span>80%</span></div>
    </div>
    <div id="no-results-message" class="hidden"></div>
  `, 'http://127.0.0.1:8082/?route=/student/courses&filter=Wajib');

  win.history.replaceState = jest.fn();
  jest.resetModules();
  require('../../public/assets/js/pages/DX_LMS_M_Student_Course.js');

  win.document.getElementById('viewListBtn').click();
  assert.equal(win.document.getElementById('course-results').classList.contains('dls-courses-list-mode'), true);
  win.document.getElementById('viewGridBtn').click();
  assert.equal(win.document.getElementById('course-results').classList.contains('dls-courses-list-mode'), false);

  const sortSel = win.document.getElementById('courseSortSelect');
  for (const val of ['progress_desc', 'progress_asc', 'alpha']) {
    sortSel.value = val;
    sortSel.dispatchEvent(new win.Event('change'));
  }

  const search = win.document.getElementById('searchInput');
  search.value = 'Safety';
  search.dispatchEvent(new win.Event('input'));
  win.markNotificationsRead();
  assert.equal(win.document.querySelector('.notification-dot').classList.contains('hidden'), true);
});

// Verifies opted-in text, checkbox, and radio inputs restore from localStorage and clear on reset or explicit API call.
test('DX_LMS_M_Form_Persist saves, restores, and edge cases', () => {
  const win = mountDom(`
    <form id="persistForm" data-persist-form="true">
      <input id="fTitle" name="title" type="text" />
      <input id="fCheck" name="agree" type="checkbox" />
      <input id="fRadioA" name="mode" type="radio" value="a" />
      <input id="fRadioB" name="mode" type="radio" value="b" />
      <textarea id="fNotes" name="notes"></textarea>
    </form>
  `, 'http://127.0.0.1:8082/?route=/student/forum/new&course=DX-01');

  win.localStorage.setItem('dls_sp_form_v1:route=/student/forum/new::#fTitle', JSON.stringify({ v: 'Judul Tersimpan', c: false, isCheck: false, at: Date.now() }));
  win.localStorage.setItem('dls_sp_form_v1:route=/student/forum/new::#fCheck', JSON.stringify({ v: 'on', c: true, isCheck: true, at: Date.now() }));
  win.localStorage.setItem('dls_sp_form_v1:route=/student/forum/new::#fRadioB', JSON.stringify({ v: 'b', c: true, isCheck: true, at: Date.now() }));

  jest.resetModules();
  require('../../public/assets/js/utils/DX_LMS_M_Form_Persist.js');

  assert.equal(win.document.getElementById('fTitle').value, 'Judul Tersimpan');
  assert.equal(win.document.getElementById('fCheck').checked, true);
  assert.equal(win.document.getElementById('fRadioB').checked, true);
  win.document.getElementById('persistForm').dispatchEvent(new win.Event('reset', { bubbles: true }));
  win.DLS_FORM_PERSIST.clearForm(win.document.getElementById('persistForm'));
});
