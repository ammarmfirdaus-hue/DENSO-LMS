// Category thread list, filtering, sorting, and pagination renderer for the Student forum client.
(() => {
  'use strict';

  function createCategoryController(ctx) {
    const U = window.DlsForumUtils;
    let categoryPage = 1;
    let cachedThreads = [];
    let categorySearch = '';
    let categorySort = 'latest';

    // Renders the filtered, sorted, paginated thread list for a course session.
    function renderCategory(data) {
      if (typeof data?.isOpen === 'boolean') ctx.setForumOpen(data.isOpen);
      ctx.updateStatusBadges();

      const forumOpen = ctx.isForumOpen();
      const newTopicLink = ctx.root.querySelector('[data-new-topic-link]');
      if (newTopicLink) newTopicLink.hidden = !forumOpen || ctx.readOnly;

      const list = ctx.root.querySelector('[data-forum-list]');
      if (!list) return;

      if (data && data.threads) cachedThreads = data.threads;
      const q = categorySearch.trim().toLowerCase();
      let threads = (cachedThreads || []).filter((t) => {
        if (!q) return true;
        return `${t.title || ''} ${t.body || ''} ${t.author_name || ''} ${t.author_npk || ''}`.toLowerCase().includes(q);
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
        const empty = U.make('div', 'flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900');
        empty.append(
          U.icon('forum', 'text-[40px] text-slate-300 dark:text-slate-600'),
          U.make('p', 'mt-2 text-sm font-bold text-slate-700 dark:text-slate-200', cachedThreads.length ? 'Diskusi tidak ditemukan' : 'Belum ada diskusi di sesi ini'),
          U.make('p', 'mt-1 text-xs text-slate-500 dark:text-slate-400', cachedThreads.length ? 'Coba kata kunci pencarian lain.' : 'Mulai percakapan pertama untuk berdiskusi bersama pengajar dan rekan lain.')
        );
        list.append(empty);
      } else {
        shown.forEach((thread) => {
          const href = `?route=/student/forum/thread&id=${encodeURIComponent(thread.thread_id)}&course_id=${encodeURIComponent(ctx.courseCode)}&session_id=${encodeURIComponent(ctx.sessionCode)}${ctx.readOnly ? '&is_riwayat=true' : ''}`;
          const card = U.make('article', 'group rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition hover:border-red-300/80 hover:shadow-md sm:p-5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-red-800/70');
          const author = thread.author_name || thread.author_npk || 'Pengguna';

          const top = U.make('div', 'flex flex-wrap items-center justify-between gap-2');
          const left = U.make('div', 'flex min-w-0 items-center gap-2.5');
          left.append(U.authorAvatar(author, thread.author_role, thread.author_avatar, ctx.apiBase));
          const meta = U.make('div', 'min-w-0');
          const nameRow = U.make('div', 'flex flex-wrap items-center gap-1.5');
          const authorNameEl = U.make('span', 'text-xs font-bold text-slate-900 dark:text-white', author);
          if (thread.author_name || thread.author_npk) authorNameEl.setAttribute('data-no-i18n', 'true');
          nameRow.append(authorNameEl, U.roleBadge(thread.author_role));
          meta.append(nameRow, U.make('time', 'block text-[11px] text-slate-400', U.dateText(thread.created_at)));
          left.append(meta);
          top.append(left);

          if (thread.attachment_path) {
            const attBadge = U.make('span', 'inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300');
            attBadge.append(U.icon('image', 'text-[13px]'), U.make('span', '', 'Lampiran'));
            top.append(attBadge);
          }
          card.append(top);

          const titleLink = document.createElement('a');
          titleLink.href = href;
          titleLink.className = 'mt-3 block text-[15.5px] font-bold leading-snug text-slate-900 transition group-hover:text-[#DC2626] dark:text-white';
          if (thread.title) titleLink.setAttribute('data-no-i18n', 'true');
          titleLink.textContent = thread.title || 'Diskusi';
          card.append(titleLink);

          if (thread.body) {
            const bodyPreviewEl = U.make('p', 'mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300', thread.body);
            bodyPreviewEl.setAttribute('data-no-i18n', 'true');
            card.append(bodyPreviewEl);
          }

          const footer = U.make('div', 'mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3 dark:border-slate-800');
          const leftBtns = U.make('div', 'flex items-center gap-2');
          leftBtns.append(U.createLikeButton('thread', thread.thread_id, thread.likes_count, thread.liked_by_me, { readOnly: ctx.readOnly, onLike: ctx.like }));
          const rep = U.make('span', 'inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300');
          rep.append(U.icon('chat_bubble_outline', 'text-[14px]'), U.make('span', '', `${thread.replies_count || 0} Balasan`));
          leftBtns.append(rep);

          const openLink = document.createElement('a');
          openLink.href = href;
          openLink.className = 'inline-flex h-8 items-center gap-1 rounded-full bg-red-50 px-3.5 text-xs font-bold text-[#DC2626] transition hover:bg-[#DC2626] hover:!text-white dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-[#DC2626] dark:hover:!text-white';
          openLink.append(U.make('span', '', 'Buka Diskusi'), U.icon('arrow_forward', 'text-[14px]'));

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

    function wireControls() {
      const searchInput = ctx.root.querySelector('[data-forum-search]');
      const sortButtons = ctx.root.querySelectorAll('[data-cat-sort]');
      searchInput?.addEventListener('input', () => {
        categorySearch = searchInput.value;
        categoryPage = 1;
        renderCategory({ isOpen: ctx.isForumOpen(), threads: cachedThreads });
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
          renderCategory({ isOpen: ctx.isForumOpen(), threads: cachedThreads });
        });
      });

      const pageSizeSelect = document.getElementById('pageSizeSelect');
      const prevPageBtn = document.getElementById('prevPageBtn');
      const nextPageBtn = document.getElementById('nextPageBtn');
      pageSizeSelect?.addEventListener('change', () => {
        categoryPage = 1;
        renderCategory({ isOpen: ctx.isForumOpen(), threads: cachedThreads });
      });
      prevPageBtn?.addEventListener('click', () => {
        if (categoryPage > 1) {
          categoryPage -= 1;
          renderCategory({ isOpen: ctx.isForumOpen(), threads: cachedThreads });
          ctx.root.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
      nextPageBtn?.addEventListener('click', () => {
        const pageSize = Number(pageSizeSelect?.value) || 15;
        const totalPages = Math.ceil(cachedThreads.length / pageSize) || 1;
        if (categoryPage < totalPages) {
          categoryPage += 1;
          renderCategory({ isOpen: ctx.isForumOpen(), threads: cachedThreads });
          ctx.root.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    }

    return { renderCategory, wireControls };
  }

  window.DlsForumCategoryView = { createCategoryController };
})();

