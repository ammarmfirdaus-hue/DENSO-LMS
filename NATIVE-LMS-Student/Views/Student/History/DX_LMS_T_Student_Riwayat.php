<?php
/**
 * Tampilan Riwayat Belajar Siswa DLS (DLS Student History View).
 *
 * Menyajikan rekam jejak pelatihan yang telah diselesaikan oleh siswa
 * beserta pencapaian nilainya.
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
        <!-- Header & Stats Section -->
        <section class="px-container-margin py-2 lg:py-0 mb-5">
            <div class="lg:hidden mb-4">
                <h1 class="fd-h1 text-[22px] font-bold text-[#181824] dark:text-white mb-[4px]">Riwayat Belajar</h1>
                <p class="fd-body text-[13px] text-[#64748B]">Pantau course yang telah Anda selesaikan dan pencapaian nilainya.</p>
                <div class="relative mt-3">
                    <span class="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[18px] text-[#64748B]">search</span>
                    <input type="text" oninput="var d=document.getElementById('searchInput');if(d){d.value=this.value;d.dispatchEvent(new Event('input'));}" class="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-[13px]" placeholder="Cari riwayat course...">
                </div>
            </div>
            <!-- Stats Card -->
            <div class="lms-card p-[20px] flex items-center justify-between gap-4">
                <div>
                    <span class="rounded-full bg-[#DCFCE7] px-3 py-1 text-[11px] font-bold text-[#16A34A] uppercase tracking-wider">Total Kursus Selesai</span>
                    <p class="mt-2 text-[13px] text-[#64748B]">Semua pelatihan wajib yang berhasil Anda tuntaskan.</p>
                </div>
                <div class="flex items-center gap-[10px] shrink-0">
                    <span class="fd-mono text-[34px] leading-none text-[#181824] dark:text-white font-bold tracking-tight"><?= e(
                        (string) $stats['completed_count'],
                    ) ?></span>
                    <span class="material-symbols-outlined text-[#16A34A] text-[30px]" style='font-variation-settings: "FILL" 1;'>verified</span>
                </div>
            </div>
        </section>
        <?php if (!empty($quickResumeCourse)): ?>
        <!-- Lanjutkan Aktivitas -->
        <section class="px-container-margin mb-6 space-y-2.5">
            <div class="flex items-center justify-between">
                <h2 class="text-[17px] font-bold text-[#181824] dark:text-white">Lanjutkan Aktivitas</h2>
                <a href="?route=/student/courses" class="dls-riwayat-cta inline-flex items-center px-2 text-[12px] font-semibold text-[#64748B] hover:text-[#DC2626]">Katalog →</a>
            </div>
            <div class="lms-card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div class="flex items-center gap-3.5 min-w-0">
                    <div class="flex shrink-0 items-center justify-center text-[#DC2626]">
                        <span class="material-symbols-outlined text-[32px]" style="font-variation-settings:'FILL' 1;">play_circle</span>
                    </div>
                    <div class="min-w-0">
                        <p class="truncate text-[14px] font-bold text-[#181824] dark:text-white"><?= e((string) $quickResumeCourse['title']) ?></p>
                        <p class="mt-0.5 text-[12px] text-[#64748B]">Progres saat ini <?= e((string) ($quickResumeCourse['progress'] ?? 0)) ?>% · <?= e((string) ($quickResumeCourse['modules_count'] ?? 0)) ?> Modul</p>
                    </div>
                </div>
                <div class="grid w-full grid-cols-2 items-center gap-2.5 shrink-0 sm:flex sm:w-auto">
                    <a href="?route=/student/courses" class="dls-riwayat-cta inline-flex items-center justify-center rounded-full border border-slate-200 bg-white px-4 text-[12px] font-semibold text-[#181824] transition hover:border-red-200 hover:text-[#DC2626]">Semua Course</a>
                    <a href="?route=/student/course/detail&amp;id=<?= urlencode((string) ($quickResumeCoursePublicId ?? '')) ?>" class="dls-riwayat-cta inline-flex items-center justify-center rounded-full bg-[#FEF2F2] px-4 text-[12px] font-bold text-[#DC2626] transition hover:bg-[#DC2626] hover:text-white">
                        <?= ($quickResumeCourse['status'] ?? '') === 'sedang_dipelajari' ? 'Lanjutkan' : 'Mulai Belajar' ?>
                    </a>
                </div>
            </div>
        </section>
        <?php endif; ?>

        <!-- Course List Skeleton (Header & Stats Card tetap tampil) -->
        <section id="dlsRiwayatCardsSkeleton" data-dls-content-skeleton aria-hidden="true" class="px-container-margin grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[18px] pt-2">
            <?php for ($sk = 0; $sk < 3; $sk++): ?>
            <div class="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
                <div class="dls-skel-box h-36 w-full rounded-none"></div>
                <div class="space-y-3 p-4">
                    <div class="dls-skel-box h-4 w-4/5"></div>
                    <div class="dls-skel-box h-3 w-full"></div>
                    <div class="dls-skel-box h-9 w-full rounded-xl"></div>
                </div>
            </div>
            <?php endfor; ?>
        </section>

        <!-- Course List -->
        <section id="course-results" data-dls-content-target class="px-container-margin grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[18px] pt-2">
            <?php
            $card_context = 'riwayat';
            foreach ($completedCourses as $c):
                include APP_ROOT . '/includes/components/DX_LMS_M_Course_Card.php';
            endforeach;
            ?>
        </section>

        <!-- Pagination Controls -->
        <div data-dls-content-target>
            <?php include APP_ROOT . '/includes/components/DX_LMS_M_Pagination.php'; ?>
        </div>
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
        });
    </script>

    <!-- SweetAlert2 & DLS Helpers (loaded with defer for optimal performance) -->
    <script src="assets/js/DX_LMS_M_SweetAlert2.min.js" defer></script>
    <script src="assets/js/DX_LMS_M_Helpers.js" defer></script>


</body>

</html>
