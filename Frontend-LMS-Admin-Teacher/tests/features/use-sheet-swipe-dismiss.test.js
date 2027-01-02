import { act, renderHook } from '@testing-library/react';
import useSheetSwipeDismiss from '../../src/hooks/useSheetSwipeDismiss';

function firePointer(target, type, init = {}) {
  const evt = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(evt, {
    pointerId: { value: init.pointerId ?? 1 },
    pointerType: { value: init.pointerType ?? 'touch' },
    button: { value: init.button ?? 0 },
    clientX: { value: init.clientX ?? 0 },
    clientY: { value: init.clientY ?? 0 },
  });
  target.dispatchEvent(evt);
  return evt;
}

describe('useSheetSwipeDismiss', () => {
  let panel;
  let backdrop;
  let handle;
  let header;
  let button;
  let scroller;
  let now;

  beforeEach(() => {
    jest.useFakeTimers();
    now = 1000;
    jest.spyOn(performance, 'now').mockImplementation(() => now);

    panel = document.createElement('div');
    panel.getBoundingClientRect = () => ({ height: 500, width: 390, top: 0, left: 0, right: 390, bottom: 500 });

    handle = document.createElement('div');
    handle.dataset.sheetHandle = 'true';

    header = document.createElement('div');
    header.dataset.sheetHeader = 'true';

    button = document.createElement('button');
    button.textContent = 'Close';
    header.appendChild(button);

    scroller = document.createElement('div');
    Object.defineProperty(scroller, 'scrollHeight', { value: 600, configurable: true });
    Object.defineProperty(scroller, 'clientHeight', { value: 200, configurable: true });
    Object.defineProperty(scroller, 'scrollTop', { value: 0, writable: true, configurable: true });
    scroller.style.overflowY = 'auto';

    panel.appendChild(handle);
    panel.appendChild(header);
    panel.appendChild(scroller);

    backdrop = document.createElement('div');
    document.body.appendChild(backdrop);
    document.body.appendChild(panel);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  test('dismisses after dragging handle past distance threshold', () => {
    const onClose = jest.fn();
    const panelRef = { current: panel };
    const backdropRef = { current: backdrop };

    renderHook(() => useSheetSwipeDismiss({ enabled: true, panelRef, backdropRef, onClose }));

    firePointer(handle, 'pointerdown', { clientX: 100, clientY: 100, pointerType: 'mouse' });
    now += 20;
    firePointer(window, 'pointermove', { clientX: 100, clientY: 260, pointerType: 'mouse' });

    expect(panel.style.transform).toBe('translate3d(0, 160px, 0)');
    expect(Number(backdrop.style.opacity)).toBeLessThan(1);

    firePointer(window, 'pointerup', { clientX: 100, clientY: 260, pointerType: 'mouse' });
    expect(panel.style.transform).toBe('translate3d(0, 100%, 0)');
    expect(backdrop.style.opacity).toBe('0');

    jest.advanceTimersByTime(220);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('snaps back when drag is below threshold and supports upward resistance on handle', () => {
    const onClose = jest.fn();
    const panelRef = { current: panel };
    const backdropRef = { current: backdrop };

    renderHook(() => useSheetSwipeDismiss({ enabled: true, panelRef, backdropRef, onClose }));

    firePointer(handle, 'pointerdown', { clientX: 50, clientY: 200, pointerType: 'touch' });
    now += 100;
    firePointer(handle, 'pointermove', { clientX: 50, clientY: 150, pointerType: 'touch' });
    expect(panel.style.transform).toBe('translate3d(0, -9px, 0)');

    firePointer(window, 'pointerup', { clientX: 50, clientY: 150, pointerType: 'touch' });
    expect(panel.style.transform).toBe('translate3d(0, 0, 0)');
    expect(onClose).not.toHaveBeenCalled();

    jest.advanceTimersByTime(300);
    expect(panel.style.transform).toBe('');

    // Upward drag on non-handle header cancels cleanly.
    firePointer(header, 'pointerdown', { clientX: 50, clientY: 200, pointerType: 'touch' });
    firePointer(header, 'pointermove', { clientX: 50, clientY: 150, pointerType: 'touch' });
    expect(panel.style.willChange).toBe('');
  });

  test('dismisses on fast downward flick and cancels horizontal drags', () => {
    const onClose = jest.fn();
    const panelRef = { current: panel };
    const backdropRef = { current: backdrop };

    renderHook(() => useSheetSwipeDismiss({ enabled: true, panelRef, backdropRef, onClose }));

    // Horizontal swipe cancels drag immediately.
    firePointer(header, 'pointerdown', { clientX: 100, clientY: 100, pointerType: 'touch' });
    firePointer(window, 'pointermove', { clientX: 140, clientY: 105, pointerType: 'touch' });
    expect(panel.style.willChange).toBe('');

    // Interactive button inside header does not start drag.
    firePointer(button, 'pointerdown', { clientX: 100, clientY: 100, pointerType: 'mouse' });
    firePointer(window, 'pointermove', { clientX: 100, clientY: 260, pointerType: 'mouse' });
    expect(panel.style.transform).toBe('');

    // Fast flick > 40px dismisses even below 110px distance threshold.
    firePointer(scroller, 'pointerdown', { clientX: 100, clientY: 100, pointerType: 'touch' });
    now += 30;
    firePointer(window, 'pointermove', { clientX: 100, clientY: 160, pointerType: 'touch' });
    firePointer(window, 'pointerup', { clientX: 100, clientY: 160, pointerType: 'touch' });

    jest.advanceTimersByTime(220);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('respects scrollTop, pointerType, and disabled state', () => {
    const onClose = jest.fn();
    const panelRef = { current: panel };
    const backdropRef = { current: backdrop };

    const { result, rerender } = renderHook(
      ({ enabled }) => useSheetSwipeDismiss({ enabled, panelRef, backdropRef, onClose }),
      { initialProps: { enabled: true } }
    );

    // Mouse drag on body (non-handle/non-header) is ignored.
    firePointer(scroller, 'pointerdown', { clientX: 10, clientY: 100, pointerType: 'mouse' });
    firePointer(window, 'pointermove', { clientX: 10, clientY: 260, pointerType: 'mouse' });
    expect(panel.style.transform).toBe('');

    // Touch drag while nested scroller is scrolled down is ignored.
    scroller.scrollTop = 50;
    firePointer(scroller, 'pointerdown', { clientX: 10, clientY: 100, pointerType: 'touch' });
    firePointer(window, 'pointermove', { clientX: 10, clientY: 260, pointerType: 'touch' });
    expect(panel.style.transform).toBe('');

    // Non-zero mouse button on header is ignored.
    firePointer(header, 'pointerdown', { clientX: 10, clientY: 100, pointerType: 'mouse', button: 2 });
    firePointer(window, 'pointermove', { clientX: 10, clientY: 260, pointerType: 'mouse' });
    expect(panel.style.transform).toBe('');

    // Direct dismissAnimated works with missing panelRef too.
    rerender({ enabled: false });
    act(() => {
      result.current.dismissAnimated();
    });
    jest.advanceTimersByTime(220);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
