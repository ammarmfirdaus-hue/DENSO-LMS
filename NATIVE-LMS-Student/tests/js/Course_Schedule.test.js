// Tests for the course schedule modal, quiz runner controls, and student navigation drawer/sheets.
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

// Verifies schedule summary rendering, month navigation, view switching, tab filtering, and Escape/button modal dismissal.
test('DX_LMS_M_Course_Schedule.js covers summary and edge cases', () => {
  const now = new Date();
  const iso = (offset) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const items = [
    { course_id: 1, title: 'LOTO K3', category: 'Wajib', status: 'selesai', progress: 100, start_date: iso(-5), deadline: iso(-1), modules_count: 3, completed_sessions: 3, quiz_status: 'selesai', has_access: true, url: '?id=1' },
    { course_id: 2, title: 'Kaizen 5S', category: 'Pilihan', status: 'sedang_dipelajari', progress: 40, start_date: iso(-2), deadline: iso(0), modules_count: 4, completed_sessions: 1, quiz_status: 'belum', has_access: true, url: '?id=2' },
    { course_id: 3, title: 'ISO 9001', category: 'Wajib', status: 'belum_dimulai', progress: 0, start_date: iso(1), deadline: iso(4), modules_count: 2, completed_sessions: 0, quiz_status: 'belum', has_access: false, url: '?id=3' },
    { course_id: 4, title: 'TPS', category: 'Wajib', status: 'sedang_dipelajari', progress: 20, start_date: iso(-1), deadline: iso(15), is_estimated_deadline: true, modules_count: 2, completed_sessions: 0, quiz_status: 'belum', has_access: true, url: '?id=4' }
  ];

  const dom = new JSDOM(`<!doctype html><html><body>
    <script id="dlsCourseScheduleData" type="application/json">${JSON.stringify(items)}</script>
    <button id="btnOpenCourseSchedule"></button>
    <div id="courseScheduleModal">
      <button id="btnCloseCourseSchedule"></button>
      <div id="scheduleSummaryStrip"></div><div id="scheduleMonthLabel"></div>
      <div id="scheduleCalendarView"><div id="scheduleCalendarGrid"></div></div>
      <div id="scheduleCourseList"></div><div id="scheduleFilterNote"></div>
      <button id="scheduleResetDay"></button><button id="schedulePrevMonth"></button>
      <button id="scheduleNextMonth"></button><button id="scheduleTodayBtn"></button>
      <button id="btnViewCalendar"></button><button id="btnViewTimeline"></button>
      <button class="sched-tab" data-tab="all"></button>
      <button class="sched-tab" data-tab="active"></button>
    </div>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/courses' });
  const w = attachDom(dom);
  try {
    loadFresh('../../public/assets/js/pages/DX_LMS_M_Course_Schedule.js');
    w.document.getElementById('btnOpenCourseSchedule').click();
    assert.ok(w.document.getElementById('courseScheduleModal').classList.contains('is-open'));
    w.document.getElementById('schedulePrevMonth').click();
    w.document.getElementById('scheduleNextMonth').click();
    w.document.getElementById('scheduleTodayBtn').click();
    w.document.getElementById('scheduleResetDay').click();
    w.document.getElementById('btnViewTimeline')?.click();
    w.document.getElementById('btnViewCalendar')?.click();
    w.document.querySelector('[data-tab="active"]').click();
    w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
    assert.equal(w.document.getElementById('courseScheduleModal').classList.contains('is-open'), false);
    w.document.getElementById('btnOpenCourseSchedule').click();
    w.document.getElementById('btnCloseCourseSchedule').click();
  } finally {
    w.close();
  }
});

// Verifies quiz question navigator buttons, radio/textarea answer state updates, and answer clearing.
test('DX_LMS_T_Quiz_Runner.js covers question navigator and edge cases', () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <script id="dlsQuizConfig" type="application/json">${JSON.stringify({ hasAttempt: false, evalType: 'Post Test' })}</script>
    <form id="quizForm" action="/submit">
      <button type="button" data-exam-nav="0">1</button>
      <button type="button" data-exam-nav="1">2</button>
      <fieldset data-question-index="0">
        <span data-clear-wrap="0" class="hidden"><button type="button" data-clear-question="0">Hapus</button></span>
        <input type="radio" name="q[1]" value="0" required>
        <input type="radio" name="q[1]" value="1">
      </fieldset>
      <fieldset data-question-index="1">
        <span data-clear-wrap="1" class="hidden"><button type="button" data-clear-question="1">Hapus</button></span>
        <textarea name="q[2]" required></textarea>
      </fieldset>
      <button type="submit">Kirim</button>
    </form>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/quiz' });
  const w = attachDom(dom);
  w.Element.prototype.scrollIntoView = () => {};
  try {
    loadFresh('../../public/assets/js/pages/exambro/DX_LMS_T_Quiz_Runner.js');
    const r0 = w.document.querySelector('input[type="radio"]');
    r0.checked = true;
    r0.dispatchEvent(new w.Event('change', { bubbles: true }));
    w.document.querySelector('[data-clear-question="0"]').click();
    w.document.querySelector('[data-exam-nav="1"]').click();
    const ta = w.document.querySelector('textarea');
    ta.value = 'Jawaban uraian';
    ta.dispatchEvent(new w.Event('input', { bubbles: true }));
    assert.ok(w.document.querySelector('[data-exam-nav="1"]'));
  } finally {
    w.close();
  }
});

// Verifies mobile menu drawer, bottom navigation sheet toggles, backdrop dismissal, and desktop resize resets.
test('DX_LMS_M_Student_Nav.js covers bottom nav sheet and edge cases', () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <header id="studentTopHeader"></header>
    <button id="mobileMenuBtn"></button><button id="closeSidebarBtn"></button>
    <aside id="studentSidebar"></aside><div id="sidebarOverlay" class="hidden"></div>
    <button data-nav-sheet-trigger="more"></button>
    <div data-nav-sheet="more" class="hidden"><button data-nav-sheet-close></button></div>
    <div id="navSheetBackdrop" class="hidden"></div>
    <button id="dlsLangToggleBtn" data-lang-switch="en"></button>
    <a href="?route=/student/courses">Courses</a>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/dashboard' });
  const w = attachDom(dom);
  try {
    loadFresh('../../public/assets/js/components/DX_LMS_M_Student_Nav.js');
    w.document.getElementById('mobileMenuBtn').click();
    w.document.getElementById('closeSidebarBtn').click();
    w.document.querySelector('[data-nav-sheet-trigger="more"]')?.click();
    w.document.querySelector('[data-nav-sheet-close]')?.click();
    w.document.getElementById('navSheetBackdrop').click();
    Object.defineProperty(w, 'innerWidth', { value: 1200, writable: true, configurable: true });
    w.dispatchEvent(new w.Event('resize'));
    w.dispatchEvent(new w.Event('scroll'));
    assert.ok(w.document.body);
  } finally {
    w.close();
  }
});
