/** @jest-environment jsdom */
// Tests for form persistence scopes, mobile table scroll hints, and IndexedDB-backed quiz draft restoration.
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
  delete window.DLS_FORM_PERSIST;
  delete window.DlsQuizDrafts;
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies scoped draft TTL expiration, radio/select restoration, search clear buttons, MutationObserver, and clear helpers.
test('DX_LMS_M_Form_Persist covers scopes and edge cases', async () => {
  window.history.replaceState({}, '', '/?route=/student/courses&id=DX-01');
  localStorage.setItem('dls_sp_form_v1:custom:scoped::#staleKey', JSON.stringify({
    v: 'expired',
    c: false,
    at: Date.now() - 10 * 24 * 60 * 60 * 1000
  }));
  localStorage.setItem('dls_sp_form_v1:custom:scoped::name:level', JSON.stringify({
    v: 'B',
    c: false,
    at: Date.now()
  }));

  document.body.innerHTML = `
    <main data-persist-scope="scoped">
      <form id="pForm">
        <div class="sn-toolbar">
          <input id="searchBox" type="search" value="awal" />
          <input id="filterBox" type="text" placeholder="Cari sesuatu" value="" />
        </div>
        <input id="staleKey" type="text" value="" />
        <input type="text" aria-label="NoIdField" value="" />
        <input type="radio" name="opt" value="1" />
        <input type="radio" name="opt" value="2" />
        <select name="level">
          <option value="A">A</option>
          <option value="B">B</option>
        </select>
        <div role="dialog" id="dlgModal">
          <input id="dlgInput" type="text" data-persist-key="customDlg" value="" />
        </div>
        <button type="submit">Kirim</button>
      </form>
    </main>
  `;

  // Capture trusted input/change handlers cleanly without mutating native Event.isTrusted
  const capturedDoc = {};
  const origAdd = document.addEventListener.bind(document);
  jest.spyOn(document, 'addEventListener').mockImplementation((type, fn, opts) => {
    if ((type === 'change' || type === 'input') && typeof fn === 'function') capturedDoc[type] = fn;
    return origAdd(type, fn, opts);
  });

  runScript('public/assets/js/utils/DX_LMS_M_Form_Persist.js');
  expect(document.querySelector('select[name="level"]').value).toBe('B');
  expect(localStorage.getItem('dls_sp_form_v1:custom:scoped::#staleKey')).toBeNull();

  // Trusted input/change events on text & radio
  const radio2 = document.querySelectorAll('input[type="radio"]')[1];
  radio2.checked = true;
  capturedDoc.change?.({ isTrusted: true, target: radio2 });
  const dlgInput = document.getElementById('dlgInput');
  dlgInput.value = 'isi modal';
  capturedDoc.input?.({ isTrusted: true, target: dlgInput });
  expect(JSON.parse(localStorage.getItem('dls_sp_form_v1:custom:scoped::name:opt:2')).c).toBe(true);

  const searchInput = document.getElementById('searchBox');
  const clearBtn = searchInput.parentElement.querySelector('[data-dls-search-clear="true"]');
  expect(clearBtn).not.toBeNull();
  clearBtn.click();
  expect(searchInput.value).toBe('');

  searchInput.value = 'halo';
  searchInput.dispatchEvent(new Event('input', { bubbles: true }));
  searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  expect(searchInput.value).toBe('');

  // Dynamic node via MutationObserver + timers
  const dyn = document.createElement('input');
  dyn.type = 'search';
  dyn.id = 'dynSearch';
  document.getElementById('pForm').appendChild(dyn);
  await Promise.resolve();
  jest.advanceTimersByTime(250);
  expect(dyn.dataset.dlsSearchClearBound).toBe('1');

  // Form reset & valid submit & clear helpers
  const form = document.getElementById('pForm');
  form.dispatchEvent(new Event('reset', { bubbles: true }));
  form.checkValidity = () => true;
  form.dispatchEvent(new Event('submit', { bubbles: true }));
  window.DLS_FORM_PERSIST.clearElement(dyn);
  window.DLS_FORM_PERSIST.clearScope('custom:scoped');
  expect(Object.keys(localStorage).filter((k) => k.includes('custom:scoped'))).toHaveLength(0);
});

// Verifies mobile table scroll nudge triggers via IntersectionObserver/rAF and cancels on touch or resize.
test('DX_LMS_M_Table_Scroll_Hint triggers mobile scroll nudge via', () => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: jest.fn((q) => ({
      matches: q.includes('max-width: 1023px'),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn()
    }))
  });

  let ioCallback = null;
  globalThis.IntersectionObserver = jest.fn((cb) => {
    ioCallback = cb;
    return { observe: jest.fn(), disconnect: jest.fn() };
  });
  let nowMs = 0;
  jest.spyOn(performance, 'now').mockImplementation(() => nowMs);
  const rafQueue = [];
  window.requestAnimationFrame = jest.fn((cb) => {
    rafQueue.push(cb);
    return rafQueue.length;
  });
  window.cancelAnimationFrame = jest.fn();

  document.body.innerHTML = `
    <article class="dls-article-content">
      <div>
        <table aria-label="Tabel Nilai">
          <thead><tr><th>Modul</th><th>Skor</th></tr></thead>
          <tbody><tr><td>M1</td><td>90</td></tr><tr><td>M2</td><td>95</td></tr></tbody>
        </table>
      </div>
    </article>
  `;
  const wrap = document.querySelector('article > div');
  Object.defineProperty(wrap, 'scrollWidth', { configurable: true, value: 900 });
  Object.defineProperty(wrap, 'clientWidth', { configurable: true, value: 320 });
  wrap.getBoundingClientRect = () => ({ width: 320, height: 180, left: 0, right: 320, top: 20, bottom: 200 });

  runScript('public/assets/js/utils/DX_LMS_M_Table_Scroll_Hint.js');
  expect(wrap.getAttribute('data-dls-can-scroll-right')).toBe('true');
  expect(typeof ioCallback).toBe('function');

  ioCallback([{ isIntersecting: true, intersectionRatio: 0.5 }]);
  expect(wrap.dataset.dlsTableNudged).toBe('1');
  for (const t of [50, 350, 700, 950, 1400]) {
    nowMs = t;
    const cb = rafQueue.shift();
    if (cb) cb(nowMs);
  }
  expect(wrap.scrollLeft).toBe(0);

  delete wrap.dataset.dlsTableNudged;
  sessionStorage.clear();
  window.dispatchEvent(new Event('resize'));
  jest.advanceTimersByTime(100);
  if (ioCallback) ioCallback([{ isIntersecting: true, intersectionRatio: 0.5 }]);
  wrap.dispatchEvent(new Event('touchstart', { bubbles: true }));
  expect(wrap.dataset.dlsTableNudged).toBe('1');
});

// Verifies quiz radio, essay, and IndexedDB file upload persistence, PDF/image previews, and draft cleanup.
test('DX_LMS_T_Quiz_Drafts persists and restores radio and edge cases', async () => {
  jest.useRealTimers();
  const storeMap = new Map();
  globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock-pdf');
  globalThis.URL.revokeObjectURL = jest.fn();

  globalThis.DataTransfer = class {
    constructor() {
      this._files = [];
      this.items = { add: (f) => this._files.push(f) };
    }
    get files() { return this._files; }
  };

  window.indexedDB = {
    open: jest.fn(() => {
      const req = {
        result: {
          objectStoreNames: { contains: () => false },
          createObjectStore: jest.fn(),
          transaction: () => {
            const tx = { oncomplete: null, onerror: null, objectStore: () => store };
            const store = {
              put: (val, k) => {
                storeMap.set(k, val);
                Promise.resolve().then(() => tx.oncomplete && tx.oncomplete());
              },
              delete: (k) => {
                storeMap.delete(k);
                Promise.resolve().then(() => tx.oncomplete && tx.oncomplete());
              },
              get: (k) => {
                const gr = { result: storeMap.get(k), onsuccess: null, onerror: null };
                Promise.resolve().then(() => gr.onsuccess && gr.onsuccess());
                return gr;
              },
              openCursor: () => {
                const keys = Array.from(storeMap.keys());
                let idx = 0;
                const cr = { onsuccess: null };
                const step = () => {
                  const key = keys[idx];
                  const cursor = key !== undefined ? {
                    key,
                    delete: () => storeMap.delete(key),
                    continue: () => { idx += 1; step(); }
                  } : null;
                  if (cr.onsuccess) cr.onsuccess({ target: { result: cursor } });
                  if (!cursor && tx.oncomplete) tx.oncomplete();
                };
                Promise.resolve().then(step);
                return cr;
              }
            };
            return tx;
          }
        },
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null
      };
      Promise.resolve().then(() => {
        if (req.onupgradeneeded) req.onupgradeneeded();
        if (req.onsuccess) req.onsuccess();
      });
      return req;
    })
  };

  runScript('public/assets/js/pages/exambro/DX_LMS_T_Quiz_Drafts.js');
  const mgr = window.DlsQuizDrafts.create('draft:quiz:7');

  document.body.innerHTML = `
    <form id="qf">
      <div class="qcard" data-question-type="pg">
        <input type="radio" name="q1" value="A" />
        <input type="radio" name="q1" value="B" />
      </div>
      <div class="qcard" data-question-type="essay">
        <textarea name="q2"></textarea>
      </div>
      <input type="file" name="up1" data-file-preview-target="prevBox" />
      <div id="prevBox" data-blob-url="blob:old" style="display:none"></div>
    </form>
  `;

  const fi = document.querySelector('input[type="file"]');
  Object.defineProperty(fi, 'files', { configurable: true, writable: true, value: [] });
  localStorage.setItem('draft:quiz:7', JSON.stringify({ step: 2, answers: { q1: 'B', q2: 'Jawaban lengkap' } }));
  const pdfFile = new File(['%PDF-1.4'], 'lampiran.pdf', { type: 'application/pdf' });
  await mgr.idbSetFile('up1', pdfFile);

  let restoredStep = 0;
  await mgr.restoreDraft(document.getElementById('qf'), document.querySelectorAll('.qcard'), (s) => {
    restoredStep = s;
  });
  expect(restoredStep).toBe(2);
  expect(document.querySelector('textarea[name="q2"]').value).toBe('Jawaban lengkap');
  expect(document.getElementById('prevBox').innerHTML).toContain('lampiran.pdf');

  const imgFile = new File(['imgbytes'], 'foto.png', { type: 'image/png' });
  mgr.renderFilePreview(fi, imgFile);
  mgr.renderFilePreview(fi, null);
  expect(document.getElementById('prevBox').style.display).toBe('none');

  mgr.clearCompletedAttemptDrafts();
  await mgr.clearAllDraftData();
  expect(localStorage.getItem('draft:quiz:7')).toBeNull();
});
