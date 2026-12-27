<?php
/**
 * @var int $totalSessionsCount
 * @var mixed $courseSessions
 * @var callable $formatLocalDateTime
 * @var string $coursePublicId
 * @var mixed $evalByQuizId
 * @var mixed $course
 * @var mixed $postTestEval
 */
if (!empty($courseSessions)) : ?>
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
        Menampilkan <?= $totalSessionsCount ?> sesi
    </span>
</div>

<div class="flex flex-col gap-3.5">
    <?php foreach ($courseSessions as $index => $session) :
        $sessCat = strtolower((string) ($session['session_category'] ?? 'modul'));
        $sessCatBadge = $sessCat === 'pretest'
            ? ['label' => 'Pretest', 'cls' => 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300']
            : ($sessCat === 'posttest'
                ? ['label' => 'Post Test', 'cls' => 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300']
                : ['label' => 'Modul', 'cls' => 'bg-[#e8eef5] text-[#173e67] dark:bg-blue-950/40 dark:text-blue-300']);
        $sessionQuiz = $session['session_quiz'] ?? null;
        $hasSessionQuiz = is_array($sessionQuiz) && (int) ($sessionQuiz['question_count'] ?? 0) > 0;
        $sessionMaterials = is_array($session['materials'] ?? null) ? $session['materials'] : [];
        $accId = 'histSessBody_' . (int) $index;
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
                $icon = $mType === 'video' ? 'play_circle' : ($mType === 'pdf' ? 'picture_as_pdf' : ($mType === 'image' ? 'image' : 'article'));
                $matDoneTime = $formatLocalDateTime($material['completed_at'] ?? null);
                ?>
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
            <?php endforeach; ?>

            <?php if ($hasSessionQuiz) :
                $sqId = (int) ($sessionQuiz['quiz_id'] ?? 0);
                $sqEval = $evalByQuizId[$sqId] ?? null;
                $sqReleased = !empty($sqEval['score_released']);
                $sqScoreText = $sqReleased
                    ? ('Skor: ' . number_format((float) ($sqEval['score'] ?? 0), 2, ',', '.') . ' / 100')
                    : (!empty($sqEval['has_attempt']) || !empty($sessionQuiz['attempt_id']) ? 'Menunggu Koreksi & Publikasi' : 'Belum dikerjakan');
                ?>
            <a href="?route=/student/quiz&amp;id=<?= e($coursePublicId) ?>&amp;type=quiz&amp;quiz_id=<?= $sqId ?>"
               class="flex items-center gap-3 px-4 py-3 sm:px-5 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                <span class="material-symbols-outlined shrink-0 text-[20px] <?= $sqReleased ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400' ?>" aria-hidden="true">quiz</span>
                <div class="min-w-0 flex-1">
                    <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed] leading-snug"><?= e((string) ($sessionQuiz['title'] ?? ($sessCat === 'pretest' ? 'Pretest' : 'Quiz Modul'))) ?></p>
                    <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= (int) ($sessionQuiz['question_count'] ?? 0) ?> Soal &middot; <?= e($sqScoreText) ?></p>
                </div>
                <span class="hidden sm:inline shrink-0 text-xs font-semibold text-[#d71920] dark:text-[#ff5f63]">Lihat Detail &rarr;</span>
            </a>
            <?php elseif ($sessCat === 'posttest' && !empty($course['quiz']['has_quiz'])) :
                $ptId = (int) ($course['quiz']['quiz_id'] ?? 0);
                $ptEval = $evalByQuizId[$ptId] ?? $postTestEval;
                $ptReleased = !empty($ptEval['score_released']);
                $ptScoreText = $ptReleased
                    ? ('Skor: ' . number_format((float) ($ptEval['score'] ?? 0), 2, ',', '.') . ' / 100')
                    : (!empty($ptEval['has_attempt']) ? 'Menunggu Koreksi & Publikasi' : 'Belum dikerjakan');
                ?>
            <a href="?route=/student/quiz&amp;id=<?= e($coursePublicId) ?>&amp;type=quiz<?= $ptId > 0 ? '&amp;quiz_id=' . $ptId : '' ?>"
               class="flex items-center gap-3 px-4 py-3 sm:px-5 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                <span class="material-symbols-outlined shrink-0 text-[20px] <?= $ptReleased ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400' ?>" aria-hidden="true">assignment_turned_in</span>
                <div class="min-w-0 flex-1">
                    <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed] leading-snug"><?= e((string) ($course['quiz']['title'] ?? 'Post Test Course')) ?></p>
                    <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= (int) ($course['quiz']['question_count'] ?? 0) ?> Soal &middot; <?= e($ptScoreText) ?></p>
                </div>
                <span class="hidden sm:inline shrink-0 text-xs font-semibold text-[#d71920] dark:text-[#ff5f63]">Lihat Detail &rarr;</span>
            </a>
            <?php elseif (empty($sessionMaterials)) : ?>
            <div class="px-4 py-3 sm:px-5 text-xs text-[#666d75] dark:text-[#8f8f8f]">Tidak ada konten materi pada sesi ini.</div>
            <?php endif; ?>
        </div>
    </div>
    <?php endforeach; ?>
</div>
<div id="historySessionEmpty" class="hidden rounded-xl border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] p-8 text-center">
    <p class="text-sm text-[#666d75] dark:text-[#8f8f8f]">Tidak ada sesi atau materi yang cocok.</p>
    <button type="button" id="historySessionResetBtn" class="mt-2 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] px-3 py-1.5 text-xs font-semibold text-[#25292e] dark:text-[#ededed] cursor-pointer">Reset Pencarian</button>
</div>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Pagination.php'; ?>
<?php else : ?>
<div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-10 text-center">
    <span class="material-symbols-outlined text-[36px] text-[#8f8f8f] mb-2" aria-hidden="true">menu_book</span>
    <p class="text-sm text-[#666d75] dark:text-[#8f8f8f]">Materi course belum tersedia.</p>
</div>
<?php endif; ?>

