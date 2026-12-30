<?php

/**
 * Detail Course — Pure Flat Tailwind Remake (Frappe Learning & Khan Academy inspired).
 */

// Tallies completed materials and picks the first actionable material/post-test CTA.
function dlsAccumulateSessionMaterialProgress(array $courseSessions, string $coursePublicId): array
{
    $totalMaterials = 0;
    $doneMaterials = 0;
    $nextUrl = '';
    $nextLabel = 'Mulai Belajar';
    foreach ($courseSessions as $sess) {
        foreach (($sess['materials'] ?? []) as $mIdx => $mat) {
            $totalMaterials++;
            $st = (string) ($mat['status'] ?? '');
            if ($st === 'selesai') {
                $doneMaterials++;
            } elseif ($nextUrl === '' && $st !== 'terkunci') {
                $nextUrl = '?route=/student/learning&id=' . urlencode($coursePublicId)
                    . '&session_id=' . rawurlencode(publicSessionId($sess['id'])) . '&material_index=' . $mIdx;
                $nextLabel = $doneMaterials > 0 ? 'Lanjutkan Materi' : 'Mulai Belajar';
            }
        }
    }
    return [$totalMaterials, $doneMaterials, $nextUrl, $nextLabel];
}

const DLS_QUIZ_ROUTE_PREFIX = '?route=/student/quiz&id=';

// Computes summary counts, quiz state, and next study CTA URL from course sessions.
function dlsResolveCourseDetailMetrics(array $course, string $coursePublicId): array
{
    $courseSessions = is_array($course['sessions'] ?? null) ? $course['sessions'] : [];
    [$totalMaterialsCount, $doneMaterialsCount, $nextActionUrl, $nextActionLabel] = dlsAccumulateSessionMaterialProgress($courseSessions, $coursePublicId);

    $quizMeta = is_array($course['quiz'] ?? null) ? $course['quiz'] : [];
    $quizStatus = (string) ($quizMeta['status'] ?? 'terkunci');
    if ($nextActionUrl === '' && $quizStatus !== 'terkunci' && $quizStatus !== 'selesai') {
        $nextActionUrl = DLS_QUIZ_ROUTE_PREFIX . urlencode($coursePublicId) . '&type=quiz';
        $nextActionLabel = 'Mulai Post Test';
    }

    return [
        'sessions' => $courseSessions,
        'total_sessions' => count($courseSessions),
        'total_materials' => $totalMaterialsCount,
        'done_materials' => $doneMaterialsCount,
        'next_action_url' => $nextActionUrl,
        'next_action_label' => $nextActionLabel,
        'quiz_meta' => $quizMeta,
        'quiz_status' => $quizStatus,
        'quiz_question_count' => (int) ($quizMeta['question_count'] ?? count($quizMeta['questions'] ?? [])),
        'progress' => max(0, min(100, (int) ($course['progress'] ?? 0))),
    ];
}

// Renders Post Test / Quiz tab panel inside Course Detail.
function dlsRenderCourseDetailQuizTab(array $course, array $metrics, string $coursePublicId): void
{
    if (empty($course['quiz'])) : ?>
                        <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-10 text-center">
                            <p class="text-sm text-[#666d75] dark:text-[#8f8f8f]">Post Test belum tersedia untuk course ini.</p>
                        </div>
        <?php
        return;
    endif;
    $quizMeta = $metrics['quiz_meta'];
    $quizStatus = $metrics['quiz_status'];
    $quizQCount = $metrics['quiz_question_count'];
    $countLabel = !empty($quizMeta['has_quiz']) ? 'Soal belum tersedia' : 'Post Test belum dibuat';
    if ($quizQCount > 0) {
        $countLabel = $quizQCount . ' pertanyaan';
    }
    $scoreSuffix = ($quizStatus === 'selesai' && ($quizMeta['score'] ?? null) !== null)
        ? ' · Nilai: ' . e((string) $quizMeta['score'])
        : '';
    ?>
                        <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div class="flex items-start gap-3 min-w-0">
                                <span class="material-symbols-outlined text-[24px] shrink-0 mt-0.5 <?= $quizStatus === 'selesai' ? 'text-emerald-600' : 'text-[#d71920] dark:text-[#ff5f63]' ?>" aria-hidden="true">quiz</span>
                                <div class="min-w-0">
                                    <h3 class="text-base font-bold text-[#25292e] dark:text-[#ededed]"><?= e((string) ($quizMeta['title'] ?? 'Post Test Course')) ?></h3>
                                    <p class="mt-1 text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">
                                        <?= $countLabel ?> &middot; KKM <?= (int) ($quizMeta['passing_score'] ?? 75) ?><?= $scoreSuffix ?>
                                    </p>
                                    <?php if ($quizStatus === 'terkunci') : ?>
                                    <p class="mt-1.5 text-xs text-[#d71920] dark:text-[#ff5f63]">Selesaikan seluruh materi (100%) untuk membuka Post Test.</p>
                                    <?php endif; ?>
                                </div>
                            </div>
                            <?php if ($quizStatus === 'selesai') : ?>
                            <span class="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                <span class="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span> Selesai
                            </span>
                            <?php elseif ($quizStatus === 'terkunci') : ?>
                            <span class="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#f3f1ee] dark:bg-[#242424] px-3 py-2 text-xs font-semibold text-[#666d75] dark:text-[#8f8f8f]">
                                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">lock</span> Terkunci
                            </span>
                            <?php else : ?>
                            <a href="?route=/student/quiz&amp;id=<?= e($coursePublicId) ?>&amp;type=quiz"
                               data-eval-start-link="true" data-eval-type="Post Test" data-max-warnings="<?= (int) ($quizMeta['max_tab_violations'] ?? 3) ?>"
                               class="shrink-0 inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#d71920] px-4 text-sm font-semibold text-white transition hover:bg-[#b9141b]">
                                Mulai Post Test
                            </a>
                            <?php endif; ?>
                        </div>
    <?php
}

// Renders completion status card and requirement checklist rows in Capaian tab.
function dlsRenderCourseDetailCapaianSummary(array $course, array $metrics): array
{
    $quizMeta = $metrics['quiz_meta'];
    $quizStatus = $metrics['quiz_status'];
    $courseProgress = $metrics['progress'];
    $passingScore = (float) ($quizMeta['passing_score'] ?? 75);
    $nilaiFa = (float) ($quizMeta['score'] ?? ($course['quiz_score'] ?? 0));
    $isFaLulus = $quizStatus === 'selesai' && $nilaiFa >= $passingScore;
    $is100 = $courseProgress === 100;
    $isCoursePassed = $isFaLulus && $is100;
    ?>
                        <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 flex items-center gap-3.5">
                            <span class="material-symbols-outlined text-[28px] shrink-0 <?= $isCoursePassed ? 'text-emerald-600' : 'text-[#666d75] dark:text-[#8f8f8f]' ?>" aria-hidden="true"><?= $isCoursePassed ? 'emoji_events' : 'pending_actions' ?></span>
                            <div>
                                <h3 class="text-base font-bold text-[#25292e] dark:text-[#ededed]"><?= $isCoursePassed ? 'Selamat! Anda Lulus.' : 'Sedang Berjalan' ?></h3>
                                <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] mt-0.5"><?= $isCoursePassed ? 'Seluruh materi dan evaluasi sudah tuntas.' : 'Selesaikan semua materi dan evaluasi untuk lulus course ini.' ?></p>
                            </div>
                        </div>

                        <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e]">
                            <div class="flex items-center gap-3 p-4">
                                <span class="material-symbols-outlined text-[20px] <?= $is100 ? 'text-emerald-600' : 'text-[#8f8f8f]' ?>" aria-hidden="true"><?= $is100 ? 'check_circle' : 'radio_button_unchecked' ?></span>
                                <div class="flex-1">
                                    <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Selesaikan Semua Materi (100%)</p>
                                    <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">Progres saat ini: <?= $courseProgress ?>%</p>
                                </div>
                            </div>
                            <div class="flex items-center gap-3 p-4">
                                <span class="material-symbols-outlined text-[20px] <?= $isFaLulus ? 'text-emerald-600' : 'text-[#8f8f8f]' ?>" aria-hidden="true"><?= $isFaLulus ? 'check_circle' : 'radio_button_unchecked' ?></span>
                                <div class="flex-1">
                                    <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Lulus Post Test (Min. Nilai <?= e((string) $passingScore) ?>)</p>
                                    <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">Nilai saat ini: <?= $nilaiFa > 0 ? e((string) $nilaiFa) : '—' ?></p>
                                </div>
                            </div>
                        </div>
    <?php
    return [$passingScore, is_array($quizMeta['history'] ?? null) ? $quizMeta['history'] : []];
}

// Formats one session-level Pretest or Quiz Modul history entry for the Capaian card.
function dlsFormatSessionQuizHistoryRow(array $sess, string $coursePublicId): ?array
{
    $sessQuiz = is_array($sess['session_quiz'] ?? null) ? $sess['session_quiz'] : [];
    $hasAttempt = !empty($sessQuiz['attempt_id']) || ($sessQuiz['status'] ?? '') === 'selesai';
    if (!$hasAttempt) {
        return null;
    }
    $isPretest = strtolower((string) ($sess['session_category'] ?? '')) === 'pretest';
    $released = !empty($sessQuiz['score_released']) && ($sessQuiz['score'] ?? null) !== null;
    $fallbackLabel = $isPretest ? 'Pretest' : 'Quiz Modul';
    return [
        'is_posttest' => false,
        'badge' => $fallbackLabel,
        'badge_cls' => $isPretest
            ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
            : 'bg-[#e8eef5] text-[#173e67] dark:bg-blue-950/40 dark:text-blue-300',
        'title' => (string) ($sessQuiz['title'] ?? ($sess['title'] ?? $fallbackLabel)),
        'date' => (string) ($sessQuiz['submitted_at'] ?? ''),
        'released' => $released,
        'score' => $released ? (float) $sessQuiz['score'] : null,
        'passed' => false,
        'href' => DLS_QUIZ_ROUTE_PREFIX . rawurlencode($coursePublicId) . '&type=quiz&quiz_id=' . (int) ($sessQuiz['quiz_id'] ?? 0),
    ];
}

// Collects attempted Pretest, Quiz Modul, and Post Test rows for the Capaian history card.
function dlsCollectCourseDetailEvalHistory(array $course, array $quizHistory, float $passingScore): array
{
    $coursePublicId = (string) ($course['public_id'] ?? publicCourseId($course['id'] ?? ''));
    $rows = [];

    foreach (($course['sessions'] ?? []) as $sess) {
        $entry = dlsFormatSessionQuizHistoryRow($sess, $coursePublicId);
        if ($entry !== null) {
            $rows[] = $entry;
        }
    }

    foreach ($quizHistory as $h) {
        $val = (float) ($h['score'] ?? ($h['nilai'] ?? 0));
        $rows[] = [
            'is_posttest' => true,
            'badge' => 'Post Test',
            'badge_cls' => 'bg-[#fff1f2] text-[#d71920] dark:bg-red-950/40 dark:text-[#ff5f63]',
            'title' => 'Percobaan ' . (string) ($h['attempt'] ?? 1),
            'date' => (string) ($h['date'] ?? ''),
            'released' => true,
            'score' => $val,
            'passed' => $val >= $passingScore,
            'href' => DLS_QUIZ_ROUTE_PREFIX . rawurlencode($coursePublicId) . '&type=quiz',
        ];
    }

    return $rows;
}

// Resolves display color class for an evaluation history score.
function dlsEvalRowScoreClass(array $row): string
{
    if (!$row['is_posttest']) {
        return 'text-[#2563eb] dark:text-blue-400';
    }
    return $row['passed'] ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#d71920] dark:text-[#ff5f63]';
}

// Renders one row inside the Capaian evaluation history list.
function dlsRenderCourseDetailEvalRow(array $row): void
{
    $scoreCls = dlsEvalRowScoreClass($row);
    ?>
                                <a href="<?= e($row['href']) ?>" class="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 transition hover:opacity-85">
                                    <div class="min-w-0">
                                        <div class="flex flex-wrap items-center gap-1.5 mb-0.5">
                                            <span class="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide <?= $row['badge_cls'] ?>"><?= e($row['badge']) ?></span>
                                            <p class="truncate text-sm font-semibold text-[#25292e] dark:text-[#ededed]"><?= e($row['title']) ?></p>
                                        </div>
                                        <?php if ($row['date'] !== '') : ?>
                                        <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= date('d M Y, H:i', strtotime($row['date'])) ?></p>
                                        <?php endif; ?>
                                    </div>
                                    <?php if ($row['released']) : ?>
                                    <span class="shrink-0 text-base font-bold tabular-nums <?= $scoreCls ?>"><?= e(number_format((float) $row['score'], 2, ',', '.')) ?></span>
                                    <?php else : ?>
                                    <span class="shrink-0 rounded bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:text-amber-300">Menunggu</span>
                                    <?php endif; ?>
                                </a>
    <?php
}

// Renders Forum & Capaian tabs inside Course Detail.
function dlsRenderCourseDetailCapaianTab(array $course, array $metrics): void
{
    [$passingScore, $quizHistory] = dlsRenderCourseDetailCapaianSummary($course, $metrics);
    $evalRows = dlsCollectCourseDetailEvalHistory($course, $quizHistory, $passingScore);
    ?>
                        <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5">
                            <h3 class="text-sm font-bold text-[#25292e] dark:text-[#ededed] mb-3">Riwayat Evaluasi (Pretest, Quiz &amp; Post Test)</h3>
                            <?php if (!empty($evalRows)) : ?>
                            <div class="divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e]">
                                <?php foreach ($evalRows as $row) {
                                    dlsRenderCourseDetailEvalRow($row);
                                } ?>
                            </div>
                            <?php else : ?>
                            <p class="text-xs text-[#666d75] dark:text-[#8f8f8f]">Belum ada riwayat Pretest, Quiz, atau Post Test untuk course ini.</p>
                            <?php endif; ?>
                        </div>
    <?php
}

// Renders the sticky progress summary sidebar rail for Course Detail.
function dlsRenderCourseDetailRightRail(array $course, array $metrics, string $postTestBadgeLabel): void
{
    $courseProgress = $metrics['progress'];
    $nextActionUrl = $metrics['next_action_url'];
    ?>
            <aside class="space-y-4 min-w-0 lg:sticky lg:top-[84px] lg:self-start">
                <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 space-y-4">
                    <div>
                        <div class="flex items-center justify-between text-xs mb-1.5">
                            <span class="font-medium text-[#666d75] dark:text-[#8f8f8f]">Progres Pembelajaran</span>
                            <span class="font-bold tabular-nums text-[#25292e] dark:text-[#ededed]"><?= $courseProgress ?>%</span>
                        </div>
                        <div class="h-2 w-full rounded-full bg-[#f3f1ee] dark:bg-[#2e2e2e] overflow-hidden">
                            <div class="h-full rounded-full <?= $courseProgress === 100 ? 'bg-emerald-600' : 'bg-[#d71920]' ?> transition-all" style="width:<?= $courseProgress ?>%"></div>
                        </div>
                        <p class="mt-1.5 text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= $metrics['done_materials'] ?> dari <?= $metrics['total_materials'] ?> materi selesai</p>
                    </div>

                    <?php if ($nextActionUrl !== '') : ?>
                    <a href="<?= e($nextActionUrl) ?>"
                       class="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-[#d71920] px-4 text-sm font-semibold text-white transition hover:bg-[#b9141b]">
                        <span><?= e($metrics['next_action_label']) ?></span>
                        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
                    </a>
                    <?php elseif ($courseProgress === 100) : ?>
                    <a href="?route=/student/riwayat"
                       class="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700">
                        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">workspace_premium</span>
                        <span>Lihat Riwayat</span>
                    </a>
                    <?php endif; ?>

                    <dl class="space-y-2.5 border-t border-[#f3f1ee] dark:border-[#2e2e2e] pt-3.5 text-xs m-0">
                        <div class="flex items-center justify-between gap-2">
                            <dt class="text-[#666d75] dark:text-[#8f8f8f]">Kategori</dt>
                            <dd class="font-semibold text-[#25292e] dark:text-[#ededed]"><?= e((string) ($course['category'] ?? 'Wajib')) ?></dd>
                        </div>
                        <div class="flex items-center justify-between gap-2">
                            <dt class="text-[#666d75] dark:text-[#8f8f8f]">Jumlah Sesi</dt>
                            <dd class="font-semibold tabular-nums text-[#25292e] dark:text-[#ededed]"><?= $metrics['total_sessions'] ?> sesi</dd>
                        </div>
                        <div class="flex items-center justify-between gap-2">
                            <dt class="text-[#666d75] dark:text-[#8f8f8f]">Post Test</dt>
                            <dd class="font-semibold text-[#25292e] dark:text-[#ededed]"><?= $postTestBadgeLabel ?></dd>
                        </div>
                    </dl>
                </section>
            </aside>
    <?php
}

// Renders the complete Student Course Detail view.
function dlsRenderViewDxLmsMStudentCourseDetail(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $courseData = is_array($course ?? null) ? $course : [];
    $tabStr = (string) ($tab ?? ($_GET['tab'] ?? 'materi'));
    $basePathStr = (string) ($base_path ?? '');
    $courseId = (string) ($courseData['id'] ?? 'CRS001');
    $coursePublicId = (string) ($courseData['public_id'] ?? publicCourseId($courseId));
    $metrics = dlsResolveCourseDetailMetrics($courseData, $coursePublicId);
    $quizStatus = $metrics['quiz_status'];
    $postTestBadgeLabel = 'Siap';
    if ($quizStatus === 'selesai') {
        $postTestBadgeLabel = 'Selesai';
    } elseif ($quizStatus === 'terkunci') {
        $postTestBadgeLabel = 'Terkunci';
    }
    $pageTitle = ((string) ($courseData['title'] ?? 'Detail Course')) . ' | DENSO Learning';
    $notifCount = (int) ($stats['unread_notifs'] ?? 0);
    $treeCssUrl = $basePathStr . 'assets/css/smarted/DX_LMS_M_Course_Tree.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/smarted/DX_LMS_M_Course_Tree.css');
    $sessionJsUrl = $basePathStr . 'assets/js/components/DX_LMS_M_Session_List.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/components/DX_LMS_M_Session_List.js');
    $detailJsUrl = $basePathStr . 'assets/js/pages/DX_LMS_M_Course_Detail.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_M_Course_Detail.js');
    $tabsList = [
        'materi' => ['label' => 'Materi', 'icon' => 'menu_book'],
        'quiz' => ['label' => 'Post Test', 'icon' => 'quiz'],
        'forum' => ['label' => 'Forum', 'icon' => 'forum'],
        'capaian' => ['label' => 'Capaian', 'icon' => 'workspace_premium'],
    ];
    ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['page_title' => $pageTitle, 'base_path' => $basePathStr, 'skip_head_title' => true]); ?>
    <link rel="stylesheet" href="<?= htmlspecialchars($treeCssUrl, ENT_QUOTES, 'UTF-8') ?>">
</head>
<body class="dls-app-shell dls-course-detail-page antialiased min-h-screen">
    <?php dlsRenderComponent('DX_LMS_M_Header', [
        'header_title' => 'Detail Course',
        'show_back' => true,
        'back_url' => '?route=/student/courses',
        'notif_count' => $notifCount,
    ]); ?>

    <main class="dls-main">
        <nav aria-label="Breadcrumb" class="flex items-center gap-1.5 text-xs text-[#666d75] dark:text-[#8f8f8f] min-w-0">
            <a href="?route=/student/courses" class="shrink-0 hover:text-[#d71920]">Course Saya</a>
            <span class="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">chevron_right</span>
            <span class="truncate font-medium text-[#25292e] dark:text-[#ededed]"><?= e((string) ($courseData['title'] ?? 'Course')) ?></span>
        </nav>

        <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_310px] gap-5 items-start">
            <div class="min-w-0 flex flex-col gap-5">
                <?php dlsRenderComponent('DX_LMS_M_Course_Hero', [
                    'heroCourse' => $courseData,
                    'heroIsCompleted' => $metrics['progress'] === 100,
                    'heroBadgeText' => 'Selesai',
                    'heroMetaItems' => [
                        ['icon' => 'view_module', 'html' => '<strong class="font-semibold text-white tabular-nums">' . $metrics['total_sessions'] . '</strong> sesi'],
                        ['icon' => 'menu_book', 'html' => '<strong class="font-semibold text-white tabular-nums">' . $metrics['done_materials'] . '/' . $metrics['total_materials'] . '</strong> materi selesai'],
                        ['icon' => 'quiz', 'html' => 'Post Test: <strong class="font-semibold text-white">' . $postTestBadgeLabel . '</strong>'],
                    ],
                ]); ?>

                <div class="border-b border-[#e2dfda] dark:border-[#2e2e2e] overflow-x-auto hide-scrollbar">
                    <nav class="flex items-center gap-1 min-w-max" aria-label="Tab detail course">
                        <?php foreach ($tabsList as $tKey => $tMeta) :
                            $isAct = $tabStr === $tKey;
                            $tabCls = $isAct
                                ? 'border-[#d71920] text-[#d71920] dark:text-[#ff5f63]'
                                : 'border-transparent text-[#666d75] dark:text-[#8f8f8f] hover:text-[#25292e] dark:hover:text-[#ededed]';
                            ?>
                        <a href="?route=/student/course/detail&amp;id=<?= e($coursePublicId) ?>&amp;tab=<?= $tKey ?>"
                           class="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition whitespace-nowrap <?= $tabCls ?>">
                            <span class="material-symbols-outlined text-[18px]" aria-hidden="true"><?= $tMeta['icon'] ?></span>
                            <span><?= $tMeta['label'] ?></span>
                        </a>
                        <?php endforeach; ?>
                    </nav>
                </div>

                <div data-dls-content-target class="space-y-4">
                    <?php if ($tabStr === 'materi') :
                        dlsRenderPartial('Student/Courses/partials/DX_LMS_M_Course_Detail_Materi', [
                            'totalSessionsCount' => $metrics['total_sessions'],
                            'courseSessions' => $metrics['sessions'],
                            'coursePublicId' => $coursePublicId,
                            'quizStatus' => $quizStatus,
                            'quizMeta' => $metrics['quiz_meta'],
                            'quizQuestionCount' => $metrics['quiz_question_count'],
                        ]);
                    elseif ($tabStr === 'quiz') :
                        dlsRenderCourseDetailQuizTab($courseData, $metrics, $coursePublicId);
                    elseif ($tabStr === 'forum') : ?>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                            <?php foreach ($metrics['sessions'] as $session) : ?>
                            <a href="?route=/student/forum/category&amp;course_id=<?= urlencode($coursePublicId) ?>&amp;category_type=materi&amp;session_id=<?= urlencode(publicSessionId($session['id'])) ?>"
                               class="group flex items-start justify-between gap-3 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4 transition hover:border-[#d71920]">
                                <div class="min-w-0">
                                    <h4 class="text-sm font-bold text-[#25292e] dark:text-[#ededed] group-hover:text-[#d71920] dark:group-hover:text-[#ff5f63] truncate">
                                        Forum <?= e((string) $session['title']) ?>
                                    </h4>
                                    <p class="mt-1 text-xs text-[#666d75] dark:text-[#8f8f8f] line-clamp-2">Diskusi materi dan pertanyaan terkait sesi ini.</p>
                                </div>
                                <span class="material-symbols-outlined shrink-0 text-[18px] text-[#8f8f8f] group-hover:text-[#d71920]" aria-hidden="true">arrow_forward</span>
                            </a>
                            <?php endforeach; ?>
                        </div>
                    <?php elseif ($tabStr === 'capaian') :
                        dlsRenderCourseDetailCapaianTab($courseData, $metrics);
                    endif; ?>
                </div>
            </div>

            <?php dlsRenderCourseDetailRightRail($courseData, $metrics, $postTestBadgeLabel); ?>
        </div>
    </main>

    <?php dlsRenderComponent('DX_LMS_M_Student_Bottom_Nav', [
        'active_tab' => 'course',
        'base_path' => $basePathStr,
        'notif_count' => $notifCount,
    ]); ?>
    <script src="<?= htmlspecialchars($sessionJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <script src="<?= htmlspecialchars($detailJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php dlsRenderComponent('DX_LMS_M_Course_Live_Guard', ['course' => $courseData]); ?>
</body>
</html>
    <?php
}
