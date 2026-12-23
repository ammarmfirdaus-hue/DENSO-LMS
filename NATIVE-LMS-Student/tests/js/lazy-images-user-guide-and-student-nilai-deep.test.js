/** @jest-environment jsdom */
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
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('DX_LMS_M_Lazy_Images observes data-src imgs, uses sessionStorage fast-cache, and handles fallback errors', () => {
  sessionStorage.setItem('dls_student_img_loaded_v1', JSON.stringify(['/cached.png']));
  Object.defineProperty(document, 'readyState', { configurable: true, value: 'complete' });

  let ioCallback = null;
  globalThis.IntersectionObserver = class {
    constructor(cb) { ioCallback = cb; }
    observe() {}
    unobserve() {}
    disconnect() {}
  };

  document.body.innerHTML = `
    <div class="dls-lazy-host"><img id="imgCached" data-src="/cached.png" /></div>
    <div class="dls-lazy-host"><img id="imgLazy" data-src="/hero.png" /></div>
    <div class="dls-lazy-host">
      <img id="imgErr" data-src="/broken.png" data-fallback-next="1" data-fallback-display="block" />
      <div id="fallbackBox" class="hidden"></div>
    </div>
  `;

  runScript('public/assets/js/DX_LMS_M_Lazy_Images.js');

  const cached = document.getElementById('imgCached');
  Object.defineProperty(cached, 'complete', { configurable: true, value: true });
  Object.defineProperty(cached, 'naturalWidth', { configurable: true, value: 100 });
  cached.dispatchEvent(new Event('load'));

  const lazy = document.getElementById('imgLazy');
  const errImg = document.getElementById('imgErr');
  ioCallback?.([
    { isIntersecting: true, target: lazy },
    { isIntersecting: true, target: errImg }
  ]);
  jest.advanceTimersByTime(250);
  lazy.dispatchEvent(new Event('load'));
  errImg.dispatchEvent(new Event('error'));

  assert.equal(cached.dataset.dlsLazyState, 'loaded');
  assert.equal(errImg.dataset.dlsLazyState, 'error');
  assert.equal(document.getElementById('fallbackBox').classList.contains('hidden'), false);
});

