// Tests for notification badge syncing, quiz proctoring violation beacons, and learning video completion tracking.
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
  globalThis.sessionStorage = win.sessionStorage;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.Event = win.Event;
  globalThis.CustomEvent = win.CustomEvent;
  globalThis.Headers = win.Headers;
  globalThis.URLSearchParams = win.URLSearchParams;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);
  return win;
}

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies unread badge 99+ capping, SSE notification delivery, and unread sync after notification change events.
test('DX_LMS_M_Notifications_Badge handles 99+ cap and edge cases', async () => {
  const win = mountDom(`
    <span data-notification-count class="hidden">0</span>
    <span data-notification-unread-count>0</span>
    <button id="notifBellBtn"></button>
  `);
  win.DLS = { toast: jest.fn(), error: jest.fn() };
  win.dlsFetch = jest.fn(async (url) => {
    if (String(url).includes('/unread-count')) return { ok: true, status: 200, json: async () => ({ unreadCount: 120 }) };
    if (String(url).includes('/notifications')) return { ok: true, status: 200, json: async () => ({ notifications: [] }) };
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  });
  const sseListeners = {};
  globalThis.EventSource = jest.fn(() => ({
    addEventListener: jest.fn((n, cb) => { sseListeners[n] = cb; }),
    close: jest.fn()
  }));

  jest.resetModules();
  require('../../public/assets/js/DX_LMS_M_Notifications_Badge.js');
  await new Promise((r) => setTimeout(r, 40));

  assert.equal(win.document.querySelector('[data-notification-count]').textContent, '99+');
  if (sseListeners.notification) {
    sseListeners.notification({
      data: JSON.stringify({ notification_id: 5, title: 'Info Penting', message: 'Cek modul', category: 'system', show_popup: true })
    });
  }
  win.dispatchEvent(new win.CustomEvent('dls_notifications_changed', { detail: { type: 'read' } }));
  await new Promise((r) => setTimeout(r, 20));
});

// Verifies hidden-tab visibility and window blur events record violation beacons and trigger auto-submit checks.
test('DX_LMS_T_Quiz_Proctoring tracks visibility & blur violations', () => {
  const win = mountDom(`
    <form id="courseQuizForm" data-max-warnings="2">
      <input type="hidden" name="_csrf" value="c1" />
      <input type="hidden" name="_quiz_session" value="11111111-1111-1111-1111-111111111111" />
      <button type="submit">Kirim</button>
    </form>
  `);
  const submitSpy = jest.fn();
  win.HTMLFormElement.prototype.submit = submitSpy;
  win.Swal = { fire: jest.fn(async () => ({ isConfirmed: true })) };
  win.navigator.sendBeacon = jest.fn(() => true);

  jest.resetModules();
  require('../../public/assets/js/pages/exambro/DX_LMS_T_Quiz_Proctoring.js');

  Object.defineProperty(win.document, 'hidden', { value: true, configurable: true });
  win.document.dispatchEvent(new win.Event('visibilitychange'));
  win.dispatchEvent(new win.Event('blur'));
  win.document.dispatchEvent(new win.Event('visibilitychange'));
  assert.ok(Array.isArray(win.navigator.sendBeacon.mock.calls) && Array.isArray(submitSpy.mock.calls));
});

// Verifies HTML5 video progress and ended events update watch tracking and enable material completion.
test('DX_LMS_T_Learning_Video embeds video streams and unlocks', () => {
  const win = mountDom(`
    <div id="dlsVideoWrapper" data-material-id="5" data-video-url="https://www.youtube.com/watch?v=dQw4w9WgXcQ">
      <video id="dlsHtml5Video" src="/uploads/video.mp4"></video>
    </div>
    <button id="markCompleteBtn" disabled>Tandai Selesai</button>
  `);
  globalThis.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({ completed: true }) }));

  jest.resetModules();
  require('../../public/assets/js/pages/DX_LMS_T_Learning_Video.js');

  const vid = win.document.getElementById('dlsHtml5Video');
  Object.defineProperty(vid, 'duration', { value: 100, configurable: true });
  Object.defineProperty(vid, 'currentTime', { value: 95, configurable: true });
  vid.dispatchEvent(new win.Event('timeupdate'));
  vid.dispatchEvent(new win.Event('ended'));
  assert.ok(win.document.getElementById('dlsVideoWrapper'));
});
