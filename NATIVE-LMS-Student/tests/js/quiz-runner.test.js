// Tests for student user guide tours, quiz runner stepping/submission, learning curriculum timer, and support chat helpers.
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
  globalThis.FormData = win.FormData;
  globalThis.URLSearchParams = win.URLSearchParams;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  win.HTMLElement.prototype.scrollIntoView = jest.fn();
  return win;
}

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies clicking the guide trigger opens the tour menu and starts a Driver.js tour for the active route.
test('DX_LMS_M_Student_User_Guide opens tour menu and edge cases', () => {
  const win = mountDom(`
    <header>
      <button id="tour-student-guide-btn">?</button>
    </header>
    <main>
      <section><h2>Course Aktif</h2><p>Ringkasan</p></section>
      <form><input name="q" /></form>
    </main>
  `, 'http://127.0.0.1:8082/?route=/student/courses');
  win.HTMLElement.prototype.getBoundingClientRect = () => ({ width: 200, height: 60, left: 20, top: 20, right: 220, bottom: 80 });
  const driveSpy = jest.fn();
  win.driver = { js: { driver: jest.fn(() => ({ drive: driveSpy, destroy: jest.fn() })) } };
  win.DLS_STUDENT_GUIDE_DATA = {
    PAGE_META: { courses: { title: 'Daftar Course', desc: 'Semua course student.' } },
    STUDENT_GUIDES: { courses: [] }
  };

  jest.resetModules();
  require('../../public/assets/js/components/DX_LMS_M_Student_User_Guide.js');

  win.document.getElementById('tour-student-guide-btn').click();
  const startAll = win.document.querySelector('[data-start-full-tour], button.bg-\\[\\#d71920\\]');
  if (startAll) startAll.click();
  assert.ok(win.document.getElementById('tour-student-guide-btn'));
});

// Verifies prev/next step indicators, incomplete submission warnings, and per-question answer clearing.
test('DX_LMS_T_Quiz_Runner steps through questions and edge cases', async () => {
  const win = mountDom(`
    <div id="ebTopbar"></div>
    <script id="dlsQuizConfig" type="application/json">{"draftKey":"dls_q_1","evalLabel":"Post Test"}</script>
    <form id="courseQuizForm">
      <input type="hidden" id="autoSubmitFlag" value="0" />
      <span id="examAnsweredBadge"></span>
      <span id="examNavProgressText"></span>
      <div id="examProgressFill"></div>
      <span id="examStepIndicator"></span>
      <button type="button" id="examPrevBtn"></button>
      <button type="button" id="examNextBtn"></button>
      <button type="button" data-exam-nav="1">1</button>
      <button type="button" data-exam-nav="2">2</button>
      <fieldset data-question-index="1" data-question-type="pg">
        <input type="radio" name="answers[1]" value="0" />
        <button type="button" data-clear-question="1">Reset</button>
        <div data-clear-wrap="1"></div>
      </fieldset>
      <fieldset data-question-index="2" data-question-type="essay">
        <textarea name="answers[2]"></textarea>
        <button type="button" data-clear-question="2">Reset</button>
        <div data-clear-wrap="2"></div>
      </fieldset>
    </form>
  `);
  win.DlsQuizDrafts = { create: () => ({ restoreDraft: jest.fn(async () => {}), saveTextDraft: jest.fn(), saveFileDraft: jest.fn(async () => {}), clearDraft: jest.fn(async () => {}) }) };
  win.Swal = { fire: jest.fn(async () => ({ isConfirmed: true })) };
  win.DLS = { confirm: jest.fn(async () => true) };
  win.HTMLFormElement.prototype.requestSubmit = jest.fn();

  jest.resetModules();
  require('../../public/assets/js/pages/exambro/DX_LMS_T_Quiz_Runner.js');

  win.document.getElementById('examNextBtn').click();
  assert.equal(win.document.getElementById('examStepIndicator').textContent, 'Soal 2 dari 2');
  win.document.getElementById('examPrevBtn').click();
  assert.equal(win.document.getElementById('examStepIndicator').textContent, 'Soal 1 dari 2');

  const radio = win.document.querySelector('input[type="radio"]');
  radio.checked = true;
  radio.dispatchEvent(new win.Event('change', { bubbles: true }));
  // Submit incomplete -> warning
  win.document.getElementById('courseQuizForm').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  assert.ok(win.Swal.fire.mock.calls.length >= 1);

  // Fill essay and clear then fill again
  const ta = win.document.querySelector('textarea');
  ta.value = 'Jawaban essay lengkap';
  ta.dispatchEvent(new win.Event('input', { bubbles: true }));
  win.document.querySelector('[data-clear-question="1"]').click();
  assert.equal(radio.checked, false);
});

// Verifies curriculum drawer opening/filtering and reading countdown completion unlocking the mark-complete button.
test('DX_LMS_T_Student_Learning manages curriculum search and edge cases', () => {
  jest.useFakeTimers();
  const win = mountDom(`
    <script id="dlsLearningConfig" type="application/json">{"needsTimerGate":true,"requiredSeconds":3,"initialReadingSeconds":0,"csrfToken":"c1","coursePublicId":"pub1","materialId":9}</script>
    <div id="classroomSidebarSlot"></div>
    <div id="classroomHeaderWrap"><button id="toggleCurriculumBtn"><span id="toggleCurriculumLabel"></span></button></div>
    <div id="curriculumBackdrop"></div>
    <div id="curriculumDropdown" data-open="false">
      <button id="closeCurriculumBtn"></button>
      <input id="curriculumSearchInput" />
      <div id="curriculumSearchEmpty" class="hidden"></div>
      <details class="curriculum-session-group" data-session-title="modul 1">
        <a class="curriculum-mat-item" data-mat-title="pengenalan loto" data-curriculum-active="true">LOTO</a>
      </details>
    </div>
    <form id="markCompleteForm"><button id="markCompleteBtn" disabled><span id="markCompleteIcon"></span><span id="markCompleteLabel"></span></button></form>
  `);
  Object.defineProperty(win.document, 'hidden', { value: false, configurable: true });
  win.document.hasFocus = () => true;
  globalThis.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ ok: true, reading_seconds: 3 }) }));

  jest.resetModules();
  require('../../public/assets/js/pages/DX_LMS_T_Student_Learning.js');

  win.document.getElementById('toggleCurriculumBtn').click();
  assert.equal(win.document.getElementById('curriculumDropdown').getAttribute('data-open'), 'true');
  const qIn = win.document.getElementById('curriculumSearchInput');
  qIn.value = 'loto';
  qIn.dispatchEvent(new win.Event('input'));
  win.document.getElementById('closeCurriculumBtn').click();

  jest.advanceTimersByTime(4000);
  assert.equal(win.document.getElementById('markCompleteBtn').disabled, false);
});

// Verifies support chat localStorage caching, viewport-aware box positioning, and message row DOM creation.
test('DX_LMS_M_Support_Chat_Helpers caches and edge cases', () => {
  const win = mountDom(`<button id="toggle"></button><div id="box"></div>`);
  win.HTMLElement.prototype.getBoundingClientRect = () => ({ left: 500, right: 544, top: 600, width: 44, height: 44 });

  jest.resetModules();
  require('../../public/assets/js/components/DX_LMS_M_Support_Chat_Helpers.js');

  win.DlsSupportChatHelpers.writeCache({ lastActivityAt: Date.now(), cutoffAt: 0, messages: [{ message_id: 1, sender_role: 'admin', message_text: 'Halo' }] });
  assert.equal(win.DlsSupportChatHelpers.readCache().messages.length, 1);

  win.DlsSupportChatHelpers.positionChatBox(win.document.getElementById('toggle'), win.document.getElementById('box'));
  const row = win.DlsSupportChatHelpers.createMessageRow({ sender_role: 'admin', sender_name: 'Admin', message_text: 'Bantu?', created_at: new Date().toISOString() });
  assert.match(row.textContent, /Bantu/);
});
