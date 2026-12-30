<?php

/**
 * Learning activity timeline & submitted evaluation history partial.
 */

// Appends completed material timeline events across all course sessions.
function dlsAppendCompletedMaterialActivities(array &$activities, array $courseSessions, callable $toLocalTimestamp, callable $formatLocalDateTime, string $doneDotCls): void
{
    foreach ($courseSessions as $session) {
        foreach (($session['materials'] ?? []) as $mat) {
            if (($mat['status'] ?? '') !== 'selesai') {
                continue;
            }
            $rawMatTime = $mat['completed_at'] ?? ($mat['opened_at'] ?? null);
            $tsMat = $toLocalTimestamp($rawMatTime);
            $activities[] = [
                'title' => 'Menyelesaikan Materi: ' . $mat['title'],
                'desc' => (string) ($session['title'] ?? ''),
                'ts' => $tsMat ?? 0,
                'date_label' => $formatLocalDateTime($rawMatTime) ?? 'Tercatat selesai',
                'dot_class' => $doneDotCls,
            ];
        }
    }
}

// Collects attempted evaluation records and records submission/release events on the timeline.
function dlsCollectAttemptedEvaluationActivities(array &$activities, array $courseEvalScores, callable $toLocalTimestamp, callable $formatLocalDateTime, string $doneDotCls): array
{
    $attemptedEvals = [];
    foreach ($courseEvalScores as $ev) {
        if (empty($ev['has_attempt'])) {
            continue;
        }
        $attemptedEvals[] = $ev;
        $tsSub = $toLocalTimestamp($ev['submitted_at'] ?? null);
        $activities[] = [
            'title' => 'Mengirim ' . ($ev['eval_type'] ?? 'Evaluasi') . ': ' . ($ev['quiz_title'] ?? ''),
            'desc' => !empty($ev['score_released'])
                ? ('Skor: ' . number_format((float) ($ev['score'] ?? 0), 2, ',', '.') . ' / 100')
                : 'Menunggu Koreksi & Publikasi',
            'ts' => $tsSub ?? 0,
            'date_label' => $formatLocalDateTime($ev['submitted_at'] ?? null) ?? 'Tercatat dikirim',
            'dot_class' => 'bg-[#d97706]',
        ];
        if (!empty($ev['score_released']) && !empty($ev['released_at'])) {
            $tsRel = $toLocalTimestamp((string) $ev['released_at']);
            $activities[] = [
                'title' => 'Nilai Dipublikasikan (' . ($ev['eval_type'] ?? 'Evaluasi') . ')',
                'desc' => ($ev['quiz_title'] ?? '') . ' · Skor ' . number_format((float) ($ev['score'] ?? 0), 2, ',', '.') . ' / 100',
                'ts' => $tsRel ?? 0,
                'date_label' => $formatLocalDateTime((string) $ev['released_at']) ?? '-',
                'dot_class' => $doneDotCls,
            ];
        }
    }
    return $attemptedEvals;
}

// Collects chronological timeline activities and attempted evaluations for a completed course.
function dlsCollectRiwayatTimelineData(array $dlsVars): array
{
    $course = $dlsVars['course'] ?? [];
    $courseSessions = is_array($dlsVars['courseSessions'] ?? null) ? $dlsVars['courseSessions'] : [];
    $courseEvalScores = is_array($dlsVars['courseEvalScores'] ?? null) ? $dlsVars['courseEvalScores'] : [];
    $rawCompletedAt = (string) ($dlsVars['rawCompletedAt'] ?? '');
    $toLocalTimestamp = $dlsVars['toLocalTimestamp'];
    $formatLocalDateTime = $dlsVars['formatLocalDateTime'];
    $doneDotCls = 'bg-[#15803d] dark:bg-[#22c55e]';

    $activities = [];
    if (!empty($course['opened_at'])) {
        $tsOpen = $toLocalTimestamp((string) $course['opened_at']);
        if ($tsOpen !== null) {
            $activities[] = [
                'title' => 'Membuka Course Pertama Kali',
                'desc' => (string) ($course['title'] ?? ''),
                'ts' => $tsOpen,
                'date_label' => $formatLocalDateTime((string) $course['opened_at']),
                'dot_class' => 'bg-[#2c5282] dark:bg-[#5b8fd9]',
            ];
        }
    }

    dlsAppendCompletedMaterialActivities($activities, $courseSessions, $toLocalTimestamp, $formatLocalDateTime, $doneDotCls);
    $attemptedEvals = dlsCollectAttemptedEvaluationActivities($activities, $courseEvalScores, $toLocalTimestamp, $formatLocalDateTime, $doneDotCls);

    if ($rawCompletedAt !== '') {
        $tsDone = $toLocalTimestamp($rawCompletedAt);
        if ($tsDone !== null) {
            $activities[] = [
                'title' => 'Menyelesaikan Seluruh Course (100%)',
                'desc' => (string) ($course['title'] ?? ''),
                'ts' => $tsDone,
                'date_label' => $formatLocalDateTime($rawCompletedAt) ?? '-',
                'dot_class' => $doneDotCls,
            ];
        }
    }

    usort($activities, static fn ($a, $b) => ($b['ts'] ?? 0) <=> ($a['ts'] ?? 0));
    return [$activities, $attemptedEvals];
}

// Renders one attempted evaluation score row inside the timeline section.
function dlsRenderRiwayatEvaluatedAttemptRow(array $ev, string $coursePublicId, callable $formatLocalDateTime): void
{
    $evReleased = !empty($ev['score_released']);
    $evVal = (float) ($ev['score'] ?? 0);
    $isPostTest = !in_array($ev['eval_type'] ?? '', ['Pretest', 'Quiz Modul'], true);
    $evPassed = $isPostTest && $evReleased && $evVal >= (float) ($ev['passing_score'] ?? 75);
    $evSubLabel = $formatLocalDateTime($ev['submitted_at'] ?? null) ?? '-';
    $passBadgeCls = $evPassed
        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
        : 'bg-[#fff1f2] text-[#d71920] dark:bg-red-950/40 dark:text-[#ff5f63]';
    $postTestTextCls = $evPassed ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#d71920] dark:text-[#ff5f63]';
    $passTextCls = $isPostTest ? $postTestTextCls : 'text-[#25292e] dark:text-[#ededed]';
    ?>
        <a href="?route=/student/quiz&amp;id=<?= urlencode($coursePublicId) ?>&amp;type=quiz&amp;quiz_id=<?= (int) $ev['quiz_id'] ?>"
           class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3.5 sm:px-5 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
            <div class="min-w-0">
                <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed] truncate"><?= e($ev['quiz_title']) ?></p>
                <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums mt-0.5"><?= e($ev['eval_type']) ?> &middot; Dikirim <?= e($evSubLabel) ?><?= $isPostTest ? ' &middot; KKM ' . e((string) $ev['passing_score']) : '' ?></p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
                <?php if ($evReleased) : ?>
                    <?php if ($isPostTest) : ?>
                <span class="rounded px-2 py-0.5 text-[10.5px] font-semibold <?= $passBadgeCls ?>"><?= $evPassed ? 'Lulus' : 'Belum KKM' ?></span>
                    <?php endif; ?>
                <span class="text-base font-bold tabular-nums <?= $passTextCls ?>"><?= e(number_format($evVal, 2, ',', '.')) ?></span>
                <?php else : ?>
                <span class="rounded bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">Menunggu Publikasi</span>
                <?php endif; ?>
            </div>
        </a>
    <?php
}

// Renders the learning timeline and evaluation submission history partial.
function dlsRenderPartialDxLmsTRiwayatTimeline(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $coursePublicId = (string) ($coursePublicId ?? '');
    $formatLocalDateTime = $formatLocalDateTime ?? static fn ($v) => $v;
    [$activities, $attemptedEvals] = dlsCollectRiwayatTimelineData($dlsVars);
    ?>
<section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] overflow-hidden">
    <button type="button" onclick="window.toggleSessionCard('rd-riwayat-aktivitas')" aria-expanded="true" class="w-full flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 text-left hover:bg-[#f8f7f5] dark:hover:bg-[#242424] transition cursor-pointer">
        <div class="flex items-center gap-2.5 min-w-0">
            <span class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-[#b8b8b8]" aria-hidden="true">timeline</span>
            <h3 class="text-[15px] font-bold text-[#25292e] dark:text-[#ededed]">Aktivitas Belajar</h3>
            <span class="rounded bg-[#f3f1ee] dark:bg-[#242424] px-2 py-0.5 text-[11px] font-semibold text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= count($activities) ?></span>
        </div>
        <span id="rd-riwayat-aktivitas_chev" class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-[#b8b8b8] transition-transform" aria-hidden="true">expand_more</span>
    </button>
    <div id="rd-riwayat-aktivitas" class="border-t border-[#f3f1ee] dark:border-[#2e2e2e] p-4 sm:p-5">
        <?php if (empty($activities)) : ?>
        <p class="text-xs text-[#666d75] dark:text-[#8f8f8f]">Belum ada aktivitas yang tercatat.</p>
        <?php else : ?>
        <div class="relative pl-6 space-y-5" id="rd-riwayat-aktivitas-list">
            <div class="absolute left-[7px] top-2 bottom-2 w-px bg-[#e2dfda] dark:bg-[#2e2e2e]"></div>
            <?php foreach ($activities as $idx => $act) : ?>
            <div class="relative riwayat-item <?= $idx >= 5 ? 'riwayat-hidden hidden' : '' ?>">
                <span class="absolute -left-6 top-1.5 size-2.5 rounded-full <?= e($act['dot_class'] ?? 'bg-[#2c5282]') ?> ring-4 ring-white dark:ring-[#1a1a1a]"></span>
                <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed] leading-snug"><?= e($act['title']) ?></p>
                <p class="text-xs text-[#666d75] dark:text-[#b8b8b8] mt-0.5"><?= e($act['desc']) ?></p>
                <p class="text-[11px] text-[#8f8f8f] tabular-nums mt-1"><?= e((string) ($act['date_label'] ?? '-')) ?></p>
            </div>
            <?php endforeach; ?>
        </div>
            <?php if (count($activities) > 5) : ?>
        <button type="button" onclick="window.toggleShowAll('rd-riwayat-aktivitas-list', this)" class="mt-4 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#242424] px-4 text-xs font-semibold text-[#25292e] dark:text-[#ededed] hover:bg-[#f8f7f5] dark:hover:bg-[#2e2e2e] transition cursor-pointer">
            <span class="material-symbols-outlined text-[16px]" aria-hidden="true">unfold_more</span>
            <span class="btn-text">Tampilkan Semua (<?= count($activities) - 5 ?> lainnya)</span>
        </button>
            <?php endif; ?>
        <?php endif; ?>
    </div>
</section>

<section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] overflow-hidden">
    <button type="button" onclick="window.toggleSessionCard('rd-riwayat-qa')" aria-expanded="true" class="w-full flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 text-left hover:bg-[#f8f7f5] dark:hover:bg-[#242424] transition cursor-pointer">
        <div class="flex items-center gap-2.5 min-w-0">
            <span class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-[#b8b8b8]" aria-hidden="true">quiz</span>
            <h3 class="text-[15px] font-bold text-[#25292e] dark:text-[#ededed]">Riwayat Evaluasi</h3>
            <span class="rounded bg-[#f3f1ee] dark:bg-[#242424] px-2 py-0.5 text-[11px] font-semibold text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= count($attemptedEvals) ?></span>
        </div>
        <span id="rd-riwayat-qa_chev" class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-[#b8b8b8] transition-transform" aria-hidden="true">expand_more</span>
    </button>
    <div id="rd-riwayat-qa" class="border-t border-[#f3f1ee] dark:border-[#2e2e2e] divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e]">
        <?php if (empty($attemptedEvals)) : ?>
        <p class="p-4 sm:p-5 text-xs text-[#666d75] dark:text-[#8f8f8f]">Belum ada evaluasi yang dikerjakan pada course ini.</p>
        <?php else :
            foreach ($attemptedEvals as $ev) {
                dlsRenderRiwayatEvaluatedAttemptRow($ev, $coursePublicId, $formatLocalDateTime);
            }
        endif; ?>
    </div>
</section>
    <?php
}
