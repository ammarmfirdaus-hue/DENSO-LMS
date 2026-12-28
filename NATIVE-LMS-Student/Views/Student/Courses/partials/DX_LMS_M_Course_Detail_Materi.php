<?php

/**
 * Course detail curriculum tree partial.
 */

// Renders a single material row inside the session tree.
function dlsRenderCourseDetailMaterialRow(array $session, array $material, int $mIndex, string $coursePublicId, bool $isLastTreeItem, string $doneIconCls): void
{
    $isLockedMat = ($material['status'] ?? '') === 'terkunci';
    $isDoneMat = ($material['status'] ?? '') === 'selesai';
    $matType = (string) ($material['type'] ?? 'article');
    $mIcon = match ($matType) {
        'video' => 'play_circle',
        'pdf' => 'picture_as_pdf',
        'image' => 'image',
        default => 'article',
    };
    $matHref = '?route=/student/learning&id=' . e($coursePublicId)
        . '&session_id=' . rawurlencode(publicSessionId($session['id']))
        . '&material_index=' . $mIndex;
    $iconCls = $isLockedMat ? 'text-[#8f8f8f]' : 'text-[#666d75] dark:text-[#b8b8b8]';
    if ($isDoneMat) {
        $iconCls = $doneIconCls;
    }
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
                    <span class="material-symbols-outlined shrink-0 text-[20px] <?= $iconCls ?>" aria-hidden="true">
                        <?= $isDoneMat ? 'check_circle' : $mIcon ?>
                    </span>
                    <div class="min-w-0 flex-1">
                        <p class="text-sm font-medium text-[#25292e] dark:text-[#ededed] leading-snug"><?= e((string) $material['title']) ?></p>
                        <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= e((string) ($material['duration'] ?? '-')) ?></p>
                    </div>
                    <?php if ($isDoneMat) : ?>
                    <span class="shrink-0 text-xs font-semibold <?= $doneIconCls ?>">Selesai</span>
                    <?php elseif ($isLockedMat) : ?>
                    <span class="material-symbols-outlined shrink-0 text-[18px] text-[#8f8f8f]" aria-hidden="true">lock</span>
                    <?php else : ?>
                    <span class="shrink-0 text-xs font-semibold text-[#d71920] dark:text-[#ff5f63]">Buka &rarr;</span>
                    <?php endif; ?>
                <?= $isLockedMat ? '</div>' : '</a>' ?>
                </div>
            </div>
    <?php
}

// Renders a quiz/posttest tree leaf inside a session card.
function dlsRenderCourseDetailQuizLeaf(array $opts, string $doneIconCls): void
{
    $isLocked = $opts['locked'];
    $isDone = $opts['done'];
    $href = $opts['href'];
    $evalAttr = $opts['eval_attr'];
    ?>
            <div class="dls-tree-item">
                <?php if (!$opts['is_last']) : ?>
                <span class="dls-tree-trunk" aria-hidden="true"></span>
                <?php endif; ?>
                <span class="dls-tree-branch" aria-hidden="true"></span>
                <span class="dls-tree-arrow" aria-hidden="true"></span>
                <div class="dls-tree-card">
                <?php if ($isLocked) : ?>
                <div aria-disabled="true" class="flex items-center gap-3 px-4 py-3 sm:px-5 opacity-55 cursor-not-allowed select-none">
                <?php else : ?>
                <a href="<?= e($href) ?>" <?= $evalAttr ?> class="flex items-center gap-3 px-4 py-3 sm:px-5 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                <?php endif; ?>
                    <span class="material-symbols-outlined shrink-0 text-[20px] <?= $isDone ? $doneIconCls : 'text-[#d71920] dark:text-[#ff5f63]' ?>" aria-hidden="true"><?= $opts['icon'] ?></span>
                    <div class="min-w-0 flex-1">
                        <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed] leading-snug"><?= e($opts['title']) ?></p>
                        <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= e($opts['subtitle']) ?></p>
                    </div>
                    <?php if ($isDone) : ?>
                    <span class="shrink-0 text-xs font-semibold <?= $doneIconCls ?>">Selesai</span>
                    <?php elseif (!$isLocked) : ?>
                    <span class="shrink-0 rounded-md bg-[#d71920] px-2.5 py-1 text-xs font-semibold text-white">Mulai</span>
                    <?php else : ?>
                    <span class="material-symbols-outlined shrink-0 text-[18px] text-[#8f8f8f]" aria-hidden="true">lock</span>
                    <?php endif; ?>
                <?= $isLocked ? '</div>' : '</a>' ?>
                </div>
            </div>
    <?php
}

// Resolves display badge styling and category label for a course session card.
function dlsResolveSessionCategoryMeta(string $sessCat): array
{
    if ($sessCat === 'pretest') {
        return ['bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300', 'Pretest'];
    }
    if ($sessCat === 'posttest') {
        return ['bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300', 'Posttest'];
    }
    return ['bg-[#e8eef5] text-[#173e67] dark:bg-blue-950/40 dark:text-blue-300', 'Modul'];
}

function dlsRenderCourseDetailSessionQuizLeaf(array $session, array $ctx, bool $isPretestSess, bool $isLast, string $doneIconCls): void
{
    $sessQuiz = is_array($session['session_quiz'] ?? null) ? $session['session_quiz'] : [];
    $sqCount = (int) ($sessQuiz['question_count'] ?? 0);
    $sqStatus = (string) ($sessQuiz['status'] ?? 'terkunci');
    $sqDone = $sqStatus === 'selesai';
    $sqLabel = $isPretestSess ? 'Pretest' : 'Quiz Modul';
    $sqSubtitle = $sqCount > 0 ? ($sqCount . ' Soal · KKM ' . (int) ($sessQuiz['passing_score'] ?? 75)) : 'Belum ada soal ' . $sqLabel;
    if ($sqDone) {
        $sqSubtitle .= $sessQuiz['score'] !== null ? ' · Nilai: ' . $sessQuiz['score'] : ' · Menunggu Penilaian';
    }
    $evalAttr = !$sqDone
        ? 'data-eval-start-link="true" data-eval-type="' . e($sqLabel) . '" data-max-warnings="' . (int) ($sessQuiz['max_tab_violations'] ?? 3) . '"'
        : '';
    dlsRenderCourseDetailQuizLeaf([
        'is_last' => $isLast,
        'locked' => $sqStatus === 'terkunci' || $sqCount === 0,
        'done' => $sqDone,
        'href' => '?route=/student/quiz&id=' . rawurlencode($ctx['course_public_id']) . '&type=quiz&quiz_id=' . (int) ($sessQuiz['quiz_id'] ?? 0),
        'eval_attr' => $evalAttr,
        'icon' => 'quiz',
        'title' => (string) ($sessQuiz['title'] ?? ($sqLabel . ' ' . $session['title'])),
        'subtitle' => $sqSubtitle,
    ], $doneIconCls);
}

// Renders the course-level post-test leaf row inside a posttest session tree.
function dlsRenderCourseDetailPosttestLeaf(array $ctx, bool $isLast, string $doneIconCls): void
{
    $ptDone = $ctx['quiz_status'] === 'selesai';
    $quizMeta = $ctx['quiz_meta'];
    $qCount = (int) $ctx['quiz_question_count'];
    $ptSubtitle = $qCount > 0 ? ($qCount . ' Soal Post Test') : 'Post Test belum tersedia';
    if ($ptDone) {
        $ptSubtitle .= ($quizMeta['score'] ?? null) !== null ? ' · Nilai: ' . $quizMeta['score'] : ' · Menunggu Penilaian';
    }
    $evalAttr = !$ptDone
        ? 'data-eval-start-link="true" data-eval-type="Post Test" data-max-warnings="' . (int) ($quizMeta['max_tab_violations'] ?? 3) . '"'
        : '';
    dlsRenderCourseDetailQuizLeaf([
        'is_last' => $isLast,
        'locked' => $ctx['quiz_status'] === 'terkunci',
        'done' => $ptDone,
        'href' => '?route=/student/quiz&id=' . rawurlencode($ctx['course_public_id']) . '&type=quiz',
        'eval_attr' => $evalAttr,
        'icon' => 'assignment_turned_in',
        'title' => (string) ($quizMeta['title'] ?? 'Post Test Evaluasi Akhir'),
        'subtitle' => $ptSubtitle,
    ], $doneIconCls);
}

// Renders the trailing session-quiz or posttest leaf inside a course session tree.
function dlsRenderCourseDetailTrailingQuiz(array $session, array $ctx, bool $isPretestSess, bool $hasSessQuizRow, bool $hasPosttestRow, bool $isLast, string $doneIconCls): void
{
    if ($hasSessQuizRow) {
        dlsRenderCourseDetailSessionQuizLeaf($session, $ctx, $isPretestSess, $isLast, $doneIconCls);
    } elseif ($hasPosttestRow) {
        dlsRenderCourseDetailPosttestLeaf($ctx, $isLast, $doneIconCls);
    }
}

// Renders one collapsible course session card with materials and quiz leaf.
function dlsRenderCourseDetailSessionCard(array $session, int $index, array $ctx, string $doneIconCls): void
{
    $sessCat = (string) ($session['session_category'] ?? 'modul');
    $isPretestSess = $sessCat === 'pretest';
    $isPosttestSess = $sessCat === 'posttest';
    $sessQuiz = is_array($session['session_quiz'] ?? null) ? $session['session_quiz'] : null;
    $sessMats = is_array($session['materials'] ?? null) ? $session['materials'] : [];
    $sessDoneCount = count(array_filter($sessMats, static fn ($sm): bool => ($sm['status'] ?? '') === 'selesai'));
    $sessTotalCount = count($sessMats);
    $sessStatus = (string) ($session['status'] ?? 'terkunci');
    $accId = 'sessBody_' . (int) $index;

    [$catBadgeCls, $catLabel] = dlsResolveSessionCategoryMeta($sessCat);
    $hasSessQuizRow = ($isPretestSess || ($sessQuiz && (int) ($sessQuiz['question_count'] ?? 0) > 0));
    $hasPosttestRow = (!$hasSessQuizRow && $isPosttestSess);
    $totalTreeItems = count($sessMats) + (($hasSessQuizRow || $hasPosttestRow) ? 1 : 0);
    $treeIdx = 0;
    ?>
    <div class="course-session-card rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] overflow-hidden transition">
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
                    <span class="rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide <?= $catBadgeCls ?>">
                        <?= $catLabel ?>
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

        <div id="<?= $accId ?>" class="dls-tree-body">
            <div class="dls-tree-list">
            <?php foreach ($sessMats as $mIndex => $material) :
                $treeIdx++;
                dlsRenderCourseDetailMaterialRow($session, $material, (int) $mIndex, $ctx['course_public_id'], $treeIdx === $totalTreeItems, $doneIconCls);
            endforeach;
            dlsRenderCourseDetailTrailingQuiz($session, $ctx, $isPretestSess, $hasSessQuizRow, $hasPosttestRow, ($treeIdx + 1) === $totalTreeItems, $doneIconCls); ?>
            </div>
        </div>
    </div>
    <?php
}

// Renders the course sessions accordion list and search bar.
function dlsRenderPartialDxLmsMCourseDetailMateri(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    if (empty($courseSessions)) :
        ?>
<div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-10 text-center">
    <span class="material-symbols-outlined text-[36px] text-[#8f8f8f] mb-2" aria-hidden="true">hourglass_empty</span>
    <p class="text-sm text-[#666d75] dark:text-[#8f8f8f]">Sesi belum tersedia untuk course ini.</p>
</div>
        <?php
        return;
    endif;

    $doneIconCls = 'text-emerald-600 dark:text-emerald-400';
    $ctx = [
        'course_public_id' => (string) ($coursePublicId ?? ''),
        'quiz_status' => (string) ($quizStatus ?? 'terkunci'),
        'quiz_meta' => $quizMeta ?? [],
        'quiz_question_count' => (int) ($quizQuestionCount ?? 0),
    ];
    ?>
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
        Menampilkan <?= (int) ($totalSessionsCount ?? count($courseSessions)) ?> sesi
    </span>
</div>

<div class="flex flex-col gap-3.5" id="courseSessionsContainer">
    <?php foreach ($courseSessions as $index => $session) :
        dlsRenderCourseDetailSessionCard($session, (int) $index, $ctx, $doneIconCls);
    endforeach; ?>
</div>
<div id="courseSessionEmpty" class="hidden rounded-xl border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] p-8 text-center">
    <p class="text-sm text-[#666d75] dark:text-[#8f8f8f]">Tidak ada sesi atau materi yang cocok.</p>
    <button type="button" id="courseSessionResetBtn" class="mt-2 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] px-3 py-1.5 text-xs font-semibold text-[#25292e] dark:text-[#ededed] cursor-pointer">Reset Pencarian</button>
</div>
    <?php
    dlsRenderComponent('DX_LMS_M_Pagination', $dlsVars);
}
