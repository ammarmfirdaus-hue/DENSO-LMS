<?php
/**
 * @var mixed $course
 * @var mixed $stats
 * @var string $base_path
 */
require_once APP_ROOT . '/includes/StudentApi.php';
$tab = $tab ?? ($_GET['tab'] ?? 'materi');
$courseId = $course['id'] ?? '';
$coursePublicId = $course['public_id'] ?? publicCourseId($courseId);
$courseProgress = max(0, min(100, (int) ($course['progress'] ?? 100)));
$courseSessions = is_array($course['sessions'] ?? null) ? $course['sessions'] : [];
$courseThumb = trim((string) ($course['thumbnail'] ?? ($course['thumbnail_path'] ?? '')));
$isPilihan = strcasecmp(trim((string) ($course['category'] ?? '')), 'Pilihan') === 0;
$totalSessionsCount = count($courseSessions);
$totalMaterialsCount = 0;
foreach ($courseSessions as $_sCountTmp) {
    $totalMaterialsCount += count(is_array($_sCountTmp['materials'] ?? null) ? $_sCountTmp['materials'] : []);
}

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
    foreach ($courseSessions as $sTmp) {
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
    $heroStatusSubtitle = 'Course Tuntas · Menunggu Publikasi';
} elseif ($hasPrimaryScore && $isPrimaryPassed) {
    $heroStatusSubtitle = 'Course Tuntas · Lulus Evaluasi';
} elseif ($hasPrimaryScore && !$isPrimaryPassed) {
    $heroStatusSubtitle = 'Course Tuntas · Belum KKM';
} else {
    $heroStatusSubtitle = 'Course Tuntas';
}
?>
<!DOCTYPE html>
<html lang="id">

<head>
    <?php
    $active_tab = 'riwayat';
    $page_title = e((string) ($course['title'] ?? 'Detail Riwayat')) . ' | DENSO Learning';
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php';
    ?>
</head>

<body class="dls-app-shell dls-course-detail-page antialiased min-h-screen">
    <?php
    $header_title = 'Detail Riwayat';
    $show_back = true;
    $back_url = '?route=/student/riwayat';
    $notif_count = (int) ($stats['unread_notifs'] ?? 0);
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php';
    ?>

    <main class="dls-main">
        <!-- Breadcrumb -->
        <nav aria-label="Breadcrumb" class="flex items-center gap-1.5 text-xs text-[#666d75] dark:text-[#8f8f8f] min-w-0">
            <a href="?route=/student/riwayat" class="shrink-0 hover:text-[#d71920]">Riwayat &amp; Sertifikat</a>
            <span class="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">chevron_right</span>
            <span class="truncate font-medium text-[#25292e] dark:text-[#ededed]"><?= e((string) ($course['title'] ?? 'Detail Riwayat')) ?></span>
        </nav>

        <!-- Consistent 2-Column Layout (Matches Detail Course) -->
        <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_310px] gap-5 items-start">

            <!-- LEFT MAIN COLUMN -->
            <div class="min-w-0 flex flex-col gap-5">

                <!-- Shared Course Hero Card (Single Source of Truth) -->
                <?php
                $heroCourse = $course;
                $heroIsCompleted = true;
                $heroBadgeText = $completionDate ? ('Selesai ' . $completionDate) : 'Selesai';
                $heroMetaItems = [
                    ['icon' => 'view_module', 'html' => '<strong class="font-semibold text-white tabular-nums">' . $totalSessionsCount . '</strong> sesi'],
                    ['icon' => 'menu_book', 'html' => '<strong class="font-semibold text-white tabular-nums">' . $totalMaterialsCount . '</strong> materi selesai'],
                    ['icon' => 'verified', 'html' => e($heroStatusSubtitle)],
                ];
                include APP_ROOT . '/includes/components/DX_LMS_M_Course_Hero.php';
                ?>

                <!-- Clean Flat Underline Tab Bar -->
                <div class="border-b border-[#e2dfda] dark:border-[#2e2e2e] overflow-x-auto hide-scrollbar">
                    <nav class="flex items-center gap-1 min-w-max" aria-label="Tab detail riwayat">
                        <?php
                        $tabsList = [
                            'materi' => ['label' => 'Materi', 'icon' => 'menu_book'],
                            'quiz' => ['label' => 'Quiz', 'icon' => 'quiz'],
                            'forum' => ['label' => 'Forum', 'icon' => 'forum'],
                            'riwayat' => ['label' => 'Riwayat', 'icon' => 'history'],
                            'capaian' => ['label' => 'Capaian', 'icon' => 'workspace_premium'],
                        ];
                        foreach ($tabsList as $tabKey => $tMeta):
                            $isAct = $tab === $tabKey;
                        ?>
                        <a href="?route=/student/riwayat/detail&amp;id=<?= e($coursePublicId) ?>&amp;tab=<?= e($tabKey) ?>"
                           class="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition whitespace-nowrap <?= $isAct ? 'border-[#d71920] text-[#d71920] dark:text-[#ff5f63]' : 'border-transparent text-[#666d75] dark:text-[#8f8f8f] hover:text-[#25292e] dark:hover:text-[#ededed]' ?>">
                            <span class="material-symbols-outlined text-[18px]" aria-hidden="true"><?= $tMeta['icon'] ?></span>
                            <span><?= e($tMeta['label']) ?></span>
                        </a>
                        <?php endforeach; ?>
                    </nav>
                </div>

                <!-- Tab Content Container -->
                <div data-dls-content-target class="space-y-4">
                    <?php if ($tab === 'materi'): ?>
                        <?php include __DIR__ . '/partials/DX_LMS_T_Riwayat_Materi.php'; ?>
                    <?php elseif ($tab === 'quiz'): ?>
                        <?php if (!empty($courseEvalScores)): ?>
                        <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e] overflow-hidden">
                            <?php foreach ($courseEvalScores as $ev):
                                $evReleased = !empty($ev['score_released']);
                                $evPassed = $evReleased && (float) ($ev['score'] ?? 0) >= (float) ($ev['passing_score'] ?? 75);
                                $evBadgeCls = $ev['eval_type'] === 'Pretest'
                                    ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                                    : ($ev['eval_type'] === 'Quiz Modul'
                                        ? 'bg-[#e8eef5] text-[#173e67] dark:bg-blue-950/40 dark:text-blue-300'
                                        : 'bg-[#fff1f2] text-[#d71920] dark:bg-red-950/40 dark:text-[#ff5f63]');
                            ?>
                            <a href="?route=/student/quiz&amp;id=<?= e($coursePublicId) ?>&amp;type=quiz&amp;quiz_id=<?= (int) $ev['quiz_id'] ?>"
                               class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                                <div class="flex items-start gap-3 min-w-0">
                                    <span class="material-symbols-outlined shrink-0 mt-0.5 text-[22px] <?= $evReleased ? ($evPassed ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#d71920] dark:text-[#ff5f63]') : 'text-amber-600 dark:text-amber-400' ?>" aria-hidden="true">quiz</span>
                                    <div class="min-w-0">
                                        <div class="flex flex-wrap items-center gap-2 mb-0.5">
                                            <span class="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide <?= $evBadgeCls ?>"><?= e($ev['eval_type']) ?></span>
                                            <h3 class="text-sm font-bold text-[#25292e] dark:text-[#ededed]"><?= e($ev['quiz_title']) ?></h3>
                                        </div>
                                        <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">
                                            <?= (int) $ev['question_count'] ?> Soal &middot; KKM <?= e((string) $ev['passing_score']) ?>
                                            <?php if ($evReleased): ?>
                                            &middot; Skor: <strong class="text-[#25292e] dark:text-[#ededed]"><?= e(number_format((float) $ev['score'], 2, ',', '.')) ?></strong> / 100
                                            <?php elseif (!empty($ev['has_attempt'])): ?>
                                            &middot; <span class="font-semibold text-amber-700 dark:text-amber-400">Menunggu Koreksi &amp; Publikasi</span>
                                            <?php else: ?>
                                            &middot; Belum dikerjakan
                                            <?php endif; ?>
                                        </p>
                                    </div>
                                </div>
                                <span class="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#d71920] dark:text-[#ff5f63]">
                                    <span>Lihat Detail</span>
                                    <span class="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_forward</span>
                                </span>
                            </a>
                            <?php endforeach; ?>
                        </div>
                        <?php else: ?>
                        <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-10 text-center">
                            <p class="text-sm text-[#666d75] dark:text-[#8f8f8f]">Tidak ada quiz untuk course ini.</p>
                        </div>
                        <?php endif; ?>

                    <?php elseif ($tab === 'forum'):
                        $forumsMateri = $course['forums']['materi'] ?? [];
                        $forumQuiz = $course['forums']['quiz'] ?? ['threads' => []];
                    ?>
                        <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#202020] px-4 py-3 flex items-start gap-2.5 text-xs text-[#666d75] dark:text-[#b8b8b8]">
                            <span class="material-symbols-outlined text-[18px] text-[#2c5282] dark:text-[#5b8fd9] shrink-0" aria-hidden="true">info</span>
                            <span>Course ini telah diselesaikan. Forum bersifat <strong>Read-Only</strong> — Anda tetap dapat membaca riwayat diskusi.</span>
                        </div>

                        <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                            <?php foreach ($courseSessions as $session):
                                $sessId = $session['id'];
                                $threadCount = count($forumsMateri[$sessId]['threads'] ?? []);
                            ?>
                            <a href="?route=/student/forum/category&amp;course_id=<?= urlencode($coursePublicId) ?>&amp;category_type=materi&amp;session_id=<?= urlencode(publicSessionId($sessId)) ?>&amp;is_riwayat=true"
                               class="group flex items-start justify-between gap-3 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4 transition hover:border-[#d71920]">
                                <div class="min-w-0">
                                    <h4 class="text-sm font-bold text-[#25292e] dark:text-[#ededed] group-hover:text-[#d71920] dark:group-hover:text-[#ff5f63] truncate">
                                        Forum <?= e((string) $session['title']) ?>
                                    </h4>
                                    <p class="mt-1 text-xs text-[#666d75] dark:text-[#8f8f8f]"><?= $threadCount ?> diskusi tersimpan</p>
                                </div>
                                <span class="material-symbols-outlined shrink-0 text-[18px] text-[#8f8f8f] group-hover:text-[#d71920]" aria-hidden="true">arrow_forward</span>
                            </a>
                            <?php endforeach; ?>

                            <a href="?route=/student/forum/category&amp;course_id=<?= urlencode($coursePublicId) ?>&amp;category_type=quiz&amp;is_riwayat=true"
                               class="group flex items-start justify-between gap-3 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4 transition hover:border-[#d71920]">
                                <div class="min-w-0">
                                    <h4 class="text-sm font-bold text-[#25292e] dark:text-[#ededed] group-hover:text-[#d71920] dark:group-hover:text-[#ff5f63] truncate">
                                        Forum Quiz
                                    </h4>
                                    <p class="mt-1 text-xs text-[#666d75] dark:text-[#8f8f8f]"><?= count($forumQuiz['threads'] ?? []) ?> diskusi tersimpan</p>
                                </div>
                                <span class="material-symbols-outlined shrink-0 text-[18px] text-[#8f8f8f] group-hover:text-[#d71920]" aria-hidden="true">arrow_forward</span>
                            </a>
                        </div>

                    <?php elseif ($tab === 'riwayat'): ?>
                        <?php include __DIR__ . '/partials/DX_LMS_T_Riwayat_Timeline.php'; ?>
                    <?php elseif ($tab === 'capaian'): ?>
                        <?php include __DIR__ . '/partials/DX_LMS_T_Riwayat_Capaian.php'; ?>
                    <?php endif; ?>
                </div>
            </div>

            <!-- RIGHT STICKY SUMMARY RAIL (Desktop) -->
            <aside class="space-y-4 min-w-0 lg:sticky lg:top-[84px] lg:self-start">
                <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 space-y-4">
                    <div>
                        <div class="flex items-center justify-between text-xs mb-1.5">
                            <span class="font-medium text-[#666d75] dark:text-[#8f8f8f]">Status Course</span>
                            <span class="font-bold tabular-nums text-emerald-700 dark:text-emerald-400"><?= $courseProgress ?>%</span>
                        </div>
                        <div class="h-2 w-full rounded-full bg-[#f3f1ee] dark:bg-[#2e2e2e] overflow-hidden">
                            <div class="h-full rounded-full bg-emerald-700 dark:bg-emerald-400" style="width:<?= $courseProgress ?>%"></div>
                        </div>
                        <p class="mt-1.5 text-xs text-[#666d75] dark:text-[#8f8f8f]"><?= e($heroStatusSubtitle) ?></p>
                    </div>

                    <?php $hasCourseCert = !empty($courseCertificates ?? []); ?>
                    <a href="<?= $hasCourseCert ? ('?route=/student/riwayat/detail&amp;id=' . e($coursePublicId) . '&amp;tab=capaian#course-certificates') : '?route=/student/riwayat#student-certificates-section' ?>"
                       class="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-[#d71920] px-4 text-sm font-semibold text-white transition hover:bg-[#b9141b]">
                        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">workspace_premium</span>
                        <span><?= $hasCourseCert ? 'Lihat Sertifikat Course' : 'Lihat Sertifikat' ?></span>
                    </a>

                    <dl class="space-y-2.5 border-t border-[#f3f1ee] dark:border-[#2e2e2e] pt-3.5 text-xs m-0">
                        <div class="flex items-center justify-between gap-2">
                            <dt class="text-[#666d75] dark:text-[#8f8f8f]">Kategori</dt>
                            <dd class="font-semibold text-[#25292e] dark:text-[#ededed]"><?= e((string) ($course['category'] ?? 'Wajib')) ?></dd>
                        </div>
                        <div class="flex items-center justify-between gap-2">
                            <dt class="text-[#666d75] dark:text-[#8f8f8f]">Tanggal Selesai</dt>
                            <dd class="font-semibold text-[#25292e] dark:text-[#ededed] text-right"><?= $completionDate ? e($completionDate) : '—' ?></dd>
                        </div>
                        <div class="flex items-center justify-between gap-2">
                            <dt class="text-[#666d75] dark:text-[#8f8f8f]">Nilai Akhir</dt>
                            <dd class="font-semibold tabular-nums <?= $hasPrimaryScore ? ($isPrimaryPassed ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#d71920] dark:text-[#ff5f63]') : 'text-[#25292e] dark:text-[#ededed]' ?>">
                                <?= $hasPrimaryScore ? e(number_format((float) $primaryScore, 2, ',', '.')) : ($pendingGradingCount > 0 ? 'Menunggu' : '—') ?>
                            </dd>
                        </div>
                        <div class="flex items-center justify-between gap-2">
                            <dt class="text-[#666d75] dark:text-[#8f8f8f]">Jumlah Sesi</dt>
                            <dd class="font-semibold tabular-nums text-[#25292e] dark:text-[#ededed]"><?= $totalSessionsCount ?> sesi</dd>
                        </div>
                    </dl>
                </section>
            </aside>
        </div>
    </main>

    <?php
    $active_tab = 'riwayat';
    include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php';
    ?>

    <script src="<?= htmlspecialchars(($base_path ?? '') . 'assets/js/DX_LMS_M_Session_List.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Session_List.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <script src="<?= htmlspecialchars(($base_path ?? '') . 'assets/js/pages/DX_LMS_T_Student_Riwayat_Detail.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_T_Student_Riwayat_Detail.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
</body>

</html>
