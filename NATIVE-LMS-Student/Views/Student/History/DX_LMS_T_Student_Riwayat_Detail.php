<?php

/**
 * Riwayat Detail view showing completed materials, evaluations, forums, timeline, and certificates.
 */

// Converts a UTC timestamp string to an Asia/Jakarta Unix timestamp.
function dlsRiwayatToLocalTimestamp(?string $raw): ?int
{
    if (!$raw || trim($raw) === '') {
        return null;
    }
    try {
        $dt = new DateTimeImmutable(trim($raw), new DateTimeZone('UTC'));
        return $dt->setTimezone(new DateTimeZone('Asia/Jakarta'))->getTimestamp();
    } catch (Throwable) {
        $ts = strtotime($raw);
        return $ts !== false ? $ts : null;
    }
}

// Formats a UTC timestamp string as an Asia/Jakarta date-time string.
function dlsRiwayatFormatLocalDateTime(?string $raw): ?string
{
    $ts = dlsRiwayatToLocalTimestamp($raw);
    if ($ts === null) {
        return null;
    }
    $bulan = [1 => 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return date('d', $ts) . ' ' . ($bulan[(int) date('n', $ts)] ?? date('M', $ts)) . ' ' . date('Y, H:i', $ts) . ' WIB';
}

// Finds the latest completion timestamp across course metadata, materials, and submitted evaluations.
function dlsResolveRiwayatRawCompletedAt(array $course, array $courseSessions, array $courseEvalScores): ?string
{
    $rawCompletedAt = $course['completed_at'] ?? ($course['completion_date'] ?? null);
    if (!empty($rawCompletedAt)) {
        return (string) $rawCompletedAt;
    }
    $latestTs = null;
    foreach ($courseSessions as $sTmp) {
        foreach (($sTmp['materials'] ?? []) as $mTmp) {
            $ts = dlsRiwayatToLocalTimestamp((string) ($mTmp['completed_at'] ?? ''));
            if ($ts !== null && ($latestTs === null || $ts > $latestTs)) {
                $latestTs = $ts;
                $rawCompletedAt = (string) $mTmp['completed_at'];
            }
        }
    }
    foreach ($courseEvalScores as $evTmp) {
        $ts = dlsRiwayatToLocalTimestamp((string) ($evTmp['submitted_at'] ?? ''));
        if ($ts !== null && ($latestTs === null || $ts > $latestTs)) {
            $latestTs = $ts;
            $rawCompletedAt = (string) $evTmp['submitted_at'];
        }
    }
    return $rawCompletedAt;
}

const DLS_RIWAYAT_DEFAULT_TITLE = 'Detail Riwayat';

// Computes primary score, passing status, and hero status subtitle from evaluation rows.
function dlsResolveRiwayatPrimaryEval(?array $postTestEval, array $releasedEvals, int $pendingGradingCount): array
{
    $primaryScore = null;
    $primaryPassingScore = 75.0;
    $primaryLabel = 'Skor Evaluasi';
    if ($postTestEval !== null && !empty($postTestEval['score_released'])) {
        $primaryScore = (float) ($postTestEval['score'] ?? 0);
        $primaryPassingScore = (float) ($postTestEval['passing_score'] ?? 75);
        $primaryLabel = 'Skor Post Test';
    } elseif (!empty($releasedEvals)) {
        $sumRel = array_sum(array_map(static fn ($re): float => (float) ($re['score'] ?? 0), $releasedEvals));
        $primaryScore = round($sumRel / count($releasedEvals), 2);
        $primaryPassingScore = (float) ($releasedEvals[0]['passing_score'] ?? 75);
        $primaryLabel = count($releasedEvals) === 1 ? ('Skor ' . ($releasedEvals[0]['eval_type'] ?? 'Evaluasi')) : 'Rata-rata Evaluasi';
    }

    $hasPrimaryScore = $primaryScore !== null;
    $isPrimaryPassed = $hasPrimaryScore && $primaryScore >= $primaryPassingScore;
    if ($pendingGradingCount > 0) {
        $heroSubtitle = 'Kursus Tuntas · Menunggu Publikasi';
    } elseif ($hasPrimaryScore) {
        $heroSubtitle = $isPrimaryPassed ? 'Kursus Tuntas · Lulus Evaluasi' : 'Kursus Tuntas · Belum KKM';
    } else {
        $heroSubtitle = 'Kursus Tuntas';
    }
    return [$primaryScore, $primaryPassingScore, $primaryLabel, $hasPrimaryScore, $isPrimaryPassed, $heroSubtitle];
}

// Computes evaluation score summary and hero subtitle state for a completed course.
function dlsBuildRiwayatDetailSummary(array $course, array $courseEvalScores): array
{
    $courseSessions = is_array($course['sessions'] ?? null) ? $course['sessions'] : [];
    $totalMaterialsCount = 0;
    foreach ($courseSessions as $sTmp) {
        $totalMaterialsCount += count(is_array($sTmp['materials'] ?? null) ? $sTmp['materials'] : []);
    }

    $evalByQuizId = [];
    $postTestEval = null;
    $releasedEvals = [];
    $pendingGradingCount = 0;
    foreach ($courseEvalScores as $evItem) {
        $evalByQuizId[(int) ($evItem['quiz_id'] ?? 0)] = $evItem;
        if (($evItem['eval_type'] ?? '') === 'Post Test') {
            $postTestEval = $evItem;
        }
        if (!empty($evItem['score_released'])) {
            $releasedEvals[] = $evItem;
        } elseif (!empty($evItem['has_attempt'])) {
            $pendingGradingCount++;
        }
    }

    [$primaryScore, $primaryPassingScore, $primaryLabel, $hasPrimaryScore, $isPrimaryPassed, $heroSubtitle] = dlsResolveRiwayatPrimaryEval(
        $postTestEval,
        $releasedEvals,
        $pendingGradingCount
    );

    $rawCompletedAt = dlsResolveRiwayatRawCompletedAt($course, $courseSessions, $courseEvalScores);
    $completedTs = dlsRiwayatToLocalTimestamp($rawCompletedAt);

    return [
        'courseSessions' => $courseSessions,
        'totalSessionsCount' => count($courseSessions),
        'totalMaterialsCount' => $totalMaterialsCount,
        'evalByQuizId' => $evalByQuizId,
        'postTestEval' => $postTestEval,
        'pendingGradingCount' => $pendingGradingCount,
        'primaryScore' => $primaryScore,
        'primaryPassingScore' => $primaryPassingScore,
        'primaryLabel' => $primaryLabel,
        'hasPrimaryScore' => $hasPrimaryScore,
        'isPrimaryPassed' => $isPrimaryPassed,
        'heroStatusSubtitle' => $heroSubtitle,
        'rawCompletedAt' => $rawCompletedAt,
        'completionDate' => $completedTs !== null ? formatDateID(date('Y-m-d', $completedTs)) : null,
    ];
}

// Renders the read-only Forum tab inside the History Detail view.
function dlsRenderRiwayatForumTab(array $ctx): void
{
    $coursePublicId = $ctx['coursePublicId'];
    $courseSessions = $ctx['courseSessions'];
    $course = $ctx['course'];
    $forumsMateri = $course['forums']['materi'] ?? [];
    ?>
    <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#202020] px-4 py-3 flex items-start gap-2.5 text-xs text-[#666d75] dark:text-[#b8b8b8]">
        <span class="material-symbols-outlined text-[18px] text-[#2c5282] dark:text-[#5b8fd9] shrink-0" aria-hidden="true">info</span>
        <span>Kursus ini telah diselesaikan. Forum bersifat <strong>Hanya Baca</strong> — Anda tetap dapat membaca riwayat diskusi.</span>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <?php foreach ($courseSessions as $session) :
            $sessId = $session['id'];
            $hasPreloaded = isset($forumsMateri[$sessId]['threads']) && is_array($forumsMateri[$sessId]['threads']);
            $threadCount = $hasPreloaded ? count($forumsMateri[$sessId]['threads']) : 0;
            $isLiveForum = !empty($course['is_live']) && !$hasPreloaded;
            ?>
        <a href="?route=/student/forum/category&amp;course_id=<?= urlencode($coursePublicId) ?>&amp;category_type=materi&amp;session_id=<?= urlencode(publicSessionId($sessId)) ?>&amp;is_riwayat=true" class="group flex items-start justify-between gap-3 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4 transition hover:border-[#d71920]">
            <div class="min-w-0">
                <h4 class="text-sm font-bold text-[#25292e] dark:text-[#ededed] group-hover:text-[#d71920] dark:group-hover:text-[#ff5f63] truncate">Forum <?= e((string) $session['title']) ?></h4>
                <p class="mt-1 text-xs text-[#666d75] dark:text-[#8f8f8f]"><?= $isLiveForum ? 'Lihat riwayat thread dan balasan diskusi sesi ini.' : ($threadCount . ' diskusi tersimpan') ?></p>
            </div>
            <span class="material-symbols-outlined shrink-0 text-[18px] text-[#8f8f8f] group-hover:text-[#d71920]" aria-hidden="true">arrow_forward</span>
        </a>
        <?php endforeach; ?>
    </div>
    <?php
}

// Renders a single Quiz / Post Test evaluation row inside the History Detail Quiz tab.
function dlsRenderRiwayatQuizEvalRow(array $ev, string $coursePublicId): void
{
    $evReleased = !empty($ev['score_released']);
    $isPostTest = !in_array($ev['eval_type'] ?? '', ['Pretest', 'Quiz Modul'], true);
    $evPassed = $isPostTest && $evReleased && (float) ($ev['score'] ?? 0) >= (float) ($ev['passing_score'] ?? 75);
    $evBadgeCls = match ($ev['eval_type'] ?? '') {
        'Pretest' => 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
        'Quiz Modul' => 'bg-[#e8eef5] text-[#173e67] dark:bg-blue-950/40 dark:text-blue-300',
        default => 'bg-[#fff1f2] text-[#d71920] dark:bg-red-950/40 dark:text-[#ff5f63]',
    };
    $postTestIconCls = $evPassed ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#d71920] dark:text-[#ff5f63]';
    $releasedIconCls = $isPostTest ? $postTestIconCls : 'text-[#173e67] dark:text-blue-400';
    $evIconCls = $evReleased ? $releasedIconCls : 'text-amber-600 dark:text-amber-400';
    ?>
                <a href="?route=/student/quiz&amp;id=<?= e($coursePublicId) ?>&amp;type=quiz&amp;quiz_id=<?= (int) $ev['quiz_id'] ?>" class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                    <div class="flex items-start gap-3 min-w-0">
                        <span class="material-symbols-outlined shrink-0 mt-0.5 text-[22px] <?= $evIconCls ?>" aria-hidden="true">quiz</span>
                        <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-2 mb-0.5">
                                <span class="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide <?= $evBadgeCls ?>"><?= e($ev['eval_type']) ?></span>
                                <h3 class="text-sm font-bold text-[#25292e] dark:text-[#ededed]"><?= e($ev['quiz_title']) ?></h3>
                            </div>
                            <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">
                                <?= (int) $ev['question_count'] ?> Soal<?= $isPostTest ? ' &middot; KKM ' . e((string) $ev['passing_score']) : '' ?>
                                <?php if ($evReleased) : ?>
                                &middot; Skor: <strong class="text-[#25292e] dark:text-[#ededed]"><?= e(number_format((float) $ev['score'], 2, ',', '.')) ?></strong> / 100
                                <?php elseif (!empty($ev['has_attempt'])) : ?>
                                &middot; <span class="font-semibold text-amber-700 dark:text-amber-400">Menunggu Koreksi &amp; Publikasi</span>
                                <?php else : ?>
                                &middot; Belum dikerjakan
                                <?php endif; ?>
                            </p>
                        </div>
                    </div>
                    <span class="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#d71920] dark:text-[#ff5f63]"><span>Lihat Detail</span><span class="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_forward</span></span>
                </a>
    <?php
}

// Renders the Quiz or Forum tab panels inside the History Detail view.
function dlsRenderRiwayatQuizOrForumTab(string $tab, array $ctx): void
{
    if ($tab !== 'quiz') {
        dlsRenderRiwayatForumTab($ctx);
        return;
    }
    $coursePublicId = $ctx['coursePublicId'];
    $courseEvalScores = $ctx['courseEvalScores'];
    if (empty($courseEvalScores)) : ?>
            <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-10 text-center">
                <p class="text-sm text-[#666d75] dark:text-[#8f8f8f]">Tidak ada quiz untuk kursus ini.</p>
            </div>
    <?php else : ?>
            <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e] overflow-hidden">
                <?php foreach ($courseEvalScores as $ev) {
                    dlsRenderRiwayatQuizEvalRow($ev, $coursePublicId);
                } ?>
            </div>
    <?php endif;
}

// Renders the sticky right-hand summary rail for a completed course.
function dlsRenderRiwayatRightSummaryRail(array $course, array $summary, string $coursePublicId, int $courseProgress, array $courseCertificates): void
{
    $completionDate = $summary['completionDate'];
    $hasPrimaryScore = $summary['hasPrimaryScore'];
    $isPrimaryPassed = $summary['isPrimaryPassed'];
    $pendingGradingCount = $summary['pendingGradingCount'];
    $scoreColorCls = 'text-[#25292e] dark:text-[#ededed]';
    if ($hasPrimaryScore) {
        $scoreColorCls = $isPrimaryPassed ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#d71920] dark:text-[#ff5f63]';
    }
    $fallbackScoreLabel = $pendingGradingCount > 0 ? 'Menunggu' : '—';
    $scoreText = $hasPrimaryScore ? e(number_format((float) $summary['primaryScore'], 2, ',', '.')) : $fallbackScoreLabel;
    $hasCourseCert = !empty($courseCertificates);
    $certHref = $hasCourseCert
        ? ('?route=/student/riwayat/detail&amp;id=' . e($coursePublicId) . '&amp;tab=capaian#course-certificates')
        : '?route=/student/riwayat#student-certificates-section';
    ?>
    <aside class="space-y-4 min-w-0 lg:sticky lg:top-[84px] lg:self-start">
        <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 space-y-4">
            <div>
                <div class="flex items-center justify-between text-xs mb-1.5">
                    <span class="font-medium text-[#666d75] dark:text-[#8f8f8f]">Status Kursus</span>
                    <span class="font-bold tabular-nums text-emerald-700 dark:text-emerald-400"><?= $courseProgress ?>%</span>
                </div>
                <div class="h-2 w-full rounded-full bg-[#f3f1ee] dark:bg-[#2e2e2e] overflow-hidden"><div class="h-full rounded-full bg-emerald-700 dark:bg-emerald-400" style="width:<?= $courseProgress ?>%"></div></div>
                <p class="mt-1.5 text-xs text-[#666d75] dark:text-[#8f8f8f]"><?= e($summary['heroStatusSubtitle']) ?></p>
            </div>
            <a href="<?= $certHref ?>" class="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-[#d71920] px-4 text-sm font-semibold text-white transition hover:bg-[#b9141b]">
                <span class="material-symbols-outlined text-[18px]" aria-hidden="true">workspace_premium</span>
                <span><?= $hasCourseCert ? 'Lihat Sertifikat Kursus' : 'Lihat Sertifikat' ?></span>
            </a>
            <dl class="space-y-2.5 border-t border-[#f3f1ee] dark:border-[#2e2e2e] pt-3.5 text-xs m-0">
                <div class="flex items-center justify-between gap-2"><dt class="text-[#666d75] dark:text-[#8f8f8f]">Kategori</dt><dd class="font-semibold text-[#25292e] dark:text-[#ededed]"><?= e((string) ($course['category'] ?? 'Wajib')) ?></dd></div>
                <div class="flex items-center justify-between gap-2"><dt class="text-[#666d75] dark:text-[#8f8f8f]">Tanggal Selesai</dt><dd class="font-semibold text-[#25292e] dark:text-[#ededed] text-right"><?= $completionDate ? e($completionDate) : '—' ?></dd></div>
                <div class="flex items-center justify-between gap-2"><dt class="text-[#666d75] dark:text-[#8f8f8f]">Nilai Akhir</dt><dd class="font-semibold tabular-nums <?= $scoreColorCls ?>"><?= $scoreText ?></dd></div>
                <div class="flex items-center justify-between gap-2"><dt class="text-[#666d75] dark:text-[#8f8f8f]">Jumlah Sesi</dt><dd class="font-semibold tabular-nums text-[#25292e] dark:text-[#ededed]"><?= $summary['totalSessionsCount'] ?> sesi</dd></div>
            </dl>
        </section>
    </aside>
    <?php
}

// Renders the full Course History Detail view.
function dlsRenderViewDxLmsTStudentRiwayatDetail(array $dlsVars = []): void
{
    require_once APP_ROOT . '/includes/services/DX_LMS_M_Student_Api.php';
    extract($dlsVars, EXTR_SKIP);
    $courseArr = is_array($course ?? null) ? $course : [];
    $statsArr = is_array($stats ?? null) ? $stats : [];
    $basePath = (string) ($base_path ?? '');
    $courseCerts = is_array($courseCertificates ?? null) ? $courseCertificates : [];
    $tab = (string) ($tab ?? ($_GET['tab'] ?? 'materi'));
    $courseId = (string) ($courseArr['id'] ?? '');
    $coursePublicId = (string) ($courseArr['public_id'] ?? publicCourseId($courseId));
    $courseProgress = max(0, min(100, (int) ($courseArr['progress'] ?? 100)));

    try {
        $courseEvalScores = apiStudentCourseQuizScoresList($courseId, (int) ($_SESSION['student_id'] ?? 0));
    } catch (Throwable) {
        $courseEvalScores = [];
    }

    $summary = dlsBuildRiwayatDetailSummary($courseArr, $courseEvalScores);
    $tabsList = [
        'materi' => ['label' => 'Materi', 'icon' => 'menu_book'],
        'quiz' => ['label' => 'Quiz', 'icon' => 'quiz'],
        'forum' => ['label' => 'Forum', 'icon' => 'forum'],
        'riwayat' => ['label' => 'Riwayat', 'icon' => 'history'],
        'capaian' => ['label' => 'Capaian', 'icon' => 'workspace_premium'],
    ];
    $pageTitle = e((string) ($courseArr['title'] ?? DLS_RIWAYAT_DEFAULT_TITLE)) . ' | DENSO Learning';
    $partialVars = array_merge($summary, [
        'course' => $courseArr,
        'coursePublicId' => $coursePublicId,
        'courseProgress' => $courseProgress,
        'courseEvalScores' => $courseEvalScores,
        'courseCertificates' => $courseCerts,
        'toLocalTimestamp' => 'dlsRiwayatToLocalTimestamp',
        'formatLocalDateTime' => 'dlsRiwayatFormatLocalDateTime',
    ]);
    $sessionJsUrl = $basePath . 'assets/js/components/DX_LMS_M_Session_List.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/components/DX_LMS_M_Session_List.js');
    $detailJsUrl = $basePath . 'assets/js/pages/DX_LMS_T_Student_Riwayat_Detail.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_T_Student_Riwayat_Detail.js');
    ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['active_tab' => 'riwayat', 'page_title' => $pageTitle, 'skip_head_title' => true, 'base_path' => $basePath]); ?>
</head>
<body class="dls-app-shell dls-course-detail-page antialiased min-h-screen">
    <?php dlsRenderComponent('DX_LMS_M_Header', ['header_title' => DLS_RIWAYAT_DEFAULT_TITLE, 'show_back' => true, 'back_url' => '?route=/student/riwayat', 'notif_count' => (int) ($statsArr['unread_notifs'] ?? 0), 'base_path' => $basePath]); ?>
    <main class="dls-main">
        <nav aria-label="Breadcrumb" class="flex items-center gap-1.5 text-xs text-[#666d75] dark:text-[#8f8f8f] min-w-0">
            <a href="?route=/student/riwayat" class="shrink-0 hover:text-[#d71920]">Riwayat &amp; Sertifikat</a>
            <span class="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">chevron_right</span>
            <span class="truncate font-medium text-[#25292e] dark:text-[#ededed]"><?= e((string) ($courseArr['title'] ?? DLS_RIWAYAT_DEFAULT_TITLE)) ?></span>
        </nav>
        <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_310px] gap-5 items-start">
            <div class="min-w-0 flex flex-col gap-5">
                <?php dlsRenderComponent('DX_LMS_M_Course_Hero', [
                    'heroCourse' => $courseArr,
                    'heroIsCompleted' => true,
                    'heroBadgeText' => $summary['completionDate'] ? ('Selesai ' . $summary['completionDate']) : 'Selesai',
                    'heroMetaItems' => [
                        ['icon' => 'view_module', 'html' => '<strong class="font-semibold text-white tabular-nums">' . $summary['totalSessionsCount'] . '</strong> sesi'],
                        ['icon' => 'menu_book', 'html' => '<strong class="font-semibold text-white tabular-nums">' . $summary['totalMaterialsCount'] . '</strong> materi selesai'],
                        ['icon' => 'verified', 'html' => e($summary['heroStatusSubtitle'])],
                    ],
                ]); ?>
                <div class="border-b border-[#e2dfda] dark:border-[#2e2e2e] overflow-x-auto hide-scrollbar">
                    <nav class="flex items-center gap-1 min-w-max" aria-label="Tab detail riwayat">
                        <?php foreach ($tabsList as $tabKey => $tMeta) :
                            $isAct = $tab === $tabKey;
                            $tabCls = $isAct ? 'border-[#d71920] text-[#d71920] dark:text-[#ff5f63]' : 'border-transparent text-[#666d75] dark:text-[#8f8f8f] hover:text-[#25292e] dark:hover:text-[#ededed]';
                            ?>
                        <a href="?route=/student/riwayat/detail&amp;id=<?= e($coursePublicId) ?>&amp;tab=<?= e($tabKey) ?>" class="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition whitespace-nowrap <?= $tabCls ?>">
                            <span class="material-symbols-outlined text-[18px]" aria-hidden="true"><?= $tMeta['icon'] ?></span>
                            <span><?= e($tMeta['label']) ?></span>
                        </a>
                        <?php endforeach; ?>
                    </nav>
                </div>
                <div data-dls-content-target class="space-y-4">
                    <?php if ($tab === 'materi') : ?>
                        <?php dlsRenderPartial('Student/History/partials/DX_LMS_T_Riwayat_Materi', $partialVars); ?>
                    <?php elseif ($tab === 'quiz' || $tab === 'forum') : ?>
                        <?php dlsRenderRiwayatQuizOrForumTab($tab, $partialVars); ?>
                    <?php elseif ($tab === 'riwayat') : ?>
                        <?php dlsRenderPartial('Student/History/partials/DX_LMS_T_Riwayat_Timeline', $partialVars); ?>
                    <?php elseif ($tab === 'capaian') : ?>
                        <?php dlsRenderPartial('Student/History/partials/DX_LMS_T_Riwayat_Capaian', $partialVars); ?>
                    <?php endif; ?>
                </div>
            </div>
            <?php dlsRenderRiwayatRightSummaryRail($courseArr, $summary, $coursePublicId, $courseProgress, $courseCerts); ?>
        </div>
    </main>
    <?php dlsRenderComponent('DX_LMS_M_Student_Bottom_Nav', ['active_tab' => 'riwayat', 'base_path' => $basePath]); ?>
    <script src="<?= htmlspecialchars($sessionJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <script src="<?= htmlspecialchars($detailJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
</body>
</html>
    <?php
}
