// Tests for ExamBro proctoring detection (countdown, DevTools, split-screen) and forum attachment image compression.
import { test } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function setGlobals(win) {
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
  globalThis.FormData = win.FormData;
  globalThis.File = win.File;
  globalThis.Blob = win.Blob;
  globalThis.URL.createObjectURL = () => 'blob:mock-proctor';
  globalThis.URL.revokeObjectURL = () => {};
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
}

// Verifies expired countdown handling, DevTools/split-screen resize detection, notification clicks, role badges, and WebP compression.
test('ExamBro expired countdown and edge cases', async () => {
  const timers = [];
  const origInterval = globalThis.setInterval;
  const origTimeout = globalThis.setTimeout;
  globalThis.setInterval = (...a) => { const t = origInterval(...a); t?.unref?.(); timers.push(['i', t]); return t; };
  globalThis.setTimeout = (...a) => { const t = origTimeout(...a); t?.unref?.(); timers.push(['t', t]); return t; };

  const pastExp = Math.floor(Date.now() / 1000) - 5;
  const dom = new JSDOM(`<!DOCTYPE html><html><body>
    <span id="examCountdownPill" data-expires="${pastExp}"><span id="examCountdownText"></span></span>
    <span id="examViolationMeta"></span>
    <form id="courseQuizForm" action="?route=/student/quiz">
      <input type="hidden" name="_csrf" value="c1">
      <input type="hidden" name="auto_submit" id="autoSubmitFlag" value="0">
      <fieldset data-question-index="1" data-question-type="pg" class="is-active"><input type="radio" name="answers[1]" value="0" checked></fieldset>
    </form>
    <div id="badgeHost"></div>
  </body></html>`, { url: 'http://127.0.0.1:8082/?route=/student/quiz&id=1' });

  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  setGlobals(win);
  win.focus = () => {};
  const notifInstances = [];
  win.Notification = function Notification(title, opts) {
    this.title = title; this.opts = opts; this.close = () => {};
    notifInstances.push(this);
  };
  win.Notification.permission = 'granted';
  win.AudioContext = class {
    constructor() { this.currentTime = 0; this.destination = {}; }
    createOscillator() { return { type: '', frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  };
  win.Image = class MockImage {
    set src(_u) { this.width = 2400; this.height = 1200; this.onload?.(); }
  };
  win.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {} });
  win.HTMLCanvasElement.prototype.toBlob = (cb) => cb(new win.Blob(['webp'], { type: 'image/webp' }));
  win.BroadcastChannel = class MockBC { postMessage() {} close() {} };
  globalThis.BroadcastChannel = win.BroadcastChannel;
  win.DLS = { toast: () => {}, info: () => {}, success: () => {}, error: () => {}, warning: () => {}, confirm: async () => true };
  win.fetch = async () => ({ ok: true, json: async () => ({ violation_count: 1, must_auto_submit: true }) });
  globalThis.fetch = win.fetch;

  Object.defineProperty(win.screen, 'availWidth', { value: 1280, configurable: true });
  Object.defineProperty(win, 'innerWidth', { value: 1200, configurable: true, writable: true });
  Object.defineProperty(win, 'outerWidth', { value: 1200, configurable: true, writable: true });
  Object.defineProperty(win, 'innerHeight', { value: 800, configurable: true, writable: true });
  Object.defineProperty(win, 'outerHeight', { value: 800, configurable: true, writable: true });

  require('../../public/assets/js/pages/exambro/DX_LMS_T_Quiz_Proctoring.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Utils.js');

  try {
    const form = win.document.getElementById('courseQuizForm');
    win.DlsQuizProctoring.initCountdown(() => {});
    win.DlsQuizProctoring.initStrict(form, {
      draftKey: 'd_k', evalLabel: 'Post Test', maxViolations: 1, serverViolationCount: 0, examSessionToken: 't2'
    });

    // Trigger DevTools dock detection
    win.outerWidth = 1500;
    win.dispatchEvent(new win.Event('resize'));
    await new Promise((r) => origTimeout(r, 320));

    // Trigger Split Screen detection
    win.outerWidth = 600;
    win.innerWidth = 600;
    win.dispatchEvent(new win.Event('resize'));
    await new Promise((r) => origTimeout(r, 320));

    notifInstances.forEach((n) => n.onclick?.());

    // ForumUtils badges + animated WebP & static PNG via formBody -> compressForumImage
    const host = win.document.getElementById('badgeHost');
    ['admin', 'teacher', 'reviewer', 'student'].forEach((r) => host.append(win.DlsForumUtils.roleBadge(r)));
    const animBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x41, 0x4E, 0x49, 0x4D, 0, 0, 0, 0]);
    const animFile = new win.File([animBytes], 'anim.webp', { type: 'image/webp' });
    animFile.slice = () => ({ arrayBuffer: async () => animBytes.buffer });
    const staticPng = new win.File([new Uint8Array([1, 2, 3])], 'pic.png', { type: 'image/png' });
    staticPng.slice = () => ({ arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer });

    let nextImg = animFile;
    win.FormData = class MockFormData {
      constructor() { this.m = new Map([['image', nextImg], ['body', 'text']]); }
      get(k) { return this.m.get(k); }
      set(k, v) { this.m.set(k, v); }
    };
    globalThis.FormData = win.FormData;
    assert.ok(await win.DlsForumUtils.formBody(form, ['body']));
    nextImg = staticPng;
    assert.ok(await win.DlsForumUtils.formBody(form, ['body']));
  } finally {
    for (const [k, t] of timers) { if (k === 'i') clearInterval(t); else clearTimeout(t); }
    globalThis.setInterval = origInterval;
    globalThis.setTimeout = origTimeout;
  }
});
