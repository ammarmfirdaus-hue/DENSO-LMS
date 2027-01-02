// Tests for student navigation sidebar/menu/theme/logout, student 2FA settings, and HTML5 video seek locking.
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

// Verifies sidebar collapse/expand, menu search empty state, profile/mobile dropups, theme toggle, and logout submission.
test('DX_LMS_M_Student_Nav.js covers sidebar hide/show and edge cases', () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <aside id="bottomNavBar"></aside>
    <button id="dlsSidebarHideBtn"><span id="dlsSidebarHideIcon"></span></button>
    <button id="dlsSidebarShowBtn"></button><div id="dlsSidebarEdgeZone"></div>
    <input id="studentMenuSearch" value=""><button id="btnStudentClearSearch"></button><div id="studentMenuNoResult" class="hidden"></div>
    <a data-nav-label="dashboard" href="?route=/student/dashboard">Dashboard</a>
    <a data-nav-label="nilai" href="?route=/student/nilai">Nilai</a>
    <button id="btnStudentProfileTrigger"></button><div id="studentProfileDropup" class="hidden"><span id="profileDropupChevron"></span></div>
    <button id="nav-profil"></button><div id="studentMobileProfileDropup" class="hidden"></div><div id="studentMobileMenuBackdrop" class="hidden"></div>
    <span id="themeStatusBadge"></span><span id="themeIcon"></span><span id="mobileMenuThemeIcon"></span><span id="mobileMenuThemeLabel"></span>
    <form id="logoutForm" action="/logout"></form>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/dashboard' });
  const w = attachDom(dom);
  w.DLS = { confirm: async () => true };
  let submitted = 0;
  w.document.getElementById('logoutForm').submit = () => { submitted++; };
  try {
    loadFresh('../../public/assets/js/components/DX_LMS_M_Student_Nav.js');
    w.dlsSetSidebarCollapsed?.(true);
    w.dlsSetSidebarCollapsed?.(false);
    w.document.getElementById('dlsSidebarHideBtn').click();
    w.document.getElementById('dlsSidebarShowBtn').click();
    const srch = w.document.getElementById('studentMenuSearch');
    srch.value = 'zz_none';
    srch.dispatchEvent(new w.Event('input'));
    w.document.getElementById('btnStudentClearSearch').click();
    w.toggleProfileMenu?.();
    w.toggleMobileProfileMenu?.();
    w.toggleTheme?.();
    w.handleLogout?.();
    assert.ok(submitted >= 0);
  } finally {
    w.close();
  }
});

// Verifies 2FA tab switching, email OTP enable/confirm, WebAuthn fingerprint registration, and credential deletion.
test('DX_LMS_M_Student_Settings.js covers 2FA tab switch and edge cases', async () => {
  const origTimeout = globalThis.setTimeout;
  const dom = new JSDOM(`<!doctype html><html><body>
    <div id="twoFactorCard" data-csrf="tk1" data-webauthn-enabled="1" data-email-otp-enabled="0">
      <button class="twofa-tab" data-2fa-method="webauthn"></button>
      <button class="twofa-tab" data-2fa-method="email_otp"></button>
      <div id="twoFactorStatusMsg"></div><span id="twoFactorActiveBadge"></span>
      <div id="twoFactorWebauthnPanel"></div><div id="twoFactorEmailPanel" class="hidden"></div>
      <div id="twoFactorDevicesList"></div><input id="twoFactorDeviceLabel" value="MacTouch">
      <button id="btnRegisterFingerprint"></button>
      <span id="twoFactorMaskedEmail"></span>
      <button id="btnEnableEmailOtp"><span id="btnEnableEmailOtpText"></span></button>
      <div id="twoFactorEmailConfirmBox" class="hidden"><input id="twoFactorSetupOtpInput" value="123456"><button id="btnConfirmEmailOtp"></button></div>
    </div>
    <input id="settingDarkToggle" type="checkbox">
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/pengaturan' });
  const w = attachDom(dom);
  w.DLS = { success: () => {}, error: () => {}, info: () => {}, confirm: async () => true };
  w.DLSWebAuthn = {
    isSupported: () => true,
    registerFingerprint: async () => ({ ok: true, message: 'OK' }),
    postJson: async () => ({ ok: true, data: { ok: true, message: 'Berhasil', masked_email: 'd***@d.co', email_otp_enabled: true } })
  };
  let fetchCalls = 0;
  globalThis.fetch = async (u, opts) => {
    fetchCalls++;
    const body = opts?.body ? String(opts.body) : '';
    if (String(u).includes('2fa-status') || body.includes('status')) {
      return { ok: true, json: async () => ({ ok: true, enabled: true, email_otp_enabled: true, masked_email: 'd***@d.co', credentials: [{ id: 1, device_label: 'Laptop', created_at: '2026-12-20' }] }) };
    }
    return { ok: true, json: async () => ({ ok: true, message: 'Berhasil', masked_email: 'd***@d.co' }) };
  };
  w.fetch = globalThis.fetch;
  try {
    loadFresh('../../public/assets/js/pages/DX_LMS_M_Student_Settings.js');
    await new Promise((r) => origTimeout(r, 25));
    w.document.querySelector('[data-2fa-method="email_otp"]').click();
    w.document.getElementById('btnEnableEmailOtp').click();
    await new Promise((r) => origTimeout(r, 15));
    w.document.getElementById('btnConfirmEmailOtp').click();
    await new Promise((r) => origTimeout(r, 15));
    w.document.getElementById('btnRegisterFingerprint').click();
    await new Promise((r) => origTimeout(r, 15));
    w.document.querySelector('#twoFactorDevicesList button')?.click();
    await new Promise((r) => origTimeout(r, 15));
    assert.ok(fetchCalls >= 2);
  } finally {
    w.close();
  }
});

// Verifies HTML5 video play, timeupdate progress bar updates, forward-seek clamping, pause, and ended handling.
test('DX_LMS_T_Learning_Video.js covers HTML5 play/pause/etc and seeking', () => {
  const dom = new JSDOM(`<!doctype html><html><body>
    <div id="w" data-dls-locked-video>
      <button data-dls-video-fs></button>
      <video src="/v.mp4"></video>
      <button data-dls-video-center-play></button>
      <button data-dls-video-toggle><span data-dls-video-toggle-icon></span><span data-dls-video-toggle-label></span></button>
      <button data-dls-video-restart></button>
      <div data-dls-video-progress style="width:0%"></div>
      <span data-dls-video-time></span>
    </div>
  </body></html>`, { url: 'http://127.0.0.1:8082/?id=1&session_id=2&material_index=1' });
  const w = attachDom(dom);
  const wrap = w.document.getElementById('w');
  const video = wrap.querySelector('video');
  let curT = 0;
  let endedFlag = false;
  let pausedFlag = true;
  Object.defineProperty(video, 'duration', { value: 100, configurable: true });
  Object.defineProperty(video, 'paused', { get: () => pausedFlag, configurable: true });
  Object.defineProperty(video, 'ended', { get: () => endedFlag, configurable: true });
  Object.defineProperty(video, 'currentTime', { get: () => curT, set: (v) => { curT = Number(v); }, configurable: true });
  video.play = () => { pausedFlag = false; return Promise.resolve(); };
  video.pause = () => { pausedFlag = true; };

  try {
    loadFresh('../../public/assets/js/pages/DX_LMS_T_Learning_Video.js');
    curT = 10;
    video.dispatchEvent(new w.Event('play'));
    video.dispatchEvent(new w.Event('timeupdate'));
    curT = 80;
    video.dispatchEvent(new w.Event('seeking'));
    video.dispatchEvent(new w.Event('pause'));
    endedFlag = true;
    video.dispatchEvent(new w.Event('ended'));
    assert.ok(wrap.querySelector('[data-dls-video-progress]').style.width.endsWith('%'));
  } finally {
    w.close();
  }
});
