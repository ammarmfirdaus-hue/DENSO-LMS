// Tests for DX_LMS_M_Top_Progress.js and DX_LMS_M_Soft_Nav.js lifecycle and routing.
import { describe, test, expect, afterEach, jest } from '@jest/globals';

const { JSDOM } = require('jsdom');

function attachWin(html, url = 'https://student.test/?route=/student') {
  const dom = new JSDOM(`<!doctype html><html><head></head><body>${html}</body></html>`, { url });
  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  win.scrollTo = jest.fn();
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.Event = win.Event;
  globalThis.CustomEvent = win.CustomEvent;
  globalThis.DOMParser = win.DOMParser;
  globalThis.URL = win.URL;
  globalThis.Headers = win.Headers || class { constructor(init = {}) { this.map = new Map(Object.entries(init).map(([k, v]) => [k.toLowerCase(), String(v)])); } get(k) { return this.map.get(String(k).toLowerCase()) || ''; } };
  win.requestAnimationFrame = (cb) => setTimeout(cb, 0);
  win.cancelAnimationFrame = (id) => clearTimeout(id);
  globalThis.requestAnimationFrame = win.requestAnimationFrame;
  globalThis.cancelAnimationFrame = win.cancelAnimationFrame;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  globalThis.AbortController = win.AbortController || globalThis.AbortController;
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
  return win;
}

describe('DX_LMS_M_Top_Progress and DX_LMS_M_Soft_Nav', () => {
  afterEach(() => {
    jest.useRealTimers();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.HTMLElement;
    delete globalThis.Element;
    delete globalThis.Node;
    delete globalThis.Event;
    delete globalThis.CustomEvent;
    delete globalThis.DOMParser;
    delete globalThis.getComputedStyle;
  });

  test('DX_LMS_M_Top_Progress tracks tasks, explicit fractions, transitions, and reset', () => {
    jest.useFakeTimers();
    const win = attachWin('<div id="app"></div>');
    win.fetch = jest.fn(() => Promise.resolve({ ok: true }));
    globalThis.fetch = win.fetch;

    jest.resetModules();
    require('../../public/assets/js/utils/DX_LMS_M_Top_Progress.js');

    const progress = win.DLS_TopProgress;
    expect(progress).toBeDefined();

    const t1 = progress.start({ immediate: true });
    progress.setTaskProgress(t1, 0.5);
    const bar = win.document.getElementById('dlsTopProgressBar');
    expect(bar).not.toBeNull();
    expect(bar.style.opacity).toBe('1');

    const t2 = progress.start({ immediate: true });
    progress.done(t1);
    progress.done(t2);
    expect(bar.firstElementChild.style.transform).toBe('scaleX(1)');

    jest.advanceTimersByTime(260);
    expect(bar.style.opacity).toBe('0');

    progress.beginNavigation();
    expect(bar.style.opacity).toBe('1');
    progress.reset();
    expect(bar.style.opacity).toBe('0');

    // Fetch wrapper skips heartbeat and soft-nav requests safely.
    expect(() => win.fetch('/api/heartbeat')).not.toThrow();
    expect(() => win.fetch('/?route=/student', { headers: { 'X-DLS-Soft-Nav': '1' } })).not.toThrow();
  });

  test('DX_LMS_M_Top_Progress wraps fetch, tracks navigation clicks, forms, and pageshow', async () => {
    jest.useFakeTimers();
    const win = attachWin(`
      <a id="fullNav" href="?route=/student/learning">Learn</a>
      <a id="softNav" href="?route=/student/courses">Courses</a>
      <form id="myForm" action="/submit"></form>
    `);
    Object.defineProperty(win.document, 'readyState', { value: 'loading', writable: true, configurable: true });
    win.performance.getEntriesByType = () => [{ startTime: 0, responseEnd: 400 }];
    Object.defineProperty(win.navigator, 'connection', { value: { rtt: 120 }, configurable: true });

    let failNext = false;
    win.fetch = jest.fn(() => (failNext ? Promise.reject(new Error('net')) : Promise.resolve({ ok: true })));
    globalThis.fetch = win.fetch;
    win.DLS_SoftNav = { isSoftNavRoute: (u) => /\/student\/courses/i.test(String(u)) };

    jest.resetModules();
    require('../../public/assets/js/utils/DX_LMS_M_Top_Progress.js');

    const bar = win.document.getElementById('dlsTopProgressBar');
    expect(bar.style.opacity).toBe('1');
    win.dispatchEvent(new win.Event('load'));
    jest.advanceTimersByTime(220);
    expect(bar.style.opacity).toBe('0');

    // Tracked fetch success & failure + skip keepalive/SSE.
    await win.fetch({ url: '/api/courses' });
    await win.fetch('/api/keepalive', { keepalive: true });
    await win.fetch('/api/sse', { headers: { Accept: 'text/event-stream' } });
    failNext = true;
    await expect(win.fetch('/api/fail')).rejects.toThrow('net');

    // Soft-nav anchor is ignored; non-soft-nav anchor starts navigation.
    const softEl = win.document.getElementById('softNav');
    softEl.addEventListener('click', (e) => e.preventDefault());
    softEl.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));

    const fullEl = win.document.getElementById('fullNav');
    const fullEvt = new win.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    fullEl.addEventListener('click', (e) => e.preventDefault());
    fullEl.dispatchEvent(fullEvt);

    // Form submit triggers beginNavigation; pageshow clears it.
    const formEl = win.document.getElementById('myForm');
    formEl.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    expect(bar.style.opacity).toBe('1');

    // Safety timer & pageshow branches.
    jest.advanceTimersByTime(12500);
    win.DLS_TopProgress.beginNavigation();
    const ps = new win.Event('pageshow');
    ps.persisted = true;
    win.dispatchEvent(ps);
    expect(bar.style.opacity).toBe('0');
  });

  test('DX_LMS_M_Soft_Nav allows portal routes, rejects auth/learning, and syncs outer JSON & dialogs', async () => {
    const win = attachWin(`
      <header id="topAppBar"><h1>Old</h1></header>
      <main class="dls-main"><p>Old Content</p></main>
      <nav id="bottomNavBar">
        <a id="nav-beranda" class="dls-nav-item is-active" href="?route=/student"><span class="dls-nav-icon-default"></span></a>
        <a id="nav-nilai" class="dls-nav-item" href="?route=/student/nilai"><span class="dls-nav-icon-default"></span></a>
      </nav>
      <dialog id="dlsEditProfileModal"></dialog>
      <dialog id="oldPageModal"></dialog>
      <script type="application/json" id="oldConfig">{}</script>
    `);

    const nextHtml = `
      <!doctype html>
      <html>
        <head><title>Nilai Saya</title></head>
        <body class="dls-app-shell">
          <header id="topAppBar"><h1>Nilai Saya</h1></header>
          <main class="dls-main"><p>Fresh Grades</p></main>
          <nav id="bottomNavBar">
            <a id="nav-beranda" class="dls-nav-item" href="?route=/student"><span class="dls-nav-icon-default"></span></a>
            <a id="nav-nilai" class="dls-nav-item is-active" aria-current="page" href="?route=/student/nilai"><span class="dls-nav-icon-default"></span></a>
          </nav>
          <dialog id="dlsEditProfileModal"></dialog>
          <dialog id="gradeDetailModal"></dialog>
          <script type="application/json" id="dlsGradesChartData">{"course":[]}</script>
        </body>
      </html>
    `;

    win.fetch = jest.fn(() => Promise.resolve({
      ok: true,
      url: 'https://student.test/?route=/student/nilai',
      headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'text/html; charset=utf-8' : '') },
      text: () => Promise.resolve(nextHtml),
      body: null
    }));
    globalThis.fetch = win.fetch;

    const pageChanged = jest.fn();
    win.addEventListener('dls:page-changed', pageChanged);

    jest.resetModules();
    require('../../public/assets/js/utils/DX_LMS_M_Soft_Nav.js');

    expect(win.DLS_SoftNav.isSoftNavRoute('https://student.test/?route=/student/nilai')).toBe(true);
    expect(win.DLS_SoftNav.isSoftNavRoute('https://student.test/?route=/student/courses')).toBe(true);
    expect(win.DLS_SoftNav.isSoftNavRoute('https://student.test/?route=/student/learning')).toBe(false);
    expect(win.DLS_SoftNav.isSoftNavRoute('https://student.test/?route=/auth/logout')).toBe(false);
    expect(win.DLS_SoftNav.isSoftNavRoute('https://evil.example/?route=/student')).toBe(false);

    await win.DLS_SoftNav.navigate('https://student.test/?route=/student/nilai');

    expect(win.document.title).toBe('Nilai Saya');
    expect(win.document.querySelector('main.dls-main').textContent).toContain('Fresh Grades');
    expect(win.document.getElementById('dlsGradesChartData')).not.toBeNull();
    expect(win.document.getElementById('gradeDetailModal')).not.toBeNull();
    expect(win.document.getElementById('oldConfig')).toBeNull();
    expect(win.document.getElementById('oldPageModal')).toBeNull();
    expect(win.document.getElementById('dlsEditProfileModal')).not.toBeNull();
    expect(win.document.getElementById('nav-nilai').classList.contains('is-active')).toBe(true);
    expect(pageChanged).toHaveBeenCalledTimes(1);
  });

  test('DX_LMS_M_Soft_Nav handles link clicks, stylesheets, dropup sync, scripts, streaming progress, and popstate', async () => {
    const win = attachWin(`
      <header id="topAppBar"><h1>Home</h1></header>
      <main class="dls-main"><a id="goCourses" href="?route=/student/courses">Courses</a><a id="skipExt" href="https://example.com">Ext</a></main>
      <div id="dlsStudentFooter">Outer Footer</div>
      <nav id="bottomNavBar">
        <a id="nav-beranda" class="dls-nav-item is-active" href="?route=/student"><span class="dls-nav-icon-default" style="color:red"></span></a>
        <a id="nav-courses" class="dls-nav-item" href="?route=/student/courses"><span class="dls-nav-icon-default" style=""></span></a>
        <button class="dls-mobile-profile-trigger"><span class="dls-nav-icon-default"></span></button>
      </nav>
      <div id="studentMobileProfileDropup"><div class="grid"><a role="menuitem" href="?route=/student/profil">Profil</a></div></div>
      <div id="studentMobileMenuBackdrop"></div>
      <dialog id="openModal"></dialog>
      <script src="/assets/vendor/chart.umd.min.js"></script>
    `);
    win.Chart = function Chart() {};
    win.document.head.innerHTML = '<link rel="stylesheet" href="/assets/css/base.css?v=1">';
    win.document.body.className = 'dls-app-shell dls-sidebar-collapsed';

    const openDialog = win.document.getElementById('openModal');
    openDialog.open = true;
    openDialog.close = jest.fn();

    const streamedHtml = `
      <!doctype html>
      <html>
        <head>
          <title>Courses</title>
          <link rel="stylesheet" href="/assets/css/base.css?v=2">
          <link rel="stylesheet" href="/assets/css/courses.css?v=1">
          <script src="/assets/vendor/chart.umd.min.js"></script>
          <script src="/assets/js/pages/DX_LMS_T_Courses.js?v=1"></script>
        </head>
        <body class="dls-app-shell dls-courses-page">
          <header id="topAppBar"><h1>Courses</h1></header>
          <main class="dls-main">
            <div id="sectionTop">Course List</div>
            <div id="dlsStudentFooter">Dup Footer</div>
            <script>window.__inlineRan = true;</script>
            <script>if (window.DLS_Theme) {}</script>
          </main>
          <nav id="bottomNavBar">
            <a id="nav-beranda" class="dls-nav-item" href="?route=/student"><span class="dls-nav-icon-default" style=""></span></a>
            <a id="nav-courses" class="dls-nav-item is-active" aria-current="page" href="?route=/student/courses"><span class="dls-nav-icon-default" style="color:blue"></span></a>
            <button class="dls-mobile-profile-trigger is-active"><span class="dls-nav-icon-default" style="color:blue"></span></button>
          </nav>
          <div id="studentMobileProfileDropup"><div class="grid"><a role="menuitem" class="is-active" aria-current="page" href="?route=/student/profil">Profil</a></div></div>
        </body>
      </html>
    `;

    const bytes = new TextEncoder().encode(streamedHtml);
    win.fetch = jest.fn(() => {
      let sent = false;
      return Promise.resolve({
        ok: true,
        url: 'https://student.test/?route=/student/courses#sectionTop',
        headers: {
          get: (k) => {
            const lk = k.toLowerCase();
            if (lk === 'content-type') return 'text/html; charset=utf-8';
            if (lk === 'content-length') return String(bytes.byteLength);
            return '';
          }
        },
        body: {
          getReader: () => ({
            read: () => {
              if (sent) return Promise.resolve({ done: true, value: null });
              sent = true;
              return Promise.resolve({ done: false, value: bytes });
            }
          })
        },
        text: () => Promise.resolve(streamedHtml)
      });
    });
    globalThis.fetch = win.fetch;
    globalThis.TextDecoder = TextDecoder;

    const progressSetSpy = jest.fn();
    win.DLS_TopProgress = {
      start: jest.fn(() => 7),
      setTaskProgress: progressSetSpy,
      done: jest.fn()
    };

    const origAppend = win.document.body.appendChild.bind(win.document.body);
    win.document.body.appendChild = (el) => {
      const res = origAppend(el);
      if (el.tagName === 'SCRIPT' && el.src && typeof el.onload === 'function') {
        setTimeout(() => el.onload(), 0);
      }
      return res;
    };

    const scrollIntoView = jest.fn();
    jest.resetModules();
    require('../../public/assets/js/utils/DX_LMS_M_Soft_Nav.js');

    // Click external link is ignored by soft-nav without triggering fetch.
    const extEl = win.document.getElementById('skipExt');
    extEl.addEventListener('click', (e) => e.preventDefault());
    const extEvt = new win.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    extEl.dispatchEvent(extEvt);
    expect(win.fetch).not.toHaveBeenCalled();

    // Click valid soft-nav link intercepts and runs full swap pipeline.
    const linkEvt = new win.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    win.document.getElementById('goCourses').dispatchEvent(linkEvt);
    expect(linkEvt.defaultPrevented).toBe(true);

    await new Promise((r) => setTimeout(r, 30));

    expect(progressSetSpy).toHaveBeenCalledWith(7, 1);
    expect(openDialog.close).toHaveBeenCalled();
    expect(win.document.body.classList.contains('dls-sidebar-collapsed')).toBe(true);
    expect(win.document.body.classList.contains('dls-courses-page')).toBe(true);
    expect(win.document.querySelectorAll('head link[rel="stylesheet"]')).toHaveLength(2);
    expect(win.document.querySelectorAll('#dlsStudentFooter')).toHaveLength(1);
    expect(win.document.getElementById('studentMobileProfileDropup').classList.contains('hidden')).toBe(true);
    expect(win.document.getElementById('studentMobileMenuBackdrop').classList.contains('hidden')).toBe(true);

    // Hash scroll branch on subsequent navigation.
    const targetEl = win.document.getElementById('sectionTop');
    if (targetEl) targetEl.scrollIntoView = scrollIntoView;
    win.history.pushState({}, '', 'https://student.test/?route=/student/courses');
    win.dispatchEvent(new win.Event('popstate'));
    await new Promise((r) => setTimeout(r, 30));
    expect(win.DLS_TopProgress.done).toHaveBeenCalled();
  });

  test('DX_LMS_M_Soft_Nav mounts Edit Profile modal, body stylesheet, and script when navigating from a page without it', async () => {
    const win = attachWin(`
      <header id="topAppBar"><h1>Kursus Saya</h1></header>
      <main class="dls-main">Courses Body</main>
      <nav id="bottomNavBar"></nav>
    `);
    const loadedSrcs = [];
    const origAppend = win.document.body.appendChild.bind(win.document.body);
    win.document.body.appendChild = (el) => {
      const res = origAppend(el);
      if (el.tagName === 'SCRIPT' && el.src) {
        loadedSrcs.push(el.getAttribute('src') || '');
        if (typeof el.onload === 'function') setTimeout(() => el.onload(), 0);
      }
      return res;
    };

    const profileHtml = `
      <!doctype html>
      <html>
        <head>
          <title>Profil Saya</title>
          <style data-dls-page-style="settings">.toggle-track{width:44px}</style>
        </head>
        <body class="dls-app-shell">
          <header id="topAppBar"><h1>Profil</h1></header>
          <main class="dls-main">Profile Body</main>
          <link rel="stylesheet" href="/assets/css/components/DX_LMS_M_Edit_Profile_Modal.css?v=1">
          <dialog id="dlsEditProfileModal" data-open="false"></dialog>
          <script src="/assets/js/components/DX_LMS_M_Edit_Profile_Modal.js?v=1"></script>
        </body>
      </html>
    `;
    win.fetch = jest.fn(() => Promise.resolve({
      ok: true,
      url: 'https://student.test/?route=/student/profil',
      headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'text/html' : '') },
      text: () => Promise.resolve(profileHtml),
    }));
    globalThis.fetch = win.fetch;

    jest.resetModules();
    require('../../public/assets/js/utils/DX_LMS_M_Soft_Nav.js');
    await win.DLS_SoftNav.navigate('https://student.test/?route=/student/profil');

    expect(win.document.getElementById('dlsEditProfileModal')).not.toBeNull();
    expect(win.document.querySelector('head link[href*="DX_LMS_M_Edit_Profile_Modal.css"]')).not.toBeNull();
    expect(win.document.querySelector('head style[data-dls-softnav-style]')?.textContent).toContain('.toggle-track');
    expect(loadedSrcs.some((s) => s.includes('DX_LMS_M_Edit_Profile_Modal.js'))).toBe(true);
  });
});
