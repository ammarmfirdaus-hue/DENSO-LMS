<?php
/**
 * @var mixed $stats
 */
$page_title = 'Notifikasi - DENSO Learning';
$header_title = 'Notifikasi';
$active_tab = 'notifikasi';
$notif_count = (int) ($stats['unread_notifs'] ?? 0);
?>
<!doctype html>
<html lang="id">
<head>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php'; ?>
    <script src="assets/js/notifications/DX_LMS_M_Notifications_View.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/notifications/DX_LMS_M_Notifications_View.js') ?>" defer></script>
    <script src="assets/js/DX_LMS_M_Notifications_Client.js?v=<?= (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Notifications_Client.js') ?>" defer></script>
</head>
<body class="dls-app-shell min-h-screen bg-surface text-on-surface antialiased">
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Header.php'; ?>

    <main class="dls-main min-w-0 px-4 pb-24 pt-20 lg:ml-[240px] lg:px-8 lg:pb-10">
        <div class="w-full min-w-0 max-w-none space-y-4">
            <?php
            $topbar_title = 'Notifikasi';
            $topbar_subtitle = 'Pengumuman, publikasi nilai, dan pembaruan pembelajaran Anda.';
            $topbar_show_search = false;
            include APP_ROOT . '/includes/components/DX_LMS_M_Workspace_Topbar.php';
            ?>
            <!-- Clean Flat Header Row (Hidden H2 on mobile to avoid duplication) -->
            <section class="hidden lg:flex flex-wrap items-end justify-between gap-2">
                <div>
                    <h2 class="text-xl font-bold tracking-tight text-[#25292e] dark:text-slate-100">Notifikasi</h2>
                    <p class="mt-0.5 text-sm text-[#666d75] dark:text-slate-400">Pengumuman, publikasi nilai, dan pembaruan pembelajaran Anda.</p>
                </div>
                <span class="inline-flex items-center gap-1.5 rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] px-3 py-1.5 text-xs font-semibold text-[#25292e] dark:text-slate-200">
                    <span class="size-2 rounded-full bg-[#d71920]"></span>
                    <span class="tabular-nums" data-notification-unread-count><?= $notif_count ?></span> belum dibaca
                </span>
            </section>

            <!-- Control Bar Card -->
            <section class="w-full max-w-none rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:p-4 dark:border-slate-800 dark:bg-slate-900">
                <div class="flex flex-col gap-2.5 lg:flex-row lg:items-center">
                    <!-- Search -->
                    <label class="relative block min-w-0 flex-1">
                        <span
                            class="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[19px] text-slate-400"
                            aria-hidden="true">
                            search
                        </span>
                        <span class="sr-only">Cari notifikasi</span>
                        <input
                            type="search"
                            id="notificationSearch"
                            placeholder="Cari judul, pengirim, atau isi notifikasi..."
                            class="fd-input fd-search-input h-[42px] w-full rounded-xl pl-11 text-sm">
                    </label>

                    <div class="flex flex-wrap items-center gap-2">
                        <!-- Date Filter -->
                        <label class="block w-full sm:w-[165px]">
                            <span class="sr-only">Filter berdasarkan tanggal</span>
                            <input
                                type="date"
                                id="notificationDate"
                                class="fd-input h-[42px] w-full rounded-xl text-sm">
                        </label>

                        <!-- Mark All as Read -->
                        <button
                            type="button"
                            id="notificationMarkAll"
                            data-dls-action-ignore="true"
                            class="inline-flex h-[42px] flex-1 sm:flex-initial shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                            <span class="material-symbols-outlined text-[18px] text-emerald-600 dark:text-emerald-400" aria-hidden="true">done_all</span>
                            <span>Tandai Dibaca</span>
                        </button>

                        <!-- Clear History -->
                        <button
                            type="button"
                            id="notificationClearAll"
                            data-dls-action-ignore="true"
                            class="inline-flex h-[42px] flex-1 sm:flex-initial shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-red-200 bg-red-50/70 px-3.5 text-xs font-bold text-[#d71920] transition hover:bg-red-100/80 disabled:cursor-not-allowed disabled:opacity-45 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/70">
                            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">delete</span>
                            <span>Hapus Riwayat</span>
                        </button>
                    </div>
                </div>

                <!-- Category Filter Pills -->
                <div class="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div class="max-w-full overflow-x-auto overscroll-x-contain hide-scrollbar" role="region" aria-label="Kategori notifikasi">
                        <div data-dls-action-ignore="true" class="flex w-max min-w-full gap-1.5 rounded-xl bg-slate-100/90 p-1 dark:bg-slate-800/80" role="tablist" aria-label="Filter kategori">
                            <?php foreach (
                                [
                                    'all' => 'Semua', 'unread' => 'Belum Dibaca', 'important' => 'Penting',
                                    'announcement' => 'Pengumuman', 'course' => 'Course', 'assessment' => 'Assessment',
                                    'forum' => 'Forum', 'system' => 'System',
                                ] as $filter => $label
) : ?>
                            <button type="button" data-dls-action-ignore="true" class="notification-filter fd-filter-chip shrink-0 whitespace-nowrap" data-filter="<?= e($filter) ?>" aria-selected="false" role="tab">
                                                                                  <?= e($label) ?>
                            </button>
                            <?php endforeach; ?>
                        </div>
                    </div>
                </div>
            </section>

            <!-- Summary & Expand/Collapse All Bar -->
            <div class="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div class="flex flex-wrap items-center gap-2">
                    <p class="text-xs font-medium text-slate-600 dark:text-slate-300" id="notificationResultCount" aria-live="polite">Memuat notifikasi...</p>
                    <span class="hidden lg:inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-[#d71920] dark:bg-red-950/50 dark:text-red-300">
                        <span class="size-1.5 rounded-full bg-[#d71920]"></span>
                        <span class="fd-mono" data-notification-unread-count><?= $notif_count ?></span> belum dibaca
                    </span>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        id="notificationListToggle"
                        data-dls-action-ignore="true"
                        aria-expanded="true"
                        class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 shadow-2xs transition hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">visibility_off</span>
                        <span>Sembunyikan List</span>
                    </button>
                    <button
                        type="button"
                        id="notificationToggleAll"
                        data-dls-action-ignore="true"
                        class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 shadow-2xs transition hover:border-slate-300 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">unfold_more</span>
                        <span>Buka Semua</span>
                    </button>
                </div>
            </div>

            <div id="notificationHiddenNotice" hidden class="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                <span class="material-symbols-outlined mb-2 block text-[30px] text-slate-400" aria-hidden="true">visibility_off</span>
                <p class="text-sm font-bold text-slate-900 dark:text-white">Daftar Notifikasi Disembunyikan</p>
                <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">Klik tombol &quot;Tampilkan List&quot; untuk melihat kembali notifikasi terbaru Anda.</p>
            </div>

            <p id="notificationMessage" hidden class="mb-2"></p>
            <div id="dlsNotifSkeleton" data-dls-content-skeleton aria-hidden="true" class="grid grid-cols-1 gap-2.5">
                <?php for ($sk = 0; $sk < 4; $sk++) : ?>
                <div class="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-2">
                    <div class="dls-skel-box h-4 w-1/2"></div>
                    <div class="dls-skel-box h-3 w-1/3"></div>
                    <div class="dls-skel-box h-3 w-4/5"></div>
                </div>
                <?php endfor; ?>
            </div>
            <div id="studentNotifications" data-dls-content-target class="min-w-0 space-y-2.5" aria-live="polite">
                <div class="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-sm text-slate-500 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">Memuat notifikasi...</div>
            </div>
            <div data-dls-content-target class="pt-1">
                <?php include APP_ROOT . '/includes/components/DX_LMS_M_Pagination.php'; ?>
            </div>
        </div>
    </main>

    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php'; ?>
    <script>
        (function() {
            var input = document.getElementById('notificationSearch');
            if (!input || !input.parentElement) return;
            var wrap = input.parentElement;
            wrap.classList.add('relative');
            var box = document.createElement('div');
            box.className = 'dls-workspace-search-dropdown hidden';
            box.setAttribute('role', 'listbox');
            box.setAttribute('aria-label', 'Saran pencarian');
            wrap.appendChild(box);

            function render() {
                var q = input.value.trim().toLowerCase();
                if (!q) {
                    box.classList.add('hidden');
                    box.innerHTML = '';
                    return;
                }
                var seen = Object.create(null);
                var items = [];
                document.querySelectorAll('#studentNotifications h2, #studentNotifications h3, #studentNotifications strong').forEach(function(el) {
                    var txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
                    if (!txt || txt.length < 2) return;
                    var key = txt.toLowerCase();
                    if (seen[key] || key.indexOf(q) === -1) return;
                    seen[key] = true;
                    items.push(txt);
                });
                box.innerHTML = '';
                if (!items.length) {
                    box.classList.add('hidden');
                    return;
                }
                items.slice(0, 6).forEach(function(label) {
                    var btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'dls-workspace-search-item';
                    btn.textContent = label;
                    btn.addEventListener('mousedown', function(e) {
                        e.preventDefault();
                        input.value = label;
                        box.classList.add('hidden');
                        input.dispatchEvent(new Event('input', { bubbles: true }));
                    });
                    box.appendChild(btn);
                });
                box.classList.remove('hidden');
            }

            input.addEventListener('input', render);
            input.addEventListener('focus', function() { if (input.value.trim()) render(); });
            document.addEventListener('click', function(e) { if (!wrap.contains(e.target)) box.classList.add('hidden'); });
        })();
    </script>
</body>
</html>
