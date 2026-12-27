<?php
/**
 * Tampilan Riwayat Belajar Siswa DLS (DLS Student History View).
 *
 * Menyajikan rekam jejak pelatihan yang telah diselesaikan oleh siswa
 * beserta pencapaian nilainya.

 * @var mixed $stats
 * @var mixed $completedCourses
 * @var mixed $certificates
 * @var mixed $quickResumeCourse
 * @var string $quickResumeCoursePublicId
 */
$active_tab = 'riwayat'; ?>
<!DOCTYPE html>
<html lang="id">

<head>
    <?php
    $page_title = 'Riwayat Belajar - LMS';
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php';
    ?>
    <style>
        .pb-safe {
            padding-bottom: env(safe-area-inset-bottom, 20px);
        }

        .pt-safe {
            padding-top: env(safe-area-inset-top, 44px);
        }
    </style>
</head>

<body class="dls-app-shell bg-background text-on-background font-body-md min-h-screen flex flex-col">
    <!-- TopAppBar Shared Component -->
    <?php
    $header_title = 'Riwayat';
    $notif_count = isset($stats['unread_notifs']) ? $stats['unread_notifs'] : 0;
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php';
    ?>
    <main class="dls-main flex-1 pt-[72px] pb-32 lg:ml-[240px] transition-all duration-300">
        <?php
        $topbar_title = 'Riwayat Belajar';
        $topbar_subtitle = 'Pantau course yang telah Anda selesaikan dan pencapaian nilainya.';
        $topbar_search_id = 'searchInput';
        $topbar_search_placeholder = 'Cari riwayat course...';
        include APP_ROOT . '/includes/components/DX_LMS_M_Workspace_Topbar.php';
        ?>
        <!-- Clean Flat KPI Row (Pure Tailwind, Real DB Data) -->
        <?php
        $riwDone = (int) ($stats['completed_count'] ?? count($completedCourses ?? []));
        $riwActive = (int) ($stats['active_count'] ?? 0);
        $riwAvg = (int) round((float) ($stats['avg_score'] ?? 0));
        $riwCerts = (int) ($stats['certificates_count'] ?? count($certificates ?? []));
        $certificates = is_array($certificates ?? null) ? $certificates : [];
        ?>
        <section class="space-y-4">
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3.5">
                <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-3 sm:p-4">
                    <div class="flex items-center justify-between gap-1">
                        <p class="text-[11px] sm:text-xs font-medium text-[#666d75] dark:text-slate-400 truncate">Selesai</p>
                        <span class="hidden sm:inline-flex material-symbols-outlined text-[18px] text-[#94a3b8] dark:text-slate-500" aria-hidden="true">verified</span>
                    </div>
                    <p class="mt-1 sm:mt-2 text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-white"><?= $riwDone ?></p>
                </div>
                <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-3 sm:p-4">
                    <div class="flex items-center justify-between gap-1">
                        <p class="text-[11px] sm:text-xs font-medium text-[#666d75] dark:text-slate-400 truncate">Berjalan</p>
                        <span class="hidden sm:inline-flex material-symbols-outlined text-[18px] text-[#94a3b8] dark:text-slate-500" aria-hidden="true">pending_actions</span>
                    </div>
                    <p class="mt-1 sm:mt-2 text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-white"><?= $riwActive ?></p>
                </div>
                <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-3 sm:p-4">
                    <div class="flex items-center justify-between gap-1">
                        <p class="text-[11px] sm:text-xs font-medium text-[#666d75] dark:text-slate-400 truncate">Rata-Rata</p>
                        <span class="hidden sm:inline-flex material-symbols-outlined text-[18px] text-[#94a3b8] dark:text-slate-500" aria-hidden="true">grade</span>
                    </div>
                    <p class="mt-1 sm:mt-2 text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-white"><?= $riwDone > 0 || $riwAvg > 0 ? ($riwAvg . '%') : '—' ?></p>
                </div>
                <a href="#student-certificates-section" class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-3 sm:p-4 transition hover:border-[#d71920]/50">
                    <div class="flex items-center justify-between gap-1">
                        <p class="text-[11px] sm:text-xs font-medium text-[#666d75] dark:text-slate-400 truncate">Sertifikat</p>
                        <span class="hidden sm:inline-flex material-symbols-outlined text-[18px] text-[#d71920] dark:text-[#ff5f63]" aria-hidden="true">workspace_premium</span>
                    </div>
                    <p class="mt-1 sm:mt-2 text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-white"><?= $riwCerts ?></p>
                </a>
            </div>

            <!-- Search Toolbar -->
            <div class="flex flex-col gap-3 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <p class="text-sm font-semibold text-[#25292e] dark:text-white">Riwayat &amp; Sertifikat</p>
                <label class="relative w-full sm:w-64">
                    <span class="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-[#666d75]" aria-hidden="true">search</span>
                    <input id="searchInput" type="search" class="h-9 w-full rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#121212] pl-9 pr-3 text-xs text-[#25292e] dark:text-white" placeholder="Cari riwayat course...">
                </label>
            </div>
        </section>
        <?php if (!empty($quickResumeCourse)) : ?>
        <!-- Lanjutkan Aktivitas -->
        <section class="px-container-margin mb-6 space-y-2.5">
            <div class="flex items-center justify-between">
                <h2 class="text-[17px] font-bold text-[#181824] dark:text-white">Lanjutkan Aktivitas</h2>
                <a href="?route=/student/courses" class="dls-riwayat-cta inline-flex items-center px-2 text-[12px] font-semibold text-[#475569] dark:text-slate-300 hover:text-[#d71920]">Katalog →</a>
            </div>
            <div class="lms-card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="flex shrink-0 items-center justify-center text-[#d71920]">
                        <span class="material-symbols-outlined text-[32px]" style="font-variation-settings:'FILL' 1;">play_circle</span>
                    </div>
                    <div class="min-w-0">
                        <p class="line-clamp-2 text-[14px] font-bold text-[#181824] dark:text-white leading-snug"><?= e((string) $quickResumeCourse['title']) ?></p>
                        <p class="mt-0.5 text-[12px] text-[#64748B]">Progres saat ini <?= e((string) ($quickResumeCourse['progress'] ?? 0)) ?>% · <?= e((string) ($quickResumeCourse['modules_count'] ?? 0)) ?> Modul</p>
                    </div>
                </div>
                <div class="grid w-full grid-cols-2 items-center gap-2.5 shrink-0 sm:flex sm:w-auto">
                    <a href="?route=/student/courses" class="dls-riwayat-cta inline-flex h-10 items-center justify-center rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#242424] px-4 text-xs font-semibold text-[#181824] dark:text-[#ededed] transition hover:border-[#d71920]">Semua Course</a>
                    <a href="?route=/student/course/detail&amp;id=<?= urlencode((string) ($quickResumeCoursePublicId ?? '')) ?>" class="dls-riwayat-cta inline-flex h-10 items-center justify-center rounded-lg bg-[#d71920] px-4 text-xs font-bold text-white transition hover:bg-[#b9141b]">
                        <?= ($quickResumeCourse['status'] ?? '') === 'sedang_dipelajari' ? 'Lanjutkan' : 'Mulai Belajar' ?>
                    </a>
                </div>
            </div>
        </section>
        <?php endif; ?>

        <!-- Course List Skeleton (Header & Stats Card tetap tampil) -->
        <section id="dlsRiwayatCardsSkeleton" data-dls-content-skeleton aria-hidden="true" class="px-container-margin grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[18px] pt-2">
            <?php for ($sk = 0; $sk < 3; $sk++) : ?>
            <div class="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
                <div class="dls-skel-box h-36 w-full rounded-none"></div>
                <div class="space-y-3 p-4">
                    <div class="dls-skel-box size-4/5"></div>
                    <div class="dls-skel-box h-3 w-full"></div>
                    <div class="dls-skel-box h-9 w-full rounded-xl"></div>
                </div>
            </div>
            <?php endfor; ?>
        </section>

        <!-- Course History Header & Hide/Show Content Control -->
        <section class="px-container-margin flex flex-wrap items-center justify-between gap-2 pt-2">
            <div>
                <h2 class="text-[17px] font-bold text-[#181824] dark:text-white">Riwayat Course Selesai</h2>
                <p class="text-[12px] text-[#64748B] dark:text-slate-400">Daftar pelatihan yang telah Anda selesaikan beserta status nilai.</p>
            </div>
            <button
                type="button"
                id="riwayatCoursesToggle"
                aria-expanded="false"
                class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#1a1a1a] px-3 text-xs font-semibold text-[#25292e] dark:text-[#ededed] transition hover:border-[#d71920]">
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">unfold_more</span>
                <span>Tampilkan Isi</span>
            </button>
        </section>

        <!-- Course List -->
        <section id="course-results" data-dls-content-target class="px-container-margin grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[18px] pt-2">
            <?php
            $card_context = 'riwayat';
            foreach ($completedCourses as $c) :
                include APP_ROOT . '/includes/components/DX_LMS_M_Course_Card.php';
            endforeach;
            ?>
            <?php if (empty($completedCourses)) : ?>
            <div class="col-span-full flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] px-6 py-12 text-center">
                <span class="material-symbols-outlined mb-3 block text-[40px] text-[#666d75] dark:text-[#8f8f8f] opacity-60" aria-hidden="true">history_edu</span>
                <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Belum ada riwayat course selesai.</p>
                <p class="mt-1 text-xs text-[#666d75] dark:text-[#8f8f8f]">Course yang telah Anda selesaikan akan tampil di sini.</p>
            </div>
            <?php else : ?>
            <div id="riwayatFilterEmpty" class="hidden col-span-full [&:not(.hidden)]:flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] px-6 py-12 text-center">
                <span class="material-symbols-outlined mb-3 block text-[40px] text-[#666d75] dark:text-[#8f8f8f] opacity-60" aria-hidden="true">search_off</span>
                <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Tidak ada riwayat course yang cocok dengan kriteria pencarian.</p>
                <p class="mt-1 text-xs text-[#666d75] dark:text-[#8f8f8f]">Coba ubah kata kunci pencarian untuk melihat course lainnya.</p>
            </div>
            <?php endif; ?>
        </section>

        <!-- Pagination Controls -->
        <div id="riwayatPaginationWrap" data-dls-content-target>
            <?php include APP_ROOT . '/includes/components/DX_LMS_M_Pagination.php'; ?>
        </div>

        <!-- Student Certificates & Awards Section -->
        <section id="student-certificates-section" class="mt-8 space-y-4 scroll-mt-24">
            <div class="flex flex-wrap items-end justify-between gap-2">
                <div>
                    <p class="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#d71920] dark:text-[#ff5f63]">
                        Pencapaian &amp; Penghargaan
                    </p>
                    <h2 class="mt-0.5 text-lg font-bold text-[#25292e] dark:text-[#ededed]">
                        Sertifikat &amp; Penghargaan Saya
                    </h2>
                    <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f]">
                        Dokumen penghargaan yang diterbitkan untuk course yang telah Anda selesaikan 100%.
                    </p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <span class="inline-flex items-center rounded-full border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] px-3 py-1 text-xs font-semibold tabular-nums text-[#25292e] dark:text-[#ededed]">
                        <?= count($certificates) ?> Dokumen
                    </span>
                    <button
                        type="button"
                        id="riwayatCertsToggle"
                        aria-expanded="false"
                        class="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#1a1a1a] px-3 text-xs font-semibold text-[#25292e] dark:text-[#ededed] transition hover:border-[#d71920]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">unfold_more</span>
                        <span>Tampilkan Isi</span>
                    </button>
                </div>
            </div>

            <div id="riwayatCertsBody">
            <?php if (!empty($certificates)) : ?>
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <?php
                $riwayatCertsCollapsible = true;
                foreach ($certificates as $cert) :
                    include APP_ROOT . '/includes/components/DX_LMS_M_Certificate_Card.php';
                endforeach;
                unset($riwayatCertsCollapsible);
                ?>
            </div>
            <?php else : ?>
            <div class="rounded-xl border border-dashed border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#1a1a1a] p-8 text-center">
                <span class="mx-auto grid size-12 place-items-center rounded-xl bg-[#f8f7f5] dark:bg-[#242424] text-[#666d75] dark:text-[#8f8f8f]">
                    <span class="material-symbols-outlined text-[26px]" aria-hidden="true">workspace_premium</span>
                </span>
                <p class="mt-3 text-sm font-semibold text-[#25292e] dark:text-[#ededed]">
                    Belum ada sertifikat atau penghargaan yang diterbitkan
                </p>
                <p class="mt-1 text-xs text-[#666d75] dark:text-[#8f8f8f]">
                    <?= $riwDone > 0
                        ? 'Course yang telah selesai 100% akan mendapatkan sertifikat/penghargaan setelah diterbitkan oleh Teacher atau Admin.'
                        : 'Selesaikan course hingga 100% agar berhak menerima sertifikat dan penghargaan.' ?>
                </p>
            </div>
            <?php endif; ?>
            </div>
        </section>
    </main>
    <!-- BottomNavBar Shared Component -->
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php'; ?>
    <script>
        document.addEventListener('DOMContentLoaded', () => {
            if (localStorage.getItem('hasUnreadNotifications') === 'false') {
                document.querySelectorAll('.notification-dot').forEach(dot => dot.classList.add('hidden'));
            }
        });

        /**
         * markNotificationsRead (Fungsi JS Inline)
         * Didokumentasikan sesuai standar
         */
        function markNotificationsRead() {
            localStorage.setItem('hasUnreadNotifications', 'false');
            document.querySelectorAll('.notification-dot').forEach(dot => dot.classList.add('hidden'));
        }
    </script>
    <script>
        document.addEventListener('DOMContentLoaded', function() {
            const searchInput = document.getElementById('searchInput');
            const courseCards = document.querySelectorAll('.course-card');
            const pageSizeSelect = document.getElementById('pageSizeSelect');

            let currentPage = 1;

            function updateUI() {
                const itemsPerPage = Number(pageSizeSelect?.value) || 15;
                const query = (searchInput ? searchInput.value.toLowerCase().trim() : '');

                let visibleCards = [];

                courseCards.forEach(card => {
                    let showBySearch = true;
                    if (query) {
                        if (!card.textContent.toLocaleLowerCase('id').includes(query)) {
                            showBySearch = false;
                        }
                    }

                    if (showBySearch) {
                        visibleCards.push(card);
                    }
                    card.style.display = 'none'; /** Mengembalikan ke konfigurasi dasar dimana elemen dinamis dirahasiakan terlebih dahulu. */
                });

                /** Pengendalian skema tata halaman navigasi basis data. */
                const maxPage = Math.ceil(visibleCards.length / itemsPerPage);
                if (currentPage > maxPage) currentPage = maxPage;
                if (currentPage < 1) currentPage = 1;

                const startIdx = (currentPage - 1) * itemsPerPage;
                const endIdx = startIdx + itemsPerPage;

                visibleCards.slice(startIdx, endIdx).forEach(card => {
                    card.style.display = '';
                });

                const riwEmpty = document.getElementById('riwayatFilterEmpty');
                if (riwEmpty) {
                    const showEmpty = visibleCards.length === 0;
                    riwEmpty.classList.toggle('hidden', !showEmpty);
                    riwEmpty.style.display = showEmpty ? 'flex' : 'none';
                }

                const pagContainer = document.getElementById('paginationContainer');
                if (visibleCards.length > itemsPerPage) {
                    pagContainer.classList.remove('hidden');
                    document.getElementById('pageIndicator').textContent = 'Halaman ' + currentPage + ' dari ' + maxPage;
                    document.getElementById('prevPageBtn').disabled = currentPage === 1;
                    document.getElementById('nextPageBtn').disabled = currentPage === maxPage;
                } else {
                    pagContainer.classList.add('hidden');
                    document.getElementById('prevPageBtn').disabled = true;
                    document.getElementById('nextPageBtn').disabled = true;
                }
            }

            /** Pendaftaran pemantauan elemen berdasar aksi klik/baca interaktif. */
            window.addEventListener('resize', updateUI);
            pageSizeSelect?.addEventListener('change', () => { currentPage = 1; updateUI(); });

            if (searchInput) {
                searchInput.addEventListener('input', function(e) {
                    currentPage = 1;
                    updateUI();
                });
            }

            document.getElementById('prevPageBtn').addEventListener('click', () => {
                if (currentPage > 1) {
                    currentPage--;
                    updateUI();
                    document.getElementById('course-results').scrollIntoView({
                        behavior: 'smooth'
                    });
                }
            });

            document.getElementById('nextPageBtn').addEventListener('click', () => {
                currentPage++;
                updateUI();
                document.getElementById('course-results').scrollIntoView({
                    behavior: 'smooth'
                });
            });

            /** Fase pengerjaan susunan gambar, kerangka utama pada halaman pertama kali dimuat. */
            updateUI();

            function bindCardsContentToggle(toggleBtnId, cardSelector, storageKey) {
                const bulkBtn = document.getElementById(toggleBtnId);
                const cards = Array.from(document.querySelectorAll(cardSelector));
                if (!bulkBtn && !cards.length) return;

                let defaultHidden = true;
                try { defaultHidden = localStorage.getItem(storageKey) !== 'false'; } catch {}

                function setCardHidden(card, hidden) {
                    card.querySelectorAll('[data-card-middle="true"]').forEach((el) => {
                        el.classList.toggle('hidden', hidden);
                    });
                    const cardBtn = card.querySelector('[data-card-toggle-btn="true"]');
                    if (cardBtn) {
                        cardBtn.setAttribute('aria-expanded', String(!hidden));
                        cardBtn.setAttribute('title', hidden ? 'Tampilkan isi konten' : 'Sembunyikan isi konten');
                        const ico = cardBtn.querySelector('.material-symbols-outlined');
                        if (ico) ico.textContent = hidden ? 'expand_more' : 'expand_less';
                    }
                    card.dataset.contentHidden = hidden ? 'true' : 'false';
                }

                function updateBulkButton(hidden) {
                    if (!bulkBtn) return;
                    bulkBtn.disabled = cards.length === 0;
                    bulkBtn.setAttribute('aria-expanded', String(!hidden));
                    const ico = bulkBtn.querySelector('.material-symbols-outlined');
                    const lbl = bulkBtn.querySelector('span:last-child');
                    if (ico) ico.textContent = hidden ? 'unfold_more' : 'unfold_less';
                    if (lbl) lbl.textContent = hidden ? 'Tampilkan Isi' : 'Sembunyikan Isi';
                }

                cards.forEach((card) => {
                    const cardBtn = card.querySelector('[data-card-toggle-btn="true"]');
                    const toggleCard = (event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        const nextHidden = card.dataset.contentHidden !== 'true';
                        setCardHidden(card, nextHidden);
                    };
                    cardBtn?.addEventListener('click', toggleCard);
                    card.addEventListener('click', (event) => {
                        if (event.target?.closest?.('a, button')) return;
                        toggleCard(event);
                    });
                    setCardHidden(card, defaultHidden);
                });

                bulkBtn?.addEventListener('click', () => {
                    defaultHidden = !defaultHidden;
                    try { localStorage.setItem(storageKey, String(defaultHidden)); } catch {}
                    cards.forEach((card) => setCardHidden(card, defaultHidden));
                    updateBulkButton(defaultHidden);
                });
                updateBulkButton(defaultHidden);
            }

            bindCardsContentToggle('riwayatCoursesToggle', '[data-riwayat-course-card="true"]', 'dls_student_riwayat_courses_hidden');
            bindCardsContentToggle('riwayatCertsToggle', '[data-riwayat-cert-card="true"]', 'dls_student_riwayat_certs_hidden');
        });
    </script>

</body>

</html>
