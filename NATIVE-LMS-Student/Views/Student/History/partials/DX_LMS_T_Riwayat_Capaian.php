<?php
/**
 * @var int $pendingGradingCount
 * @var bool $hasPrimaryScore
 * @var bool $isPrimaryPassed
 * @var string $heroStatusSubtitle
 * @var string $completionDate
 * @var int|float $courseProgress
 * @var int|float $primaryPassingScore
 * @var string $primaryLabel
 * @var int|float $primaryScore
 * @var mixed $courseEvalScores
 */
?>
<div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 flex items-start sm:items-center gap-3.5">
    <span class="material-symbols-outlined text-[28px] shrink-0 <?= $pendingGradingCount > 0 ? 'text-amber-600 dark:text-amber-400' : ($hasPrimaryScore && !$isPrimaryPassed ? 'text-[#d71920]' : 'text-emerald-700 dark:text-emerald-400') ?>" aria-hidden="true"><?= $pendingGradingCount > 0 ? 'hourglass_top' : ($hasPrimaryScore && !$isPrimaryPassed ? 'assignment_late' : 'emoji_events') ?></span>
    <div>
        <h3 class="text-base font-bold text-[#25292e] dark:text-[#ededed]"><?= e($heroStatusSubtitle) ?></h3>
        <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] mt-0.5">
            <?= $pendingGradingCount > 0
                ? ('Seluruh materi selesai' . ($completionDate ? ' pada ' . e($completionDate) : '') . '. Menunggu koreksi & publikasi ' . $pendingGradingCount . ' evaluasi.')
                : ($completionDate ? 'Diselesaikan pada ' . e($completionDate) . '.' : 'Seluruh materi pada course ini telah diselesaikan.') ?>
        </p>
    </div>
</div>

<div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e]">
    <div class="flex items-center gap-3 p-4">
        <span class="material-symbols-outlined text-[20px] text-emerald-700 dark:text-emerald-400" aria-hidden="true">check_circle</span>
        <div class="flex-1">
            <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Selesaikan Semua Materi (100%)</p>
            <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">Progres tercapai: <?= $courseProgress ?>%</p>
        </div>
    </div>
    <?php if (!empty($courseEvalScores)) : ?>
    <div class="flex items-center gap-3 p-4">
        <span class="material-symbols-outlined text-[20px] <?= $hasPrimaryScore && $isPrimaryPassed ? 'text-emerald-700 dark:text-emerald-400' : ($pendingGradingCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-[#d71920]') ?>" aria-hidden="true"><?= $hasPrimaryScore && $isPrimaryPassed ? 'check_circle' : ($pendingGradingCount > 0 ? 'schedule' : 'cancel') ?></span>
        <div class="flex-1">
            <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Evaluasi Course (Min. Skor <?= e((string) $primaryPassingScore) ?>)</p>
            <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">
                <?= $hasPrimaryScore ? (e($primaryLabel) . ': ' . e(number_format((float) $primaryScore, 2, ',', '.'))) : ($pendingGradingCount > 0 ? 'Menunggu Koreksi & Publikasi' : 'Belum dinilai') ?>
            </p>
        </div>
    </div>
    <?php endif; ?>
</div>

<?php if (!empty($courseEvalScores)) : ?>
<div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e] overflow-hidden">
    <?php foreach ($courseEvalScores as $ev) :
        $evReleased = !empty($ev['score_released']);
        $evPassed = $evReleased && (float) ($ev['score'] ?? 0) >= (float) ($ev['passing_score'] ?? 75);
        ?>
    <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div class="min-w-0">
            <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]"><?= e($ev['quiz_title']) ?></p>
            <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums mt-0.5"><?= e($ev['eval_type']) ?> &middot; <?= (int) $ev['question_count'] ?> Soal &middot; KKM <?= e((string) $ev['passing_score']) ?></p>
            <?php if ($evReleased && !empty($ev['grader_feedback'])) : ?>
            <p class="text-xs text-[#475569] dark:text-[#b8b8b8] mt-1.5 rounded-lg bg-[#f8f7f5] dark:bg-[#242424] px-3 py-2 border border-[#e2dfda] dark:border-[#2e2e2e]"><strong>Catatan:</strong> <?= e((string) $ev['grader_feedback']) ?></p>
            <?php endif; ?>
        </div>
        <div class="shrink-0">
            <?php if ($evReleased) : ?>
            <span class="text-lg font-bold tabular-nums <?= $evPassed ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#d71920] dark:text-[#ff5f63]' ?>"><?= e(number_format((float) $ev['score'], 2, ',', '.')) ?></span>
            <?php elseif (!empty($ev['has_attempt'])) : ?>
            <span class="rounded bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">Menunggu Publikasi</span>
            <?php else : ?>
            <span class="rounded bg-[#f3f1ee] dark:bg-[#242424] px-2.5 py-1 text-[11px] font-medium text-[#666d75] dark:text-[#8f8f8f]">Belum Dikerjakan</span>
            <?php endif; ?>
        </div>
    </div>
    <?php endforeach; ?>
</div>
<?php endif; ?>

<!-- Course Certificates & Awards Cards -->
<?php $courseCertificates = is_array($courseCertificates ?? null) ? $courseCertificates : []; ?>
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
            <?= count($courseCertificates) ?> Dokumen
        </span>
    </div>

    <?php if (!empty($courseCertificates)) : ?>
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <?php foreach ($courseCertificates as $cert) :
            include APP_ROOT . '/includes/components/DX_LMS_M_Certificate_Card.php';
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

