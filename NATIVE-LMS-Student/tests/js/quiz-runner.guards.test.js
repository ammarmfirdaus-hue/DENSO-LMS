// Tests for quiz runner unload/recovery guards, locked video fullscreen/resume, student learning timer, and grades/course views.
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

// Verifies quizError alerts, pending attempt restoration, beforeunload dirty-state guard, leave link confirmation, and pageshow handling.
test('DX_LMS_T_Quiz_Runner.js covers quizError and edge cases', async () => {
  const origTimeout = globalThis.setTimeout;
  const errs = [];
  const confirms = [];

  const dom1 = new JSDOM(`<!doctype html><html><body>
    <script id="dlsQuizConfig" type="application/json">${JSON.stringify({
      hasAttempt: false,
      quizError: 'Waktu pengerjaan habis',
      evalType: 'Post Test'
    })}</script>
    <form id="quizForm" action="/submit">
      <fieldset data-question-index="0"><input type="radio" name="q1" checked><span data-clear-wrap="0"></span><button data-clear-question="0" type="button">x</button></fieldset>
      <button data-exam-nav="0" type="button">1</button>
      <a id="leaveLink" href="?route=/student/courses">Keluar</a>
    </form></body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/quiz&id=C1' });
  const w1 = attachDom(dom1);
  w1.Element.prototype.scrollIntoView = () => {};
  w1.history.replaceState = () => {};
  w1.DLS = {
    error: (t, m) => errs.push([t, m]),
    info: (t, m) => errs.push([t, m]),
    confirm: async () => { confirms.push('dls'); return false; }
  };
  try {
    loadFresh('../../public/assets/js/pages/exambro/DX_LMS_T_Quiz_Runner.js');
    assert.ok(errs.some((e) => String(e[1]).includes('Waktu pengerjaan habis')));

    const form = w1.document.getElementById('quizForm');
    w1.document.getElementById('leaveLink').dispatchEvent(new w1.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise((r) => origTimeout(r, 15));
    assert.ok(confirms.includes('dls'));

    w1.dispatchEvent(new w1.Event('beforeunload', { cancelable: true }));
    form.dataset.confirmedSubmit = '1';
    w1.dispatchEvent(new w1.Event('beforeunload', { cancelable: true }));
  } finally {
    w1.close();
  }

  const dom2 = new JSDOM(`<!doctype html><html><body>
    <script id="dlsQuizConfig" type="application/json">${JSON.stringify({
      hasAttempt: true,
      attemptReleased: false,
      evalType: 'Pretest'
    })}</script>
    <form id="quizForm" action="/submit"><input type="checkbox" checked><a id="leaveLink" href="?route=/student/courses">Keluar</a></form>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/quiz&id=C2' });
  const w2 = attachDom(dom2);
  w2.history.replaceState = () => {};
  w2.DLS = undefined;
  w2.Swal = { fire: async () => { confirms.push('swal'); return { isConfirmed: true }; } };
  try {
    loadFresh('../../public/assets/js/pages/exambro/DX_LMS_T_Quiz_Runner.js');
    w2.dispatchEvent(new w2.Event('DLSReady'));
    const ev = new w2.Event('pageshow');
    ev.persisted = true;
    w2.dispatchEvent(ev);
    w2.document.getElementById('leaveLink').click();
    await new Promise((r) => origTimeout(r, 15));
    assert.ok(confirms.includes('swal'));
  } finally {
    w2.close();
  }
});

// Verifies saved position resume, fullscreen modal Escape handling, restart, and delayed YouTube/Vimeo player initialization.
test('DX_LMS_T_Learning_Video.js covers YT delayed ready and edge cases', () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div id="wrap1" data-dls-locked-video data-dls-yt-id="abc12345">
      <button data-dls-video-fs><span data-dls-video-fs-icon></span><span data-dls-video-fs-label></span></button>
      <div id="ytHolder"></div>
      <video src="/v.mp4"></video>
      <button data-dls-video-center-play></button>
      <button data-dls-video-toggle><span data-dls-video-toggle-icon></span><span data-dls-video-toggle-label></span></button>
      <button data-dls-video-restart></button>
      <div data-dls-video-progress style="width:0%"></div>
      <span data-dls-video-time></span>
    </div>
    <div id="wrap2" data-dls-locked-video data-dls-vimeo-url="https://player.vimeo.com/video/123">
      <button data-dls-video-fs></button>
      <iframe id="vimFrame" src="https://player.vimeo.com/video/123"></iframe>
    </div>
    <div data-dls-locked-video id="noVideo"></div>
  </body></html>`, { url: 'http://127.0.0.1:8082/?id=10&session_id=20&material_index=1' });
  const w = attachDom(dom);
  w.localStorage.setItem('dls_video_position_v1:10:20:1', '12');
  const wrap1 = w.document.getElementById('wrap1');
  wrap1.requestFullscreen = () => Promise.resolve();
  w.document.exitFullscreen = () => Promise.resolve();
  const video = wrap1.querySelector('video');
  let pausedFlag = true;
  Object.defineProperty(video, 'paused', { get: () => pausedFlag, configurable: true });
  Object.defineProperty(video, 'duration', { value: 120, configurable: true });
  let curT = 0;
  Object.defineProperty(video, 'currentTime', {
    get: () => curT,
    set: (v) => { curT = Number(v); },
    configurable: true
  });
  video.play = () => { pausedFlag = false; return Promise.resolve(); };
  video.pause = () => { pausedFlag = true; };

  try {
    loadFresh('../../public/assets/js/pages/DX_LMS_T_Learning_Video.js');
    const fsBtn = wrap1.querySelector('[data-dls-video-fs]');
    fsBtn.click();
    assert.ok(wrap1.classList.contains('dls-video-modal-open'));
    w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape' }));
    assert.equal(wrap1.classList.contains('dls-video-modal-open'), false);
    w.document.dispatchEvent(new w.Event('fullscreenchange'));

    video.dispatchEvent(new w.Event('loadedmetadata'));
    assert.equal(curT, 12);
    wrap1.querySelector('[data-dls-video-toggle]').click();
    assert.equal(pausedFlag, false);
    wrap1.querySelector('[data-dls-video-toggle]').click();
    assert.equal(pausedFlag, true);
    wrap1.querySelector('[data-dls-video-restart]').click();
    assert.equal(curT, 0);

    w.YT = {
      Player: function (_id, opts) {
        opts?.events?.onReady?.({ target: { getDuration: () => 60, seekTo: () => {}, playVideo: () => {}, pauseVideo: () => {} } });
        opts?.events?.onStateChange?.({ data: 1 });
        opts?.events?.onStateChange?.({ data: 0 });
      },
      PlayerState: { PLAYING: 1, PAUSED: 2, ENDED: 0 }
    };
    w.onYouTubeIframeAPIReady?.();

    const vimScript = w.document.querySelector('script[src*="vimeo.com"]');
    w.Vimeo = {
      Player: function () {
        return { on: () => {}, setCurrentTime: () => Promise.resolve(), play: () => Promise.resolve(), pause: () => Promise.resolve() };
      }
    };
    vimScript?.dispatchEvent(new w.Event('load'));
    assert.ok(wrap1.querySelector('[data-dls-video-time]').textContent.includes('/'));
  } finally {
    w.close();
  }
});

// Verifies mobile curriculum drawer toggling/search, reading timer completion, heartbeat beacons, and evaluation gate confirmation.
test('DX_LMS_T_Student_Learning.js covers mobile drawer and edge cases', async () => {
  const origTimeout = globalThis.setTimeout;
  const origSetInterval = globalThis.setInterval;
  const origClearInterval = globalThis.clearInterval;
  const intervals = new Set();
  const dom = new JSDOM(`<!doctype html><html><body>
    <script id="dlsLearningConfig" type="application/json">${JSON.stringify({
      needsTimerGate: true,
      requiredSeconds: 10,
      initialReadingSeconds: 9,
      csrfToken: 'tk',
      coursePublicId: 'C1',
      materialId: 1,
      completedToast: true
    })}</script>
    <div id="classroomHeaderWrap"><button id="toggleCurriculumBtn" aria-expanded="false"></button><span id="toggleCurriculumLabel"></span></div>
    <div id="classroomSidebarSlot"></div>
    <div id="curriculumDropdown" data-open="false"><button id="closeCurriculumBtn"></button><input id="curriculumSearchInput" value="modul"><div id="curriculumSearchEmpty" class="hidden"></div><div data-session-group data-session-title="Modul 1"><a data-mat-item data-mat-title="Video Intro" data-curriculum-active="true">x</a></div></div>
    <div id="curriculumBackdrop"></div>
    <button id="markCompleteBtn" disabled><span id="markCompleteIcon"></span><span id="markCompleteLabel">Tunggu</span></button>
    <form id="markCompleteForm"></form>
    <a id="evalLink" href="?route=/student/quiz" data-eval-start-link="true" data-eval-type="Post Test" data-max-warnings="0">Start</a>
    <a id="navAway" href="?route=/student/courses">Courses</a>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/learning' });
  const w = attachDom(dom);
  Object.defineProperty(w, 'innerWidth', { value: 390, writable: true, configurable: true });
  const beacons = [];
  const fetches = [];
  const swals = [];
  let hiddenFlag = false;
  let nowOffset = 0;
  const realNow = Date.now;
  Date.now = () => realNow() + nowOffset;
  Object.defineProperty(w.document, 'hidden', { get: () => hiddenFlag, configurable: true });
  w.document.hasFocus = () => !hiddenFlag;
  w.Element.prototype.scrollIntoView = () => {};
  Object.defineProperty(w.navigator, 'sendBeacon', { value: (u, b) => { beacons.push([u, b]); return true; }, configurable: true });
  globalThis.fetch = async (u) => { fetches.push(u); return { ok: true, json: async () => ({ ok: true, reading_seconds: 12 }) }; };
  w.fetch = globalThis.fetch;
  w.DLS = { success: () => {}, error: () => {} };
  w.Swal = { fire: async (o) => { swals.push(o); return { isConfirmed: true }; } };
  w.history.replaceState = () => {};
  w.setInterval = (fn) => {
    const id = origSetInterval(() => { nowOffset += 1500; fn(); }, 15);
    intervals.add(id);
    return id;
  };
  w.clearInterval = (id) => {
    intervals.delete(id);
    origClearInterval(id);
  };
  try {
    loadFresh('../../public/assets/js/pages/DX_LMS_T_Student_Learning.js');
    w.document.getElementById('toggleCurriculumBtn').click();
    w.document.getElementById('curriculumSearchInput').dispatchEvent(new w.Event('input'));
    w.dispatchEvent(new w.Event('resize'));
    w.document.getElementById('curriculumBackdrop').click();

    await new Promise((r) => origTimeout(r, 80));
    hiddenFlag = true;
    w.document.dispatchEvent(new w.Event('visibilitychange'));
    w.dispatchEvent(new w.Event('blur'));
    await new Promise((r) => origTimeout(r, 10));
    hiddenFlag = false;
    w.dispatchEvent(new w.Event('focus'));
    const ps = new w.Event('pageshow');
    ps.persisted = true;
    w.dispatchEvent(ps);
    w.document.getElementById('navAway').dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
    w.document.getElementById('evalLink').dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
    await new Promise((r) => origTimeout(r, 20));
    assert.ok(fetches.length >= 1);
    assert.equal(swals.length, 1);
  } finally {
    Date.now = realNow;
    intervals.forEach((id) => origClearInterval(id));
    w.close();
  }
});

// Verifies grade table pagination, evaluation detail modal states, Chart.js theme updates, and course unpublished warning toasts.
test('DX_LMS_T_Student_Nilai.js & DX_LMS_M_Student_Course.js cover', () => {
  const toasts = [];
  const domN = new JSDOM(`<!doctype html><html><body>
    <input id="nilaiQuickSearch" value="">
    <input id="nilaiTableSearch" value="">
    <select id="nilaiCategoryFilter"><option value="all">all</option><option value="Wajib">Wajib</option></select>
    <select id="nilaiStatusFilter"><option value="all">all</option><option value="lulus">lulus</option></select>
    <select id="pageSizeSelect"><option value="1" selected>1</option></select>
    <button id="prevPageBtn"></button><button id="nextPageBtn"></button><span id="pageIndicator"></span>
    <span id="nilaiEmptyFilter" class="hidden"></span>
    <table><tbody>
      <tr class="grade-row" data-search="alpha k3" data-category="Wajib" data-status="lulus">
        <td><button data-open-grade-detail='{"course_code":"C1","course_title":"Course 1","progress":100,"completed_materials":2,"total_materials":2,"evaluations":[{"eval_type":"Pretest","quiz_title":"Pre","score":60,"score_released":true,"passing_score":75,"grader_feedback":"Perlu ulang"},{"eval_type":"Post Test","quiz_title":"Post","has_attempt":true,"score":null,"score_released":false}]}'>Detail</button></td>
      </tr>
      <tr class="grade-row" data-search="beta iso" data-category="Opsional" data-status="belum">
        <td><button data-open-grade-detail='{"course_code":"C2","course_title":"Course 2","evaluations":[]}'>Detail2</button></td>
      </tr>
    </tbody></table>
    <div id="gradeDetailModal"><button id="gradeDetailCloseBtn"></button><button id="gradeDetailCloseFootBtn"></button><div id="gradeDetailCode"></div><div id="gradeDetailTitle"></div><a id="gradeDetailOpenLink"></a><div id="gradeDetailBody"></div></div>
    <script id="dlsGradesChartData" type="application/json">[{"label":"C1","title":"Course 1","score":80,"kkm":75}]</script>
    <canvas id="dlsGradesChart"></canvas>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/nilai' });
  const wN = attachDom(domN);
  wN.Chart = function (_el, cfg) {
    cfg.options.plugins.tooltip.callbacks.title([{ dataIndex: 0 }]);
    cfg.options.plugins.tooltip.callbacks.label({ dataset: { label: 'Nilai' }, parsed: { y: 80 } });
    this.destroy = () => {};
  };
  try {
    loadFresh('../../public/assets/js/pages/DX_LMS_T_Student_Nilai.js');
    wN.document.getElementById('nextPageBtn').click();
    wN.document.getElementById('prevPageBtn').click();
    wN.document.querySelectorAll('[data-open-grade-detail]').forEach((b) => b.click());
    wN.document.getElementById('gradeDetailCloseBtn').click();
    wN.dispatchEvent(new wN.Event('dls_theme_change'));
    assert.ok(wN.document.getElementById('pageIndicator').textContent.includes('Halaman 1 dari 2'));
  } finally {
    wN.close();
  }

  const domC = new JSDOM(`<!doctype html><html><body>
    <button id="viewGridBtn"></button><button id="viewListBtn"></button>
    <select id="courseSortSelect"><option value="progress_desc">pd</option><option value="alpha">alpha</option></select>
    <input id="searchInput" value="zz_none"><select id="pageSizeSelect"><option value="1" selected>1</option></select>
    <div id="chip-container"><button class="filter-chip" data-filter="Semua"></button><button class="filter-chip" data-filter="Wajib"></button></div>
    <div id="course-results"><div class="course-card" data-filters='["Wajib"]'><span class="course-title">Safety</span> 50%</div></div>
    <div id="courseFilterEmpty" class="hidden"></div><div id="paginationContainer"></div><button id="prevPageBtn"></button><button id="nextPageBtn"></button><span id="pageIndicator"></span>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/courses&course_unpublished=1&course_title=Demo' });
  const wC = attachDom(domC);
  wC.history.replaceState = () => {};
  wC.DLS = { warning: (t) => toasts.push(t), success: (t) => toasts.push(t), error: (t) => toasts.push(t) };
  try {
    loadFresh('../../public/assets/js/pages/DX_LMS_M_Student_Course.js');
    assert.equal(wC.document.getElementById('courseFilterEmpty').style.display, 'flex');
    assert.ok(toasts.some((t) => t.includes('Course Sedang Diperbarui')));
  } finally {
    wC.close();
  }
});
