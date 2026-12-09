<?php
$page_title = 'Nilai Saya - DENSO Learning';
$header_title = 'Nilai Saya';
$active_tab = 'nilai';
$notif_count = (int) ($stats['unread_notifs'] ?? 0);
$grades = is_array($grades ?? null) ? $grades : [];
?>
<!doctype html>
<html lang="id">
<head><?php include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php'; ?></head>
<body class="dls-app-shell min-h-screen bg-surface text-on-surface antialiased">
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Header.php'; ?>
    <main class="dls-main min-w-0 px-4 pb-24 pt-20 lg:ml-[240px] lg:px-8 lg:pb-10">
        <div class="w-full min-w-0 max-w-none">
            <?php
            $topbar_title = 'Nilai Saya';
            $topbar_subtitle = 'Rekapitulasi nilai Quiz Course dan progres belajar Anda.';
            $topbar_search_id = 'nilaiQuickSearch';
            $topbar_search_placeholder = 'Cari nilai course...';
            include APP_ROOT . '/includes/components/DX_LMS_M_Workspace_Topbar.php';
            ?>
            <div class="lg:hidden">
                <?php
                $page_eyebrow = 'PEMBELAJARAN';
                $page_title_heading = 'Nilai Saya';
                $page_description = 'Lihat rekapitulasi nilai Quiz Course dan progres belajar Anda.';
                $page_actions_html = '<span class="inline-flex min-h-9 items-center rounded-full bg-[#FEF2F2] px-3.5 text-xs font-semibold text-[#DC2626]"><strong class="fd-mono mr-1 text-[#B91C1C]">' . count($grades) . '</strong> course terdata</span>';
                include APP_ROOT . '/includes/components/DX_LMS_M_Page_Header.php';
                ?>
            </div>
            <?php if (!empty($grade_error)): ?><p role="alert" class="mb-4 rounded-[12px] bg-[#FEE2E2] p-4 text-sm font-medium text-[#B91C1C]"><?= e($grade_error) ?></p><?php endif; ?>
            <div class="dls-grade-table-scroll lms-card max-w-full overflow-x-auto" role="region" aria-label="Tabel nilai saya" tabindex="0"<?= $grades ? ' aria-describedby="grade-table-scroll-hint"' : '' ?>>
                <?php if ($grades): ?><p id="grade-table-scroll-hint" class="dls-grade-table-hint"><span class="material-symbols-outlined" aria-hidden="true">swipe</span><span>Geser tabel ke samping untuk melihat semua kolom.</span></p><?php endif; ?>
                <table class="dls-grade-table w-full min-w-[640px] text-left text-sm">
                    <thead class="bg-surface-container-low text-on-surface-variant"><tr>
                        <th scope="col" class="px-4 py-3">Course</th><th scope="col" class="px-4 py-3">Kategori</th><th scope="col" class="px-4 py-3">Nilai Quiz</th><th scope="col" class="px-4 py-3">Progres</th>
                    </tr></thead>
                    <tbody class="divide-y divide-outline-variant/30">
                    <?php foreach ($grades as $grade): ?>
                        <tr class="grade-row">
                            <td class="px-4 py-4"><p class="font-semibold text-on-surface"><?= e($grade['course_title']) ?></p><p class="mt-0.5 text-xs text-on-surface-variant"><?= e($grade['course_code']) ?></p></td>
                            <td class="px-4 py-4"><?= e($grade['category']) ?></td>
                            <td class="px-4 py-4"><?php if (($grade['quiz_score'] ?? null) === null): ?><span class="text-xs text-on-surface-variant">Belum mengerjakan</span><?php else: ?><span class="text-lg font-bold text-primary"><?= e(number_format((float) $grade['quiz_score'], 2, ',', '.')) ?></span><?php endif; ?></td>
                            <td class="px-4 py-4"><?= (int) $grade['progress'] ?>%</td>
                        </tr>
                    <?php endforeach; ?>
                    </tbody>
                </table>
                <?php if (!$grades): ?><p class="p-10 text-center text-sm text-on-surface-variant">Belum ada course atau nilai untuk ditampilkan.</p><?php endif; ?>
            </div>
            <?php if (!empty($grades)): ?>
            <div class="mt-4">
                <?php include APP_ROOT . '/includes/components/DX_LMS_M_Pagination.php'; ?>
            </div>
            <script>
                document.addEventListener('DOMContentLoaded', function() {
                    const rows = Array.from(document.querySelectorAll('.grade-row'));
                    if (!rows.length) return;
                    const quickSearch = document.getElementById('nilaiQuickSearch');
                    const pageSizeSelect = document.getElementById('pageSizeSelect');
                    const pagContainer = document.getElementById('paginationContainer');
                    const pageIndicator = document.getElementById('pageIndicator');
                    const prevPageBtn = document.getElementById('prevPageBtn');
                    const nextPageBtn = document.getElementById('nextPageBtn');
                    let currentPage = 1;

                    function render() {
                        const q = (quickSearch?.value || '').trim().toLocaleLowerCase('id');
                        const matched = rows.filter(r => !q || r.textContent.toLocaleLowerCase('id').includes(q));
                        const pageSize = Number(pageSizeSelect?.value) || 15;
                        const totalPages = Math.ceil(matched.length / pageSize) || 1;
                        if (currentPage > totalPages) currentPage = totalPages;
                        if (currentPage < 1) currentPage = 1;
                        const start = (currentPage - 1) * pageSize;
                        const end = start + pageSize;
                        rows.forEach(r => { r.style.display = 'none'; });
                        matched.slice(start, end).forEach(r => { r.style.display = ''; });
                        if (matched.length > pageSize) {
                            pagContainer?.classList.remove('hidden');
                            if (pageIndicator) pageIndicator.textContent = 'Halaman ' + currentPage + ' dari ' + totalPages;
                            if (prevPageBtn) prevPageBtn.disabled = (currentPage === 1);
                            if (nextPageBtn) nextPageBtn.disabled = (currentPage === totalPages);
                        } else {
                            pagContainer?.classList.add('hidden');
                        }
                    }

                    quickSearch?.addEventListener('input', () => { currentPage = 1; render(); });
                    pageSizeSelect?.addEventListener('change', () => { currentPage = 1; render(); });
                    prevPageBtn?.addEventListener('click', () => { if (currentPage > 1) { currentPage--; render(); } });
                    nextPageBtn?.addEventListener('click', () => {
                        const pageSize = Number(pageSizeSelect?.value) || 15;
                        const totalPages = Math.ceil(rows.length / pageSize) || 1;
                        if (currentPage < totalPages) { currentPage++; render(); }
                    });
                    render();
                });
            </script>
            <?php endif; ?>
        </div>
    </main>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php'; ?>
</body>
</html>
