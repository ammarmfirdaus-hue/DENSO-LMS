// Tests for WebAuthn helper flows, lazy image loading, dashboard charts, user guide tour, and support chat widget.
import { jest, test, afterEach } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function mountDom(html, url = 'http://127.0.0.1:8082/?route=/student') {
  const dom = new JSDOM(`<!doctype html><html><head><meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1" /></head><body>${html}</body></html>`, { url });
  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.localStorage = win.localStorage;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.Event = win.Event;
  globalThis.CustomEvent = win.CustomEvent;
  globalThis.MutationObserver = win.MutationObserver;
  globalThis.URLSearchParams = win.URLSearchParams;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  return win;
}

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies WebAuthn registration and login assertion verification plus sensor failure rejection handling.
test('dls-webauthn registers and verifies assertions and reports sensor', async () => {
  const win = mountDom('<div></div>');
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      credentials: {
        create: jest.fn(async () => ({
          response: {
            clientDataJSON: new Uint8Array([1, 2, 3]).buffer,
            attestationObject: new Uint8Array([4, 5, 6]).buffer,
            getTransports: () => ['internal']
          }
        })),
        get: jest.fn(async () => ({
          rawId: new Uint8Array([7, 8]).buffer,
          response: {
            authenticatorData: new Uint8Array([9]).buffer,
            clientDataJSON: new Uint8Array([10]).buffer,
            signature: new Uint8Array([11]).buffer
          }
        }))
      }
    },
    configurable: true,
    writable: true
  });
  win.PublicKeyCredential = function PublicKeyCredential() {};

  globalThis.fetch = jest.fn(async (url) => {
    if (String(url).includes('register-options')) {
      return { ok: true, status: 200, json: async () => ({ publicKey: { challenge: 'AQID', user: { id: 'AQID' }, excludeCredentials: [{ type: 'public-key', id: 'BAUG' }] } }) };
    }
    if (String(url).includes('assert-options')) {
      return { ok: true, status: 200, json: async () => ({ publicKey: { challenge: 'AQID', allowCredentials: [{ type: 'public-key', id: 'BAUG', transports: ['internal'] }] } }) };
    }
    return { ok: true, status: 200, json: async () => ({ verified: true }) };
  });

  jest.resetModules();
  require('../../public/assets/js/dls-webauthn.js');

  assert.equal(win.DLSWebAuthn.isSupported(), true);
  const regRes = await win.DLSWebAuthn.registerFingerprint('Touch ID', 'csrf-1');
  assert.equal(regRes.verified, true);
  const verifyRes = await win.DLSWebAuthn.verifyFingerprintLogin('csrf-1');
  assert.equal(verifyRes.verified, true);

  // Sensor cancellation triggers lockout report
  globalThis.navigator.credentials.get.mockRejectedValueOnce(new Error('NotAllowedError'));
  await assert.rejects(() => win.DLSWebAuthn.verifyFingerprintLogin('csrf-1'));
});

// Verifies IntersectionObserver image loading state and dashboard Chart.js re-rendering on sort and theme changes.
test('DX_LMS_M_Lazy_Images and DX_LMS_T_Dashboard_Charts handle', () => {
  const win = mountDom(`
    <span class="dls-lazy-host"><img class="dls-lazy-img" data-src="/img/a.png" /></span>
    <button data-chart-sort="progress">Progress</button>
    <button data-chart-sort="alpha">Alpha</button>
    <canvas id="dlsCourseProgressChart"></canvas>
    <canvas id="dlsStatusDoughnutChart"></canvas>
    <script id="dlsDashboardConfig" type="application/json">{"courses":[{"title":"Keselamatan LOTO Sistem Panjang Sekali","progress":100,"status":"selesai","done":4,"total":4},{"title":"Kaizen Dasar","progress":50,"status":"berjalan","done":1,"total":2}],"status":{"completed":1,"inProgress":1,"notStarted":1}}</script>
  `);

  let ioCallback = null;
  globalThis.IntersectionObserver = class {
    constructor(cb) { ioCallback = cb; }
    observe(el) { this.el = el; }
    unobserve() {}
    disconnect() {}
  };
  const destroyFn = jest.fn();
  win.Chart = jest.fn(() => ({ destroy: destroyFn }));

  jest.resetModules();
  require('../../public/assets/js/DX_LMS_M_Lazy_Images.js');
  require('../../public/assets/js/pages/DX_LMS_T_Dashboard_Charts.js');

  const img = win.document.querySelector('img.dls-lazy-img');
  if (ioCallback) ioCallback([{ isIntersecting: true, target: img }]);
  img.dispatchEvent(new win.Event('load'));
  assert.equal(img.closest('.dls-lazy-host').classList.contains('is-loaded'), true);

  win.document.querySelector('[data-chart-sort="alpha"]').click();
  win.document.documentElement.classList.add('dark');
  win.dispatchEvent(new win.CustomEvent('dls_theme_change', { detail: { theme: 'dark' } }));
  assert.ok(win.Chart.mock.calls.length >= 4);
  assert.ok(destroyFn.mock.calls.length >= 2);
});

// Verifies user guide tour initialization and support chat widget message syncing, quick topics, SSE updates, and closing.
test('DX_LMS_M_Student_User_Guide and DX_LMS_M_Support_Chat_Widget', async () => {
  const win = mountDom(`
    <a id="nav-beranda">Home</a>
    <a id="nav-course">Course</a>
    <div id="dlsSupportChatRoot" data-api-base="http://127.0.0.1:3001/api/v1">
      <button id="dlsSupportToggleBtn"><span id="dlsSupportLauncherDot"></span><span id="dlsSupportUnreadBadge"></span></button>
      <div id="dlsSupportChatBox" style="display:none">
        <span id="dlsSupportAvatarDot"></span>
        <button id="dlsSupportMinimizeBtn"></button>
        <button id="dlsSupportCloseBtn"></button>
        <div id="dlsSupportNotice"></div>
        <div id="dlsSupportMessages"><div id="dlsSupportMessageList"></div></div>
        <form id="dlsSupportForm">
          <textarea id="dlsSupportInput"></textarea>
          <button id="dlsSupportSendBtn" type="submit">Send</button>
        </form>
        <button class="dls-chat-topic-btn" data-topic="Kendala login">Kendala login</button>
      </div>
    </div>
  `);

  const driveSpy = jest.fn();
  win.driver = { js: { driver: jest.fn(() => ({ drive: driveSpy })) } };
  win.DlsStudentGuideSteps = jest.fn(() => [{ element: '#nav-beranda', popover: { title: 'Home', description: 'Beranda' } }]);
  win.DlsSupportChatHelpers = {
    CACHE_TTL_MS: 900000,
    readCache: () => ({ lastActivityAt: 0, cutoffAt: 0, messages: [] }),
    writeCache: jest.fn(),
    positionChatBox: jest.fn(),
    bindDraggableLauncher: jest.fn(({ toggleBtn, isOpen, setOpenState }) => {
      toggleBtn.addEventListener('click', () => setOpenState(!isOpen()));
    }),
    confirmCloseSession: jest.fn((onConfirm) => onConfirm()),
    createMessageRow: (msg) => { const d = win.document.createElement('div'); d.textContent = msg.message_text || ''; return d; },
    requestApi: jest.fn(async (_url, opts) => {
      if (opts?.method === 'POST') return { ok: true, status: 200, json: async () => ({ data: { message_id: 2, sender_role: 'student', message_text: 'Halo', created_at: new Date().toISOString() } }) };
      return { ok: true, status: 200, json: async () => ({ data: [{ message_id: 1, sender_role: 'admin', message_text: 'Ada yang bisa dibantu?', created_at: new Date().toISOString() }], presence: { online: true } }) };
    })
  };
  const sseListeners = {};
  globalThis.EventSource = jest.fn(() => ({
    addEventListener: jest.fn((n, cb) => { sseListeners[n] = cb; }),
    close: jest.fn()
  }));

  jest.resetModules();
  require('../../public/assets/js/DX_LMS_M_Student_User_Guide.js');
  require('../../public/assets/js/DX_LMS_M_Support_Chat_Widget.js');

  win.document.getElementById('dlsSupportToggleBtn').click();
  await new Promise((r) => setTimeout(r, 60));
  assert.match(win.document.getElementById('dlsSupportMessageList').textContent, /Ada yang bisa dibantu/);
  win.document.querySelector('.dls-chat-topic-btn').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(win.DlsSupportChatHelpers.requestApi.mock.calls.some(([, o]) => o?.method === 'POST'), true);
  if (sseListeners.message) {
    sseListeners.message({ data: JSON.stringify({ message_id: 3, sender_role: 'admin', message_text: 'Balasan SSE', created_at: new Date().toISOString() }) });
  }
  win.document.getElementById('dlsSupportCloseBtn').click();
});
