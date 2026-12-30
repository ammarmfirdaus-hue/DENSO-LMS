const listeners = new Set();
const activeTasks = new Map();
let nextTaskId = 1;

let batchTotal = 0;
let completedCount = 0;
let progress = 0;
let visible = false;
let completing = false;
let ewmaLatencyMs = 450;
let latencySeeded = false;

let rafId = null;
let showTimer = null;
let hideTimer = null;
let graceToken = null;
let graceTimer = null;

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function seedLatencyFromBrowser() {
  if (latencySeeded || typeof window === 'undefined') return;
  latencySeeded = true;
  try {
    const nav = window.performance?.getEntriesByType?.('navigation')?.[0];
    const navDuration = nav ? Number(nav.responseEnd) - Number(nav.startTime) : 0;
    if (Number.isFinite(navDuration) && navDuration > 50 && navDuration < 8000) {
      ewmaLatencyMs = Math.max(180, Math.min(3500, navDuration));
    }
    const rtt = Number(window.navigator?.connection?.rtt || 0);
    if (Number.isFinite(rtt) && rtt > 0) {
      ewmaLatencyMs = Math.max(ewmaLatencyMs, Math.min(4000, rtt * 2.5));
    }
  } catch {
    // Keep default latency estimate when browser timing APIs are unavailable.
  }
}

function emit() {
  const snapshot = { visible, progress, completing };
  for (const listener of listeners) listener(snapshot);
}

function stopRaf() {
  if (rafId !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(rafId);
  }
  rafId = null;
}

function clearTimers() {
  if (showTimer) {
    window.clearTimeout(showTimer);
    showTimer = null;
  }
  if (hideTimer) {
    window.clearTimeout(hideTimer);
    hideTimer = null;
  }
  if (graceTimer) {
    window.clearTimeout(graceTimer);
    graceTimer = null;
  }
  graceToken = null;
  stopRaf();
}

// Compute real progress from completed/total tasks plus EWMA-paced asymptotic curve for in-flight tasks.
function computeTargetProgress(now) {
  let measuredTotal = 0;
  let inFlightSum = 0;
  const expectedMs = Math.max(160, Math.min(10000, ewmaLatencyMs));

  for (const task of activeTasks.values()) {
    if (!task.countsInBatch) continue;
    measuredTotal += 1;
    const elapsed = Math.max(0, now - task.startedAt);
    const frac = 1 - Math.exp(-elapsed / expectedMs);
    inFlightSum += Math.min(0.92, frac);
  }

  const total = Math.max(batchTotal, completedCount + measuredTotal);
  if (total <= 0) {
    // Pure grace transition with no real fetch yet: stay subtle near the start edge.
    return Math.max(4, Math.min(16, progress || 6));
  }
  const ratio = (completedCount + inFlightSum) / total;
  return Math.max(4, Math.min(94, ratio * 100));
}

function scheduleFrame() {
  if (rafId !== null || typeof window === 'undefined') return;
  if (!visible || completing || activeTasks.size === 0) return;

  rafId = window.requestAnimationFrame(() => {
    rafId = null;
    if (!visible || completing || activeTasks.size === 0) return;
    const target = computeTargetProgress(nowMs());
    if (target > progress) {
      // Smoothly glide toward the target so completion jumps feel like a real browser bar.
      const delta = target - progress;
      progress = Math.min(94, progress + Math.max(delta * 0.18, 0.08));
      emit();
    }
    scheduleFrame();
  });
}

function revealBar() {
  if (activeTasks.size === 0) return;
  if (hideTimer) {
    window.clearTimeout(hideTimer);
    hideTimer = null;
  }
  if (!visible) {
    visible = true;
    progress = Math.max(progress, computeTargetProgress(nowMs()), 5);
  }
  emit();
  scheduleFrame();
}

function recordLatencySample(elapsedMs) {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 20 || elapsedMs > 15000) return;
  // Blend recent measured RTT smoothly so slow networks pace slower and fast networks snap quickly.
  ewmaLatencyMs = Math.max(120, Math.min(10000, ewmaLatencyMs * 0.65 + elapsedMs * 0.35));
}

export const topProgress = {
  subscribe(listener) {
    listeners.add(listener);
    listener({ visible, progress, completing });
    return () => listeners.delete(listener);
  },

  start({ immediate = false, measureLatency = true, countsInBatch = true } = {}) {
    if (typeof window === 'undefined') return null;
    seedLatencyFromBrowser();

    const id = nextTaskId++;
    const startedAt = nowMs();
    activeTasks.set(id, { startedAt, measureLatency, countsInBatch });

    if (completing || activeTasks.size === 1) {
      batchTotal = countsInBatch ? 1 : 0;
      completedCount = 0;
      completing = false;
      progress = visible ? Math.max(progress, 4) : 4;
    } else if (countsInBatch) {
      batchTotal += 1;
    }

    if (hideTimer) {
      window.clearTimeout(hideTimer);
      hideTimer = null;
    }

    if (immediate) {
      if (showTimer) {
        window.clearTimeout(showTimer);
        showTimer = null;
      }
      revealBar();
    } else if (!visible && !showTimer) {
      showTimer = window.setTimeout(() => {
        showTimer = null;
        revealBar();
      }, 70);
    } else if (visible) {
      scheduleFrame();
    }
    return id;
  },

  done(token = null) {
    if (typeof window === 'undefined') return;
    let task = null;
    if (token !== null && activeTasks.has(token)) {
      task = activeTasks.get(token);
      activeTasks.delete(token);
    } else if (activeTasks.size > 0) {
      const firstKey = activeTasks.keys().next().value;
      task = activeTasks.get(firstKey);
      activeTasks.delete(firstKey);
    } else {
      return;
    }

    if (task?.measureLatency) {
      recordLatencySample(nowMs() - task.startedAt);
    }
    if (task?.countsInBatch) {
      completedCount += 1;
    }

    if (activeTasks.size > 0) {
      if (visible) scheduleFrame();
      return;
    }

    if (showTimer) {
      window.clearTimeout(showTimer);
      showTimer = null;
    }
    stopRaf();

    if (!visible) {
      batchTotal = 0;
      completedCount = 0;
      progress = 0;
      completing = false;
      return;
    }

    completing = true;
    progress = 100;
    emit();

    hideTimer = window.setTimeout(() => {
      hideTimer = null;
      if (activeTasks.size > 0) return;
      visible = false;
      completing = false;
      progress = 0;
      batchTotal = 0;
      completedCount = 0;
      emit();
    }, 190);
  },

  // Holds a short non-measured grace window so route transitions or sync reloads attach seamlessly to real fetches.
  beginTransition(graceMs = 120, { immediate = false } = {}) {
    if (typeof window === 'undefined') return;
    if (graceTimer) {
      window.clearTimeout(graceTimer);
      graceTimer = null;
    }
    if (graceToken !== null) {
      const prev = graceToken;
      graceToken = null;
      topProgress.done(prev);
    }
    const token = topProgress.start({ immediate, measureLatency: false, countsInBatch: false });
    graceToken = token;
    graceTimer = window.setTimeout(
      () => {
        graceTimer = null;
        if (graceToken === token) graceToken = null;
        topProgress.done(token);
      },
      Math.max(40, Number(graceMs) || 120)
    );
  },

  pulse(durationMs = 160) {
    topProgress.beginTransition(Math.min(Math.max(60, Number(durationMs) || 160), 220), { immediate: true });
  },

  reset() {
    if (typeof window === 'undefined') return;
    activeTasks.clear();
    batchTotal = 0;
    completedCount = 0;
    visible = false;
    completing = false;
    progress = 0;
    clearTimers();
    emit();
  },
};
