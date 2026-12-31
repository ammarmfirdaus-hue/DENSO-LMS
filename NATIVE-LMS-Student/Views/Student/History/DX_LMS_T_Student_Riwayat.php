<?php

/**
 * Tampilan Riwayat Belajar Siswa DLS (DLS Student History View).
 */

// Renders the KPI stats grid, search bar, and optional quick-resume course card.
function dlsRenderRiwayatTopSummary(array $stats, array $completedCourses, array $certificates, ?array $quickResumeCourse, string $quickResumeCoursePublicId): void
{
    $riwDone = (int) ($stats['completed_count'] ?? count($completedCourses));
    $riwActive = (int) ($stats['active_count'] ?? 0);
    $riwAvg = (int) round((float) ($stats['avg_score'] ?? 0));
    $riwCerts = (int) ($stats['certificates_count'] ?? count($certificates));
    $kpiCardCls = 'rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-3 sm:p-4';
    $kpiValCls = 'mt-1 sm:mt-2 text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-white';
    $avgText = ($riwDone > 0 || $riwAvg > 0) ? ($riwAvg . '%') : '—';
    $resumeLabel = (($quickResumeCourse['status'] ?? '') === 'sedang_dipelajari') ? 'Lanjutkan' : 'Mulai Belajar';
    ?>
    <section class="space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3.5">
            <div class="<?= $kpiCardCls ?>">
                <div class="flex items-center justify-between gap-1"><p class="text-[11px] sm:text-xs font-medium text-[#666d75] dark:text-slate-400 truncate">Selesai</p><span class="hidden sm:inline-flex material-symbols-outlined text-[18px] text-[#94a3b8] dark:text-slate-500" aria-hidden="true">verified</span></div>
                <p class="<?= $kpiValCls ?>"><?= $riwDone ?></p>
            </div>
            <div class="<?= $kpiCardCls ?>">
                <div class="flex items-center justify-between gap-1"><p class="text-[11px] sm:text-xs font-medium text-[#666d75] dark:text-slate-400 truncate">Berjalan</p><span class="hidden sm:inline-flex material-symbols-outlined text-[18px] text-[#94a3b8] dark:text-slate-500" aria-hidden="true">pending_actions</span></div>
                <p class="<?= $kpiValCls ?>"><?= $riwActive ?></p>
            </div>
            <div class="<?= $kpiCardCls ?>">
                <div class="flex items-center justify-between gap-1"><p class="text-[11px] sm:text-xs font-medium text-[#666d75] dark:text-slate-400 truncate">Rata-Rata</p><span class="hidden sm:inline-flex material-symbols-outlined text-[18px] text-[#94a3b8] dark:text-slate-500" aria-hidden="true">grade</span></div>
                <p class="<?= $kpiValCls ?>"><?= $avgText ?></p>
            </div>
            <a href="?route=/student/riwayat#student-certificates-section" class="<?= $kpiCardCls ?> transition hover:border-[#d71920]/50">
                <div class="flex items-center justify-between gap-1"><p class="text-[11px] sm:text-xs font-medium text-[#666d75] dark:text-slate-400 truncate">Sertifikat</p><span class="hidden sm:inline-flex material-symbols-outlined text-[18px] text-[#d71920] dark:text-[#ff5f63]" aria-hidden="true">workspace_premium</span></div>
                <p class="<?= $kpiValCls ?>"><?= $riwCerts ?></p>
            </a>
        </div>
        <div class="flex flex-col gap-3 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p class="text-sm font-semibold text-[#25292e] dark:text-white">Riwayat &amp; Sertifikat</p>
            <label class="relative w-full sm:w-64">
                <span class="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-[#666d75]" aria-hidden="true">search</span>
                <input id="searchInput" type="search" class="h-9 w-full rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#121212] pl-9 pr-3 text-xs text-[#25292e] dark:text-white" placeholder="Cari riwayat course...">
            </label>
        </div>
    </section>
    <?php if (!empty($quickResumeCourse)) : ?>
    <section class="px-container-margin mb-6 space-y-2.5">
        <div class="flex items-center justify-between">
            <h2 class="text-[17px] font-bold text-[#181824] dark:text-white">Lanjutkan Aktivitas</h2>
            <a href="?route=/student/courses" class="dls-riwayat-cta inline-flex items-center px-2 text-[12px] font-semibold text-[#475569] dark:text-slate-300 hover:text-[#d71920]">Katalog &rarr;</a>
        </div>
        <div class="lms-card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-center gap-3.5 min-w-0">
                <div class="flex shrink-0 items-center justify-center text-[#d71920]"><span class="material-symbols-outlined text-[32px]" style="font-variation-settings:'FILL' 1;">play_circle</span></div>
                <div class="min-w-0">
                    <p class="line-clamp-2 text-[14px] font-bold text-[#181824] dark:text-white leading-snug"><?= e((string) $quickResumeCourse['title']) ?></p>
                    <p class="mt-0.5 text-[12px] text-[#64748B] dark:text-slate-400">Progres saat ini <?= e((string) ($quickResumeCourse['progress'] ?? 0)) ?>% &middot; <?= e((string) ($quickResumeCourse['modules_count'] ?? 0)) ?> Modul</p>
                </div>
            </div>
            <div class="grid w-full grid-cols-2 items-center gap-2.5 shrink-0 sm:flex sm:w-auto">
                <a href="?route=/student/courses" class="dls-riwayat-cta inline-flex h-10 items-center justify-center rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#242424] px-4 text-xs font-semibold text-[#181824] dark:text-[#ededed] transition hover:border-[#d71920]">Semua Course</a>
                <a href="?route=/student/course/detail&amp;id=<?= urlencode($quickResumeCoursePublicId) ?>" class="dls-riwayat-cta inline-flex h-10 items-center justify-center rounded-lg bg-[#d71920] px-4 text-xs font-bold text-white transition hover:bg-[#b9141b]"><?= $resumeLabel ?></a>
            </div>
        </div>
    </section>
    <?php endif;
}

// Renders completed courses cards grid, pagination, and student certificates grid.
function dlsRenderRiwayatCoursesAndCerts(array $completedCourses, array $certificates, int $riwDone): void
{
    $emptyCardCls = 'col-span-full w-full flex-col items-center justify-center rounded-2xl border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] px-6 py-12 text-center';
    ?>
    <section id="dlsRiwayatCardsSkeleton" data-dls-content-skeleton aria-hidden="true" class="px-container-margin grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[18px] pt-2">
        <?php for ($sk = 0; $sk < 3; $sk++) : ?>
        <div class="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div class="dls-skel-box h-36 w-full rounded-none"></div>
            <div class="space-y-3 p-4"><div class="dls-skel-box h-4 w-4/5 rounded-md"></div><div class="dls-skel-box h-3 w-full rounded-md"></div><div class="dls-skel-box h-9 w-full rounded-xl"></div></div>
        </div>
        <?php endfor; ?>
    </section>
    <section id="course-results" data-dls-content-target class="px-container-margin grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[18px] pt-2">
        <?php
        foreach ($completedCourses as $c) {
            dlsRenderComponent('DX_LMS_M_Course_Card', ['c' => $c, 'card_context' => 'riwayat']);
        }
        if (empty($completedCourses)) : ?>
        <div class="flex <?= $emptyCardCls ?>">
            <span class="material-symbols-outlined mb-3 block text-[40px] text-[#666d75] dark:text-[#8f8f8f] opacity-60" aria-hidden="true">history_edu</span>
            <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Belum ada riwayat course selesai.</p>
            <p class="mt-1 text-xs text-[#666d75] dark:text-[#8f8f8f]">Course yang telah Anda selesaikan akan tampil di sini.</p>
        </div>
        <?php else : ?>
        <div id="riwayatFilterEmpty" class="hidden [&:not(.hidden)]:flex <?= $emptyCardCls ?>">
            <span class="material-symbols-outlined mb-3 block text-[40px] text-[#666d75] dark:text-[#8f8f8f] opacity-60" aria-hidden="true">search_off</span>
            <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Tidak ada riwayat course yang cocok dengan kriteria pencarian.</p>
            <p class="mt-1 text-xs text-[#666d75] dark:text-[#8f8f8f]">Coba ubah kata kunci pencarian untuk melihat course lainnya.</p>
        </div>
        <?php endif; ?>
    </section>
    <div data-dls-content-target><?php dlsRenderComponent('DX_LMS_M_Pagination'); ?></div>
    <section id="student-certificates-section" class="mt-8 space-y-4 scroll-mt-24">
        <div class="flex flex-wrap items-end justify-between gap-2">
            <div>
                <p class="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#d71920] dark:text-[#ff5f63]">Pencapaian &amp; Penghargaan</p>
                <h2 class="mt-0.5 text-lg font-bold text-[#25292e] dark:text-[#ededed]">Sertifikat &amp; Penghargaan Saya</h2>
                <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f]">Dokumen penghargaan yang diterbitkan untuk course yang telah Anda selesaikan 100%.</p>
            </div>
            <span class="inline-flex items-center rounded-full border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] px-3 py-1 text-xs font-semibold tabular-nums text-[#25292e] dark:text-[#ededed]"><?= count($certificates) ?> Dokumen</span>
        </div>
        <?php if (!empty($certificates)) : ?>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <?php foreach ($certificates as $cert) {
                dlsRenderComponent('DX_LMS_M_Certificate_Card', ['cert' => $cert]);
            } ?>
        </div>
        <?php else : ?>
        <div class="rounded-xl border border-dashed border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#1a1a1a] p-8 text-center">
            <span class="mx-auto grid size-12 place-items-center rounded-xl bg-[#f8f7f5] dark:bg-[#242424] text-[#666d75] dark:text-[#8f8f8f]"><span class="material-symbols-outlined text-[26px]" aria-hidden="true">workspace_premium</span></span>
            <p class="mt-3 text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Belum ada sertifikat atau penghargaan yang diterbitkan</p>
            <p class="mt-1 text-xs text-[#666d75] dark:text-[#8f8f8f]"><?= $riwDone > 0 ? 'Course yang telah selesai 100% akan mendapatkan sertifikat/penghargaan setelah diterbitkan oleh Teacher atau Admin.' : 'Selesaikan course hingga 100% agar berhak menerima sertifikat dan penghargaan.' ?></p>
        </div>
        <?php endif; ?>
    </section>
    <?php
}

// Renders client-side pagination & search filter script for Riwayat Belajar.
function dlsRenderRiwayatFilterScript(): void
{
    ?>
    <script nonce="<?= function_exists('dlsCspNonce') ? htmlspecialchars(dlsCspNonce(), ENT_QUOTES, 'UTF-8') : '' ?>">
        (function() {
            function syncDots() {
                if (localStorage.getItem('hasUnreadNotifications') === 'false') {
                    document.querySelectorAll('.notification-dot').forEach(dot => dot.classList.add('hidden'));
                }
            }
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncDots);
            else syncDots();
        })();
        function markNotificationsRead() {
            localStorage.setItem('hasUnreadNotifications', 'false');
            document.querySelectorAll('.notification-dot').forEach(dot => dot.classList.add('hidden'));
        }
    </script>
    <script nonce="<?= function_exists('dlsCspNonce') ? htmlspecialchars(dlsCspNonce(), ENT_QUOTES, 'UTF-8') : '' ?>">
        (function() {
            function initRiwayatFilter() {
            const searchInput = document.getElementById('searchInput');
            const courseCards = document.querySelectorAll('.course-card');
            const pageSizeSelect = document.getElementById('pageSizeSelect');
            let currentPage = 1;
            function updateUI() {
                const itemsPerPage = Number(pageSizeSelect?.value) || 25;
                const query = (searchInput ? searchInput.value.toLowerCase().trim() : '');
                const visibleCards = [];
                courseCards.forEach(card => {
                    const match = !query || card.textContent.toLocaleLowerCase('id').includes(query);
                    if (match) visibleCards.push(card);
                    card.style.display = 'none';
                });
                const maxPage = Math.ceil(visibleCards.length / itemsPerPage);
                if (currentPage > maxPage) currentPage = maxPage;
                if (currentPage < 1) currentPage = 1;
                const startIdx = (currentPage - 1) * itemsPerPage;
                visibleCards.slice(startIdx, startIdx + itemsPerPage).forEach(card => { card.style.display = ''; });
                const riwEmpty = document.getElementById('riwayatFilterEmpty');
                if (riwEmpty) {
                    const showEmpty = visibleCards.length === 0;
                    riwEmpty.classList.toggle('hidden', !showEmpty);
                    riwEmpty.style.display = showEmpty ? 'flex' : 'none';
                }
                const pagContainer = document.getElementById('paginationContainer');
                const pageIndicator = document.getElementById('pageIndicator');
                const prevBtn = document.getElementById('prevPageBtn');
                const nextBtn = document.getElementById('nextPageBtn');
                if (pagContainer) {
                    if (visibleCards.length > itemsPerPage) {
                        pagContainer.classList.remove('hidden');
                        if (pageIndicator) pageIndicator.textContent = 'Halaman ' + currentPage + ' dari ' + maxPage;
                        if (prevBtn) prevBtn.disabled = currentPage === 1;
                        if (nextBtn) nextBtn.disabled = currentPage === maxPage;
                    } else {
                        pagContainer.classList.add('hidden');
                        if (prevBtn) prevBtn.disabled = true;
                        if (nextBtn) nextBtn.disabled = true;
                    }
                }
            }
            if (window.__dlsRiwayatResizeHandler) {
                window.removeEventListener('resize', window.__dlsRiwayatResizeHandler);
            }
            window.__dlsRiwayatResizeHandler = updateUI;
            window.addEventListener('resize', updateUI);
            pageSizeSelect?.addEventListener('change', () => { currentPage = 1; updateUI(); });
            searchInput?.addEventListener('input', () => { currentPage = 1; updateUI(); });
            document.getElementById('prevPageBtn')?.addEventListener('click', () => {
                if (currentPage > 1) { currentPage--; updateUI(); document.getElementById('course-results')?.scrollIntoView({ behavior: 'smooth' }); }
            });
            document.getElementById('nextPageBtn')?.addEventListener('click', () => {
                currentPage++; updateUI(); document.getElementById('course-results')?.scrollIntoView({ behavior: 'smooth' });
            });
            updateUI();
            }
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initRiwayatFilter);
            else initRiwayatFilter();
        })();
    </script>
    <?php
}

// Renders the complete Student History view.
function dlsRenderViewDxLmsTStudentRiwayat(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $statsArr = is_array($stats ?? null) ? $stats : [];
    $completedArr = is_array($completedCourses ?? null) ? $completedCourses : [];
    $certsArr = is_array($certificates ?? null) ? $certificates : [];
    $quickCourse = is_array($quickResumeCourse ?? null) ? $quickResumeCourse : null;
    $quickPublicId = (string) ($quickResumeCoursePublicId ?? '');
    $basePath = (string) ($base_path ?? '');
    $pageTitle = 'Riwayat Belajar - LMS';
    $riwDone = (int) ($statsArr['completed_count'] ?? count($completedArr));
    ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['page_title' => $pageTitle, 'skip_head_title' => true, 'base_path' => $basePath]); ?>
    <style>.pb-safe{padding-bottom:env(safe-area-inset-bottom,20px)}.pt-safe{padding-top:env(safe-area-inset-top,44px)}</style>
</head>
<body class="dls-app-shell bg-background text-on-background font-body-md min-h-screen flex flex-col">
    <?php dlsRenderComponent('DX_LMS_M_Header', ['header_title' => 'Riwayat', 'notif_count' => (int) ($statsArr['unread_notifs'] ?? 0), 'base_path' => $basePath]); ?>
    <main class="dls-main flex-1 pt-[72px] pb-32 lg:ml-[240px] transition-all duration-300">
        <?php dlsRenderComponent('DX_LMS_M_Workspace_Topbar', [
            'topbar_title' => 'Riwayat Belajar',
            'topbar_subtitle' => 'Pantau course yang telah Anda selesaikan dan pencapaian nilainya.',
            'topbar_search_id' => 'searchInput',
            'topbar_search_placeholder' => 'Cari riwayat course...',
        ]); ?>
        <?php dlsRenderRiwayatTopSummary($statsArr, $completedArr, $certsArr, $quickCourse, $quickPublicId); ?>
        <?php dlsRenderRiwayatCoursesAndCerts($completedArr, $certsArr, $riwDone); ?>
    </main>
    <?php dlsRenderComponent('DX_LMS_M_Student_Bottom_Nav', ['active_tab' => 'riwayat', 'base_path' => $basePath]); ?>
    <?php dlsRenderRiwayatFilterScript(); ?>
</body>
</html>
    <?php
}
