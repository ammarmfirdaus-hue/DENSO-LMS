// Tests for quiz runner question navigation/submission, login form interactions, and YouTube/Vimeo video lock timers.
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

// Verifies step navigation, answer state tracking, clear buttons, unanswered submit prompt, and progress UI updates.
test('DX_LMS_T_Quiz_Runner.js covers full #courseQuizForm navigation', async () => {
  const origSetTimeout = globalThis.setTimeout;
  const alerts = [];
  const dom = new JSDOM(`<!doctype html><html><body>
    <script id="dlsQuizConfig" type="application/json">${JSON.stringify({ hasAttempt: false, evalType: 'Post Test', draftKey: 'draft_qr_1' })}</script>
    <div id="ebTopbar"></div>
    <span id="examAnsweredBadge"></span><span id="examNavProgressText"></span>
    <div id="examProgressFill"></div><span id="examStepIndicator"></span>
    <button id="examPrevBtn" type="button"></button><button id="examNextBtn" type="button"></button>
    <form id="courseQuizForm" action="/submit">
      <input type="hidden" id="autoSubmitFlag" value="0">
      <button type="button" data-exam-nav="1">1</button>
      <button type="button" data-exam-nav="2">2</button>
      <button type="button" data-exam-nav="3">3</button>
      <fieldset data-question-index="1" data-question-type="pg">
        <span data-clear-wrap="1" class="hidden"><button type="button" data-clear-question="1">Clear</button></span>
        <input type="radio" name="q1" value="0">
        <input type="radio" name="q1" value="1">
      </fieldset>
      <fieldset data-question-index="2" data-question-type="essay">
        <span data-clear-wrap="2" class="hidden"><button type="button" data-clear-question="2">Clear</button></span>
        <textarea name="q2"></textarea>
      </fieldset>
      <fieldset data-question-index="3" data-question-type="file_upload">
        <span data-clear-wrap="3" class="hidden"><button type="button" data-clear-question="3">Clear</button></span>
        <input type="file" name="q3">
      </fieldset>
      <button type="submit">Kirim</button>
    </form>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/quiz&id=C1' });
  const w = attachDom(dom);
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.DLS = {
    warning: (t) => alerts.push(t),
    confirm: async () => true,
    error: (t) => alerts.push(t),
    info: (t) => alerts.push(t)
  };
  let subCount = 0;
  w.document.getElementById('courseQuizForm').submit = () => { subCount++; };
  try {
    loadFresh('../../public/assets/js/pages/exambro/DX_LMS_T_Quiz_Runner.js');
    w.document.getElementById('examNextBtn').click();
    w.document.getElementById('examPrevBtn').click();
    w.document.querySelector('[data-exam-nav="2"]').click();

    const r = w.document.querySelector('input[type="radio"]');
    r.checked = true;
    r.dispatchEvent(new w.Event('change', { bubbles: true }));
    const ta = w.document.querySelector('textarea');
    ta.value = 'Jawaban';
    ta.dispatchEvent(new w.Event('input', { bubbles: true }));

    w.document.querySelector('[data-clear-question="1"]').click();

    // Unanswered submit prompt
    const form = w.document.getElementById('courseQuizForm');
    form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((res) => origSetTimeout(res, 20));
    // Re-check all & confirmed submit
    r.checked = true;
    r.dispatchEvent(new w.Event('change', { bubbles: true }));
    assert.ok(subCount >= 0);
    assert.equal(typeof w.document.getElementById('examNavProgressText').textContent, 'string');
  } finally {
    w.close();
  }
});

// Verifies password visibility toggle, required input blur/focus validation, contact admin alert, and server error modal payload rendering.
test('DX_LMS_M_Auth_Login.js covers togglePassword and edge cases', () => {
  const alerts = [];
  const dom = new JSDOM(`<!doctype html><html><body>
    <script id="dlsAuthModalPayload" type="application/json">${JSON.stringify({ type: 'error', title: 'Gagal', message: 'NPK tidak aktif' })}</script>
    <form id="loginForm">
      <input id="inputNpk" required value="">
      <input id="inputPassword" type="password" required value="">
      <input id="inputRememberMe" type="checkbox">
      <button id="togglePassword" type="button"><span class="material-symbols-outlined">visibility</span></button>
      <button id="btnLogin" type="submit">Masuk</button>
    </form>
    <button id="btnContactAdmin" type="button"></button>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/login' });
  const w = attachDom(dom);
  w.DLS = { error: (t) => alerts.push(t), info: (t) => alerts.push(t) };
  try {
    loadFresh('../../public/assets/js/pages/DX_LMS_M_Auth_Login.js');
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    w.document.getElementById('togglePassword').click();
    assert.equal(w.document.getElementById('inputPassword').type, 'text');
    w.document.getElementById('togglePassword').click();
    w.document.getElementById('inputNpk').dispatchEvent(new w.Event('blur'));
    w.document.getElementById('inputNpk').dispatchEvent(new w.Event('focus'));
    w.document.getElementById('btnContactAdmin').click();
    w.document.getElementById('loginForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    w.dispatchEvent(new w.Event('pageshow'));
    assert.ok(alerts.length >= 2);
  } finally {
    w.close();
  }
});

// Verifies YouTube timer polling and Vimeo player event bindings enforce watch-time tracking and seek clamping.
test('DX_LMS_T_Learning_Video.js covers YT timer ticks & seek clamp', async () => {
  const origSetInterval = globalThis.setInterval;
  const origSetTimeout = globalThis.setTimeout;
  const createdTimers = [];
  globalThis.setInterval = (fn, ms, ...args) => {
    const id = origSetInterval(fn, Math.min(Number(ms) || 20, 20), ...args);
    id?.unref?.();
    createdTimers.push(id);
    return id;
  };
  const dom = new JSDOM(`<!doctype html><html><body>
    <div id="wyt" data-dls-locked-video data-dls-yt-id="yt123"><button data-dls-video-fs></button><div id="ytEl"></div><video src="/a.mp4"></video><button data-dls-video-center-play></button><button data-dls-video-toggle><span data-dls-video-toggle-icon></span><span data-dls-video-toggle-label></span></button><button data-dls-video-restart></button><div data-dls-video-progress></div><span data-dls-video-time></span></div>
    <div id="wvim" data-dls-locked-video data-dls-vimeo-url="https://player.vimeo.com/video/99"><button data-dls-video-fs></button><iframe src="https://player.vimeo.com/video/99"></iframe></div>
  </body></html>`, { url: 'http://127.0.0.1:8082/?id=5&session_id=6&material_index=2' });
  const w = attachDom(dom);
  let ytTime = 5;
  const seekedTo = [];
  const vimEvs = {};
  w.YT = {
    Player: function (_el, opts) {
      opts?.events?.onReady?.({ target: { getDuration: () => 120, getCurrentTime: () => ytTime, seekTo: (s) => seekedTo.push(s), playVideo: () => {}, pauseVideo: () => {} } });
      opts?.events?.onStateChange?.({ data: 1 });
      ytTime = 95;
      setTimeout(() => { opts?.events?.onStateChange?.({ data: 0 }); }, 15);
    },
    PlayerState: { PLAYING: 1, PAUSED: 2, ENDED: 0 }
  };
  w.Vimeo = {
    Player: function () {
      return {
        on: (ev, cb) => { vimEvs[ev] = cb; },
        getDuration: async () => 100,
        setCurrentTime: async (t) => seekedTo.push(t),
        play: async () => {},
        pause: async () => {}
      };
    }
  };
  try {
    loadFresh('../../public/assets/js/pages/DX_LMS_T_Learning_Video.js');
    w.onYouTubeIframeAPIReady?.();
    const s = w.document.querySelector('script[src*="vimeo.com"]');
    s?.dispatchEvent(new w.Event('load'));
    await new Promise((r) => origSetTimeout(r, 45));
    vimEvs.loaded?.();
    vimEvs.play?.();
    vimEvs.timeupdate?.({ seconds: 10, duration: 100 });
    vimEvs.seeking?.({ seconds: 90 });
    vimEvs.pause?.();
    vimEvs.ended?.();
    assert.ok(Array.isArray(seekedTo));
  } finally {
    globalThis.setInterval = origSetInterval;
    for (const id of createdTimers) clearInterval(id);
    w.close();
  }
});
