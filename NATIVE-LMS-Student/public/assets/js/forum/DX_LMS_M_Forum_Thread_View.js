// Single-thread view, hero card, reply list sorting, and reply composer for the Student forum client.
(() => {
  'use strict';

  const ATTR_NO_I18N = 'data-no-i18n';

  function createThreadController(ctx) {
    const U = window.DlsForumUtils;
    let replySort = 'oldest';
    let cachedThreadPayload = null;
    let replyComposerRef = null;
    let threadHosts = null;

    function renderHeroThread(thread, replyCount, onFocusReply) {
      const card = U.make('article', 'overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900');
      card.append(U.make('div', 'h-1 w-full bg-linear-to-r from-[#DC2626] via-[#EF4444] to-amber-500'));

      const bodyWrap = U.make('div', 'p-5 sm:p-6');
      const author = thread.author_name || thread.author_npk || 'Pengguna';
      const topRow = U.make('div', 'flex flex-wrap items-start justify-between gap-3');
      const authorBox = U.make('div', 'flex min-w-0 items-center gap-3');
      authorBox.append(U.authorAvatar(author, thread.author_role, thread.author_avatar, ctx.apiBase));

      const metaCol = U.make('div', 'min-w-0');
      const nameRow = U.make('div', 'flex flex-wrap items-center gap-1.5');
      const authorSpan = U.make('span', 'text-sm font-bold text-slate-900 dark:text-white', author);
      if (thread.author_name || thread.author_npk) authorSpan.setAttribute(ATTR_NO_I18N, 'true');
      nameRow.append(authorSpan, U.roleBadge(thread.author_role));
      metaCol.append(nameRow, U.make('time', 'mt-0.5 block text-[11.5px] text-slate-500 dark:text-slate-400', U.dateText(thread.created_at)));
      authorBox.append(metaCol);

      const isLocked = thread.status === 'locked';
      const pillCls = isLocked
        ? 'inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300'
        : 'inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300';
      const threadStatePill = U.make('span', pillCls);
      threadStatePill.append(U.icon(isLocked ? 'lock' : 'forum', 'text-[13px]'), U.make('span', '', isLocked ? 'Terkunci' : 'Topik Aktif'));

      topRow.append(authorBox, threadStatePill);
      bodyWrap.append(topRow);
      const titleHeading = U.make('h1', 'mt-4 break-words text-lg font-bold leading-snug text-slate-900 sm:text-xl dark:text-white', thread.title || 'Diskusi');
      if (thread.title) titleHeading.setAttribute(ATTR_NO_I18N, 'true');
      bodyWrap.append(titleHeading);
      const threadBodyP = U.make('p', 'mt-2.5 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-slate-700 dark:text-slate-300', thread.body || '');
      threadBodyP.setAttribute(ATTR_NO_I18N, 'true');
      bodyWrap.append(threadBodyP);

      const attachment = U.renderAttachment(ctx.apiBase, thread.attachment_path, 'Gambar lampiran topik');
      if (attachment) bodyWrap.append(attachment);

      const footer = U.make('div', 'mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800');
      const leftActions = U.make('div', 'flex flex-wrap items-center gap-2');
      leftActions.append(U.createLikeButton('thread', thread.thread_id, thread.likes_count, thread.liked_by_me, { readOnly: ctx.readOnly, onLike: ctx.like }));

      const replyChip = U.make('span', 'inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300');
      replyChip.append(U.icon('chat_bubble_outline', 'text-[15px]'), U.make('span', '', `${replyCount || 0} Balasan`));
      leftActions.append(replyChip);
      footer.append(leftActions);

      if (!ctx.readOnly && thread.status === 'visible' && ctx.isForumOpen() && onFocusReply) {
        const jumpBtn = U.make('button', 'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-slate-900 px-3.5 text-xs font-bold !text-white transition hover:bg-[#DC2626] hover:!text-white dark:bg-slate-700 dark:hover:bg-[#DC2626]');
        jumpBtn.type = 'button';
        jumpBtn.append(U.icon('reply', 'text-[15px]'), U.make('span', '', 'Balas Topik'));
        jumpBtn.addEventListener('click', onFocusReply);
        footer.append(jumpBtn);
      }

      bodyWrap.append(footer);
      card.append(bodyWrap);
      return card;
    }

    function renderReplyCard(reply) {
      const isStaff = reply.author_role === 'teacher' || reply.author_role === 'admin';
      const card = U.make(
        'article',
        `relative rounded-xl border p-4 transition ${
          isStaff
            ? 'border-indigo-200/80 bg-indigo-50/35 dark:border-indigo-800/60 dark:bg-indigo-950/20'
            : 'border-slate-200/70 bg-slate-50/45 dark:border-slate-800 dark:bg-slate-800/35'
        }`
      );
      const author = reply.author_name || reply.author_npk || 'Pengguna';
      const top = U.make('div', 'flex flex-wrap items-start justify-between gap-2');
      const left = U.make('div', 'flex min-w-0 items-center gap-2.5');
      left.append(U.authorAvatar(author, reply.author_role, reply.author_avatar, ctx.apiBase));

      const meta = U.make('div', 'min-w-0');
      const nameRow = U.make('div', 'flex flex-wrap items-center gap-1.5');
      const replyAuthorStrong = U.make('strong', 'text-[13.5px] font-bold text-slate-900 dark:text-white', author);
      if (reply.author_name || reply.author_npk) replyAuthorStrong.setAttribute(ATTR_NO_I18N, 'true');
      nameRow.append(replyAuthorStrong, U.roleBadge(reply.author_role));
      if (isStaff) {
        const pick = U.make('span', 'inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300');
        pick.append(U.icon('check_circle', 'text-[12px]'), U.make('span', '', 'Respon Pengajar'));
        nameRow.append(pick);
      }
      meta.append(nameRow, U.make('time', 'block text-[11px] text-slate-500 dark:text-slate-400', U.dateText(reply.created_at)));
      left.append(meta);
      top.append(left);
      card.append(top);
      const replyBodyP = U.make('p', 'mt-3 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-200', reply.body || '');
      replyBodyP.setAttribute(ATTR_NO_I18N, 'true');
      card.append(replyBodyP);

      const attachment = U.renderAttachment(ctx.apiBase, reply.attachment_path, 'Lampiran balasan');
      if (attachment) card.append(attachment);

      const actions = U.make('div', 'mt-3 flex items-center justify-between gap-2 border-t border-slate-200/60 pt-2.5 dark:border-slate-700/60');
      actions.append(U.createLikeButton('reply', reply.reply_id, reply.likes_count, reply.liked_by_me, { readOnly: ctx.readOnly, onLike: ctx.like }));
      card.append(actions);
      return card;
    }

    // Renders the reply composer form, preserving draft text across live SSE refreshes.
    function makeReplyForm(thread) {
      const box = U.make('div', 'rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-lg backdrop-blur-md sm:p-5 dark:border-slate-700 dark:bg-slate-900/95');
      const header = U.make('div', 'mb-3 flex items-center justify-between gap-2');
      const left = U.make('div', 'flex items-center gap-2');
      left.append(U.icon('edit_note', 'text-[19px] text-[#DC2626]'), U.make('span', 'text-xs font-bold text-slate-800 dark:text-slate-100', `Tulis Balasan sebagai ${ctx.currentUserName}`));
      const counter = U.make('span', 'font-mono text-[11px] text-slate-400', '0 / 2000');
      header.append(left, counter);

      const form = document.createElement('form');
      form.className = 'space-y-3';
      form.dataset.forumReplyForm = 'true';
      form.dataset.persistForm = 'true';

      const textarea = document.createElement('textarea');
      textarea.name = 'body';
      textarea.required = true;
      textarea.maxLength = 2000;
      textarea.rows = 3;
      textarea.placeholder = 'Tulis tanggapan, jawaban, atau pertanyaan lanjutan...';
      textarea.className = 'w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#DC2626] focus:bg-white focus:ring-2 focus:ring-red-500/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';
      textarea.addEventListener('input', () => { counter.textContent = `${textarea.value.length} / 2000`; });

      const dropzone = U.createImageDropzone('image');
      const footer = U.make('div', 'flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-between');
      const hint = U.make('span', 'text-[11px] text-slate-400 hidden sm:inline', 'Tip: Tekan Ctrl + Enter untuk mengirim');
      const submit = U.make('button', 'inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#DC2626] px-5 text-xs font-bold text-white shadow-xs transition hover:bg-[#B91C1C] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto');
      submit.type = 'submit';
      submit.append(U.icon('send', 'text-[16px]'), U.make('span', '', 'Kirim Balasan'));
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
          ctx.showMessage('Isi balasan tidak boleh kosong.', 'error');
          textarea.focus();
          return;
        }
        submit.disabled = true;
        const labelSpan = submit.querySelector('span:last-child');
        const prevLabel = labelSpan?.textContent || 'Kirim Balasan';
        if (labelSpan) labelSpan.textContent = 'Mengirim...';
        try {
          await ctx.request(`/forum/threads/${thread.thread_id}/replies`, {
            method: 'POST',
            body: await U.formBody(form, ['body'])
          });
          if (window.DLS_FORM_PERSIST?.clearForm) window.DLS_FORM_PERSIST.clearForm(form);
          form.reset();
          dropzone.clear();
          counter.textContent = '0 / 2000';
          ctx.showMessage('Balasan terkirim.', 'success');
          await ctx.refresh({ preserveComposer: false });
        } catch (error) {
          ctx.showMessage(error.message);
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
      if (replySort === 'newest') return arr.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      if (replySort === 'popular') {
        return arr.sort((a, b) => Number(b.likes_count || 0) - Number(a.likes_count || 0) || new Date(a.created_at) - new Date(b.created_at));
      }
      if (replySort === 'instructor') return arr.filter((r) => r.author_role === 'teacher' || r.author_role === 'admin');
      return arr.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    }

    function buildRepliesHeader(replies) {
      const repliesHeader = U.make('div', 'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between');
      const titleWrap = U.make('div', 'flex items-center gap-2');
      titleWrap.append(U.icon('forum', 'text-[20px] text-[#DC2626]'), U.make('h2', 'text-base font-bold text-slate-900 dark:text-white', `Balasan (${replies.length})`));

      const hasInstructorReply = (replies || []).some((r) => r.author_role === 'teacher' || r.author_role === 'admin');
      const sortBar = U.make('div', 'inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50 p-1 text-[11px] dark:border-slate-700 dark:bg-slate-800/60');
      sortBar.dataset.dlsActionIgnore = 'true';
      const sortOptions = [
        { id: 'oldest', label: 'Terlama' },
        { id: 'newest', label: 'Terbaru' },
        { id: 'popular', label: 'Terpopuler' },
        ...(hasInstructorReply ? [{ id: 'instructor', label: 'Dari Pengajar' }] : [])
      ];
      sortOptions.forEach((opt) => {
        const active = replySort === opt.id;
        const btn = U.make(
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
      return repliesHeader;
    }

    function buildRepliesList(replies) {
      const visibleReplies = sortedReplies(replies);
      const replyList = U.make('div', 'mt-4 space-y-3 border-l-2 border-slate-200/80 pl-3.5 sm:pl-5 dark:border-slate-700/80');
      if (!visibleReplies.length) {
        const emptyText = replySort === 'instructor'
          ? 'Belum ada balasan dari Pengajar / Admin.'
          : 'Belum ada balasan. Jadilah yang pertama menanggapi!';
        replyList.append(U.make('p', 'py-4 text-xs font-medium text-slate-500 dark:text-slate-400', emptyText));
      } else {
        visibleReplies.forEach((reply) => replyList.append(renderReplyCard(reply)));
      }
      return replyList;
    }

    function attachComposerOrLockedNote(area, repliesCard, thread, canReply, preserveComposer, savedDraft, wasFocused) {
      if (!canReply) {
        replyComposerRef = null;
        threadHosts = null;
        const lockedNote = U.make('div', 'mt-5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300');
        lockedNote.append(U.icon('lock', 'text-[16px] text-slate-400'), U.make('span', '', 'Forum atau topik ini sedang ditutup untuk balasan baru.'));
        repliesCard.append(lockedNote);
        return null;
      }
      const composerSlot = U.make('div', 'dls-forum-sticky-composer mt-4');
      const canReuseExisting = preserveComposer && replyComposerRef && replyComposerRef.threadId === thread.thread_id;
      if (!canReuseExisting) {
        replyComposerRef = makeReplyForm(thread);
        if (savedDraft) replyComposerRef.setDraft(savedDraft);
      }
      composerSlot.append(replyComposerRef.element);
      area.append(composerSlot);
      if (wasFocused) setTimeout(() => replyComposerRef?.textarea?.focus(), 0);
      return composerSlot;
    }

    // Renders the thread hero card and sorted replies while reusing the mounted composer when possible.
    function renderThreadView(data, { preserveComposer = true } = {}) {
      cachedThreadPayload = data;
      const area = ctx.root.querySelector('[data-thread-content]');
      if (!area) throw new Error('Area isi diskusi tidak tersedia. Muat ulang halaman.');
      if (!data.thread) throw new Error('Diskusi tidak ditemukan.');

      const canReply = !ctx.readOnly && data.thread.status === 'visible' && ctx.isForumOpen();
      const reuseMountedThread = Boolean(
        preserveComposer && canReply && threadHosts && threadHosts.threadId === data.thread.thread_id &&
        area.contains(threadHosts.repliesCard) && replyComposerRef &&
        replyComposerRef.threadId === data.thread.thread_id && area.contains(replyComposerRef.element)
      );

      const focusComposer = () => {
        if (!replyComposerRef) return;
        replyComposerRef.element.scrollIntoView({ behavior: 'smooth', block: 'end' });
        setTimeout(() => replyComposerRef?.textarea?.focus(), 200);
      };

      const heroCard = renderHeroThread(data.thread, data.replies.length, canReply ? focusComposer : null);
      const repliesHeader = buildRepliesHeader(data.replies);
      const replyList = buildRepliesList(data.replies);

      if (reuseMountedThread) {
        threadHosts.heroSlot.replaceChildren(heroCard);
        threadHosts.repliesListSlot.replaceChildren(repliesHeader, replyList);
        return;
      }

      const savedDraft = preserveComposer && replyComposerRef ? replyComposerRef.getDraft() : '';
      const wasFocused = preserveComposer && document.activeElement === replyComposerRef?.textarea;
      area.replaceChildren();
      const heroSlot = U.make('div', '');
      heroSlot.append(heroCard);

      const repliesCard = U.make('section', 'rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900');
      const repliesListSlot = U.make('div', '');
      repliesListSlot.append(repliesHeader, replyList);
      repliesCard.append(repliesListSlot);
      area.append(heroSlot, repliesCard);

      const composerSlot = attachComposerOrLockedNote(area, repliesCard, data.thread, canReply, preserveComposer, savedDraft, wasFocused);
      if (composerSlot) {
        threadHosts = { threadId: data.thread.thread_id, heroSlot, repliesCard, repliesListSlot, composerSlot };
      }
    }

    return { renderThreadView };
  }

  window.DlsForumThreadView = { createThreadController };
})();

