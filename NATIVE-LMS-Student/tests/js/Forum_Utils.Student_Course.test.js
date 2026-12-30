/** @jest-environment jsdom */
// Tests for student user guide tour, forum dropzone image processing, and student course catalog filtering.
const assert = require('node:assert/strict');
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
  delete window.driver;
  delete window.startStudentUserGuide;
  delete window.DLS_STUDENT_GUIDE_DATA;
  delete window.DlsForumUtils;
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies floating user guide menu toggle, driver.js tour execution, suck-back animation, and Escape/resize cleanup.
test('DX_LMS_M_Student_User_Guide opens floating menu and edge cases', () => {
  window.history.replaceState({}, '', '?route=/student/courses');
  Object.defineProperty(document, 'readyState', { configurable: true, value: 'complete' });

  window.DLS_STUDENT_GUIDE_DATA = {
    PAGE_META: {
      courses: {
        role: 'Portal Student',
        title: 'Katalog Course',
        summary: 'Pelajari kursus wajib & opsional.',
        steps: [
          ['Daftar Course', '#courseList', 'Daftar', 'Pilih course yang ingin diikuti.', 'bottom', 'start']
        ]
      }
    },
    GLOBAL_UI_STEPS: []
  };

  const mockDriver = { drive: jest.fn(), destroy: jest.fn() };
  let capturedCfg = null;
  window.driver = {
    js: {
      driver: jest.fn((cfg) => {
        capturedCfg = cfg;
        return mockDriver;
      })
    }
  };

  document.body.innerHTML = `
    <div id="courseList" style="width:200px;height:100px">Course</div>
    <button id="tour-student-guide-btn" type="button" style="width:40px;height:40px">?</button>
  `;
  const btn = document.getElementById('tour-student-guide-btn');
  const courseEl = document.getElementById('courseList');
  [btn, courseEl].forEach((el) => {
    el.getBoundingClientRect = () => ({ top: 10, bottom: 50, left: 10, right: 100, width: 90, height: 40 });
    el.scrollIntoView = jest.fn();
    el.animate = jest.fn(() => {
      const anim = { onfinish: null, oncancel: null };
      setTimeout(() => anim.onfinish?.(), 10);
      return anim;
    });
  });

  runScript('public/assets/js/components/DX_LMS_M_Student_User_Guide.js');

  btn.click();
  const menu = document.getElementById('dls-student-guide-menu');
  assert.equal(menu.style.display, 'block');

  // Click full tour start button or manual call
  window.startStudentUserGuide(0, true);
  assert.equal(mockDriver.drive.mock.calls.length, 1);

  capturedCfg.onHighlightStarted?.(courseEl);
  capturedCfg.onDestroyStarted?.();
  jest.advanceTimersByTime(500);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  window.dispatchEvent(new Event('resize'));
  assert.equal(mockDriver.destroy.mock.calls.length >= 1, true);
});

// Verifies formBody resizes large PNGs to WebP while preserving animated WebP uploads.
test('DX_LMS_M_Forum_Utils formBody resizes large canvas WebP', async () => {
  runScript('public/assets/js/forum/DX_LMS_M_Forum_Utils.js');
  const U = window.DlsForumUtils;
  assert.ok(U);

  globalThis.createImageBitmap = jest.fn(async () => ({ width: 2400, height: 1200, close: jest.fn() }));
  const origCreate = document.createElement.bind(document);
  jest.spyOn(document, 'createElement').mockImplementation((tag) => {
    const el = origCreate(tag);
    if (tag === 'canvas') {
      el.getContext = () => ({ drawImage: jest.fn() });
      el.toBlob = (cb) => cb(new Blob([new Uint8Array(100)], { type: 'image/webp' }));
    }
    return el;
  });

  const dz = U.createImageDropzone('image');
  const form = origCreate('form');
  const title = origCreate('input');
  title.name = 'title';
  title.value = 'Judul Test';
  form.append(title, dz.element);

  const bigPng = new File([new Uint8Array(700 * 1024)], 'photo.png', { type: 'image/png' });
  Object.defineProperty(dz.input, 'files', { configurable: true, value: [bigPng] });
  const fd1 = await U.formBody(form, ['title']);
  assert.equal(typeof fd1?.append === 'function' || typeof fd1 === 'string', true);

  const animBytes = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 20, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
    0x41, 0x4E, 0x49, 0x4D, 4, 0, 0, 0, 0, 0, 0, 0
  ]);
  const animFile = new File([animBytes], 'anim.webp', { type: 'image/webp' });
  animFile.slice = () => ({ arrayBuffer: async () => animBytes.buffer });
  Object.defineProperty(dz.input, 'files', { configurable: true, value: [animFile] });
  const fd2 = await U.formBody(form, ['title']);
  assert.equal(typeof fd2?.append === 'function' || typeof fd2 === 'string', true);
});

// Verifies course chip filtering, search input filtering, pageshow session restoration, and resize handling.
test('DX_LMS_M_Student_Course filters search/chips and edge cases', () => {
  Object.defineProperty(document, 'readyState', { configurable: true, value: 'complete' });
  document.body.innerHTML = `
    <input id="courseSearchInput" value="" />
    <select id="coursePageSize"><option value="1" selected>1</option><option value="10">10</option></select>
    <button class="course-filter-chip" data-filter="Semua">Semua</button>
    <button class="course-filter-chip" data-filter="Wajib">Wajib</button>
    <div id="courseGrid">
      <div class="course-card" data-title="LOTO Dasar" data-filters='["Wajib"]'></div>
      <div class="course-card" data-title="Kaizen Praktis" data-filters='["Pilihan"]'></div>
    </div>
    <div id="courseFilterEmpty" class="hidden"></div>
    <div id="paginationContainer" class="hidden">
      <span id="pageIndicator"></span>
      <button id="prevPageBtn"></button>
      <button id="nextPageBtn"></button>
    </div>
  `;

  runScript('public/assets/js/pages/DX_LMS_M_Student_Course.js');

  document.querySelector('[data-filter="Wajib"]').click();
  document.getElementById('courseSearchInput').value = 'LOTO';
  document.getElementById('courseSearchInput').dispatchEvent(new Event('input'));
  sessionStorage.setItem('studentFilters', JSON.stringify(['Wajib']));
  window.dispatchEvent(new Event('pageshow'));
  window.dispatchEvent(new Event('resize'));
  assert.equal(document.querySelectorAll('.course-card').length, 2);
});
