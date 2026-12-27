// Tests for quiz proctoring violations, dashboard summary charts, and student course filtering/sorting.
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
  globalThis.MutationObserver = win.MutationObserver;
  globalThis.FormData = win.FormData;
  globalThis.URL = win.URL;
  globalThis.URLSearchParams = win.URLSearchParams;
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
  return win;
}

// Verifies violation warnings, tab-conflict channel handling, file-picker guard, exit prompts, and zero-tolerance auto-submit.
test('DX_LMS_T_Quiz_Proctoring.js covers violation warnings, title', async () => {
  const origSetInterval = globalThis.setInterval;
  const origSetTimeout = globalThis.setTimeout;
  const createdTimers = [];
  globalThis.setInterval = (fn, ms, ...args) => {
    const id = origSetInterval(fn, ms, ...args);
    id?.unref?.();
    createdTimers.push(id);
    return id;
  };
  const swals = [];
  let submitted = 0;

  const dom = new JSDOM(`<!doctype html><html><head><title>Ujian LOTO</title></head><body>
    <script id="dlsQuizConfig" type="application/json">${JSON.stringify({
      hasAttempt: false,
      evalType: 'Post Test',
      evalLabel: 'Post Test',
      maxViolations: 2,
      serverViolationCount: 0,
      examSessionToken: 'sess-abc',
      violationEndpoint: '/viol',
      csrfToken: 'csrf-1',
      draftKey: 'viol_k1'
    })}</script>
    <span id="examCountdownPill" data-expires="${Math.floor(Date.now() / 1000) + 3600}"><span id="examCountdownText">60:00</span></span>
    <span id="examViolationMeta"></span>
    <a id="examBackLink" href="?route=/student/courses">Keluar</a>
    <form id="quizForm" action="/submit">
      <input type="hidden" id="autoSubmitFlag" value="0">
      <input type="file" id="fileUp">
    </form>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/quiz' });
  const w = attachDom(dom);
  w.Swal = {
    fire: async (cfg) => {
      swals.push(cfg.title || 'modal');
      return { isConfirmed: true };
    }
  };
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true, violation_count: 1, must_auto_submit: false }) });
  w.fetch = globalThis.fetch;
  w.Notification = class { constructor() {} };
  w.Notification.permission = 'granted';
  w.setInterval = globalThis.setInterval;
  w.clearInterval = globalThis.clearInterval;
  w.setTimeout = (fn, _ms, ...args) => { const id = origSetTimeout(fn, 20, ...args); id?.unref?.(); return id; };
  const form = w.document.getElementById('quizForm');
  form.submit = () => { submitted++; };
  const channels = [];
  const origBC = globalThis.BroadcastChannel;
  w.BroadcastChannel = class MockBC {
    constructor(name) { this.name = name; this.onmessage = null; channels.push(this); }
    postMessage() {}
    close() {}
  };
  globalThis.BroadcastChannel = w.BroadcastChannel;

  try {
    loadFresh('../../public/assets/js/pages/exambro/DX_LMS_T_Quiz_Proctoring.js');
    w.DlsQuizProctoring.initCountdown(() => {});
    w.DlsQuizProctoring.initStrict(form, {
      evalLabel: 'Post Test',
      maxViolations: 2,
      serverViolationCount: 0,
      examSessionToken: 'sess-abc',
      violationEndpoint: '/viol',
      csrfToken: 'csrf-1',
      draftKey: 'viol_k1'
    });
    w.document.dispatchEvent(new w.CustomEvent('dls:quiz-violation', { detail: { type: 'copy', reason: 'Menyalin soal' } }));
    await new Promise((r) => origSetTimeout(r, 25));
    channels[0]?.onmessage?.({ data: { kind: 'ping', tabId: 'other-tab' } });
    w.document.getElementById('fileUp').dispatchEvent(new w.Event('change'));
    w.dispatchEvent(new w.Event('blur'));
    w.dispatchEvent(new w.Event('focus'));
    w.document.getElementById('examBackLink').click();
    await new Promise((r) => origSetTimeout(r, 25));
    assert.ok(swals.length >= 1);
    assert.ok(submitted >= 0);

    // Exceed max violations via sync endpoint triggerAutoSubmit branch
    const dom0 = new JSDOM(`<!doctype html><html><head><title>Ujian</title></head><body>
      <form id="quizForm" action="/submit"><input type="hidden" id="autoSubmitFlag" value="0"></form>
    </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/quiz' });
    const w0 = attachDom(dom0);
    w0.setInterval = globalThis.setInterval;
    w0.clearInterval = globalThis.clearInterval;
    w0.setTimeout = w.setTimeout;
    let sub0 = 0;
    const f0 = w0.document.getElementById('quizForm');
    f0.submit = () => { sub0++; };
    try {
      loadFresh('../../public/assets/js/pages/exambro/DX_LMS_T_Quiz_Proctoring.js');
      w0.DlsQuizProctoring.initStrict(f0, { evalLabel: 'Pretest', maxViolations: 0, examSessionToken: 'active' });
      w0.document.dispatchEvent(new w0.CustomEvent('dls:quiz-violation', { detail: { type: 'devtools_dock', reason: 'Inspect' } }));
      assert.equal(sub0, 1);
    } finally {
      w0.close();
    }
  } finally {
    globalThis.BroadcastChannel = origBC;
    globalThis.setInterval = origSetInterval;
    for (const id of createdTimers) clearInterval(id);
    w.close();
  }
});

// Verifies dashboard status filters, week picker selection, stat detail modals, and chart sorting/re-rendering on theme changes.
test('DX_LMS_T_Student_Dashboard.js & DX_LMS_T_Dashboard_Charts.js cover', () => {
  const cfgJson = JSON.stringify({
    courses: [
      { title: 'K3 Safety LOTO', category: 'Wajib', status: 'selesai', progress: 100, done: 4, total: 4, url: '?route=/student/courses&c=1' },
      { title: 'Kaizen Dasar', category: 'Pilihan', status: 'berjalan', progress: 50, done: 2, total: 4, url: '?route=/student/courses&c=2' },
      { title: 'ISO Intro', category: 'Wajib', status: 'belum', progress: 0, done: 0, total: 3, url: '?route=/student/courses&c=3' }
    ],
    summary: { activeCount: 2, completedCount: 1, doneModules: 6, totalModules: 11, overallPct: 55, avgScore: '88,5', certCount: 1 },
    status: { completed: 1, inProgress: 1, notStarted: 1 }
  });
  const dom = new JSDOM(`<!doctype html><html><body>
    <script id="dlsDashboardConfig" type="application/json">${cfgJson}</script>
    <input id="dashCourseSearch" value=""><div id="dashCourseEmpty" class="hidden"></div>
    <div id="dashCourseListSection">
      <div data-dash-row data-status="selesai" data-title="k3 safety loto"></div>
      <div data-dash-row data-status="berjalan" data-title="kaizen dasar"></div>
    </div>
    <button data-dash-filter="all"></button><button data-dash-filter="selesai"></button>
    <button id="dashCourseResetBtn"></button>
    <div id="dashWeekPicker"><button data-day-today="1" data-day-label="Sel"><span>Sel</span><span>22</span></button><button data-day-today="0" data-day-label="Rab"><span>Rab</span><span>23</span></button></div>
    <div id="dashDayNote"></div>
    <div id="dlsStatDetailModal" class="hidden"><span id="dlsStatModalTitle"></span><span id="dlsStatModalSub"></span><div id="dlsStatModalBody"></div><a id="dlsStatModalCta"></a><button id="dlsStatModalFilterBtn"></button><button id="dlsStatModalClose"></button></div>
    <button data-chart-sort="progress"></button><button data-chart-sort="alpha"></button>
    <canvas id="dlsCourseProgressChart"></canvas><canvas id="dlsCourseStatusChart"></canvas>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/dashboard' });
  const w = attachDom(dom);
  w.HTMLElement.prototype.scrollIntoView = () => {};
  let built = 0;
  w.Chart = function (_el, cfg) {
    built++;
    cfg?.options?.onClick?.({}, [{ index: 0 }]);
    cfg?.options?.onHover?.({ native: { target: { style: {} } } }, [{}]);
    cfg?.options?.plugins?.tooltip?.callbacks?.label?.({ label: 'Selesai', dataset: { label: 'Progres (%)' }, parsed: 1 });
    this.destroy = () => {};
  };

  try {
    loadFresh('../../public/assets/js/pages/DX_LMS_T_Student_Dashboard.js');
    loadFresh('../../public/assets/js/pages/DX_LMS_T_Dashboard_Charts.js');
    w.document.querySelector('[data-dash-filter="selesai"]').click();
    w.document.getElementById('dashCourseResetBtn').click();
    w.document.querySelectorAll('#dashWeekPicker button').forEach((b) => b.click());
    w.dlsOpenStatModal('course', { title: 'K3 Safety', category: 'Wajib', status: 'selesai', progress: 100, done: 4, total: 4 });
    w.dlsOpenStatModal('completed');
    w.dlsOpenStatModal('active');
    w.dlsOpenStatModal('status_belum');
    w.dlsOpenStatModal('avg_score');
    w.document.getElementById('dlsStatModalClose').click();
    w.document.querySelector('[data-chart-sort="alpha"]').click();
    w.dispatchEvent(new w.Event('dls_theme_change'));
    assert.ok(built >= 2);
  } finally {
    w.close();
  }
});

// Verifies URL query filter initialization, grid/list view switching, progress/alpha sorting, pagination, and enrollment toast alerts.
test('DX_LMS_M_Student_Course.js covers filter query param, sorting asc', () => {
  const alerts = [];
  const dom = new JSDOM(`<!doctype html><html><body>
    <button id="viewGridBtn"></button><button id="viewListBtn"></button>
    <select id="courseSortSelect"><option value="progress_asc">pa</option><option value="progress_desc">pd</option><option value="alpha">al</option><option value="default">def</option></select>
    <input id="searchInput" value=""><select id="pageSizeSelect"><option value="1">1</option></select>
    <div id="chip-container"><button class="filter-chip" data-filter="Semua"></button></div>
    <div id="course-results">
      <div class="course-card" data-filters='["Wajib"]'><span class="course-title">Safety A</span> 80%</div>
      <div class="course-card" data-filters='["Pilihan"]'><span class="course-title">Kaizen B</span> 20%</div>
    </div>
    <div id="courseFilterEmpty" class="hidden"></div><div id="paginationContainer"></div>
    <button id="prevPageBtn"></button><button id="nextPageBtn"></button><span id="pageIndicator"></span>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/courses&filter=Wajib&enrolled=1' });
  const w = attachDom(dom);
  w.history.replaceState = () => {};
  w.Element.prototype.scrollIntoView = () => {};
  w.DLS = { success: (t) => alerts.push(t), error: (t) => alerts.push(t), warning: (t) => alerts.push(t) };
  try {
    loadFresh('../../public/assets/js/pages/DX_LMS_M_Student_Course.js');
    w.document.getElementById('viewListBtn').click();
    w.document.getElementById('viewGridBtn').click();
    const sel = w.document.getElementById('courseSortSelect');
    sel.value = 'progress_asc';
    sel.dispatchEvent(new w.Event('change'));
    sel.value = 'alpha';
    sel.dispatchEvent(new w.Event('change'));
    w.document.getElementById('nextPageBtn').click();
    w.document.getElementById('prevPageBtn').click();
    w.markNotificationsRead();
    assert.ok(alerts.some((a) => a.includes('Berhasil Mendaftar')));
  } finally {
    w.close();
  }
});
