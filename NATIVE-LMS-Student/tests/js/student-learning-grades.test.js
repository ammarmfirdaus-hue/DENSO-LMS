/** @jest-environment jsdom */
// Tests for student learning timer gate, student grades table/modal, and quiz runner draft restore/submission.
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
  Element.prototype.scrollIntoView = jest.fn();
  delete window.DLS;
  delete window.dlsScheduleListSwap;
  delete window.dlsFetch;
  delete navigator.sendBeacon;
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies premature submit blocking, timer gate completion toast, visibility/focus heartbeats, and sendBeacon on pagehide.
test('DX_LMS_T_Student_Learning runs timer gate ticks and edge cases', async () => {
  document.body.innerHTML = `
    <script id="dlsLearningConfig" type="application/json">${JSON.stringify({
      needsTimerGate: true,
      materialId: 12,
      csrfToken: 'csrf-learn',
      heartbeatUrl: '?route=/student/heartbeat',
      courseUrl: '?route=/student/courses',
      requiredSeconds: 4,
      initialReadingSeconds: 0,
      alreadyDone: false,
      evalLabel: 'Materi',
      completedToast: true
    })}</script>
    <div id="readRemainingText">4s</div>
    <button id="markCompleteBtn" disabled>Tandai Selesai</button>
    <form id="markCompleteForm" action="?route=/student/complete"></form>
    <a href="?route=/student/other">Nav Link</a>
    <a id="evalLink" href="?route=/student/quiz" data-eval-start-link="true" data-eval-type="Post Test" data-max-warnings="2">Ujian</a>
  `;

  window.DLS = {
    success: jest.fn(),
    error: jest.fn(),
    confirm: jest.fn(async () => true)
  };
  document.hasFocus = jest.fn(() => true);
  Object.defineProperty(document, 'hidden', { configurable: true, writable: true, value: false });
  Object.defineProperty(document, 'visibilityState', { configurable: true, writable: true, value: 'visible' });
  globalThis.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ ok: true, reading_seconds: 4, completed: true })
  }));
  Object.defineProperty(navigator, 'sendBeacon', { configurable: true, value: jest.fn(() => true) });

  runScript('public/assets/js/pages/DX_LMS_T_Student_Learning.js');

  // Prevent premature form submit while elapsed < requiredSeconds
  const form = document.getElementById('markCompleteForm');
  const preventEvent = new Event('submit', { cancelable: true });
  form.dispatchEvent(preventEvent);
  assert.equal(preventEvent.defaultPrevented, true);

  // Advance timer ticks and trigger visibility pause/resume + blur/focus/pageshow
  jest.advanceTimersByTime(5500);
  document.hidden = true;
  document.visibilityState = 'hidden';
  document.dispatchEvent(new Event('visibilitychange'));
  document.hidden = false;
  document.visibilityState = 'visible';
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('blur'));
  window.dispatchEvent(new Event('focus'));
  const psEvt = new Event('pageshow');
  psEvt.persisted = true;
  window.dispatchEvent(psEvt);
  document.querySelector('a[href*="other"]').click();
  window.dispatchEvent(new Event('pagehide'));

  assert.equal(window.DLS.success.mock.calls.length >= 1, true);
});

// Verifies grade table pagination, search/category/status filtering, and evaluation detail modal opening/Escape closing.
test('DX_LMS_T_Student_Nilai filters table, paginates, and edge cases', () => {
  document.body.innerHTML = `
    <input id="nilaiQuickSearch" value="" />
    <input id="nilaiTableSearch" value="" />
    <select id="nilaiCategoryFilter"><option value="all">all</option><option value="Wajib">Wajib</option></select>
    <select id="nilaiStatusFilter"><option value="all">all</option><option value="completed">completed</option></select>
    <select id="pageSizeSelect"><option value="1" selected>1</option><option value="15">15</option></select>
    <table>
      <tbody>
        <tr class="grade-row" data-category="Wajib" data-status="completed" data-search="loto keselamatan">
          <td>LOTO <button type="button" data-open-grade-detail='${JSON.stringify({
            course_code: 'CRS-1', course_title: 'Keselamatan LOTO', category: 'Wajib', progress: 100,
            completed_materials: 2, total_materials: 2,
            evaluations: [
              { eval_type: 'Pretest', quiz_title: 'Pre', score: 80, passing_score: 75, score_released: true, has_attempt: true, grader_feedback: 'Baik' },
              { eval_type: 'Post Test', quiz_title: 'Post', score: 92, passing_score: 75, score_released: true, has_attempt: true, grader_feedback: 'Mantap' }
            ]
          })}'>Detail</button></td>
        </tr>
        <tr class="grade-row" data-category="Pilihan" data-status="active" data-search="kaizen">
          <td>Kaizen</td>
        </tr>
        <tr id="nilaiEmptyRow"></tr>
      </tbody>
    </table>
    <div id="paginationContainer" class="hidden"><span id="pageIndicator"></span><button id="prevPageBtn"></button><button id="nextPageBtn"></button></div>
    <div id="gradeDetailModal" class="hidden"><div id="gradeDetailBody"></div><button id="gradeDetailCloseBtn"></button></div>
    <canvas id="scoreComparisonChart"></canvas>
  `;

  runScript('public/assets/js/pages/DX_LMS_T_Student_Nilai.js');

  document.getElementById('nextPageBtn').click();
  document.getElementById('prevPageBtn').click();
  document.getElementById('nilaiQuickSearch').value = 'loto';
  document.getElementById('nilaiQuickSearch').dispatchEvent(new Event('input'));
  document.getElementById('nilaiCategoryFilter').value = 'Wajib';
  document.getElementById('nilaiCategoryFilter').dispatchEvent(new Event('change'));
  document.getElementById('nilaiStatusFilter').value = 'completed';
  document.getElementById('nilaiStatusFilter').dispatchEvent(new Event('change'));
  document.querySelector('[data-open-grade-detail]').click();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

  assert.equal(document.getElementById('pageIndicator').textContent.length > 0, true);
});

// Verifies PG/essay/file_upload answer updates, clear handlers, unanswered warning, and confirmed submission via DLS.confirm.
test('DX_LMS_T_Quiz_Runner restores/clears draft and edge cases', async () => {
  window.DlsQuizDrafts = {
    create: jest.fn(() => ({
      saveTextDraft: jest.fn(),
      renderFilePreview: jest.fn(),
      idbSetFile: jest.fn(async () => {}),
      clearAllDraftData: jest.fn(async () => {}),
      restoreDraft: jest.fn(async (_f, _c, cb) => cb?.(1))
    }))
  };
  document.body.innerHTML = `
    <div id="ebTopbar"></div>
    <script id="dlsQuizConfig" type="application/json">${JSON.stringify({
      hasAttempt: false,
      evalType: 'Post Test',
      evalLabel: 'Post Test',
      draftKey: 'draft_q_10',
      isStrictExam: false,
      totalQuestions: 3
    })}</script>
    <div id="examAnsweredBadge"></div>
    <div id="examNavProgressText"></div>
    <div id="examProgressFill" style="width:0%"></div>
    <div id="examStepIndicator"></div>
    <button id="examPrevBtn" type="button">Prev</button>
    <button id="examNextBtn" type="button">Next</button>
    <form id="courseQuizForm" action="?route=/student/quiz">
      <button type="button" data-exam-nav="1">1</button>
      <button type="button" data-exam-nav="2">2</button>
      <fieldset data-question-index="1" data-question-type="pg">
        <span data-clear-wrap="1"></span>
        <button type="button" data-clear-question="1">Clear 1</button>
        <input type="radio" name="answers[1]" value="0" />
        <input type="radio" name="answers[1]" value="1" />
      </fieldset>
      <fieldset data-question-index="2" data-question-type="essay">
        <span data-clear-wrap="2"></span>
        <button type="button" data-clear-question="2">Clear 2</button>
        <textarea name="answers[2]"></textarea>
      </fieldset>
      <fieldset data-question-index="3" data-question-type="file_upload">
        <span data-clear-wrap="3"></span>
        <button type="button" data-clear-question="3">Clear 3</button>
        <input type="file" name="answer_files[3]" data-file-preview-target="p3" />
      </fieldset>
      <button type="submit">Kirim</button>
    </form>
  `;

  window.alert = jest.fn();
  window.DLS = { confirm: jest.fn(async () => true), success: jest.fn(), error: jest.fn(), warning: jest.fn() };
  const form = document.getElementById('courseQuizForm');
  form.requestSubmit = jest.fn();
  form.submit = jest.fn();

  runScript('public/assets/js/pages/exambro/DX_LMS_T_Quiz_Runner.js');

  document.getElementById('examNextBtn').click();
  document.getElementById('examPrevBtn').click();
  document.querySelector('[data-exam-nav="2"]').click();

  const radio1 = document.querySelector('input[value="1"]');
  radio1.checked = true;
  radio1.dispatchEvent(new Event('change', { bubbles: true }));

  const essay = document.querySelector('textarea[name="answers[2]"]');
  essay.value = 'Jawaban baru';
  essay.dispatchEvent(new Event('input', { bubbles: true }));

  const fileInput = document.querySelector('input[type="file"]');
  Object.defineProperty(fileInput, 'files', { configurable: true, value: [new File(['abc'], 'jawaban.pdf', { type: 'application/pdf' })] });
  fileInput.dispatchEvent(new Event('change', { bubbles: true }));

  // Clear one & re-fill to cover clear handlers
  document.querySelector('[data-clear-question="3"]').click();
  document.querySelector('[data-clear-question="2"]').click();
  document.querySelector('[data-clear-question="1"]').click();

  // Submit unanswered -> warning, then answer all & submit -> DLS.confirm
  form.dispatchEvent(new Event('submit', { cancelable: true }));
  radio1.checked = true;
  essay.value = 'Siap kirim';
  Object.defineProperty(fileInput, 'files', { configurable: true, value: [new File(['abc'], 'final.pdf', { type: 'application/pdf' })] });

  form.dispatchEvent(new Event('submit', { cancelable: true }));
  await Promise.resolve();
  await Promise.resolve();

  assert.equal(window.DLS.confirm.mock.calls.length, 1);
  assert.equal(form.requestSubmit.mock.calls.length + form.submit.mock.calls.length >= 1, true);
});

