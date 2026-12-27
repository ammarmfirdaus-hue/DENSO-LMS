// Student notification inbox client: filtering, pagination, and read/delete actions.
(() => {
  'use strict';
  const apiBase = String(document.querySelector('meta[name="dls-api-base"]')?.content || '').replace(/\/$/, '');
  const list = document.getElementById('studentNotifications');
  const viewHelpers = window.DlsNotifView || {};
  const make = viewHelpers.make || ((tag, className, text = '') => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = text;
    return node;
  });
  if (!apiBase || !list) return;

  const search = document.getElementById('notificationSearch');
  const dateFilter = document.getElementById('notificationDate');
  const countLabel = document.getElementById('notificationResultCount');
  const unreadLabels = Array.from(document.querySelectorAll('[data-notification-unread-count]'));
  const markAll = document.getElementById('notificationMarkAll');
  const clearAll = document.getElementById('notificationClearAll');
  const toggleAllBtn = document.getElementById('notificationToggleAll');
  const listToggleBtn = document.getElementById('notificationListToggle');
  const hiddenNotice = document.getElementById('notificationHiddenNotice');
  const NOTIF_LIST_HIDDEN_KEY = 'dls_student_notif_list_hidden';
  let listHidden = false;
  try { listHidden = localStorage.getItem(NOTIF_LIST_HIDDEN_KEY) === 'true'; } catch {}
  const pagContainer = document.getElementById('paginationContainer');
  const pageSizeSelect = document.getElementById('pageSizeSelect');
  const pageIndicator = document.getElementById('pageIndicator');
  const prevPageBtn = document.getElementById('prevPageBtn');
  const nextPageBtn = document.getElementById('nextPageBtn');
  const tabs = Array.from(document.querySelectorAll('.notification-filter'));
  const messageBox = document.getElementById('notificationMessage');
  let notifications = [];
  let activeFilter = 'all';
  let currentPage = 1;
  let busy = false;
  const expandedIds = new Set();

  async function request(path, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set('Accept', 'application/json');
    if (options.body) headers.set('Content-Type', 'application/json');
    const response = await window.dlsFetch(`${apiBase}${path}`, { ...options, headers, credentials: 'include', cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result?.error?.message || 'Notifikasi tidak dapat dimuat.');
    return result;
  }

  function showMessage(text, isError = false) {
    if (!messageBox) return;
    messageBox.textContent = text;
    messageBox.hidden = !text;
    messageBox.className = `mb-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
      isError
        ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
        : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
    }`;
  }

  function isRead(item) { return item.is_read === true || item.is_read === 1; }
  function notifKey(item) { return String(item.notification_id ?? ''); }
  function isAllowedByPrefs(item) {
    return typeof window.dlsShouldShowNotification === 'function' ? window.dlsShouldShowNotification(item) : true;
  }

  function filteredItems() {
    const term = (search?.value || '').trim().toLocaleLowerCase('id');
    const day = dateFilter?.value || '';
    return notifications.filter((item) => {
      if (!isAllowedByPrefs(item)) return false;
      const read = isRead(item);
      const categoryMatch = activeFilter === 'all'
        || (activeFilter === 'unread' ? !read : activeFilter === 'important' ? item.priority === 'important' : item.category === activeFilter);
      const haystack = `${item.title || ''} ${item.message || ''} ${item.sender_name || ''} ${item.category || ''}`.toLocaleLowerCase('id');
      const searchMatch = !term || haystack.includes(term);
      const created = new Date(item.created_at);
      const dayMatch = !day || (!Number.isNaN(created.valueOf()) && created.toLocaleDateString('en-CA') === day);
      return categoryMatch && searchMatch && dayMatch;
    });
  }

  function render() {
    const result = filteredItems();
    const pageSize = Number(pageSizeSelect?.value) || 15;
    const totalPages = Math.ceil(result.length / pageSize) || 1;
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const start = (currentPage - 1) * pageSize;
    const shown = result.slice(start, start + pageSize);

    list.replaceChildren();
    if (!shown.length) {
      const empty = make('div', 'rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900');
      empty.append(make('p', 'font-semibold text-slate-900 dark:text-white', notifications.length ? 'Tidak ada hasil' : 'Belum ada notifikasi'));
      empty.append(make('p', 'mt-1 text-sm text-slate-500 dark:text-slate-400', notifications.length ? 'Coba kata kunci atau kategori lain.' : 'Notifikasi baru akan muncul di sini.'));
      list.append(empty);
    } else if (typeof viewHelpers.renderCard === 'function') {
      shown.forEach((item) => {
        const idKey = notifKey(item);
        list.append(viewHelpers.renderCard(item, {
          read: isRead(item),
          isExpanded: expandedIds.has(idKey),
          apiBase,
          onToggle: () => {
            if (expandedIds.has(idKey)) expandedIds.delete(idKey);
            else expandedIds.add(idKey);
            render();
          },
          onMarkRead: markRead,
          onDelete: deleteNotification,
        }));
      });
    }

    if (countLabel) {
      const swipeHint = (!listHidden && shown.length) ? ' · Geser item ke kiri untuk menghapus' : '';
      countLabel.textContent = result.length
        ? `Menampilkan ${start + 1}–${start + shown.length} dari ${result.length} notifikasi${swipeHint}`
        : `${notifications.length} notifikasi`;
    }

    if (listToggleBtn) {
      listToggleBtn.setAttribute('aria-expanded', String(!listHidden));
      const ico = listToggleBtn.querySelector('.material-symbols-outlined');
      const lbl = listToggleBtn.querySelector('span:last-child');
      if (ico) ico.textContent = listHidden ? 'visibility' : 'visibility_off';
      if (lbl) lbl.textContent = listHidden ? 'Tampilkan List' : 'Sembunyikan List';
    }
    list.classList.toggle('hidden', listHidden);
    if (hiddenNotice) hiddenNotice.hidden = !listHidden;

    if (toggleAllBtn) {
      const shownKeys = shown.map(notifKey).filter(Boolean);
      const allOpen = shownKeys.length > 0 && shownKeys.every((k) => expandedIds.has(k));
      toggleAllBtn.disabled = listHidden || shownKeys.length === 0;
      const ico = toggleAllBtn.querySelector('.material-symbols-outlined');
      const lbl = toggleAllBtn.querySelector('span:last-child');
      if (ico) ico.textContent = allOpen ? 'unfold_less' : 'unfold_more';
      if (lbl) lbl.textContent = allOpen ? 'Tutup Semua' : 'Buka Semua';
    }

    if (pagContainer) {
      if (!listHidden && result.length > pageSize) {
        pagContainer.classList.remove('hidden');
        if (pageIndicator) pageIndicator.textContent = `Halaman ${currentPage} dari ${totalPages}`;
        if (prevPageBtn) prevPageBtn.disabled = currentPage === 1;
        if (nextPageBtn) nextPageBtn.disabled = currentPage === totalPages;
      } else {
        pagContainer.classList.add('hidden');
      }
    }

    const allowedNotifs = notifications.filter(isAllowedByPrefs);
    const hiddenByPrefs = notifications.length - allowedNotifs.length;
    const unread = allowedNotifs.filter((item) => !isRead(item)).length;
    unreadLabels.forEach((el) => { el.textContent = String(unread); });
    if (countLabel && hiddenByPrefs > 0) {
      countLabel.textContent = `${countLabel.textContent} · ${hiddenByPrefs} disembunyikan oleh Preferensi`;
    }
    if (markAll) markAll.disabled = busy || unread === 0;
    if (clearAll) clearAll.disabled = busy || allowedNotifs.length === 0;
  }

  listToggleBtn?.addEventListener('click', () => {
    listHidden = !listHidden;
    try { localStorage.setItem(NOTIF_LIST_HIDDEN_KEY, String(listHidden)); } catch {}
    render();
  });

  toggleAllBtn?.addEventListener('click', () => {
    const result = filteredItems();
    const pageSize = Number(pageSizeSelect?.value) || 15;
    const start = (currentPage - 1) * pageSize;
    const shownKeys = result.slice(start, start + pageSize).map(notifKey).filter(Boolean);
    if (!shownKeys.length) return;
    const allOpen = shownKeys.every((k) => expandedIds.has(k));
    shownKeys.forEach((k) => {
      if (allOpen) expandedIds.delete(k);
      else expandedIds.add(k);
    });
    render();
  });

  async function refresh() {
    try {
      const result = await request('/notifications?limit=200');
      notifications = result.notifications || [];
      showMessage('');
      render();
    } catch (error) {
      showMessage(error.message, true);
      list.replaceChildren(make('div', 'rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-800', error.message));
      if (window.DLS?.error) window.DLS.error('Gagal Memuat Notifikasi', error.message);
    }
  }

  async function markRead(id) {
    try {
      await request(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST', body: '{}' });
      if (window.DLS?.toast) window.DLS.toast('Notifikasi ditandai sudah dibaca', 'success');
      await refresh();
    } catch (error) {
      showMessage(error.message, true);
      if (window.DLS?.error) window.DLS.error('Gagal Memperbarui Notifikasi', error.message);
    }
  }

  async function deleteNotification(id) {
    try {
      await request(`/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (window.DLS?.toast) window.DLS.toast('Notifikasi dihapus dari riwayat Anda', 'success');
      window.dispatchEvent(new CustomEvent('dls_notifications_changed', { detail: { type: 'notification_deleted' } }));
      await refresh();
    } catch (error) {
      showMessage(error.message, true);
      if (window.DLS?.error) window.DLS.error('Gagal Menghapus Notifikasi', error.message);
    }
  }

  clearAll?.addEventListener('click', async () => {
    const confirmed = window.DLS?.confirm
      ? await window.DLS.confirm({
          title: 'Hapus Semua Riwayat Notifikasi?',
          text: 'Seluruh notifikasi di halaman Anda akan dihapus dari riwayat akun Anda. Notifikasi milik pengguna lain tetap aman.',
          confirmText: 'Ya, Hapus Riwayat',
          cancelText: 'Batal',
          danger: true,
          icon: 'warning'
        })
      : window.confirm('Hapus semua riwayat notifikasi Anda?');
    if (!confirmed) return;
    busy = true; render();
    try {
      await request('/notifications', { method: 'DELETE' });
      if (window.DLS?.success) window.DLS.success('Riwayat Dihapus', 'Seluruh riwayat notifikasi Anda telah dibersihkan.');
      window.dispatchEvent(new CustomEvent('dls_notifications_changed', { detail: { type: 'notification_cleared' } }));
      await refresh();
    } catch (error) {
      showMessage(error.message, true);
      if (window.DLS?.error) window.DLS.error('Gagal Menghapus Riwayat', error.message);
    } finally {
      busy = false; render();
    }
  });

  function triggerListRender() {
    if (typeof window.dlsScheduleListSwap === 'function') window.dlsScheduleListSwap(render, 110);
    else render();
  }

  tabs.forEach((tab) => tab.addEventListener('click', () => {
    activeFilter = tab.dataset.filter || 'all';
    currentPage = 1;
    tabs.forEach((item) => {
      const active = item === tab;
      item.setAttribute('aria-selected', String(active));
      item.classList.toggle('bg-primary', active);
      item.classList.toggle('text-on-primary', active);
      item.classList.toggle('font-bold', active);
      item.classList.toggle('text-on-surface-variant', !active);
    });
    triggerListRender();
  }));

  search?.addEventListener('input', () => { currentPage = 1; render(); });
  dateFilter?.addEventListener('change', () => { currentPage = 1; triggerListRender(); });
  pageSizeSelect?.addEventListener('change', () => { currentPage = 1; triggerListRender(); });

  prevPageBtn?.addEventListener('click', () => {
    if (currentPage > 1) {
      currentPage -= 1;
      triggerListRender();
      list.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  nextPageBtn?.addEventListener('click', () => {
    const pageSize = Number(pageSizeSelect?.value) || 15;
    const totalPages = Math.ceil(filteredItems().length / pageSize) || 1;
    if (currentPage < totalPages) {
      currentPage += 1;
      triggerListRender();
      list.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  markAll?.addEventListener('click', async () => {
    busy = true; render();
    try {
      await request('/notifications/read-all', { method: 'POST', body: '{}' });
      if (window.DLS?.success) window.DLS.success('Semua Dibaca', 'Seluruh notifikasi Anda telah ditandai sudah dibaca.');
      await refresh();
    } catch (error) {
      showMessage(error.message, true);
      if (window.DLS?.error) window.DLS.error('Gagal Menandai Semua Dibaca', error.message);
    } finally {
      busy = false; render();
    }
  });

  const firstTab = tabs.find((tab) => tab.dataset.filter === 'all');
  if (firstTab) firstTab.click();
  void refresh();
  window.addEventListener('dls_notifications_changed', () => { void refresh(); });
})();
