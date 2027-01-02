/** @jest-environment jsdom */
// Tests for locked learning video controls across native HTML5 video, YouTube, and Vimeo embeds.
const path = require('node:path');

const videoScript = path.resolve(__dirname, '../../public/assets/js/pages/DX_LMS_T_Learning_Video.js');
const VIDEO_POSITION_KEY = 'dls_video_position_v1:::';

describe('DX_LMS_T_Learning_Video controls and embed players', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.head.innerHTML = '';
    localStorage.clear();
    delete window.YT;
    delete window.Vimeo;
    delete window.dlsYouTubePlayers;
    delete window.dlsYouTubeApiLoading;
    delete window.onYouTubeIframeAPIReady;
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  // Verifies native video position resume, forward-seek blocking, playback rate locking, keyboard/contextmenu guards, and restart.
  test('tracks native video resume, blocks forward seeking, and edge cases', async () => {
    localStorage.setItem(VIDEO_POSITION_KEY, '12');
    document.body.innerHTML = `
      <div id="vidWrap" data-dls-locked-video="1">
        <video></video>
        <button data-dls-video-center-play type="button"></button>
        <button data-dls-video-toggle type="button"><span data-dls-video-toggle-icon></span><span data-dls-video-toggle-label></span></button>
        <button data-dls-video-restart type="button"></button>
        <div data-dls-video-progress></div>
        <span data-dls-video-time></span>
      </div>
    `;
    const wrap = document.getElementById('vidWrap');
    const video = wrap.querySelector('video');
    let paused = true;
    let ended = false;
    let currentTime = 0;
    let playbackRate = 1;
    Object.defineProperties(video, {
      paused: { get: () => paused },
      ended: { get: () => ended },
      duration: { get: () => 120 },
      currentTime: { get: () => currentTime, set: (v) => { currentTime = v; } },
      playbackRate: { get: () => playbackRate, set: (v) => { playbackRate = v; } },
    });
    video.play = jest.fn(async () => { paused = false; video.dispatchEvent(new Event('play')); });
    video.pause = jest.fn(() => { paused = true; video.dispatchEvent(new Event('pause')); });

    jest.resetModules();
    require(videoScript);

    video.dispatchEvent(new Event('loadedmetadata'));
    expect(currentTime).toBe(12);
    expect(wrap.querySelector('[data-dls-video-time]').textContent).toBe('00:12 / 02:00');

    wrap.querySelector('[data-dls-video-center-play]').click();
    expect(video.play).toHaveBeenCalledTimes(1);
    expect(wrap.querySelector('[data-dls-video-toggle-label]').textContent).toBe('Jeda');

    currentTime = 13.2;
    video.dispatchEvent(new Event('timeupdate'));
    currentTime = 14;
    video.dispatchEvent(new Event('timeupdate'));
    expect(localStorage.getItem(VIDEO_POSITION_KEY)).toBe('14');
    expect(wrap.querySelector('[data-dls-video-progress]').style.width).toBe('11.67%');

    currentTime = 50;
    video.dispatchEvent(new Event('seeking'));
    expect(currentTime).toBe(14);

    playbackRate = 2;
    video.dispatchEvent(new Event('ratechange'));
    expect(playbackRate).toBe(1);

    const arrowEv = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
    wrap.dispatchEvent(arrowEv);
    expect(arrowEv.defaultPrevented).toBe(true);

    const menuEv = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    wrap.dispatchEvent(menuEv);
    expect(menuEv.defaultPrevented).toBe(true);

    wrap.querySelector('[data-dls-video-toggle]').click();
    expect(video.pause).toHaveBeenCalledTimes(1);

    ended = true;
    video.dispatchEvent(new Event('ended'));
    expect(localStorage.getItem(VIDEO_POSITION_KEY)).toBeNull();

    ended = false;
    wrap.querySelector('[data-dls-video-restart]').click();
    expect(currentTime).toBe(0);
  });

  // Verifies fallback postMessage controls and full YouTube/Vimeo player SDK binding with resume and toggle actions.
  test('binds YouTube API, Vimeo player, and edge cases', async () => {
    localStorage.setItem(VIDEO_POSITION_KEY, '8');
    document.body.innerHTML = `
      <div id="ytWrap" data-dls-locked-embed="1">
        <iframe src="https://www.youtube.com/embed/abc123"></iframe>
        <button data-dls-embed-toggle type="button"><span data-dls-embed-icon-wrap><span data-dls-embed-icon></span></span></button>
        <button data-dls-video-restart type="button"></button>
      </div>
      <div id="vmWrap" data-dls-locked-embed="1">
        <iframe src="https://player.vimeo.com/video/456"></iframe>
        <button data-dls-embed-toggle type="button"><span data-dls-embed-icon-wrap><span data-dls-embed-icon></span></span></button>
        <button data-dls-video-restart type="button"></button>
      </div>
    `;

    const ytPost = jest.fn();
    const vmPost = jest.fn();
    Object.defineProperty(document.querySelector('#ytWrap iframe'), 'contentWindow', { value: { postMessage: ytPost } });
    Object.defineProperty(document.querySelector('#vmWrap iframe'), 'contentWindow', { value: { postMessage: vmPost } });

    jest.resetModules();
    require(videoScript);

    // Fallback postMessage before SDKs finish loading
    document.querySelector('#ytWrap [data-dls-embed-toggle]').click();
    document.querySelector('#vmWrap [data-dls-embed-toggle]').click();
    document.querySelector('#ytWrap [data-dls-video-restart]').click();
    document.querySelector('#vmWrap [data-dls-video-restart]').click();
    expect(ytPost).toHaveBeenCalled();
    expect(vmPost).toHaveBeenCalled();

    // Restore resume timestamp after restart cleared it, then mount player APIs
    localStorage.setItem(VIDEO_POSITION_KEY, '8');

    // Wire YouTube Player API & trigger ready callback
    const ytInstance = {
      getCurrentTime: jest.fn(() => 5),
      seekTo: jest.fn(),
      playVideo: jest.fn(),
      pauseVideo: jest.fn(),
    };
    let ytOpts;
    window.YT = {
      PlayerState: { PLAYING: 1, PAUSED: 2, ENDED: 0, CUED: 5 },
      Player: jest.fn((_el, opts) => {
        ytOpts = opts;
        return ytInstance;
      }),
    };
    window.onYouTubeIframeAPIReady();
    ytOpts.events.onReady({ target: ytInstance });
    jest.advanceTimersByTime(1100);
    expect(ytInstance.seekTo).toHaveBeenCalledWith(8, true);
    ytOpts.events.onStateChange({ data: 1 });
    document.querySelector('#ytWrap [data-dls-embed-toggle]').click();
    expect(ytInstance.pauseVideo).toHaveBeenCalled();
    ytOpts.events.onStateChange({ data: 0 });
    document.querySelector('#ytWrap [data-dls-video-restart]').click();
    expect(ytInstance.playVideo).toHaveBeenCalled();

    // Wire Vimeo Player API & trigger script onload
    const vmHandlers = {};
    const vmInstance = {
      ready: jest.fn(() => Promise.resolve()),
      on: jest.fn((ev, cb) => { vmHandlers[ev] = cb; }),
      getCurrentTime: jest.fn(async () => 9),
      setCurrentTime: jest.fn(async () => {}),
      play: jest.fn(async () => {}),
      pause: jest.fn(async () => {}),
    };
    window.Vimeo = { Player: jest.fn(() => vmInstance) };
    const vmScriptTag = Array.from(document.head.querySelectorAll('script')).find((s) => s.src.includes('vimeo'));
    vmScriptTag.onload();
    await Promise.resolve();
    await Promise.resolve();
    jest.advanceTimersByTime(1100);
    vmHandlers.play();
    document.querySelector('#vmWrap [data-dls-embed-toggle]').click();
    expect(vmInstance.pause).toHaveBeenCalled();
    vmHandlers.ended();
    document.querySelector('#vmWrap [data-dls-video-restart]').click();
    await Promise.resolve();
    window.dispatchEvent(new Event('pagehide'));
  });
});
