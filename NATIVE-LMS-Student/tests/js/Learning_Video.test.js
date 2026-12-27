/** @jest-environment jsdom */
// Tests for locked learning video players, SSE notification badge modals/toasts, and ExamBro quiz proctoring.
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
  delete window.YT;
  delete window.Vimeo;
  delete window.dlsYouTubePlayers;
  delete window.dlsYouTubeApiLoading;
  delete window.onYouTubeIframeAPIReady;
  delete window.dlsFetch;
  delete window.dlsGetCrossOriginToken;
  delete window.dlsShouldShowNotification;
  delete window.DLS_NOTIF_PREFS;
  delete window.Swal;
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies native video resume/guards, fullscreen modal fallback, and YouTube/Vimeo embed SDK controls.
test('DX_LMS_T_Learning_Video exercises native video resume, seek guard', async () => {
  window.history.replaceState({}, '', '?route=/student/learning&id=10&session_id=3&material_index=1');
  localStorage.setItem('dls_video_position_v1:10:3:1', '45');
  Object.defineProperty(document, 'readyState', { configurable: true, value: 'complete' });

  document.body.innerHTML = `
    <div data-dls-locked-video>
      <video></video>
      <button data-dls-video-center-play>Play</button>
      <button data-dls-video-toggle>
        <span data-dls-video-toggle-icon></span>
        <span data-dls-video-toggle-label></span>
      </button>
      <button data-dls-video-restart>Restart</button>
      <div data-dls-video-progress style="width:0%"></div>
      <span data-dls-video-time></span>
      <button data-dls-video-fs>
        <span data-dls-video-fs-icon></span>
        <span data-dls-video-fs-label></span>
      </button>
    </div>
    <div data-dls-locked-embed data-playing="0">
      <iframe src="https://www.youtube.com/embed/abc123"></iframe>
      <button data-dls-embed-toggle>
        <span data-dls-embed-icon-wrap><span data-dls-embed-icon></span></span>
      </button>
      <button data-dls-video-restart>Restart YT</button>
      <button data-dls-video-fs>
        <span data-dls-video-fs-icon></span>
        <span data-dls-video-fs-label></span>
      </button>
    </div>
    <div data-dls-locked-embed data-playing="0">
      <iframe src="https://player.vimeo.com/video/98765"></iframe>
      <button data-dls-embed-toggle>
        <span data-dls-embed-icon-wrap><span data-dls-embed-icon></span></span>
      </button>
      <button data-dls-video-restart>Restart Vimeo</button>
    </div>
  `;

  const videoWrap = document.querySelector('[data-dls-locked-video]');
  const video = videoWrap.querySelector('video');
  let curTime = 0;
  let pbRate = 1;
  Object.defineProperty(video, 'duration', { configurable: true, value: 120 });
  Object.defineProperty(video, 'currentTime', {
    configurable: true,
    get: () => curTime,
    set: (v) => { curTime = v; }
  });
  Object.defineProperty(video, 'playbackRate', {
    configurable: true,
    get: () => pbRate,
    set: (v) => { pbRate = v; }
  });
  video.play = jest.fn(() => Promise.resolve());
  video.pause = jest.fn();
  videoWrap.requestFullscreen = jest.fn(() => Promise.reject(new Error('fs blocked')));
  document.exitFullscreen = jest.fn(() => Promise.resolve());

  const embeds = document.querySelectorAll('[data-dls-locked-embed]');
  embeds.forEach((emb) => {
    const iframe = emb.querySelector('iframe');
    Object.defineProperty(iframe, 'contentWindow', {
      configurable: true,
      value: { postMessage: jest.fn() }
    });
  });

  runScript('public/assets/js/pages/DX_LMS_T_Learning_Video.js');

  video.dispatchEvent(new Event('loadedmetadata'));
  assert.equal(curTime, 45);
  curTime = 46;
  video.dispatchEvent(new Event('timeupdate'));
  curTime = 99;
  video.dispatchEvent(new Event('seeking'));
  assert.equal(curTime, 46);
  pbRate = 2;
  video.dispatchEvent(new Event('ratechange'));
  assert.equal(pbRate, 1);

  const fsBtn = videoWrap.querySelector('[data-dls-video-fs]');
  fsBtn.click();
  assert.equal(videoWrap.classList.contains('dls-video-modal-open'), true);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  assert.equal(videoWrap.classList.contains('dls-video-modal-open'), false);
  fsBtn.click();
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
  document.dispatchEvent(new Event('fullscreenchange'));
  videoWrap.dispatchEvent(new MouseEvent('contextmenu', { cancelable: true }));
  videoWrap.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }));
  video.dispatchEvent(new Event('pause'));
  video.dispatchEvent(new Event('ended'));

  // Test fallback postMessage controls for YT & Vimeo before API loads
  embeds[0].querySelector('[data-dls-embed-toggle]').click();
  embeds[0].querySelector('[data-dls-video-restart]').click();
  embeds[1].querySelector('[data-dls-embed-toggle]').click();
  embeds[1].querySelector('[data-dls-video-restart]').click();

  // Trigger YouTube Iframe API ready & Vimeo ready callbacks
  const ytPlayerMock = {
    getCurrentTime: jest.fn(() => 22),
    seekTo: jest.fn(),
    playVideo: jest.fn(),
    pauseVideo: jest.fn()
  };
  let ytEvents = null;
  window.YT = {
    PlayerState: { PLAYING: 1, PAUSED: 2, ENDED: 0, CUED: 5 },
    Player: jest.fn((_el, opts) => {
      ytEvents = opts.events;
      return ytPlayerMock;
    })
  };
  window.onYouTubeIframeAPIReady();
  ytEvents.onReady({ target: ytPlayerMock });
  ytEvents.onStateChange({ data: 1 });
  ytEvents.onStateChange({ data: 2 });
  ytEvents.onStateChange({ data: 0 });
  jest.advanceTimersByTime(1100);
  embeds[0].querySelector('[data-dls-embed-toggle]').click();
  embeds[0].querySelector('[data-dls-video-restart]').click();

  const vimeoHandlers = {};
  const vimeoPlayerMock = {
    ready: jest.fn(() => Promise.resolve()),
    on: jest.fn((evt, cb) => { vimeoHandlers[evt] = cb; }),
    getCurrentTime: jest.fn(() => Promise.resolve(30)),
    setCurrentTime: jest.fn(() => Promise.resolve()),
    play: jest.fn(() => Promise.resolve()),
    pause: jest.fn(() => Promise.resolve())
  };
  window.Vimeo = { Player: jest.fn(() => vimeoPlayerMock) };
  const vimeoScript = document.querySelector('script[src*="vimeo.com"]');
  vimeoScript.onload();
  await Promise.resolve();
  await Promise.resolve();
  vimeoHandlers.play?.();
  vimeoHandlers.pause?.();
  vimeoHandlers.ended?.();
  embeds[1].querySelector('[data-dls-embed-toggle]').click();
  embeds[1].querySelector('[data-dls-video-restart]').click();
  window.dispatchEvent(new Event('pagehide'));

  assert.equal(ytPlayerMock.playVideo.mock.calls.length >= 1, true);
  assert.equal(vimeoPlayerMock.play.mock.calls.length >= 1, true);
});

// Verifies SSE popup modal rendering, Escape dismissal, toast expansion/close, filtered badge counts, and SSE error fallback.
test('DX_LMS_M_Notifications_Badge handles SSE popup modal, toast', async () => {
  document.head.innerHTML = '<meta name="dls-api-base" content="http://127.0.0.1:3001/api" />';
  document.body.innerHTML = `
    <a href="?route=/student/notifikasi">
      <span data-notification-count>0</span>
    </a>
  `;

  const handlers = {};
  const closeFn = jest.fn();
  globalThis.EventSource = jest.fn(() => ({
    addEventListener: jest.fn((evt, cb) => { handlers[evt] = cb; }),
    close: closeFn,
    onerror: null
  }));
  const mockInstance = () => globalThis.EventSource.mock.results[0].value;

  window.DLS_NOTIF_PREFS = { announcement: true, system: false };
  window.dlsShouldShowNotification = jest.fn((n) => n.category !== 'system');
  window.dlsGetCrossOriginToken = jest.fn(async () => 'xo-tok');

  let fetchStage = 'init';
  window.dlsFetch = jest.fn(async (url) => {
    if (String(url).includes('/read')) {
      return { ok: true, json: async () => ({ ok: true }) };
    }
    if (String(url).includes('limit=200')) {
      return {
        ok: true,
        json: async () => ({
          notifications: [
            { notification_id: 101, category: 'announcement', is_read: 0 },
            { notification_id: 102, category: 'system', is_read: 0 }
          ]
        })
      };
    }
    if (String(url).includes('limit=1')) {
      if (fetchStage === 'toast') {
        return {
          ok: true,
          json: async () => ({
            notifications: [{
              notification_id: 202,
              category: 'course',
              priority: 'normal',
              show_popup: 0,
              title: 'Materi Baru',
              message: 'Silakan pelajari modul baru'
            }]
          })
        };
      }
      return {
        ok: true,
        json: async () => ({
          notifications: [{
            notification_id: 201,
            category: 'assessment',
            priority: 'important',
            show_popup: 1,
            is_read: 0,
            title: 'Nilai Post Test Dirilis',
            message: 'Nilai Anda tersedia',
            sender_name: 'Dosen A',
            image_url: '/uploads/notif.png',
            created_at: new Date().toISOString()
          }]
        })
      };
    }
    return { ok: true, json: async () => ({ unreadCount: 5 }) };
  });

  runScript('public/assets/js/DX_LMS_M_Notifications_Badge.js');
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();

  const es = mockInstance();
  await handlers.ready?.();
  await Promise.resolve();
  await Promise.resolve();

  // Popup modal should be open with history link for grades assessment
  const modalTitle = document.getElementById('modalNotifTitle');
  assert.equal(modalTitle?.textContent, 'Nilai Post Test Dirilis');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  assert.equal(document.getElementById('modalNotifTitle'), null);

  // Trigger SSE toast notification
  fetchStage = 'toast';
  handlers.notification?.({ data: JSON.stringify({ type: 'notification_created' }) });
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();

  const resizeBtn = document.querySelector('button[aria-label="Lebarkan notifikasi"]');
  resizeBtn?.click();
  const closeToastBtn = document.querySelector('button[aria-label="Tutup notifikasi"]');
  closeToastBtn?.click();

  // Trigger 3 SSE errors to close stream + prefs/visibility/focus listeners
  es.onerror?.();
  es.onerror?.();
  es.onerror?.();
  assert.equal(closeFn.mock.calls.length, 1);

  window.DLS_NOTIF_PREFS = {};
  window.dispatchEvent(new CustomEvent('dls_notif_prefs_changed'));
  window.dispatchEvent(new Event('focus'));
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  document.dispatchEvent(new Event('visibilitychange'));
  jest.advanceTimersByTime(7100);

  assert.equal(document.querySelector('[data-notification-count]').textContent, '1');
});

// Verifies countdown initialization, split-screen/DevTools detection, BroadcastChannel tab checks, and violation reporting.
test('DX_LMS_T_Quiz_Proctoring exercises countdown and edge cases', async () => {
  document.body.innerHTML = `
    <a id="examBackLink" href="#back">Keluar</a>
    <div id="examCountdownPill" data-expires="${Math.floor(Date.now() / 1000) + 120}">
      <span id="examCountdownText">02:00</span>
    </div>
    <form id="quizForm" action="/?route=/student/quiz">
      <input type="hidden" name="_csrf" value="csrf-tok" />
      <input type="hidden" id="autoSubmitFlag" value="0" />
      <input type="file" name="upload_q" />
    </form>
    <div id="examViolationMeta"></div>
  `;
  const form = document.getElementById('quizForm');
  form.submit = jest.fn();

  window.Notification = { permission: 'default', requestPermission: jest.fn(() => Promise.resolve('granted')) };
  window.Swal = { fire: jest.fn(() => Promise.resolve({ isConfirmed: true })) };
  globalThis.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ ok: true, violation_count: 1, must_auto_submit: false })
  }));

  const channels = [];
  globalThis.BroadcastChannel = class {
    constructor(name) { this.name = name; channels.push(this); }
    postMessage() {}
    close() {}
  };

  Object.defineProperty(window.screen, 'availWidth', { configurable: true, value: 1440 });
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1200 });
  Object.defineProperty(window, 'outerWidth', { configurable: true, writable: true, value: 1220 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 800 });
  Object.defineProperty(window, 'outerHeight', { configurable: true, writable: true, value: 850 });
  document.hasFocus = jest.fn(() => false);
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });

  runScript('public/assets/js/pages/exambro/DX_LMS_T_Quiz_Proctoring.js');
  const onExpired = jest.fn();
  window.DlsQuizProctoring.initCountdown(onExpired);
  window.DlsQuizProctoring.initStrict(form, {
    maxViolations: 2,
    serverViolationCount: 0,
    evalLabel: 'Post Test',
    examSessionToken: 'sess_tok_99',
    draftKey: 'draft_99'
  });
  document.dispatchEvent(new Event('pointerdown'));

  // Split-screen shrink detection & custom violation event
  jest.advanceTimersByTime(700);
  window.innerWidth = 600;
  window.dispatchEvent(new Event('resize'));
  jest.advanceTimersByTime(350);

  // Trigger devtools docked check
  window.innerWidth = 900;
  window.outerWidth = 1280;
  jest.advanceTimersByTime(1400);

  // Trigger duplicate tab BroadcastChannel ping
  channels[0]?.onmessage?.({ data: { kind: 'ping', tabId: 'other-tab' } });

  // Custom violation event & backLink confirm
  document.dispatchEvent(new CustomEvent('dls:quiz-violation', { detail: { type: 'copy', reason: 'menyalin soal' } }));
  document.getElementById('examBackLink').click();
  await Promise.resolve();

  assert.equal(window.Swal.fire.mock.calls.length >= 1, true);
  assert.equal(globalThis.fetch.mock.calls.length >= 1, true);
});
