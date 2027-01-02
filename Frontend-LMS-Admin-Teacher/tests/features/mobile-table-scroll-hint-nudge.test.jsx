import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { act, fireEvent, render } from '@testing-library/react';
import MobileTableScrollHint from '../../src/components/MobileTableScrollHint';

describe('MobileTableScrollHint mobile nudge, pill hint, and scroll edges', () => {
  const originalMatchMedia = window.matchMedia;
  const originalIO = window.IntersectionObserver;
  const originalRAF = window.requestAnimationFrame;
  const originalCAF = window.cancelAnimationFrame;

  beforeEach(() => {
    window.sessionStorage.clear();
    document.body.innerHTML = '';
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    window.matchMedia = originalMatchMedia;
    window.IntersectionObserver = originalIO;
    window.requestAnimationFrame = originalRAF;
    window.cancelAnimationFrame = originalCAF;
    jest.restoreAllMocks();
  });

  function setupDomTable(options = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'overflow-x-auto';
    Object.defineProperties(wrap, {
      scrollWidth: { value: options.scrollWidth ?? 720, configurable: true },
      clientWidth: { value: options.clientWidth ?? 320, configurable: true },
      scrollLeft: { value: options.scrollLeft ?? 0, writable: true, configurable: true },
    });
    wrap.getBoundingClientRect = () => ({ width: 320, height: 180, top: 100, right: 330 });

    const table = document.createElement('table');
    table.innerHTML =
      options.bodyHtml ||
      `
      <thead><tr><th>Kode</th><th>Judul</th></tr></thead>
      <tbody><tr><td>DX-01</td><td>Safety LOTO</td></tr></tbody>
    `;
    wrap.appendChild(table);
    document.body.appendChild(wrap);
    return { wrap, table };
  }

  // renders pill hint and runs requestAnimationFrame nudge sequence.
  test('renders pill hint and runs requestAnimationFrame nudge sequence', () => {
    let rafQueue = [];
    let rafId = 0;
    window.requestAnimationFrame = jest.fn((cb) => {
      rafId += 1;
      rafQueue.push({ id: rafId, cb });
      return rafId;
    });
    window.cancelAnimationFrame = jest.fn();

    window.matchMedia = jest.fn((q) => ({
      matches: q.includes('max-width: 1023px'),
    }));

    let ioCallback;
    const ioDisconnect = jest.fn();
    window.IntersectionObserver = jest.fn((cb) => {
      ioCallback = cb;
      return { observe: jest.fn(), disconnect: ioDisconnect };
    });

    const { wrap } = setupDomTable();
    let nowVal = 1000;
    jest.spyOn(performance, 'now').mockImplementation(() => nowVal);

    const { unmount } = render(
      <MemoryRouter initialEntries={['/courses']}>
        <MobileTableScrollHint />
      </MemoryRouter>
    );

    expect(wrap.getAttribute('data-dls-can-scroll-right')).toBe('true');

    ioCallback([{ isIntersecting: true, intersectionRatio: 0.5 }]);
    expect(ioDisconnect).toHaveBeenCalled();
    expect(document.querySelector('.dls-mobile-table-hint-pill')?.textContent).toContain('Geser tabel');

    const flushRafAt = (ts) => {
      nowVal = ts;
      const batch = rafQueue.splice(0, rafQueue.length);
      batch.forEach((item) => item.cb(ts));
    };

    flushRafAt(1050); // startWait
    flushRafAt(1350); // forward phase
    expect(wrap.scrollLeft).toBeGreaterThan(0);
    flushRafAt(1700); // pause phase
    flushRafAt(1950); // reverse phase
    flushRafAt(2600); // finished
    expect(wrap.scrollLeft).toBe(0);

    fireEvent.scroll(wrap);
    act(() => {
      jest.advanceTimersByTime(2200);
    });
    expect(document.querySelector('.dls-mobile-table-hint-pill')).toBeNull();
    unmount();
  });

  // Verifies cancels nudge on touchstart and skips.
  test('cancels nudge on touchstart and skips', () => {
    window.requestAnimationFrame = jest.fn(() => 99);
    window.cancelAnimationFrame = jest.fn();
    window.matchMedia = jest.fn((q) => ({
      matches: q.includes('max-width: 1023px') || q.includes('prefers-reduced-motion'),
    }));
    delete window.IntersectionObserver;

    // Skipped tables: colspan empty row and skeleton row
    setupDomTable({ bodyHtml: '<tbody><tr><td colspan="2">Kosong</td></tr></tbody>' });
    setupDomTable({ bodyHtml: '<tbody><tr><td><div class="dls-skel-box"></div></td></tr></tbody>' });
    const { wrap: reducedWrap } = setupDomTable();

    render(
      <MemoryRouter initialEntries={['/grades']}>
        <MobileTableScrollHint />
      </MemoryRouter>
    );
    expect(reducedWrap.dataset.dlsTableNudged).toBe('1');

    // Now test touchstart interruption when reduced-motion is false
    window.sessionStorage.clear();
    window.matchMedia = jest.fn((q) => ({ matches: q.includes('max-width: 1023px') }));
    const { wrap: interactiveWrap } = setupDomTable({ scrollLeft: 0 });
    act(() => {
      window.dispatchEvent(new Event('resize'));
      jest.advanceTimersByTime(120);
    });
    fireEvent.touchStart(interactiveWrap);
    expect(window.cancelAnimationFrame).toHaveBeenCalled();
  });
});
