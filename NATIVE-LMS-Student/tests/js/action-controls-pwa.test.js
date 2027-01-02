// Tests for action control button decoration and PWA installation prompt/modal behavior.
import { jest, test, expect } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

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
  globalThis.KeyboardEvent = win.KeyboardEvent;
  globalThis.MutationObserver = win.MutationObserver;
  globalThis.requestAnimationFrame = (cb) => { cb(); return 1; };
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  if (!('innerText' in win.HTMLElement.prototype)) {
    Object.defineProperty(win.HTMLElement.prototype, 'innerText', {
      get() { return this.textContent; },
      configurable: true
    });
  }
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
  return win;
}

// Verifies action button classes, table icon collapsing, 2x2 grid grouping, ignore flag, and dynamic button observation.
test('DX_LMS_M_Action_Controls.js decorates buttons and edge cases', async () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <table><tbody><tr><td>
      <button id="rowDetail" type="button">Detail</button>
      <button id="rowCount" type="button">Lihat 2</button>
    </td></tr></tbody></table>
    <div id="gridGroup">
      <button type="button" style="color: rgb(255, 255, 255)">Tambah Data</button>
      <button type="button">Edit Data</button>
      <button type="button">Hapus Data</button>
      <button type="button">Unduh PDF</button>
    </div>
    <button id="ignoredBtn" type="button" data-dls-action-ignore="true">Abaikan</button>
    <input id="submitBtn" type="submit" value="Simpan" />
  </body></html>`, { url: 'http://127.0.0.1:8082/' });
  const win = attachDom(dom);
  let resolveFetch;
  const mockFetch = jest.fn(() => new Promise((resolve) => { resolveFetch = resolve; }));
  win.fetch = mockFetch;

  try {
    jest.resetModules();
    require('../../public/assets/js/utils/DX_LMS_M_Action_Controls.js');
    const detailBtn = win.document.getElementById('rowDetail');
    assert.equal(detailBtn.classList.contains('dls-action-icon-only'), true);
    assert.equal(detailBtn.getAttribute('title'), 'Detail');
    assert.equal(win.document.getElementById('rowCount').classList.contains('dls-action-icon-only'), false);
    assert.equal(win.document.getElementById('gridGroup').classList.contains('dls-action-grid-2x2'), true);
    assert.equal(win.document.getElementById('ignoredBtn').dataset.dlsActionDecorated, undefined);
    assert.equal(win.document.getElementById('submitBtn').classList.contains('dls-action-control'), true);

    // Dynamic button appended via MutationObserver
    const dyn = win.document.createElement('button');
    dyn.textContent = 'Notifikasi Forum';
    win.document.body.appendChild(dyn);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(dyn.classList.contains('dls-action-control'), true);

    // Process/fetch centered spinner & spam-click rate limit + pageshow reset + UI toggle exclusion
    const fetchBtn = win.document.createElement('button');
    fetchBtn.type = 'button';
    fetchBtn.textContent = 'Simpan Perubahan';
    fetchBtn.addEventListener('click', () => { void win.fetch('/api/save'); });
    const toggleBtn = win.document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.id = 'togglePassword';
    const form = win.document.createElement('form');
    const nativeSubmit = win.document.createElement('button');
    nativeSubmit.type = 'submit';
    nativeSubmit.textContent = 'Masuk ke Portal';
    form.appendChild(nativeSubmit);
    win.document.body.append(fetchBtn, toggleBtn, form);

    const PROCESSING_CLS = 'dls-btn-processing';
    const bottomNav = win.document.createElement('nav');
    bottomNav.id = 'bottomNavBar';
    bottomNav.className = 'fixed bottom-0 left-0';
    const navLink = win.document.createElement('a');
    navLink.id = 'nav-riwayat';
    navLink.href = '?route=/student/riwayat';
    navLink.className = 'dls-nav-item rounded-xl';
    navLink.textContent = 'Riwayat';
    navLink.addEventListener('click', (e) => { e.preventDefault(); void win.fetch('/api/student/riwayat'); });
    const navLogout = win.document.createElement('button');
    navLogout.type = 'button';
    navLogout.textContent = 'Keluar';
    bottomNav.append(navLink, navLogout);
    const rightPanel = win.document.createElement('aside');
    rightPanel.id = 'dlsRightPanel';
    const panelAction = win.document.createElement('a');
    panelAction.href = '?route=/student/courses';
    panelAction.className = 'rounded-xl';
    panelAction.textContent = 'Lihat semua';
    panelAction.addEventListener('click', (e) => e.preventDefault());
    rightPanel.appendChild(panelAction);
    win.document.body.append(bottomNav, rightPanel);

    navLink.click();
    navLogout.click();
    panelAction.click();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(navLink.classList.contains(PROCESSING_CLS), false);
    assert.equal(navLink.getAttribute('aria-busy'), null);
    assert.equal(navLogout.classList.contains(PROCESSING_CLS), false);
    assert.equal(panelAction.classList.contains(PROCESSING_CLS), false);
    const fetchCallsBeforeAction = mockFetch.mock.calls.length;

    toggleBtn.click();
    assert.equal(toggleBtn.classList.contains(PROCESSING_CLS), false);

    fetchBtn.click();
    assert.equal(fetchBtn.classList.contains(PROCESSING_CLS), true);
    assert.equal(fetchBtn.disabled, true);
    assert.equal(fetchBtn.getAttribute('aria-busy'), 'true');
    assert.ok(fetchBtn.querySelector('.dls-btn-spinner-wrap .dls-btn-spinner'));
    fetchBtn.click();
    expect(mockFetch).toHaveBeenCalledTimes(fetchCallsBeforeAction + 1);

    resolveFetch({ ok: true });
    await new Promise((r) => setTimeout(r, 340));
    assert.equal(fetchBtn.classList.contains(PROCESSING_CLS), false);
    assert.equal(fetchBtn.disabled, false);

    const submitEvt = new win.Event('submit', { bubbles: true, cancelable: false });
    form.dispatchEvent(submitEvt);
    assert.equal(nativeSubmit.classList.contains(PROCESSING_CLS), true);
    win.dispatchEvent(new win.Event('pageshow'));
    assert.equal(nativeSubmit.classList.contains(PROCESSING_CLS), false);

    await win.dlsButtonLoading.withLock(fetchBtn, async () => {
      assert.equal(fetchBtn.classList.contains(PROCESSING_CLS), true);
    });
    await new Promise((r) => setTimeout(r, 340));
    assert.equal(fetchBtn.classList.contains(PROCESSING_CLS), false);
  } finally {
    win.close();
  }
});

// Verifies service worker registration, Android/iOS install prompt flows, keyboard focus trapping, and dismissal persistence.
test('DX_LMS_M_Pwa_Install.js registers SW and edge cases', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://127.0.0.1:8082/' });
  const win = attachDom(dom);
  let swRegistered = '';
  Object.defineProperty(win.navigator, 'serviceWorker', {
    value: { register: jest.fn(async (url) => { swRegistered = url; }) },
    configurable: true
  });
  Object.defineProperty(win.navigator, 'userAgent', { value: 'iPhone OS 18_0', configurable: true });

  const origTimeout = globalThis.setTimeout;
  const origWinTimeout = win.setTimeout;
  const scheduled = [];
  win.setTimeout = (cb, ms) => {
    if (ms === 900 || ms === 2200 || ms === 30) {
      scheduled.push(cb);
      return 1;
    }
    return origWinTimeout.call(win, cb, ms);
  };
  globalThis.setTimeout = (cb, ms) => {
    if (ms === 900 || ms === 2200 || ms === 30) {
      scheduled.push(cb);
      return 1;
    }
    return origTimeout(cb, ms);
  };

  try {
    jest.resetModules();
    require('../../public/assets/js/components/DX_LMS_M_Pwa_Install.js');
    expect(swRegistered).toBe('./sw.js');

    let prompted = 0;
    const bipEvent = new win.Event('beforeinstallprompt', { cancelable: true });
    bipEvent.prompt = () => { prompted += 1; };
    bipEvent.userChoice = Promise.resolve({ outcome: 'accepted' });
    win.dispatchEvent(bipEvent);

    // Flush scheduled modal timers (both Android 900ms & iOS 2200ms)
    while (scheduled.length) scheduled.shift()();

    const installBtn = win.document.querySelector('[data-pwa-install]');
    const dismissBtn = win.document.querySelector('[data-pwa-dismiss]');
    expect(installBtn).toBeTruthy();

    // Exercise Tab key trap + Escape dismiss
    installBtn.focus();
    win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
    win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    installBtn.click();
    await new Promise((r) => origTimeout(r, 20));
    expect(prompted).toBe(1);
    assert.equal(win.localStorage.getItem('dls_pwa_installed_v1'), '1');

    win.dispatchEvent(new win.Event('appinstalled'));
    win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    dismissBtn?.click();
  } finally {
    globalThis.setTimeout = origTimeout;
    win.close();
  }
});
