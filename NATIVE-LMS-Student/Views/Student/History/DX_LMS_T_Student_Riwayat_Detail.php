<?php
require_once APP_ROOT . '/includes/StudentApi.php';
$tab = $tab ?? ($_GET['tab'] ?? 'materi');
$courseId = $course['id'] ?? '';
$coursePublicId = $course['public_id'] ?? publicCourseId($courseId);
$courseProgress = (int) ($course['progress'] ?? 100);

// Helper konversi timestamp UTC dari MySQL ke waktu lokal WIB (Asia/Jakarta)
$toLocalTimestamp = static function (?string $raw): ?int {
    if (!$raw || trim($raw) === '') return null;
    try {
        $dt = new DateTimeImmutable(trim($raw), new DateTimeZone('UTC'));
        return $dt->setTimezone(new DateTimeZone('Asia/Jakarta'))->getTimestamp();
    } catch (Throwable $e) {
        $ts = strtotime($raw);
        return $ts !== false ? $ts : null;
    }
};

$formatLocalDateTime = static function (?string $raw) use ($toLocalTimestamp): ?string {
    $ts = $toLocalTimestamp($raw);
    if ($ts === null) return null;
    $bulan = [1 => 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return date('d', $ts) . ' ' . ($bulan[(int) date('n', $ts)] ?? date('M', $ts)) . ' ' . date('Y, H:i', $ts) . ' WIB';
};

// Muat seluruh data evaluasi (Pretest, Quiz Modul & Post Test) sekali untuk seluruh tab
$courseEvalScores = [];
try {
    $courseEvalScores = apiStudentCourseQuizScoresList((string) $courseId, (int) ($_SESSION['student_id'] ?? 0));
} catch (Throwable $e) {
    $courseEvalScores = [];
}

$evalByQuizId = [];
foreach ($courseEvalScores as $evItem) {
    $evalByQuizId[(int) ($evItem['quiz_id'] ?? 0)] = $evItem;
}

// Tanggal selesai riil (dari completed_at enrollment, atau fallback ke aktivitas terakhir yang tercatat)
$rawCompletedAt = $course['completed_at'] ?? ($course['completion_date'] ?? null);
if (empty($rawCompletedAt)) {
    $latestTs = null;
    foreach (($course['sessions'] ?? []) as $sTmp) {
        foreach (($sTmp['materials'] ?? []) as $mTmp) {
            if (!empty($mTmp['completed_at'])) {
                $t = $toLocalTimestamp((string) $mTmp['completed_at']);
                if ($t !== null && ($latestTs === null || $t > $latestTs)) {
                    $latestTs = $t;
                    $rawCompletedAt = (string) $mTmp['completed_at'];
                }
            }
        }
    }
    foreach ($courseEvalScores as $evTmp) {
        if (!empty($evTmp['submitted_at'])) {
            $t = $toLocalTimestamp((string) $evTmp['submitted_at']);
            if ($t !== null && ($latestTs === null || $t > $latestTs)) {
                $latestTs = $t;
                $rawCompletedAt = (string) $evTmp['submitted_at'];
            }
        }
    }
}
$completedTs = $toLocalTimestamp($rawCompletedAt);
$completionDate = $completedTs !== null ? formatDateID(date('Y-m-d', $completedTs)) : null;

// Hitung ringkasan skor evaluasi riil (hanya dari nilai yang sudah dipublikasikan oleh Teacher/Admin)
$postTestEval = null;
$releasedEvals = [];
$pendingGradingCount = 0;
foreach ($courseEvalScores as $evItem) {
    if (($evItem['eval_type'] ?? '') === 'Post Test') {
        $postTestEval = $evItem;
    }
    if (!empty($evItem['score_released'])) {
        $releasedEvals[] = $evItem;
    } elseif (!empty($evItem['has_attempt'])) {
        $pendingGradingCount++;
    }
}

$primaryScore = null;
$primaryPassingScore = 75.0;
$primaryLabel = 'Skor Evaluasi';
if ($postTestEval !== null && !empty($postTestEval['score_released'])) {
    $primaryScore = (float) ($postTestEval['score'] ?? 0);
    $primaryPassingScore = (float) ($postTestEval['passing_score'] ?? 75);
    $primaryLabel = 'Skor Post Test';
} elseif (!empty($releasedEvals)) {
    $sumRel = 0.0;
    foreach ($releasedEvals as $re) {
        $sumRel += (float) ($re['score'] ?? 0);
    }
    $primaryScore = round($sumRel / count($releasedEvals), 2);
    $primaryPassingScore = (float) ($releasedEvals[0]['passing_score'] ?? 75);
    $primaryLabel = count($releasedEvals) === 1 ? ('Skor ' . ($releasedEvals[0]['eval_type'] ?? 'Evaluasi')) : 'Rata-rata Evaluasi';
}

$hasPrimaryScore = $primaryScore !== null;
$isPrimaryPassed = $hasPrimaryScore && $primaryScore >= $primaryPassingScore;

if ($pendingGradingCount > 0) {
    $heroStatusSubtitle = 'Course Tuntas · Menunggu Publikasi Nilai';
} elseif ($hasPrimaryScore && $isPrimaryPassed) {
    $heroStatusSubtitle = 'Course Tuntas · Lulus Evaluasi';
} elseif ($hasPrimaryScore && !$isPrimaryPassed) {
    $heroStatusSubtitle = 'Course Tuntas · Evaluasi Dinilai';
} else {
    $heroStatusSubtitle = 'Course Tuntas';
}
?>
<!DOCTYPE html>
<html lang="id">

<head>
    <?php
    $active_tab = 'riwayat';
    $page_title = 'Detail Riwayat - DENSO Learning';
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php';
    ?>
    <style>
        .pb-safe { padding-bottom: env(safe-area-inset-bottom, 20px); }
        .pt-safe { padding-top: env(safe-area-inset-top, 44px); }
        .animate-fade-in-up {
            animation: none;
        }
    </style>
</head>

<body class="dls-app-shell bg-[#FAFAFA] text-[#171717] antialiased min-h-screen flex flex-col pt-safe pb-[80px]">
    <!-- TopAppBar Shared Component -->
    <?php
    $header_title = 'Detail Riwayat';
    $show_back = true;
    $back_url = '?route=/student/riwayat';
    $notif_count = isset($stats['unread_notifs']) ? $stats['unread_notifs'] : 0;
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php';
    ?>

    <main class="dls-main flex-1 w-full bg-[#FAFAFA]">
        <!-- Hero Banner (FoodDash Dark Charcoal Cover) -->
        <div class="dls-course-hero <?= !empty($course['thumbnail']) ? 'dls-lazy-host ' : '' ?>relative w-full min-h-[210px] md:min-h-[240px] rounded-[12px] overflow-hidden shadow-[0_4px_12px_rgba(0,0,0,0.12)] bg-[#171717]">
            <?php if (!empty($course['thumbnail'])): ?>
            <img alt="<?= e($course['title']) ?> banner" class="dls-lazy-img absolute inset-0 w-full h-full object-cover" decoding="async" data-fallback-next="1" data-fallback-display="flex" data-src="<?= e($course['thumbnail']) ?>">
            <?php endif; ?>
            <?php
            $icon = $course['thumbnail_icon'] ?? 'school';
            $showFallback = empty($course['thumbnail']) ? 'flex' : 'none';
            ?>
            <div class="dls-course-hero-fallback absolute inset-0 w-full h-full items-center justify-center<?= !empty($course['thumbnail']) ? ' hidden' : '' ?>" style="display:<?= $showFallback ?>">
                <span class="material-symbols-outlined text-white/25" style="font-variation-settings: 'FILL' 1;"><?= e($icon) ?></span>
            </div>
            <div class="dls-course-hero-overlay absolute inset-0"></div>
            <div class="absolute bottom-0 left-0 right-0 z-10 flex flex-col justify-end p-[18px] sm:p-[24px] text-white">
                <div class="fd-chip fd-chip-success mb-[10px] w-fit shadow-sm">
                    <span class="material-symbols-outlined text-[14px]" style="font-variation-settings: 'FILL' 1;">check_circle</span>
                    <span><?= $completionDate ? 'Selesai pada ' . e($completionDate) : 'Course Selesai' ?></span>
                </div>
                <h2 class="fd-h1 text-[22px] sm:text-[26px] leading-tight text-white mb-[12px]"><?= e($course['title']) ?></h2>
                <div class="w-full">
                    <div class="flex justify-between items-center mb-[6px]">
                        <span class="text-[12px] font-medium text-white/80"><?= e($heroStatusSubtitle) ?></span>
                        <span class="fd-mono text-[14px] font-bold text-white"><?= $courseProgress ?>%</span>
                    </div>
                    <div class="w-full bg-white/20 h-[6px] rounded-full overflow-hidden">
                        <div class="bg-[#16A34A] h-full rounded-full" style="width: <?= $courseProgress ?>%;"></div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Description and Tags Section -->
        <div class="dls-course-summary fd-card mt-[18px] w-full rounded-[12px] bg-white p-[18px] sm:p-[24px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] flex flex-col gap-[14px]">
            <?php if (!empty($course['description'])): ?>
            <div class="flex flex-col gap-[6px]">
                <h3 class="fd-h4 text-[#171717] flex items-center gap-[8px]">
                    <span class="material-symbols-outlined text-[#16A34A] text-[20px]" style="font-variation-settings: 'FILL' 1;">info</span> Deskripsi Course
                </h3>
                <p class="fd-body text-[#525252] leading-[22px]">
                    <?= nl2br(e($course['description'])) ?>
                </p>
            </div>
            <?php endif; ?>

            <?php if (!empty($course['filters'])): ?>
            <div class="flex items-center flex-wrap gap-[8px] pt-[4px] border-t border-[#F5F5F5]">
                <span class="text-[12px] text-[#737373] font-semibold mr-1 flex items-center gap-1 pt-2">
                    <span class="material-symbols-outlined text-[16px]">sell</span> Tags:
                </span>
                <?php foreach ($course['filters'] as $tag): ?>
                <a href="?route=/student/courses/filters&filter=<?= urlencode($tag) ?>" class="mt-2 px-3 py-1 bg-[#F5F5F5] text-[#525252] hover:bg-[#DC2626] hover:text-white transition-colors duration-200 text-[12px] font-medium rounded-full cursor-pointer flex items-center">
                    <?= e($tag) ?>
                </a>
                <?php endforeach; ?>
            </div>
            <?php endif; ?>
        </div>

        <!-- Navigation Tabs (FoodDash Pill Tabs) -->
        <div class="dls-course-tabs w-full bg-[#F5F5F5] rounded-full sticky top-[66px] z-30 p-[6px] mt-[18px]">
            <nav class="flex overflow-x-auto hide-scrollbar gap-[6px]">
                <?php foreach (['materi' => 'Materi', 'quiz' => 'Quiz', 'forum' => 'Forum', 'riwayat' => 'Riwayat', 'capaian' => 'Capaian'] as $tabKey => $tabLabel): ?>
                <a href="?route=/student/riwayat/detail&id=<?= e($coursePublicId) ?>&tab=<?= e($tabKey) ?>" class="dls-course-tab flex-1 py-[10px] px-[14px] text-center text-[14px] rounded-full whitespace-nowrap transition-all <?= $tab === $tabKey
                    ? 'is-active bg-[#DC2626] text-white font-semibold'
                    : 'text-[#525252] hover:text-[#171717]' ?>">
                    <span class="truncate"><?= e($tabLabel) ?></span>
                </a>
                <?php endforeach; ?>
            </nav>
        </div>

        <!-- List-Only Static Loading Skeleton (Hero, Deskripsi, Tags & Tabs tetap langsung tampil) -->
        <div data-dls-content-skeleton aria-hidden="true" class="grid grid-cols-1 gap-3 mt-4 pb-8">
            <?php for ($sk = 0; $sk < 3; $sk++): ?>
            <div class="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-2.5">
                <div class="dls-skel-box h-4 w-1/3"></div>
                <div class="dls-skel-box h-3.5 w-3/4"></div>
                <div class="dls-skel-box h-3 w-1/2"></div>
            </div>
            <?php endfor; ?>
        </div>

        <div data-dls-content-target>
        <?php if ($tab === 'capaian'): ?>
        <!-- Content Area: Capaian Pembelajaran -->
        <?php
        $scoreDisplayNum = $hasPrimaryScore ? min(100, max(0, (float) $primaryScore)) : 0;
        $scoreColorClass = 'text-[#64748B]';
        $scoreStrokeColor = '#94A3B8';
        if ($hasPrimaryScore) {
            if ($isPrimaryPassed) {
                $scoreColorClass = 'text-[#16A34A]';
                $scoreStrokeColor = '#16A34A';
            } elseif ($primaryScore >= 50) {
                $scoreColorClass = 'text-[#D97706]';
                $scoreStrokeColor = '#D97706';
            } else {
                $scoreColorClass = 'text-[#EF4444]';
                $scoreStrokeColor = '#EF4444';
            }
        }
        ?>
        <div class="p-[18px] sm:p-[24px] flex flex-col gap-[18px] mt-[6px] pb-8 animate-fade-in-up">

            <!-- Hero Banner Status -->
            <?php if ($pendingGradingCount > 0): ?>
            <div class="fd-card rounded-[12px] p-[18px] sm:p-[24px] flex items-center gap-[14px] bg-[#FEF3C7] text-[#92400E] shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
                <div class="w-12 h-12 rounded-full flex items-center justify-center shrink-0 bg-[#D97706] text-white">
                    <span class="material-symbols-outlined text-[26px]" style="font-variation-settings: 'FILL' 1;">hourglass_top</span>
                </div>
                <div class="flex-1 min-w-0">
                    <h3 class="fd-h3 font-bold mb-[2px]">Course Tuntas · Menunggu Publikasi Nilai</h3>
                    <p class="fd-body text-[#92400E]">Seluruh materi sudah diselesaikan<?= $completionDate ? ' pada ' . e($completionDate) : '' ?>. <?= $pendingGradingCount ?> evaluasi sedang menunggu penilaian dari Teacher / Admin.</p>
                </div>
            </div>
            <?php elseif ($hasPrimaryScore && !$isPrimaryPassed): ?>
            <div class="fd-card rounded-[12px] p-[18px] sm:p-[24px] flex items-center gap-[14px] bg-[#FEE2E2] text-[#991B1B] shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
                <div class="w-12 h-12 rounded-full flex items-center justify-center shrink-0 bg-[#DC2626] text-white">
                    <span class="material-symbols-outlined text-[26px]" style="font-variation-settings: 'FILL' 1;">assignment_late</span>
                </div>
                <div class="flex-1 min-w-0">
                    <h3 class="fd-h3 font-bold mb-[2px]">Course Selesai · Belum Mencapai KKM</h3>
                    <p class="fd-body text-[#991B1B]">Diselesaikan<?= $completionDate ? ' pada ' . e($completionDate) : '' ?> dengan <?= e(strtolower($primaryLabel)) ?> <?= e(number_format((float) $primaryScore, 2, ',', '.')) ?> (KKM <?= e((string) $primaryPassingScore) ?>).</p>
                </div>
            </div>
            <?php else: ?>
            <div class="fd-card rounded-[12px] p-[18px] sm:p-[24px] flex items-center gap-[14px] bg-[#DCFCE7] text-[#15803D] shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
                <div class="w-12 h-12 rounded-full flex items-center justify-center shrink-0 bg-[#16A34A] text-white">
                    <span class="material-symbols-outlined text-[26px]" style="font-variation-settings: 'FILL' 1;">emoji_events</span>
                </div>
                <div class="flex-1 min-w-0">
                    <h3 class="fd-h3 font-bold mb-[2px]"><?= $hasPrimaryScore ? 'Lulus &amp; Course Tuntas' : 'Course Tuntas' ?></h3>
                    <p class="fd-body text-[#15803D]"><?= $completionDate ? 'Diselesaikan pada ' . e($completionDate) . '. Selamat!' : 'Seluruh materi pada course ini telah diselesaikan.' ?></p>
                </div>
            </div>
            <?php endif; ?>

            <!-- Kriteria Kelulusan Checklist -->
            <section class="flex flex-col gap-[12px]">
                <h3 class="fd-h4 text-[#171717]">Kriteria Kelulusan</h3>
                <div class="fd-card bg-white rounded-[12px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] overflow-hidden">
                    <div class="p-[16px] flex items-center gap-[12px] border-b border-[#F5F5F5]">
                        <span class="material-symbols-outlined text-[#16A34A]" style="font-variation-settings: 'FILL' 1;">check_circle</span>
                        <div class="flex-1">
                            <p class="text-[14px] font-semibold text-[#171717]">Menyelesaikan Semua Materi (100%)</p>
                            <p class="text-[12px] text-[#525252] mt-0.5">Progress tercapai: <strong class="fd-mono text-[#171717]"><?= $courseProgress ?>%</strong></p>
                        </div>
                    </div>
                    <?php if (!empty($courseEvalScores)): ?>
                    <div class="p-[16px] flex items-center gap-[12px]">
                        <?php if ($hasPrimaryScore && $isPrimaryPassed): ?>
                        <span class="material-symbols-outlined text-[#16A34A]" style="font-variation-settings: 'FILL' 1;">check_circle</span>
                        <?php elseif ($pendingGradingCount > 0): ?>
                        <span class="material-symbols-outlined text-[#D97706]" style="font-variation-settings: 'FILL' 1;">schedule</span>
                        <?php else: ?>
                        <span class="material-symbols-outlined text-[#DC2626]" style="font-variation-settings: 'FILL' 1;">cancel</span>
                        <?php endif; ?>
                        <div class="flex-1">
                            <p class="text-[14px] font-semibold text-[#171717]">Evaluasi Course (Min. Skor <?= e((string) $primaryPassingScore) ?>)</p>
                            <p class="text-[12px] text-[#525252] mt-0.5">
                                <?php if ($hasPrimaryScore): ?>
                                <?= e($primaryLabel) ?>: <strong class="fd-mono text-[#171717]"><?= e(number_format((float) $primaryScore, 2, ',', '.')) ?></strong>
                                <?php elseif ($pendingGradingCount > 0): ?>
                                <strong class="text-[#92400E]">Menunggu penilaian Teacher / Admin</strong>
                                <?php else: ?>
                                Belum ada nilai evaluasi yang dipublikasikan.
                                <?php endif; ?>
                            </p>
                        </div>
                    </div>
                    <?php endif; ?>
                </div>
            </section>

            <!-- Summary stats -->
            <section class="flex flex-col gap-[12px]">
                <h3 class="fd-h4 text-[#171717]">Statistik Capaian</h3>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-[18px]">
                    <div class="fd-card bg-white rounded-[12px] p-[18px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] flex flex-col items-center justify-center gap-[8px] text-center">
                        <div class="relative w-20 h-20 flex items-center justify-center mx-auto">
                            <svg class="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                                <path class="text-[#F5F5F5]" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" stroke-width="3"></path>
                                <path stroke="<?= $scoreStrokeColor ?>" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke-width="3" stroke-dasharray="<?= $scoreDisplayNum ?>, 100" stroke-linecap="round"></path>
                            </svg>
                            <div class="absolute flex flex-col items-center justify-center">
                                <span class="fd-mono text-[20px] <?= $scoreColorClass ?> font-bold leading-none"><?= $hasPrimaryScore ? e(number_format((float) $primaryScore, 0, ',', '.')) : '—' ?></span>
                            </div>
                        </div>
                        <div class="mt-1">
                            <p class="text-[14px] font-semibold text-[#171717]"><?= e($primaryLabel) ?></p>
                            <p class="text-[12px] <?= $scoreColorClass ?> mt-0.5 font-semibold">
                                <?php if ($hasPrimaryScore): ?>
                                <?= $isPrimaryPassed ? 'Lulus KKM' : 'Belum KKM' ?>
                                <?php elseif ($pendingGradingCount > 0): ?>
                                Menunggu Penilaian
                                <?php else: ?>
                                Belum Dinilai
                                <?php endif; ?>
                            </p>
                        </div>
                    </div>

                    <div class="fd-card bg-white rounded-[12px] p-[18px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] flex flex-col items-center justify-center gap-[8px] text-center">
                        <div class="w-14 h-14 rounded-full bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center mb-1">
                            <span class="material-symbols-outlined text-[28px]" style="font-variation-settings: 'FILL' 1;">task_alt</span>
                        </div>
                        <div>
                            <p class="fd-mono text-[22px] text-[#171717] font-bold"><?= $courseProgress ?>%</p>
                            <p class="text-[12px] text-[#16A34A] mt-0.5 font-semibold">Tuntas</p>
                        </div>
                    </div>
                </div>
            </section>

            <!-- Rincian Nilai Evaluasi (Pretest, Quiz Modul & Post Test) -->
            <?php if (!empty($courseEvalScores)): ?>
            <section class="flex flex-col gap-[12px]">
                <h3 class="fd-h4 text-[#171717]">Daftar Nilai Evaluasi (Pretest, Quiz Modul &amp; Post Test)</h3>
                <div class="fd-card bg-white rounded-[12px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] overflow-hidden divide-y divide-[#F1F5F9]">
                    <?php foreach ($courseEvalScores as $ev): ?>
                    <?php
                    $evBadgeBg = $ev['eval_type'] === 'Pretest' ? 'bg-[#FEF3C7] text-[#92400E]' : ($ev['eval_type'] === 'Quiz Modul' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'bg-[#FEE2E2] text-[#B91C1C]');
                    $evReleased = !empty($ev['score_released']);
                    $evPassed = $evReleased && (float) ($ev['score'] ?? 0) >= (float) ($ev['passing_score'] ?? 75);
                    $evReleasedLabel = $formatLocalDateTime($ev['released_at'] ?? null);
                    ?>
                    <div class="p-[16px] flex flex-wrap items-center justify-between gap-[12px]">
                        <div class="min-w-0 flex-1">
                            <div class="flex flex-wrap items-center gap-[8px]">
                                <span class="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold <?= $evBadgeBg ?>"><?= e($ev['eval_type']) ?></span>
                                <span class="text-[14px] font-bold text-[#171717]"><?= e($ev['quiz_title']) ?></span>
                            </div>
                            <p class="text-[12px] text-[#525252] mt-1">
                                <?= (int) $ev['question_count'] ?> Soal · KKM <?= e((string) $ev['passing_score']) ?>
                                <?php if ($evReleasedLabel): ?>
                                · Dipublikasi <?= e($evReleasedLabel) ?>
                                <?php endif; ?>
                            </p>
                            <?php if ($evReleased && !empty($ev['grader_feedback'])): ?>
                            <p class="text-[12px] text-[#334155] mt-1 bg-[#F8FAFC] rounded-lg px-2.5 py-1.5 border border-[#E2E8F0]">
                                <strong>Catatan:</strong> <?= e((string) $ev['grader_feedback']) ?>
                            </p>
                            <?php endif; ?>
                        </div>
                        <div class="shrink-0 text-right">
                            <?php if ($evReleased): ?>
                            <span class="fd-mono block text-[20px] font-extrabold <?= $evPassed ? 'text-[#16A34A]' : 'text-[#DC2626]' ?>">
                                <?= e(number_format((float) $ev['score'], 2, ',', '.')) ?>
                            </span>
                            <span class="inline-block rounded-full px-2 py-0.5 text-[11px] font-bold <?= $evPassed ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FEE2E2] text-[#B91C1C]' ?>">
                                <?= $evPassed ? 'Lulus KKM' : 'Belum KKM' ?>
                            </span>
                            <?php elseif (!empty($ev['has_attempt'])): ?>
                            <span class="inline-block rounded-full bg-[#FEF3C7] text-[#92400E] px-2.5 py-1 text-[11px] font-bold">
                                Menunggu Penilaian
                            </span>
                            <?php else: ?>
                            <span class="inline-block rounded-full bg-[#F1F5F9] text-[#64748B] px-2.5 py-1 text-[11px] font-semibold">
                                Belum Dikerjakan
                            </span>
                            <?php endif; ?>
                        </div>
                    </div>
                    <?php endforeach; ?>
                </div>
            </section>
            <?php endif; ?>

            <!-- Sertifikat & Penghargaan Section -->
            <section class="flex flex-col gap-[12px]">
                <h3 class="fd-h4 text-[#171717]">Sertifikat &amp; Penghargaan</h3>
                <div class="fd-card bg-white rounded-[12px] p-[18px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-[14px]">
                    <div class="flex items-start gap-[12px]">
                        <div class="w-11 h-11 rounded-xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0">
                            <span class="material-symbols-outlined text-[24px]">workspace_premium</span>
                        </div>
                        <div>
                            <p class="fd-h4 text-[#171717]">Sertifikat Kelulusan &amp; Dokumen Resmi</p>
                            <p class="fd-body text-[#525252] mt-0.5">Sertifikat yang diterbitkan oleh Admin / Teacher untuk Anda dapat dilihat dan diunduh langsung pada halaman Riwayat Belajar.</p>
                        </div>
                    </div>
                    <a href="?route=/student/riwayat#student-certificates-section" class="fd-btn fd-btn-secondary fd-btn-md rounded-full shrink-0">
                        <span class="material-symbols-outlined text-[18px]">workspace_premium</span>
                        <span>Lihat Sertifikat</span>
                    </a>
                </div>
            </section>
        </div>

        <?php elseif ($tab === 'materi'): ?>
        <!-- Content Area: Materi (Read Only, All Completed) -->
        <div class="p-[18px] sm:p-[24px] flex flex-col gap-[18px] mt-[6px] animate-fade-in-up">
            <div class="flex flex-col gap-[18px]">
                <?php if (!empty($course['sessions'])): ?>
                <label class="relative block"><span class="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[#737373]" style="font-size:20px;">search</span><input id="historySessionSearch" type="search" class="fd-input fd-search-input w-full rounded-full pl-11 pr-4" placeholder="Cari sesi atau materi yang sudah selesai..." aria-label="Cari sesi riwayat"></label>
                <?php foreach ($course['sessions'] as $index => $session): ?>
                <?php
                $sessCat = strtolower((string) ($session['session_category'] ?? 'modul'));
                $sessCatBadge = $sessCat === 'pretest'
                    ? ['label' => 'Pretest', 'cls' => 'bg-[#FEF3C7] text-[#92400E]']
                    : ($sessCat === 'posttest'
                        ? ['label' => 'Post Test', 'cls' => 'bg-[#FEE2E2] text-[#B91C1C]']
                        : ['label' => 'Modul', 'cls' => 'bg-[#DBEAFE] text-[#1D4ED8]']);
                $sessionQuiz = $session['session_quiz'] ?? null;
                $hasSessionQuiz = is_array($sessionQuiz) && (int) ($sessionQuiz['question_count'] ?? 0) > 0;
                $sessionMaterials = $session['materials'] ?? [];
                ?>
                <div class="history-session-card fd-card bg-white rounded-[12px] p-[18px] shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
                    <div class="flex justify-between items-start mb-[12px] gap-[12px]">
                        <div>
                            <div class="flex flex-wrap items-center gap-[6px]">
                                <span class="text-[11px] font-semibold text-[#DC2626] uppercase tracking-[0.12em]">Sesi <?= $index + 1 ?></span>
                                <span class="inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold <?= $sessCatBadge['cls'] ?>"><?= e($sessCatBadge['label']) ?></span>
                            </div>
                            <h3 class="fd-h3 text-[#171717] mt-1"><?= e($session['title']) ?></h3>
                        </div>
                        <div class="fd-chip fd-chip-success shrink-0">
                            <span class="material-symbols-outlined text-[14px]" style="font-variation-settings: 'FILL' 1;">check_circle</span>
                            <span>Selesai</span>
                        </div>
                    </div>

                    <!-- Materials & Session Evaluation -->
                    <div class="fd-list rounded-[10px] bg-[#FAFAFA] overflow-hidden mt-[8px] divide-y divide-[#F1F5F9]">
                        <?php foreach ($sessionMaterials as $mIndex => $material): ?>
                        <?php
                        $icon = 'article';
                        if ($material['type'] === 'video') $icon = 'play_circle';
                        if ($material['type'] === 'pdf') $icon = 'picture_as_pdf';
                        if ($material['type'] === 'image') $icon = 'image';
                        $matDoneTime = $formatLocalDateTime($material['completed_at'] ?? null);
                        ?>
                        <a href="?route=/student/learning&id=<?= e($coursePublicId) ?>&session_id=<?= rawurlencode(publicSessionId($session['id'])) ?>&material_index=<?= $mIndex ?>" class="fd-list-row group">
                            <div class="fd-list-thumb bg-[#DCFCE7] text-[#16A34A] shrink-0">
                                <span class="material-symbols-outlined text-[18px]" style="font-variation-settings: 'FILL' 1;"><?= $icon ?></span>
                            </div>
                            <div class="flex-1 min-w-0">
                                <p class="text-[14px] font-semibold text-[#171717] truncate group-hover:text-[#DC2626] transition-colors"><?= e($material['title']) ?></p>
                                <p class="text-[12px] text-[#737373] mt-0.5">
                                    <span class="fd-mono"><?= e($material['duration']) ?></span> · Selesai<?= $matDoneTime ? ' · ' . e($matDoneTime) : '' ?>
                                </p>
                            </div>
                            <div class="flex items-center gap-[8px] shrink-0">
                                <span class="fd-chip fd-chip-neutral text-[11px]">Buka Lagi</span>
                                <span class="material-symbols-outlined text-[#16A34A] text-[18px]" style="font-variation-settings: 'FILL' 1;">check_circle</span>
                            </div>
                        </a>
                        <?php endforeach; ?>

                        <?php if ($hasSessionQuiz): ?>
                        <?php
                        $sqId = (int) ($sessionQuiz['quiz_id'] ?? 0);
                        $sqEval = $evalByQuizId[$sqId] ?? null;
                        $sqReleased = !empty($sqEval['score_released']);
                        $sqScoreText = $sqReleased
                            ? ('Skor: ' . number_format((float) ($sqEval['score'] ?? 0), 2, ',', '.') . ' / 100')
                            : (!empty($sqEval['has_attempt']) || !empty($sessionQuiz['attempt_id']) ? 'Sudah dikerjakan · Menunggu penilaian' : 'Belum dikerjakan');
                        ?>
                        <a href="?route=/student/quiz&amp;id=<?= e($coursePublicId) ?>&amp;type=quiz&amp;quiz_id=<?= $sqId ?>" class="fd-list-row group">
                            <div class="fd-list-thumb <?= $sqReleased ? 'bg-[#DCFCE7] text-[#16A34A]' : 'bg-[#FEF3C7] text-[#D97706]' ?> shrink-0">
                                <span class="material-symbols-outlined text-[18px]" style="font-variation-settings: 'FILL' 1;">quiz</span>
                            </div>
                            <div class="flex-1 min-w-0">
                                <p class="text-[14px] font-semibold text-[#171717] truncate group-hover:text-[#DC2626] transition-colors">
                                    <?= e((string) ($sessionQuiz['title'] ?? ($sessCat === 'pretest' ? 'Pretest' : 'Quiz Modul'))) ?>
                                </p>
                                <p class="text-[12px] text-[#737373] mt-0.5">
                                    <span class="fd-mono"><?= (int) ($sessionQuiz['question_count'] ?? 0) ?> Soal</span> · <?= e($sqScoreText) ?>
                                </p>
                            </div>
                            <div class="flex items-center gap-[8px] shrink-0">
                                <span class="fd-chip fd-chip-neutral text-[11px]">Lihat Detail</span>
                                <span class="material-symbols-outlined text-[#16A34A] text-[18px]" style="font-variation-settings: 'FILL' 1;">check_circle</span>
                            </div>
                        </a>
                        <?php elseif ($sessCat === 'posttest' && !empty($course['quiz']['has_quiz'])): ?>
                        <?php
                        $ptId = (int) ($course['quiz']['quiz_id'] ?? 0);
                        $ptEval = $evalByQuizId[$ptId] ?? $postTestEval;
                        $ptReleased = !empty($ptEval['score_released']);
                        $ptScoreText = $ptReleased
                            ? ('Skor: ' . number_format((float) ($ptEval['score'] ?? 0), 2, ',', '.') . ' / 100')
                            : (!empty($ptEval['has_attempt']) ? 'Sudah dikerjakan · Menunggu penilaian' : 'Belum dikerjakan');
                        ?>
                        <a href="?route=/student/quiz&amp;id=<?= e($coursePublicId) ?>&amp;type=quiz<?= $ptId > 0 ? '&amp;quiz_id=' . $ptId : '' ?>" class="fd-list-row group">
                            <div class="fd-list-thumb <?= $ptReleased ? 'bg-[#DCFCE7] text-[#16A34A]' : 'bg-[#FEF3C7] text-[#D97706]' ?> shrink-0">
                                <span class="material-symbols-outlined text-[18px]" style="font-variation-settings: 'FILL' 1;">quiz</span>
                            </div>
                            <div class="flex-1 min-w-0">
                                <p class="text-[14px] font-semibold text-[#171717] truncate group-hover:text-[#DC2626] transition-colors">
                                    <?= e((string) ($course['quiz']['title'] ?? 'Post Test Course')) ?>
                                </p>
                                <p class="text-[12px] text-[#737373] mt-0.5">
                                    <span class="fd-mono"><?= (int) ($course['quiz']['question_count'] ?? 0) ?> Soal</span> · <?= e($ptScoreText) ?>
                                </p>
                            </div>
                            <div class="flex items-center gap-[8px] shrink-0">
                                <span class="fd-chip fd-chip-neutral text-[11px]">Lihat Detail</span>
                                <span class="material-symbols-outlined text-[#16A34A] text-[18px]" style="font-variation-settings: 'FILL' 1;">check_circle</span>
                            </div>
                        </a>
                        <?php elseif (empty($sessionMaterials)): ?>
                        <div class="p-[14px] text-[12px] text-[#737373]">Tidak ada konten materi pada sesi ini.</div>
                        <?php endif; ?>
                    </div>
                </div>
                <?php endforeach; ?>
                <?php else: ?>
                <div class="fd-card rounded-[12px] bg-white p-[32px] text-center text-[#737373] shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
                    <span class="material-symbols-outlined mb-2 text-4xl opacity-45">menu_book</span>
                    <p class="fd-body">Materi course belum tersedia.</p>
                </div>
                <?php endif; ?>
            </div>
        </div>

        <?php elseif ($tab === 'quiz'): ?>
        <!-- Content Area: Quiz (Read Only, Completed) -->
        <?php $tabEvalScores = $courseEvalScores; ?>
        <div class="p-[18px] sm:p-[24px] flex flex-col gap-[12px] mt-[6px] animate-fade-in-up">
            <?php if (!empty($tabEvalScores)): ?>
            <div class="fd-list rounded-[12px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)] overflow-hidden w-full divide-y divide-[#F1F5F9]">
                <?php foreach ($tabEvalScores as $ev): ?>
                <?php
                $evReleased = !empty($ev['score_released']);
                $evPassed = $evReleased && (float) ($ev['score'] ?? 0) >= (float) ($ev['passing_score'] ?? 75);
                $evBadgeBg = $ev['eval_type'] === 'Pretest' ? 'bg-[#FEF3C7] text-[#92400E]' : ($ev['eval_type'] === 'Quiz Modul' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'bg-[#FEE2E2] text-[#B91C1C]');
                ?>
                <a href="?route=/student/quiz&amp;id=<?= e($coursePublicId) ?>&amp;type=quiz&amp;quiz_id=<?= (int) $ev['quiz_id'] ?>" class="fd-list-row w-full text-left group">
                    <div class="fd-list-thumb <?= $evReleased ? ($evPassed ? 'bg-[#DCFCE7] text-[#16A34A]' : 'bg-[#FEE2E2] text-[#DC2626]') : 'bg-[#FEF3C7] text-[#D97706]' ?>">
                        <span class="material-symbols-outlined text-[20px]" style="font-variation-settings: 'FILL' 1;">quiz</span>
                    </div>
                    <div class="flex-1 min-w-0">
                        <div class="flex flex-wrap items-center gap-[6px] mb-[2px]">
                            <span class="inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold <?= $evBadgeBg ?>"><?= e($ev['eval_type']) ?></span>
                            <h3 class="fd-h4 text-[#171717]"><?= e($ev['quiz_title']) ?></h3>
                        </div>
                        <p class="fd-body text-[#525252]">
                            <span class="fd-mono"><?= (int) $ev['question_count'] ?></span> Pertanyaan ·
                            <?php if ($evReleased): ?>
                            Skor: <strong class="fd-mono text-[#171717]"><?= e(number_format((float) $ev['score'], 2, ',', '.')) ?></strong> / 100
                            <?php elseif (!empty($ev['has_attempt'])): ?>
                            <span class="font-semibold text-[#92400E]">Menunggu Penilaian Teacher / Admin</span>
                            <?php else: ?>
                            <span>Belum dikerjakan</span>
                            <?php endif; ?>
                        </p>
                    </div>
                    <div class="shrink-0 flex items-center gap-[8px]">
                        <span class="fd-btn fd-btn-secondary fd-btn-sm rounded-full">Lihat Detail</span>
                    </div>
                </a>
                <?php endforeach; ?>
            </div>
            <?php elseif (!empty($course['quiz'])): ?>

            <?php $quiz = $course['quiz']; ?>
            <div class="fd-list rounded-[12px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)] overflow-hidden w-full">
                <a href="?route=/student/quiz&id=<?= e($coursePublicId) ?>&type=quiz" class="fd-list-row w-full text-left group">
                    <div class="fd-list-thumb bg-[#DCFCE7] text-[#16A34A]">
                        <span class="material-symbols-outlined text-[20px]" style="font-variation-settings: 'FILL' 1;">quiz</span>
                    </div>
                    <div class="flex-1 min-w-0">
                        <h3 class="fd-h4 text-[#171717] mb-[2px]">Post Test Course</h3>
                        <p class="fd-body text-[#525252]">
                            <span class="fd-mono"><?= count($quiz['questions'] ?? []) ?></span> Pertanyaan · Skor Post Test: <strong class="fd-mono text-[#171717]"><?= e((string) ($quiz['score'] ?? ($course['quiz_score'] ?? '100'))) ?></strong>
                        </p>
                    </div>
                    <div class="shrink-0 flex items-center gap-[8px]">
                        <span class="fd-btn fd-btn-secondary fd-btn-sm rounded-full">Lihat Hasil</span>
                        <span class="material-symbols-outlined text-[#16A34A] text-[20px]" style="font-variation-settings: 'FILL' 1;">check_circle</span>
                    </div>
                </a>
            </div>

            <?php else: ?>
            <div class="fd-card rounded-[12px] bg-white p-[32px] text-center text-[#737373] shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
                <span class="material-symbols-outlined text-4xl mb-2 opacity-45">quiz</span>
                <p class="fd-body">Tidak ada quiz untuk course ini.</p>
            </div>
            <?php endif; ?>
        </div>

        <?php elseif ($tab === 'forum'): ?>
        <?php
        $forumsMateri = $course['forums']['materi'] ?? [];
        $forumQuiz = $course['forums']['quiz'] ?? ['threads' => []];
        $totalForumsMateri = 0;
        foreach ($forumsMateri as $f) {
            $totalForumsMateri += count($f['threads']);
        }
        $totalForumsQuiz = count($forumQuiz['threads']);
        $totalForums = $totalForumsMateri + $totalForumsQuiz;
        ?>
        <!-- Content Area: Forum (Read Only) -->
        <div class="p-[18px] sm:p-[24px] space-y-[18px] mt-[6px] animate-fade-in-up pb-8">
            <div class="flex items-center justify-between">
                <h2 class="fd-h2 text-[#171717]">Forum Diskusi</h2>
                <span class="fd-chip fd-chip-neutral text-[12px]"><span class="fd-mono mr-1"><?= $totalForums ?></span> Topik Tersedia</span>
            </div>

            <!-- Banner Read-Only -->
            <div class="fd-card bg-[#DBEAFE] text-[#1E40AF] rounded-[12px] p-[16px] flex items-start gap-[12px] shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
                <span class="material-symbols-outlined mt-0.5 text-[20px]">info</span>
                <p class="text-[13px] leading-[20px]">Course ini telah diselesaikan. Tab Forum kini bersifat <strong>Read-Only</strong>. Anda tetap dapat membaca riwayat diskusi yang ada.</p>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-[18px]">
                <?php if (!empty($course['sessions'])): ?>
                <?php foreach ($course['sessions'] as $session):
                    $sessId = $session['id'];
                    $forumData = $forumsMateri[$sessId] ?? ['threads' => []];
                    $threadCount = count($forumData['threads']);
                ?>
                <a href="?route=/student/forum/category&course_id=<?= urlencode($coursePublicId) ?>&category_type=materi&session_id=<?= urlencode(publicSessionId($sessId)) ?>&is_riwayat=true" class="fd-card fd-card-interactive block bg-white rounded-[12px] p-[18px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] group">
                    <div class="flex items-start justify-between gap-[12px]">
                        <div class="min-w-0">
                            <h4 class="fd-h4 text-[#171717] mb-[4px] group-hover:text-[#DC2626] transition-colors flex items-center gap-[8px]">
                                <span class="material-symbols-outlined text-[#DC2626] text-[20px]">auto_stories</span>
                                <span class="truncate">Forum <?= e($session['title']) ?></span>
                            </h4>
                            <p class="fd-body text-[#525252] mb-[12px] line-clamp-2">Diskusi materi dan tugas terkait sesi ini.</p>
                            <span class="fd-chip fd-chip-neutral text-[11px]"><span class="fd-mono mr-1"><?= $threadCount ?></span> Diskusi</span>
                        </div>
                        <div class="shrink-0 w-10 h-10 rounded-full bg-[#FEF2F2] text-[#DC2626] group-hover:bg-[#DC2626] group-hover:text-white flex items-center justify-center transition-colors">
                            <span class="material-symbols-outlined text-[20px]">arrow_forward</span>
                        </div>
                    </div>
                </a>
                <?php endforeach; ?>
                <?php endif; ?>

                <!-- Quiz Forum -->
                <?php
                $qThreads = $forumQuiz['threads'] ?? [];
                $qThreadCount = count($qThreads);
                ?>
                <a href="?route=/student/forum/category&course_id=<?= urlencode($coursePublicId) ?>&category_type=quiz&is_riwayat=true" class="fd-card fd-card-interactive block bg-white rounded-[12px] p-[18px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] group">
                    <div class="flex items-start justify-between gap-[12px]">
                        <div class="min-w-0">
                            <h4 class="fd-h4 text-[#171717] mb-[4px] group-hover:text-[#DC2626] transition-colors flex items-center gap-[8px]">
                                <span class="material-symbols-outlined text-[#DC2626] text-[20px]">quiz</span>
                                <span>Forum Quiz</span>
                            </h4>
                            <p class="fd-body text-[#525252] mb-[12px] line-clamp-2">Pembahasan dan pertanyaan seputar quiz course.</p>
                            <span class="fd-chip fd-chip-neutral text-[11px]"><span class="fd-mono mr-1"><?= $qThreadCount ?></span> Diskusi</span>
                        </div>
                        <div class="shrink-0 w-10 h-10 rounded-full bg-[#FEF2F2] text-[#DC2626] group-hover:bg-[#DC2626] group-hover:text-white flex items-center justify-center transition-colors">
                            <span class="material-symbols-outlined text-[20px]">arrow_forward</span>
                        </div>
                    </div>
                </a>
            </div>
        </div>

        <?php elseif ($tab === 'riwayat'): ?>
        <!-- Content Area: Riwayat (FoodDash Borderless Cards) -->
        <div class="p-[18px] sm:p-[24px] flex flex-col gap-[18px] mt-[6px] pb-8 animate-fade-in-up">
            <div>
                <h2 class="fd-h2 text-[#171717]">Riwayat Aktivitas &amp; Evaluasi</h2>
                <p class="fd-body text-[#525252]">Log komprehensif perjalanan pembelajaran Anda di course ini.</p>
            </div>

            <?php
            $activities = [];

            if (!empty($course['opened_at'])) {
                $tsOpen = $toLocalTimestamp((string) $course['opened_at']);
                if ($tsOpen !== null) {
                    $activities[] = [
                        'title' => 'Membuka Course Pertama Kali',
                        'desc' => (string) ($course['title'] ?? ''),
                        'ts' => $tsOpen,
                        'date_label' => $formatLocalDateTime((string) $course['opened_at']),
                        'dot_class' => 'bg-[#2563EB]',
                    ];
                }
            }

            if (!empty($course['sessions'])) {
                foreach ($course['sessions'] as $session) {
                    if (!empty($session['materials'])) {
                        foreach ($session['materials'] as $mat) {
                            if (($mat['status'] ?? '') === 'selesai') {
                                $rawMatTime = $mat['completed_at'] ?? ($mat['opened_at'] ?? null);
                                $tsMat = $toLocalTimestamp($rawMatTime);
                                $activities[] = [
                                    'title' => 'Menyelesaikan Materi: ' . $mat['title'],
                                    'desc' => (string) ($session['title'] ?? ''),
                                    'ts' => $tsMat ?? 0,
                                    'date_label' => $formatLocalDateTime($rawMatTime) ?? 'Tercatat selesai',
                                    'dot_class' => 'bg-[#16A34A]',
                                ];
                            }
                        }
                    }
                }
            }

            $attemptedEvals = [];
            foreach ($courseEvalScores as $ev) {
                if (!empty($ev['has_attempt'])) {
                    $attemptedEvals[] = $ev;
                    $tsSub = $toLocalTimestamp($ev['submitted_at'] ?? null);
                    $activities[] = [
                        'title' => 'Mengirim ' . ($ev['eval_type'] ?? 'Evaluasi') . ': ' . ($ev['quiz_title'] ?? ''),
                        'desc' => !empty($ev['score_released'])
                            ? ('Skor dipublikasikan: ' . number_format((float) ($ev['score'] ?? 0), 2, ',', '.') . ' / 100')
                            : 'Menunggu penilaian Teacher / Admin',
                        'ts' => $tsSub ?? 0,
                        'date_label' => $formatLocalDateTime($ev['submitted_at'] ?? null) ?? 'Tercatat dikirim',
                        'dot_class' => 'bg-[#DC2626]',
                    ];
                    if (!empty($ev['score_released']) && !empty($ev['released_at'])) {
                        $tsRel = $toLocalTimestamp((string) $ev['released_at']);
                        $activities[] = [
                            'title' => 'Nilai Dipublikasikan (' . ($ev['eval_type'] ?? 'Evaluasi') . ')',
                            'desc' => ($ev['quiz_title'] ?? '') . ' · Skor ' . number_format((float) ($ev['score'] ?? 0), 2, ',', '.') . ' / 100',
                            'ts' => $tsRel ?? 0,
                            'date_label' => $formatLocalDateTime((string) $ev['released_at']) ?? '-',
                            'dot_class' => 'bg-[#7C3AED]',
                        ];
                    }
                }
            }

            if (!empty($rawCompletedAt)) {
                $tsDone = $toLocalTimestamp((string) $rawCompletedAt);
                if ($tsDone !== null) {
                    $activities[] = [
                        'title' => 'Menyelesaikan Seluruh Course (100%)',
                        'desc' => (string) ($course['title'] ?? ''),
                        'ts' => $tsDone,
                        'date_label' => $formatLocalDateTime((string) $rawCompletedAt) ?? '-',
                        'dot_class' => 'bg-[#16A34A]',
                    ];
                }
            }

            usort($activities, static function ($a, $b) {
                return ($b['ts'] ?? 0) <=> ($a['ts'] ?? 0);
            });
            ?>

            <!-- 1. Aktivitas Student -->
            <section class="fd-card rounded-[12px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)] overflow-hidden">
                <button type="button" onclick="toggleAccordion('rd-riwayat-aktivitas')" class="w-full flex items-center justify-between p-[18px] text-left hover:bg-[#FAFAFA] transition-colors duration-200 gap-[12px]">
                    <div class="flex flex-wrap items-center gap-[10px] min-w-0">
                        <span class="inline-flex shrink-0 items-center justify-center text-[#2563EB]">
                            <span class="material-symbols-outlined text-[24px]" style="font-variation-settings: 'FILL' 1;">timeline</span>
                        </span>
                        <span class="fd-h3 text-[#171717]">1. Aktivitas</span>
                        <span class="fd-chip fd-chip-neutral text-[11px]"><?= count($activities) ?> aktivitas</span>
                    </div>
                    <span class="material-symbols-outlined text-[#737373] transition-transform duration-300 shrink-0" id="rd-riwayat-aktivitas-chevron">expand_more</span>
                </button>
                <div id="rd-riwayat-aktivitas" class="accordion-body">
                    <div class="px-[18px] pb-[18px] border-t border-[#F5F5F5] pt-[18px]">
                        <?php if (empty($activities)): ?>
                        <div class="text-center py-6 text-[#737373]">
                            <span class="material-symbols-outlined text-4xl mb-2 opacity-50">history</span>
                            <p class="fd-body">Belum ada aktivitas yang tercatat.</p>
                        </div>
                        <?php else: ?>
                        <div class="relative pl-6" id="rd-riwayat-aktivitas-list">
                            <div class="absolute left-[11px] top-4 bottom-4 w-[2px] bg-[#E5E5E5]"></div>
                            <?php foreach ($activities as $idx => $act): ?>
                            <div class="relative mb-5 last:mb-0 riwayat-item <?= $idx >= 5 ? 'riwayat-hidden' : '' ?>" <?= $idx >= 5 ? 'style="display:none;"' : '' ?>>
                                <div class="absolute -left-6 top-1.5 w-[10px] h-[10px] rounded-full <?= e($act['dot_class'] ?? 'bg-[#DC2626]') ?> ring-4 ring-white"></div>
                                <div class="ml-4 flex flex-col">
                                    <p class="text-[14px] font-semibold text-[#171717] leading-tight"><?= e($act['title']) ?></p>
                                    <p class="text-[13px] text-[#525252] mt-0.5"><?= e($act['desc']) ?></p>
                                    <span class="fd-mono text-[11px] text-[#737373] flex items-center gap-1 mt-1">
                                        <span class="material-symbols-outlined text-[13px]">schedule</span>
                                        <?= e((string) ($act['date_label'] ?? '-')) ?>
                                    </span>
                                </div>
                            </div>
                            <?php endforeach; ?>
                        </div>
                        <?php if (count($activities) > 5): ?>
                        <button type="button" onclick="toggleShowAll('rd-riwayat-aktivitas-list', this)" class="fd-btn fd-btn-secondary fd-btn-md mt-[18px] w-full rounded-full">
                            <span class="material-symbols-outlined text-[18px]">unfold_more</span>
                            <span class="btn-text">Tampilkan Semua (<?= count($activities) - 5 ?> lainnya)</span>
                        </button>
                        <?php endif; ?>
                        <?php endif; ?>
                    </div>
                </div>
            </section>

            <!-- 2. Riwayat Evaluasi (Pretest, Quiz Modul & Post Test) -->
            <section class="fd-card rounded-[12px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)] overflow-hidden">
                <button type="button" onclick="toggleAccordion('rd-riwayat-qa')" class="w-full flex items-center justify-between p-[18px] text-left hover:bg-[#FAFAFA] transition-colors duration-200 gap-[12px]">
                    <div class="flex flex-wrap items-center gap-[10px] min-w-0">
                        <span class="inline-flex shrink-0 items-center justify-center text-[#DC2626]">
                            <span class="material-symbols-outlined text-[24px]" style="font-variation-settings: 'FILL' 1;">military_tech</span>
                        </span>
                        <span class="fd-h3 text-[#171717]">2. Evaluasi (Pretest, Quiz Modul &amp; Post Test)</span>
                        <span class="fd-chip fd-chip-neutral text-[11px]"><?= count($attemptedEvals) ?> dikerjakan</span>
                    </div>
                    <span class="material-symbols-outlined text-[#737373] transition-transform duration-300 shrink-0" id="rd-riwayat-qa-chevron">expand_more</span>
                </button>
                <div id="rd-riwayat-qa" class="accordion-body">
                    <div class="px-[18px] pb-[18px] border-t border-[#F5F5F5] pt-[18px]">
                        <?php if (empty($attemptedEvals)): ?>
                        <p class="text-[13px] text-[#737373] py-2">Belum ada evaluasi yang dikerjakan pada course ini.</p>
                        <?php else: ?>
                        <div class="flex flex-col gap-[10px]">
                            <?php foreach ($attemptedEvals as $ev): ?>
                            <?php
                            $evReleased = !empty($ev['score_released']);
                            $evVal = (float) ($ev['score'] ?? 0);
                            $evPassed = $evReleased && $evVal >= (float) ($ev['passing_score'] ?? 75);
                            $evBadgeBg = $ev['eval_type'] === 'Pretest' ? 'bg-[#FEF3C7] text-[#92400E]' : ($ev['eval_type'] === 'Quiz Modul' ? 'bg-[#DBEAFE] text-[#1D4ED8]' : 'bg-[#FEE2E2] text-[#B91C1C]');
                            $evSubLabel = $formatLocalDateTime($ev['submitted_at'] ?? null) ?? '-';
                            ?>
                            <a href="?route=/student/quiz&amp;id=<?= urlencode($coursePublicId) ?>&amp;type=quiz&amp;quiz_id=<?= (int) $ev['quiz_id'] ?>" class="bg-[#FAFAFA] hover:bg-white rounded-[10px] p-[14px] flex flex-wrap justify-between items-center gap-[10px] border border-[#F1F5F9] hover:shadow-[0_2px_8px_rgba(0,0,0,0.08)] transition-all group">
                                <div class="flex items-center gap-[10px] min-w-0">
                                    <span class="flex shrink-0 items-center justify-center <?= $evReleased ? ($evPassed ? 'text-[#16A34A]' : 'text-[#DC2626]') : 'text-[#D97706]' ?>">
                                        <span class="material-symbols-outlined text-[20px]">quiz</span>
                                    </span>
                                    <div class="min-w-0">
                                        <div class="flex flex-wrap items-center gap-[6px]">
                                            <span class="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold <?= $evBadgeBg ?>"><?= e($ev['eval_type']) ?></span>
                                            <p class="text-[13px] font-semibold text-[#171717] group-hover:text-[#DC2626] transition-colors truncate"><?= e($ev['quiz_title']) ?></p>
                                        </div>
                                        <p class="fd-mono text-[#737373] text-[11px] mt-0.5">Dikirim: <?= e($evSubLabel) ?> · KKM <?= e((string) $ev['passing_score']) ?></p>
                                    </div>
                                </div>
                                <div class="text-right flex items-center gap-[8px] shrink-0">
                                    <?php if ($evReleased): ?>
                                    <span class="fd-chip <?= $evPassed ? 'fd-chip-success' : 'fd-chip-error' ?> text-[10px]"><?= $evPassed ? 'Lulus' : 'Belum KKM' ?></span>
                                    <span class="fd-mono text-[16px] font-bold <?= $evPassed ? 'text-[#16A34A]' : 'text-[#DC2626]' ?>"><?= e(number_format($evVal, 2, ',', '.')) ?></span>
                                    <?php else: ?>
                                    <span class="inline-block rounded-full bg-[#FEF3C7] text-[#92400E] px-2.5 py-0.5 text-[11px] font-bold">Menunggu Penilaian</span>
                                    <?php endif; ?>
                                    <span class="material-symbols-outlined text-[#A3A3A3] text-[16px] group-hover:text-[#DC2626]">chevron_right</span>
                                </div>
                            </a>
                            <?php endforeach; ?>
                        </div>
                        <?php endif; ?>
                    </div>
                </div>
            </section>
        </div>
        <?php endif; ?>
        </div>
    </main>

    <!-- BottomNavBar -->
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php'; ?>

    <script>
        document.addEventListener('DOMContentLoaded', () => {
            const search = document.getElementById('historySessionSearch');
            const sessions = Array.from(document.querySelectorAll('.history-session-card'));
            const pageSize = document.getElementById('pageSizeSelect');
            const pagination = document.getElementById('paginationContainer');
            let page = 1;
            const renderSessions = () => {
                const query = (search?.value || '').trim().toLocaleLowerCase('id');
                const matching = sessions.filter(session => session.textContent.toLocaleLowerCase('id').includes(query));
                const size = Number(pageSize?.value) || 15;
                const pages = Math.max(1, Math.ceil(matching.length / size));
                page = Math.min(Math.max(page, 1), pages);
                sessions.forEach(session => { session.hidden = true; });
                matching.slice((page - 1) * size, page * size).forEach(session => { session.hidden = false; });
                if (pagination) {
                    pagination.classList.toggle('hidden', matching.length <= size);
                    document.getElementById('pageIndicator').textContent = `Halaman ${page} dari ${pages}`;
                    document.getElementById('prevPageBtn').disabled = page === 1;
                    document.getElementById('nextPageBtn').disabled = page === pages;
                }
            };
            search?.addEventListener('input', () => { page = 1; renderSessions(); });
            pageSize?.addEventListener('change', () => { page = 1; renderSessions(); });
            document.getElementById('prevPageBtn')?.addEventListener('click', () => { page--; renderSessions(); });
            document.getElementById('nextPageBtn')?.addEventListener('click', () => { page++; renderSessions(); });
            renderSessions();
        });

        window.addEventListener('beforeunload', () => {
            sessionStorage.setItem('riwayatDetailScrollPos', window.scrollY);
        });

        window.addEventListener('load', () => {
            const scrollPos = sessionStorage.getItem('riwayatDetailScrollPos');
            if (scrollPos !== null) {
                window.scrollTo(0, parseInt(scrollPos));
                sessionStorage.removeItem('riwayatDetailScrollPos');
            }
        });
        function toggleAccordion(elementOrId) {
            if (typeof elementOrId === 'string') {
                const body = document.getElementById(elementOrId);
                const chevron = document.getElementById(elementOrId + '-chevron');
                if (!body || !chevron) return;

                if (body.style.display === 'none') {
                    body.style.display = 'block';
                    chevron.style.transform = 'rotate(0deg)';
                } else {
                    body.style.display = 'none';
                    chevron.style.transform = 'rotate(-90deg)';
                }
            } else {
                const header = elementOrId;
                const body = header.nextElementSibling;
                const chevron = header.querySelector('.material-symbols-outlined:last-child');

                if (body && chevron) {
                    if (body.style.display === 'none') {
                        body.style.display = 'block';
                        chevron.style.transform = 'rotate(180deg)';
                    } else {
                        body.style.display = 'none';
                        chevron.style.transform = 'rotate(0deg)';
                    }
                }
            }
        }

        function toggleShowAll(listId, btn) {
            const list = document.getElementById(listId);
            if (!list) return;
            const hiddenItems = list.querySelectorAll('.riwayat-hidden');
            const btnText = btn.querySelector('.btn-text');
            const icon = btn.querySelector('.material-symbols-outlined');
            const isExpanded = btn.dataset.expanded === 'true';

            hiddenItems.forEach(function(item) {
                item.style.display = isExpanded ? 'none' : '';
            });

            if (isExpanded) {
                btn.dataset.expanded = 'false';
                btnText.textContent = btnText.dataset.originalText || 'Tampilkan Semua';
                if (icon) icon.textContent = 'unfold_more';
            } else {
                if (!btnText.dataset.originalText) {
                    btnText.dataset.originalText = btnText.textContent;
                }
                btn.dataset.expanded = 'true';
                btnText.textContent = 'Sembunyikan';
                if (icon) icon.textContent = 'unfold_less';
            }
        }
    </script>

    <!-- SweetAlert2 & DLS Helpers (loaded with defer for optimal performance) -->
    <script src="assets/js/DX_LMS_M_SweetAlert2.min.js" defer></script>
    <script src="assets/js/DX_LMS_M_Helpers.js" defer></script>

</body>

</html>
