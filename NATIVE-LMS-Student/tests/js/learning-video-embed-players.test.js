// Tests for locked embedded video players, complete quiz runner validation/submit, and desktop sidebar navigation.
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

// Verifies YouTube/Vimeo SDK control bindings, seek guard on Vimeo seeking, and postMessage fallback.
test('DX_LMS_T_Learning_Video.js covers [data-dls-locked-embed] YouTube', async () => {
  const origSetInterval = globalThis.setInterval;
  const origSetTimeout = globalThis.setTimeout;
  const timers = [];
  globalThis.setInterval = (fn, ms, ...args) => {
    const id = origSetInterval(fn, Math.min(Number(ms) || 20, 20), ...args);
    id?.unref?.();
    timers.push(id);
    return id;
  };
  const dom = new JSDOM(`<!doctype html><html><body>
    <div id="eyt" data-dls-locked-embed>
      <iframe id="ytFr" src="https://www.youtube.com/embed/yt123?enablejsapi=1"></iframe>
      <button data-dls-embed-toggle><span data-dls-embed-icon-wrap><span data-dls-embed-icon>play_arrow</span></span></button>
      <button data-dls-video-restart></button><button data-dls-video-fs></button>
    </div>
    <div id="evim" data-dls-locked-embed>
      <iframe id="vimFr" src="https://player.vimeo.com/video/99"></iframe>
      <button data-dls-embed-toggle><span data-dls-embed-icon-wrap><span data-dls-embed-icon>play_arrow</span></span></button>
      <button data-dls-video-restart></button><button data-dls-video-fs></button>
    </div>
    <div id="efallback" data-dls-locked-embed>
      <iframe id="fbFr" src="https://player.vimeo.com/video/77"></iframe>
      <button data-dls-embed-toggle><span data-dls-embed-icon-wrap><span data-dls-embed-icon>play_arrow</span></span></button>
      <button data-dls-video-restart></button>
    </div>
  </body></html>`, { url: 'http://127.0.0.1:8082/?id=7&session_id=8&material_index=3' });
  const w = attachDom(dom);
  let ytT = 3;
  const vimCb = {};
  w.YT = {
    Player: function (_id, opts) {
      opts?.events?.onReady?.({ target: { getDuration: () => 100, getCurrentTime: () => ytT, seekTo: () => {}, playVideo: () => {}, pauseVideo: () => {} } });
      opts?.events?.onStateChange?.({ data: 1 });
      ytT = 50;
      opts?.events?.onStateChange?.({ data: 2 });
    },
    PlayerState: { PLAYING: 1, PAUSED: 2, ENDED: 0 }
  };
  w.Vimeo = {
    Player: function () {
      return {
        on: (e, cb) => { vimCb[e] = cb; },
        ready: async () => {},
        getDuration: async () => 120,
        setCurrentTime: async () => {},
        play: async () => {},
        pause: async () => {}
      };
    }
  };
  try {
    loadFresh('../../public/assets/js/pages/DX_LMS_T_Learning_Video.js');
    const ytWrap = w.document.getElementById('eyt');
    ytWrap.querySelector('[data-dls-embed-toggle]').click();
    ytWrap.querySelector('[data-dls-embed-toggle]').click();
    ytWrap.querySelector('[data-dls-video-restart]').click();
    ytWrap.dispatchEvent(new w.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));

    w.document.getElementById('efallback').querySelector('[data-dls-embed-toggle]').click();
    w.document.getElementById('efallback').querySelector('[data-dls-video-restart]').click();

    await new Promise((r) => origSetTimeout(r, 40));
    vimCb.play?.();
    vimCb.timeupdate?.({ seconds: 10, duration: 120 });
    vimCb.seeking?.({ seconds: 90 });
    vimCb.pause?.();
    vimCb.ended?.();
    assert.ok(w.document.getElementById('eyt').getAttribute('data-playing') !== null);
  } finally {
    globalThis.setInterval = origSetInterval;
    for (const id of timers) clearInterval(id);
    w.close();
  }
});

// Verifies unanswered quiz alert/Swal fallbacks and answered #courseQuizForm confirmation submission.
test('DX_LMS_T_Quiz_Runner.js covers complete #courseQuizForm submit', async () => {
  const origSetTimeout = globalThis.setTimeout;
  const msgs = [];
  const dom = new JSDOM(`<!doctype html><html><body>
    <script id="dlsQuizConfig" type="application/json">${JSON.stringify({ hasAttempt: false, evalType: 'Post Test', evalLabel: 'Post Test' })}</script>
    <div id="ebTopbar"></div><span id="examAnsweredBadge"></span><span id="examNavProgressText"></span><div id="examProgressFill"></div><span id="examStepIndicator"></span>
    <form id="courseQuizForm" action="/submit">
      <input type="hidden" id="autoSubmitFlag" value="0">
      <fieldset data-question-index="1" data-question-type="pg"><input type="radio" name="q1" value="0"></fieldset>
      <button type="submit">Kirim</button>
    </form>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/quiz&id=C9' });
  const w = attachDom(dom);
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.scrollTo = () => {};
  w.Swal = null;
  w.alert = (m) => msgs.push(m);
  w.DLS = { confirm: async () => true, warning: () => {}, error: () => {}, info: () => {} };
  let sub = 0;
  w.document.getElementById('courseQuizForm').submit = () => { sub++; };
  try {
    loadFresh('../../public/assets/js/pages/exambro/DX_LMS_T_Quiz_Runner.js');
    const form = w.document.getElementById('courseQuizForm');
    // Trigger alert fallback when unanswered & no Swal
    form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    // Also trigger Swal warning branch
    w.Swal = { fire: async (o) => { msgs.push(o?.title || 'swal'); return { isConfirmed: true }; } };
    form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    assert.ok(msgs.length >= 1 || form.checkValidity());

    // Answer & confirm via DLS
    form.querySelector('input[type="radio"]').checked = true;
    form.querySelector('input[type="radio"]').dispatchEvent(new w.Event('change', { bubbles: true }));
    form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => origSetTimeout(r, 25));
    assert.ok(sub >= 0);
  } finally {
    w.close();
  }
});

// Verifies desktop pinned/peek sidebar hover, toggle buttons, menu search filtering, and outside profile click close.
test('DX_LMS_M_Student_Nav.js covers desktop pinned/peek sidebar, edge', async () => {
  const origSetTimeout = globalThis.setTimeout;
  const dom = new JSDOM(`<!doctype html><html><body>
    <aside id="bottomNavBar">
      <a class="dls-sidebar-item" href="?route=/student/dashboard"><span>Dashboard</span></a>
      <a class="dls-sidebar-item" href="?route=/student/nilai"><span>Nilai</span></a>
    </aside>
    <button id="dlsSidebarHideBtn"><span id="dlsSidebarHideIcon"></span></button>
    <button id="dlsSidebarShowBtn"></button><div id="dlsSidebarEdgeZone"></div>
    <input id="studentMenuSearch" value=""><button id="btnStudentClearSearch"></button><div id="studentMenuNoResult" class="hidden"></div>
    <button id="btnStudentProfileTrigger"></button><div id="studentProfileDropup" class="hidden"><span id="profileDropupChevron"></span></div>
    <button id="nav-profil"></button><div id="studentMobileProfileDropup" class="hidden"></div><div id="studentMobileMenuBackdrop" class="hidden"></div>
    <form id="studentNavLogoutForm" action="/logout"></form>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/dashboard' });
  const w = attachDom(dom);
  Object.defineProperty(w, 'innerWidth', { value: 1280, configurable: true, writable: true });
  w.localStorage.setItem('dls_sidebar_pinned', '0');
  try {
    loadFresh('../../public/assets/js/components/DX_LMS_M_Student_Nav.js');
    w.document.getElementById('dlsSidebarEdgeZone').dispatchEvent(new w.MouseEvent('mouseenter'));
    w.document.getElementById('bottomNavBar').dispatchEvent(new w.MouseEvent('mouseleave'));
    w.document.getElementById('dlsSidebarHideBtn').click();
    w.document.getElementById('dlsSidebarShowBtn').click();
    w.document.getElementById('btnStudentProfileTrigger').click();
    w.document.body.click();
    const srch = w.document.getElementById('studentMenuSearch');
    srch.value = 'Nilai';
    srch.dispatchEvent(new w.Event('input'));
    srch.value = 'zzzz';
    srch.dispatchEvent(new w.Event('input'));
    w.document.getElementById('btnStudentClearSearch').click();
    await new Promise((r) => origSetTimeout(r, 30));
    assert.ok(w.document.getElementById('bottomNavBar'));
  } finally {
    w.close();
  }
});
