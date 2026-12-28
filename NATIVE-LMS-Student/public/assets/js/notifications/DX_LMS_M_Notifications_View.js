// Pure DOM rendering helpers for the student notification inbox.
(() => {
  'use strict';

  const labels = { announcement: 'Pengumuman', course: 'Course', assessment: 'Assessment', forum: 'Forum', system: 'System' };
  const icons = { announcement: 'campaign', course: 'school', assessment: 'assignment', forum: 'forum', system: 'settings' };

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

  // Splits notification body text into paragraph and bullet-list blocks plus a single-line preview snippet.
  function parseNotificationMessage(rawText) {
    const lines = String(rawText || '').replaceAll('\r\n', '\n').split('\n');
    const blocks = [];
    let textBuf = [];
    let bulletBuf = [];
    const flushText = () => {
      if (textBuf.length) {
        blocks.push({ type: 'text', value: textBuf.join('\n') });
        textBuf = [];
      }
    };
    const flushBullets = () => {
      if (bulletBuf.length) {
        blocks.push({ type: 'bullets', items: bulletBuf });
        bulletBuf = [];
      }
    };
    for (const rawLine of lines) {
      const clean = rawLine.trim();
      if (!clean) {
        flushText();
        flushBullets();
        continue;
      }
      const marker = clean[0];
      const hasBulletMarker = (marker === '•' || marker === '-' || marker === '*') && clean.length > 1 && /\s/.test(clean[1]);
      if (hasBulletMarker) {
        const body = clean.slice(1).trim();
        if (body) {
          flushText();
          bulletBuf.push(body);
          continue;
        }
      }
      flushBullets();
      textBuf.push(clean);
    }
    flushText();
    flushBullets();
    const previewSource = blocks.find((b) => b.type === 'text')?.value || blocks[0]?.items?.[0] || '';
    return { blocks, snippet: previewSource.replace(/\s+/g, ' ').trim() };
  }

  // Renders a single bullet row and highlights trailing pass/fail KKM tags as pills.
  function renderStructuredBullet(text) {
    const row = make(
      'div',
      'flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-3 py-2 text-xs dark:border-slate-700/70 dark:bg-slate-800/60'
    );
    const passMatch = /\((Lulus KKM)\)\s*$/i.exec(text);
    const failMatch = /\((Belum Mencapai KKM)\)\s*$/i.exec(text);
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

  // Wraps a card node in a horizontal swipe-left-to-delete container for mobile touch and mouse drag.
  function makeSwipeableCard(cardNode, onDelete, titleText) {
    if (typeof onDelete !== 'function') return cardNode;
    const outer = make('div', 'relative overflow-hidden rounded-2xl');
    outer.dataset.swipeDeleteContainer = 'true';

    const actionRail = make(
      'div',
      'pointer-events-none absolute inset-y-0 right-0 flex w-24 items-center justify-center bg-[#DC2626] opacity-0 transition-opacity'
    );
    actionRail.setAttribute('aria-hidden', 'true');

    const swipeDeleteBtn = make(
      'button',
      'flex size-full cursor-pointer flex-col items-center justify-center gap-1 px-2 text-xs font-bold text-white transition hover:bg-[#B91C1C]'
    );
    swipeDeleteBtn.type = 'button';
    swipeDeleteBtn.tabIndex = -1;
    swipeDeleteBtn.dataset.dlsActionIgnore = 'true';
    swipeDeleteBtn.dataset.swipeDeleteBtn = 'true';
    swipeDeleteBtn.setAttribute('aria-label', `Hapus notifikasi ${titleText || ''}`.trim());
    swipeDeleteBtn.append(iconEl('delete_outline', 'text-[19px]'), make('span', '', 'Hapus'));
    actionRail.append(swipeDeleteBtn);

    cardNode.style.touchAction = 'pan-y';
    cardNode.classList.add('relative');

    let offset = 0;
    let dragState = null;
    let suppressClickUntil = 0;

    function applyOffset(nextOffset, animate) {
      offset = nextOffset;
      cardNode.style.transition = animate ? 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
      cardNode.style.transform = nextOffset ? `translate3d(${nextOffset}px, 0, 0)` : '';
      const visible = nextOffset < -4;
      const open = nextOffset <= -48;
      actionRail.classList.toggle('opacity-0', !visible);
      actionRail.classList.toggle('pointer-events-none', !open);
      actionRail.setAttribute('aria-hidden', String(!open));
      swipeDeleteBtn.tabIndex = open ? 0 : -1;
    }

    swipeDeleteBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      applyOffset(0, true);
      void onDelete();
    });

    outer.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (event.target?.closest?.('button, a, input, select, textarea, [data-dls-action-ignore="true"]')) return;
      dragState = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startOffset: offset,
        axis: null,
      };
    });

    outer.addEventListener('pointermove', (event) => {
      if (!dragState || dragState.pointerId !== event.pointerId) return;
      const dx = event.clientX - dragState.startX;
      const dy = event.clientY - dragState.startY;
      if (dragState.axis === null) {
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
          dragState = null;
          return;
        }
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          dragState.axis = 'x';
          try { outer.setPointerCapture?.(event.pointerId); } catch {}
        } else {
          return;
        }
      }
      applyOffset(Math.max(-176, Math.min(0, dragState.startOffset + dx)), false);
    });

    function finishDrag(event) {
      if (!dragState || dragState.pointerId !== event.pointerId) return;
      const movedX = dragState.axis === 'x';
      dragState = null;
      if (!movedX) return;
      suppressClickUntil = Date.now() + 260;
      if (offset <= -148) {
        applyOffset(0, true);
        void onDelete();
      } else {
        applyOffset(offset <= -48 ? -96 : 0, true);
      }
    }

    outer.addEventListener('pointerup', finishDrag);
    outer.addEventListener('pointercancel', finishDrag);
    outer.addEventListener('click', (event) => {
      if (event.target?.closest?.('[data-swipe-delete-btn="true"]')) return;
      if (Date.now() < suppressClickUntil) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (offset < 0 && !event.target?.closest?.('button')) {
        event.preventDefault();
        event.stopPropagation();
        applyOffset(0, true);
      }
    }, true);

    outer.append(actionRail, cardNode);
    return outer;
  }

  function resolveNotificationImageUrl(apiBase, rawUrl) {
    if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
    const prefix = rawUrl.startsWith('/') ? '' : '/';
    return `${apiBase}${prefix}${rawUrl}`;
  }

  function buildCardHeader(item, { read, isExpanded, snippet, onToggle, onMarkRead }) {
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
    if (!read) topMeta.append(make('span', 'size-2 shrink-0 rounded-full bg-[#DC2626]'));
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
      const importantBadge = make(
        'span',
        'inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white',
        'Penting'
      );
      importantBadge.style.backgroundColor = '#c2410c';
      topMeta.append(importantBadge);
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
    summaryCol.append(make('p', 'mt-0.5 font-mono text-[11.5px] text-slate-600 dark:text-slate-400', timeText));

    if (!isExpanded && snippet) {
      summaryCol.append(make('p', 'mt-1 truncate text-xs text-slate-600 dark:text-slate-300', snippet));
    }
    headerRow.append(summaryCol);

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
        void onMarkRead(item.notification_id);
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

    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onToggle();
    });
    headerRow.addEventListener('click', onToggle);
    headerRow.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onToggle();
      }
    });
    return headerRow;
  }

  function buildCardDetailPanel(item, { read, blocks, apiBase, onMarkRead, onDelete }) {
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
        block.items.forEach((bText) => listWrap.append(renderStructuredBullet(bText)));
        detailPanel.append(listWrap);
      } else {
        // Ignore unrecognized message block types.
      }
    }

    if (item.image_url) {
      const imgWrap = make('div', 'max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900');
      const img = document.createElement('img');
      img.src = resolveNotificationImageUrl(apiBase, item.image_url);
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
      readButton.addEventListener('click', () => { void onMarkRead(item.notification_id); });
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
    deleteButton.addEventListener('click', () => { void onDelete(item.notification_id); });
    rightActions.append(deleteButton);

    footer.append(leftActions, rightActions);
    detailPanel.append(footer);
    return detailPanel;
  }

  // Builds an expandable accordion card for a single notification item.
  function renderCard(item, { read, isExpanded, apiBase, onToggle, onMarkRead, onDelete }) {
    const { blocks, snippet } = parseNotificationMessage(item.message || '');

    const card = make(
      'article',
      `overflow-hidden rounded-2xl border transition-colors ${
        read
          ? 'border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900'
          : 'border-red-200/90 border-l-4 border-l-[#DC2626] bg-red-50/25 dark:border-red-900/60 dark:border-l-[#DC2626] dark:bg-red-950/15'
      } shadow-xs`
    );

    card.append(buildCardHeader(item, { read, isExpanded, snippet, onToggle, onMarkRead }));
    if (isExpanded) {
      card.append(buildCardDetailPanel(item, { read, blocks, apiBase, onMarkRead, onDelete }));
    }

    return makeSwipeableCard(
      card,
      typeof onDelete === 'function' ? () => onDelete(item.notification_id) : null,
      item.title || 'Notifikasi'
    );
  }

  window.DlsNotifView = { make, renderCard };
})();

