(() => {
  'use strict';
  const apiBase = String(document.querySelector('meta[name="dls-api-base"]')?.content || '').replace(/\/$/, '');
  const list = document.getElementById('studentNotifications');
  if (!apiBase || !list) return;

  const search = document.getElementById('notificationSearch');
  const dateFilter = document.getElementById('notificationDate');
  const countLabel = document.getElementById('notificationResultCount');
  const unreadLabels = Array.from(document.querySelectorAll('[data-notification-unread-count]'));
  const markAll = document.getElementById('notificationMarkAll');
  const clearAll = document.getElementById('notificationClearAll');
  const toggleAllBtn = document.getElementById('notificationToggleAll');
  const pagContainer = document.getElementById('paginationContainer');
  const pageSizeSelect = document.getElementById('pageSizeSelect');
  const pageIndicator = document.getElementById('pageIndicator');
  const prevPageBtn = document.getElementById('prevPageBtn');
  const nextPageBtn = document.getElementById('nextPageBtn');
  const tabs = Array.from(document.querySelectorAll('.notification-filter'));
  const messageBox = document.getElementById('notificationMessage');
  const labels = { announcement: 'Pengumuman', course: 'Course', assessment: 'Assessment', forum: 'Forum', system: 'System' };
  const icons = { announcement: 'campaign', course: 'school', assessment: 'assignment', forum: 'forum', system: 'settings' };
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

  function make(tag, className, text = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = text;
    return node;
  }

  function iconEl(name, cls = 'text-[18px]') {
    const span = make('span', `material-symbols-outlined ${cls}`, name);
    span.setAttribute('aria-hidden', 'true');
    return span;
  }

  function isRead(item) { return item.is_read === true || item.is_read === 1; }
  function notifKey(item) { return String(item.notification_id ?? ''); }

  function parseNotificationMessage(rawText) {
    const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
    const blocks = [];
    let currentParagraph = [];
    let currentBullets = [];

    const flushParagraph = () => {
      if (currentParagraph.length) {
        blocks.push({ type: 'text', value: currentParagraph.join('\n').trim() });
        currentParagraph = [];
      }
    };
    const flushBullets = () => {
      if (currentBullets.length) {
        blocks.push({ type: 'bullets', items: currentBullets });
        currentBullets = [];
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushParagraph();
        flushBullets();
        continue;
      }
      if (/^[•\-\*]\s+/.test(line)) {
        flushParagraph();
        currentBullets.push(line.replace(/^[•\-\*]\s+/, '').trim());
      } else {
        flushBullets();
        currentParagraph.push(line);
      }
    }
    flushParagraph();
    flushBullets();

    const firstText = blocks.find(b => b.type === 'text')?.value || '';
    const snippetSource = firstText || (blocks[0]?.items?.[0] || '');
    const cleanSnippet = snippetSource.replace(/\s+/g, ' ').trim();
    return { blocks, snippet: cleanSnippet };
  }

  function renderStructuredBullet(text) {
    const row = make(
      'div',
      'flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-3 py-2 text-xs dark:border-slate-700/70 dark:bg-slate-800/60'
    );
    const passMatch = text.match(/\((Lulus KKM)\)\s*$/i);
    const failMatch = text.match(/\((Belum Mencapai KKM)\)\s*$/i);
    const badgeLabel = passMatch?.[1] || failMatch?.[1] || '';
    const mainText = badgeLabel ? text.slice(0, text.lastIndexOf(`(${badgeLabel})`)).trim() : text;

    row.append(make('span', 'font-medium text-slate-700 dark:text-slate-200 break-words', mainText));
    if (badgeLabel) {
      row.append(
        make(
          'span',
          `inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
            passMatch
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
          }`,
          badgeLabel
        )
      );
    }
    return row;
  }

  function resolveShortcut(item) {
    const text = `${item.title || ''} ${item.message || ''}`.toLowerCase();
    if (item.category === 'assessment' || /nilai|riwayat|pretest|post test|quiz/i.test(text)) {
      return { href: '?route=/student/nilai', label: 'Lihat Nilai', icon: 'grade' };
    }
    if (item.category === 'course') {
      return { href: '?route=/student/courses', label: 'Buka My Course', icon: 'school' };
    }
    return null;
  }

  function filteredItems() {
    const term = (search?.value || '').trim().toLocaleLowerCase('id');
    const day = dateFilter?.value || '';
    return notifications.filter(item => {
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

  function renderCard(item) {
    const read = isRead(item);
    const idKey = notifKey(item);
    const isExpanded = expandedIds.has(idKey);
    const { blocks, snippet } = parseNotificationMessage(item.message || '');

    const card = make(
      'article',
      `overflow-hidden rounded-2xl border transition-colors ${
        read
          ? 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900'
          : 'border-red-200/90 border-l-4 border-l-[#DC2626] bg-red-50/25 dark:border-red-900/60 dark:border-l-[#DC2626] dark:bg-red-950/15'
      } shadow-xs`
    );

    // Compact Accordion Header Row
    const headerRow = make(
      'div',
      'flex cursor-pointer items-start gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
    );
    headerRow.setAttribute('role', 'button');
    headerRow.setAttribute('tabindex', '0');
    headerRow.setAttribute('aria-expanded', String(isExpanded));

    const thumb = make(
      'div',
      `mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl ${
        read
          ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
          : 'bg-red-100/80 text-[#DC2626] dark:bg-red-950/60 dark:text-red-300'
      }`
    );
    thumb.append(iconEl(icons[item.category] || 'notifications', 'text-[19px]'));
    headerRow.append(thumb);

    const summaryCol = make('div', 'min-w-0 flex-1');
    const topMeta = make('div', 'flex flex-wrap items-center gap-1.5');
    if (!read) {
      topMeta.append(make('span', 'size-2 shrink-0 rounded-full bg-[#DC2626]'));
    }
    topMeta.append(
      make(
        'h2',
        `min-w-0 break-words text-[14px] leading-snug ${
          read ? 'font-semibold text-slate-800 dark:text-slate-100' : 'font-bold text-slate-900 dark:text-white'
        }`,
        item.title || 'Notifikasi'
      )
    );
    if (item.priority === 'important') {
      topMeta.append(
        make(
          'span',
          'inline-flex shrink-0 items-center rounded-md bg-orange-500 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white',
          'Penting'
        )
      );
    }
    topMeta.append(
      make(
        'span',
        'inline-flex shrink-0 items-center rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300',
        labels[item.category] || 'Notifikasi'
      )
    );
    summaryCol.append(topMeta);

    const sender = item.sender_name ? `Dari ${item.sender_name} · ` : '';
    const date = new Date(item.created_at);
    const timeText = sender + (Number.isNaN(date.valueOf()) ? '' : date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }));
    summaryCol.append(make('p', 'mt-0.5 font-mono text-[11.5px] text-slate-400 dark:text-slate-500', timeText));

    if (!isExpanded && snippet) {
      summaryCol.append(
        make(
          'p',
          'mt-1 truncate text-xs text-slate-500 dark:text-slate-400',
          snippet
        )
      );
    }
    headerRow.append(summaryCol);

    // Compact Right Controls (Toggle Hide/Show + quick unread/delete icons)
    const controls = make('div', 'flex shrink-0 items-center gap-1.5 self-center');
    controls.dataset.dlsActionIgnore = 'true';

    if (!read) {
      const quickReadBtn = make(
        'button',
        'hidden sm:inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-red-200/80 bg-white text-[#DC2626] transition hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-800 dark:text-red-300 dark:hover:bg-red-950/60'
      );
      quickReadBtn.type = 'button';
      quickReadBtn.title = 'Tandai sudah dibaca';
      quickReadBtn.setAttribute('aria-label', 'Tandai sudah dibaca');
      quickReadBtn.dataset.dlsActionIgnore = 'true';
      quickReadBtn.append(iconEl('done', 'text-[17px]'));
      quickReadBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        markRead(item.notification_id);
      });
      controls.append(quickReadBtn);
    }

    const toggleBtn = make(
      'button',
      `inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
        isExpanded
          ? 'border-red-200 bg-red-50 text-[#DC2626] dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white'
      }`
    );
    toggleBtn.type = 'button';
    toggleBtn.dataset.dlsActionIgnore = 'true';
    toggleBtn.setAttribute('aria-expanded', String(isExpanded));
    toggleBtn.append(
      make('span', 'hidden sm:inline', isExpanded ? 'Tutup' : 'Detail'),
      iconEl(isExpanded ? 'expand_less' : 'expand_more', 'text-[17px]')
    );
    controls.append(toggleBtn);
    headerRow.append(controls);

    const toggleCard = () => {
      if (expandedIds.has(idKey)) expandedIds.delete(idKey);
      else expandedIds.add(idKey);
      render();
    };
    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleCard();
    });
    headerRow.addEventListener('click', toggleCard);
    headerRow.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleCard();
      }
    });

    card.append(headerRow);

    // Collapsible Content Panel
    if (isExpanded) {
      const detailPanel = make(
        'div',
        'space-y-3 border-t border-slate-100 bg-slate-50/50 px-4 pb-4 pt-3.5 sm:pl-[64px] dark:border-slate-800 dark:bg-slate-950/30'
      );

      for (const block of blocks) {
        if (block.type === 'text') {
          detailPanel.append(
            make(
              'p',
              'whitespace-pre-line break-words text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-300',
              block.value
            )
          );
        } else if (block.type === 'bullets') {
          const listWrap = make('div', 'space-y-1.5');
          block.items.forEach(bText => listWrap.append(renderStructuredBullet(bText)));
          detailPanel.append(listWrap);
        }
      }

      if (item.image_url) {
        const imgWrap = make('div', 'max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900');
        const img = document.createElement('img');
        const rawUrl = item.image_url;
        const fullImgUrl = /^https?:\/\//i.test(rawUrl)
          ? rawUrl
          : `${apiBase}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
        img.src = fullImgUrl;
        img.alt = item.title || 'Lampiran notifikasi';
        img.className = 'max-h-56 w-full object-contain';
        img.loading = 'lazy';
        imgWrap.append(img);
        detailPanel.append(imgWrap);
      }

      const footer = make('div', 'flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800');
      const leftActions = make('div', 'flex flex-wrap items-center gap-2');
      leftActions.dataset.dlsActionIgnore = 'true';

      const shortcut = resolveShortcut(item);
      if (shortcut) {
        const link = make(
          'a',
          'inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#DC2626] px-3 text-xs font-bold !text-white shadow-2xs transition hover:bg-[#B91C1C] hover:!text-white'
        );
        link.href = shortcut.href;
        link.append(iconEl(shortcut.icon, 'text-[15px] !text-white'), make('span', '', shortcut.label));
        leftActions.append(link);
      }

      if (!read) {
        const readButton = make(
          'button',
          'inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-semibold text-[#DC2626] transition hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
        );
        readButton.type = 'button';
        readButton.dataset.dlsActionIgnore = 'true';
        readButton.append(iconEl('done', 'text-[15px]'), make('span', '', 'Tandai dibaca'));
        readButton.addEventListener('click', () => markRead(item.notification_id));
        leftActions.append(readButton);
      }

      const rightActions = make('div', 'flex items-center gap-2');
      rightActions.dataset.dlsActionIgnore = 'true';
      const deleteButton = make(
        'button',
        'inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-[#DC2626] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-red-900/60 dark:hover:text-red-300'
      );
      deleteButton.type = 'button';
      deleteButton.dataset.dlsActionIgnore = 'true';
      deleteButton.setAttribute('aria-label', `Hapus notifikasi ${item.title || ''}`.trim());
      deleteButton.append(iconEl('delete_outline', 'text-[15px]'), make('span', '', 'Hapus'));
      deleteButton.addEventListener('click', () => deleteNotification(item.notification_id));
      rightActions.append(deleteButton);

      footer.append(leftActions, rightActions);
      detailPanel.append(footer);
      card.append(detailPanel);
    }

    return card;
  }

  function render() {
    const result = filteredItems();
    const pageSize = Number(pageSizeSelect?.value) || 15;
    const totalPages = Math.ceil(result.length / pageSize) || 1;
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const start = (currentPage - 1) * pageSize;
    const end = start + pageSize;
    const shown = result.slice(start, end);

    list.replaceChildren();
    if (!shown.length) {
      const empty = make('div', 'rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900');
      empty.append(make('p', 'font-semibold text-slate-900 dark:text-white', notifications.length ? 'Tidak ada hasil' : 'Belum ada notifikasi'));
      empty.append(make('p', 'mt-1 text-sm text-slate-500 dark:text-slate-400', notifications.length ? 'Coba kata kunci atau kategori lain.' : 'Notifikasi baru akan muncul di sini.'));
      list.append(empty);
    } else {
      shown.forEach(item => list.append(renderCard(item)));
    }

    if (countLabel) {
      countLabel.textContent = result.length
        ? `Menampilkan ${start + 1}–${start + shown.length} dari ${result.length} notifikasi`
        : `${notifications.length} notifikasi`;
    }

    if (toggleAllBtn) {
      const shownKeys = shown.map(notifKey).filter(Boolean);
      const allOpen = shownKeys.length > 0 && shownKeys.every(k => expandedIds.has(k));
      toggleAllBtn.disabled = shownKeys.length === 0;
      const ico = toggleAllBtn.querySelector('.material-symbols-outlined');
      const lbl = toggleAllBtn.querySelector('span:last-child');
      if (ico) ico.textContent = allOpen ? 'unfold_less' : 'unfold_more';
      if (lbl) lbl.textContent = allOpen ? 'Tutup Semua' : 'Buka Semua';
    }

    if (pagContainer) {
      if (result.length > pageSize) {
        pagContainer.classList.remove('hidden');
        if (pageIndicator) pageIndicator.textContent = `Halaman ${currentPage} dari ${totalPages}`;
        if (prevPageBtn) prevPageBtn.disabled = currentPage === 1;
        if (nextPageBtn) nextPageBtn.disabled = currentPage === totalPages;
      } else {
        pagContainer.classList.add('hidden');
      }
    }

    const unread = notifications.filter(item => !isRead(item)).length;
    unreadLabels.forEach(el => { el.textContent = String(unread); });
    if (markAll) markAll.disabled = busy || unread === 0;
    if (clearAll) clearAll.disabled = busy || notifications.length === 0;
  }

  toggleAllBtn?.addEventListener('click', () => {
    const result = filteredItems();
    const pageSize = Number(pageSizeSelect?.value) || 15;
    const start = (currentPage - 1) * pageSize;
    const shownKeys = result.slice(start, start + pageSize).map(notifKey).filter(Boolean);
    if (!shownKeys.length) return;
    const allOpen = shownKeys.every(k => expandedIds.has(k));
    shownKeys.forEach(k => {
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
    if (typeof window.dlsScheduleListSwap === 'function') {
      window.dlsScheduleListSwap(render, 110);
    } else {
      render();
    }
  }

  tabs.forEach(tab => tab.addEventListener('click', () => {
    activeFilter = tab.dataset.filter || 'all';
    currentPage = 1;
    tabs.forEach(item => {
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

  pageSizeSelect?.addEventListener('change', () => {
    currentPage = 1;
    triggerListRender();
  });

  prevPageBtn?.addEventListener('click', () => {
    if (currentPage > 1) {
      currentPage--;
      triggerListRender();
      list.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  nextPageBtn?.addEventListener('click', () => {
    const pageSize = Number(pageSizeSelect?.value) || 15;
    const totalPages = Math.ceil(filteredItems().length / pageSize) || 1;
    if (currentPage < totalPages) {
      currentPage++;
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
    }
    finally { busy = false; render(); }
  });

  const firstTab = tabs.find(tab => tab.dataset.filter === 'all');
  if (firstTab) firstTab.click();
  refresh();
  window.addEventListener('dls_notifications_changed', refresh);
})();
