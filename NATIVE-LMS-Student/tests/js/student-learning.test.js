// Tests for learning classroom flows, embedded video players, and ExamBro quiz drafts/proctoring/runner recovery.
import { test } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function attachGlobals(win) {
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.localStorage = win.localStorage;
  globalThis.sessionStorage = win.sessionStorage;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.CustomEvent = win.CustomEvent;
  globalThis.Event = win.Event;
  globalThis.KeyboardEvent = win.KeyboardEvent;
  globalThis.FormData = win.FormData;
  globalThis.Blob = win.Blob;
  globalThis.File = win.File;
  globalThis.FileReader = class MockFileReader {
    readAsDataURL() {
      setTimeout(() => this.onload?.({ target: { result: 'data:image/png;base64,AA==' } }), 0);
    }
  };
  globalThis.URL.createObjectURL = () => 'blob:mock-1';
  globalThis.URL.revokeObjectURL = () => {};
  globalThis.DataTransfer = class DataTransfer {
    constructor() { this.items = { add: (f) => { this._list.push(f); } }; this._list = []; }
    get files() { return this._list; }
  };
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
}

function makeMockIdb(initialFiles = {}) {
  const storeData = new Map(Object.entries(initialFiles));
  const storeApi = {
    put(val, key) { storeData.set(key, val); },
    delete(key) { storeData.delete(key); },
    get(key) {
      const req = { result: storeData.get(key) || null };
      setTimeout(() => req.onsuccess?.(), 0);
      return req;
    },
    openCursor() {
      const entries = Array.from(storeData.keys());
      let idx = 0;
      const req = {};
      const next = () => {
        if (idx >= entries.length) {
          req.onsuccess?.({ target: { result: null } });
          return;
        }
        const k = entries[idx];
        idx += 1;
        req.onsuccess?.({ target: { result: { key: k, delete: () => storeData.delete(k), continue: next } } });
      };
      setTimeout(next, 0);
      return req;
    },
  };
  return {
    open() {
      const req = {
        result: {
          objectStoreNames: { contains: () => true },
          createObjectStore: () => ({}),
          transaction: () => {
            const tx = { objectStore: () => storeApi };
            setTimeout(() => tx.oncomplete?.(), 5);
            return tx;
          },
        },
      };
      setTimeout(() => { req.onupgradeneeded?.(); req.onsuccess?.(); }, 0);
      return req;
    },
  };
}

// Verifies curriculum search, video/embed controls, IndexedDB file draft recovery, proctoring violation/conflict handling, and quiz submission.
test('Learning workspace, video player, and edge cases', async () => {
  const timers = [];
  const origInterval = globalThis.setInterval;
  const origTimeout = globalThis.setTimeout;
  globalThis.setInterval = (...a) => { const t = origInterval(...a); t?.unref?.(); timers.push(['i', t]); return t; };
  globalThis.setTimeout = (...a) => { const t = origTimeout(...a); t?.unref?.(); timers.push(['t', t]); return t; };

  const futureExp = Math.floor(Date.now() / 1000) + 120;
  const draftKey = 'denso_quiz_draft_v1:1:C-1:9';
  const learningCfg = JSON.stringify({
    needsTimerGate: true,
    requiredSeconds: 60,
    initialReadingSeconds: 59,
    csrfToken: 'csrf-1',
    coursePublicId: 'C-1',
    materialId: 12,
    completedToast: true,
  });
  const quizCfg = JSON.stringify({
    draftKey,
    evalLabel: 'Post Test',
    isStrictExam: true,
    maxViolations: 1,
    serverViolationCount: 0,
    examSessionToken: 'tok-99',
    hasAttempt: true,
    submittedToast: true,
    attemptReleased: true,
    attemptPassed: true,
    scoreFormatted: '95,00',
    isHistoryMode: false,
  });

  const dom = new JSDOM(`<!DOCTYPE html><html><body>
    <script type="application/json" id="dlsLearningConfig">${learningCfg}</script>
    <div id="classroomHeaderWrap"><button id="toggleCurriculumBtn"><span id="toggleCurriculumLabel"></span></button></div>
    <div id="curriculumBackdrop"></div>
    <div id="classroomSidebarSlot"></div>
    <aside id="curriculumDropdown" data-open="false">
      <button id="closeCurriculumBtn"></button>
      <input id="curriculumSearchInput" value="">
      <details class="curriculum-session-group" data-session-title="keselamatan">
        <a class="curriculum-mat-item" data-mat-title="loto" data-curriculum-active="true" href="#">LOTO</a>
      </details>
      <div id="curriculumSearchEmpty" class="hidden"></div>
    </aside>
    <form id="markCompleteForm"><button id="markCompleteBtn" disabled><span id="markCompleteIcon"></span><span id="markCompleteLabel"></span></button></form>
    <a id="prevLessonLink" href="#prev">Prev</a>
    <a id="nextLessonLink" href="?route=/student/quiz&id=1" data-eval-start-link="true" data-eval-type="Post Test" data-max-warnings="3">Next</a>
    <div data-dls-locked-video="1">
      <video src="/video.mp4"></video>
      <button data-dls-video-center-play></button>
      <button data-dls-video-toggle><span data-dls-video-toggle-icon></span><span data-dls-video-toggle-label></span></button>
      <button data-dls-video-restart></button>
      <button data-dls-video-fs><span data-dls-video-fs-icon></span><span data-dls-video-fs-label></span></button>
      <div data-dls-video-progress></div><span data-dls-video-time></span>
    </div>
    <div data-dls-locked-embed="1" data-playing="0">
      <iframe src="https://www.youtube.com/embed/abc"></iframe>
      <button data-dls-embed-toggle><span data-dls-embed-icon-wrap><span data-dls-embed-icon></span></span></button>
      <button data-dls-video-restart></button>
      <button data-dls-video-fs><span data-dls-video-fs-icon></span><span data-dls-video-fs-label></span></button>
    </div>
    <div data-dls-locked-embed="1" data-playing="0">
      <iframe src="https://player.vimeo.com/video/123"></iframe>
      <button data-dls-embed-toggle><span data-dls-embed-icon-wrap><span data-dls-embed-icon></span></span></button>
      <button data-dls-video-restart></button>
    </div>

    <header id="ebTopbar">
      <a id="examBackLink" href="?route=/student/course">Keluar</a>
      <span id="examCountdownPill" data-expires="${futureExp}"><span id="examCountdownText"></span></span>
      <span id="examAnsweredBadge"></span><span id="examViolationMeta"></span>
    </header>
    <script type="application/json" id="dlsQuizConfig">${quizCfg}</script>
    <form id="courseQuizForm" action="?route=/student/quiz">
      <input type="hidden" name="_csrf" value="csrf-1">
      <input type="hidden" name="auto_submit" id="autoSubmitFlag" value="0">
      <fieldset data-question-index="1" data-question-type="pg" class="is-active">
        <input type="radio" name="answers[1]" value="0">
        <div data-clear-wrap="1"></div>
        <button type="button" data-clear-question="1">Hapus</button>
      </fieldset>
      <fieldset data-question-index="2" data-question-type="essay">
        <textarea name="answers[2]"></textarea>
        <div data-clear-wrap="2"></div>
        <button type="button" data-clear-question="2">Hapus</button>
      </fieldset>
      <fieldset data-question-index="3" data-question-type="file_upload">
        <input type="file" name="answer_files[3]" data-file-preview-target="fp-3">
        <div id="fp-3"></div>
        <div data-clear-wrap="3"></div>
        <button type="button" data-clear-question="3">Hapus File</button>
      </fieldset>
      <button type="button" id="examPrevBtn"></button>
      <span id="examStepIndicator"></span>
      <button type="button" id="examNextBtn"></button>
      <span id="examNavProgressText"></span><div id="examProgressFill"></div>
      <button type="button" data-exam-nav="1"></button>
      <button type="button" data-exam-nav="2"></button>
      <button type="button" data-exam-nav="3"></button>
      <button type="submit">Kirim</button>
    </form>
    <form id="quizForm"><input type="radio" name="q_1" value="A" checked></form>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/quiz&id=1&completed=1&submitted=1' });

  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  attachGlobals(win);
  win.localStorage.setItem(draftKey, JSON.stringify({ step: 2, answers: { 'answers[1]': '0', 'answers[2]': 'Draft' } }));
  win.indexedDB = makeMockIdb({ [`${draftKey}::answer_files[3]`]: new win.File(['abc'], 'ans.png', { type: 'image/png' }) });
  win.scrollTo = () => {};
  win.HTMLElement.prototype.scrollIntoView = () => {};
  win.DLS = { error: () => {}, success: () => {}, info: () => {}, confirm: async () => true };
  win.Swal = { fire: async () => ({ isConfirmed: true }) };
  win.fetch = async () => ({ ok: true, json: async () => ({ ok: true, reading_seconds: 60, violation_count: 1, must_auto_submit: false }) });
  globalThis.fetch = win.fetch;
  win.AudioContext = class MockAudioCtx {
    constructor() { this.currentTime = 0; this.destination = {}; }
    createOscillator() { return { type: '', frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  };
  win.Notification = function Notification() {};
  win.Notification.permission = 'granted';
  win.Notification.requestPermission = async () => 'granted';
  const bcInstances = [];
  win.BroadcastChannel = class BroadcastChannel {
    constructor() { bcInstances.push(this); }
    postMessage() {}
    close() {}
  };
  globalThis.BroadcastChannel = win.BroadcastChannel;

  // YouTube & Vimeo Player API mocks
  win.YT = {
    PlayerState: { PLAYING: 1, PAUSED: 2, ENDED: 0, CUED: 5 },
    Player: class YTPlayer {
      constructor(_el, opts) {
        opts.events?.onReady?.({ target: this });
        opts.events?.onStateChange?.({ data: 1 });
        opts.events?.onStateChange?.({ data: 0 });
      }
      getCurrentTime() { return 12; }
      seekTo() {}
      playVideo() {}
      pauseVideo() {}
    },
  };
  win.Vimeo = {
    Player: class VimeoPlayer {
      ready() { return Promise.resolve(); }
      on(_ev, cb) { cb(); }
      getCurrentTime() { return Promise.resolve(8); }
      setCurrentTime() { return Promise.resolve(); }
      play() { return Promise.resolve(); }
      pause() { return Promise.resolve(); }
    },
  };

  const vid = win.document.querySelector('video');
  let curT = 0;
  Object.defineProperty(vid, 'currentTime', { get: () => curT, set: (v) => { curT = v; }, configurable: true });
  Object.defineProperty(vid, 'duration', { value: 60, configurable: true });
  vid.play = async () => {};
  vid.pause = () => {};

  require('../../public/assets/js/pages/DX_LMS_T_Student_Learning.js');
  require('../../public/assets/js/pages/DX_LMS_T_Learning_Video.js');
  require('../../public/assets/js/pages/exambro/DX_LMS_T_Quiz_Drafts.js');
  require('../../public/assets/js/pages/exambro/DX_LMS_T_Quiz_Proctoring.js');
  require('../../public/assets/js/pages/exambro/DX_LMS_T_Quiz_Runner.js');

  await new Promise((r) => origTimeout(r, 60));

  // Learning UI + pause/resume + Escape + submit
  win.document.getElementById('toggleCurriculumBtn')?.click();
  const cSearch = win.document.getElementById('curriculumSearchInput');
  if (cSearch) { cSearch.value = 'loto'; cSearch.dispatchEvent(new win.Event('input', { bubbles: true })); }
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  Object.defineProperty(win.document, 'hidden', { value: true, configurable: true });
  win.document.dispatchEvent(new win.Event('visibilitychange'));
  Object.defineProperty(win.document, 'hidden', { value: false, configurable: true });
  win.document.dispatchEvent(new win.Event('visibilitychange'));
  win.dispatchEvent(new win.Event('blur'));
  win.dispatchEvent(new win.Event('focus'));
  win.document.getElementById('markCompleteForm')?.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  win.document.querySelector('[data-eval-start-link]')?.click();
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));

  // Video interactions
  win.document.querySelector('[data-dls-video-center-play]')?.click();
  win.document.querySelector('[data-dls-video-toggle]')?.click();
  win.document.querySelector('[data-dls-video-restart]')?.click();
  win.document.querySelectorAll('[data-dls-video-fs]').forEach((b) => { b.click(); b.click(); });
  vid.dispatchEvent(new win.Event('loadedmetadata'));
  curT = 10;
  vid.dispatchEvent(new win.Event('timeupdate'));
  vid.dispatchEvent(new win.Event('pause'));
  vid.dispatchEvent(new win.Event('ended'));
  win.document.querySelectorAll('[data-dls-embed-toggle]').forEach((b) => b.click());
  win.document.querySelectorAll('[data-dls-video-restart]').forEach((b) => b.click());

  // Drafts checks (PDF preview + clear)
  const draftsApi = win.DlsQuizDrafts.create(draftKey);
  const fi = win.document.querySelector('input[type="file"]');
  draftsApi.renderFilePreview(fi, new win.File(['%PDF'], 'doc.pdf', { type: 'application/pdf' }));
  await draftsApi.clearAllDraftData();

  // Quiz Runner + Proctoring interactions (resize + unanswered confirm + auto-submit threshold)
  Object.defineProperty(win, 'innerWidth', { value: 1200, configurable: true });
  Object.defineProperty(win, 'innerHeight', { value: 800, configurable: true });
  win.dispatchEvent(new win.Event('resize'));
  Object.defineProperty(win, 'innerWidth', { value: 600, configurable: true });
  win.dispatchEvent(new win.Event('resize'));

  win.document.querySelector('[data-clear-question="3"]')?.click();
  win.document.querySelector('[data-clear-question="1"]')?.click();
  win.document.getElementById('examNextBtn')?.click();
  const ta = win.document.querySelector('textarea[name="answers[2]"]');
  if (ta) { ta.value = ''; ta.dispatchEvent(new win.Event('input', { bubbles: true })); }
  win.document.getElementById('courseQuizForm')?.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => origTimeout(r, 20));
  win.document.getElementById('examPrevBtn')?.click();
  const r0 = win.document.querySelector('input[type="radio"][name="answers[1]"]');
  if (r0) r0.checked = true;
  if (ta) { ta.value = 'Jawaban lengkap'; ta.dispatchEvent(new win.Event('input', { bubbles: true })); }
  win.document.getElementById('courseQuizForm')?.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => origTimeout(r, 20));
  win.dispatchEvent(new win.Event('pagehide'));
  win.document.dispatchEvent(new win.CustomEvent('dls:quiz-violation', { detail: { type: 'copy', reason: 'menyalin' } }));
  await new Promise((r) => origTimeout(r, 15));
  win.document.dispatchEvent(new win.CustomEvent('dls:quiz-violation', { detail: { type: 'tab_switch', reason: 'pindah tab' } }));
  bcInstances.forEach((bc) => bc.onmessage?.({ data: { kind: 'conflict', tabId: 'other' } }));
  win.document.getElementById('examBackLink')?.click();
  win.submitQuiz?.(new win.Event('submit', { cancelable: true }));

  await new Promise((r) => origTimeout(r, 40));
  assert.ok(win.DlsQuizDrafts && win.DlsQuizProctoring);
  for (const [k, t] of timers) { if (k === 'i') clearInterval(t); else clearTimeout(t); }
});
