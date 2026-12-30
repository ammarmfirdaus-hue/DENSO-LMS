// Tests for DX_LMS_M_Modal_Lock.js background scroll lock and inert toggling.
import { describe, test, expect, afterEach } from '@jest/globals';

const { JSDOM } = require('jsdom');

function setupModalLockDom(html, width = 390) {
  const dom = new JSDOM(`<!doctype html><html><head></head><body>${html}</body></html>`, {
    url: 'https://student.test/?route=/student'
  });
  const win = dom.window;
  Object.defineProperty(win, 'innerWidth', { value: width, writable: true, configurable: true });
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.HTMLElement = win.HTMLElement;
  globalThis.Element = win.Element;
  globalThis.Node = win.Node;
  globalThis.Event = win.Event;
  globalThis.MutationObserver = win.MutationObserver;
  win.requestAnimationFrame = (cb) => { cb(); return 1; };
  globalThis.requestAnimationFrame = win.requestAnimationFrame;
  globalThis.getComputedStyle = win.getComputedStyle.bind(win);

  jest.resetModules();
  require('../../public/assets/js/utils/DX_LMS_M_Modal_Lock.js');
  return win;
}

describe('DX_LMS_M_Modal_Lock', () => {
  afterEach(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.HTMLElement;
    delete globalThis.Element;
    delete globalThis.Node;
    delete globalThis.Event;
    delete globalThis.MutationObserver;
    delete globalThis.requestAnimationFrame;
    delete globalThis.getComputedStyle;
  });

  test('locks background and marks shell inert when a dialog opens, then unlocks on close', () => {
    const win = setupModalLockDom(`
      <header id="topAppBar"></header>
      <main class="dls-main"><div id="outsideContent"></div></main>
      <footer id="dlsStudentFooter"></footer>
      <dialog id="testModal"><div id="modalBody" style="overflow-y:auto;"></div></dialog>
    `);

    const dialog = win.document.getElementById('testModal');
    const main = win.document.querySelector('main.dls-main');
    const footer = win.document.getElementById('dlsStudentFooter');
    const body = win.document.getElementById('modalBody');

    expect(win.document.documentElement.dataset.dlsModalOpen).toBeUndefined();

    dialog.setAttribute('open', '');
    win.DLS_ModalLock.sync();
    expect(win.document.documentElement.dataset.dlsModalOpen).toBe('true');
    expect(main.getAttribute('data-dls-bg-inert')).toBe('true');
    expect(footer.getAttribute('data-dls-bg-inert')).toBe('true');

    // Wheel outside modal is prevented while modal is open.
    const outsideEvt = new win.Event('wheel', { bubbles: true, cancelable: true });
    win.document.getElementById('outsideContent').dispatchEvent(outsideEvt);
    expect(outsideEvt.defaultPrevented).toBe(true);

    // Touch events inside modal are tracked safely.
    const touchStart = new win.Event('touchstart', { bubbles: true, cancelable: true });
    Object.defineProperty(touchStart, 'touches', { value: [{ clientY: 100 }] });
    body.dispatchEvent(touchStart);

    const touchMoveOutside = new win.Event('touchmove', { bubbles: true, cancelable: true });
    Object.defineProperty(touchMoveOutside, 'touches', { value: [{ clientY: 140 }] });
    win.document.getElementById('outsideContent').dispatchEvent(touchMoveOutside);
    expect(touchMoveOutside.defaultPrevented).toBe(true);

    // Closing dialog unlocks background and removes inert markers.
    dialog.removeAttribute('open');
    win.DLS_ModalLock.sync();
    expect(win.document.documentElement.dataset.dlsModalOpen).toBeUndefined();
    expect(main.getAttribute('data-dls-bg-inert')).toBeNull();
  });

  test('detects mobile curriculumDropdown only below 1024px', () => {
    const win = setupModalLockDom(`
      <header id="topAppBar"></header>
      <main class="dls-main"></main>
      <aside id="curriculumDropdown" data-open="true"></aside>
    `, 390);

    win.DLS_ModalLock.sync();
    expect(win.document.documentElement.dataset.dlsModalOpen).toBe('true');

    Object.defineProperty(win, 'innerWidth', { value: 1280, configurable: true });
    win.DLS_ModalLock.sync();
    expect(win.document.documentElement.dataset.dlsModalOpen).toBeUndefined();
  });
});
