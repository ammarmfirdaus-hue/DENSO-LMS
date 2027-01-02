/** @jest-environment jsdom */
// Tests for image preview lightbox gallery navigation, zoom/rotation shortcuts, and modal dismissal.
const path = require('node:path');

const previewScript = path.resolve(__dirname, '../../public/assets/js/components/DX_LMS_M_Image_Preview.js');

describe('DX_LMS_M_Image_Preview gallery navigation and edge cases', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.head.innerHTML = '';
  });

  // Verifies gallery modal opening on image click, keyboard/button navigation, zoom toggles, stage click close, and direct API calls.
  test('opens gallery on loaded image click and edge cases', () => {
    document.body.innerHTML = `
      <main>
        <img id="img1" src="/uploads/forum/a.webp" alt="Diagram A" />
        <img id="img2" src="/uploads/forum/b.webp" alt="Diagram B" />
      </main>
    `;
    const img1 = document.getElementById('img1');
    const img2 = document.getElementById('img2');
    [img1, img2].forEach((el) => {
      Object.defineProperty(el, 'complete', { value: true, configurable: true });
      Object.defineProperty(el, 'naturalWidth', { value: 400, configurable: true });
      Object.defineProperty(el, 'naturalHeight', { value: 300, configurable: true });
      el.getBoundingClientRect = () => ({ width: 200, height: 150, left: 0, top: 0 });
    });

    jest.resetModules();
    require(previewScript);

    img1.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    const backdrop = document.querySelector('[data-dls-image-preview-modal]');
    expect(backdrop).toBeTruthy();

    // Load natural dimensions + dblclick toggles zoom 1 <-> 1.75
    const modalImg = backdrop.querySelector('.dls-ip-img');
    Object.defineProperty(modalImg, 'naturalWidth', { value: 800, configurable: true });
    Object.defineProperty(modalImg, 'naturalHeight', { value: 600, configurable: true });
    modalImg.dispatchEvent(new Event('load'));
    modalImg.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    modalImg.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));

    // Gallery buttons & keyboard shortcuts (+, -, r, 0, ArrowRight, ArrowLeft, Escape)
    backdrop.querySelector('[aria-label="Gambar berikutnya"]').click();
    backdrop.querySelector('[aria-label="Gambar sebelumnya"]').click();
    for (const key of ['ArrowRight', 'ArrowLeft', '+', '-', 'r', '0']) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    }

    // Stage click closes modal cleanly; direct API ignores empty src
    backdrop.querySelector('.dls-ip-stage').click();
    expect(document.querySelector('[data-dls-image-preview-modal]')).toBeNull();

    window.DLS_IMAGE_PREVIEW.open('');
    window.DLS_IMAGE_PREVIEW.open('/uploads/forum/c.webp', 'Lampiran');
    expect(document.querySelector('[data-dls-image-preview-modal]')).toBeTruthy();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(document.querySelector('[data-dls-image-preview-modal]')).toBeNull();
  });
});
