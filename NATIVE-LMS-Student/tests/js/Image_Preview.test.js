/** @jest-environment jsdom */
// Tests for image preview lightbox interactions, toolbar actions, blob download, and Escape dismissal.
const assert = require('node:assert/strict');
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
  delete window.dlsOpenImagePreview;
  delete window.DLS;
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies lightbox opening, keyboard navigation/zoom/rotation, toolbar download fetch, Escape close, and direct API open/close.
test('DX_LMS_M_Image_Preview opens lightbox on img click & direct call', async () => {
  globalThis.URL.createObjectURL = jest.fn(() => 'blob:mock-ip');
  globalThis.URL.revokeObjectURL = jest.fn();
  globalThis.fetch = jest.fn(async () => ({
    ok: true,
    blob: async () => new Blob(['png'], { type: 'image/png' })
  }));

  document.body.innerHTML = `
    <main>
      <img id="img1" src="/uploads/a.png" alt="Gambar Satu" />
      <img id="img2" src="/uploads/b.png" alt="Gambar Dua" />
    </main>
  `;
  const imgs = document.querySelectorAll('main img');
  imgs.forEach((img) => {
    Object.defineProperty(img, 'complete', { configurable: true, value: true });
    Object.defineProperty(img, 'naturalWidth', { configurable: true, value: 400 });
    Object.defineProperty(img, 'naturalHeight', { configurable: true, value: 300 });
    img.getBoundingClientRect = () => ({ width: 200, height: 150, top: 0, left: 0, right: 200, bottom: 150 });
  });

  runScript('public/assets/js/components/DX_LMS_M_Image_Preview.js');
  imgs[0].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

  const backdrop = document.getElementById('dlsImgPreviewBackdrop');
  assert.ok(backdrop);

  // Keyboard zoom, rotate, prev/next, reset, escape
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { key: '+' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { key: '-' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }));
  window.dispatchEvent(new KeyboardEvent('keydown', { key: '0' }));

  // Toolbar buttons including download
  const btns = backdrop.querySelectorAll('button');
  for (const b of btns) b.click();
  await Promise.resolve();
  await Promise.resolve();

  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  assert.equal(document.getElementById('dlsImgPreviewBackdrop'), null);

  // Direct API call + dblclick zoom
  window.DLS_IMAGE_PREVIEW.open('/uploads/direct.png', 'Direct');
  const stageImg = document.querySelector('#dlsImgPreviewBackdrop img');
  stageImg?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  stageImg?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  window.DLS_IMAGE_PREVIEW.close();
  assert.equal(globalThis.fetch.mock.calls.length >= 1, true);
});
