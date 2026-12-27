<?php
/**
 * @var int $totalSessionsCount
 * @var mixed $courseSessions
 * @var string $coursePublicId
 * @var mixed $quizStatus
 * @var mixed $quizMeta
 * @var int $quizQuestionCount
 */
if (!empty($courseSessions)) : ?>
<!-- Spacious Non-Sticky Search Bar (Generous spacing above & below) -->
<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 pb-2">
    <div class="relative flex-1 max-w-md dls-course-material-search">
        <span class="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[18px] text-[#8f8f8f]" aria-hidden="true">search</span>
        <input id="courseMaterialSearch"
               type="search"
               aria-label="Cari sesi atau materi"
               placeholder="Cari sesi atau judul materi..."
               class="h-11 w-full rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] pl-10 pr-4 text-sm text-[#25292e] dark:text-[#ededed] placeholder:text-[#8f8f8f] transition focus:border-[#d71920]">
    </div>
    <span id="courseSessionMatchCount" class="text-xs font-medium text-[#666d75] dark:text-[#8f8f8f] tabular-nums shrink-0">
        Menampilkan <?= $totalSessionsCount ?> sesi
    </span>
</div>

<!-- Collapsible Session Cards -->
<div class="flex flex-col gap-3.5" id="courseSessionsContainer">
    <?php foreach ($courseSessions as $index => $session) :
        $sessCat = (string) ($session['session_category'] ?? 'modul');
        $isPretestSess = $sessCat === 'pretest';
        $isPosttestSess = $sessCat === 'posttest';
        $sessQuiz = is_array($session['session_quiz'] ?? null) ? $session['session_quiz'] : null;
        $sessMats = is_array($session['materials'] ?? null) ? $session['materials'] : [];
        $sessDoneCount = 0;
        foreach ($sessMats as $sm) {
            if (($sm['status'] ?? '') === 'selesai') {
                $sessDoneCount++;
            }
        }
        $sessTotalCount = count($sessMats);
        $sessStatus = (string) ($session['status'] ?? 'terkunci');
        $accId = 'sessBody_' . (int) $index;
        ?>
    <div class="course-session-card rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] overflow-hidden transition">
        <!-- Accordion Header -->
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
                    <span class="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide <?= $isPretestSess ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300' : ($isPosttestSess ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-[#e8eef5] text-[#173e67] dark:bg-blue-950/40 dark:text-blue-300') ?>">
                        <?= $isPretestSess ? 'Pretest' : ($isPosttestSess ? 'Posttest' : 'Modul') ?>
                    </span>
                    <?php if ($sessTotalCount > 0) : ?>
                    <span class="text-[11px] text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= $sessDoneCount ?>/<?= $sessTotalCount ?> materi</span>
                    <?php endif; ?>
                </div>
                <h2 class="text-[15px] font-bold text-[#25292e] dark:text-[#ededed] leading-snug">
                    <?= e((string) $session['title']) ?>
                </h2>
            </div>

            <div class="flex items-center gap-2 shrink-0">
                <?php if ($sessStatus === 'selesai') : ?>
                <span class="hidden sm:inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Selesai</span>
                <?php elseif ($sessStatus === 'sedang_dipelajari') : ?>
                <span class="hidden sm:inline-flex items-center gap-1 rounded-md bg-[#fff1f2] dark:bg-red-950/40 px-2 py-0.5 text-[11px] font-semibold text-[#d71920] dark:text-[#ff5f63]">Berjalan</span>
                <?php else : ?>
                <span class="hidden sm:inline-flex items-center gap-1 rounded-md bg-[#f3f1ee] dark:bg-[#242424] px-2 py-0.5 text-[11px] font-medium text-[#666d75] dark:text-[#8f8f8f]">Terkunci</span>
                <?php endif; ?>
                <span id="<?= $accId ?>_chev" class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-[#b8b8b8] transition-transform" aria-hidden="true">expand_more</span>
            </div>
        </button>

        <!-- Session Rows with Tree Connector |__> -->
        <?php
        $hasSessQuizRow = ($isPretestSess || ($sessQuiz && (int) ($sessQuiz['question_count'] ?? 0) > 0));
        $hasPosttestRow = (!$hasSessQuizRow && $isPosttestSess);
        $totalTreeItems = count($sessMats) + ($hasSessQuizRow || $hasPosttestRow ? 1 : 0);
        $treeIdx = 0;
        ?>
        <div id="<?= $accId ?>" class="dls-tree-body">
            <div class="dls-tree-list">
            <?php foreach ($sessMats as $mIndex => $material) :
                $treeIdx++;
                $isLastTreeItem = ($treeIdx === $totalTreeItems);
                $isLockedMat = ($material['status'] ?? '') === 'terkunci';
                $isDoneMat = ($material['status'] ?? '') === 'selesai';
                $matType = (string) ($material['type'] ?? 'article');
                $mIcon = $matType === 'video' ? 'play_circle' : ($matType === 'pdf' ? 'picture_as_pdf' : ($matType === 'image' ? 'image' : 'article'));
                $matHref = '?route=/student/learning&id=' . e($coursePublicId) . '&session_id=' . rawurlencode(publicSessionId($session['id'])) . '&material_index=' . $mIndex;
                ?>
            <div class="dls-tree-item">
                <?php if (!$isLastTreeItem) : ?>
                <span class="dls-tree-trunk" aria-hidden="true"></span>
                <?php endif; ?>
                <span class="dls-tree-branch" aria-hidden="true"></span>
                <span class="dls-tree-arrow" aria-hidden="true"></span>
                <div class="dls-tree-card">
                <?php if ($isLockedMat) : ?>
                <div aria-disabled="true" class="flex items-center gap-3 px-4 py-3 sm:px-5 opacity-55 cursor-not-allowed select-none">
                <?php else : ?>
                <a href="<?= e($matHref) ?>" class="flex items-center gap-3 px-4 py-3 sm:px-5 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                <?php endif; ?>
                    <span class="material-symbols-outlined shrink-0 text-[20px] <?= $isDoneMat ? 'text-emerald-600 dark:text-emerald-400' : ($isLockedMat ? 'text-[#8f8f8f]' : 'text-[#666d75] dark:text-[#b8b8b8]') ?>" aria-hidden="true">
                        <?= $isDoneMat ? 'check_circle' : $mIcon ?>
                    </span>
                    <div class="min-w-0 flex-1">
                        <p class="text-sm font-medium text-[#25292e] dark:text-[#ededed] leading-snug"><?= e((string) $material['title']) ?></p>
                        <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= e((string) ($material['duration'] ?? '-')) ?></p>
                    </div>
                    <?php if ($isDoneMat) : ?>
                    <span class="shrink-0 text-xs font-semibold text-emerald-600 dark:text-emerald-400">Selesai</span>
                    <?php elseif ($isLockedMat) : ?>
                    <span class="material-symbols-outlined shrink-0 text-[18px] text-[#8f8f8f]" aria-hidden="true">lock</span>
                    <?php else : ?>
                    <span class="shrink-0 text-xs font-semibold text-[#d71920] dark:text-[#ff5f63]">Buka &rarr;</span>
                    <?php endif; ?>
                <?= $isLockedMat ? '</div>' : '</a>' ?>
                </div>
            </div>
            <?php endforeach; ?>

            <?php if ($hasSessQuizRow) :
                $treeIdx++;
                $isLastTreeItem = ($treeIdx === $totalTreeItems);
                $sqCount = (int) ($sessQuiz['question_count'] ?? 0);
                $sqStatus = (string) ($sessQuiz['status'] ?? 'terkunci');
                $sqLocked = $sqStatus === 'terkunci' || $sqCount === 0;
                $sqDone = $sqStatus === 'selesai';
                $sqLabel = $isPretestSess ? 'Pretest' : 'Quiz Modul';
                $sqHref = '?route=/student/quiz&id=' . rawurlencode($coursePublicId) . '&type=quiz&quiz_id=' . (int) ($sessQuiz['quiz_id'] ?? 0);
                ?>
            <div class="dls-tree-item">
                <?php if (!$isLastTreeItem) : ?>
                <span class="dls-tree-trunk" aria-hidden="true"></span>
                <?php endif; ?>
                <span class="dls-tree-branch" aria-hidden="true"></span>
                <span class="dls-tree-arrow" aria-hidden="true"></span>
                <div class="dls-tree-card">
                <?php if ($sqLocked) : ?>
                <div aria-disabled="true" class="flex items-center gap-3 px-4 py-3 sm:px-5 opacity-55 cursor-not-allowed select-none">
                <?php else : ?>
                <a href="<?= e($sqHref) ?>" <?= !$sqDone ? 'data-eval-start-link="true" data-eval-type="' . e($sqLabel) . '" data-max-warnings="' . (int) ($sessQuiz['max_tab_violations'] ?? 3) . '"' : '' ?> class="flex items-center gap-3 px-4 py-3 sm:px-5 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                <?php endif; ?>
                    <span class="material-symbols-outlined shrink-0 text-[20px] <?= $sqDone ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#d71920] dark:text-[#ff5f63]' ?>" aria-hidden="true">quiz</span>
                    <div class="min-w-0 flex-1">
                        <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed] leading-snug"><?= e((string) ($sessQuiz['title'] ?? ($sqLabel . ' ' . $session['title']))) ?></p>
                        <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">
                            <?= $sqCount > 0 ? ($sqCount . ' Soal · KKM ' . (int) ($sessQuiz['passing_score'] ?? 75)) : 'Belum ada soal ' . $sqLabel ?>
                            <?= $sqDone ? ($sessQuiz['score'] !== null ? ' · Nilai: ' . e((string) $sessQuiz['score']) : ' · Menunggu Penilaian') : '' ?>
                        </p>
                    </div>
                    <?php if ($sqDone) : ?>
                    <span class="shrink-0 text-xs font-semibold text-emerald-600 dark:text-emerald-400">Selesai</span>
                    <?php elseif (!$sqLocked) : ?>
                    <span class="shrink-0 rounded-md bg-[#d71920] px-2.5 py-1 text-xs font-semibold text-white">Mulai</span>
                    <?php else : ?>
                    <span class="material-symbols-outlined shrink-0 text-[18px] text-[#8f8f8f]" aria-hidden="true">lock</span>
                    <?php endif; ?>
                <?= $sqLocked ? '</div>' : '</a>' ?>
                </div>
            </div>
            <?php elseif ($hasPosttestRow) :
                $treeIdx++;
                $isLastTreeItem = ($treeIdx === $totalTreeItems);
                $ptLocked = $quizStatus === 'terkunci';
                $ptDone = $quizStatus === 'selesai';
                ?>
            <div class="dls-tree-item">
                <?php if (!$isLastTreeItem) : ?>
                <span class="dls-tree-trunk" aria-hidden="true"></span>
                <?php endif; ?>
                <span class="dls-tree-branch" aria-hidden="true"></span>
                <span class="dls-tree-arrow" aria-hidden="true"></span>
                <div class="dls-tree-card">
                <?php if ($ptLocked) : ?>
                <div aria-disabled="true" class="flex items-center gap-3 px-4 py-3 sm:px-5 opacity-55 cursor-not-allowed select-none">
                <?php else : ?>
                <a href="?route=/student/quiz&amp;id=<?= e($coursePublicId) ?>&amp;type=quiz" <?= !$ptDone ? 'data-eval-start-link="true" data-eval-type="Post Test" data-max-warnings="' . (int) ($quizMeta['max_tab_violations'] ?? 3) . '"' : '' ?> class="flex items-center gap-3 px-4 py-3 sm:px-5 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                <?php endif; ?>
                    <span class="material-symbols-outlined shrink-0 text-[20px] <?= $ptDone ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#d71920] dark:text-[#ff5f63]' ?>" aria-hidden="true">assignment_turned_in</span>
                    <div class="min-w-0 flex-1">
                        <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed] leading-snug"><?= e((string) ($quizMeta['title'] ?? 'Post Test Evaluasi Akhir')) ?></p>
                        <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">
                            <?= $quizQuestionCount > 0 ? ($quizQuestionCount . ' Soal Post Test') : 'Post Test belum tersedia' ?>
                            <?= $ptDone ? (($quizMeta['score'] ?? null) !== null ? ' · Nilai: ' . e((string) $quizMeta['score']) : ' · Menunggu Penilaian') : '' ?>
                        </p>
                    </div>
                    <?php if ($ptDone) : ?>
                    <span class="shrink-0 text-xs font-semibold text-emerald-600 dark:text-emerald-400">Selesai</span>
                    <?php elseif (!$ptLocked) : ?>
                    <span class="shrink-0 rounded-md bg-[#d71920] px-2.5 py-1 text-xs font-semibold text-white">Mulai</span>
                    <?php else : ?>
                    <span class="material-symbols-outlined shrink-0 text-[18px] text-[#8f8f8f]" aria-hidden="true">lock</span>
                    <?php endif; ?>
                <?= $ptLocked ? '</div>' : '</a>' ?>
                </div>
            </div>
            <?php endif; ?>
            </div>
        </div>
    </div>
    <?php endforeach; ?>
</div>
<div id="courseSessionEmpty" class="hidden rounded-xl border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] p-8 text-center">
    <p class="text-sm text-[#666d75] dark:text-[#8f8f8f]">Tidak ada sesi atau materi yang cocok.</p>
    <button type="button" id="courseSessionResetBtn" class="mt-2 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] px-3 py-1.5 text-xs font-semibold text-[#25292e] dark:text-[#ededed] cursor-pointer">Reset Pencarian</button>
</div>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Pagination.php'; ?>
<?php else : ?>
<div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-10 text-center">
    <span class="material-symbols-outlined text-[36px] text-[#8f8f8f] mb-2" aria-hidden="true">hourglass_empty</span>
    <p class="text-sm text-[#666d75] dark:text-[#8f8f8f]">Sesi belum tersedia untuk course ini.</p>
</div>
<?php endif; ?>

