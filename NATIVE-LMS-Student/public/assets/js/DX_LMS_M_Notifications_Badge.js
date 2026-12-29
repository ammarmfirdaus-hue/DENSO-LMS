// Global notification badge updater with persistent cross-page modals, expiring toasts, dedup, and SSE stream.
(() => {
  'use strict';
  const badges = Array.from(document.querySelectorAll('[data-notification-count]'));
  const apiBase = String(document.querySelector('meta[name="dls-api-base"]')?.content || '').replace(/\/$/, '');
  if (!badges.length || !apiBase) return;

  const STATE_STORAGE_KEY = 'dls_student_notif_state_v1';
  const SHOWN_STORAGE_KEY = 'dls_student_notif_shown_v1';
  const CHANNEL_NAME = 'dls_student_notif_sync_v1';
  const NOTIFICATION_DURATION_MS = 5000;
  const MAX_DISMISSED = 120;
  const MAX_QUEUE = 15;

  let latestNotificationId = null;
  let toastElement = null;
  let toastCount = 0;
  let toastExpanded = false;
  let toastTimer = null;
  let modalElement = null;
  let modalTimer = null;
  let savedBodyOverflow = null;
  let syncChannel = null;

  const ATTR_ARIA_LABEL = 'aria-label';
  const ATTR_NO_I18N = 'data-no-i18n';
  const CATEGORY_ICON_MAP = {
    course: 'school',
    assessment: 'assignment',
    forum: 'forum',
    system: 'settings'
  };
  const CATEGORY_EN_MAP = {
    announcement: 'Announcement',
    course: 'Course',
    assessment: 'Assessment',
    forum: 'Forum',
    system: 'System'
  };
  const CATEGORY_ID_MAP = {
    announcement: 'Pengumuman',
    course: 'Course',
    assessment: 'Assessment',
    forum: 'Forum',
    system: 'Sistem'
  };

  function isEnLocale() {
    return window.DLS_I18N?.locale === 'en';
  }

  function isValidNotification(item) {
    if (!item || typeof item !== 'object') return false;
    const id = item.notification_id;
    if (id === undefined || id === null || String(id).trim() === '') return false;
    return Boolean(item.title || item.message);
  }

  function emptyState() {
    return { activeModal: null, modalQueue: [], activeToast: null, dismissedIds: [] };
  }

  function buildDismissedSet(rawDismissed) {
    return new Set(Array.isArray(rawDismissed) ? rawDismissed.map(String) : []);
  }

  function loadShownIds() {
    try {
      const raw = localStorage.getItem(SHOWN_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
    } catch {
      return new Set();
    }
  }

  function hasBeenShown(idStr) {
    return loadShownIds().has(String(idStr));
  }

  function markAsShown(idStr) {
    if (!idStr) return;
    try {
      const next = loadShownIds();
      next.add(String(idStr));
      localStorage.setItem(SHOWN_STORAGE_KEY, JSON.stringify(Array.from(next).slice(-MAX_DISMISSED * 2)));
    } catch {
      /* ignore quota errors */
    }
  }

  function recordExpiredId(entry, dismissedSet, now) {
    const id = entry?.notification?.notification_id;
    if (id == null) return;
    const idStr = String(id);
    if (entry.expiresAt && Number(entry.expiresAt) <= now) {
      dismissedSet.add(idStr);
      markAsShown(idStr);
      try { sessionStorage.setItem(`dls_seen_modal_${idStr}`, '1'); } catch {}
    }
  }

  function isEntryDismissedOrExpired(entry, dismissedSet, now) {
    if (!entry || !isValidNotification(entry.notification)) return true;
    const idText = String(entry.notification.notification_id);
    const seenLocally = Boolean(sessionStorage.getItem(`dls_seen_modal_${idText}`));
    const expired = Boolean(entry.expiresAt && Number(entry.expiresAt) <= now);
    return dismissedSet.has(idText) || seenLocally || expired;
  }

  function sanitizeQueuedModals(rawQueue, activeId, dismissedSet) {
    const deduped = new Set(activeId ? [activeId] : []);
    const result = [];
    for (const candidate of (Array.isArray(rawQueue) ? rawQueue : [])) {
      if (!isValidNotification(candidate)) continue;
      const candidateId = String(candidate.notification_id);
      if (deduped.has(candidateId) || dismissedSet.has(candidateId) || sessionStorage.getItem(`dls_seen_modal_${candidateId}`) || hasBeenShown(candidateId)) continue;
      deduped.add(candidateId);
      result.push(candidate);
      if (result.length >= MAX_QUEUE) break;
    }
    return result;
  }

  function loadState() {
    try {
      const serialized = sessionStorage.getItem(STATE_STORAGE_KEY);
      const parsed = serialized ? JSON.parse(serialized) : null;
      if (!parsed || typeof parsed !== 'object') return emptyState();

      const currentEpoch = Date.now();
      const dismissedSet = buildDismissedSet(parsed.dismissedIds);
      recordExpiredId(parsed.activeModal, dismissedSet, currentEpoch);
      recordExpiredId(parsed.activeToast, dismissedSet, currentEpoch);
      let activeModal = isEntryDismissedOrExpired(parsed.activeModal, dismissedSet, currentEpoch) ? null : parsed.activeModal;
      const activeId = activeModal ? String(activeModal.notification.notification_id) : '';
      const modalQueue = sanitizeQueuedModals(parsed.modalQueue, activeId, dismissedSet);

      if (!activeModal && modalQueue.length > 0) {
        activeModal = { notification: modalQueue.shift(), openedAt: currentEpoch, expiresAt: currentEpoch + NOTIFICATION_DURATION_MS };
      }

      let activeToast = parsed.activeToast;
      const toastInvalid = !activeToast || isEntryDismissedOrExpired(activeToast, dismissedSet, currentEpoch);
      const matchesActiveModal = activeModal && activeToast?.notification?.notification_id === activeModal.notification.notification_id;
      if (toastInvalid || matchesActiveModal) activeToast = null;

      return {
        activeModal,
        modalQueue,
        activeToast,
        dismissedIds: Array.from(dismissedSet).slice(-MAX_DISMISSED),
      };
    } catch {
      return emptyState();
    }
  }

  function saveState(state) {
    try {
      sessionStorage.setItem(STATE_STORAGE_KEY, JSON.stringify({
        activeModal: state.activeModal || null,
        modalQueue: Array.isArray(state.modalQueue) ? state.modalQueue.slice(0, MAX_QUEUE) : [],
        activeToast: state.activeToast || null,
        dismissedIds: Array.isArray(state.dismissedIds) ? state.dismissedIds.slice(-MAX_DISMISSED) : [],
      }));
    } catch {
      /* ignore quota errors */
    }
  }

  function isAlreadyDismissed(state, idStr) {
    return state.dismissedIds.includes(idStr)
      || Boolean(sessionStorage.getItem(`dls_seen_modal_${idStr}`))
      || hasBeenShown(idStr);
  }

  function broadcastDismiss(idStr) {
    try {
      if (typeof window.BroadcastChannel === 'function') {
        const ch = new window.BroadcastChannel(CHANNEL_NAME);
        ch.postMessage({ type: 'dismiss_notif', id: idStr });
        ch.close();
      }
    } catch {
      /* ignore */
    }
  }

  function lockBodyScroll() {
    if (savedBodyOverflow === null) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
  }

  function unlockBodyScroll() {
    if (savedBodyOverflow !== null) {
      document.body.style.overflow = savedBodyOverflow;
      savedBodyOverflow = null;
    }
  }

  function isAllowedByPrefs(notification) {
    if (typeof window.dlsShouldShowNotification === 'function') {
      return window.dlsShouldShowNotification(notification);
    }
    return true;
  }

  function hasDisabledPref() {
    const p = window.DLS_NOTIF_PREFS;
    if (!p || typeof p !== 'object') return false;
    return Object.values(p).includes(false);
  }

  async function getLatestNotification() {
    const response = await window.dlsFetch(`${apiBase}/notifications?limit=1`, {
      credentials: 'include', headers: { Accept: 'application/json' }, cache: 'no-store'
    });
    if (!response.ok) return null;
    const result = await response.json();
    return result.notifications?.[0] || null;
  }

  function clearToastDom() {
    window.clearTimeout(toastTimer);
    toastElement?.remove();
    toastElement = null;
    toastCount = 0;
    toastExpanded = false;
  }

  function getToastResizeUi(isEn, expanded) {
    if (isEn) {
      return {
        ariaLabel: expanded ? 'Shrink notification' : 'Expand notification',
        title: expanded ? 'Shrink' : 'Expand',
        icon: expanded ? 'close_fullscreen' : 'open_in_full'
      };
    }
    return {
      ariaLabel: expanded ? 'Perkecil notifikasi' : 'Lebarkan notifikasi',
      title: expanded ? 'Perkecil' : 'Lebarkan',
      icon: expanded ? 'close_fullscreen' : 'open_in_full'
    };
  }

  function applyToastResizeButton(resize, isEn, expanded) {
    const ui = getToastResizeUi(isEn, expanded);
    resize.setAttribute(ATTR_ARIA_LABEL, ui.ariaLabel);
    resize.title = ui.title;
    resize.innerHTML = `<span class="material-symbols-outlined" aria-hidden="true">${ui.icon}</span>`;
  }

  function getToastHeadingLabel(isEn, count) {
    if (isEn) {
      return count > 1 ? `New notifications · ${count}` : 'New notification';
    }
    return count > 1 ? `Notifikasi baru · ${count}` : 'Notifikasi baru';
  }

  function buildToastElement(isEn) {
    const el = document.createElement('section');
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    const widthClass = toastExpanded ? 'sm:max-w-xl sm:!w-[36rem]' : 'sm:max-w-sm';
    el.className = `fixed left-3 right-3 sm:left-auto top-[max(4.5rem,calc(env(safe-area-inset-top)+3.75rem))] z-[9999] sm:w-[24rem] max-w-full ${widthClass} overflow-hidden rounded-xl border border-red-200 bg-white text-slate-900 shadow-xl sm:right-6 dark:border-red-900/50 dark:bg-[#1a1a1a] dark:text-[#ededed]`;

    const row = document.createElement('div');
    row.className = 'flex items-start gap-3 border-l-4 border-red-600 p-3 sm:p-4';
    const iconBox = document.createElement('span');
    iconBox.className = 'grid size-9 shrink-0 place-items-center rounded-lg bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-400';
    iconBox.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">notifications_active</span>';
    const body = document.createElement('div');
    body.className = 'min-w-0 flex-1';
    const heading = document.createElement('div');
    heading.className = 'flex items-start justify-between gap-2';
    const title = document.createElement('p');
    title.dataset.toastHeading = 'true';
    title.className = 'pt-1 text-sm font-bold';
    const actions = document.createElement('div');
    actions.className = 'flex shrink-0 items-center gap-1';

    const resize = document.createElement('button');
    resize.type = 'button';
    resize.className = 'hidden sm:grid size-8 place-items-center rounded-lg border border-outline-variant/50 bg-white text-on-surface-variant hover:bg-surface-container-low cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
    applyToastResizeButton(resize, isEn, toastExpanded);
    resize.addEventListener('click', () => {
      toastExpanded = !toastExpanded;
      el.classList.toggle('sm:max-w-sm', !toastExpanded);
      el.classList.toggle('sm:max-w-xl', toastExpanded);
      el.classList.toggle('sm:!w-[36rem]', toastExpanded);
      applyToastResizeButton(resize, isEnLocale(), toastExpanded);
      const cur = loadState();
      if (cur.activeToast) {
        cur.activeToast.expanded = toastExpanded;
        saveState(cur);
      }
    });

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'grid size-9 sm:size-8 place-items-center rounded-lg border border-outline-variant/50 bg-white text-on-surface-variant hover:bg-surface-container-low cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200';
    close.setAttribute(ATTR_ARIA_LABEL, isEn ? 'Close notification' : 'Tutup notifikasi');
    close.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">close</span>';
    close.addEventListener('click', () => {
      const cur = loadState();
      if (cur.activeToast?.lastId) {
        markAsShown(cur.activeToast.lastId);
        if (!cur.dismissedIds.includes(cur.activeToast.lastId)) {
          cur.dismissedIds.push(cur.activeToast.lastId);
        }
      }
      cur.activeToast = null;
      saveState(cur);
      clearToastDom();
    });
    actions.append(resize, close);
    heading.append(title, actions);

    const itemTitle = document.createElement('p');
    itemTitle.dataset.toastTitle = 'true';
    itemTitle.setAttribute(ATTR_NO_I18N, 'true');
    itemTitle.className = 'mt-1 break-words text-sm font-semibold text-on-surface';

    const message = document.createElement('p');
    message.dataset.toastMessage = 'true';
    message.setAttribute(ATTR_NO_I18N, 'true');
    message.className = 'mt-1 line-clamp-2 break-words text-xs leading-5 text-on-surface-variant';

    const link = document.createElement('a');
    link.href = '?route=/student/notifikasi';
    link.className = 'mt-2 inline-flex min-h-8 items-center rounded-md border border-red-200 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40';
    link.textContent = isEn ? 'View notifications' : 'Lihat notifikasi';
    link.addEventListener('click', () => {
      const cur = loadState();
      cur.activeToast = null;
      saveState(cur);
    });

    body.append(heading, itemTitle, message, link);
    row.append(iconBox, body);
    el.append(row);
    document.body.appendChild(el);
    return el;
  }

  function resolveToastState(state, notification, opts) {
    const idStr = notification?.notification_id != null ? String(notification.notification_id) : null;
    if (!opts.fromRestore && idStr) {
      if (isAlreadyDismissed(state, idStr)) return { skip: true };
      if (state.activeModal && String(state.activeModal.notification.notification_id) === idStr) return { skip: true };
      if (state.activeToast && String(state.activeToast.lastId) === idStr) return { skip: true };
      toastCount = (state.activeToast ? Number(state.activeToast.count || 1) : toastCount) + 1;
    } else if (opts.fromRestore) {
      toastCount = Math.max(1, Number(opts.count || 1));
      toastExpanded = Boolean(opts.expanded);
    } else {
      toastCount += 1;
    }
    return { skip: false, idStr };
  }

  // Displays or restores the expandable toast banner using its remaining persisted duration.
  function renderToast(notification, opts = {}) {
    const isEn = isEnLocale();
    const state = loadState();
    const resolved = resolveToastState(state, notification, opts);
    if (resolved.skip) return;

    const expiresAt = opts.expiresAt || (Date.now() + NOTIFICATION_DURATION_MS);
    const remainingMs = Math.max(0, expiresAt - Date.now());
    if (remainingMs <= 0) {
      if (resolved.idStr) markAsShown(resolved.idStr);
      clearToastDom();
      return;
    }

    if (isValidNotification(notification)) {
      if (resolved.idStr) markAsShown(resolved.idStr);
      state.activeToast = {
        notification,
        count: toastCount,
        lastId: resolved.idStr,
        expanded: toastExpanded,
        expiresAt,
      };
      saveState(state);
    }

    if (!toastElement) {
      toastElement = buildToastElement(isEn);
    }

    const heading = toastElement.querySelector('[data-toast-heading]');
    const title = toastElement.querySelector('[data-toast-title]');
    const message = toastElement.querySelector('[data-toast-message]');
    if (heading) heading.textContent = getToastHeadingLabel(isEn, toastCount);
    if (title) title.textContent = notification.title || (isEn ? 'Notification' : 'Pemberitahuan');
    if (message) message.textContent = notification.message || '';

    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      const cur = loadState();
      if (cur.activeToast?.lastId) {
        markAsShown(cur.activeToast.lastId);
        if (!cur.dismissedIds.includes(cur.activeToast.lastId)) {
          cur.dismissedIds.push(cur.activeToast.lastId);
        }
      }
      cur.activeToast = null;
      saveState(cur);
      clearToastDom();
    }, remainingMs);
  }

  function showNotificationToast(notification) {
    renderToast(notification, { fromRestore: false });
  }

  function ensureNotificationModalStyles() {
    if (document.getElementById('dlsRtModalStyles')) return;
    const style = document.createElement('style');
    style.id = 'dlsRtModalStyles';
    style.textContent = `
      .dls-rt-backdrop {
        position: fixed; inset: 0; z-index: 10050;
        display: flex; align-items: center; justify-content: center; padding: 16px;
        background: rgba(15, 23, 42, 0.36);
        backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
        font-family: 'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif;
        animation: dlsRtFade 150ms ease-out both;
      }
      html.dark .dls-rt-backdrop { background: rgba(2, 6, 23, 0.62); }
      .dls-rt-card {
        position: relative; display: flex; flex-direction: column;
        width: 100%; max-width: 580px; max-height: 90dvh; overflow: hidden;
        border-radius: 14px; border: 1px solid #E6E8EC; background: #FFFFFF; color: #1E2329;
        box-shadow: 0 24px 60px -12px rgba(15, 23, 42, 0.22), 0 4px 20px rgba(15, 23, 42, 0.08);
        animation: dlsRtEnter 170ms cubic-bezier(0.16, 1, 0.3, 1) both;
      }
      html.dark .dls-rt-card { background: #0F172A; border-color: rgba(51, 65, 85, 0.85); color: #F1F5F9; box-shadow: 0 28px 64px -12px rgba(0, 0, 0, 0.62); }
      .dls-rt-handle { display: none; width: 40px; height: 4px; border-radius: 9999px; background: rgba(148, 163, 184, 0.55); margin: 8px auto 0; flex-shrink: 0; }
      .dls-rt-head {
        display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
        padding: 18px 24px; border-bottom: 1px solid #EBECEF; background: #FFFFFF;
      }
      html.dark .dls-rt-head { background: #0F172A; border-bottom-color: #1E293B; }
      .dls-rt-head-left { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }
      .dls-rt-icon {
        display: grid; place-items: center; width: 38px; height: 38px; flex-shrink: 0;
        border-radius: 10px; background: #FFF1F2; color: #D71920;
      }
      .dls-rt-icon.is-important { background: #D71920; color: #FFFFFF; box-shadow: 0 2px 8px rgba(215, 25, 32, 0.25); }
      html.dark .dls-rt-icon { background: rgba(127, 29, 29, 0.45); color: #FCA5A5; }
      html.dark .dls-rt-icon.is-important { background: #DC2626; color: #FFFFFF; }
      .dls-rt-badges { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
      .dls-rt-badge {
        display: inline-block; padding: 2px 8px; border-radius: 6px;
        border: 1px solid #E6E8EC; background: #FAFBFD; color: #4B5563;
        font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em;
      }
      html.dark .dls-rt-badge { background: #1E293B; border-color: #334155; color: #CBD5E1; }
      .dls-rt-badge-imp { background: #D71920; border-color: #D71920; color: #FFFFFF; }
      .dls-rt-badge-queue { background: #FEF3C7; border-color: #FDE68A; color: #92400E; text-transform: none; }
      html.dark .dls-rt-badge-queue { background: rgba(120, 53, 15, 0.45); border-color: #92400E; color: #FCD34D; }
      .dls-rt-meta { margin: 5px 0 0; font-size: 12px; color: #8C939F; }
      .dls-rt-close {
        display: inline-flex; align-items: center; justify-content: center;
        width: 36px; height: 36px; margin-right: -4px; border: 0; border-radius: 8px;
        background: transparent; color: #8C939F; cursor: pointer; flex-shrink: 0;
        transition: background 0.15s ease, color 0.15s ease;
      }
      .dls-rt-close:hover { background: #F3F4F6; color: #111827; }
      html.dark .dls-rt-close:hover { background: #1E293B; color: #FFFFFF; }
      .dls-rt-body { padding: 20px 24px; overflow-y: auto; flex: 1 1 auto; display: flex; flex-direction: column; gap: 14px; min-height: 0; }
      .dls-rt-title { margin: 0; font-size: 18px; font-weight: 600; letter-spacing: -0.015em; line-height: 1.35; color: #1E2329; word-break: break-word; }
      html.dark .dls-rt-title { color: #F8FAFC; }
      .dls-rt-img-wrap { overflow: hidden; border-radius: 10px; border: 1px solid #E6E8EC; background: #FAFBFD; display: flex; justify-content: center; }
      html.dark .dls-rt-img-wrap { border-color: #1E293B; background: #1E293B; }
      .dls-rt-msg {
        border-radius: 10px; border: 1px solid #EBECEF; background: #FAFBFD;
        padding: 14px 16px; font-size: 13.5px; line-height: 1.65; color: #2B2F36;
        white-space: pre-wrap; word-break: break-word;
      }
      html.dark .dls-rt-msg { border-color: #1E293B; background: #1E293B; color: #E2E8F0; }
      .dls-rt-foot {
        display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
        padding: 14px 24px; padding-bottom: max(14px, env(safe-area-inset-bottom));
        border-top: 1px solid #EBECEF; background: #FAFBFD; flex-shrink: 0;
      }
      html.dark .dls-rt-foot { border-top-color: #1E293B; background: rgba(15, 23, 42, 0.92); }
      .dls-rt-link { font-size: 12.5px; font-weight: 500; color: #6B7280; text-decoration: none; }
      .dls-rt-link:hover { color: #D71920; }
      .dls-rt-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
      .dls-rt-btn-sec {
        display: inline-flex; align-items: center; justify-content: center; height: 38px; padding: 0 15px;
        border-radius: 7px; border: 1px solid #E6E8EC; background: #FFFFFF; color: #4B5563;
        font-size: 13px; font-weight: 500; text-decoration: none; cursor: pointer;
      }
      .dls-rt-btn-sec:hover { background: #F8F9FB; color: #111827; }
      html.dark .dls-rt-btn-sec { background: #1E293B; border-color: #334155; color: #E2E8F0; }
      .dls-rt-btn-pri {
        display: inline-flex; align-items: center; justify-content: center; height: 38px; padding: 0 20px;
        border-radius: 7px; border: 0; background: #D71920; color: #FFFFFF;
        font-size: 13px; font-weight: 600; cursor: pointer; box-shadow: 0 2px 8px rgba(215, 25, 32, 0.22);
      }
      .dls-rt-btn-pri:hover { background: #B9141B; }
      @media (max-width: 640px) {
        .dls-rt-backdrop { align-items: flex-end; padding: 0; }
        .dls-rt-card { max-width: 100%; max-height: 92dvh; border-radius: 16px 16px 0 0; border-bottom: 0; }
        .dls-rt-handle { display: block; }
        .dls-rt-head { padding: 12px 16px; }
        .dls-rt-close { width: 40px; height: 40px; }
        .dls-rt-body { padding: 16px; }
        .dls-rt-foot { padding: 12px 16px; padding-bottom: max(12px, env(safe-area-inset-bottom)); flex-direction: column-reverse; align-items: stretch; }
        .dls-rt-actions { width: 100%; flex-direction: column-reverse; }
        .dls-rt-btn-pri, .dls-rt-btn-sec { width: 100%; height: 42px; }
        .dls-rt-link { text-align: center; padding: 4px 0; }
      }
      @keyframes dlsRtFade { from { opacity: 0; } to { opacity: 1; } }
      @keyframes dlsRtEnter { from { opacity: 0; transform: translateY(8px) scale(0.985); } to { opacity: 1; transform: translateY(0) scale(1); } }
      @keyframes dlsRtProgress { from { transform: scaleX(1); } to { transform: scaleX(0); } }
      .dls-rt-timer-track { height: 3px; width: 100%; background: rgba(215, 25, 32, 0.14); overflow: hidden; flex-shrink: 0; }
      .dls-rt-timer-fill { height: 100%; width: 100%; background: #D71920; transform-origin: left center; }
    `;
    document.head.appendChild(style);
  }

  function getNotificationIconName(category, isImportant) {
    if (isImportant) return 'notifications_active';
    return CATEGORY_ICON_MAP[category] || 'campaign';
  }

  function getCategoryBadgeLabel(category, isEn) {
    const map = isEn ? CATEGORY_EN_MAP : CATEGORY_ID_MAP;
    if (map[category]) return map[category];
    return isEn ? 'Notification' : 'Pemberitahuan';
  }

  function resolveModalDateText(createdAt, isEn) {
    if (!createdAt) return isEn ? 'Just now' : 'Baru saja';
    return new Date(createdAt).toLocaleString(isEn ? 'en-US' : 'id-ID');
  }

  function resolveModalImageUrl(rawUrl) {
    if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
    const slash = rawUrl.startsWith('/') ? '' : '/';
    return `${apiBase}${slash}${rawUrl}`;
  }

  function buildModalHeader(notification, queueRemaining, isEn) {
    const isImportant = notification.priority === 'important';
    const header = document.createElement('div');
    header.className = 'dls-rt-head';

    const headerLeft = document.createElement('div');
    headerLeft.className = 'dls-rt-head-left';

    const iconSpan = document.createElement('span');
    iconSpan.className = `dls-rt-icon${isImportant ? ' is-important' : ''}`;
    const iconName = getNotificationIconName(notification.category, isImportant);
    iconSpan.innerHTML = `<span class="material-symbols-outlined" style="font-size:19px;" aria-hidden="true">${iconName}</span>`;

    const meta = document.createElement('div');
    meta.style.minWidth = '0';

    const badgesWrap = document.createElement('div');
    badgesWrap.className = 'dls-rt-badges';

    const catBadge = document.createElement('span');
    catBadge.className = 'dls-rt-badge';
    catBadge.textContent = getCategoryBadgeLabel(notification.category, isEn);
    badgesWrap.append(catBadge);

    if (isImportant) {
      const impBadge = document.createElement('span');
      impBadge.className = 'dls-rt-badge dls-rt-badge-imp';
      impBadge.textContent = isEn ? 'Important' : 'Penting';
      badgesWrap.append(impBadge);
    }

    if (queueRemaining > 0) {
      const qBadge = document.createElement('span');
      qBadge.className = 'dls-rt-badge dls-rt-badge-queue';
      qBadge.textContent = isEn ? `+${queueRemaining} more` : `+${queueRemaining} lagi`;
      badgesWrap.append(qBadge);
    }

    const senderText = document.createElement('p');
    senderText.className = 'dls-rt-meta';
    const dateStr = resolveModalDateText(notification.created_at, isEn);
    const senderPrefix = document.createTextNode(isEn ? 'From ' : 'Dari ');
    const senderNameSpan = document.createElement('span');
    senderNameSpan.setAttribute(ATTR_NO_I18N, 'true');
    senderNameSpan.textContent = notification.sender_name || 'Admin';
    const dateSuffix = document.createTextNode(` · ${dateStr}`);
    senderText.append(senderPrefix, senderNameSpan, dateSuffix);

    meta.append(badgesWrap, senderText);
    headerLeft.append(iconSpan, meta);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.dataset.dlsActionIgnore = 'true';
    closeBtn.className = 'dls-rt-close';
    closeBtn.setAttribute(ATTR_ARIA_LABEL, isEn ? 'Close' : 'Tutup');
    closeBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:19px;">close</span>';

    header.append(headerLeft, closeBtn);
    return { header, closeBtn };
  }

  function buildModalBody(notification, isEn) {
    const body = document.createElement('div');
    body.className = 'dls-rt-body';

    const titleEl = document.createElement('h3');
    titleEl.id = 'modalNotifTitle';
    titleEl.className = 'dls-rt-title';
    titleEl.setAttribute(ATTR_NO_I18N, 'true');
    titleEl.textContent = notification.title || (isEn ? 'Notification' : 'Pemberitahuan');
    body.append(titleEl);

    if (notification.image_url) {
      const imgWrap = document.createElement('div');
      imgWrap.className = 'dls-rt-img-wrap';
      const img = document.createElement('img');
      img.src = resolveModalImageUrl(notification.image_url);
      img.alt = notification.title || (isEn ? 'Notification attachment' : 'Lampiran notifikasi');
      img.style.maxHeight = '320px';
      img.style.width = '100%';
      img.style.objectFit = 'contain';
      img.loading = 'lazy';
      imgWrap.append(img);
      body.append(imgWrap);
    }

    const msgBox = document.createElement('div');
    msgBox.className = 'dls-rt-msg';
    msgBox.setAttribute(ATTR_NO_I18N, 'true');
    msgBox.textContent = notification.message || '';
    body.append(msgBox);
    return body;
  }

  function finalizeDismissedModal(idStr, markServerRead) {
    const st = loadState();
    if (idStr) {
      sessionStorage.setItem(`dls_seen_modal_${idStr}`, '1');
      markAsShown(idStr);
      if (!st.dismissedIds.includes(idStr)) st.dismissedIds.push(idStr);
      st.modalQueue = st.modalQueue.filter((q) => String(q.notification_id) !== idStr);
      if (st.activeToast && String(st.activeToast.lastId) === idStr) {
        st.activeToast = null;
        clearToastDom();
      }
      if (markServerRead) {
        window.dlsFetch(`${apiBase}/notifications/${encodeURIComponent(idStr)}/read`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: '{}'
        }).then(() => refresh(true)).catch(() => { /* best-effort read receipt */ });
      }
      broadcastDismiss(idStr);
    }

    const nextQueued = st.modalQueue.shift() || null;
    st.activeModal = nextQueued ? { notification: nextQueued, openedAt: Date.now(), expiresAt: Date.now() + NOTIFICATION_DURATION_MS } : null;
    saveState(st);

    if (nextQueued && isAllowedByPrefs(nextQueued)) {
      renderModal(nextQueued, st.modalQueue.length, st.activeModal.expiresAt);
    }
  }

  function renderModal(notification, queueRemaining, expiresAt) {
    ensureNotificationModalStyles();
    window.clearTimeout(modalTimer);
    if (modalElement) {
      modalElement.remove();
      modalElement = null;
    }

    const isEn = isEnLocale();
    const id = notification.notification_id;
    const idStr = id != null ? String(id) : null;
    const targetExpires = Number(expiresAt) > 0 ? Number(expiresAt) : Date.now() + NOTIFICATION_DURATION_MS;
    const remainingMs = Math.max(0, targetExpires - Date.now());
    if (remainingMs <= 0) {
      finalizeDismissedModal(idStr, false);
      return;
    }

    const backdrop = document.createElement('div');
    backdrop.className = 'dls-rt-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'modalNotifTitle');

    const card = document.createElement('div');
    card.className = 'dls-rt-card';

    const dragHandle = document.createElement('div');
    dragHandle.className = 'dls-rt-handle';
    dragHandle.setAttribute('aria-hidden', 'true');

    const { header, closeBtn } = buildModalHeader(notification, queueRemaining, isEn);

    const timerTrack = document.createElement('div');
    timerTrack.className = 'dls-rt-timer-track';
    timerTrack.setAttribute('aria-hidden', 'true');
    const timerFill = document.createElement('div');
    timerFill.className = 'dls-rt-timer-fill';
    timerFill.style.animation = `dlsRtProgress ${remainingMs}ms linear forwards`;
    timerTrack.append(timerFill);

    const body = buildModalBody(notification, isEn);

    const footer = document.createElement('div');
    footer.className = 'dls-rt-foot';

    const viewAllLink = document.createElement('a');
    viewAllLink.href = '?route=/student/notifikasi';
    viewAllLink.className = 'dls-rt-link';
    viewAllLink.textContent = isEn ? 'View All Notifications →' : 'Lihat Semua Notifikasi →';

    const actionWrap = document.createElement('div');
    actionWrap.className = 'dls-rt-actions';

    const isGradeRelease = notification.category === 'assessment' && String(notification.title || '').toLowerCase().includes('nilai');
    let historyLink = null;
    if (isGradeRelease) {
      historyLink = document.createElement('a');
      historyLink.href = '?route=/student/riwayat';
      historyLink.className = 'dls-rt-btn-sec';
      historyLink.textContent = isEn ? 'View History Details' : 'Lihat Detail Riwayat';
      actionWrap.append(historyLink);
    }

    const ackBtn = document.createElement('button');
    ackBtn.type = 'button';
    ackBtn.dataset.dlsActionIgnore = 'true';
    ackBtn.className = 'dls-rt-btn-pri';
    ackBtn.textContent = isEn ? 'Got It' : 'Saya Mengerti';

    actionWrap.append(ackBtn);
    footer.append(viewAllLink, actionWrap);

    card.append(dragHandle, header, timerTrack, body, footer);
    backdrop.append(card);

    let closed = false;
    function closeModal(markServerRead = true) {
      if (closed) return;
      closed = true;
      window.clearTimeout(modalTimer);
      window.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
      modalElement = null;
      unlockBodyScroll();
      finalizeDismissedModal(idStr, markServerRead);
    }

    const onKeyDown = e => {
      if (e.key === 'Escape') closeModal(true);
    };

    if (historyLink) historyLink.addEventListener('click', () => closeModal(true));
    closeBtn.addEventListener('click', () => closeModal(true));
    ackBtn.addEventListener('click', () => closeModal(true));
    viewAllLink.addEventListener('click', () => closeModal(true));
    backdrop.addEventListener('click', e => {
      if (e.target === backdrop) closeModal(true);
    });
    window.addEventListener('keydown', onKeyDown);

    lockBodyScroll();
    document.body.append(backdrop);
    modalElement = backdrop;
    modalTimer = window.setTimeout(() => closeModal(false), remainingMs);
  }

  // Persists and displays a blocking modal (queuing instead of duplicating if another modal is open).
  function showNotificationModal(notification) {
    if (!isValidNotification(notification)) return;
    const idStr = String(notification.notification_id);
    const st = loadState();

    if (notification.is_read || isAlreadyDismissed(st, idStr)) return;
    if (st.activeModal && String(st.activeModal.notification.notification_id) === idStr) {
      if (!modalElement) renderModal(st.activeModal.notification, st.modalQueue.length, st.activeModal.expiresAt);
      return;
    }
    if (st.modalQueue.some((q) => String(q.notification_id) === idStr)) return;

    markAsShown(idStr);
    if (!st.activeModal) {
      const expiresAt = Date.now() + NOTIFICATION_DURATION_MS;
      st.activeModal = { notification, openedAt: Date.now(), expiresAt };
      if (st.activeToast && String(st.activeToast.lastId) === idStr) {
        st.activeToast = null;
        clearToastDom();
      }
      saveState(st);
      renderModal(notification, st.modalQueue.length, expiresAt);
    } else if (st.modalQueue.length < MAX_QUEUE) {
      st.modalQueue.push(notification);
      saveState(st);
      renderModal(st.activeModal.notification, st.modalQueue.length, st.activeModal.expiresAt);
    } else {
      /* Queue full; keep existing items until acknowledged. */
    }
  }

  // Restores unclosed notification modal and unexpired toast immediately on page navigation/reload.
  function restorePersistedState() {
    const st = loadState();
    if (st.activeModal && isAllowedByPrefs(st.activeModal.notification)) {
      renderModal(st.activeModal.notification, st.modalQueue.length, st.activeModal.expiresAt);
    }
    if (st.activeToast && isAllowedByPrefs(st.activeToast.notification)) {
      renderToast(st.activeToast.notification, {
        fromRestore: true,
        count: st.activeToast.count,
        expanded: st.activeToast.expanded,
        expiresAt: st.activeToast.expiresAt,
      });
    }
  }

  function getBadgeAriaLabel(isEn, count) {
    if (isEn) {
      return count ? `Notifications, ${count} unread` : 'Notifications';
    }
    return count ? `Notifikasi, ${count} belum dibaca` : 'Notifikasi';
  }

  function updateBadges(value, notify = true) {
    const count = Math.max(0, Number(value) || 0);
    const isEn = isEnLocale();
    badges.forEach(badge => {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = count === 0;
      const link = badge.closest('a');
      if (link) {
        link.setAttribute(ATTR_ARIA_LABEL, getBadgeAriaLabel(isEn, count));
      }
    });
    if (notify) window.dispatchEvent(new CustomEvent('dls_notifications_changed', { detail: { unreadCount: count } }));
  }

  // Refreshes the unread count (fetching the list client-side when any preference category is muted).
  async function refresh(notify = true) {
    try {
      if (hasDisabledPref()) {
        const res = await window.dlsFetch(`${apiBase}/notifications?limit=200`, {
          credentials: 'include', headers: { Accept: 'application/json' }, cache: 'no-store'
        });
        if (!res.ok) return false;
        const data = await res.json();
        const items = Array.isArray(data.notifications) ? data.notifications : [];
        const filteredUnread = items.filter(n => !n.is_read && isAllowedByPrefs(n)).length;
        updateBadges(filteredUnread, notify);
        return true;
      }
      const response = await window.dlsFetch(`${apiBase}/notifications/unread-count`, {
        credentials: 'include', headers: { Accept: 'application/json' }, cache: 'no-store'
      });
      if (!response.ok) return false;
      const result = await response.json();
      updateBadges(result.unreadCount, notify);
      return true;
    } catch {
      return false;
    }
  }

  let events = null;
  let sseErrorCount = 0;

  async function startEventStream() {
    const ok = await refresh(false);
    if (!ok) return;
    let streamUrl = `${apiBase}/notifications/events`;
    if (typeof window.dlsGetCrossOriginToken === 'function') {
      const token = await window.dlsGetCrossOriginToken();
      if (token) streamUrl += `?token=${encodeURIComponent(token)}`;
    }
    events = new EventSource(streamUrl, { withCredentials: true });
    events.addEventListener('ready', async () => {
      sseErrorCount = 0;
      void refresh(false);
      try {
        const latest = await getLatestNotification();
        if (latest) {
          if (latestNotificationId === null) latestNotificationId = latest.notification_id ?? null;
          if ((latest.show_popup === true || latest.show_popup === 1) && !latest.is_read && isAllowedByPrefs(latest)) {
            showNotificationModal(latest);
          }
        }
      } catch { /* Retry through the event stream later. */ }
    });
    events.addEventListener('notification', event => {
      void refresh();
      let detail = {};
      try { detail = JSON.parse(event.data || '{}'); } catch {}
      if (detail.type !== 'notification_created') return;
      getLatestNotification().then(notification => {
        if (!notification) return;
        const currentId = String(notification.notification_id);
        if (latestNotificationId !== null && String(latestNotificationId) === currentId) return;
        latestNotificationId = currentId;
        if (!isAllowedByPrefs(notification)) return;
        if (notification.show_popup === true || notification.show_popup === 1) {
          showNotificationModal(notification);
        } else {
          showNotificationToast(notification);
        }
      }).catch(() => {});
    });
    events.onerror = () => {
      sseErrorCount += 1;
      if (sseErrorCount >= 3 && events) {
        events.close();
        events = null;
      }
    };
  }

  // Sync modal dismissals across browser tabs cleanly.
  try {
    if (typeof window.BroadcastChannel === 'function') {
      syncChannel = new window.BroadcastChannel(CHANNEL_NAME);
      syncChannel.onmessage = (evt) => {
        const msg = evt?.data;
        if (msg?.type !== 'dismiss_notif' || !msg.id) return;
        const st = loadState();
        if (!st.dismissedIds.includes(msg.id)) st.dismissedIds.push(msg.id);
        sessionStorage.setItem(`dls_seen_modal_${msg.id}`, '1');
        st.modalQueue = st.modalQueue.filter((q) => String(q.notification_id) !== msg.id);
        if (String(st.activeModal?.notification?.notification_id) === msg.id) {
          window.clearTimeout(modalTimer);
          const next = st.modalQueue.shift() || null;
          st.activeModal = next ? { notification: next, openedAt: Date.now(), expiresAt: Date.now() + NOTIFICATION_DURATION_MS } : null;
          saveState(st);
          if (modalElement) {
            modalElement.remove();
            modalElement = null;
            unlockBodyScroll();
          }
          if (next && isAllowedByPrefs(next)) renderModal(next, st.modalQueue.length, st.activeModal.expiresAt);
        } else {
          saveState(st);
        }
      };
    }
  } catch {
    /* ignore */
  }

  restorePersistedState();
  void startEventStream();
  window.addEventListener('dls_notif_prefs_changed', () => refresh(false));
  window.addEventListener('focus', () => refresh());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refresh();
  });
  window.addEventListener('pagehide', () => {
    window.clearTimeout(modalTimer);
    window.clearTimeout(toastTimer);
    if (events) events.close();
    try { syncChannel?.close(); } catch {}
  }, { once: true });
})();
