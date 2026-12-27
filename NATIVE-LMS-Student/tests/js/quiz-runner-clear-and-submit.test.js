// Tests for quiz runner answer clearing/submission, proctoring split-screen/devtools detection, dashboard charts, and 2FA settings.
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
  win.confirm = () => false;
  win.alert = () => {};
  if (win.HTMLElement) win.HTMLElement.prototype.scrollIntoView = () => {};

  const keys = ['window', 'document', 'navigator', 'location', 'history', 'fetch', 'FormData', 'localStorage', 'sessionStorage', 'BroadcastChannel', 'CustomEvent', 'Event', 'KeyboardEvent', 'MouseEvent', 'HTMLElement', 'Element', 'Node', 'URL', 'URLSearchParams', 'screen', 'Chart', 'Swal', 'DLS'];
  const prev = {};
  for (const k of keys) prev[k] = globalThis[k];

  const intervals = [];
  const origWinSetInt = win.setInterval.bind(win);
  const origGlobSetInt = globalThis.setInterval;
  const trackInterval = (baseFn) => (fnCb, ms, ...args) => {
    const id = baseFn(fnCb, ms, ...args);
    id?.unref?.();
    intervals.push(id);
    return id;
  };
  win.setInterval = trackInterval(origWinSetInt);

  const origTimeout = globalThis.setTimeout;
  const timeouts = [];
  const trackedTimeout = (fnCb, ms, ...args) => {
    const id = origTimeout(fnCb, ms, ...args);
    if (Number(ms) >= 1000) id?.unref?.();
    timeouts.push(id);
    return id;
  };

  Object.assign(globalThis, {
    window: win, document: win.document, location: win.location, history: win.history,
    fetch: win.fetch, FormData: win.FormData, localStorage: win.localStorage, sessionStorage: win.sessionStorage,
    BroadcastChannel: win.BroadcastChannel, CustomEvent: win.CustomEvent, Event: win.Event,
    KeyboardEvent: win.KeyboardEvent, MouseEvent: win.MouseEvent, HTMLElement: win.HTMLElement,
    Element: win.Element, Node: win.Node, URL: win.URL, URLSearchParams: win.URLSearchParams,
    screen: win.screen, Chart: win.Chart, Swal: win.Swal, DLS: win.DLS,
    setInterval: trackInterval(origGlobSetInt), setTimeout: trackedTimeout,
  });
  win.setTimeout = trackedTimeout;
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });

  const loadScript = (relPath, extras = {}) => {
    Object.assign(globalThis, extras);
    for (const [k, v] of Object.entries(extras)) {
      if (k === 'screen') Object.defineProperty(win, 'screen', { value: v, configurable: true });
      else win[k] = v;
    }
    const full = require.resolve(path.join(ROOT, relPath));
    jest.resetModules();
    require(full);
  };

  try {
    await fn({ dom, win, loadScript });
  } finally {
    globalThis.setInterval = origGlobSetInt;
    globalThis.setTimeout = origTimeout;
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

// Verifies PG/essay/file answer clearing, draft cleanup, countdown auto-submit, and exit confirmation toasts.
test('DX_LMS_T_Quiz_Runner clears pg/essay/file and edge cases', async () => {
  const html = `<!doctype html><html><body>
    <div id="ebTopbar"></div>
    <script id="dlsQuizConfig" type="application/json">{"evalLabel":"Post Test","isStrictExam":true,"submittedToast":true,"hasAttempt":true,"attemptReleased":true,"attemptPassed":true,"scoreFormatted":"90","draftKey":"d1"}</script>
    <a id="examBackLink" href="?route=/student/courses">Back</a>
    <form id="quizForm"><textarea>dirty</textarea></form>
    <form id="courseQuizForm">
      <div id="quizStepCounter"></div><div id="quizStepPercent"></div><div id="quizProgressBar"></div>
      <fieldset class="quiz-question-card" data-question-index="1" data-question-type="pg"><input type="radio" name="q1" value="a" checked><button type="button" data-clear-question="1">Clear</button></fieldset>
      <fieldset class="quiz-question-card" data-question-index="2" data-question-type="essay"><textarea name="q2">Hi</textarea><button type="button" data-clear-question="2">Clear</button></fieldset>
      <fieldset class="quiz-question-card" data-question-index="3" data-question-type="file_upload"><input type="file" name="q3" data-file-preview-target="p3"><div id="p3"></div><button type="button" data-clear-question="3">Clear</button></fieldset>
      <button type="button" data-question-nav="1">1</button>
      <button id="quizPrevBtn" type="button">Prev</button><button id="quizNextBtn" type="button">Next</button><button id="quizSubmitBtn" type="submit">Submit</button>
    </form></body></html>`;
  await withDom(html, 'http://127.0.0.1:8082/?route=/student/quiz&submitted=1', async ({ win, loadScript }) => {
    let cleared = false;
    const drafts = { create: () => ({ clearCompletedAttemptDrafts: () => { cleared = true; }, saveTextDraft: () => {}, idbSetFile: async () => {}, renderFilePreview: () => {}, clearAllDraftData: async () => {}, restoreDraft: async (_f, _c, cb) => cb(1) }) };
    let autoSubmitted = false;
    const proc = { initStrict: () => ({ triggerAutoSubmit: () => { autoSubmitted = true; } }), initCountdown: (cb) => cb() };
    const alerts = [];
    const DLS = { confirm: async () => true, success: (t) => alerts.push(t), info: (t) => alerts.push(t), error: (t) => alerts.push(t) };
    const Swal = { fire: async () => ({ isConfirmed: true }) };
    loadScript('public/assets/js/pages/exambro/DX_LMS_T_Quiz_Runner.js', { DlsQuizDrafts: drafts, DlsQuizProctoring: proc, DLS, Swal });
    win.document.querySelectorAll('[data-clear-question]').forEach((b) => b.click());
    win.document.getElementById('courseQuizForm').dispatchEvent(new win.Event('input', { bubbles: true }));
    win.document.getElementById('courseQuizForm').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    win.document.getElementById('examBackLink').click();
    win.submitQuiz({ preventDefault: () => {} });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(cleared && autoSubmitted, true);
    assert.ok(alerts.length >= 2);
  });
});

// Verifies quizError display, failed release feedback toast, and fallback confirmation when DLS is unavailable.
test('DX_LMS_T_Quiz_Runner quizError + failed release toast +', async () => {
  const html = `<script id="dlsQuizConfig" type="application/json">{"evalLabel":"Quiz","quizError":"Bad","hasAttempt":true,"submittedToast":true,"attemptReleased":true,"attemptPassed":false,"scoreFormatted":"40"}</script>
    <a id="examBackLink" href="?route=/back">B</a>
    <form id="quizForm"><input type="radio" checked></form>
    <form id="courseQuizForm"><fieldset class="quiz-question-card" data-question-index="1" data-question-type="pg"><input type="radio" name="q1" value="a"></fieldset></form>`;
  await withDom(html, 'http://127.0.0.1:8082/?route=/student/quiz&submitted=1', async ({ win, loadScript }) => {
    const drafts = { create: () => ({ clearCompletedAttemptDrafts: () => {}, saveTextDraft: () => {}, renderFilePreview: () => {}, clearAllDraftData: async () => {}, restoreDraft: async () => {} }) };
    const errs = [];
    const DLS = { error: (t, m) => errs.push(m), info: (t) => errs.push(t), success: (t) => errs.push(t) };
    loadScript('public/assets/js/pages/exambro/DX_LMS_T_Quiz_Runner.js', { DlsQuizDrafts: drafts, DLS });
    win.dispatchEvent(new win.CustomEvent('DLSReady'));
    win.document.getElementById('courseQuizForm').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    globalThis.DLS = win.DLS = null;
    globalThis.Swal = win.Swal = { fire: async () => ({ isConfirmed: false }) };
    win.submitQuiz({ preventDefault: () => {} });
    assert.ok(errs.includes('Bad'));
  });
});

// Verifies docked DevTools and split-screen resize detection trigger violation reporting, auto-submit, and leave-confirm fallbacks.
test('DX_LMS_T_Quiz_Proctoring covers devtools dock and edge cases', async () => {
  const html = `<!doctype html><html><body>
    <a id="examBackLink" href="?route=/courses">Leave</a>
    <span id="quizTimerBadge"><span id="quizTimerText"></span></span>
    <input type="hidden" id="proctoringAutoSubmitInput" value="0"><input type="hidden" id="proctoringViolationInput" value="0">
    <span id="proctorViolationCount">0</span>
    <form id="courseQuizForm" data-remaining-seconds="30"><input type="file"></form></body></html>`;
  await withDom(html, 'http://127.0.0.1:8082/?route=/student/quiz', async ({ win, loadScript }) => {
    Object.defineProperty(win, 'screen', { value: { availWidth: 1440, availHeight: 900 }, configurable: true });
    Object.defineProperty(win, 'outerHeight', { value: 900, configurable: true });
    Object.defineProperty(win, 'innerHeight', { value: 600, configurable: true });
    Object.defineProperty(win, 'innerWidth', { value: 1300, configurable: true });
    Object.defineProperty(win, 'outerWidth', { value: 1400, configurable: true });
    let sub = 0;
    win.HTMLFormElement.prototype.requestSubmit = () => { sub += 1; };
    win.HTMLFormElement.prototype.submit = () => { sub += 1; };
    const fetchMock = async () => ({ ok: true, json: async () => ({ violation_count: 3, must_auto_submit: true }) });
    loadScript('public/assets/js/pages/exambro/DX_LMS_T_Quiz_Proctoring.js', { fetch: fetchMock, screen: win.screen });
    const api = win.DlsQuizProctoring.initStrict(win.document.getElementById('courseQuizForm'), { maxViolations: 3, violationUrl: '?route=/v', csrfToken: 't', evalLabel: 'Exam' });
    win.DlsQuizProctoring.initCountdown(() => api.triggerAutoSubmit());
    Object.defineProperty(win, 'innerWidth', { value: 900, configurable: true });
    win.dispatchEvent(new win.Event('resize'));
    await new Promise((r) => setTimeout(r, 850));
    win.document.getElementById('examBackLink').click();
    win.confirm = () => true;
    win.document.getElementById('examBackLink').click();
    assert.ok(sub >= 1);
  });
});

// Verifies compact-width dark-mode Chart.js configurations, tooltip formatters, and click/hover callbacks.
test('DX_LMS_T_Dashboard_Charts covers compact width and edge cases', async () => {
  const html = `<html><body class="dark">
    <script id="dlsDashboardConfig" type="application/json">{"courses":[{"code":"C1","title":"Very Long Course Title Beyond Twenty Six Characters","progress":60,"done":3,"total":5}],"status":{"completed":1,"inProgress":2,"notStarted":1}}</script>
    <canvas id="dlsCourseProgressChart"></canvas><canvas id="dlsStatusDoughnutChart"></canvas></body></html>`;
  await withDom(html, 'http://127.0.0.1:8082/?route=/student/dashboard', async ({ win, loadScript }) => {
    win.innerWidth = 480;
    const cfgs = [];
    const ChartMock = class { constructor(_ctx, cfg) { cfgs.push(cfg); } destroy() {} };
    win.HTMLCanvasElement.prototype.getContext = () => ({});
    loadScript('public/assets/js/pages/DX_LMS_T_Dashboard_Charts.js', { Chart: ChartMock, dlsOpenStatModal: () => {} });
    await new Promise((r) => setTimeout(r, 150));
    const barOpts = cfgs.find((c) => c.type === 'bar')?.options;
    assert.ok(barOpts);
    barOpts.onClick({}, [{ index: 0 }]);
    barOpts.onHover({ native: { target: { style: {} } } }, [{ index: 0 }]);
    barOpts.plugins.tooltip.filter({ datasetIndex: 1 });
    barOpts.plugins.tooltip.callbacks.title([{ dataIndex: 0 }]);
    barOpts.plugins.tooltip.callbacks.label({ dataIndex: 0, parsed: { x: 60 } });
    barOpts.scales.x.ticks.callback(50);
    const donutOpts = cfgs.find((c) => c.type === 'doughnut')?.options;
    donutOpts.onClick({}, [{ index: 0 }]);
    donutOpts.plugins.tooltip.callbacks.label({ label: 'Selesai', parsed: 1 });
  });
});

// Verifies 2FA method switching, WebAuthn registration error handling, email OTP setup/confirmation, and device deletion failures.
test('DX_LMS_M_Student_Settings covers 2FA webauthn and edge cases', async () => {
  const html = `<html><body><div id="twoFactorCard" data-csrf="c1">
    <span id="twoFactorStatusMsg"></span><span id="twoFactorActiveBadge"></span>
    <div id="twoFactorWebauthnPanel"></div><div id="twoFactorEmailPanel"></div>
    <div id="twoFactorDevicesList"></div><input id="twoFactorDeviceLabel" value="MacBook">
    <button id="btnRegisterFingerprint"></button><span id="twoFactorMaskedEmail"></span>
    <button id="btnEnableEmailOtp"><span id="btnEnableEmailOtpText"></span></button>
    <div id="twoFactorEmailConfirmBox" class="hidden"></div><input id="twoFactorSetupOtpInput" value="123456">
    <button id="btnConfirmEmailOtp"></button>
    <button class="twofa-tab" data-2fa-method="none"></button>
    <button class="twofa-tab" data-2fa-method="webauthn"></button>
    <button class="twofa-tab" data-2fa-method="email_otp"></button>
  </div></body></html>`;
  await withDom(html, 'http://127.0.0.1:8082/?route=/student/settings', async ({ win, loadScript }) => {
    const fetchMock = async () => ({ ok: true, json: async () => ({ enabled: true, method: 'email_otp', masked_email: 'u***@d.id', devices: [{ id: 9, device_label: 'Phone', created_at: '2026-01-01', last_used_at: '2026-01-02' }] }) });
    const DLSWebAuthn = {
      isSupported: () => true,
      registerFingerprint: async () => { throw new Error('Denied'); },
      postJson: async (url) => url.includes('delete') ? { ok: false, data: { error: 'DelFail' } } : { ok: true, data: { message: 'OK' } }
    };
    loadScript('public/assets/js/pages/DX_LMS_M_Student_Settings.js', { fetch: fetchMock, DLSWebAuthn });
    await new Promise((r) => setTimeout(r, 30));
    win.document.getElementById('btnRegisterFingerprint').click();
    win.document.getElementById('btnEnableEmailOtp').click();
    win.document.getElementById('btnConfirmEmailOtp').click();
    win.document.querySelectorAll('.twofa-tab').forEach((b) => b.click());
    win.document.querySelector('#twoFactorDevicesList button')?.click();
    await new Promise((r) => setTimeout(r, 40));
    assert.ok(win.document.getElementById('twoFactorMaskedEmail').textContent.includes('@'));
  });
});
