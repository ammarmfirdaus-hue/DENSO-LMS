/** @jest-environment jsdom */
// Tests for locked learning video fullscreen expand toggle and Escape dismissal.
const path = require('node:path');

const videoScript = path.resolve(__dirname, '../../public/assets/js/pages/DX_LMS_T_Learning_Video.js');

describe('DX_LMS_T_Learning_Video expand toggle and fullscreen escape', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.documentElement.style.overflow = '';
  });

  // Verifies video modal expand toggle, fullscreenchange listener reset, and Escape key dismissal.
  test('toggles modal/fullscreen state and edge cases', async () => {
    document.body.innerHTML = `
      <div id="vidWrap" data-dls-locked-video="1">
        <video></video>
        <button data-dls-video-fs="1" type="button">
          <span data-dls-video-fs-icon>fullscreen</span>
          <span data-dls-video-fs-label>Perbesar</span>
        </button>
        <button data-dls-video-center-play type="button"></button>
        <button data-dls-video-toggle type="button"><span data-dls-video-toggle-icon></span><span data-dls-video-toggle-label></span></button>
        <button data-dls-video-restart type="button"></button>
        <div data-dls-video-progress></div>
        <span data-dls-video-time></span>
      </div>
    `;
    const wrap = document.getElementById('vidWrap');
    wrap.requestFullscreen = jest.fn(async () => {});
    document.exitFullscreen = jest.fn(async () => {});

    jest.resetModules();
    require(videoScript);

    const fsBtn = wrap.querySelector('[data-dls-video-fs]');
    fsBtn.click();
    expect(wrap.classList.contains('dls-video-modal-open')).toBe(true);
    expect(fsBtn.getAttribute('aria-label')).toBe('Keluar Layar Penuh');

    document.dispatchEvent(new Event('fullscreenchange'));
    expect(wrap.classList.contains('dls-video-modal-open')).toBe(false);

    fsBtn.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(wrap.classList.contains('dls-video-modal-open')).toBe(false);

    fsBtn.click();
    fsBtn.click();
    expect(wrap.classList.contains('dls-video-modal-open')).toBe(false);
  });
});

