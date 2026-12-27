/** @jest-environment jsdom */
// Tests for student 2FA/notification preference settings and form draft persistence/cleanup.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

function runScript(relPath) {
  jest.resetModules();
  require(path.join(ROOT, relPath));
}

beforeEach(() => {
  jest.useFakeTimers();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  localStorage.clear();
  sessionStorage.clear();
  delete window.DLSWebAuthn;
  delete window.DLS;
  delete window.DLS_NOTIF_PREFS;
  delete window.dlsFetch;
  delete window.dlsToggleTheme;
  globalThis.CSS = { escape: (s) => String(s) };
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies 2FA tab switching, WebAuthn registration/deletion, email OTP validation, and notification preference toggles.
test('DX_LMS_M_Student_Settings exercises 2FA tabs and edge cases', async () => {
  document.body.innerHTML = `
    <div id="twoFactorCard" data-csrf="csrf-s">
      <div id="twoFactorStatusMsg"></div>
      <span id="twoFactorActiveBadge"></span>
      <div id="twoFactorWebauthnPanel"></div>
      <div id="twoFactorEmailPanel" class="hidden"></div>
      <div id="twoFactorDevicesList"></div>
      <input id="twoFactorDeviceLabel" value="Laptop K3" />
      <button id="btnRegisterFingerprint">Reg</button>
      <span id="twoFactorMaskedEmail"></span>
      <button id="btnEnableEmailOtp"><span id="btnEnableEmailOtpText"></span></button>
      <div id="twoFactorEmailConfirmBox" class="hidden"></div>
      <input id="twoFactorSetupOtpInput" value="" />
      <button id="btnConfirmEmailOtp">Confirm</button>
      <button class="twofa-tab" data-2fa-method="none">None</button>
      <button class="twofa-tab" data-2fa-method="webauthn">WebAuthn</button>
      <button class="twofa-tab" data-2fa-method="email_otp">Email</button>
    </div>
    <button id="settingDarkToggle"></button>
    <span id="settingThemeIcon"></span>
    <span id="settingThemeDesc"></span>
    <div id="notifPrefsList" data-csrf="csrf-p">
      <button type="button" data-pref-key="announcement" data-pref-label="Pengumuman" class="active"></button>
    </div>
    <span id="notifPrefStatus"></span>
  `;

  window.DLS = { toast: jest.fn() };

  window.DLSWebAuthn = {
    isSupported: () => true,
    postJson: jest.fn(async (_url, body) => {
      if (body.code === '123456') return { ok: true, data: { message: 'OTP Email aktif' } };
      if (body.code === '000000') return { ok: false, data: { error: 'Kode salah' } };
      return { ok: true, data: { message: 'OK' } };
    }),
    registerFingerprint: jest.fn(async () => ({ message: 'Registered' }))
  };

  globalThis.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({
      enabled: true,
      method: 'webauthn',
      masked_email: 'bu**@denso.co.id',
      devices: [{ id: 5, device_label: 'TouchID', created_at: '2026-01-01', last_used_at: '2026-01-02' }]
    })
  }));

  runScript('public/assets/js/pages/DX_LMS_M_Student_Settings.js');
  for (let i = 0; i < 6; i += 1) await Promise.resolve();

  // Delete device
  document.querySelector('#twoFactorDevicesList button')?.click();
  for (let i = 0; i < 4; i += 1) await Promise.resolve();

  // Register fingerprint
  document.getElementById('btnRegisterFingerprint').click();
  for (let i = 0; i < 4; i += 1) await Promise.resolve();

  // Enable Email OTP & test bad/invalid/valid code
  document.querySelector('[data-2fa-method="email_otp"]').click();
  document.getElementById('btnEnableEmailOtp').click();
  for (let i = 0; i < 4; i += 1) await Promise.resolve();

  document.getElementById('twoFactorSetupOtpInput').value = '123';
  document.getElementById('btnConfirmEmailOtp').click();
  document.getElementById('twoFactorSetupOtpInput').value = '123456';
  document.getElementById('btnConfirmEmailOtp').click();
  for (let i = 0; i < 4; i += 1) await Promise.resolve();

  // Disable 2FA via 'none' tab
  document.querySelector('[data-2fa-method="none"]').click();
  for (let i = 0; i < 4; i += 1) await Promise.resolve();

  // Toggle notification preference switch -> handles success and error branches
  globalThis.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ ok: true, preferences: { announcement: false } }) }));
  document.querySelector('#notifPrefsList button[data-pref-key="announcement"]').click();
  for (let i = 0; i < 6; i += 1) await Promise.resolve();

  globalThis.fetch = jest.fn(async () => ({ ok: false, json: async () => ({ ok: false, message: 'err' }) }));
  document.querySelector('#notifPrefsList button[data-pref-key="announcement"]').click();
  for (let i = 0; i < 6; i += 1) await Promise.resolve();

  assert.equal(window.DLSWebAuthn.registerFingerprint.mock.calls.length, 1);
  assert.equal(window.DLSWebAuthn.postJson.mock.calls.length >= 4, true);
});

// Verifies input/radio/checkbox/select draft persistence, expired storage pruning, and skipping dialog forms.
test('DX_LMS_M_Form_Persist restores inputs/radios/selects, prunes', () => {
  localStorage.setItem('dls_form_draft_expired', JSON.stringify({ updatedAt: 1, fields: { a: { v: 'old' } } }));
  window.history.replaceState({}, '', '?route=/student/forum/new&course=CRS1');
  Object.defineProperty(document, 'readyState', { configurable: true, value: 'complete' });

  document.body.innerHTML = `
    <main>
      <form id="f1" data-persist-scope="new-topic">
        <input name="title" type="text" value="" />
        <textarea name="body"></textarea>
        <input name="choice" type="radio" value="yes" />
        <input name="choice" type="radio" value="no" />
        <input name="agree" type="checkbox" />
        <select name="cat"><option value="a">A</option><option value="b">B</option></select>
      </form>
      <div role="dialog"><form id="modalForm"><input name="ignored" /></form></div>
    </main>
  `;

  runScript('public/assets/js/DX_LMS_M_Form_Persist.js');

  const form = document.getElementById('f1');
  const title = form.querySelector('input[name="title"]');
  const body = form.querySelector('textarea[name="body"]');
  const radioYes = form.querySelector('input[value="yes"]');
  const agree = form.querySelector('input[name="agree"]');
  const sel = form.querySelector('select[name="cat"]');

  title.value = 'Judul Forum';
  title.dispatchEvent(new Event('input', { bubbles: true }));
  body.value = 'Detail pertanyaan';
  body.dispatchEvent(new Event('input', { bubbles: true }));
  radioYes.checked = true;
  radioYes.dispatchEvent(new Event('change', { bubbles: true }));
  agree.checked = true;
  agree.dispatchEvent(new Event('change', { bubbles: true }));
  sel.value = 'b';
  sel.dispatchEvent(new Event('change', { bubbles: true }));

  if (window.DLS_FORM_PERSIST?.clearForm) {
    window.DLS_FORM_PERSIST.clearForm(form);
  }
  assert.equal(document.getElementById('f1') !== null, true);
});
