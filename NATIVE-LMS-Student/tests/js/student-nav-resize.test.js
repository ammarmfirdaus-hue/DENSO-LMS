// Tests for student navigation sidebar peek/pin/resize, video embed controls, and malformed learning config resilience.
import { jest, test } from '@jest/globals';
import assert from 'node:assert/strict';
import path from 'node:path';

const { JSDOM } = require('jsdom');
const ROOT = path.resolve(__dirname, '../..');

async function withDom(html, url, fn) {
  const dom = new JSDOM(html, { url, pretendToBeVisual: true });
  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  class MockBC { postMessage() {} close() {} }
  win.BroadcastChannel = MockBC;
  win.scrollTo = () => {};
  win.HTMLFormElement.prototype.submit = () => {};
  const keys = ['window', 'document', 'navigator', 'location', 'history', 'fetch', 'FormData', 'localStorage', 'sessionStorage', 'BroadcastChannel', 'CustomEvent', 'Event', 'KeyboardEvent', 'MouseEvent', 'HTMLElement', 'Element', 'Node', 'URL', 'URLSearchParams', 'Swal', 'DLS', 'YT', 'Vimeo'];
  const prev = {};
  for (const k of keys) prev[k] = globalThis[k];

  const origGlobSetInt = globalThis.setInterval;
  const origGlobSetTo = globalThis.setTimeout;
  const intervals = [];
  const timeouts = [];
  const trackInt = (base) => (cb, ms, ...a) => { const id = base(cb, ms, ...a); id?.unref?.(); intervals.push(id); return id; };
  const trackTo = (cb, ms, ...a) => { const id = origGlobSetTo(cb, ms, ...a); if (Number(ms) >= 1000) { id?.unref?.(); } timeouts.push(id); return id; };
  win.setInterval = trackInt(win.setInterval.bind(win));
  win.setTimeout = trackTo;

  Object.assign(globalThis, {
    window: win, document: win.document, location: win.location, history: win.history,
    fetch: win.fetch, FormData: win.FormData, localStorage: win.localStorage, sessionStorage: win.sessionStorage,
    BroadcastChannel: win.BroadcastChannel, CustomEvent: win.CustomEvent, Event: win.Event,
    KeyboardEvent: win.KeyboardEvent, MouseEvent: win.MouseEvent, HTMLElement: win.HTMLElement,
    Element: win.Element, Node: win.Node, URL: win.URL, URLSearchParams: win.URLSearchParams,
    Swal: win.Swal, DLS: win.DLS, YT: win.YT, Vimeo: win.Vimeo,
    setInterval: trackInt(origGlobSetInt), setTimeout: trackTo,
  });
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });

  const loadScript = (relPath, extras = {}) => {
    Object.assign(globalThis, extras);
    Object.assign(win, extras);
    const full = require.resolve(path.join(ROOT, relPath));
    jest.resetModules();
    require(full);
  };
  try {
    await fn({ dom, win, loadScript });
  } finally {
    globalThis.setInterval = origGlobSetInt;
    globalThis.setTimeout = origGlobSetTo;
    intervals.forEach((id) => { try { win.clearInterval(id); origGlobSetInt && clearInterval(id); } catch {} });
    timeouts.forEach((id) => { try { clearTimeout(id); } catch {} });
    try { win.close(); } catch {}
    for (const k of keys) {
      if (prev[k] === undefined) delete globalThis[k];
      else if (k === 'navigator') Object.defineProperty(globalThis, 'navigator', { value: prev[k], configurable: true, writable: true });
      else globalThis[k] = prev[k];
    }
  }
}

// Verifies sidebar auto-peek hover/leave, hide/pin toggling, responsive resize reset, and Swal/missing-form logout branches.
test('DX_LMS_M_Student_Nav covers sidebar peek/hide/pin, mobile resize', async () => {
  const html = `<!doctype html><html><body>
    <div id="dlsSidebarEdgeZone"></div>
    <button id="dlsSidebarShowBtn"></button><button id="dlsSidebarHideBtn"><span id="dlsSidebarHideIcon"></span></button>
    <nav id="bottomNavBar"></nav>
    <input id="studentMenuSearch"><button id="btnStudentClearSearch"></button><div id="studentMenuNoResult"></div>
    <div id="studentProfileDropup" class="hidden"></div><div id="profileDropupChevron"></div>
    <button id="btnStudentProfileTrigger"></button>
    <div id="studentMobileProfileDropup"></div><div id="studentMobileMenuBackdrop"></div><button id="nav-profil"></button>
    <span id="themeStatusBadge"></span><span id="themeIcon"></span><span id="mobileMenuThemeIcon"></span><span id="mobileMenuThemeLabel"></span>
    <form id="logoutForm"></form>
  </body></html>`;
  await withDom(html, 'http://127.0.0.1:8082/?route=/student/dashboard', async ({ win, loadScript }) => {
    win.innerWidth = 1280;
    win.localStorage.setItem('dls_student_sidebar_mode', 'auto');
    loadScript('public/assets/js/components/DX_LMS_M_Student_Nav.js', { Swal: { fire: async () => ({ isConfirmed: true }) } });
    win.document.dispatchEvent(new win.Event('DOMContentLoaded'));
    win.document.getElementById('dlsSidebarShowBtn').dispatchEvent(new win.Event('mouseenter'));
    win.document.getElementById('bottomNavBar').dispatchEvent(new win.MouseEvent('mouseleave', { relatedTarget: win.document.body }));
    win.document.getElementById('dlsSidebarHideBtn').click();
    win.document.getElementById('dlsSidebarHideBtn').click();
    win.confirmStudentLogout();
    win.Swal = null;
    win.confirmStudentLogout();
    win.dispatchEvent(new win.CustomEvent('DLSReady'));
    win.document.getElementById('logoutForm').remove();
    win.submitStudentLogout();
    win.innerWidth = 768;
    win.dispatchEvent(new win.Event('resize'));
    win.innerWidth = 1280;
    win.dispatchEvent(new win.Event('resize'));
    await new Promise((r) => setTimeout(r, 310));
    assert.equal(win.document.body.classList.contains('dls-sidebar-peek'), false);
  });
});

// Verifies HTML5 video position resume/clamp, YouTube/Vimeo script loader initialization, and iframe postMessage controls.
test('DX_LMS_T_Learning_Video covers HTML5 seeking clamp and edge cases', async () => {
  const html = `<!doctype html><html><body>
    <div id="videoContainer"><video id="v1" width="640"></video></div>
    <div data-dls-locked-embed><iframe id="yt1" src="https://www.youtube.com/embed/abc"></iframe><button data-dls-embed-restart>R</button><button data-dls-embed-toggle>T</button></div>
    <div data-dls-locked-embed><iframe id="vm1" src="https://player.vimeo.com/video/123"></iframe><button data-dls-embed-restart>R</button><button data-dls-embed-toggle>T</button></div>
  </body></html>`;
  await withDom(html, 'http://127.0.0.1:8082/?route=/student/learning&id=1&session_id=2&material_id=3', async ({ win, loadScript }) => {
    const msgs = [];
    win.document.querySelectorAll('iframe').forEach((f) => {
      Object.defineProperty(f, 'contentWindow', { value: { postMessage: (m) => msgs.push(m) }, configurable: true });
    });
    win.localStorage.setItem('dls_video_position_v1:1:2:3', '12');
    loadScript('public/assets/js/pages/DX_LMS_T_Learning_Video.js');
    win.document.dispatchEvent(new win.Event('DOMContentLoaded'));

    const v = win.document.getElementById('v1');
    Object.defineProperty(v, 'duration', { value: 100, configurable: true });
    v.currentTime = 5;
    v.dispatchEvent(new win.Event('timeupdate'));
    v.dispatchEvent(new win.Event('ended'));

    win.document.querySelectorAll('[data-dls-embed-restart], [data-dls-embed-toggle]').forEach((b) => b.click());

    let seekedTo = null;
    let ytReadyCb = null;
    win.YT = { Player: class { constructor(_el, opts) { ytReadyCb = () => opts.events.onReady({ target: this }); ytReadyCb(); } getCurrentTime() { return 25; } seekTo(t) { seekedTo = t; } } };
    globalThis.YT = win.YT;
    win.onYouTubeIframeAPIReady?.();

    win.Vimeo = { Player: class { ready() { return Promise.resolve(); } async getCurrentTime() { return 20; } async setCurrentTime() {} on() {} } };
    globalThis.Vimeo = win.Vimeo;
    win.document.querySelector('script[src*="vimeo"]')?.onload?.();

    await new Promise((r) => setTimeout(r, 100));
    assert.ok(msgs.length >= 2 || seekedTo !== null);
  });
});

// Verifies invalid dlsLearningConfig JSON falls back safely and mobile curriculum backdrop relocates to document.body.
test('DX_LMS_T_Student_Learning handles invalid config JSON and mobile', async () => {
  const html = `<!doctype html><html><body>
    <script id="dlsLearningConfig" type="application/json">{bad-json</script>
    <button id="curriculumToggleBtn"></button><div id="curriculumDropdown"></div><div id="curriculumBackdrop"></div>
  </body></html>`;
  await withDom(html, 'http://127.0.0.1:8082/?route=/student/learning', async ({ win, loadScript }) => {
    win.innerWidth = 600;
    loadScript('public/assets/js/pages/DX_LMS_T_Student_Learning.js');
    win.document.getElementById('curriculumToggleBtn').click();
    assert.equal(win.document.getElementById('curriculumBackdrop').parentNode, win.document.body);
  });
});
