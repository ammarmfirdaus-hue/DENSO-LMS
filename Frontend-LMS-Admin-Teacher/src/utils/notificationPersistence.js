const STORAGE_PREFIX = 'dls_notif_persist_v1:';
const LEGACY_DISMISS_PREFIX = 'dls_dismissed_popup_';
const CHANNEL_NAME = 'dls_notif_sync_v1';
const MAX_DISMISSED = 120;
const MAX_QUEUE = 15;
export const DEFAULT_NOTIF_TOAST_DURATION_MS = 7000;
export const DEFAULT_ACTIVITY_TOAST_DURATION_MS = 6000;

function getStorage() {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function resolveNotifUserScope(user) {
  const npk = String(user?.npk || user?.sub || '').trim();
  return npk || 'guest';
}

function emptyState() {
  return {
    activeModal: null,
    modalQueue: [],
    activeNotifToast: null,
    activeActivityToast: null,
    dismissedIds: [],
  };
}

function isValidNotification(item) {
  if (!item || typeof item !== 'object') return false;
  const id = item.notification_id;
  if (id === undefined || id === null || String(id).trim() === '') return false;
  return Boolean(item.title || item.message);
}

export function loadPersistedNotifState(userScope) {
  const store = getStorage();
  if (!store) return emptyState();
  const key = `${STORAGE_PREFIX}${userScope || 'guest'}`;
  try {
    const raw = store.getItem(key);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return emptyState();

    const now = Date.now();
    const dismissedSet = new Set(
      (Array.isArray(parsed.dismissedIds) ? parsed.dismissedIds : []).map((id) => String(id))
    );

    const isDismissedOrExpired = (entry) => {
      if (!entry || !isValidNotification(entry.notification)) return true;
      const idStr = String(entry.notification.notification_id);
      if (dismissedSet.has(idStr)) return true;
      if (entry.expiresAt && Number(entry.expiresAt) <= now) return true;
      return false;
    };

    let activeModal = isDismissedOrExpired(parsed.activeModal) ? null : parsed.activeModal;
    const rawQueue = Array.isArray(parsed.modalQueue) ? parsed.modalQueue : [];
    const seenQueueIds = new Set(activeModal ? [String(activeModal.notification.notification_id)] : []);
    const modalQueue = [];

    for (const item of rawQueue) {
      if (!isValidNotification(item)) continue;
      const idStr = String(item.notification_id);
      if (dismissedSet.has(idStr) || seenQueueIds.has(idStr)) continue;
      seenQueueIds.add(idStr);
      modalQueue.push(item);
      if (modalQueue.length >= MAX_QUEUE) break;
    }

    if (!activeModal && modalQueue.length > 0) {
      const next = modalQueue.shift();
      activeModal = { notification: next, openedAt: now, expiresAt: null };
    }

    let activeNotifToast = parsed.activeNotifToast;
    if (
      !activeNotifToast
      || !isValidNotification(activeNotifToast.notification)
      || (activeNotifToast.expiresAt && Number(activeNotifToast.expiresAt) <= now)
      || dismissedSet.has(String(activeNotifToast.notification.notification_id))
      || (activeModal && String(activeModal.notification.notification_id) === String(activeNotifToast.notification.notification_id))
    ) {
      activeNotifToast = null;
    }

    let activeActivityToast = parsed.activeActivityToast;
    if (
      !activeActivityToast
      || !activeActivityToast.activity
      || (activeActivityToast.expiresAt && Number(activeActivityToast.expiresAt) <= now)
    ) {
      activeActivityToast = null;
    }

    return {
      activeModal,
      modalQueue,
      activeNotifToast,
      activeActivityToast,
      dismissedIds: Array.from(dismissedSet).slice(-MAX_DISMISSED),
    };
  } catch {
    return emptyState();
  }
}

export function savePersistedNotifState(userScope, state) {
  const store = getStorage();
  if (!store) return;
  const key = `${STORAGE_PREFIX}${userScope || 'guest'}`;
  try {
    const safeState = {
      activeModal: state.activeModal || null,
      modalQueue: Array.isArray(state.modalQueue) ? state.modalQueue.slice(0, MAX_QUEUE) : [],
      activeNotifToast: state.activeNotifToast || null,
      activeActivityToast: state.activeActivityToast || null,
      dismissedIds: Array.isArray(state.dismissedIds) ? state.dismissedIds.slice(-MAX_DISMISSED) : [],
    };
    store.setItem(key, JSON.stringify(safeState));
  } catch {
    /* ignore storage quota errors */
  }
}

export function broadcastNotifSync(payload) {
  try {
    if (typeof window !== 'undefined' && typeof window.BroadcastChannel === 'function') {
      const ch = new window.BroadcastChannel(CHANNEL_NAME);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    /* ignore */
  }
}

export function subscribeNotifSync(userScope, onEvent) {
  if (typeof window === 'undefined' || typeof window.BroadcastChannel !== 'function') {
    return () => {};
  }
  let ch;
  try {
    ch = new window.BroadcastChannel(CHANNEL_NAME);
    ch.onmessage = (evt) => {
      const data = evt?.data;
      if (!data || data.userScope !== (userScope || 'guest')) return;
      onEvent?.(data);
    };
  } catch {
    return () => {};
  }
  return () => {
    try {
      ch.close();
    } catch {
      /* ignore */
    }
  };
}

export function hasDismissedPopup(userScope, notificationId) {
  if (notificationId === undefined || notificationId === null) return false;
  const idStr = String(notificationId);
  const store = getStorage();
  try {
    if (store?.getItem(`${LEGACY_DISMISS_PREFIX}${idStr}`)) return true;
  } catch {
    /* ignore */
  }
  const state = loadPersistedNotifState(userScope);
  return state.dismissedIds.includes(idStr);
}

/**
 * Enqueues a popup notification if valid, unread, not previously dismissed,
 * and not already active or queued. Never clobbers an open modal or creates duplicates.
 */
export function enqueuePopupNotification(userScope, notification, durationMs = null) {
  if (!isValidNotification(notification)) return loadPersistedNotifState(userScope);
  const idStr = String(notification.notification_id);
  const state = loadPersistedNotifState(userScope);

  if (notification.is_read || hasDismissedPopup(userScope, idStr)) {
    return state;
  }
  if (state.activeModal && String(state.activeModal.notification.notification_id) === idStr) {
    return state;
  }
  if (state.modalQueue.some((q) => String(q.notification_id) === idStr)) {
    return state;
  }

  const now = Date.now();
  const resolvedDuration = Number(durationMs) > 0 ? Number(durationMs) : null;
  if (!state.activeModal) {
    state.activeModal = {
      notification,
      openedAt: now,
      expiresAt: resolvedDuration ? now + resolvedDuration : null,
    };
  } else if (state.modalQueue.length < MAX_QUEUE) {
    state.modalQueue.push(notification);
  }

  // Never show a duplicate toast for the exact same notification already open/queued as modal.
  if (state.activeNotifToast && String(state.activeNotifToast.notification.notification_id) === idStr) {
    state.activeNotifToast = null;
  }

  savePersistedNotifState(userScope, state);
  return state;
}

export function dismissPopupNotification(userScope, notificationId, shouldBroadcast = true) {
  const state = loadPersistedNotifState(userScope);
  const store = getStorage();
  const targetId = notificationId !== undefined && notificationId !== null
    ? String(notificationId)
    : (state.activeModal ? String(state.activeModal.notification.notification_id) : null);

  if (targetId) {
    if (!state.dismissedIds.includes(targetId)) {
      state.dismissedIds.push(targetId);
      if (state.dismissedIds.length > MAX_DISMISSED) {
        state.dismissedIds = state.dismissedIds.slice(-MAX_DISMISSED);
      }
    }
    try {
      store?.setItem(`${LEGACY_DISMISS_PREFIX}${targetId}`, '1');
    } catch {
      /* ignore */
    }
    state.modalQueue = state.modalQueue.filter((q) => String(q.notification_id) !== targetId);
    if (state.activeNotifToast && String(state.activeNotifToast.notification.notification_id) === targetId) {
      state.activeNotifToast = null;
    }
  }

  if (!targetId || (state.activeModal && String(state.activeModal.notification.notification_id) === targetId)) {
    const nextItem = state.modalQueue.shift() || null;
    state.activeModal = nextItem ? { notification: nextItem, openedAt: Date.now(), expiresAt: null } : null;
  }

  savePersistedNotifState(userScope, state);
  if (shouldBroadcast && targetId) {
    broadcastNotifSync({ type: 'dismiss_popup', userScope: userScope || 'guest', notificationId: targetId });
  }
  return state;
}

export function upsertPersistedNotifToast(userScope, notification, durationMs = DEFAULT_NOTIF_TOAST_DURATION_MS) {
  if (!isValidNotification(notification)) return loadPersistedNotifState(userScope);
  const state = loadPersistedNotifState(userScope);
  const idStr = String(notification.notification_id);

  if (state.dismissedIds.includes(idStr)) return state;
  if (state.activeModal && String(state.activeModal.notification.notification_id) === idStr) return state;

  const prev = state.activeNotifToast;
  if (prev && String(prev.notification.notification_id) === idStr) {
    // Dedup exact same notification ID: keep existing toast without doubling counter.
    return state;
  }

  state.activeNotifToast = {
    notification,
    count: prev ? Number(prev.count || 1) + 1 : 1,
    wide: Boolean(prev?.wide),
    expiresAt: Date.now() + durationMs,
  };
  savePersistedNotifState(userScope, state);
  return state;
}

export function dismissPersistedNotifToast(userScope) {
  const state = loadPersistedNotifState(userScope);
  if (state.activeNotifToast?.notification?.notification_id != null) {
    const idStr = String(state.activeNotifToast.notification.notification_id);
    if (!state.dismissedIds.includes(idStr)) {
      state.dismissedIds.push(idStr);
    }
  }
  state.activeNotifToast = null;
  savePersistedNotifState(userScope, state);
  return state;
}

export function upsertPersistedActivityToast(userScope, activity, durationMs = DEFAULT_ACTIVITY_TOAST_DURATION_MS) {
  if (!activity || typeof activity !== 'object') return loadPersistedNotifState(userScope);
  const state = loadPersistedNotifState(userScope);
  const prev = state.activeActivityToast;
  const actKey = activity.activity_id ?? activity.id ?? null;
  if (prev && actKey !== null && String(prev.activity?.activity_id ?? prev.activity?.id ?? '') === String(actKey)) {
    return state;
  }
  state.activeActivityToast = {
    activity,
    count: prev ? Number(prev.count || 1) + 1 : 1,
    wide: Boolean(prev?.wide),
    expiresAt: Date.now() + durationMs,
  };
  savePersistedNotifState(userScope, state);
  return state;
}

export function dismissPersistedActivityToast(userScope) {
  const state = loadPersistedNotifState(userScope);
  state.activeActivityToast = null;
  savePersistedNotifState(userScope, state);
  return state;
}

