(() => {
  'use strict';
  const root = document.querySelector('[data-forum-view]');
  if (!root) return;

  const apiBase = String(window.DLS_FORUM_API_BASE || '').replace(/\/$/, '');
  const courseCode = root.dataset.courseCode || '';
  const sessionCode = root.dataset.sessionCode || '';
  const threadId = root.dataset.threadId || '';
  const readOnly = root.dataset.readOnly === 'true';
  const locked = root.dataset.locked === 'true';
  const view = root.dataset.forumView;
  const categoryUrl = root.dataset.categoryUrl || '?route=/student/courses';
  const currentUserName = root.dataset.currentUserName || 'Anda';
  const sessionPath = `/forum/courses/${encodeURIComponent(courseCode)}/sessions/${encodeURIComponent(sessionCode)}`;

  let forumOpen = false;
  let eventSource = null;
  let categoryPage = 1;
  let cachedThreads = [];
  let categorySearch = '';
  let categorySort = 'latest';
  let replySort = 'oldest'; // oldest | newest | popular | instructor
  let cachedThreadPayload = null;
  let replyComposerRef = null;

  const roleName = (role) => (role === 'teacher' ? 'Pengajar' : role === 'admin' ? 'Admin' : 'Student');
  const dateText = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.valueOf())
      ? ''
      : date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
  };
  const formatBytes = (bytes) => {
    const num = Number(bytes || 0);
    if (!num) return '';
    if (num < 1024) return `${num} B`;
    if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
    return `${(num / (1024 * 1024)).toFixed(2)} MB`;
  };

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function icon(name, className = 'text-[16px]') {
    const span = make('span', `material-symbols-outlined ${className}`, name);
    span.setAttribute('aria-hidden', 'true');
    return span;
  }

  async function request(path, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set('Accept', 'application/json');
    if (options.body && !(options.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
    const response = await window.dlsFetch(`${apiBase}${path}`, {
      ...options,
      headers,
      credentials: 'include'
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result?.error?.message || 'Permintaan forum gagal.');
    return result;
  }

  function showMessage(text, kind = 'error') {
    const box = root.querySelector('[data-forum-message]');
    if (box) {
      if (!text) {
        box.hidden = true;
      } else if (kind === 'error') {
        box.hidden = false;
        box.textContent = text;
        box.className = 'mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300';
      } else {
        box.hidden = true;
      }
    }
    if (!text || !window.DLS) return;
    if (kind === 'error') {
      window.DLS.error('Gagal Memproses Forum', text);
    } else if (window.DLS.toast) {
      window.DLS.toast('success', text);
    } else {
      window.DLS.success('Berhasil', text);
    }
  }

  function updateStatusBadges() {
    const badges = document.querySelectorAll('[data-forum-status]');
    badges.forEach((statusEl) => {
      statusEl.replaceChildren();
      if (readOnly) {
        statusEl.className = 'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
        statusEl.append(icon('archive', 'text-[14px]'), make('span', '', 'Arsip · Hanya Baca'));
      } else if (forumOpen) {
        statusEl.className = 'inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300';
        const dot = make('span', 'size-1.5 rounded-full bg-emerald-500');
        dot.setAttribute('aria-hidden', 'true');
        statusEl.append(dot, make('span', '', 'Forum Dibuka'));
      } else {
        statusEl.className = 'inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300';
        statusEl.append(icon('lock', 'text-[14px]'), make('span', '', 'Forum Ditutup'));
      }
    });
  }

  function openLightbox(src, alt) {
    if (window.DLS_IMAGE_PREVIEW && typeof window.DLS_IMAGE_PREVIEW.open === 'function') {
      window.DLS_IMAGE_PREVIEW.open(src, alt || 'Lampiran diskusi');
      return;
    }
    const overlay = make(
      'div',
      'fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs'
    );
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');

    const closeBtn = make(
      'button',
      'absolute right-4 top-4 grid size-10 cursor-pointer place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25'
    );
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Tutup gambar');
    closeBtn.append(icon('close', 'text-[22px]'));

    const img = document.createElement('img');
    img.src = src;
    img.alt = alt || 'Lampiran diskusi';
    img.className = 'max-h-[88vh] max-w-[92vw] rounded-2xl border border-white/15 bg-slate-900 object-contain shadow-2xl';

    const close = () => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close();
    };
    closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close();
    });
    document.addEventListener('keydown', onKey);

    overlay.append(closeBtn, img);
    document.body.append(overlay);
  }

  function renderAttachment(path, alt) {
    if (!path) return null;
    const src = `${apiBase}${path}`;
    const wrap = make('div', 'mt-3 inline-block max-w-full overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50');
    const trigger = make('button', 'group relative block cursor-zoom-in overflow-hidden text-left');
    trigger.type = 'button';
    trigger.setAttribute('aria-label', 'Perbesar gambar lampiran');

    const image = document.createElement('img');
    image.crossOrigin = 'use-credentials';
    image.src = src;
    image.alt = alt || 'Lampiran diskusi';
    image.loading = 'lazy';
    image.className = 'max-h-[340px] w-auto max-w-full object-contain transition duration-200 group-hover:scale-[1.01]';

    const hint = make(
      'span',
      'pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-1 text-[10px] font-semibold text-white opacity-0 transition group-hover:opacity-100'
    );
    hint.append(icon('zoom_in', 'text-[13px]'), make('span', '', 'Perbesar'));

    trigger.addEventListener('click', () => openLightbox(src, alt));
    trigger.append(image, hint);
    wrap.append(trigger);
    return wrap;
  }

  function authorAvatar(name, role) {
    const initial = Array.from((name || 'U').trim())[0]?.toLocaleUpperCase('id') || 'U';
    const tone =
      role === 'teacher'
        ? 'bg-indigo-600 text-white ring-indigo-200 dark:ring-indigo-900'
        : role === 'admin'
          ? 'bg-slate-800 text-white ring-slate-200 dark:ring-slate-700'
          : 'bg-gradient-to-br from-[#DC2626] to-[#B91C1C] text-white ring-red-100 dark:ring-red-950';
    return make(
      'span',
      `grid size-10 shrink-0 place-items-center rounded-xl text-sm font-bold ring-2 ${tone}`,
      initial
    );
  }

  function roleBadge(role) {
    if (role === 'teacher') {
      const badge = make(
        'span',
        'inline-flex shrink-0 items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10.5px] font-bold text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300'
      );
      badge.append(icon('verified', 'text-[12px]'), make('span', '', 'Pengajar'));
      return badge;
    }
    if (role === 'admin') {
      const badge = make(
        'span',
        'inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10.5px] font-bold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300'
      );
      badge.append(icon('shield_person', 'text-[12px]'), make('span', '', 'Admin'));
      return badge;
    }
    return make(
      'span',
      'inline-flex shrink-0 items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
      'Student'
    );
  }

  async function like(targetType, targetId) {
    if (readOnly) return;
    try {
      await request('/forum/likes', { method: 'POST', body: JSON.stringify({ targetType, targetId }) });
      await refresh({ preserveComposer: true });
    } catch (error) {
      showMessage(error.message);
    }
  }

  function createLikeButton(type, id, count, liked) {
    const btn = make(
      'button',
      `inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 ${
        liked
          ? 'border-red-200 bg-red-50 text-[#DC2626] dark:border-red-800/70 dark:bg-red-950/50 dark:text-red-300'
          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-red-200 hover:bg-red-50/70 hover:text-[#DC2626] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
      }`
    );
    btn.type = 'button';
    btn.disabled = readOnly;
    btn.append(icon(liked ? 'thumb_up' : 'thumb_up_off_alt', 'text-[15px]'), make('span', 'tabular-nums', `${count || 0} Suka`));
    btn.addEventListener('click', () => like(type, id));
    return btn;
  }

  /**
   * Shared modern drag-and-drop image picker with thumbnail preview & clear button.
   * Replaces ugly browser default "Choose File No file chosen".
   */
  function createImageDropzone(inputName = 'image') {
    let previewUrl = '';
    const wrapper = make('div', 'space-y-2');

    const input = document.createElement('input');
    input.type = 'file';
    input.name = inputName;
    input.accept = 'image/jpeg,image/png,image/gif,image/webp';
    input.className = 'sr-only';

    const dropBar = make(
      'div',
      'flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/80 px-3.5 py-2.5 transition hover:border-[#DC2626]/60 hover:bg-red-50/30 dark:border-slate-700 dark:bg-slate-800/50'
    );

    const pickBtn = make(
      'button',
      'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-red-300 hover:text-[#DC2626] dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200'
    );
    pickBtn.type = 'button';
    pickBtn.append(icon('add_photo_alternate', 'text-[16px] text-[#DC2626]'), make('span', '', 'Lampirkan Gambar'));

    const hint = make('span', 'text-[11px] text-slate-500 dark:text-slate-400', 'JPG, PNG, WEBP, GIF · maks. 5 MB');
    dropBar.append(pickBtn, hint);

    const previewCard = make(
      'div',
      'hidden flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800'
    );
    const previewLeft = make('div', 'flex min-w-0 items-center gap-3');
    const thumb = document.createElement('img');
    thumb.alt = 'Pratinjau gambar';
    thumb.className = 'size-12 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700';
    const fileInfo = make('div', 'min-w-0');
    const fileNameEl = make('p', 'truncate text-xs font-semibold text-slate-800 dark:text-slate-100');
    const fileSizeEl = make('p', 'text-[10.5px] text-slate-500 dark:text-slate-400');
    fileInfo.append(fileNameEl, fileSizeEl);
    previewLeft.append(thumb, fileInfo);

    const removeBtn = make(
      'button',
      'inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700 transition hover:bg-red-100 dark:border-red-800/60 dark:bg-red-950/50 dark:text-red-300'
    );
    removeBtn.type = 'button';
    removeBtn.append(icon('close', 'text-[14px]'), make('span', '', 'Hapus'));

    previewCard.append(previewLeft, removeBtn);

    function syncPreview() {
      const f = input.files && input.files[0];
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        previewUrl = '';
      }
      if (!f) {
        previewCard.classList.add('hidden');
        dropBar.classList.remove('hidden');
        return;
      }
      previewUrl = URL.createObjectURL(f);
      thumb.src = previewUrl;
      fileNameEl.textContent = f.name;
      fileSizeEl.textContent = formatBytes(f.size);
      previewCard.classList.remove('hidden');
      dropBar.classList.add('hidden');
    }

    function clearFile() {
      input.value = '';
      syncPreview();
    }

    pickBtn.addEventListener('click', () => input.click());
    input.addEventListener('change', syncPreview);
    removeBtn.addEventListener('click', clearFile);

    dropBar.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropBar.classList.add('border-[#DC2626]', 'bg-red-50/40');
    });
    dropBar.addEventListener('dragleave', () => {
      dropBar.classList.remove('border-[#DC2626]', 'bg-red-50/40');
    });
    dropBar.addEventListener('drop', (e) => {
      e.preventDefault();
      dropBar.classList.remove('border-[#DC2626]', 'bg-red-50/40');
      const dropped = e.dataTransfer?.files?.[0];
      if (dropped && /^image\/(jpeg|png|gif|webp)$/i.test(dropped.type)) {
        const dt = new DataTransfer();
        dt.items.add(dropped);
        input.files = dt.files;
        syncPreview();
      }
    });

    wrapper.append(input, dropBar, previewCard);
    return { element: wrapper, input, clear: clearFile };
  }

  function renderHeroThread(thread, replyCount, onFocusReply) {
    const card = make(
      'article',
      'overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900'
    );
    card.append(make('div', 'h-1 w-full bg-gradient-to-r from-[#DC2626] via-[#EF4444] to-amber-500'));

    const bodyWrap = make('div', 'p-5 sm:p-6');
    const author = thread.author_name || thread.author_npk || 'Pengguna';

    // Top author & status row
    const topRow = make('div', 'flex flex-wrap items-start justify-between gap-3');
    const authorBox = make('div', 'flex min-w-0 items-center gap-3');
    authorBox.append(authorAvatar(author, thread.author_role));

    const metaCol = make('div', 'min-w-0');
    const nameRow = make('div', 'flex flex-wrap items-center gap-1.5');
    nameRow.append(make('span', 'text-sm font-bold text-slate-900 dark:text-white', author));
    nameRow.append(roleBadge(thread.author_role));
    metaCol.append(nameRow);
    metaCol.append(make('time', 'mt-0.5 block text-[11.5px] text-slate-500 dark:text-slate-400', dateText(thread.created_at)));
    authorBox.append(metaCol);

    const threadStatePill =
      thread.status === 'locked'
        ? (() => {
            const p = make('span', 'inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300');
            p.append(icon('lock', 'text-[13px]'), make('span', '', 'Terkunci'));
            return p;
          })()
        : (() => {
            const p = make('span', 'inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300');
            p.append(icon('forum', 'text-[13px]'), make('span', '', 'Topik Aktif'));
            return p;
          })();

    topRow.append(authorBox, threadStatePill);
    bodyWrap.append(topRow);

    // Title & Prose
    bodyWrap.append(make('h1', 'mt-4 break-words text-lg font-bold leading-snug text-slate-900 sm:text-xl dark:text-white', thread.title || 'Diskusi'));
    bodyWrap.append(make('p', 'mt-2.5 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-slate-700 dark:text-slate-300', thread.body || ''));

    const attachment = renderAttachment(thread.attachment_path, 'Gambar lampiran topik');
    if (attachment) bodyWrap.append(attachment);

    // Footer toolbar
    const footer = make('div', 'mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800');
    const leftActions = make('div', 'flex flex-wrap items-center gap-2');
    leftActions.append(createLikeButton('thread', thread.thread_id, thread.likes_count, thread.liked_by_me));

    const replyChip = make('span', 'inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300');
    replyChip.append(icon('chat_bubble_outline', 'text-[15px]'), make('span', '', `${replyCount || 0} Balasan`));
    leftActions.append(replyChip);
    footer.append(leftActions);

    if (!readOnly && thread.status === 'visible' && forumOpen && onFocusReply) {
      const jumpBtn = make(
        'button',
        'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-slate-900 px-3.5 text-xs font-bold !text-white transition hover:bg-[#DC2626] hover:!text-white dark:bg-slate-700 dark:hover:bg-[#DC2626]'
      );
      jumpBtn.type = 'button';
      jumpBtn.append(icon('reply', 'text-[15px]'), make('span', '', 'Balas Topik'));
      jumpBtn.addEventListener('click', onFocusReply);
      footer.append(jumpBtn);
    }

    bodyWrap.append(footer);
    card.append(bodyWrap);
    return card;
  }

  function renderReplyCard(reply) {
    const isStaff = reply.author_role === 'teacher' || reply.author_role === 'admin';
    const card = make(
      'article',
      `relative rounded-xl border p-4 transition ${
        isStaff
          ? 'border-indigo-200/80 bg-indigo-50/35 dark:border-indigo-800/60 dark:bg-indigo-950/20'
          : 'border-slate-200/70 bg-slate-50/45 dark:border-slate-800 dark:bg-slate-800/35'
      }`
    );

    const author = reply.author_name || reply.author_npk || 'Pengguna';
    const top = make('div', 'flex flex-wrap items-start justify-between gap-2');
    const left = make('div', 'flex min-w-0 items-center gap-2.5');
    left.append(authorAvatar(author, reply.author_role));

    const meta = make('div', 'min-w-0');
    const nameRow = make('div', 'flex flex-wrap items-center gap-1.5');
    nameRow.append(make('strong', 'text-[13.5px] font-bold text-slate-900 dark:text-white', author));
    nameRow.append(roleBadge(reply.author_role));
    if (isStaff) {
      const pick = make('span', 'inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300');
      pick.append(icon('check_circle', 'text-[12px]'), make('span', '', 'Respon Pengajar'));
      nameRow.append(pick);
    }
    meta.append(nameRow);
    meta.append(make('time', 'block text-[11px] text-slate-500 dark:text-slate-400', dateText(reply.created_at)));
    left.append(meta);
    top.append(left);
    card.append(top);

    card.append(make('p', 'mt-3 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-200', reply.body || ''));

    const attachment = renderAttachment(reply.attachment_path, 'Lampiran balasan');
    if (attachment) card.append(attachment);

    const actions = make('div', 'mt-3 flex items-center justify-between gap-2 border-t border-slate-200/60 pt-2.5 dark:border-slate-700/60');
    actions.append(createLikeButton('reply', reply.reply_id, reply.likes_count, reply.liked_by_me));
    card.append(actions);

    return card;
  }

  function makeReplyForm(thread) {
    const box = make(
      'div',
      'mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5 dark:border-slate-700 dark:bg-slate-900'
    );
    const header = make('div', 'mb-3 flex items-center justify-between gap-2');
    const left = make('div', 'flex items-center gap-2');
    left.append(icon('edit_note', 'text-[19px] text-[#DC2626]'), make('span', 'text-xs font-bold text-slate-800 dark:text-slate-100', `Tulis Balasan sebagai ${currentUserName}`));
    const counter = make('span', 'font-mono text-[11px] text-slate-400', '0 / 2000');
    header.append(left, counter);

    const form = document.createElement('form');
    form.className = 'space-y-3';
    form.setAttribute('data-forum-reply-form', 'true');
    form.setAttribute('data-persist-form', 'true');

    const textarea = document.createElement('textarea');
    textarea.name = 'body';
    textarea.required = true;
    textarea.maxLength = 2000;
    textarea.rows = 3;
    textarea.placeholder = 'Tulis tanggapan, jawaban, atau pertanyaan lanjutan...';
    textarea.className = 'w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#DC2626] focus:bg-white focus:ring-2 focus:ring-red-500/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';
    textarea.addEventListener('input', () => {
      counter.textContent = `${textarea.value.length} / 2000`;
    });

    const dropzone = createImageDropzone('image');

    const footer = make('div', 'flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-between');
    const hint = make('span', 'text-[11px] text-slate-400 hidden sm:inline', 'Tip: Tekan Ctrl + Enter untuk mengirim');
    const submit = make(
      'button',
      'inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#DC2626] px-5 text-xs font-bold text-white shadow-xs transition hover:bg-[#B91C1C] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto'
    );
    submit.type = 'submit';
    submit.append(icon('send', 'text-[16px]'), make('span', '', 'Kirim Balasan'));

    footer.append(hint, submit);
    form.append(textarea, dropzone.element, footer);

    textarea.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !submit.disabled) {
        e.preventDefault();
        form.requestSubmit();
      }
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!textarea.value.trim()) {
        showMessage('Isi balasan tidak boleh kosong.', 'error');
        textarea.focus();
        return;
      }
      submit.disabled = true;
      const labelSpan = submit.querySelector('span:last-child');
      const prevLabel = labelSpan?.textContent || 'Kirim Balasan';
      if (labelSpan) labelSpan.textContent = 'Mengirim...';
      try {
        await request(`/forum/threads/${thread.thread_id}/replies`, {
          method: 'POST',
          body: await formBody(form, ['body'])
        });
        if (window.DLS_FORM_PERSIST?.clearForm) window.DLS_FORM_PERSIST.clearForm(form);
        form.reset();
        dropzone.clear();
        counter.textContent = '0 / 2000';
        showMessage('Balasan terkirim.', 'success');
        await refresh({ preserveComposer: false });
      } catch (error) {
        showMessage(error.message);
      } finally {
        submit.disabled = false;
        if (labelSpan) labelSpan.textContent = prevLabel;
      }
    });

    box.append(header, form);
    return {
      element: box,
      textarea,
      threadId: thread.thread_id,
      getDraft: () => textarea.value,
      setDraft: (val) => {
        textarea.value = val;
        counter.textContent = `${val.length} / 2000`;
      }
    };
  }

  function sortedReplies(list) {
    const arr = [...(list || [])];
    if (replySort === 'newest') {
      return arr.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }
    if (replySort === 'popular') {
      return arr.sort((a, b) => Number(b.likes_count || 0) - Number(a.likes_count || 0) || new Date(a.created_at) - new Date(b.created_at));
    }
    if (replySort === 'instructor') {
      return arr.filter((r) => r.author_role === 'teacher' || r.author_role === 'admin');
    }
    return arr.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  }

  let threadHosts = null;

  function renderThreadView(data, { preserveComposer = true } = {}) {
    cachedThreadPayload = data;
    const area = root.querySelector('[data-thread-content]');
    if (!area) throw new Error('Area isi diskusi tidak tersedia. Muat ulang halaman.');
    if (!data.thread) throw new Error('Diskusi tidak ditemukan.');

    const canReply = !readOnly && data.thread.status === 'visible' && forumOpen;
    const reuseMountedThread = Boolean(
      preserveComposer &&
      canReply &&
      threadHosts &&
      threadHosts.threadId === data.thread.thread_id &&
      area.contains(threadHosts.repliesCard) &&
      replyComposerRef &&
      replyComposerRef.threadId === data.thread.thread_id &&
      threadHosts.composerSlot.contains(replyComposerRef.element)
    );

    const focusComposer = () => {
      if (!replyComposerRef) return;
      replyComposerRef.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => replyComposerRef?.textarea?.focus(), 200);
    };

    const heroCard = renderHeroThread(data.thread, data.replies.length, canReply ? focusComposer : null);

    const repliesHeader = make('div', 'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between');
    const titleWrap = make('div', 'flex items-center gap-2');
    titleWrap.append(
      icon('forum', 'text-[20px] text-[#DC2626]'),
      make('h2', 'text-base font-bold text-slate-900 dark:text-white', `Balasan (${data.replies.length})`)
    );

    const hasInstructorReply = (data.replies || []).some((r) => r.author_role === 'teacher' || r.author_role === 'admin');
    const sortBar = make(
      'div',
      'inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50 p-1 text-[11px] dark:border-slate-700 dark:bg-slate-800/60'
    );
    sortBar.dataset.dlsActionIgnore = 'true';
    const sortOptions = [
      { id: 'oldest', label: 'Terlama' },
      { id: 'newest', label: 'Terbaru' },
      { id: 'popular', label: 'Terpopuler' },
      ...(hasInstructorReply ? [{ id: 'instructor', label: 'Dari Pengajar' }] : [])
    ];
    sortOptions.forEach((opt) => {
      const active = replySort === opt.id;
      const btn = make(
        'button',
        `cursor-pointer rounded-lg px-2.5 py-1 transition ${
          active
            ? 'bg-white font-bold text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white'
            : 'font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
        }`,
        opt.label
      );
      btn.type = 'button';
      btn.dataset.dlsActionIgnore = 'true';
      btn.addEventListener('click', () => {
        replySort = opt.id;
        if (cachedThreadPayload) renderThreadView(cachedThreadPayload, { preserveComposer: true });
      });
      sortBar.append(btn);
    });

    repliesHeader.append(titleWrap, sortBar);

    const visibleReplies = sortedReplies(data.replies);
    const replyList = make('div', 'mt-4 space-y-3 border-l-2 border-slate-200/80 pl-3.5 sm:pl-5 dark:border-slate-700/80');
    if (!visibleReplies.length) {
      replyList.append(
        make(
          'p',
          'py-4 text-xs font-medium text-slate-500 dark:text-slate-400',
          replySort === 'instructor' ? 'Belum ada balasan dari Pengajar / Admin.' : 'Belum ada balasan. Jadilah yang pertama menanggapi!'
        )
      );
    } else {
      visibleReplies.forEach((reply) => replyList.append(renderReplyCard(reply)));
    }

    if (reuseMountedThread) {
      threadHosts.heroSlot.replaceChildren(heroCard);
      threadHosts.repliesListSlot.replaceChildren(repliesHeader, replyList);
      return;
    }

    const savedDraft = preserveComposer && replyComposerRef ? replyComposerRef.getDraft() : '';
    const wasFocused = preserveComposer && replyComposerRef && document.activeElement === replyComposerRef.textarea;

    area.replaceChildren();
    const heroSlot = make('div', '');
    heroSlot.append(heroCard);

    const repliesCard = make(
      'section',
      'rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900'
    );
    const repliesListSlot = make('div', '');
    repliesListSlot.append(repliesHeader, replyList);
    repliesCard.append(repliesListSlot);

    const composerSlot = make('div', '');
    if (canReply) {
      if (preserveComposer && replyComposerRef && replyComposerRef.threadId === data.thread.thread_id) {
        composerSlot.append(replyComposerRef.element);
      } else {
        replyComposerRef = makeReplyForm(data.thread);
        if (savedDraft) replyComposerRef.setDraft(savedDraft);
        composerSlot.append(replyComposerRef.element);
      }
      repliesCard.append(composerSlot);
      threadHosts = { threadId: data.thread.thread_id, heroSlot, repliesCard, repliesListSlot, composerSlot };
      if (wasFocused) setTimeout(() => replyComposerRef?.textarea?.focus(), 0);
    } else {
      replyComposerRef = null;
      threadHosts = null;
      const lockedNote = make(
        'div',
        'mt-5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
      );
      lockedNote.append(icon('lock', 'text-[16px] text-slate-400'), make('span', '', 'Forum atau topik ini sedang ditutup untuk balasan baru.'));
      repliesCard.append(lockedNote);
    }

    area.append(heroSlot, repliesCard);
  }

  function renderCategory(data) {
    if (typeof data?.isOpen === 'boolean') forumOpen = data.isOpen;
    updateStatusBadges();

    const newTopicLink = root.querySelector('[data-new-topic-link]');
    if (newTopicLink) newTopicLink.hidden = !forumOpen || readOnly;

    const list = root.querySelector('[data-forum-list]');
    if (!list) return;

    if (data && data.threads) {
      cachedThreads = data.threads;
    }
    const q = categorySearch.trim().toLowerCase();
    let threads = (cachedThreads || []).filter((t) => {
      if (!q) return true;
      return `${t.title || ''} ${t.body || ''} ${t.author_name || ''} ${t.author_npk || ''}`
        .toLowerCase()
        .includes(q);
    });
    if (categorySort === 'popular') {
      threads = [...threads].sort((a, b) => Number(b.likes_count || 0) - Number(a.likes_count || 0));
    } else if (categorySort === 'replies') {
      threads = [...threads].sort((a, b) => Number(b.replies_count || 0) - Number(a.replies_count || 0));
    } else {
      threads = [...threads].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    const threadCount = document.querySelector('[data-thread-count]');
    if (threadCount) threadCount.textContent = `${threads.length} Diskusi`;

    const pagContainer = document.getElementById('paginationContainer');
    const pageSizeSelect = document.getElementById('pageSizeSelect');
    const pageIndicator = document.getElementById('pageIndicator');
    const prevPageBtn = document.getElementById('prevPageBtn');
    const nextPageBtn = document.getElementById('nextPageBtn');

    const pageSize = Number(pageSizeSelect?.value) || 15;
    const totalPages = Math.ceil(threads.length / pageSize) || 1;
    if (categoryPage > totalPages) categoryPage = totalPages;
    if (categoryPage < 1) categoryPage = 1;

    const start = (categoryPage - 1) * pageSize;
    const shown = threads.slice(start, start + pageSize);

    list.replaceChildren();
    if (!threads.length) {
      const empty = make(
        'div',
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900'
      );
      empty.append(
        icon('forum', 'text-[40px] text-slate-300 dark:text-slate-600'),
        make('p', 'mt-2 text-sm font-bold text-slate-700 dark:text-slate-200', cachedThreads.length ? 'Diskusi tidak ditemukan' : 'Belum ada diskusi di sesi ini'),
        make('p', 'mt-1 text-xs text-slate-500 dark:text-slate-400', cachedThreads.length ? 'Coba kata kunci pencarian lain.' : 'Mulai percakapan pertama untuk berdiskusi bersama pengajar dan rekan lain.')
      );
      list.append(empty);
    } else {
      shown.forEach((thread) => {
        const href = `?route=/student/forum/thread&id=${encodeURIComponent(thread.thread_id)}&course_id=${encodeURIComponent(courseCode)}&session_id=${encodeURIComponent(sessionCode)}${readOnly ? '&is_riwayat=true' : ''}`;
        const card = make(
          'article',
          'group rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition hover:border-red-300/80 hover:shadow-md sm:p-5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-red-800/70'
        );
        const author = thread.author_name || thread.author_npk || 'Pengguna';

        const top = make('div', 'flex flex-wrap items-center justify-between gap-2');
        const left = make('div', 'flex min-w-0 items-center gap-2.5');
        left.append(authorAvatar(author, thread.author_role));
        const meta = make('div', 'min-w-0');
        const nameRow = make('div', 'flex flex-wrap items-center gap-1.5');
        nameRow.append(make('span', 'text-xs font-bold text-slate-900 dark:text-white', author), roleBadge(thread.author_role));
        meta.append(nameRow, make('time', 'block text-[11px] text-slate-400', dateText(thread.created_at)));
        left.append(meta);
        top.append(left);

        if (thread.attachment_path) {
          const attBadge = make('span', 'inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300');
          attBadge.append(icon('image', 'text-[13px]'), make('span', '', 'Lampiran'));
          top.append(attBadge);
        }
        card.append(top);

        const titleLink = document.createElement('a');
        titleLink.href = href;
        titleLink.className = 'mt-3 block text-[15.5px] font-bold leading-snug text-slate-900 transition group-hover:text-[#DC2626] dark:text-white';
        titleLink.textContent = thread.title || 'Diskusi';
        card.append(titleLink);

        if (thread.body) {
          card.append(make('p', 'mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300', thread.body));
        }

        const footer = make('div', 'mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3 dark:border-slate-800');
        const leftBtns = make('div', 'flex items-center gap-2');
        leftBtns.append(createLikeButton('thread', thread.thread_id, thread.likes_count, thread.liked_by_me));
        const rep = make('span', 'inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300');
        rep.append(icon('chat_bubble_outline', 'text-[14px]'), make('span', '', `${thread.replies_count || 0} Balasan`));
        leftBtns.append(rep);

        const openLink = document.createElement('a');
        openLink.href = href;
        openLink.className = 'inline-flex h-8 items-center gap-1 rounded-full bg-red-50 px-3.5 text-xs font-bold text-[#DC2626] transition hover:bg-[#DC2626] hover:!text-white dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-[#DC2626] dark:hover:!text-white';
        openLink.append(make('span', '', 'Buka Diskusi'), icon('arrow_forward', 'text-[14px]'));

        footer.append(leftBtns, openLink);
        card.append(footer);
        list.append(card);
      });
    }

    if (pagContainer) {
      if (threads.length > pageSize) {
        pagContainer.classList.remove('hidden');
        if (pageIndicator) pageIndicator.textContent = `Halaman ${categoryPage} dari ${totalPages}`;
        if (prevPageBtn) prevPageBtn.disabled = categoryPage === 1;
        if (nextPageBtn) nextPageBtn.disabled = categoryPage === totalPages;
      } else {
        pagContainer.classList.add('hidden');
      }
    }
  }

  async function refresh({ preserveComposer = true } = {}) {
    if (!apiBase) {
      showMessage('Alamat layanan forum belum dikonfigurasi.');
      return;
    }
    try {
      if (view === 'category') {
        const data = await request(`/forum/courses/${encodeURIComponent(courseCode)}/sessions/${encodeURIComponent(sessionCode)}`);
        renderCategory(data);
      } else if (view === 'thread') {
        const session = await request(sessionPath);
        forumOpen = session.isOpen;
        updateStatusBadges();
        const data = await request(`/forum/threads/${encodeURIComponent(threadId)}`);
        renderThreadView(data, { preserveComposer });
      } else if (view === 'new') {
        const session = await request(sessionPath);
        forumOpen = session.isOpen;
        const form = root.querySelector('[data-forum-new-form]');
        if (!forumOpen && form) {
          form.querySelectorAll('input,textarea,button').forEach((control) => {
            control.disabled = true;
          });
          showMessage('Forum sesi ini sedang ditutup. Anda masih dapat membaca diskusi.', 'error');
        }
      }
    } catch (error) {
      showMessage(error.message);
    }
  }

  async function connectRealtime() {
    if (!apiBase || !courseCode || !sessionCode || readOnly) return;
    eventSource?.close();
    const query = new URLSearchParams({ courseCode, sessionCode });
    if (typeof window.dlsGetCrossOriginToken === 'function') {
      const token = await window.dlsGetCrossOriginToken();
      if (token) query.set('token', token);
    }
    eventSource = new EventSource(`${apiBase}/forum/events?${query}`, { withCredentials: true });
    let forumSseErrors = 0;
    let initialReadySeen = false;
    let hadDisconnect = false;
    eventSource.addEventListener('ready', () => {
      forumSseErrors = 0;
      if (!initialReadySeen) {
        initialReadySeen = true;
        return;
      }
      if (hadDisconnect) {
        hadDisconnect = false;
        refresh({ preserveComposer: true });
      }
    });
    eventSource.addEventListener('forum', () => refresh({ preserveComposer: true }));
    eventSource.onerror = () => {
      hadDisconnect = true;
      forumSseErrors += 1;
      if (forumSseErrors >= 3 && eventSource) {
        eventSource.close();
        eventSource = null;
      }
    };
  }

  function wireNewTopic() {
    const form = root.querySelector('[data-forum-new-form]');
    if (!form) return;

    const titleInput = form.querySelector('#forum-title');
    const bodyInput = form.querySelector('#forum-body');
    const titleCounter = form.querySelector('[data-title-counter]');
    const bodyCounter = form.querySelector('[data-body-counter]');

    titleInput?.addEventListener('input', () => {
      if (titleCounter) titleCounter.textContent = `${titleInput.value.length} / 200`;
    });
    bodyInput?.addEventListener('input', () => {
      if (bodyCounter) bodyCounter.textContent = `${bodyInput.value.length} / 2000`;
    });

    const mount = form.querySelector('[data-new-image-dropzone]');
    if (mount) {
      const dz = createImageDropzone('image');
      mount.replaceChildren(dz.element);
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      const labelSpan = submit.querySelector('span:last-child');
      const prevLabel = labelSpan?.textContent || 'Publikasikan Diskusi';
      if (labelSpan) labelSpan.textContent = 'Mengirim...';
      try {
        await request(
          `/forum/courses/${encodeURIComponent(courseCode)}/sessions/${encodeURIComponent(sessionCode)}/threads`,
          { method: 'POST', body: await formBody(form, ['title', 'body']) }
        );
        if (window.DLS_FORM_PERSIST?.clearForm) window.DLS_FORM_PERSIST.clearForm(form);
        if (window.DLS?.success) {
          await window.DLS.success('Diskusi Terkirim', 'Topik diskusi baru berhasil dipublikasikan.');
        }
        window.location.assign(categoryUrl);
      } catch (error) {
        showMessage(error.message);
      } finally {
        submit.disabled = false;
        if (labelSpan) labelSpan.textContent = prevLabel;
      }
    });
  }

  async function formBody(form, fields) {
    const data = new FormData(form);
    const image = data.get('image');
    if (image instanceof File && image.size > 0) {
      data.set('image', await compressForumImage(image));
      return data;
    }
    return JSON.stringify(Object.fromEntries(fields.map((name) => [name, data.get(name)])));
  }

  const MAX_IMAGE_EDGE = 1920;
  const SMALL_IMAGE_LIMIT = 360 * 1024;
  const MAX_IMAGE_SOURCE_SIZE = 25 * 1024 * 1024;
  async function compressForumImage(file) {
    if (!(file instanceof File) || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > MAX_IMAGE_SOURCE_SIZE) return file;
    if (file.type === 'image/gif' || (file.type === 'image/webp' && (await isAnimatedWebP(file)))) return file;
    let image;
    let imageUrl = '';
    try {
      if (typeof createImageBitmap === 'function') {
        image = await createImageBitmap(file);
      } else {
        imageUrl = URL.createObjectURL(file);
        image = new Image();
        image.decoding = 'async';
        image.src = imageUrl;
        await image.decode();
      }
      const width = image.width || image.naturalWidth;
      const height = image.height || image.naturalHeight;
      if (!width || !height || (file.size <= SMALL_IMAGE_LIMIT && Math.max(width, height) <= MAX_IMAGE_EDGE)) return file;

      const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(width, height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d', { alpha: true });
      if (!context) return file;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.88, 0.84, 0.8]) {
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
        if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file;
        if (blob.size <= 2 * 1024 * 1024 || quality === 0.8) {
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'forum-image';
          return new File([blob], `${baseName}.webp`, { type: 'image/webp', lastModified: file.lastModified });
        }
      }
    } catch {
      // Fall back to original attachment
    } finally {
      image?.close?.();
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    }
    return file;
  }

  async function isAnimatedWebP(file) {
    try {
      const bytes = new Uint8Array(await file.slice(0, 64 * 1024).arrayBuffer());
      if (forumAscii(bytes, 0, 4) !== 'RIFF' || forumAscii(bytes, 8, 4) !== 'WEBP') return false;
      const viewBuf = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      let offset = 12;
      while (offset + 8 <= bytes.length) {
        const chunk = forumAscii(bytes, offset, 4);
        if (chunk === 'ANIM' || chunk === 'ANMF') return true;
        offset += 8 + viewBuf.getUint32(offset + 4, true);
        if (offset % 2 !== 0) offset += 1;
      }
    } catch { /* fallback */ }
    return false;
  }

  function forumAscii(bytes, offset, length) {
    return String.fromCharCode(...bytes.subarray(offset, offset + length));
  }

  if (view === 'new') wireNewTopic();
  if (view === 'category') {
    const searchInput = root.querySelector('[data-forum-search]');
    const sortButtons = root.querySelectorAll('[data-cat-sort]');
    searchInput?.addEventListener('input', () => {
      categorySearch = searchInput.value;
      categoryPage = 1;
      renderCategory({ isOpen: forumOpen, threads: cachedThreads });
    });
    sortButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        categorySort = btn.dataset.catSort || 'latest';
        categoryPage = 1;
        sortButtons.forEach((b) => {
          const active = b === btn;
          b.className = active
            ? 'cursor-pointer rounded-lg bg-white px-2.5 py-1 font-bold text-slate-900 shadow-xs transition dark:bg-slate-700 dark:text-white'
            : 'cursor-pointer rounded-lg px-2.5 py-1 font-semibold text-slate-500 transition hover:text-slate-800 dark:text-slate-400 dark:hover:text-white';
        });
        renderCategory({ isOpen: forumOpen, threads: cachedThreads });
      });
    });

    const pageSizeSelect = document.getElementById('pageSizeSelect');
    const prevPageBtn = document.getElementById('prevPageBtn');
    const nextPageBtn = document.getElementById('nextPageBtn');
    pageSizeSelect?.addEventListener('change', () => {
      categoryPage = 1;
      renderCategory({ isOpen: forumOpen, threads: cachedThreads });
    });
    prevPageBtn?.addEventListener('click', () => {
      if (categoryPage > 1) {
        categoryPage--;
        renderCategory({ isOpen: forumOpen, threads: cachedThreads });
        root.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    nextPageBtn?.addEventListener('click', () => {
      const pageSize = Number(pageSizeSelect?.value) || 15;
      const totalPages = Math.ceil(cachedThreads.length / pageSize) || 1;
      if (categoryPage < totalPages) {
        categoryPage++;
        renderCategory({ isOpen: forumOpen, threads: cachedThreads });
        root.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  if (view === 'category' && locked) {
    forumOpen = false;
    updateStatusBadges();
    const list = root.querySelector('[data-forum-list]');
    if (list) {
      list.replaceChildren(
        make(
          'div',
          'rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300',
          'Selesaikan materi sesi ini terlebih dahulu untuk membuka forum.'
        )
      );
    }
    const link = root.querySelector('[data-new-topic-link]');
    if (link) link.hidden = true;
  } else {
    refresh();
  }

  if (view === 'category' || view === 'thread') connectRealtime();
  window.addEventListener('pagehide', () => eventSource?.close(), { once: true });
})();
