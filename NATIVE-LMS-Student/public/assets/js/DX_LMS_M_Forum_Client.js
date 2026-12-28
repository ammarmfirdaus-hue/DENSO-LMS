// Course session forum client entrypoint: networking, SSE live updates, and new-topic wiring.
(() => {
  'use strict';
  const root = document.querySelector('[data-forum-view]');
  const U = window.DlsForumUtils;
  if (!root || !U) return;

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
    if (kind === 'error') window.DLS.error('Gagal Memproses Forum', text);
    else if (window.DLS.toast) window.DLS.toast('success', text);
    else window.DLS.success('Berhasil', text);
  }

  function updateStatusBadges() {
    const badges = document.querySelectorAll('[data-forum-status]');
    badges.forEach((statusEl) => {
      statusEl.replaceChildren();
      if (readOnly) {
        statusEl.className = 'inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
        statusEl.append(U.icon('archive', 'text-[14px]'), U.make('span', '', 'Arsip · Hanya Baca'));
      } else if (forumOpen) {
        statusEl.className = 'inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300';
        const dot = U.make('span', 'size-1.5 rounded-full bg-emerald-500');
        dot.setAttribute('aria-hidden', 'true');
        statusEl.append(dot, U.make('span', '', 'Forum Dibuka'));
      } else {
        statusEl.className = 'inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300';
        statusEl.append(U.icon('lock', 'text-[14px]'), U.make('span', '', 'Forum Ditutup'));
      }
    });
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

  const sharedCtx = {
    root,
    apiBase,
    courseCode,
    sessionCode,
    readOnly,
    currentUserName,
    isForumOpen: () => forumOpen,
    setForumOpen: (val) => { forumOpen = Boolean(val); },
    updateStatusBadges,
    request,
    showMessage,
    like,
    refresh: (...args) => refresh(...args),
  };

  const categoryCtrl = window.DlsForumCategoryView?.createCategoryController(sharedCtx);
  const threadCtrl = window.DlsForumThreadView?.createThreadController(sharedCtx);

  async function refresh({ preserveComposer = true } = {}) {
    if (!apiBase) {
      showMessage('Alamat layanan forum belum dikonfigurasi.');
      return;
    }
    try {
      if (view === 'category' && categoryCtrl) {
        const data = await request(`/forum/courses/${encodeURIComponent(courseCode)}/sessions/${encodeURIComponent(sessionCode)}`);
        categoryCtrl.renderCategory(data);
        return;
      }
      if (view === 'thread' && threadCtrl) {
        const session = await request(sessionPath);
        forumOpen = session.isOpen;
        updateStatusBadges();
        const data = await request(`/forum/threads/${encodeURIComponent(threadId)}`);
        threadCtrl.renderThreadView(data, { preserveComposer });
        return;
      }
      if (view === 'new') {
        const session = await request(sessionPath);
        forumOpen = session.isOpen;
        const form = root.querySelector('[data-forum-new-form]');
        if (!forumOpen && form) {
          form.querySelectorAll('input,textarea,button').forEach((control) => { control.disabled = true; });
          showMessage('Forum sesi ini sedang ditutup. Anda masih dapat membaca diskusi.', 'error');
        }
      } else {
        // Other forum views handle rendering elsewhere.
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
      if (!initialReadySeen) { initialReadySeen = true; return; }
      if (hadDisconnect) { hadDisconnect = false; void refresh({ preserveComposer: true }); }
    });
    eventSource.addEventListener('forum', () => { void refresh({ preserveComposer: true }); });
    eventSource.onerror = () => {
      hadDisconnect = true;
      forumSseErrors += 1;
      if (forumSseErrors >= 3 && eventSource) { eventSource.close(); eventSource = null; }
    };
  }

  function wireNewTopic() {
    const form = root.querySelector('[data-forum-new-form]');
    if (!form) return;

    const titleInput = form.querySelector('#forum-title');
    const bodyInput = form.querySelector('#forum-body');
    const titleCounter = form.querySelector('[data-title-counter]');
    const bodyCounter = form.querySelector('[data-body-counter]');

    titleInput?.addEventListener('input', () => { if (titleCounter) titleCounter.textContent = `${titleInput.value.length} / 200`; });
    bodyInput?.addEventListener('input', () => { if (bodyCounter) bodyCounter.textContent = `${bodyInput.value.length} / 2000`; });

    const mount = form.querySelector('[data-new-image-dropzone]');
    if (mount) mount.replaceChildren(U.createImageDropzone('image').element);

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
          { method: 'POST', body: await U.formBody(form, ['title', 'body']) }
        );
        if (window.DLS_FORM_PERSIST?.clearForm) window.DLS_FORM_PERSIST.clearForm(form);
        if (window.DLS?.success) await window.DLS.success('Diskusi Terkirim', 'Topik diskusi baru berhasil dipublikasikan.');
        window.location.assign(categoryUrl);
      } catch (error) {
        showMessage(error.message);
      } finally {
        submit.disabled = false;
        if (labelSpan) labelSpan.textContent = prevLabel;
      }
    });
  }

  if (view === 'new') wireNewTopic();
  if (view === 'category' && categoryCtrl) categoryCtrl.wireControls();

  if (view === 'category' && locked) {
    forumOpen = false;
    updateStatusBadges();
    const list = root.querySelector('[data-forum-list]');
    if (list) {
      list.replaceChildren(
        U.make('div', 'rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300', 'Selesaikan materi sesi ini terlebih dahulu untuk membuka forum.')
      );
    }
    const link = root.querySelector('[data-new-topic-link]');
    if (link) link.hidden = true;
  } else {
    void refresh();
  }

  if (view === 'category' || view === 'thread') void connectRealtime();
  window.addEventListener('pagehide', () => eventSource?.close(), { once: true });
})();
