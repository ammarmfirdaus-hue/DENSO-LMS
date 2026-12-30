// Tests for course session list search/pagination/accordions and content image lightbox preview.
import { jest, test } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function setupDom(html) {
  const dom = new JSDOM(html, { url: 'http://127.0.0.1:8082/?route=/student/course/detail&id=DX-K3-001' });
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
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  return win;
}

// Verifies session card search filtering, page size and prev/next pagination, empty state reset, and accordion toggling.
test('DX_LMS_M_Session_List toggles accordions, searches, and edge cases', () => {
  const cardsHtml = Array.from({ length: 18 }, (_, i) =>
    `<div class="session-card" data-title="Sesi ${i + 1}">Sesi ${i + 1} ${i === 17 ? 'Khusus LOTO' : 'Dasar'}<button aria-expanded="true"></button><div id="sess_${i + 1}">Body<span id="sess_${i + 1}_chev"></span></div></div>`
  ).join('');
  const win = setupDom(`<!doctype html><html><body>
    <main>
      <input id="sessSearch" />
      <span id="sessCount"></span>
      <div id="sessEmpty" class="hidden">Kosong</div>
      <button id="sessReset" type="button">Reset</button>
      <select id="pageSizeSelect"><option value="15">15</option><option value="5">5</option></select>
      <div id="paginationContainer" class="hidden">
        <span id="pageIndicator"></span>
        <button id="prevPageBtn" type="button">Prev</button>
        <button id="nextPageBtn" type="button">Next</button>
      </div>
      ${cardsHtml}
    </main>
  </body></html>`);

  jest.resetModules();
  require('../../public/assets/js/components/DX_LMS_M_Session_List.js');

  win.dlsInitSessionList({
    searchId: 'sessSearch',
    countId: 'sessCount',
    emptyId: 'sessEmpty',
    resetId: 'sessReset',
    cardSelector: '.session-card'
  });

  assert.equal(win.document.getElementById('sessCount').textContent, 'Menampilkan 18 sesi');
  assert.equal(win.document.getElementById('pageIndicator').textContent, 'Halaman 1 dari 2');
  assert.equal(win.document.getElementById('prevPageBtn').disabled, true);
  assert.equal(win.document.getElementById('nextPageBtn').disabled, false);

  win.document.getElementById('nextPageBtn').click();
  assert.equal(win.document.getElementById('pageIndicator').textContent, 'Halaman 2 dari 2');
  win.document.getElementById('prevPageBtn').click();
  assert.equal(win.document.getElementById('pageIndicator').textContent, 'Halaman 1 dari 2');

  const sizeSel = win.document.getElementById('pageSizeSelect');
  sizeSel.value = '5';
  sizeSel.dispatchEvent(new win.Event('change'));
  assert.equal(win.document.getElementById('pageIndicator').textContent, 'Halaman 1 dari 4');

  const search = win.document.getElementById('sessSearch');
  search.value = 'khusus loto';
  search.dispatchEvent(new win.Event('input'));
  assert.equal(win.document.getElementById('sessCount').textContent, 'Ditemukan 1 dari 18 sesi');

  search.value = 'tidak_ada_sesi_xyz';
  search.dispatchEvent(new win.Event('input'));
  assert.equal(win.document.getElementById('sessEmpty').classList.contains('hidden'), false);

  win.document.getElementById('sessReset').click();
  assert.equal(win.document.getElementById('sessCount').textContent, 'Menampilkan 18 sesi');

  win.toggleSessionCard('sess_1');
  assert.equal(win.document.getElementById('sess_1').classList.contains('hidden'), true);
  win.toggleSessionCard('sess_1');
  assert.equal(win.document.getElementById('sess_1').classList.contains('hidden'), false);
});

// Verifies content images open the zoomable/rotatable lightbox modal while brand logos are ignored.
test('DX_LMS_M_Image_Preview opens lightbox for content images and skips', () => {
  const win = setupDom(`<!doctype html><html><body>
    <header><img id="brandLogo" src="/assets/img/icon/denso-vector-logo.png" alt="Logo DENSO" /></header>
    <main>
      <img id="chart1" src="https://example.com/a.webp" alt="Diagram LOTO" />
      <img id="chart2" src="https://example.com/b.webp" alt="Flowchart 5S" />
    </main>
  </body></html>`);

  for (const id of ['brandLogo', 'chart1', 'chart2']) {
    const img = win.document.getElementById(id);
    Object.defineProperty(img, 'complete', { value: true, configurable: true });
    Object.defineProperty(img, 'naturalWidth', { value: 640, configurable: true });
    Object.defineProperty(img, 'naturalHeight', { value: 480, configurable: true });
    img.getBoundingClientRect = () => ({ width: 320, height: 240, top: 0, left: 0 });
  }

  jest.resetModules();
  require('../../public/assets/js/components/DX_LMS_M_Image_Preview.js');

  win.document.getElementById('brandLogo').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  assert.equal(win.document.querySelector('[data-dls-image-preview-modal]'), null);

  win.document.getElementById('chart1').dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  const modal = win.document.querySelector('[data-dls-image-preview-modal]');
  assert.ok(modal);

  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight' }));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: '+' }));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'r' }));
  win.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape' }));
});

