// Shared session accordion toggle and paginated session-search controller for course & history details.
(function () {
    window.toggleSessionCard = function (bodyId) {
        var body = document.getElementById(bodyId);
        var chev = document.getElementById(bodyId + '_chev');
        if (!body) return;
        var isHidden = body.classList.toggle('hidden');
        if (chev) chev.style.transform = isHidden ? 'rotate(-90deg)' : 'rotate(0deg)';
        var btn = body.previousElementSibling;
        if (btn) btn.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
    };

    window.dlsInitSessionList = function (cfg) {
        var search = document.getElementById(cfg.searchId);
        var countEl = document.getElementById(cfg.countId);
        var emptyEl = document.getElementById(cfg.emptyId);
        var resetBtn = document.getElementById(cfg.resetId);
        var sessions = Array.from(document.querySelectorAll(cfg.cardSelector));
        var pageSize = document.getElementById('pageSizeSelect');
        var pagination = document.getElementById('paginationContainer');
        var page = 1;

        function renderSessions() {
            var query = (search ? search.value : '').trim().toLocaleLowerCase('id');
            var matching = sessions.filter(function (s) {
                return !query || (s.textContent || '').toLocaleLowerCase('id').includes(query);
            });
            var size = Number(pageSize ? pageSize.value : 25) || 25;
            var pages = Math.max(1, Math.ceil(matching.length / size));
            page = Math.min(Math.max(page, 1), pages);

            sessions.forEach(function (s) { s.hidden = true; });
            matching.slice((page - 1) * size, page * size).forEach(function (s) { s.hidden = false; });

            if (countEl) {
                countEl.textContent = query
                    ? ('Ditemukan ' + matching.length + ' dari ' + sessions.length + ' sesi')
                    : ('Menampilkan ' + sessions.length + ' sesi');
            }
            if (emptyEl) emptyEl.classList.toggle('hidden', matching.length > 0 || sessions.length === 0);
            if (pagination) {
                pagination.classList.toggle('hidden', matching.length <= size);
                var ind = document.getElementById('pageIndicator');
                var prev = document.getElementById('prevPageBtn');
                var next = document.getElementById('nextPageBtn');
                if (ind) ind.textContent = 'Halaman ' + page + ' dari ' + pages;
                if (prev) prev.disabled = page === 1;
                if (next) next.disabled = page === pages;
            }
        }

        if (search) search.addEventListener('input', function () { page = 1; renderSessions(); });
        if (resetBtn) {
            resetBtn.addEventListener('click', function () {
                if (search) search.value = '';
                page = 1;
                renderSessions();
            });
        }
        if (pageSize) pageSize.addEventListener('change', function () { page = 1; renderSessions(); });
        document.getElementById('prevPageBtn')?.addEventListener('click', function () { page--; renderSessions(); });
        document.getElementById('nextPageBtn')?.addEventListener('click', function () { page++; renderSessions(); });
        renderSessions();
    };
})();

