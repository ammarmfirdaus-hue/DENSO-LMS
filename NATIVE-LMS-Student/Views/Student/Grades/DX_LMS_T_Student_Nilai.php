<?php

/**
 * Nilai Saya (Student Grades & Evaluation Summary) page view.
 */

// Validates a numeric score value within [0, 100]; returns null if missing or non-numeric.
function dlsNormalizeReleasedScore(mixed $value): ?float
{
    if ($value === null || $value === '' || !is_numeric($value)) {
        return null;
    }
    $num = (float) $value;
    if (!is_finite($num)) {
        return null;
    }
    return max(0.0, min(100.0, $num));
}

// Validates a positive KKM / passing score threshold, defaulting to 75.
function dlsNormalizeKkm(mixed $value): float
{
    if ($value === null || $value === '' || !is_numeric($value)) {
        return 75.0;
    }
    $num = (float) $value;
    return (is_finite($num) && $num > 0.0 && $num <= 100.0) ? round($num, 1) : 75.0;
}

function dlsResolveModuleQuizAggregate(array $modQuizzes): ?array
{
    $modScores = [];
    $modKkms = [];
    foreach ($modQuizzes as $mq) {
        if (!is_array($mq) || empty($mq['score_released'])) {
            continue;
        }
        $mqScore = dlsNormalizeReleasedScore($mq['score'] ?? null);
        if ($mqScore !== null) {
            $modScores[] = $mqScore;
            $modKkms[] = dlsNormalizeKkm($mq['passing_score'] ?? 75);
        }
    }
    if (empty($modScores)) {
        return null;
    }
    return [
        'score' => array_sum($modScores) / count($modScores),
        'kkm' => round(array_sum($modKkms) / count($modKkms), 1),
        'source' => count($modScores) > 1 ? 'Rata-rata Quiz Modul' : 'Quiz Modul',
    ];
}

function dlsResolvePrimaryGradeScore(array $g): ?array
{
    $resolved = null;
    $pt = $g['posttest'] ?? null;
    if (is_array($pt) && !empty($pt['score_released'])) {
        $ptScore = dlsNormalizeReleasedScore($pt['score'] ?? null);
        if ($ptScore !== null) {
            $resolved = ['score' => $ptScore, 'kkm' => dlsNormalizeKkm($pt['passing_score'] ?? 75), 'source' => 'Post Test'];
        }
    }
    $modQuizzes = is_array($g['module_quizzes'] ?? null) ? $g['module_quizzes'] : [];
    if ($resolved === null && !empty($modQuizzes)) {
        $resolved = dlsResolveModuleQuizAggregate($modQuizzes);
    }
    $allEvals = is_array($g['evaluations'] ?? null) ? $g['evaluations'] : [];
    if ($resolved === null && empty($allEvals) && empty($pt) && empty($modQuizzes)) {
        $legacyScore = dlsNormalizeReleasedScore($g['quiz_score'] ?? null);
        if ($legacyScore !== null) {
            $resolved = ['score' => $legacyScore, 'kkm' => 75.0, 'source' => 'Evaluasi'];
        }
    }
    return $resolved;
}

// Extracts strictly released, computable course score & KKM (Post Test -> avg Quiz Modul -> legacy fallback).
function dlsExtractGradeChartItem(array $g): ?array
{
    $resolved = dlsResolvePrimaryGradeScore($g);
    if ($resolved === null) {
        return null;
    }
    $score = $resolved['score'];
    $kkm = $resolved['kkm'];
    $source = $resolved['source'];

    $t = trim((string) ($g['course_title'] ?? $g['title'] ?? 'Course'));
    $roundedScore = round($score, 1);
    return [
        'raw_score' => $score,
        'item' => [
            'label' => mb_strlen($t) > 20 ? mb_substr($t, 0, 18) . '…' : $t,
            'title' => $t,
            'course_code' => trim((string) ($g['course_code'] ?? '')),
            'eval_type' => $source,
            'score' => $roundedScore,
            'kkm' => $kkm,
            'passed' => $roundedScore >= $kkm,
        ],
    ];
}

// Extracts every individually released & computable evaluation item (Post Test, Quiz Modul, Pretest) for detailed chart mode.
function dlsExtractReleasedEvaluationItems(array $g): array
{
    $evals = is_array($g['evaluations'] ?? null) ? $g['evaluations'] : [];
    if (empty($evals)) {
        return [];
    }
    $courseTitle = trim((string) ($g['course_title'] ?? $g['title'] ?? 'Course'));
    $courseCode = trim((string) ($g['course_code'] ?? ''));
    $items = [];
    foreach ($evals as $ev) {
        if (!is_array($ev) || empty($ev['score_released'])) {
            continue;
        }
        $score = dlsNormalizeReleasedScore($ev['score'] ?? null);
        if ($score === null) {
            continue;
        }
        $kkm = dlsNormalizeKkm($ev['passing_score'] ?? 75);
        $evalType = trim((string) ($ev['eval_type'] ?? 'Evaluasi'));
        $quizTitle = trim((string) ($ev['quiz_title'] ?? $evalType));
        if ($courseCode !== '') {
            $shortPrefix = $courseCode;
        } elseif (mb_strlen($courseTitle) > 12) {
            $shortPrefix = mb_substr($courseTitle, 0, 10) . '…';
        } else {
            $shortPrefix = $courseTitle;
        }
        $shortLabel = $shortPrefix . ' · ' . $evalType;
        $roundedScore = round($score, 1);
        $items[] = [
            'label' => mb_strlen($shortLabel) > 22 ? mb_substr($shortLabel, 0, 20) . '…' : $shortLabel,
            'title' => $courseTitle . ' — ' . $quizTitle,
            'course_code' => $courseCode,
            'eval_type' => $evalType,
            'score' => $roundedScore,
            'kkm' => $kkm,
            'passed' => $roundedScore >= $kkm,
        ];
    }
    return $items;
}

function dlsAccumulateGradeRow(array $g, array &$acc): void
{
    if (($g['enrollment_status'] ?? '') === 'completed') {
        $acc['completed']++;
    }
    if ((int) ($g['pending_grading_count'] ?? 0) > 0) {
        $acc['pending']++;
    }
    $extracted = dlsExtractGradeChartItem($g);
    if ($extracted !== null) {
        $item = $extracted['item'];
        $acc['sum'] += $extracted['raw_score'];
        $acc['count']++;
        if ($item['passed']) {
            $acc['passed']++;
        } else {
            $acc['below']++;
        }
        if ($acc['highest'] === null || $item['score'] > $acc['highest']) {
            $acc['highest'] = $item['score'];
        }
        $acc['kkms'][] = $item['kkm'];
        $acc['chart_items'][] = $item;
    }
    foreach (dlsExtractReleasedEvaluationItems($g) as $evItem) {
        $acc['eval_chart_items'][] = $evItem;
    }
}

// Computes KPI summary metrics and Chart.js bar data strictly from released, computable grade rows.
function dlsComputeStudentGradesMetrics(array $grades): array
{
    $acc = [
        'completed' => 0,
        'pending' => 0,
        'sum' => 0.0,
        'count' => 0,
        'passed' => 0,
        'below' => 0,
        'highest' => null,
        'kkms' => [],
        'chart_items' => [],
        'eval_chart_items' => [],
    ];
    foreach ($grades as $g) {
        dlsAccumulateGradeRow($g, $acc);
    }

    return [
        'total_courses' => count($grades),
        'completed_courses' => $acc['completed'],
        'pending_courses' => $acc['pending'],
        'avg_score' => $acc['count'] > 0 ? round($acc['sum'] / $acc['count'], 1) : null,
        'highest_score' => $acc['highest'],
        'passed_chart_count' => $acc['passed'],
        'below_kkm_chart_count' => $acc['below'],
        'kkm_min' => !empty($acc['kkms']) ? min($acc['kkms']) : 75.0,
        'kkm_max' => !empty($acc['kkms']) ? max($acc['kkms']) : 75.0,
        'chart_items' => $acc['chart_items'],
        'eval_chart_items' => $acc['eval_chart_items'],
    ];
}

// Renders a released/pending/unattempted evaluation badge/score value in the Nilai table cell.
function dlsRenderStudentNilaiScoreBadge(?array $eval, string $gradePassColor, ?float $fallbackLegacyScore = null): void
{
    if ($eval && !empty($eval['score_released']) && $eval['score'] !== null) {
        $scoreVal = (float) $eval['score'];
        $color = $scoreVal >= (float) ($eval['passing_score'] ?? 75) ? $gradePassColor : '#d71920';
        ?><span class="sn-score-num" style="color:<?= $color ?>;"><?= e(number_format($scoreVal, 1, ',', '.')) ?></span><?php
        return;
    }
    if ($eval && !empty($eval['has_attempt'])) {
        ?><span class="sn-badge sn-badge-warn">Menunggu</span><?php
        return;
    }
    if ($fallbackLegacyScore !== null && empty($eval)) {
        ?><span class="sn-score-num" style="color:#d71920;"><?= e(number_format($fallbackLegacyScore, 1, ',', '.')) ?></span><?php
        return;
    }
    ?><span style="color:#475569;font-weight:500;">Belum</span><?php
}

// Renders the module quizzes average or pending summary badge.
function dlsRenderStudentNilaiModuleQuizzesValue(array $modQuizzes, string $gradePassColor): void
{
    $releasedScores = [];
    $pending = 0;
    foreach ($modQuizzes as $mq) {
        if (!empty($mq['score_released']) && $mq['score'] !== null) {
            $releasedScores[] = (float) $mq['score'];
        } elseif (!empty($mq['has_attempt'])) {
            $pending++;
        }
    }
    if (!empty($releasedScores)) {
        $avg = array_sum($releasedScores) / count($releasedScores);
        $color = $avg >= 75 ? $gradePassColor : '#0f172a';
        ?><span class="sn-score-num" style="color:<?= $color ?>;"><?= e(number_format($avg, 1, ',', '.')) ?></span><?php
        return;
    }
    if ($pending > 0) {
        ?><span class="sn-badge sn-badge-warn"><?= $pending ?> menunggu</span><?php
        return;
    }
    $fallbackText = !empty($modQuizzes) ? '0/' . count($modQuizzes) : '—';
    ?><span style="color:#475569;font-weight:500;"><?= $fallbackText ?></span><?php
}

// Renders Pretest / Quiz Modul / Post Test evaluation summary rows inside the Nilai table cell.
function dlsRenderStudentNilaiEvalCell(?array $pre, array $modQuizzes, ?array $pt, array $grade, string $gradePassColor): void
{
    $legacyScore = ($grade['quiz_score'] ?? null) !== null ? (float) $grade['quiz_score'] : null;
    ?>
                                    <div class="sn-eval-list">
                                        <div class="sn-eval-row">
                                            <span class="sn-eval-name">Pretest</span>
                                            <span class="sn-eval-val"><?php dlsRenderStudentNilaiScoreBadge($pre, $gradePassColor); ?></span>
                                        </div>
                                        <div class="sn-eval-row">
                                            <span class="sn-eval-name">Quiz Modul</span>
                                            <span class="sn-eval-val"><?php dlsRenderStudentNilaiModuleQuizzesValue($modQuizzes, $gradePassColor); ?></span>
                                        </div>
                                        <div class="sn-eval-row">
                                            <span class="sn-eval-name">Post Test</span>
                                            <span class="sn-eval-val"><?php dlsRenderStudentNilaiScoreBadge($pt, $gradePassColor, $legacyScore); ?></span>
                                        </div>
                                    </div>
    <?php
}

// Renders one course grade row inside the Nilai table.
function dlsRenderStudentNilaiRow(array $grade, string $gradePassColor): void
{
    $isCompleted = ($grade['enrollment_status'] ?? '') === 'completed';
    $pendingCount = (int) ($grade['pending_grading_count'] ?? 0);
    $rowStatusKey = $isCompleted ? 'completed' : 'in_progress';
    if (!$isCompleted && $pendingCount > 0) {
        $rowStatusKey = 'pending';
    }
    $catNorm = ($grade['category'] ?? 'Wajib') === 'Pilihan' ? 'Pilihan' : 'Wajib';
    $pre = $grade['pretest'] ?? null;
    $pt = $grade['posttest'] ?? null;
    $modQuizzes = $grade['module_quizzes'] ?? [];
    $prog = (int) ($grade['progress'] ?? 0);
    $totalMats = (int) ($grade['total_materials'] ?? 0);
    $doneMats = (int) ($grade['completed_materials'] ?? 0);
    $pubOrCode = rawurlencode((string) ($grade['public_id'] ?? $grade['course_code']));
    $detailUrl = $isCompleted
        ? '?route=/student/riwayat/detail&id=' . $pubOrCode . '&tab=capaian'
        : '?route=/student/course/detail&id=' . $pubOrCode;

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
                                        <span class="sn-badge <?= $catNorm === 'Pilihan' ? 'sn-badge-pilihan' : 'sn-badge-wajib' ?>"><?= $catNorm ?></span>
                                    </div>
                                </td>
                                <td>
                                    <?php dlsRenderStudentNilaiEvalCell($pre, $modQuizzes, $pt, $grade, $gradePassColor); ?>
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
                                        <button type="button" class="sn-action-btn" data-open-grade-detail="<?= e($detailPayload) ?>">
                                            <span class="material-symbols-outlined" style="font-size:15px;">visibility</span>
                                            <span>Rincian</span>
                                        </button>
                                        <a href="<?= e($detailUrl) ?>" class="sn-action-btn sn-action-btn-primary">
                                            <span>Buka</span>
                                        </a>
                                    </div>
                                </td>
                            </tr>
    <?php
}

// Renders KPI cards and evaluation bar chart section for Nilai Saya.
function dlsRenderStudentNilaiOverview(array $metrics): void
{
    $chartItems = $metrics['chart_items'];
    $evalChartItems = $metrics['eval_chart_items'] ?? [];
    $hasAnyChartData = !empty($chartItems) || !empty($evalChartItems);
    $hasEvalDetailToggle = !empty($chartItems) && count($evalChartItems) > count($chartItems);
    $kkmMin = (float) ($metrics['kkm_min'] ?? 75.0);
    $kkmMax = (float) ($metrics['kkm_max'] ?? 75.0);
    $kkmLabel = abs($kkmMax - $kkmMin) < 0.05
        ? 'KKM ' . rtrim(rtrim(number_format($kkmMin, 1, ',', '.'), '0'), ',')
        : 'KKM ' . rtrim(rtrim(number_format($kkmMin, 1, ',', '.'), '0'), ',') . '–' . rtrim(rtrim(number_format($kkmMax, 1, ',', '.'), '0'), ',');
    $passedCount = (int) ($metrics['passed_chart_count'] ?? 0);
    $belowCount = (int) ($metrics['below_kkm_chart_count'] ?? 0);
    ?>
            <div class="mb-4 grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4">
                    <div class="flex items-center justify-between gap-2">
                        <p class="text-xs font-medium text-[#666d75] dark:text-slate-400">Total Course</p>
                        <span class="material-symbols-outlined text-[18px] text-[#94a3b8] dark:text-slate-500" aria-hidden="true">menu_book</span>
                    </div>
                    <p class="mt-2 text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-white"><?= $metrics['total_courses'] ?></p>
                </div>
                <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4">
                    <div class="flex items-center justify-between gap-2">
                        <p class="text-xs font-medium text-[#666d75] dark:text-slate-400">Rata-Rata Nilai</p>
                        <span class="material-symbols-outlined text-[18px] text-[#94a3b8] dark:text-slate-500" aria-hidden="true">grade</span>
                    </div>
                    <p class="mt-2 text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-white"><?= $metrics['avg_score'] !== null ? e(number_format($metrics['avg_score'], 1, ',', '.')) : '—' ?></p>
                </div>
                <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4">
                    <div class="flex items-center justify-between gap-2">
                        <p class="text-xs font-medium text-[#666d75] dark:text-slate-400">Lulus / Selesai</p>
                        <span class="material-symbols-outlined text-[18px] text-[#94a3b8] dark:text-slate-500" aria-hidden="true">workspace_premium</span>
                    </div>
                    <p class="mt-2 text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-white"><?= $metrics['completed_courses'] ?></p>
                </div>
                <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4">
                    <div class="flex items-center justify-between gap-2">
                        <p class="text-xs font-medium text-[#666d75] dark:text-slate-400">Menunggu Nilai</p>
                        <span class="material-symbols-outlined text-[18px] text-[#94a3b8] dark:text-slate-500" aria-hidden="true">hourglass_top</span>
                    </div>
                    <p class="mt-2 text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-white"><?= $metrics['pending_courses'] ?></p>
                </div>
            </div>

            <section class="mb-4 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4 sm:p-5">
                <div class="flex flex-wrap items-start justify-between gap-3 mb-3">
                    <div>
                        <h2 class="text-[15px] font-bold text-[#25292e] dark:text-[#ededed]">Grafik Nilai Evaluasi</h2>
                        <p id="dlsGradesChartSubtitle" class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f]">Perbandingan nilai yang sudah dipublikasikan terhadap batas lulus (<?= e($kkmLabel) ?>)</p>
                    </div>
                    <?php if ($hasAnyChartData) : ?>
                    <div class="flex flex-wrap items-center gap-2 sm:gap-3">
                        <?php if ($hasEvalDetailToggle) : ?>
                        <fieldset data-dls-action-ignore="true" class="m-0 inline-flex rounded-lg border border-[#e2dfda] dark:border-[#333333] bg-[#f8f7f5] dark:bg-[#141414] p-0.5 text-[11px] font-semibold" aria-label="Mode tampilan grafik nilai">
                            <button type="button" data-dls-action-ignore="true" data-grades-chart-mode="course" aria-pressed="true" class="rounded-md bg-white dark:bg-[#262626] px-2.5 py-1 text-[#25292e] dark:text-white shadow-2xs transition cursor-pointer">Ringkasan Course</button>
                            <button type="button" data-dls-action-ignore="true" data-grades-chart-mode="evaluation" aria-pressed="false" class="rounded-md px-2.5 py-1 text-[#666d75] dark:text-[#9ca3af] hover:text-[#25292e] dark:hover:text-white transition cursor-pointer">Per Evaluasi</button>
                        </fieldset>
                        <?php endif; ?>
                        <div id="dlsGradesChartLegend" class="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#666d75] dark:text-[#8f8f8f]">
                            <span class="inline-flex items-center gap-1"><span class="size-2 rounded-full bg-[#15803d] dark:bg-[#22c55e]"></span> Lulus (<strong data-chart-stat="passed" class="tabular-nums text-[#25292e] dark:text-[#ededed]"><?= $passedCount ?></strong>)</span>
                            <span class="inline-flex items-center gap-1"><span class="size-2 rounded-full bg-[#b45309] dark:bg-[#d97706]"></span> Di bawah KKM (<strong data-chart-stat="below" class="tabular-nums text-[#25292e] dark:text-[#ededed]"><?= $belowCount ?></strong>)</span>
                            <?php if ($metrics['avg_score'] !== null) : ?>
                            <span class="hidden sm:inline-flex items-center gap-1 border-l border-[#e2dfda] dark:border-[#333333] pl-3">Rata-rata <strong data-chart-stat="avg" class="font-mono tabular-nums text-[#25292e] dark:text-[#ededed]"><?= e(number_format((float) $metrics['avg_score'], 1, ',', '.')) ?></strong></span>
                            <?php endif; ?>
                            <?php if (($metrics['highest_score'] ?? null) !== null) : ?>
                            <span class="hidden md:inline-flex items-center gap-1">Tertinggi <strong data-chart-stat="max" class="font-mono tabular-nums text-[#25292e] dark:text-[#ededed]"><?= e(number_format((float) $metrics['highest_score'], 1, ',', '.')) ?></strong></span>
                            <?php endif; ?>
                        </div>
                    </div>
                    <?php endif; ?>
                </div>
                <?php if ($hasAnyChartData) : ?>
                <div class="relative w-full" style="height: 230px;">
                    <canvas id="dlsGradesChart" aria-label="Grafik nilai evaluasi per course"></canvas>
                </div>
                <?php else : ?>
                <div class="flex h-28 items-center justify-center rounded-lg border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] px-4 text-center text-xs text-[#666d75] dark:text-[#8f8f8f]">
                    Grafik akan otomatis terisi setelah ada nilai evaluasi (Post Test / Quiz Modul) yang dipublikasikan.
                </div>
                <?php endif; ?>
            </section>
    <?php
}

// Renders the Nilai Saya page view.
function dlsRenderViewDxLmsTStudentNilai(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $sectionLabel = 'Nilai Saya';
    $pageTitle = $sectionLabel . ' - DENSO Learning';
    $basePathStr = (string) ($base_path ?? '');
    $notifCount = (int) ($stats['unread_notifs'] ?? 0);
    $gradePassColor = '#15803d';
    $gradesList = is_array($grades ?? null) ? $grades : [];
    $metrics = dlsComputeStudentGradesMetrics($gradesList);
    $nilaiCssUrl = $basePathStr . 'assets/css/pages/DX_LMS_T_Student_Nilai.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/pages/DX_LMS_T_Student_Nilai.css');
    $nilaiModalCssUrl = $basePathStr . 'assets/css/pages/DX_LMS_T_Nilai_Modal.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/pages/DX_LMS_T_Nilai_Modal.css');
    $nilaiJsUrl = $basePathStr . 'assets/js/pages/DX_LMS_T_Student_Nilai.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_T_Student_Nilai.js');
    ?>
<!doctype html>
<html lang="id">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['page_title' => $pageTitle, 'base_path' => $basePathStr, 'skip_head_title' => true]); ?>
    <link rel="stylesheet" href="<?= htmlspecialchars($nilaiCssUrl, ENT_QUOTES, 'UTF-8') ?>">
    <link rel="stylesheet" href="<?= htmlspecialchars($nilaiModalCssUrl, ENT_QUOTES, 'UTF-8') ?>">
</head>
<body class="dls-app-shell min-h-screen bg-surface text-on-surface antialiased">
    <?php dlsRenderComponent('DX_LMS_M_Header', ['header_title' => $sectionLabel, 'notif_count' => $notifCount]); ?>
    <main class="dls-main min-w-0 px-4 pb-24 pt-20 lg:ml-[240px] lg:px-8 lg:pb-10">
        <div class="w-full min-w-0 max-w-none">
            <?php dlsRenderComponent('DX_LMS_M_Workspace_Topbar', [
                'topbar_title' => $sectionLabel,
                'topbar_subtitle' => 'Rincian nilai Pretest, Quiz Modul, Post Test, dan progres belajar Anda pada setiap course.',
                'topbar_search_id' => 'nilaiQuickSearch',
                'topbar_search_placeholder' => 'Cari judul atau kode course...',
                'notif_count' => $notifCount,
                'stats' => $stats ?? [],
            ]); ?>
            <div class="lg:hidden">
                <?php dlsRenderComponent('DX_LMS_M_Page_Header', [
                    'page_eyebrow' => '',
                    'page_title_heading' => $sectionLabel,
                    'page_description' => 'Rincian nilai Pretest, Quiz Modul, Post Test, dan progres belajar Anda.',
                    'page_actions_html' => '<span class="inline-flex min-h-9 items-center rounded-full bg-[#fff1f2] dark:bg-red-950/40 px-3.5 text-xs font-semibold text-[#d71920] dark:text-red-300"><strong class="fd-mono mr-1 text-[#b9141b] dark:text-red-200">' . $metrics['total_courses'] . '</strong> course</span>',
                ]); ?>
            </div>

            <?php if (!empty($grade_error)) : ?>
            <p role="alert" class="mb-4 rounded-[12px] bg-[#FEE2E2] p-4 text-sm font-medium text-[#b9141b]"><?= e($grade_error) ?></p>
            <?php endif; ?>

            <?php dlsRenderStudentNilaiOverview($metrics); ?>

            <div class="sn-toolbar">
                <div class="sn-search-wrap">
                    <span class="material-symbols-outlined sn-search-icon" aria-hidden="true">search</span>
                    <input type="search" id="nilaiTableSearch" aria-label="Cari nama course atau kode course" placeholder="Cari nama course atau kode course..." class="sn-filter-select sn-search-input">
                </div>
                <div class="sn-filter-group">
                    <select id="nilaiCategoryFilter" class="sn-filter-select sn-select" aria-label="Filter kategori">
                        <option value="all">Semua Kategori</option>
                        <option value="Wajib">Wajib (Mandatory)</option>
                        <option value="Pilihan">Pilihan (Opsional)</option>
                    </select>
                    <select id="nilaiStatusFilter" class="sn-filter-select sn-select" aria-label="Filter status">
                        <option value="all">Semua Status</option>
                        <option value="completed">Selesai / Lulus</option>
                        <option value="pending">Menunggu Penilaian</option>
                        <option value="in_progress">Belum Selesai</option>
                    </select>
                </div>
            </div>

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
                            <tr><th>Course</th><th>Nilai Evaluasi</th><th>Progres</th><th>Status</th><th>Aksi</th></tr>
                        </thead>
                        <tbody>
                        <?php foreach ($gradesList as $grade) :
                            dlsRenderStudentNilaiRow($grade, $gradePassColor);
                        endforeach; ?>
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
                <?php if (!$gradesList) : ?>
                <div class="flex w-full flex-col items-center justify-center px-6 py-12 text-center">
                    <span class="material-symbols-outlined text-[36px] text-[#666d75] dark:text-[#8f8f8f] opacity-60" aria-hidden="true">school</span>
                    <p class="mt-2.5 text-sm font-medium text-[#666d75] dark:text-[#8f8f8f]">Belum ada course atau nilai untuk ditampilkan.</p>
                </div>
                <?php endif; ?>
            </div>

            <?php if (!empty($gradesList)) : ?>
            <div data-dls-content-target class="mt-4">
                <?php dlsRenderComponent('DX_LMS_M_Pagination'); ?>
            </div>
            <?php endif; ?>
        </div>
    </main>

    <dialog id="gradeDetailModal" class="sn-modal-backdrop" aria-modal="true" aria-labelledby="gradeDetailTitle">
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
    </dialog>

    <?php if (!empty($metrics['chart_items']) || !empty($metrics['eval_chart_items'])) : ?>
    <script type="application/json" id="dlsGradesChartData"><?= json_encode([
        'course' => $metrics['chart_items'],
        'evaluation' => $metrics['eval_chart_items'],
    ], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?></script>
    <script src="<?= e($basePathStr) ?>assets/vendor/chartjs/chart.umd.min.js" defer></script>
    <?php endif; ?>
    <script src="<?= htmlspecialchars($nilaiJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php dlsRenderComponent('DX_LMS_M_Student_Bottom_Nav', ['active_tab' => 'nilai', 'base_path' => $basePathStr, 'notif_count' => $notifCount]); ?>
</body>
</html>
    <?php
}
