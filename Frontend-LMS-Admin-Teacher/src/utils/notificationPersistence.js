const STORAGE_PREFIX = 'dls_notif_persist_v1:';
const PERMANENT_SHOWN_PREFIX = 'dls_notif_shown_v1:';
const LEGACY_DISMISS_PREFIX = 'dls_dismissed_popup_';
const CHANNEL_NAME = 'dls_notif_sync_v1';
const MAX_DISMISSED = 120;
const MAX_QUEUE = 15;
export const DEFAULT_NOTIF_TOAST_DURATION_MS = 5000;
export const DEFAULT_ACTIVITY_TOAST_DURATION_MS = 5000;
export const DEFAULT_POPUP_MODAL_DURATION_MS = 5000;

function getStorage() {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function getPermanentStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readPermanentShownSet(userScope) {
  const store = getPermanentStorage();
  if (!store) return new Set();
  try {
    const raw = store.getItem(`${PERMANENT_SHOWN_PREFIX}${userScope || 'guest'}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function recordPermanentShownId(userScope, idStr) {
  const store = getPermanentStorage();
  if (!store || !idStr) return;
  try {
    const next = readPermanentShownSet(userScope);
    next.add(String(idStr));
    store.setItem(`${PERMANENT_SHOWN_PREFIX}${userScope || 'guest'}`, JSON.stringify(Array.from(next).slice(-MAX_DISMISSED * 2)));
  } catch {
    /* ignore storage quota errors */
  }
}

function recordExpiredNotificationId(userScope, entry, dismissedSet, now) {
  const id = entry?.notification?.notification_id;
  if (id == null) return;
  if (entry.expiresAt && Number(entry.expiresAt) <= now) {
    const idStr = String(id);
    dismissedSet.add(idStr);
    recordPermanentShownId(userScope, idStr);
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

function isModalEntryExpiredOrDismissed(entry, dismissedSet, now) {
  if (!entry || !isValidNotification(entry.notification)) return true;
  const idStr = String(entry.notification.notification_id);
  if (dismissedSet.has(idStr)) return true;
  return Boolean(entry.expiresAt && Number(entry.expiresAt) <= now);
}

function sanitizeModalQueue(rawQueue, dismissedSet, seenQueueIds) {
  const modalQueue = [];
  for (const item of rawQueue) {
    if (!isValidNotification(item)) continue;
    const idStr = String(item.notification_id);
    if (dismissedSet.has(idStr) || seenQueueIds.has(idStr)) continue;
    seenQueueIds.add(idStr);
    modalQueue.push(item);
    if (modalQueue.length >= MAX_QUEUE) break;
  }
  return modalQueue;
}

function resolvePersistedNotifToast(toast, dismissedSet, activeModal, now) {
  if (!toast || !isValidNotification(toast.notification)) return null;
  if (toast.expiresAt && Number(toast.expiresAt) <= now) return null;
  const idStr = String(toast.notification.notification_id);
  if (dismissedSet.has(idStr)) return null;
  if (activeModal && String(activeModal.notification.notification_id) === idStr) return null;
  return toast;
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
      (Array.isArray(parsed.dismissedIds) ? parsed.dismissedIds : []).map(String)
    );
    recordExpiredNotificationId(userScope, parsed.activeModal, dismissedSet, now);
    recordExpiredNotificationId(userScope, parsed.activeNotifToast, dismissedSet, now);

    let activeModal = isModalEntryExpiredOrDismissed(parsed.activeModal, dismissedSet, now)
      ? null
      : parsed.activeModal;
    const rawQueue = Array.isArray(parsed.modalQueue) ? parsed.modalQueue : [];
    const seenQueueIds = new Set(activeModal ? [String(activeModal.notification.notification_id)] : []);
    const modalQueue = sanitizeModalQueue(rawQueue, dismissedSet, seenQueueIds);

    if (!activeModal && modalQueue.length > 0) {
      const next = modalQueue.shift();
      activeModal = { notification: next, openedAt: now, expiresAt: now + DEFAULT_POPUP_MODAL_DURATION_MS };
    }

    const activeNotifToast = resolvePersistedNotifToast(parsed.activeNotifToast, dismissedSet, activeModal, now);
    const rawActivity = parsed.activeActivityToast;
    const activityExpired = rawActivity?.expiresAt && Number(rawActivity.expiresAt) <= now;
    const activeActivityToast = rawActivity?.activity && !activityExpired ? rawActivity : null;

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
  if (readPermanentShownSet(userScope).has(idStr)) return true;
  const store = getStorage();
  try {
    if (store?.getItem(`${LEGACY_DISMISS_PREFIX}${idStr}`)) return true;
  } catch {
    /* ignore */
  }
  const state = loadPersistedNotifState(userScope);
  return state.dismissedIds.includes(idStr);
}

function shouldSkipPopupEnqueue(userScope, state, notification) {
  if (notification.is_read || hasDismissedPopup(userScope, String(notification.notification_id))) {
    return true;
  }
  const idStr = String(notification.notification_id);
  if (state.activeModal && String(state.activeModal.notification.notification_id) === idStr) {
    return true;
  }
  return state.modalQueue.some((q) => String(q.notification_id) === idStr);
}

function enqueueNotificationIntoModal(state, notification, idStr, durationMs) {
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
  if (state.activeNotifToast && String(state.activeNotifToast.notification.notification_id) === idStr) {
    state.activeNotifToast = null;
  }
}

/**
 * Enqueues a popup notification if valid, unread, not previously dismissed,
 * and not already active or queued. Never clobbers an open modal or creates duplicates.
 */
export function enqueuePopupNotification(userScope, notification, durationMs = DEFAULT_POPUP_MODAL_DURATION_MS) {
  if (!isValidNotification(notification)) return loadPersistedNotifState(userScope);
  const idStr = String(notification.notification_id);
  const state = loadPersistedNotifState(userScope);
  if (shouldSkipPopupEnqueue(userScope, state, notification)) {
    return state;
  }

  recordPermanentShownId(userScope, idStr);
  enqueueNotificationIntoModal(state, notification, idStr, durationMs);
  savePersistedNotifState(userScope, state);
  return state;
}

function recordDismissedNotification(userScope, state, store, targetId) {
  if (!state.dismissedIds.includes(targetId)) {
    state.dismissedIds.push(targetId);
    if (state.dismissedIds.length > MAX_DISMISSED) {
      state.dismissedIds = state.dismissedIds.slice(-MAX_DISMISSED);
    }
  }
  recordPermanentShownId(userScope, targetId);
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

export function dismissPopupNotification(userScope, notificationId, shouldBroadcast = true) {
  const state = loadPersistedNotifState(userScope);
  const store = getStorage();
  let targetId = null;
  if (notificationId !== undefined && notificationId !== null) {
    targetId = String(notificationId);
  } else if (state.activeModal) {
    targetId = String(state.activeModal.notification.notification_id);
  }

  if (targetId) {
    recordDismissedNotification(userScope, state, store, targetId);
  }

  if (!targetId || (state.activeModal && String(state.activeModal.notification.notification_id) === targetId)) {
    const nextItem = state.modalQueue.shift() || null;
    state.activeModal = nextItem
      ? { notification: nextItem, openedAt: Date.now(), expiresAt: Date.now() + DEFAULT_POPUP_MODAL_DURATION_MS }
      : null;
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

  if (hasDismissedPopup(userScope, idStr)) return state;
  if (state.activeModal && String(state.activeModal.notification.notification_id) === idStr) return state;

  const prev = state.activeNotifToast;
  if (prev && String(prev.notification.notification_id) === idStr) {
    // Dedup exact same notification ID: keep existing toast without doubling counter.
    return state;
  }

  recordPermanentShownId(userScope, idStr);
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
    recordPermanentShownId(userScope, idStr);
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

