// Tests for forum thread rendering/reply composer and student learning/grades filter edge cases.
import { jest, test } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function loadFresh(relPath) {
  jest.resetModules();
  return require(relPath);
}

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
  globalThis.FormData = win.FormData;
  globalThis.URL = win.URL;
  globalThis.URLSearchParams = win.URLSearchParams;
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
  return win;
}

// Verifies thread and reply rendering, empty reply validation error, Ctrl+Enter shortcut, and successful submission.
test('DX_LMS_M_Forum_Utils & DX_LMS_M_Forum_Thread_View cover thread', async () => {
  const origSetTimeout = globalThis.setTimeout;
  const msgs = [];
  const dom = new JSDOM('<!doctype html><html><body><div id="threadHost"><div data-thread-content></div></div></body></html>', {
    url: 'http://127.0.0.1:8082/?route=/student/forum'
  });
  const w = attachDom(dom);
  globalThis.URL.createObjectURL = () => 'blob:preview';
  globalThis.URL.revokeObjectURL = () => {};
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.DLS_FORM_PERSIST = { clearForm: () => {} };
  const host = w.document.getElementById('threadHost');
  try {
    loadFresh('../../public/assets/js/forum/DX_LMS_M_Forum_Utils.js');
    loadFresh('../../public/assets/js/forum/DX_LMS_M_Forum_Thread_View.js');

    const ctx = {
      root: host,
      apiBase: 'http://127.0.0.1:3001/api/v1',
      currentUserName: 'Dina',
      readOnly: false,
      isForumOpen: () => true,
      like: async () => {},
      request: async () => ({ ok: true }),
      refresh: async () => {},
      showMessage: (m, t) => msgs.push([m, t])
    };
    const thread = {
      thread_id: 9,
      status: 'visible',
      title: 'Diskusi LOTO',
      body: 'Bagaimana SOP padlock?',
      author_name: 'Raka',
      author_role: 'teacher',
      likes_count: 3,
      liked_by_me: false,
      attachment_path: '/uploads/forum/img.png',
      created_at: '2026-12-22T09:00:00Z'
    };
    const replies = [
      { reply_id: 11, body: 'Gunakan gembok personal.', author_name: 'Dina', author_role: 'student', likes_count: 1, liked_by_me: true, attachment_path: '/uploads/forum/r.png', created_at: '2026-12-22T10:00:00Z' },
      { reply_id: 12, body: 'Benar.', author_name: 'Raka', author_role: 'teacher', likes_count: 4, liked_by_me: false, created_at: '2026-12-22T11:00:00Z' }
    ];
    const ctrl = w.DlsForumThreadView.createThreadController(ctx);
    ctrl.renderThreadView({ thread, replies });

    const form = host.querySelector('form[data-forum-reply-form]');
    const ta = form.querySelector('textarea[name="body"]');
    form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => origSetTimeout(r, 10));
    assert.ok(msgs.some((x) => x[1] === 'error'));

    ta.value = 'Siap, terima kasih penjelasannya!';
    ta.dispatchEvent(new w.Event('input'));
    ta.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }));
    form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => origSetTimeout(r, 20));
    assert.ok(msgs.some((x) => x[1] === 'success'));
  } finally {
    w.close();
  }
});

// Verifies learning completionError toast display, empty curriculum search, and dark-mode grade filtering.
test('DX_LMS_T_Student_Learning & DX_LMS_T_Student_Nilai cover', () => {
  const errs = [];
  const domL = new JSDOM(`<!doctype html><html><body>
    <script id="dlsLearningConfig" type="application/json">${JSON.stringify({ needsTimerGate: false, completionError: 'Materi belum terbuka' })}</script>
    <div id="classroomHeaderWrap"><button id="toggleCurriculumBtn"></button><span id="toggleCurriculumLabel"></span></div>
    <div id="classroomSidebarSlot"></div>
    <div id="curriculumDropdown"><input id="curriculumSearchInput" value="zz_notfound"><div id="curriculumSearchEmpty" class="hidden"></div><div data-session-group data-session-title="M1"><a data-mat-item data-mat-title="Teks">T</a></div></div>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/learning' });
  const wL = attachDom(domL);
  wL.DLS = { error: (t, m) => errs.push([t, m]), success: () => {} };
  try {
    loadFresh('../../public/assets/js/pages/DX_LMS_T_Student_Learning.js');
    wL.document.getElementById('curriculumSearchInput').dispatchEvent(new wL.Event('input'));
    assert.ok(errs.some((e) => String(e[1]).includes('Materi belum terbuka')));
  } finally {
    wL.close();
  }

  const domN = new JSDOM(`<!doctype html><html><body class="dark">
    <input id="nilaiQuickSearch" value="zz"><input id="nilaiTableSearch" value="">
    <select id="nilaiCategoryFilter"><option value="all">all</option><option value="Wajib">Wajib</option></select>
    <select id="nilaiStatusFilter"><option value="all">all</option><option value="lulus">lulus</option></select>
    <select id="pageSizeSelect"><option value="10" selected>10</option></select>
    <button id="prevPageBtn"></button><button id="nextPageBtn"></button><span id="pageIndicator"></span>
    <span id="nilaiEmptyFilter" class="hidden"></span>
    <table><tbody>
      <tr class="grade-row" data-search="alpha" data-category="Wajib" data-status="lulus"><td>1</td></tr>
    </tbody></table>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/nilai' });
  const wN = attachDom(domN);
  wN.document.documentElement.classList.add('dark');
  try {
    loadFresh('../../public/assets/js/pages/DX_LMS_T_Student_Nilai.js');
    wN.document.getElementById('nilaiQuickSearch').dispatchEvent(new wN.Event('input'));
    assert.equal(wN.document.querySelector('.grade-row').style.display, 'none');
  } finally {
    wN.close();
  }
});
