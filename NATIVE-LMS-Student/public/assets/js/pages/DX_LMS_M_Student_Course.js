/**
 * Student Courses list controller: grid/list view persistence, sorting,
 * category chip filtering, text search, pagination, and URL toast alerts.
 */
(function () {
    'use strict';

    window.markNotificationsRead = function () {
        try {
            localStorage.setItem('hasUnreadNotifications', 'false');
        } catch {
            /* Storage unavailable in private mode */
        }
        document.querySelectorAll('.notification-dot').forEach(function (dot) {
            dot.classList.add('hidden');
        });
    };

    function applySortMode(cards, mode) {
        function getPct(card) {
            var text = card.textContent || '';
            var idx = text.indexOf('%');
            if (idx === -1) return 0;
            var m = Number.parseInt(text.slice(Math.max(0, idx - 4), idx).trim(), 10);
            return Number.isNaN(m) ? 0 : m;
        }
        if (mode === 'progress_desc') {
            cards.sort(function (a, b) { return getPct(b) - getPct(a); });
            return;
        }
        if (mode === 'progress_asc') {
            cards.sort(function (a, b) { return getPct(a) - getPct(b); });
            return;
        }
        if (mode === 'alpha') {
            cards.sort(function (a, b) {
                var ta = (a.querySelector('.course-title')?.textContent || '').trim();
                var tb = (b.querySelector('.course-title')?.textContent || '').trim();
                return ta.localeCompare(tb, 'id');
            });
        }
    }

    function initViewAndSort() {
        try {
            if (localStorage.getItem('hasUnreadNotifications') === 'false') {
                document.querySelectorAll('.notification-dot').forEach(function (dot) {
                    dot.classList.add('hidden');
                });
            }
        } catch {
            /* Ignore unavailable localStorage */
        }

        var container = document.getElementById('course-results');
        var gridBtn = document.getElementById('viewGridBtn');
        var listBtn = document.getElementById('viewListBtn');
        var sortSel = document.getElementById('courseSortSelect');
        var VIEW_KEY = 'dls_courses_view_mode';

        function applyView(mode) {
            if (!container) return;
            var isList = mode === 'list';
            container.classList.toggle('dls-courses-list-mode', isList);
            if (gridBtn && listBtn) {
                gridBtn.className = !isList
                    ? 'inline-flex size-8 cursor-pointer items-center justify-center rounded-md bg-white dark:bg-[#1a1a1a] text-[#25292e] dark:text-[#ededed] transition'
                    : 'inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-[#666d75] dark:text-[#8f8f8f] transition';
                listBtn.className = isList
                    ? 'inline-flex size-8 cursor-pointer items-center justify-center rounded-md bg-white dark:bg-[#1a1a1a] text-[#25292e] dark:text-[#ededed] transition'
                    : 'inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-[#666d75] dark:text-[#8f8f8f] transition';
            }
            try { localStorage.setItem(VIEW_KEY, mode); } catch { /* Ignore storage quota errors */ }
        }

        var savedView = 'grid';
        try { savedView = localStorage.getItem(VIEW_KEY) || 'grid'; } catch { /* Default to grid view */ }
        applyView(savedView);
        gridBtn?.addEventListener('click', function () { applyView('grid'); });
        listBtn?.addEventListener('click', function () { applyView('list'); });

        if (sortSel && container) {
            var origOrder = Array.from(container.querySelectorAll('.course-card'));
            sortSel.addEventListener('change', function () {
                var cards = origOrder.slice();
                applySortMode(cards, sortSel.value);
                cards.forEach(function (c) { container.appendChild(c); });
            });
        }
    }

    function readCardFilters(card) {
        try {
            var parsedFilters = JSON.parse(card.dataset.filters || '[]');
            return Array.isArray(parsedFilters) ? parsedFilters : [];
        } catch {
            /* Invalid card filter JSON */
            return [];
        }
    }

    function styleFilterChip(chip, isSelected) {
        chip.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        chip.classList.toggle('is-active', isSelected);
        if (isSelected) {
            chip.classList.remove('bg-surface', 'text-on-surface-variant', 'border-outline-variant');
            chip.classList.add('bg-primary', 'text-on-primary', 'border-primary', 'shadow-sm');
        } else {
            chip.classList.add('bg-surface', 'text-on-surface-variant', 'border-outline-variant');
            chip.classList.remove('bg-primary', 'text-on-primary', 'border-primary', 'shadow-sm');
        }
    }

    function createExtraFilterChip(filter, onChipClick) {
        var chip = document.createElement('button');
        chip.className = 'filter-chip px-4 py-1.5 rounded-full border border-outline-variant bg-surface text-on-surface-variant font-label-md whitespace-nowrap transition-all duration-200 active:scale-95';
        chip.dataset.filter = filter;
        chip.textContent = filter;
        chip.addEventListener('click', function () { onChipClick(chip.dataset.filter); });
        return chip;
    }

    function initFilteringAndPagination() {
        var searchInput = document.getElementById('searchInput');
        var pageSizeSelect = document.getElementById('pageSizeSelect');
        var chips = document.querySelectorAll('.filter-chip');
        var activeFilters = [];

        try {
            var urlParams = new URLSearchParams(window.location.search);
            var filterParam = urlParams.get('filter');
            if (filterParam) {
                activeFilters = [filterParam];
                sessionStorage.setItem('studentFilters', JSON.stringify(activeFilters));
                window.history.replaceState({}, document.title, '?route=/student/courses');
            } else {
                var stored = sessionStorage.getItem('studentFilters');
                if (stored) {
                    var parsed = JSON.parse(stored);
                    activeFilters = Array.isArray(parsed) ? parsed.filter(function (v) { return typeof v === 'string'; }) : [];
                }
            }
        } catch (e) {
            console.error('Gagal membaca filter dari session:', e);
        }

        var chipContainer = document.getElementById('chip-container');
        var semuaChip = chipContainer ? chipContainer.querySelector('[data-filter="Semua"]') : null;
        var currentPage = 1;

        function toggleDynamicFilter(f) {
            activeFilters = activeFilters.includes(f)
                ? activeFilters.filter(function (item) { return item !== f; })
                : [f];
            sessionStorage.setItem('studentFilters', JSON.stringify(activeFilters));
            updateUI();
        }

        function syncChipsFromActiveFilters() {
            if (!chipContainer) return;
            activeFilters.forEach(function (filter) {
                if (filter === 'Semua') return;
                var targetChip = Array.from(chips).find(function (chip) { return chip.dataset.filter === filter; });
                if (!targetChip) {
                    targetChip = createExtraFilterChip(filter, toggleDynamicFilter);
                }
                if (semuaChip && semuaChip.nextSibling) {
                    chipContainer.insertBefore(targetChip, semuaChip.nextSibling);
                } else {
                    chipContainer.appendChild(targetChip);
                }
            });
            chips = document.querySelectorAll('.filter-chip');
        }

        function collectVisibleCards(query) {
            var visibleCards = [];
            document.querySelectorAll('.course-card').forEach(function (card) {
                var showBySearch = !query || card.textContent.toLocaleLowerCase('id').includes(query);
                var showByFilter = true;
                if (chipContainer && activeFilters.length > 0) {
                    var cardFilters = readCardFilters(card);
                    showByFilter = activeFilters.some(function (f) { return cardFilters.includes(f); });
                }
                if (showBySearch && showByFilter) visibleCards.push(card);
                card.style.display = 'none';
            });
            return visibleCards;
        }

        function updatePaginationControls(visibleCount, itemsPerPage, maxPage) {
            var pagContainer = document.getElementById('paginationContainer');
            var prevPageBtn = document.getElementById('prevPageBtn');
            var nextPageBtn = document.getElementById('nextPageBtn');
            if (visibleCount > itemsPerPage) {
                pagContainer?.classList.remove('hidden');
                var pageIndicator = document.getElementById('pageIndicator');
                if (pageIndicator) pageIndicator.textContent = 'Halaman ' + currentPage + ' dari ' + maxPage;
                if (prevPageBtn) prevPageBtn.disabled = currentPage === 1;
                if (nextPageBtn) nextPageBtn.disabled = currentPage === maxPage;
            } else {
                pagContainer?.classList.add('hidden');
                if (prevPageBtn) prevPageBtn.disabled = true;
                if (nextPageBtn) nextPageBtn.disabled = true;
            }
        }

        function updateUI() {
            var itemsPerPage = Number(pageSizeSelect?.value) || 25;
            chips.forEach(function (chip) {
                var f = chip.dataset.filter;
                var isSelected = f === 'Semua' ? activeFilters.length === 0 : activeFilters.includes(f);
                styleFilterChip(chip, isSelected);
            });

            var query = searchInput ? searchInput.value.toLowerCase().trim() : '';
            var visibleCards = collectVisibleCards(query);

            var maxPage = Math.ceil(visibleCards.length / itemsPerPage);
            currentPage = Math.max(1, Math.min(currentPage, maxPage || 1));

            var startIdx = (currentPage - 1) * itemsPerPage;
            visibleCards.slice(startIdx, startIdx + itemsPerPage).forEach(function (card) {
                card.style.display = '';
            });

            var filterEmpty = document.getElementById('courseFilterEmpty');
            if (filterEmpty) {
                var showEmpty = visibleCards.length === 0;
                filterEmpty.classList.toggle('hidden', !showEmpty);
                filterEmpty.style.display = showEmpty ? 'flex' : 'none';
            }

            updatePaginationControls(visibleCards.length, itemsPerPage, maxPage);
        }

        syncChipsFromActiveFilters();

        window.addEventListener('pageshow', function (event) {
            if (event.persisted) {
                window.location.reload();
                return;
            }
            try {
                var stored = sessionStorage.getItem('studentFilters');
                if (stored) {
                    var parsed = JSON.parse(stored);
                    activeFilters = Array.isArray(parsed) ? parsed.filter(function (v) { return typeof v === 'string'; }) : [];
                    syncChipsFromActiveFilters();
                    updateUI();
                }
            } catch (e) {
                console.error(e);
            }
        });

        var triggerListUpdate = function () {
            if (typeof window.dlsScheduleListSwap === 'function') {
                window.dlsScheduleListSwap(updateUI, 110);
            } else {
                updateUI();
            }
        };

        window.addEventListener('resize', updateUI);
        pageSizeSelect?.addEventListener('change', function () { currentPage = 1; triggerListUpdate(); });

        chips.forEach(function (chip) {
            chip.addEventListener('click', function () {
                var filter = chip.dataset.filter;
                if (filter === 'Semua') {
                    activeFilters = [];
                } else if (activeFilters.includes(filter)) {
                    activeFilters = activeFilters.filter(function (f) { return f !== filter; });
                } else {
                    activeFilters = [filter];
                }
                sessionStorage.setItem('studentFilters', JSON.stringify(activeFilters));
                currentPage = 1;
                triggerListUpdate();
            });
        });

        if (searchInput) {
            searchInput.addEventListener('input', function () {
                currentPage = 1;
                updateUI();
            });
        }

        document.getElementById('prevPageBtn')?.addEventListener('click', function () {
            if (currentPage > 1) {
                currentPage--;
                triggerListUpdate();
                document.getElementById('course-results')?.scrollIntoView({ behavior: 'smooth' });
            }
        });

        document.getElementById('nextPageBtn')?.addEventListener('click', function () {
            currentPage++;
            triggerListUpdate();
            document.getElementById('course-results')?.scrollIntoView({ behavior: 'smooth' });
        });

        updateUI();
        var courseList = document.getElementById('course-results');
        if (courseList && 'MutationObserver' in window) {
            new MutationObserver(function () { updateUI(); }).observe(courseList, { childList: true });
        }
    }

    function initUrlFeedbackToasts() {
        var params = new URLSearchParams(window.location.search);
        var isEnrolled = params.get('enrolled') === '1';
        var isError = params.get('enroll_error') === '1';
        var isUnpublished = params.get('course_unpublished') === '1';
        var unpublishedTitle = params.get('course_title') || '';
        var enrollReason = params.get('reason') || '';
        if (!isEnrolled && !isError && !isUnpublished) return;

        function notify() {
            if (!window.DLS) return;
            if (isUnpublished) {
                var label = unpublishedTitle ? ('"' + unpublishedTitle + '" ') : '';
                window.DLS.warning(
                    'Kursus Sedang Diperbarui',
                    'Course ' + label + 'sedang ditarik sementara dari publikasi oleh Admin/Trainer untuk pembaruan materi/soal. Progres belajar Anda tetap tersimpan aman.'
                );
            } else if (isEnrolled) {
                window.DLS.success('Berhasil Mendaftar!', 'Kursus baru berhasil ditambahkan ke Kursus Saya Anda.');
            } else if (isError) {
                window.DLS.error('Gagal Mendaftar', enrollReason || 'Kursus belum dapat didaftarkan. Silakan coba kembali.');
            } else {
                /* Guarded above by !isEnrolled && !isError && !isUnpublished */
            }
            params.delete('enrolled');
            params.delete('enroll_error');
            params.delete('reason');
            params.delete('course_unpublished');
            params.delete('course_title');
            var nextQuery = params.toString();
            window.history.replaceState({}, '', window.location.pathname + (nextQuery ? '?' + nextQuery : ''));
        }

        if (window.DLS) notify();
        else window.addEventListener('DLSReady', notify, { once: true });
    }

    function boot() {
        initViewAndSort();
        initFilteringAndPagination();
        initUrlFeedbackToasts();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
}());

