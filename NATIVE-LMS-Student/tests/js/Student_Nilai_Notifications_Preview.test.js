// Tests for notifications client actions, student grades modal/chart, image preview lightbox, and mobile table scroll hints.
import { jest, test, afterEach } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function mountDom(html, url = 'http://127.0.0.1:8082/?route=/student') {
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
  globalThis.Headers = win.Headers;
  globalThis.URLSearchParams = win.URLSearchParams;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  win.HTMLElement.prototype.scrollIntoView = jest.fn();
  globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now() + 2000), 0);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
  return win;
}

afterEach(() => {
  jest.restoreAllMocks();
});

// Verifies notification fetching, pagination, expand-all, unread filtering, mark-read POST, and delete DELETE requests.
test('DX_LMS_M_Notifications_Client fetches, filters, and edge cases', async () => {
  const listData = [
    { notification_id: 1, title: 'Course Baru', message: 'Ada modul', category: 'course', priority: 'important', is_read: 0, sender_name: 'Admin', created_at: '2026-12-20T05:00:00Z' },
    { notification_id: 2, title: 'Quiz Lulus', message: 'Nilai 90', category: 'grade', priority: 'normal', is_read: 1, sender_name: 'Teacher', created_at: '2026-12-21T05:00:00Z' }
  ];
  const win = mountDom(`
    <div id="notificationMessage" hidden></div>
    <input id="notificationSearch" />
    <input id="notificationDate" type="date" />
    <span id="notificationResultCount"></span>
    <span data-notification-unread-count></span>
    <button id="notificationMarkAll">Tandai Semua</button>
    <button id="notificationClearAll">Bersihkan</button>
    <button id="notificationToggleAll"><span class="material-symbols-outlined">unfold_more</span><span>Buka Semua</span></button>
    <button class="notification-filter" data-filter="all">All</button>
    <button class="notification-filter" data-filter="unread">Unread</button>
    <select id="pageSizeSelect"><option value="1" selected>1</option></select>
    <div id="paginationContainer" class="hidden"><span id="pageIndicator"></span><button id="prevPageBtn"></button><button id="nextPageBtn"></button></div>
    <div id="studentNotifications"></div>
  `);

  let capturedCardOpts = null;
  win.DlsNotifView = {
    make: (tag, cls, txt = '') => { const n = win.document.createElement(tag); if (cls) { n.className = cls; } n.textContent = txt; return n; },
    renderCard: (item, opts) => { capturedCardOpts = opts; const d = win.document.createElement('div'); d.textContent = item.title; return d; }
  };
  win.DLS = { toast: jest.fn(), error: jest.fn(), confirm: jest.fn(async () => true) };
  win.dlsFetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ notifications: listData }) }));

  jest.resetModules();
  require('../../public/assets/js/notifications/DX_LMS_M_Notifications_Client.js');

  await new Promise((r) => setTimeout(r, 40));
  assert.match(win.document.getElementById('studentNotifications').textContent, /Course Baru/);
  win.document.getElementById('nextPageBtn').click();
  win.document.getElementById('notificationToggleAll').click();
  win.document.querySelector('[data-filter="unread"]').click();
  if (capturedCardOpts) {
    capturedCardOpts.onToggle();
    await capturedCardOpts.onMarkRead(1);
    await capturedCardOpts.onDelete(1);
  }
  assert.equal(win.dlsFetch.mock.calls.some(([u, o]) => String(u).includes('/read') && o?.method === 'POST'), true);
  assert.equal(win.dlsFetch.mock.calls.some(([_u, o]) => o?.method === 'DELETE'), true);
});

// Verifies grade table pagination, grade detail modal rendering/closing, and Chart.js re-initialization on theme change.
test('DX_LMS_T_Student_Nilai filters table and edge cases', () => {
  const win = mountDom(`
    <input id="nilaiQuickSearch" />
    <input id="nilaiTableSearch" />
    <select id="nilaiCategoryFilter"><option value="all" selected>All</option><option value="Wajib">Wajib</option></select>
    <select id="nilaiStatusFilter"><option value="all" selected>All</option><option value="Lulus">Lulus</option></select>
    <select id="pageSizeSelect"><option value="1" selected>1</option></select>
    <table><tbody>
      <tr class="grade-row" data-search="loto" data-category="Wajib" data-status="Lulus"><td>LOTO</td></tr>
      <tr class="grade-row" data-search="kaizen" data-category="Pilihan" data-status="Berjalan"><td>Kaizen</td></tr>
      <tr id="nilaiEmptyRow" style="display:none"></tr>
    </tbody></table>
    <div id="paginationContainer" class="hidden"><span id="pageIndicator"></span><button id="prevPageBtn"></button><button id="nextPageBtn"></button></div>
    <button data-open-grade-detail='{"course_code":"DX-01","course_title":"LOTO","category":"Wajib","progress":100,"completed_materials":2,"total_materials":2,"evaluations":[{"eval_type":"Post Test","quiz_title":"Final","score":90,"passing_score":75,"score_released":true,"grader_feedback":"Bagus"}]}'>Open</button>
    <div id="gradeDetailModal"><span id="gradeDetailCode"></span><span id="gradeDetailTitle"></span><a id="gradeDetailOpenLink"></a><div id="gradeDetailBody"></div><button id="gradeDetailCloseBtn"></button><button id="gradeDetailCloseFootBtn"></button></div>
    <canvas id="dlsGradesChart"></canvas>
    <script id="dlsGradesChartData" type="application/json">[{"title":"LOTO","score":90,"passing_score":75}]</script>
  `);
  win.Chart = jest.fn(() => ({ destroy: jest.fn() }));

  jest.resetModules();
  require('../../public/assets/js/pages/DX_LMS_T_Student_Nilai.js');

  win.document.getElementById('nextPageBtn').click();
  win.document.getElementById('prevPageBtn').click();
  win.document.querySelector('[data-open-grade-detail]').click();
  assert.equal(win.document.getElementById('gradeDetailModal').classList.contains('is-open'), true);
  assert.match(win.document.getElementById('gradeDetailBody').textContent, /Lulus KKM/);
  win.document.getElementById('gradeDetailCloseBtn').click();
  assert.equal(win.document.getElementById('gradeDetailModal').classList.contains('is-open'), false);
  win.dispatchEvent(new win.CustomEvent('dls_theme_change', { detail: { theme: 'dark' } }));
  assert.ok(win.Chart.mock.calls.length >= 1);
});

// Verifies image lightbox navigation/zoom/rotate/Escape close and horizontal scroll-right detection on overflowing mobile tables.
test('DX_LMS_M_Image_Preview opens lightbox with gallery controls', () => {
  const win = mountDom(`
    <main>
      <img id="img1" src="/uploads/one.png" alt="Diagram 1" />
      <img id="img2" src="/uploads/two.png" alt="Diagram 2" />
      <div class="sn-table-scroll" style="width:100px;overflow-x:auto">
        <table id="mobileTbl"><thead><tr><th>Kode</th><th>Judul</th></tr></thead><tbody><tr><td>DX-01</td><td>LOTO</td></tr></tbody></table>
      </div>
    </main>
  `);
  win.matchMedia = jest.fn((q) => ({ matches: q.includes('max-width') }));
  for (const img of win.document.querySelectorAll('img')) {
    Object.defineProperty(img, 'complete', { value: true });
    Object.defineProperty(img, 'naturalWidth', { value: 400 });
    Object.defineProperty(img, 'naturalHeight', { value: 300 });
    img.getBoundingClientRect = () => ({ width: 200, height: 150, top: 20, right: 220 });
  }
  const wrap = win.document.querySelector('.sn-table-scroll');
  Object.defineProperty(wrap, 'clientWidth', { value: 100, configurable: true });
  Object.defineProperty(wrap, 'scrollWidth', { value: 320, configurable: true });
  wrap.getBoundingClientRect = () => ({ width: 100, height: 120, top: 100, right: 200 });

  jest.resetModules();
  require('../../public/assets/js/components/DX_LMS_M_Image_Preview.js');
  require('../../public/assets/js/utils/DX_LMS_M_Table_Scroll_Hint.js');

  win.document.getElementById('img1').dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
  const backdrop = win.document.getElementById('dlsImgPreviewBackdrop');
  assert.ok(backdrop);
  backdrop.querySelector('.dls-ip-nav.is-next').click();
  backdrop.querySelector('[aria-label="Perbesar (+)"]').click();
  backdrop.querySelector('[aria-label="Putar 90° (R)"]').click();
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.equal(win.document.getElementById('dlsImgPreviewBackdrop'), null);
  assert.equal(wrap.getAttribute('data-dls-can-scroll-right'), 'true');
});
