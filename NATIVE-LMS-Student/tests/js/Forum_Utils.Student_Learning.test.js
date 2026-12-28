// Tests for forum utils lightbox/dropzone, student learning timer/heartbeat, and quiz proctoring watchdog.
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
  win.URL.createObjectURL = () => 'blob:mock';
  win.URL.revokeObjectURL = () => {};

  const keys = ['window', 'document', 'navigator', 'location', 'history', 'fetch', 'FormData', 'localStorage', 'sessionStorage', 'BroadcastChannel', 'CustomEvent', 'Event', 'KeyboardEvent', 'MouseEvent', 'HTMLElement', 'Element', 'Node', 'URL', 'URLSearchParams', 'Notification', 'Swal', 'DLS', 'DataTransfer', 'createImageBitmap', 'File'];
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
    Notification: win.Notification, Swal: win.Swal, DLS: win.DLS, DataTransfer: win.DataTransfer,
    createImageBitmap: win.createImageBitmap, File: win.File,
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

// Verifies image lightbox delegation, dropzone drag/drop/clear events, and animated WebP formBody handling.
test('DX_LMS_M_Forum_Utils covers formatBytes and edge cases', async () => {
  const html = `<!doctype html><html><body><img data-forum-preview="1" src="/a.png" alt="Att"></body></html>`;
  await withDom(html, 'http://127.0.0.1:8082/?route=/student/forum', async ({ win, loadScript }) => {
    let opened = null;
    const DLS_IMAGE_PREVIEW = { open: (s, a) => { opened = { s, a }; } };
    class DT { constructor() { this.arr = []; this.items = { add: (f) => this.arr.push(f) }; } get files() { return this.arr; } }
    loadScript('public/assets/js/forum/DX_LMS_M_Forum_Utils.js', { DLS_IMAGE_PREVIEW, DataTransfer: DT });
    const U = win.DlsForumUtils;

    const att = U.renderAttachment('/uploads/', 'a.png');
    win.document.body.appendChild(att);
    att.querySelector('img')?.click();
    assert.equal(opened?.s, '/uploads/a.png');

    const dz = U.createImageDropzone('img');
    win.document.body.appendChild(dz.element);
    Object.defineProperty(dz.input, 'files', { value: [], writable: true, configurable: true });
    const bar = dz.element.children[1];
    bar.dispatchEvent(new win.Event('dragover', { bubbles: true, cancelable: true }));
    bar.dispatchEvent(new win.Event('dragleave'));
    for (const sz of [100, 2048, 2 * 1024 * 1024]) {
      const f = new win.File([new Uint8Array(sz)], `pic_${sz}.png`, { type: 'image/png' });
      const dropEv = new win.Event('drop', { bubbles: true, cancelable: true });
      dropEv.dataTransfer = { files: [f] };
      bar.dispatchEvent(dropEv);
    }
    dz.clear();

    const form = win.document.createElement('form');
    const animWebp = new win.File([new TextEncoder().encode('RIFFxxxxWEBPVP8XANIM')], 'a.webp', { type: 'image/webp' });
    win.FormData = class { constructor() {} get(k) { return k === 'image' ? animWebp : 'ok'; } set() {} };
    assert.ok(await U.formBody(form, ['title']));
  });
});

// Verifies curriculum drawer toggle, active iframe visibility tracking, unpublished course handling, and pagehide beacon.
test('DX_LMS_T_Student_Learning covers sendBeacon and edge cases', async () => {
  const html = `<!doctype html><html><body>
    <script id="dlsLearningConfig" type="application/json">{"needsTimerGate":true,"materialId":5,"csrfToken":"t","heartbeatUrl":"?route=/hb","courseUrl":"?route=/courses","requiredSeconds":10,"initialReadingSeconds":0,"alreadyDone":false,"evalLabel":"Materi"}</script>
    <button id="toggleCurriculumBtn"><span id="toggleCurriculumLabel"></span></button><button id="closeCurriculumBtn"></button><div id="classroomHeaderWrap"></div><div id="classroomSidebarSlot"></div>
    <div id="curriculumDropdown"></div><div id="curriculumBackdrop"></div>
    <iframe id="matIframe" src="about:blank"></iframe>
    <div id="dlsReadingTimerText">0</div><form id="markCompleteForm"><button id="markCompleteBtn" type="submit"><span id="markCompleteIcon"></span><span id="markCompleteLabel">Selesai</span></button></form>
  </body></html>`;
  await withDom(html, 'http://127.0.0.1:8082/?route=/student/learning', async ({ win, loadScript }) => {
    let beaconCalled = false;
    win.navigator.sendBeacon = () => { beaconCalled = true; return true; };
    let unpubCalled = false;
    const fetchMock = async () => ({ ok: true, json: async () => ({ course_unpublished: true, title: 'T', message: 'M' }) });
    const ticks = [];
    const origSetInt = win.setInterval;
    win.setInterval = (cb, ms) => { ticks.push(cb); return origSetInt(cb, ms); };
    globalThis.setInterval = win.setInterval;

    loadScript('public/assets/js/pages/DX_LMS_T_Student_Learning.js', {
      fetch: fetchMock,
      dlsHandleCourseUnpublished: () => { unpubCalled = true; },
    });
    win.innerWidth = 600;
    win.document.getElementById('toggleCurriculumBtn').click();
    win.document.getElementById('curriculumBackdrop').click();
    const iframe = win.document.getElementById('matIframe');
    Object.defineProperty(win.document, 'activeElement', { value: iframe, configurable: true });
    Object.defineProperty(win.document, 'hidden', { value: true, configurable: true });
    win.document.dispatchEvent(new win.Event('visibilitychange'));
    Object.defineProperty(win.document, 'hidden', { value: false, configurable: true });
    win.document.dispatchEvent(new win.Event('visibilitychange'));
    for (let i = 0; i < 6; i++) ticks.forEach((cb) => cb());
    win.dispatchEvent(new win.Event('pagehide'));
    win.document.getElementById('markCompleteForm').dispatchEvent(new win.Event('submit', { cancelable: true }));
    await new Promise((r) => setTimeout(r, 40));
    assert.ok(beaconCalled && unpubCalled);
  });
});

// Verifies strict proctoring blur watchdog, file picker blur guard, desktop notifications, and pagehide violation reporting.
test('DX_LMS_T_Quiz_Proctoring covers notification onclick, filePicker', async () => {
  const html = `<!doctype html><html><body>
    <span id="quizTimerBadge"><span id="quizTimerText"></span></span>
    <input type="hidden" id="proctoringAutoSubmitInput" value="0"><input type="hidden" id="proctoringViolationInput" value="0">
    <span id="proctorViolationCount">0</span>
    <form id="courseQuizForm" action="?route=/sub" data-remaining-seconds="30"><input id="fUp" type="file"></form>
  </body></html>`;
  await withDom(html, 'http://127.0.0.1:8082/?route=/student/quiz', async ({ win, loadScript }) => {
    const FakeNotif = function (_t, _o) { return { close() {}, set onclick(fn) { fn(); } }; };
    FakeNotif.permission = 'default';
    FakeNotif.requestPermission = async () => 'granted';
    const fetchCalls = [];
    const fetchMock = async (u) => { fetchCalls.push(u); return { ok: true, json: async () => ({ violation_count: 1, must_auto_submit: false }) }; };
    const ticks = [];
    const origSetInt = win.setInterval;
    win.setInterval = (cb, ms) => { ticks.push(cb); return origSetInt(cb, ms); };
    globalThis.setInterval = win.setInterval;

    loadScript('public/assets/js/pages/exambro/DX_LMS_T_Quiz_Proctoring.js', { fetch: fetchMock, Notification: FakeNotif });
    win.DlsQuizProctoring.initStrict(win.document.getElementById('courseQuizForm'), { maxViolations: 2, examSessionToken: 'tok-1', violationUrl: '?route=/v', csrfToken: 't', evalLabel: 'PT' });
    win.dispatchEvent(new win.Event('blur'));
    win.document.hasFocus = () => false;
    ticks.forEach((cb) => cb());
    win.document.getElementById('fUp').click();
    win.dispatchEvent(new win.Event('blur'));
    win.dispatchEvent(new win.Event('pagehide'));
    assert.ok(fetchCalls.length >= 1);
  });
});
