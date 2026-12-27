<?php
/**
 * @var mixed $stats
 * @var string $base_path
 * @var ?string $grade_error
 */
$page_title = 'Nilai Saya - DENSO Learning';
$header_title = 'Nilai Saya';
$active_tab = 'nilai';
$notif_count = (int) ($stats['unread_notifs'] ?? 0);
$grades = is_array($grades ?? null) ? $grades : [];

$totalCourses = count($grades);
$completedCourses = 0;
$pendingGradingCourses = 0;
$publishedScoreSum = 0.0;
$publishedScoreCount = 0;

foreach ($grades as $g) {
    if (($g['enrollment_status'] ?? '') === 'completed') {
        $completedCourses++;
    }
    if ((int) ($g['pending_grading_count'] ?? 0) > 0) {
        $pendingGradingCourses++;
    }
    $pt = $g['posttest'] ?? null;
    if ($pt && !empty($pt['score_released']) && $pt['score'] !== null) {
        $publishedScoreSum += (float) $pt['score'];
        $publishedScoreCount++;
    } elseif (($g['quiz_score'] ?? null) !== null && empty($pt)) {
        $publishedScoreSum += (float) $g['quiz_score'];
        $publishedScoreCount++;
    }
}
$avgPublishedScore = $publishedScoreCount > 0 ? round($publishedScoreSum / $publishedScoreCount, 1) : null;
?>
<!doctype html>
<html lang="id">
<head>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php'; ?>
    <?php
    $nilaiCssUrl = ($base_path ?? '') . 'assets/css/pages/DX_LMS_T_Student_Nilai.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/pages/DX_LMS_T_Student_Nilai.css');
    $nilaiModalCssUrl = ($base_path ?? '') . 'assets/css/pages/DX_LMS_T_Nilai_Modal.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/pages/DX_LMS_T_Nilai_Modal.css');
    ?>
    <link rel="stylesheet" href="<?= htmlspecialchars($nilaiCssUrl, ENT_QUOTES, 'UTF-8') ?>">
    <link rel="stylesheet" href="<?= htmlspecialchars($nilaiModalCssUrl, ENT_QUOTES, 'UTF-8') ?>">
</head>
<body class="dls-app-shell min-h-screen bg-surface text-on-surface antialiased">
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Header.php'; ?>
    <main class="dls-main min-w-0 px-4 pb-24 pt-20 lg:ml-[240px] lg:px-8 lg:pb-10">
        <div class="w-full min-w-0 max-w-none">
            <?php
            $topbar_title = 'Nilai Saya';
            $topbar_subtitle = 'Rincian nilai Pretest, Quiz Modul, Post Test, dan progres belajar Anda pada setiap course.';
            $topbar_search_id = 'nilaiQuickSearch';
            $topbar_search_placeholder = 'Cari judul atau kode course...';
            include APP_ROOT . '/includes/components/DX_LMS_M_Workspace_Topbar.php';
            ?>
            <div class="lg:hidden">
                <?php
                $page_eyebrow = '';
                $page_title_heading = 'Nilai Saya';
                $page_description = 'Rincian nilai Pretest, Quiz Modul, Post Test, dan progres belajar Anda.';
                $page_actions_html = '<span class="inline-flex min-h-9 items-center rounded-full bg-[#fff1f2] px-3.5 text-xs font-semibold text-[#d71920]"><strong class="fd-mono mr-1 text-[#b9141b]">' . $totalCourses . '</strong> course</span>';
                include APP_ROOT . '/includes/components/DX_LMS_M_Page_Header.php';
                ?>
            </div>

            <?php if (!empty($grade_error)) : ?>
            <p role="alert" class="mb-4 rounded-[12px] bg-[#FEE2E2] p-4 text-sm font-medium text-[#b9141b]"><?= e($grade_error) ?></p>
            <?php endif; ?>

            <!-- Clean Flat KPI Row (Editorial flat, bare monochrome icons — zero AI slop) -->
            <div class="mb-4 grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4">
                    <div class="flex items-center justify-between gap-2">
                        <p class="text-xs font-medium text-[#666d75] dark:text-slate-400">Total Course</p>
                        <span class="material-symbols-outlined text-[18px] text-[#94a3b8] dark:text-slate-500" aria-hidden="true">menu_book</span>
                    </div>
                    <p class="mt-2 text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-white"><?= $totalCourses ?></p>
                </div>
                <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4">
                    <div class="flex items-center justify-between gap-2">
                        <p class="text-xs font-medium text-[#666d75] dark:text-slate-400">Rata-Rata Nilai</p>
                        <span class="material-symbols-outlined text-[18px] text-[#94a3b8] dark:text-slate-500" aria-hidden="true">grade</span>
                    </div>
                    <p class="mt-2 text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-white"><?= $avgPublishedScore !== null ? e(number_format($avgPublishedScore, 1, ',', '.')) : '—' ?></p>
                </div>
                <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4">
                    <div class="flex items-center justify-between gap-2">
                        <p class="text-xs font-medium text-[#666d75] dark:text-slate-400">Lulus / Selesai</p>
                        <span class="material-symbols-outlined text-[18px] text-[#94a3b8] dark:text-slate-500" aria-hidden="true">workspace_premium</span>
                    </div>
                    <p class="mt-2 text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-white"><?= $completedCourses ?></p>
                </div>
                <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4">
                    <div class="flex items-center justify-between gap-2">
                        <p class="text-xs font-medium text-[#666d75] dark:text-slate-400">Menunggu Nilai</p>
                        <span class="material-symbols-outlined text-[18px] text-[#94a3b8] dark:text-slate-500" aria-hidden="true">hourglass_top</span>
                    </div>
                    <p class="mt-2 text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-white"><?= $pendingGradingCourses ?></p>
                </div>
            </div>

            <?php
            $nilaiChartItems = [];
            foreach ($grades as $gr) {
                $sc = null;
                $kkm = 75;
                $pt = $gr['posttest'] ?? null;
                if ($pt && !empty($pt['score_released']) && $pt['score'] !== null) {
                    $sc = (float) $pt['score'];
                    $kkm = (float) ($pt['passing_score'] ?? 75);
                } elseif (($gr['quiz_score'] ?? null) !== null && empty($pt)) {
                    $sc = (float) $gr['quiz_score'];
                }
                if ($sc !== null) {
                    $t = trim((string) ($gr['course_title'] ?? $gr['title'] ?? 'Course'));
                    $nilaiChartItems[] = [
                        'label' => mb_strlen($t) > 20 ? mb_substr($t, 0, 18) . '…' : $t,
                        'title' => $t,
                        'score' => round($sc, 1),
                        'kkm' => $kkm,
                    ];
                }
            }
            ?>
            <!-- Interactive Chart.js: Skor Nilai vs KKM -->
            <section class="mb-4 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4 sm:p-5">
                <div class="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                    <div>
                        <h2 class="text-[15px] font-bold text-[#25292e] dark:text-[#ededed]">Grafik Nilai Evaluasi</h2>
                        <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f]">Perbandingan nilai yang sudah dipublikasikan terhadap batas lulus (KKM 75)</p>
                    </div>
                    <?php if (!empty($nilaiChartItems)) : ?>
                    <div class="flex items-center gap-3 text-[11px] font-medium text-[#666d75] dark:text-[#8f8f8f]">
                        <span class="inline-flex items-center gap-1"><span class="size-2 rounded-full bg-[#15803d] dark:bg-[#22c55e]"></span> Lulus</span>
                        <span class="inline-flex items-center gap-1"><span class="size-2 rounded-full bg-[#b45309] dark:bg-[#d97706]"></span> Di bawah KKM</span>
                    </div>
                    <?php endif; ?>
                </div>
                <?php if (!empty($nilaiChartItems)) : ?>
                <div class="relative w-full" style="height: 220px;">
                    <canvas id="dlsGradesChart" aria-label="Grafik nilai evaluasi per course"></canvas>
                </div>
                <?php else : ?>
                <div class="flex h-28 items-center justify-center rounded-lg border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] px-4 text-center text-xs text-[#666d75] dark:text-[#8f8f8f]">
                    Grafik akan otomatis terisi setelah ada nilai quiz/evaluasi yang dipublikasikan.
                </div>
                <?php endif; ?>
            </section>

            <!-- Filter Bar -->
            <div class="sn-toolbar">
                <input
                    type="search"
                    id="nilaiTableSearch"
                    aria-label="Cari nama course atau kode course"
                    placeholder="Cari nama course atau kode course..."
                    class="sn-filter-select"
                    style="flex:1;min-width:220px;font-weight:500;"
                >
                <select id="nilaiCategoryFilter" class="sn-filter-select" aria-label="Filter kategori">
                    <option value="all">Semua Kategori</option>
                    <option value="Wajib">Wajib (Mandatory)</option>
                    <option value="Pilihan">Pilihan (Opsional)</option>
                </select>
                <select id="nilaiStatusFilter" class="sn-filter-select" aria-label="Filter status">
                    <option value="all">Semua Status</option>
                    <option value="completed">Selesai / Lulus</option>
                    <option value="pending">Menunggu Penilaian</option>
                    <option value="in_progress">Belum Selesai</option>
                </select>
            </div>

            <!-- Tabel Nilai Detail (Proporsional & Tanpa Overflow di Workspace 3-Kolom) -->
            <div id="dlsNilaiTableSkeleton" data-dls-content-skeleton aria-hidden="true" class="grid grid-cols-1 gap-2.5">
                <?php for ($sk = 0; $sk < 4; $sk++) : ?>
                <div class="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-2">
                    <div class="dls-skel-box h-4 w-2/5"></div>
                    <div class="dls-skel-box h-3.5 w-3/4"></div>
                </div>
                <?php endfor; ?>
            </div>
            <div data-dls-content-target class="sn-table-wrap">
                <div class="sn-table-scroll">
                    <table class="sn-table">
                        <thead>
                            <tr>
                                <th>Course</th>
                                <th>Nilai Evaluasi</th>
                                <th>Progres</th>
                                <th>Status</th>
                                <th>Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                        <?php foreach ($grades as $gIdx => $grade) : ?>
                            <?php
                            $isCompleted = ($grade['enrollment_status'] ?? '') === 'completed';
                            $pendingCount = (int) ($grade['pending_grading_count'] ?? 0);
                            $rowStatusKey = $isCompleted ? 'completed' : ($pendingCount > 0 ? 'pending' : 'in_progress');
                            $catNorm = ($grade['category'] ?? 'Wajib') === 'Pilihan' ? 'Pilihan' : 'Wajib';
                            $pre = $grade['pretest'] ?? null;
                            $pt = $grade['posttest'] ?? null;
                            $modQuizzes = $grade['module_quizzes'] ?? [];
                            $prog = (int) ($grade['progress'] ?? 0);
                            $totalMats = (int) ($grade['total_materials'] ?? 0);
                            $doneMats = (int) ($grade['completed_materials'] ?? 0);
                            $detailUrl = $isCompleted
                                ? '?route=/student/riwayat/detail&id=' . rawurlencode((string) ($grade['public_id'] ?? $grade['course_code'])) . '&tab=capaian'
                                : '?route=/student/course/detail&id=' . rawurlencode((string) ($grade['public_id'] ?? $grade['course_code']));

                            // Ringkasan Quiz Modul
                            $mqReleasedScores = [];
                            $mqPending = 0;
                            foreach ($modQuizzes as $mq) {
                                if (!empty($mq['score_released']) && $mq['score'] !== null) {
                                    $mqReleasedScores[] = (float) $mq['score'];
                                } elseif (!empty($mq['has_attempt'])) {
                                    $mqPending++;
                                }
                            }
                            $detailPayload = json_encode([
                                'course_title' => $grade['course_title'],
                                'course_code' => $grade['course_code'],
                                'category' => $catNorm,
                                'progress' => $prog,
                                'total_materials' => $totalMats,
                                'completed_materials' => $doneMats,
                                'enrollment_status' => $grade['enrollment_status'] ?? 'active',
                                'opened_at' => $grade['opened_at'] ?? null,
                                'completed_at' => $grade['completed_at'] ?? null,
                                'grade_feedback' => $grade['grade_feedback'] ?? null,
                                'detail_url' => $detailUrl,
                                'evaluations' => $grade['evaluations'] ?? [],
                            ], JSON_UNESCAPED_UNICODE);
                            ?>
                            <tr
                                class="grade-row"
                                data-category="<?= e($catNorm) ?>"
                                data-status="<?= e($rowStatusKey) ?>"
                                data-search="<?= e(mb_strtolower(($grade['course_title'] ?? '') . ' ' . ($grade['course_code'] ?? '') . ' ' . $catNorm)) ?>"
                            >
                                <td class="sn-course-col">
                                    <p class="sn-course-title" title="<?= e($grade['course_title']) ?>"><?= e($grade['course_title']) ?></p>
                                    <div class="sn-course-meta">
                                        <span class="sn-code-pill"><?= e($grade['course_code']) ?></span>
                                        <span class="sn-badge <?= $catNorm === 'Pilihan' ? 'sn-badge-pilihan' : 'sn-badge-wajib' ?>">
                                            <?= $catNorm === 'Pilihan' ? 'Pilihan' : 'Wajib' ?>
                                        </span>
                                    </div>
                                </td>
                                <td>
                                    <div class="sn-eval-list">
                                        <!-- Pretest -->
                                        <div class="sn-eval-row">
                                            <span class="sn-eval-name">Pretest</span>
                                            <span class="sn-eval-val">
                                                <?php if ($pre && !empty($pre['score_released']) && $pre['score'] !== null) : ?>
                                                    <?php $prePass = (float) $pre['score'] >= (float) ($pre['passing_score'] ?? 75); ?>
                                                    <span class="sn-score-num" style="color:<?= $prePass ? '#15803d' : '#d71920' ?>;"><?= e(number_format((float) $pre['score'], 1, ',', '.')) ?></span>
                                                <?php elseif ($pre && !empty($pre['has_attempt'])) : ?>
                                                    <span class="sn-badge sn-badge-warn">Menunggu</span>
                                                <?php else : ?>
                                                    <span style="color:#475569;font-weight:500;">Belum</span>
                                                <?php endif; ?>
                                            </span>
                                        </div>
                                        <!-- Quiz Modul -->
                                        <div class="sn-eval-row">
                                            <span class="sn-eval-name">Quiz Modul</span>
                                            <span class="sn-eval-val">
                                                <?php if (count($mqReleasedScores) > 0) : ?>
                                                    <?php $mqAvg = array_sum($mqReleasedScores) / count($mqReleasedScores); ?>
                                                    <span class="sn-score-num" style="color:<?= $mqAvg >= 75 ? '#15803d' : '#0f172a' ?>;"><?= e(number_format($mqAvg, 1, ',', '.')) ?></span>
                                                <?php elseif ($mqPending > 0) : ?>
                                                    <span class="sn-badge sn-badge-warn"><?= $mqPending ?> menunggu</span>
                                                <?php elseif (count($modQuizzes) > 0) : ?>
                                                    <span style="color:#475569;font-weight:500;">0/<?= count($modQuizzes) ?></span>
                                                <?php else : ?>
                                                    <span style="color:#475569;font-weight:500;">—</span>
                                                <?php endif; ?>
                                            </span>
                                        </div>
                                        <!-- Post Test -->
                                        <div class="sn-eval-row">
                                            <span class="sn-eval-name">Post Test</span>
                                            <span class="sn-eval-val">
                                                <?php if ($pt && !empty($pt['score_released']) && $pt['score'] !== null) : ?>
                                                    <?php $ptPass = (float) $pt['score'] >= (float) ($pt['passing_score'] ?? 75); ?>
                                                    <span class="sn-score-num" style="color:<?= $ptPass ? '#15803d' : '#d71920' ?>;"><?= e(number_format((float) $pt['score'], 1, ',', '.')) ?></span>
                                                <?php elseif ($pt && !empty($pt['has_attempt'])) : ?>
                                                    <span class="sn-badge sn-badge-warn">Menunggu</span>
                                                <?php elseif (($grade['quiz_score'] ?? null) !== null && empty($pt)) : ?>
                                                    <span class="sn-score-num" style="color:#d71920;"><?= e(number_format((float) $grade['quiz_score'], 1, ',', '.')) ?></span>
                                                <?php else : ?>
                                                    <span style="color:#475569;font-weight:500;">Belum</span>
                                                <?php endif; ?>
                                            </span>
                                        </div>
                                    </div>
                                </td>
                                <td style="white-space:nowrap;">
                                    <div class="sn-prog-wrap">
                                        <div class="sn-prog-track">
                                            <div class="sn-prog-fill <?= $prog >= 100 ? 'is-done' : '' ?>" style="width:<?= min(100, max(0, $prog)) ?>%;"></div>
                                        </div>
                                        <span class="sn-prog-pct"><?= $prog ?>%</span>
                                    </div>
                                    <?php if ($totalMats > 0) : ?>
                                    <div style="margin-top:4px;font-size:11px;color:#64748b;"><?= $doneMats ?>/<?= $totalMats ?> materi</div>
                                    <?php endif; ?>
                                </td>
                                <td style="white-space:nowrap;">
                                    <?php if ($isCompleted) : ?>
                                        <span class="sn-badge sn-badge-success">Selesai</span>
                                    <?php elseif ($pendingCount > 0) : ?>
                                        <span class="sn-badge sn-badge-warn">Menunggu Nilai</span>
                                    <?php else : ?>
                                        <span class="sn-badge sn-badge-muted">Belum Selesai</span>
                                    <?php endif; ?>
                                </td>
                                <td style="text-align:right;white-space:nowrap;">
                                    <div style="display:inline-flex;align-items:center;gap:6px;">
                                        <button
                                            type="button"
                                            class="sn-action-btn"
                                            data-open-grade-detail="<?= e($detailPayload) ?>"
                                        >
                                            <span class="material-symbols-outlined" style="font-size:15px;">visibility</span>
                                            <span>Rincian</span>
                                        </button>
                                        <a href="<?= e($detailUrl) ?>" class="sn-action-btn sn-action-btn-primary">
                                            <span>Buka</span>
                                        </a>
                                    </div>
                                </td>
                            </tr>
                        <?php endforeach; ?>
                        <tr id="nilaiEmptyRow" class="dls-empty-row" style="display:none;">
                            <td colspan="5" class="dls-empty-cell">
                                <div style="display:flex;width:100%;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center;">
                                    <span class="material-symbols-outlined" style="font-size:36px;opacity:0.55;" aria-hidden="true">search_off</span>
                                    <p style="margin:0;font-size:13.5px;font-weight:600;color:var(--se-ink);">Tidak ada data nilai yang cocok dengan kriteria filter.</p>
                                    <p style="margin:0;font-size:12px;color:var(--se-muted);">Coba ubah kata kunci pencarian atau pilih kategori/status lain.</p>
                                </div>
                            </td>
                        </tr>
                        </tbody>
                    </table>
                </div>
                <?php if (!$grades) : ?>
                <div class="flex w-full flex-col items-center justify-center px-6 py-12 text-center">
                    <span class="material-symbols-outlined text-[36px] text-[#666d75] dark:text-[#8f8f8f] opacity-60" aria-hidden="true">school</span>
                    <p class="mt-2.5 text-sm font-medium text-[#666d75] dark:text-[#8f8f8f]">Belum ada course atau nilai untuk ditampilkan.</p>
                </div>
                <?php endif; ?>
            </div>

            <?php if (!empty($grades)) : ?>
            <div data-dls-content-target class="mt-4">
                <?php include APP_ROOT . '/includes/components/DX_LMS_M_Pagination.php'; ?>
            </div>
            <?php endif; ?>
        </div>
    </main>

    <!-- Modal Rincian Nilai Course (Pretest, Quiz Modul & Post Test) -->
    <div id="gradeDetailModal" class="sn-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="gradeDetailTitle">
        <div class="sn-modal-card">
            <div class="sn-modal-head">
                <div style="min-width:0;">
                    <span id="gradeDetailCode" class="sn-modal-code-pill"></span>
                    <h3 id="gradeDetailTitle" style="margin:8px 0 0;font-size:18px;font-weight:600;letter-spacing:-0.015em;line-height:1.35;">Detail Nilai</h3>
                </div>
                <button type="button" data-dls-action-ignore="true" id="gradeDetailCloseBtn" aria-label="Tutup" class="sn-modal-close">
                    <span class="material-symbols-outlined" style="font-size:19px;">close</span>
                </button>
            </div>
            <div id="gradeDetailBody" class="sn-modal-body"></div>
            <div class="sn-modal-foot">
                <button type="button" data-dls-action-ignore="true" id="gradeDetailCloseFootBtn" class="sn-action-btn" style="height:38px;border-radius:7px;padding:0 16px;font-weight:500;">Tutup</button>
                <a id="gradeDetailOpenLink" data-dls-action-ignore="true" href="#" class="sn-action-btn sn-action-btn-primary" style="height:38px;border-radius:7px;padding:0 18px;font-weight:600;">Buka Halaman Course</a>
            </div>
        </div>
    </div>

    <?php if (!empty($nilaiChartItems)) : ?>
    <script type="application/json" id="dlsGradesChartData"><?= json_encode($nilaiChartItems, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?></script>
    <script src="<?= e((string) ($base_path ?? '')) ?>assets/vendor/chartjs/chart.umd.min.js" defer></script>
    <?php endif; ?>
    <?php $nilaiJsUrl = ($base_path ?? '') . 'assets/js/pages/DX_LMS_T_Student_Nilai.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_T_Student_Nilai.js'); ?>
    <script src="<?= htmlspecialchars($nilaiJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php'; ?>
</body>
</html>
