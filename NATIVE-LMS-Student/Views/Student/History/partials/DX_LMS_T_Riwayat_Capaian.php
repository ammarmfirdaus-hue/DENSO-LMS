<?php

/**
 * Riwayat Capaian & Sertifikat tab partial.
 */

// Resolves banner description and evaluation row presentation for Capaian tab.
function dlsResolveRiwayatCapaianEvalText(array $dlsVars, int $pendingCount, bool $hasPrimary, bool $isPassed, string $successTextCls): array
{
    $evalRowIconCls = 'text-[#d71920]';
    $evalRowIconName = 'cancel';
    if ($hasPrimary && $isPassed) {
        $evalRowIconCls = $successTextCls;
        $evalRowIconName = 'check_circle';
    } elseif ($pendingCount > 0) {
        $evalRowIconCls = 'text-amber-600 dark:text-amber-400';
        $evalRowIconName = 'schedule';
    }
    if ($hasPrimary) {
        $evalSummaryText = e((string) ($dlsVars['primaryLabel'] ?? '')) . ': ' . e(number_format((float) ($dlsVars['primaryScore'] ?? 0), 2, ',', '.'));
    } else {
        $evalSummaryText = $pendingCount > 0 ? 'Menunggu Koreksi & Publikasi' : 'Belum dinilai';
    }
    return [$evalRowIconCls, $evalRowIconName, $evalSummaryText];
}

// Computes banner styling, status description, and primary evaluation state for Capaian tab.
function dlsResolveRiwayatCapaianMeta(array $dlsVars, string $successTextCls): array
{
    $pendingCount = (int) ($dlsVars['pendingGradingCount'] ?? 0);
    $hasPrimary = !empty($dlsVars['hasPrimaryScore']);
    $isPassed = !empty($dlsVars['isPrimaryPassed']);
    $completionDateStr = (string) ($dlsVars['completionDate'] ?? '');

    $bannerIconCls = $successTextCls;
    $bannerIconName = 'emoji_events';
    if ($pendingCount > 0) {
        $bannerIconCls = 'text-amber-600 dark:text-amber-400';
        $bannerIconName = 'hourglass_top';
    } elseif ($hasPrimary && !$isPassed) {
        $bannerIconCls = 'text-[#d71920]';
        $bannerIconName = 'assignment_late';
    }

    $dateSuffix = $completionDateStr !== '' ? ' pada ' . e($completionDateStr) : '';
    $doneDesc = $completionDateStr !== '' ? 'Diselesaikan pada ' . e($completionDateStr) . '.' : 'Seluruh materi pada course ini telah diselesaikan.';
    $bannerDesc = $pendingCount > 0
        ? 'Seluruh materi selesai' . $dateSuffix . '. Menunggu koreksi & publikasi ' . $pendingCount . ' evaluasi.'
        : $doneDesc;

    [$evalRowIconCls, $evalRowIconName, $evalSummaryText] = dlsResolveRiwayatCapaianEvalText($dlsVars, $pendingCount, $hasPrimary, $isPassed, $successTextCls);

    return [
        'banner_icon_cls' => $bannerIconCls,
        'banner_icon_name' => $bannerIconName,
        'banner_desc' => $bannerDesc,
        'eval_row_icon_cls' => $evalRowIconCls,
        'eval_row_icon_name' => $evalRowIconName,
        'eval_summary_text' => $evalSummaryText,
    ];
}

// Renders a single evaluation score row in the Capaian scorecard list.
function dlsRenderRiwayatCapaianEvalItem(array $ev, string $successTextCls): void
{
    $evReleased = !empty($ev['score_released']);
    $isPostTest = !in_array($ev['eval_type'] ?? '', ['Pretest', 'Quiz Modul'], true);
    $evPassed = $isPostTest && $evReleased && (float) ($ev['score'] ?? 0) >= (float) ($ev['passing_score'] ?? 75);
    $postTestScoreCls = $evPassed ? $successTextCls : 'text-[#d71920] dark:text-[#ff5f63]';
    $scoreCls = $isPostTest ? $postTestScoreCls : 'text-[#25292e] dark:text-[#ededed]';
    ?>
    <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div class="min-w-0">
            <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]"><?= e($ev['quiz_title']) ?></p>
            <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums mt-0.5"><?= e($ev['eval_type']) ?> &middot; <?= (int) $ev['question_count'] ?> Soal<?= $isPostTest ? ' &middot; KKM ' . e((string) $ev['passing_score']) : '' ?></p>
            <?php if ($evReleased && !empty($ev['grader_feedback'])) : ?>
            <p class="text-xs text-[#475569] dark:text-[#b8b8b8] mt-1.5 rounded-lg bg-[#f8f7f5] dark:bg-[#242424] px-3 py-2 border border-[#e2dfda] dark:border-[#2e2e2e]"><strong>Catatan:</strong> <?= e((string) $ev['grader_feedback']) ?></p>
            <?php endif; ?>
        </div>
        <div class="shrink-0">
            <?php if ($evReleased) : ?>
            <span class="text-lg font-bold tabular-nums <?= $scoreCls ?>"><?= e(number_format((float) $ev['score'], 2, ',', '.')) ?></span>
            <?php elseif (!empty($ev['has_attempt'])) : ?>
            <span class="rounded bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">Menunggu Publikasi</span>
            <?php else : ?>
            <span class="rounded bg-[#f3f1ee] dark:bg-[#242424] px-2.5 py-1 text-[11px] font-medium text-[#666d75] dark:text-[#8f8f8f]">Belum Dikerjakan</span>
            <?php endif; ?>
        </div>
    </div>
    <?php
}

// Renders the completion status, evaluation summary, and certificate grid.
function dlsRenderPartialDxLmsTRiwayatCapaian(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $courseEvalList = is_array($courseEvalScores ?? null) ? $courseEvalScores : [];
    $certList = is_array($courseCertificates ?? null) ? $courseCertificates : [];
    $successTextCls = 'text-emerald-700 dark:text-emerald-400';
    $meta = dlsResolveRiwayatCapaianMeta($dlsVars, $successTextCls);
    ?>
<div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 flex items-start sm:items-center gap-3.5">
    <span class="material-symbols-outlined text-[28px] shrink-0 <?= $meta['banner_icon_cls'] ?>" aria-hidden="true"><?= $meta['banner_icon_name'] ?></span>
    <div>
        <h3 class="text-base font-bold text-[#25292e] dark:text-[#ededed]"><?= e((string) ($heroStatusSubtitle ?? '')) ?></h3>
        <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] mt-0.5"><?= $meta['banner_desc'] ?></p>
    </div>
</div>

<div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e]">
    <div class="flex items-center gap-3 p-4">
        <span class="material-symbols-outlined text-[20px] <?= $successTextCls ?>" aria-hidden="true">check_circle</span>
        <div class="flex-1">
            <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Selesaikan Semua Materi (100%)</p>
            <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">Progres tercapai: <?= (int) ($courseProgress ?? 0) ?>%</p>
        </div>
    </div>
    <?php if (!empty($courseEvalList)) : ?>
    <div class="flex items-center gap-3 p-4">
        <span class="material-symbols-outlined text-[20px] <?= $meta['eval_row_icon_cls'] ?>" aria-hidden="true"><?= $meta['eval_row_icon_name'] ?></span>
        <div class="flex-1">
            <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Evaluasi Course (Min. Skor <?= e((string) ($primaryPassingScore ?? 75)) ?>)</p>
            <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= $meta['eval_summary_text'] ?></p>
        </div>
    </div>
    <?php endif; ?>
</div>

    <?php if (!empty($courseEvalList)) : ?>
<div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e] overflow-hidden">
        <?php foreach ($courseEvalList as $ev) {
            dlsRenderRiwayatCapaianEvalItem($ev, $successTextCls);
        } ?>
</div>
    <?php endif; ?>

<section id="course-certificates" class="space-y-3 pt-2 scroll-mt-24">
    <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
            <h3 class="text-base font-bold text-[#25292e] dark:text-[#ededed]">
                Sertifikat &amp; Penghargaan Course
            </h3>
            <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f]">
                Unduh atau pratinjau dokumen penghargaan yang diterbitkan untuk course ini.
            </p>
        </div>
        <span class="inline-flex items-center rounded-full border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#25292e] dark:text-[#ededed]">
            <?= count($certList) ?> Dokumen
        </span>
    </div>

    <?php if (!empty($certList)) : ?>
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <?php foreach ($certList as $cert) :
            dlsRenderComponent('DX_LMS_M_Certificate_Card', ['cert' => $cert]);
        endforeach; ?>
    </div>
    <?php else : ?>
    <div class="rounded-xl border border-dashed border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#1a1a1a] p-6 text-center">
        <span class="mx-auto grid size-11 place-items-center rounded-xl bg-[#f8f7f5] dark:bg-[#242424] text-[#666d75] dark:text-[#8f8f8f]">
            <span class="material-symbols-outlined text-[24px]" aria-hidden="true">workspace_premium</span>
        </span>
        <p class="mt-2.5 text-sm font-semibold text-[#25292e] dark:text-[#ededed]">
            Menunggu Penerbitan Sertifikat
        </p>
        <p class="mt-1 text-xs text-[#666d75] dark:text-[#8f8f8f]">
            Course Anda telah tuntas 100%. Kartu sertifikat atau penghargaan akan muncul di sini setelah dikirim oleh Teacher atau Admin.
        </p>
    </div>
    <?php endif; ?>
</section>
    <?php
}
