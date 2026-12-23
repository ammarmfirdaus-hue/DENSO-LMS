// Global notification badge updater with SSE live stream, expandable toast, and priority popup modal.
(() => {
  'use strict';
  const badges = Array.from(document.querySelectorAll('[data-notification-count]'));
  const apiBase = String(document.querySelector('meta[name="dls-api-base"]')?.content || '').replace(/\/$/, '');
  if (!badges.length || !apiBase) return;
  let latestNotificationId = null;
  let toastElement = null;
  let toastCount = 0;
  let toastExpanded = false;
  let toastTimer = null;

  async function getLatestNotification() {
    const response = await window.dlsFetch(`${apiBase}/notifications?limit=1`, {
      credentials: 'include', headers: { Accept: 'application/json' }, cache: 'no-store'
    });
    if (!response.ok) return null;
    const result = await response.json();
    return result.notifications?.[0] || null;
  }

  // Displays or updates the expandable top-right notification toast (auto-dismisses after 7s).
  function showNotificationToast(notification) {
    toastCount += 1;
    if (!toastElement) {
      toastElement = document.createElement('section');
      toastElement.setAttribute('role', 'status');
      toastElement.setAttribute('aria-live', 'polite');
      toastElement.className = 'fixed right-3 top-20 z-[9999] w-[calc(100vw-1.5rem)] max-w-sm overflow-hidden rounded-xl border border-red-200 bg-white text-slate-900 shadow-xl sm:right-6';

      const row = document.createElement('div');
      row.className = 'flex items-start gap-3 border-l-4 border-red-600 p-3 sm:p-4';
      const iconBox = document.createElement('span');
      iconBox.className = 'grid size-9 shrink-0 place-items-center rounded-lg bg-red-50 text-red-700';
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
      resize.className = 'grid size-8 place-items-center rounded-lg border border-outline-variant/50 bg-white text-on-surface-variant hover:bg-surface-container-low';
      resize.setAttribute('aria-label', 'Lebarkan notifikasi');
      resize.title = 'Lebarkan';
      resize.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">open_in_full</span>';
      resize.addEventListener('click', () => {
        toastExpanded = !toastExpanded;
        toastElement.classList.toggle('max-w-sm', !toastExpanded);
        toastElement.classList.toggle('max-w-xl', toastExpanded);
        resize.setAttribute('aria-label', toastExpanded ? 'Perkecil notifikasi' : 'Lebarkan notifikasi');
        resize.title = toastExpanded ? 'Perkecil' : 'Lebarkan';
        resize.innerHTML = `<span class="material-symbols-outlined" aria-hidden="true">${toastExpanded ? 'close_fullscreen' : 'open_in_full'}</span>`;
      });
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'grid size-8 place-items-center rounded-lg border border-outline-variant/50 bg-white text-on-surface-variant hover:bg-surface-container-low';
      close.setAttribute('aria-label', 'Tutup notifikasi');
      close.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">close</span>';
      close.addEventListener('click', () => {
        window.clearTimeout(toastTimer);
        toastElement?.remove();
        toastElement = null;
        toastCount = 0;
        toastExpanded = false;
      });
      actions.append(resize, close);
      heading.append(title, actions);
      const itemTitle = document.createElement('p');
      itemTitle.dataset.toastTitle = 'true';
      itemTitle.className = 'mt-1 break-words text-sm font-semibold text-on-surface';
      const message = document.createElement('p');
      message.dataset.toastMessage = 'true';
      message.className = 'mt-1 line-clamp-2 break-words text-xs leading-5 text-on-surface-variant';
      const link = document.createElement('a');
      link.href = '?route=/student/notifikasi';
      link.className = 'mt-2 inline-flex min-h-8 items-center rounded-md border border-red-200 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50';
      link.textContent = 'Lihat notifikasi';
      body.append(heading, itemTitle, message, link);
      row.append(iconBox, body);
      toastElement.append(row);
      document.body.append(toastElement);
    }

    const heading = toastElement.querySelector('[data-toast-heading]');
    const title = toastElement.querySelector('[data-toast-title]');
    const message = toastElement.querySelector('[data-toast-message]');
    if (heading) heading.textContent = toastCount > 1 ? `Notifikasi baru · ${toastCount}` : 'Notifikasi baru';
    if (title) title.textContent = notification.title || 'Pemberitahuan';
    if (message) message.textContent = notification.message || '';
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastElement?.remove();
      toastElement = null;
      toastCount = 0;
      toastExpanded = false;
    }, 7000);
  }

  let modalElement = null;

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
      .dls-rt-head {
        display: flex; align-items: flex-start; justify-content: space-between; gap: 14px;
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
      .dls-rt-meta { margin: 5px 0 0; font-size: 12px; color: #8C939F; }
      .dls-rt-close {
        display: inline-flex; align-items: center; justify-content: center;
        width: 32px; height: 32px; margin-right: -4px; border: 0; border-radius: 8px;
        background: transparent; color: #8C939F; cursor: pointer; flex-shrink: 0;
        transition: background 0.15s ease, color 0.15s ease;
      }
      .dls-rt-close:hover { background: #F3F4F6; color: #111827; }
      html.dark .dls-rt-close:hover { background: #1E293B; color: #FFFFFF; }
      .dls-rt-body { padding: 20px 24px; overflow-y: auto; flex: 1 1 auto; display: flex; flex-direction: column; gap: 14px; }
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
        padding: 15px 24px; border-top: 1px solid #EBECEF; background: #FAFBFD;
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
      @keyframes dlsRtFade { from { opacity: 0; } to { opacity: 1; } }
      @keyframes dlsRtEnter { from { opacity: 0; transform: translateY(8px) scale(0.985); } to { opacity: 1; transform: translateY(0) scale(1); } }
    `;
    document.head.appendChild(style);
  }

  // Displays a blocking modal for show_popup notifications and marks it read on close.
  function showNotificationModal(notification) {
    ensureNotificationModalStyles();
    if (modalElement) {
      modalElement.remove();
      modalElement = null;
    }
    const id = notification.notification_id;
    if (id) {
      sessionStorage.setItem(`dls_seen_modal_${id}`, '1');
    }

    const backdrop = document.createElement('div');
    backdrop.className = 'dls-rt-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'modalNotifTitle');

    const card = document.createElement('div');
    card.className = 'dls-rt-card';

    const isImportant = notification.priority === 'important';
    const header = document.createElement('div');
    header.className = 'dls-rt-head';

    const headerLeft = document.createElement('div');
    headerLeft.className = 'dls-rt-head-left';

    const iconSpan = document.createElement('span');
    iconSpan.className = `dls-rt-icon${isImportant ? ' is-important' : ''}`;
    const iconName = isImportant ? 'notifications_active' : (notification.category === 'course' ? 'school' : notification.category === 'assessment' ? 'assignment' : notification.category === 'forum' ? 'forum' : notification.category === 'system' ? 'settings' : 'campaign');
    iconSpan.innerHTML = `<span class="material-symbols-outlined" style="font-size:19px;" aria-hidden="true">${iconName}</span>`;

    const meta = document.createElement('div');
    meta.style.minWidth = '0';

    const badgesWrap = document.createElement('div');
    badgesWrap.className = 'dls-rt-badges';

    const catBadge = document.createElement('span');
    catBadge.className = 'dls-rt-badge';
    catBadge.textContent = notification.category === 'announcement' ? 'Pengumuman' : notification.category === 'course' ? 'Course' : notification.category === 'assessment' ? 'Assessment' : notification.category === 'forum' ? 'Forum' : notification.category === 'system' ? 'Sistem' : 'Pemberitahuan';
    badgesWrap.append(catBadge);

    if (isImportant) {
      const impBadge = document.createElement('span');
      impBadge.className = 'dls-rt-badge dls-rt-badge-imp';
      impBadge.textContent = 'Penting';
      badgesWrap.append(impBadge);
    }

    const senderText = document.createElement('p');
    senderText.className = 'dls-rt-meta';
    const dateStr = notification.created_at ? new Date(notification.created_at).toLocaleString('id-ID') : 'Baru saja';
    senderText.textContent = `Dari ${notification.sender_name || 'Admin'} · ${dateStr}`;

    meta.append(badgesWrap, senderText);
    headerLeft.append(iconSpan, meta);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('data-dls-action-ignore', 'true');
    closeBtn.className = 'dls-rt-close';
    closeBtn.setAttribute('aria-label', 'Tutup');
    closeBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:19px;">close</span>';

    header.append(headerLeft, closeBtn);

    const body = document.createElement('div');
    body.className = 'dls-rt-body';

    const titleEl = document.createElement('h3');
    titleEl.id = 'modalNotifTitle';
    titleEl.className = 'dls-rt-title';
    titleEl.textContent = notification.title || 'Pemberitahuan';

    body.append(titleEl);

    if (notification.image_url) {
      const imgWrap = document.createElement('div');
      imgWrap.className = 'dls-rt-img-wrap';
      const img = document.createElement('img');
      const rawUrl = notification.image_url;
      const fullImgUrl = /^https?:\/\//i.test(rawUrl)
        ? rawUrl
        : `${apiBase}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
      img.src = fullImgUrl;
      img.alt = notification.title || 'Lampiran notifikasi';
      img.style.maxHeight = '320px';
      img.style.width = '100%';
      img.style.objectFit = 'contain';
      img.loading = 'lazy';
      imgWrap.append(img);
      body.append(imgWrap);
    }

    const msgBox = document.createElement('div');
    msgBox.className = 'dls-rt-msg';
    msgBox.textContent = notification.message || '';

    body.append(msgBox);

    const footer = document.createElement('div');
    footer.className = 'dls-rt-foot';

    const viewAllLink = document.createElement('a');
    viewAllLink.href = '?route=/student/notifikasi';
    viewAllLink.className = 'dls-rt-link';
    viewAllLink.textContent = 'Lihat Semua Notifikasi →';

    const actionWrap = document.createElement('div');
    actionWrap.className = 'dls-rt-actions';

    const isGradeRelease = notification.category === 'assessment' && String(notification.title || '').toLowerCase().includes('nilai');
    if (isGradeRelease) {
      const historyLink = document.createElement('a');
      historyLink.href = '?route=/student/riwayat';
      historyLink.className = 'dls-rt-btn-sec';
      historyLink.textContent = 'Lihat Detail Riwayat';
      historyLink.addEventListener('click', closeModal);
      actionWrap.append(historyLink);
    }

    const ackBtn = document.createElement('button');
    ackBtn.type = 'button';
    ackBtn.setAttribute('data-dls-action-ignore', 'true');
    ackBtn.className = 'dls-rt-btn-pri';
    ackBtn.textContent = 'Saya Mengerti';

    actionWrap.append(ackBtn);
    footer.append(viewAllLink, actionWrap);

    card.append(header, body, footer);
    backdrop.append(card);

    function closeModal() {
      if (id) {
        window.dlsFetch(`${apiBase}/notifications/${encodeURIComponent(id)}/read`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: '{}'
        }).then(() => refresh(true)).catch(() => {});
      }
      backdrop.remove();
      modalElement = null;
      window.removeEventListener('keydown', onKeyDown);
    }

    const onKeyDown = e => {
      if (e.key === 'Escape') closeModal();
    };

    closeBtn.addEventListener('click', closeModal);
    ackBtn.addEventListener('click', closeModal);
    viewAllLink.addEventListener('click', closeModal);
    backdrop.addEventListener('click', e => {
      if (e.target === backdrop) closeModal();
    });
    window.addEventListener('keydown', onKeyDown);

    document.body.append(backdrop);
    modalElement = backdrop;
  }

  function updateBadges(value, notify = true) {
    const count = Math.max(0, Number(value) || 0);
    badges.forEach(badge => {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = count === 0;
      const link = badge.closest('a');
      if (link) link.setAttribute('aria-label', count ? `Notifikasi, ${count} belum dibaca` : 'Notifikasi');
    });
    if (notify) window.dispatchEvent(new CustomEvent('dls_notifications_changed', { detail: { unreadCount: count } }));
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
    return Object.values(p).some(v => v === false);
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
      /* The server count is refreshed when the API is reachable. */
      return false;
    }
  }

  let events = null;
  let sseErrorCount = 0;

  // Opens the SSE notification stream with cross-origin Bearer token fallback and closes after 3 errors.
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
            const seenKey = `dls_seen_modal_${latest.notification_id}`;
            if (!sessionStorage.getItem(seenKey)) {
              showNotificationModal(latest);
            }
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

  void startEventStream();
  window.addEventListener('dls_notif_prefs_changed', () => refresh(false));
  window.addEventListener('focus', () => refresh());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refresh();
  });
  window.addEventListener('pagehide', () => { if (events) events.close(); }, { once: true });
})();
