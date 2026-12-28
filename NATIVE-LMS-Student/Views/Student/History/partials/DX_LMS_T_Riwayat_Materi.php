<?php

/**
 * Course History completed materials tab partial.
 */

// Renders an evaluation summary link row for either a session quiz or posttest in history materials.
function dlsRenderHistoryMateriEvalLink(string $href, string $icon, bool $isReleased, string $title, int $questionCount, string $scoreText): void
{
    $iconTone = $isReleased ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400';
    ?>
            <a href="<?= $href ?>"
               class="flex items-center gap-3 px-4 py-3 sm:px-5 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                <span class="material-symbols-outlined shrink-0 text-[20px] <?= $iconTone ?>" aria-hidden="true"><?= $icon ?></span>
                <div class="min-w-0 flex-1">
                    <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed] leading-snug"><?= e($title) ?></p>
                    <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= $questionCount ?> Soal &middot; <?= e($scoreText) ?></p>
                </div>
                <span class="hidden sm:inline shrink-0 text-xs font-semibold text-[#d71920] dark:text-[#ff5f63]">Lihat Detail &rarr;</span>
            </a>
    <?php
}

// Formats release score summary string for a history evaluation row.
function dlsFormatHistoryEvalScoreText(?array $evalRow, bool $fallbackAttempted = false): array
{
    $released = !empty($evalRow['score_released']);
    $hasAttempt = !empty($evalRow['has_attempt']) || $fallbackAttempted;
    if ($released) {
        return [true, 'Skor: ' . number_format((float) ($evalRow['score'] ?? 0), 2, ',', '.') . ' / 100'];
    }
    return [false, $hasAttempt ? 'Menunggu Koreksi & Publikasi' : 'Belum dikerjakan'];
}

// Renders the trailing session quiz / post test / empty row inside a history session card.
function dlsRenderHistoryMateriFooterRow(array $session, string $sessCat, array $ctx): void
{
    $sessionQuiz = $session['session_quiz'] ?? null;
    $hasSessionQuiz = is_array($sessionQuiz) && (int) ($sessionQuiz['question_count'] ?? 0) > 0;
    $coursePublicId = $ctx['coursePublicId'];
    $evalByQuizId = $ctx['evalByQuizId'];
    $course = $ctx['course'];

    if ($hasSessionQuiz) {
        $sqId = (int) ($sessionQuiz['quiz_id'] ?? 0);
        [$sqReleased, $sqScoreText] = dlsFormatHistoryEvalScoreText($evalByQuizId[$sqId] ?? null, !empty($sessionQuiz['attempt_id']));
        $defaultLabel = $sessCat === 'pretest' ? 'Pretest' : 'Quiz Modul';
        dlsRenderHistoryMateriEvalLink(
            '?route=/student/quiz&amp;id=' . e($coursePublicId) . '&amp;type=quiz&amp;quiz_id=' . $sqId,
            'quiz',
            $sqReleased,
            (string) ($sessionQuiz['title'] ?? $defaultLabel),
            (int) ($sessionQuiz['question_count'] ?? 0),
            $sqScoreText
        );
        return;
    }
    if ($sessCat === 'posttest' && !empty($course['quiz']['has_quiz'])) {
        $ptId = (int) ($course['quiz']['quiz_id'] ?? 0);
        [$ptReleased, $ptScoreText] = dlsFormatHistoryEvalScoreText($evalByQuizId[$ptId] ?? $ctx['postTestEval']);
        $quizSuffix = $ptId > 0 ? '&amp;quiz_id=' . $ptId : '';
        dlsRenderHistoryMateriEvalLink(
            '?route=/student/quiz&amp;id=' . e($coursePublicId) . '&amp;type=quiz' . $quizSuffix,
            'assignment_turned_in',
            $ptReleased,
            (string) ($course['quiz']['title'] ?? 'Post Test Course'),
            (int) ($course['quiz']['question_count'] ?? 0),
            $ptScoreText
        );
        return;
    }
    if (empty($session['materials'])) : ?>
            <div class="px-4 py-3 sm:px-5 text-xs text-[#666d75] dark:text-[#8f8f8f]">Tidak ada konten materi pada sesi ini.</div>
    <?php endif;
}

// Renders one completed session card inside the student history detail page.
function dlsRenderHistoryMateriSessionCard(array $session, int $index, array $ctx): void
{
    $sessCat = strtolower((string) ($session['session_category'] ?? 'modul'));
    $sessCatBadge = match ($sessCat) {
        'pretest' => ['label' => 'Pretest', 'cls' => 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'],
        'posttest' => ['label' => 'Post Test', 'cls' => 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'],
        default => ['label' => 'Modul', 'cls' => 'bg-[#e8eef5] text-[#173e67] dark:bg-blue-950/40 dark:text-blue-300'],
    };
    $sessionMaterials = is_array($session['materials'] ?? null) ? $session['materials'] : [];
    $accId = 'histSessBody_' . $index;
    $formatLocalDateTime = $ctx['formatLocalDateTime'];
    $coursePublicId = $ctx['coursePublicId'];
    ?>
    <div class="history-session-card rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] overflow-hidden">
        <button type="button"
                onclick="window.toggleSessionCard('<?= $accId ?>')"
                aria-expanded="true"
                aria-controls="<?= $accId ?>"
                class="w-full flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 text-left hover:bg-[#f8f7f5] dark:hover:bg-[#242424] transition cursor-pointer">
            <div class="min-w-0 flex-1">
                <div class="flex items-center flex-wrap gap-2 mb-1">
                    <span class="text-[11px] font-bold uppercase tracking-wider text-[#666d75] dark:text-[#8f8f8f] tabular-nums">
                        Sesi <?= str_pad((string) ($index + 1), 2, '0', STR_PAD_LEFT) ?>
                    </span>
                    <span class="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide <?= $sessCatBadge['cls'] ?>">
                        <?= e($sessCatBadge['label']) ?>
                    </span>
                    <?php if (!empty($sessionMaterials)) : ?>
                    <span class="text-[11px] text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= count($sessionMaterials) ?> materi</span>
                    <?php endif; ?>
                </div>
                <h2 class="text-[15px] font-bold text-[#25292e] dark:text-[#ededed] leading-snug">
                    <?= e((string) $session['title']) ?>
                </h2>
            </div>
            <div class="flex items-center gap-2 shrink-0">
                <span class="hidden sm:inline-flex items-center rounded-md bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Selesai</span>
                <span id="<?= $accId ?>_chev" class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-[#b8b8b8] transition-transform" aria-hidden="true">expand_more</span>
            </div>
        </button>

        <div id="<?= $accId ?>" class="border-t border-[#f3f1ee] dark:border-[#2e2e2e] divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e]">
            <?php foreach ($sessionMaterials as $mIndex => $material) :
                $mType = (string) ($material['type'] ?? 'article');
                $icon = match ($mType) {
                    'video' => 'play_circle',
                    'pdf' => 'picture_as_pdf',
                    'image' => 'image',
                    default => 'article',
                };
                $matDoneTime = $formatLocalDateTime($material['completed_at'] ?? null); ?>
            <a href="?route=/student/learning&amp;id=<?= e($coursePublicId) ?>&amp;session_id=<?= rawurlencode(publicSessionId($session['id'])) ?>&amp;material_index=<?= $mIndex ?>"
               class="flex items-center gap-3 px-4 py-3 sm:px-5 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                <span class="material-symbols-outlined shrink-0 text-[20px] text-emerald-700 dark:text-emerald-400" aria-hidden="true"><?= $icon ?></span>
                <div class="min-w-0 flex-1">
                    <p class="text-sm font-medium text-[#25292e] dark:text-[#ededed] leading-snug"><?= e((string) $material['title']) ?></p>
                    <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">
                        <?= e((string) ($material['duration'] ?? '-')) ?> &middot; Selesai<?= $matDoneTime ? ' &middot; ' . e($matDoneTime) : '' ?>
                    </p>
                </div>
                <span class="hidden sm:inline shrink-0 text-xs font-semibold text-[#666d75] dark:text-[#b8b8b8]">Buka Lagi &rarr;</span>
            </a>
            <?php endforeach;
            dlsRenderHistoryMateriFooterRow($session, $sessCat, $ctx); ?>
        </div>
    </div>
    <?php
}

// Renders the completed materials list in student course history detail.
function dlsRenderPartialDxLmsTRiwayatMateri(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    if (empty($courseSessions)) :
        ?>
<div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-10 text-center">
    <span class="material-symbols-outlined text-[36px] text-[#8f8f8f] mb-2" aria-hidden="true">menu_book</span>
    <p class="text-sm text-[#666d75] dark:text-[#8f8f8f]">Materi course belum tersedia.</p>
</div>
        <?php
        return;
    endif;

    $ctx = [
        'formatLocalDateTime' => $formatLocalDateTime ?? static fn ($v) => $v,
        'coursePublicId' => (string) ($coursePublicId ?? ''),
        'evalByQuizId' => $evalByQuizId ?? [],
        'course' => $course ?? [],
        'postTestEval' => $postTestEval ?? [],
    ];
    ?>
<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 pb-2">
    <div class="relative flex-1 max-w-md">
        <span class="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[18px] text-[#8f8f8f]" aria-hidden="true">search</span>
        <input id="historySessionSearch"
               type="search"
               aria-label="Cari sesi atau materi"
               placeholder="Cari sesi atau materi yang sudah selesai..."
               class="h-11 w-full rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] pl-10 pr-4 text-sm text-[#25292e] dark:text-[#ededed] placeholder:text-[#8f8f8f] transition focus:border-[#d71920]">
    </div>
    <span id="historySessionMatchCount" class="text-xs font-medium text-[#666d75] dark:text-[#8f8f8f] tabular-nums shrink-0">
        Menampilkan <?= (int) ($totalSessionsCount ?? count($courseSessions)) ?> sesi
    </span>
</div>

<div class="flex flex-col gap-3.5">
    <?php foreach ($courseSessions as $index => $session) :
        dlsRenderHistoryMateriSessionCard($session, (int) $index, $ctx);
    endforeach; ?>
</div>
<div id="historySessionEmpty" class="hidden rounded-xl border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] p-8 text-center">
    <p class="text-sm text-[#666d75] dark:text-[#8f8f8f]">Tidak ada sesi atau materi yang cocok.</p>
    <button type="button" id="historySessionResetBtn" class="mt-2 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] px-3 py-1.5 text-xs font-semibold text-[#25292e] dark:text-[#ededed] cursor-pointer">Reset Pencarian</button>
</div>
    <?php
    dlsRenderComponent('DX_LMS_M_Pagination', $dlsVars);
}
