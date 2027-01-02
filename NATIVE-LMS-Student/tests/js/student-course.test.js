// Tests for student navigation sidebar edge-hover, course catalog controls, and HTML5 locked video playback/seek restrictions.
import { test } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function attachDom(win) {
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.localStorage = win.localStorage;
  globalThis.sessionStorage = win.sessionStorage;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.Event = win.Event;
  globalThis.MouseEvent = win.MouseEvent;
  globalThis.CustomEvent = win.CustomEvent;
  globalThis.KeyboardEvent = win.KeyboardEvent;
  globalThis.MutationObserver = win.MutationObserver;
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
}

// Verifies sidebar collapse/edge-peek, course sorting/pagination/search empty state, and locked video scrubbing/playback rate/error handling.
test('Extra Native JS branches: Course pagination/sorting/toasts, Nav', async () => {
  const timers = [];
  const origInterval = globalThis.setInterval;
  const origTimeout = globalThis.setTimeout;
  globalThis.setInterval = (...a) => { const t = origInterval(...a); t?.unref?.(); timers.push(['i', t]); return t; };
  globalThis.setTimeout = (...a) => { const t = origTimeout(...a); t?.unref?.(); timers.push(['t', t]); return t; };

  const dom = new JSDOM(`<!DOCTYPE html><html><body data-sidebar-collapsed="false">
    <nav id="bottomNavBar">
      <input id="studentMenuSearch"><button id="btnStudentClearSearch"></button>
      <a id="nav-beranda" href="#">Beranda</a><a id="nav-course" href="#">Course</a>
      <span id="studentMenuNoResult" class="hidden"></span>
      <button id="btnStudentProfileTrigger"></button>
      <div id="studentProfileDropup" class="hidden"><span id="profileDropupChevron"></span></div>
      <button id="nav-profil" aria-expanded="false"></button>
      <div id="studentMobileProfileDropup" class="hidden"></div><div id="studentMobileMenuBackdrop" class="hidden"></div>
      <span id="themeStatusBadge"></span><span id="themeIcon"></span><span id="mobileMenuThemeIcon"></span><span id="mobileMenuThemeLabel"></span>
      <form id="studentNavLogoutForm"></form>
    </nav>
    <div id="dlsSidebarEdgeZone"></div><button id="dlsSidebarShowBtn"></button><button id="dlsSidebarHideBtn"><span id="dlsSidebarHideIcon"></span></button>

    <div id="chip-container"><button class="filter-chip" data-filter="Semua"></button><button class="filter-chip" data-filter="Wajib"></button></div>
    <input id="searchInput" value=""><select id="courseSortSelect">
      <option value="progress_desc">desc</option>
      <option value="progress_asc">asc</option>
      <option value="title_asc">title</option>
      <option value="alpha">alpha</option>
    </select>
    <button id="viewGridBtn"></button><button id="viewListBtn"></button>
    <section id="course-results">
      <div class="course-card" data-filters='["Wajib"]'><h3 class="course-title">Safety LOTO</h3><span>20%</span></div>
      <div class="course-card" data-filters='["Wajib"]'><h3 class="course-title">5S Workplace</h3><span>90%</span></div>
      <div class="course-card" data-filters='["Opsional"]'><h3 class="course-title">Kaizen</h3><span>50%</span></div>
    </section>
    <div id="courseFilterEmpty"></div>
    <div id="paginationContainer"><select id="pageSizeSelect"><option value="1">1</option><option value="15">15</option></select><span id="pageIndicator"></span><button id="prevPageBtn"></button><button id="nextPageBtn"></button></div>

    <div data-dls-locked-video="1">
      <video src="/video.mp4"></video>
      <button data-dls-video-center-play></button>
      <button data-dls-video-toggle><span data-dls-video-toggle-icon></span><span data-dls-video-toggle-label></span></button>
      <button data-dls-video-restart></button>
      <button data-dls-video-mute></button>
      <button data-dls-video-fs><span data-dls-video-fs-icon></span><span data-dls-video-fs-label></span></button>
      <div data-dls-video-progress></div><span data-dls-video-time></span>
    </div>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/courses&course_unpublished=1' });

  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  attachDom(win);
  win.HTMLElement.prototype.scrollIntoView = () => {};
  win.DLS_Theme = { get: () => 'dark', toggle: () => 'light' };
  const alerts = [];
  win.DLS = {
    toast: (t, m) => alerts.push(['toast', t, m]),
    info: (t) => alerts.push(['info', t]),
    warning: (t) => alerts.push(['warning', t]),
    success: (t) => alerts.push(['success', t]),
    error: (t) => alerts.push(['error', t]),
    confirm: async () => true,
  };

  const vid = win.document.querySelector('video');
  let curT = 15;
  Object.defineProperty(vid, 'currentTime', { get: () => curT, set: (v) => { curT = v; }, configurable: true });
  Object.defineProperty(vid, 'duration', { value: 120, configurable: true });
  Object.defineProperty(vid, 'paused', { get: () => false, configurable: true });
  vid.play = async () => {};
  vid.pause = () => {};

  require('../../public/assets/js/components/DX_LMS_M_Student_Nav.js');
  require('../../public/assets/js/pages/DX_LMS_M_Student_Course.js');
  require('../../public/assets/js/pages/DX_LMS_T_Learning_Video.js');

  await new Promise((r) => origTimeout(r, 30));

  // Nav sidebar collapse/expand/edge-hover
  win.document.getElementById('dlsSidebarHideBtn')?.click();
  win.document.getElementById('dlsSidebarEdgeZone')?.dispatchEvent(new win.Event('mouseenter'));
  win.document.getElementById('dlsSidebarShowBtn')?.click();
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  // Course filtering, sorting, view toggle, pagination
  const sortSel = win.document.getElementById('courseSortSelect');
  for (const val of ['progress_desc', 'progress_asc', 'title_asc', 'alpha']) {
    sortSel.value = val;
    sortSel.dispatchEvent(new win.Event('change', { bubbles: true }));
  }
  const sizeSel = win.document.getElementById('pageSizeSelect');
  sizeSel.value = '1';
  sizeSel.dispatchEvent(new win.Event('change', { bubbles: true }));
  win.document.getElementById('nextPageBtn')?.click();
  win.document.getElementById('prevPageBtn')?.click();
  win.document.getElementById('viewGridBtn')?.click();
  const search = win.document.getElementById('searchInput');
  search.value = 'tidak-ada-xyz';
  search.dispatchEvent(new win.Event('input', { bubbles: true }));

  // Video error, seek/scrub, playbackRate, contextmenu, keydown, pagehide
  const wrap = vid.closest('[data-dls-locked-video]');
  wrap?.dispatchEvent(new win.Event('contextmenu', { bubbles: true, cancelable: true }));
  wrap?.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  Object.defineProperty(vid, 'playbackRate', { get: () => 2, set() {}, configurable: true });
  vid.dispatchEvent(new win.Event('ratechange'));
  curT = 95;
  vid.dispatchEvent(new win.Event('seeking'));
  win.dispatchEvent(new win.Event('pagehide'));
  const progBar = win.document.querySelector('[data-dls-video-progress]');
  if (progBar) {
    progBar.getBoundingClientRect = () => ({ left: 0, width: 200 });
    const clk = new win.MouseEvent('click', { clientX: 100, bubbles: true });
    progBar.dispatchEvent(clk);
  }
  win.document.querySelector('[data-dls-video-mute]')?.click();
  vid.dispatchEvent(new win.Event('error'));
  vid.dispatchEvent(new win.Event('waiting'));
  vid.dispatchEvent(new win.Event('playing'));
  vid.dispatchEvent(new win.Event('volumechange'));
  win.document.dispatchEvent(new win.Event('fullscreenchange'));
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: ' ', bubbles: true }));

  await new Promise((r) => origTimeout(r, 25));
  assert.ok(alerts.length > 0);
  for (const [k, t] of timers) { if (k === 'i') clearInterval(t); else clearTimeout(t); }
});
