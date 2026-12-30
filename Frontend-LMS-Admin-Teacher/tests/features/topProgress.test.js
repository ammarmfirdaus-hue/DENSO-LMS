import { topProgress } from '../../src/utils/topProgress';

describe('topProgress controller', () => {
  let rafQueue = [];

  beforeEach(() => {
    jest.useFakeTimers();
    rafQueue = [];
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
      rafQueue = [];
    });
    topProgress.reset();
  });

  afterEach(() => {
    topProgress.reset();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  test('shows after debounce, completes at 100%, and fades out', () => {
    const snapshots = [];
    const unsubscribe = topProgress.subscribe((s) => snapshots.push(s));

    const token = topProgress.start();
    expect(snapshots.at(-1).visible).toBe(false);

    jest.advanceTimersByTime(80);
    expect(snapshots.at(-1).visible).toBe(true);
    expect(snapshots.at(-1).progress).toBeGreaterThanOrEqual(4);

    // Run a couple animation frames to advance progress smoothly.
    const cb = rafQueue.shift();
    if (cb) cb();

    topProgress.done(token);
    expect(snapshots.at(-1).progress).toBe(100);
    expect(snapshots.at(-1).completing).toBe(true);

    jest.advanceTimersByTime(220);
    expect(snapshots.at(-1).visible).toBe(false);
    expect(snapshots.at(-1).progress).toBe(0);

    unsubscribe();
  });

  test('supports immediate start, overlapping tasks, and fast completion without flash', () => {
    const snapshots = [];
    const unsubscribe = topProgress.subscribe((s) => snapshots.push(s));

    // Fast request that finishes before debounce never flashes visible.
    const fast = topProgress.start();
    topProgress.done(fast);
    expect(snapshots.at(-1).visible).toBe(false);

    // Overlapping immediate tasks stay visible until both finish.
    const t1 = topProgress.start({ immediate: true });
    const t2 = topProgress.start({ immediate: true });
    expect(snapshots.at(-1).visible).toBe(true);

    topProgress.done(t1);
    expect(snapshots.at(-1).completing).toBe(false);

    // Unknown token safely drains the remaining task.
    topProgress.done(null);
    expect(snapshots.at(-1).completing).toBe(true);
    expect(snapshots.at(-1).progress).toBe(100);

    // Safe no-op when no tasks remain.
    topProgress.done(t2);
    unsubscribe();
  });

  test('supports beginTransition grace window and pulse helper', () => {
    const snapshots = [];
    const unsubscribe = topProgress.subscribe((s) => snapshots.push(s));

    topProgress.beginTransition(120, { immediate: true });
    expect(snapshots.at(-1).visible).toBe(true);

    // Calling beginTransition again replaces the previous grace timer cleanly.
    topProgress.beginTransition(100, { immediate: false });
    jest.advanceTimersByTime(150);
    expect(snapshots.at(-1).completing).toBe(true);

    topProgress.pulse(120);
    expect(snapshots.at(-1).visible).toBe(true);

    jest.advanceTimersByTime(400);
    expect(snapshots.at(-1).visible).toBe(false);
    unsubscribe();
  });
});
