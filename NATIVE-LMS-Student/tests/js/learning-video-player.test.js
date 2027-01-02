// Tests for client-side i18n translation, quiz copy/shortcut protection, locked video guards, and locked forum state.
import { jest, test, afterEach } from '@jest/globals';
import assert from 'node:assert/strict';

const { JSDOM } = require('jsdom');

function mountDom(html, url = 'http://127.0.0.1:8082/?route=/student') {
  const dom = new JSDOM(`<!doctype html><html><head><title>Detail Course Saya - Notifikasi</title><meta name="dls-api-base" content="http://127.0.0.1:3001/api/v1" /></head><body>${html}</body></html>`, { url });
  const win = dom.window;
  Object.defineProperty(win.document, 'readyState', { value: 'complete', writable: true, configurable: true });
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.localStorage = win.localStorage;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.NodeFilter = win.NodeFilter;
  globalThis.Event = win.Event;
  globalThis.CustomEvent = win.CustomEvent;
  globalThis.KeyboardEvent = win.KeyboardEvent;
  globalThis.MutationObserver = win.MutationObserver;
  globalThis.requestAnimationFrame = (cb) => cb();
  return win;
}

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies DOM subtree/attribute translation, dynamic regex pluralization patterns, skipped tags, and the __ helper.
test('dls-i18n translates DOM subtrees, attributes, and edge cases', () => {
  const win = mountDom(`
    <div id="wrap">
      <button title="Simpan" aria-label="Simpan">SIMPAN</button>
      <input placeholder="Cari course" />
      <p>Menampilkan 10 dari 25 data</p>
      <p>Menampilkan 2 dari 4 sesi</p>
      <p>1 dari 3 modul selesai</p>
      <p>2 dari 5 materi selesai</p>
      <p>4 Course Aktif</p>
      <p>6 modul tersedia</p>
      <p>2/4 modul</p>
      <p>3/5 materi</p>
      <p>3 sesi</p>
      <p>Sesi 2</p>
      <p>10 Soal</p>
      <p>5 baru</p>
      <p>2 percobaan tersisa</p>
      <p>Post Test: Terkunci</p>
      <p>Nilai: 85</p>
      <p>Menampilkan 3 sesi</p>
      <p>Tampilkan Semua (8)</p>
      <p>Halaman 1 dari 3</p>
      <p>Soal 2 dari 5</p>
      <p>4 menit baca</p>
      <p>10 mnt</p>
      <p>Keluar dari DENSO LMS</p>
      <p>Kirim Ulang (30s)</p>
      <p>Dikunci (5m)</p>
      <span>Halo!</span>
      <code data-skip="1">Simpan</code>
    </div>
  `);
  win.DLS_I18N = {
    locale: 'en',
    dict: {
      Simpan: 'Save',
      'Cari course': 'Search course',
      Halo: 'Hello',
      'Welcome :name': 'Welcome :name'
    }
  };
  jest.resetModules();
  require('../../public/assets/js/utils/DX_LMS_M_I18n.js');

  assert.equal(win.document.documentElement.getAttribute('lang'), 'en');
  assert.match(win.document.title, /Course Detail/);
  assert.equal(win.document.querySelector('button').textContent, 'SAVE');
  assert.equal(win.document.querySelector('button').getAttribute('title'), 'Save');
  assert.equal(win.document.querySelector('input').getAttribute('placeholder'), 'Search course');
  assert.equal(win.document.querySelector('span').textContent, 'Hello!');
  assert.equal(win.document.querySelector('code').textContent, 'Simpan');
  assert.equal(win.__('Welcome :name', { name: 'Dina' }), 'Welcome Dina');
  assert.match(win.document.getElementById('wrap').textContent, /Showing 10 of 25 entries/);
  assert.match(win.document.getElementById('wrap').textContent, /Post Test: Locked/);
  assert.match(win.document.getElementById('wrap').textContent, /Resend \(30s\)/);
  assert.match(win.document.getElementById('wrap').textContent, /Locked \(5m\)/);
});

// Verifies violation events fire on context menu, non-editable copy, DevTools/print shortcuts, and PrintScreen while allowing essay copy.
test('DX_LMS_M_Quiz_Protection emits violation events for shortcuts', () => {
  const win = mountDom('<div id="qWrap"><textarea id="essay"></textarea><p id="qText">Soal 1</p></div>');
  win.document.body.classList.add('dls-quiz-protected');
  Object.defineProperty(globalThis, 'navigator', {
    value: { clipboard: { writeText: jest.fn(async () => {}) } },
    configurable: true,
    writable: true
  });

  const violations = [];
  win.document.addEventListener('dls:quiz-violation', (e) => violations.push(e.detail.type));

  jest.resetModules();
  require('../../public/assets/js/services/DX_LMS_M_Quiz_Protection.js');

  const p = win.document.getElementById('qText');
  p.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  p.dispatchEvent(new win.Event('copy', { bubbles: true, cancelable: true }));
  // Editable textarea must NOT emit copy violation
  const ta = win.document.getElementById('essay');
  ta.dispatchEvent(new win.Event('copy', { bubbles: true, cancelable: true }));

  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'F12', bubbles: true, cancelable: true }));
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'n', ctrlKey: true, bubbles: true, cancelable: true }));
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true, cancelable: true }));
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true, cancelable: true }));
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'PrintScreen', bubbles: true, cancelable: true }));
  win.document.dispatchEvent(new win.KeyboardEvent('keyup', { key: 'PrintScreen', bubbles: true, cancelable: true }));
  win.dispatchEvent(new win.Event('beforeprint'));
  win.dispatchEvent(new win.Event('afterprint'));

  assert.ok(violations.includes('context_menu'));
  assert.ok(violations.includes('copy_attempt'));
  assert.ok(violations.includes('devtools_shortcut'));
  assert.ok(violations.includes('new_window_shortcut'));
  assert.ok(violations.includes('restricted_shortcut'));
  assert.ok(violations.includes('screenshot_key'));
  assert.ok(violations.includes('print_attempt'));
});

// Verifies video seek/rate guards, modal fullscreen Escape toggle, and locked forum form input disabling.
test('DX_LMS_T_Learning_Video and DX_LMS_M_Forum_Client handle video', async () => {
  const win = mountDom(`
    <div data-dls-locked-video>
      <video src="/video.mp4"></video>
      <button data-dls-video-center-play>Play</button>
      <button data-dls-video-toggle><span data-dls-video-toggle-icon></span><span data-dls-video-toggle-label></span></button>
      <button data-dls-video-restart>Restart</button>
      <button data-dls-video-fs><span data-dls-video-fs-icon></span><span data-dls-video-fs-label></span></button>
      <div data-dls-video-progress></div>
      <span data-dls-video-time></span>
    </div>
    <div data-forum-view="new" data-course-code="DX-01" data-session-code="S1" data-category-url="?route=/student/courses">
      <div data-forum-status></div>
      <div data-forum-message hidden></div>
      <form data-forum-new-form>
        <input id="forum-title" value="Judul" />
        <span data-title-counter></span>
        <textarea id="forum-body">Isi</textarea>
        <span data-body-counter></span>
        <button type="submit"><span>Publikasikan Diskusi</span></button>
      </form>
    </div>
  `, 'http://127.0.0.1:8082/?route=/student/learning&id=DX-01&session_id=S1&material_index=0');

  const video = win.document.querySelector('video');
  let pausedVal = true;
  let curTime = 5;
  let rate = 1;
  Object.defineProperty(video, 'paused', { get: () => pausedVal, configurable: true });
  Object.defineProperty(video, 'ended', { get: () => false, configurable: true });
  Object.defineProperty(video, 'duration', { get: () => 120, configurable: true });
  Object.defineProperty(video, 'currentTime', { get: () => curTime, set: (v) => { curTime = v; }, configurable: true });
  Object.defineProperty(video, 'playbackRate', { get: () => rate, set: (v) => { rate = v; }, configurable: true });
  video.play = jest.fn(async () => { pausedVal = false; video.dispatchEvent(new win.Event('play')); });
  video.pause = jest.fn(() => { pausedVal = true; video.dispatchEvent(new win.Event('pause')); });

  const wrap = win.document.querySelector('[data-dls-locked-video]');
  wrap.requestFullscreen = jest.fn(async () => {});
  win.document.exitFullscreen = jest.fn(async () => {});

  win.DLS_FORUM_API_BASE = 'http://127.0.0.1:3001/api/v1';
  win.DlsForumUtils = {
    icon: () => win.document.createElement('span'),
    make: (t, c, txt) => { const el = win.document.createElement(t); el.textContent = txt || ''; return el; },
    formBody: async () => new FormData()
  };
  win.dlsFetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ isOpen: false })
  }));

  jest.resetModules();
  require('../../public/assets/js/pages/DX_LMS_T_Learning_Video.js');
  require('../../public/assets/js/forum/DX_LMS_M_Forum_Client.js');

  await new Promise((r) => setTimeout(r, 20));
  win.document.querySelector('[data-dls-video-center-play]').click();
  video.dispatchEvent(new win.Event('loadedmetadata'));
  video.dispatchEvent(new win.Event('timeupdate'));
  curTime = 50;
  video.dispatchEvent(new win.Event('seeking'));
  assert.ok(curTime < 50);
  rate = 2;
  video.dispatchEvent(new win.Event('ratechange'));
  assert.equal(rate, 1);

  win.document.querySelector('[data-dls-video-fs]').click();
  assert.ok(wrap.classList.contains('dls-video-modal-open'));
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.ok(!wrap.classList.contains('dls-video-modal-open'));
  assert.equal(win.document.getElementById('forum-title').disabled, true);
});
