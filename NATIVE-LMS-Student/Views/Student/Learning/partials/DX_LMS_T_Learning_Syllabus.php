<?php

/**
 * Syllabus & Curriculum drawer/sidebar partial for Student Learning.
 */

// Renders one locked or clickable syllabus material link item.
function dlsRenderLearningSyllabusMaterialItem(array $outlineMat, array $outlineSession, int $mIdx, bool $isCurrentSession, int $materialIndex, string $coursePublicId): void
{
    $matStatus = (string) ($outlineMat['status'] ?? 'belum_dimulai');
    $isCurrentMat = $isCurrentSession && $mIdx === $materialIndex;
    $isDoneMat = $matStatus === 'selesai';
    $matMin = max(0, (int) ($outlineMat['min_read_minutes'] ?? 1));
    $matUrl = '?route=/student/learning&id=' . rawurlencode($coursePublicId)
        . '&session_id=' . rawurlencode(publicSessionId((string) ($outlineSession['id'] ?? '')))
        . '&material_index=' . $mIdx;
    $matTypeLower = strtolower((string) ($outlineMat['type'] ?? 'text'));
    $matIcon = match ($matTypeLower) {
        'video' => 'play_circle',
        'pdf' => 'picture_as_pdf',
        'image' => 'image',
        'audio' => 'headphones',
        'link' => 'link',
        default => 'article',
    };
    $matTitleStr = (string) ($outlineMat['title'] ?? 'Materi');
    $matMetaLabel = match ($matTypeLower) {
        'video' => 'Video',
        'pdf' => 'PDF',
        'image' => 'Gambar',
        default => 'Bacaan',
    };
    $minSuffix = $matMin > 0 ? ' &middot; ' . $matMin . ' mnt' : '';

    if ($matStatus === 'terkunci') : ?>
                <div aria-disabled="true" data-mat-title="<?= e(strtolower($matTitleStr)) ?>" class="curriculum-mat-item flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] text-[#8f8f8f] opacity-60 cursor-not-allowed select-none">
                    <span class="material-symbols-outlined text-[17px] mt-0.5 shrink-0" aria-hidden="true">lock</span>
                    <div class="min-w-0 flex-1">
                        <p class="line-clamp-2 leading-snug font-medium"><?= e($matTitleStr) ?></p>
                        <p class="mt-0.5 text-[11px] tabular-nums"><?= $matMetaLabel . $minSuffix ?> &middot; Terkunci</p>
                    </div>
                </div>
        <?php
        return;
    endif;

    $linkCls = $isCurrentMat ? 'curriculum-item-active font-semibold' : 'text-[#25292e] dark:text-[#d4d4d4] hover:bg-[#f3f1ee] dark:hover:bg-[#242424]';
    $metaCls = $isCurrentMat ? 'text-[#d71920]/85 dark:text-[#ff8589]' : 'text-[#666d75] dark:text-[#8f8f8f]';
    $iconCls = $isCurrentMat ? 'text-[#d71920] dark:text-[#ff5f63]' : 'text-[#666d75] dark:text-[#8f8f8f]';
    ?>
                <a href="<?= e($matUrl) ?>"
                   data-mat-title="<?= e(strtolower($matTitleStr)) ?>"
                    <?= $isCurrentMat ? 'data-curriculum-active="true" aria-current="page"' : '' ?>
                   class="curriculum-mat-item flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] transition <?= $linkCls ?>">
                    <?php if ($isDoneMat) : ?>
                    <span class="material-symbols-outlined text-[17px] text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" style="font-variation-settings:'FILL' 1;" aria-hidden="true">check_circle</span>
                    <?php else : ?>
                    <span class="material-symbols-outlined text-[17px] <?= $iconCls ?> mt-0.5 shrink-0" aria-hidden="true"><?= $matIcon ?></span>
                    <?php endif; ?>
                    <div class="min-w-0 flex-1">
                        <p class="line-clamp-2 leading-snug"><?= e($matTitleStr) ?></p>
                        <p class="mt-0.5 text-[11px] tabular-nums flex items-center gap-1.5 <?= $metaCls ?>">
                            <span><?= $matMetaLabel . $minSuffix ?></span>
                            <?php if ($isCurrentMat) : ?>
                            <span class="font-semibold">&middot; Sedang dibuka</span>
                            <?php elseif ($isDoneMat) : ?>
                            <span class="text-emerald-600 dark:text-emerald-400 font-semibold">&middot; Selesai</span>
                            <?php endif; ?>
                        </p>
                    </div>
                </a>
    <?php
}

// Renders one locked, unlocked, or completed quiz/pretest/posttest item inside a syllabus session.
function dlsRenderLearningSyllabusQuizItem(array $item): void
{
    $titleStr = (string) ($item['title'] ?? 'Evaluasi');
    $subtitleStr = (string) ($item['subtitle'] ?? '');
    $isLocked = !empty($item['locked']);
    $isDone = !empty($item['done']);
    $iconName = (string) ($item['icon'] ?? 'quiz');
    $badgeLabel = (string) ($item['badge_label'] ?? '');
    $badgeCls = (string) ($item['badge_cls'] ?? 'bg-[#fff1f2] text-[#d71920] dark:bg-red-950/40 dark:text-[#ff5f63]');

    if ($isLocked) : ?>
                <div aria-disabled="true" data-mat-title="<?= e(strtolower($titleStr . ' ' . $badgeLabel)) ?>" class="curriculum-mat-item flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] text-[#8f8f8f] opacity-65 cursor-not-allowed select-none">
                    <span class="material-symbols-outlined text-[17px] mt-0.5 shrink-0" aria-hidden="true">lock</span>
                    <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center gap-1.5 mb-0.5">
                            <?php if ($badgeLabel !== '') : ?>
                            <span class="rounded px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide <?= $badgeCls ?>"><?= e($badgeLabel) ?></span>
                            <?php endif; ?>
                            <p class="line-clamp-2 leading-snug font-medium"><?= e($titleStr) ?></p>
                        </div>
                        <p class="mt-0.5 text-[11px] tabular-nums"><?= e($subtitleStr) ?> &middot; Terkunci</p>
                    </div>
                </div>
        <?php
        return;
    endif;

    $href = (string) ($item['href'] ?? '#');
    $evalAttr = (string) ($item['eval_attr'] ?? '');
    ?>
                <a href="<?= e($href) ?>"
                    <?= $evalAttr ?>
                   data-mat-title="<?= e(strtolower($titleStr . ' ' . $badgeLabel)) ?>"
                   class="curriculum-mat-item flex items-start gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] text-[#25292e] dark:text-[#d4d4d4] hover:bg-[#f3f1ee] dark:hover:bg-[#242424] transition">
                    <?php if ($isDone) : ?>
                    <span class="material-symbols-outlined text-[17px] text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" style="font-variation-settings:'FILL' 1;" aria-hidden="true">check_circle</span>
                    <?php else : ?>
                    <span class="material-symbols-outlined text-[17px] text-[#d71920] dark:text-[#ff5f63] mt-0.5 shrink-0" aria-hidden="true"><?= e($iconName) ?></span>
                    <?php endif; ?>
                    <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center gap-1.5 mb-0.5">
                            <?php if ($badgeLabel !== '') : ?>
                            <span class="rounded px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide <?= $badgeCls ?>"><?= e($badgeLabel) ?></span>
                            <?php endif; ?>
                            <p class="line-clamp-2 leading-snug font-medium"><?= e($titleStr) ?></p>
                        </div>
                        <p class="mt-0.5 text-[11px] tabular-nums flex items-center gap-1.5 text-[#666d75] dark:text-[#8f8f8f]">
                            <span><?= e($subtitleStr) ?></span>
                            <?php if ($isDone) : ?>
                            <span class="text-emerald-600 dark:text-emerald-400 font-semibold">&middot; Selesai</span>
                            <?php endif; ?>
                        </p>
                    </div>
                </a>
    <?php
}

// Builds a syllabus entry for a session-level Pretest or Quiz Modul.
function dlsBuildSessionQuizSyllabusEntry(array $outlineSession, array $sessQuiz, bool $isPretestSess, string $coursePublicId): array
{
    $sqCount = (int) ($sessQuiz['question_count'] ?? 0);
    $sqStatus = (string) ($sessQuiz['status'] ?? 'terkunci');
    $sqDone = $sqStatus === 'selesai';
    $sqLabel = $isPretestSess ? 'Pretest' : 'Quiz Modul';
    $sqSub = $sqCount > 0 ? ($sqCount . ' Soal') : ('Belum ada soal ' . $sqLabel);
    if ($sqDone && ($sessQuiz['score'] ?? null) !== null) {
        $sqSub .= ' · Nilai: ' . $sessQuiz['score'];
    }
    $evalAttr = $sqDone
        ? ''
        : 'data-eval-start-link="true" data-eval-type="' . e($sqLabel) . '" data-max-warnings="' . (int) ($sessQuiz['max_tab_violations'] ?? 3) . '"';
    return [
        'done' => $sqDone,
        'locked' => $sqStatus === 'terkunci' || $sqCount === 0,
        'icon' => 'quiz',
        'badge_label' => $sqLabel,
        'badge_cls' => $isPretestSess
            ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
            : 'bg-[#e8eef5] text-[#173e67] dark:bg-blue-950/40 dark:text-blue-300',
        'title' => (string) ($sessQuiz['title'] ?? ($sqLabel . ' ' . ($outlineSession['title'] ?? ''))),
        'subtitle' => $sqSub,
        'href' => '?route=/student/quiz&id=' . rawurlencode($coursePublicId) . '&type=quiz&quiz_id=' . (int) ($sessQuiz['quiz_id'] ?? 0),
        'eval_attr' => $evalAttr,
    ];
}

// Builds a syllabus entry for the course Post Test session.
function dlsBuildPostTestSyllabusEntry(array $outlineSession, array $course, string $coursePublicId): array
{
    $postQuiz = is_array($course['quiz'] ?? null) ? $course['quiz'] : [];
    $ptQCount = (int) ($postQuiz['question_count'] ?? count(is_array($postQuiz['questions'] ?? null) ? $postQuiz['questions'] : []));
    $ptStatus = (string) ($postQuiz['status'] ?? 'terkunci');
    $ptDone = $ptStatus === 'selesai';
    $ptSub = $ptQCount > 0 ? ($ptQCount . ' Soal Post Test') : 'Belum ada soal Post Test';
    if ($ptDone && ($postQuiz['score'] ?? null) !== null) {
        $ptSub .= ' · Nilai: ' . $postQuiz['score'];
    }
    $ptEvalAttr = $ptDone
        ? ''
        : 'data-eval-start-link="true" data-eval-type="Post Test" data-max-warnings="' . (int) ($postQuiz['max_tab_violations'] ?? 3) . '"';
    return [
        'done' => $ptDone,
        'locked' => $ptStatus === 'terkunci' || $ptQCount === 0,
        'icon' => 'assignment_turned_in',
        'badge_label' => 'Post Test',
        'badge_cls' => 'bg-[#fff1f2] text-[#d71920] dark:bg-red-950/40 dark:text-[#ff5f63]',
        'title' => (string) ($postQuiz['title'] ?? ($outlineSession['title'] ?? 'Post Test Evaluasi Akhir')),
        'subtitle' => $ptSub,
        'href' => '?route=/student/quiz&id=' . rawurlencode($coursePublicId) . '&type=quiz',
        'eval_attr' => $ptEvalAttr,
    ];
}

// Resolves trailing Pretest, Quiz Modul, or Post Test metadata for a syllabus session.
function dlsResolveLearningSyllabusQuizEntry(array $outlineSession, array $course, string $coursePublicId): ?array
{
    $sessCat = strtolower((string) ($outlineSession['session_category'] ?? 'modul'));
    $isPretestSess = $sessCat === 'pretest';
    $sessQuiz = is_array($outlineSession['session_quiz'] ?? null) ? $outlineSession['session_quiz'] : [];
    $hasSessQuiz = !empty($sessQuiz['quiz_id']) && ((int) ($sessQuiz['question_count'] ?? 0) > 0 || $isPretestSess);

    if ($hasSessQuiz) {
        return dlsBuildSessionQuizSyllabusEntry($outlineSession, $sessQuiz, $isPretestSess, $coursePublicId);
    }
    if ($sessCat === 'posttest') {
        return dlsBuildPostTestSyllabusEntry($outlineSession, $course, $coursePublicId);
    }
    return null;
}

// Renders a single syllabus session <details> group with material and evaluation links.
function dlsRenderLearningSyllabusSession(array $outlineSession, int $sIdx, mixed $activeSessionId, int $materialIndex, string $coursePublicId, array $course): void
{
    $isCurrentSession = (string) ($outlineSession['id'] ?? '') === (string) $activeSessionId;
    $sessionMats = is_array($outlineSession['materials'] ?? null) ? $outlineSession['materials'] : [];
    $quizEntry = dlsResolveLearningSyllabusQuizEntry($outlineSession, $course, $coursePublicId);
    $sessDoneCount = count(array_filter($sessionMats, static fn ($m): bool => ($m['status'] ?? '') === 'selesai'));
    $sessTotalCount = count($sessionMats);
    if ($quizEntry !== null) {
        $sessTotalCount++;
        if (!empty($quizEntry['done'])) {
            $sessDoneCount++;
        }
    }
    $sessAllDone = $sessTotalCount > 0 && $sessDoneCount === $sessTotalCount;
    $sessBadgeCls = $sessAllDone
        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
        : 'bg-[#f3f1ee] text-[#666d75] dark:bg-[#2a2a2a] dark:text-[#b8b8b8]';
    ?>
        <details <?= $isCurrentSession ? 'open' : '' ?> class="group curriculum-session-group" data-session-title="<?= e(strtolower((string) ($outlineSession['title'] ?? ''))) ?>">
            <summary class="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 hover:bg-[#f8f7f5] dark:hover:bg-[#242424] select-none transition">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2 mb-0.5">
                        <span class="text-[10.5px] font-bold uppercase tracking-wider text-[#666d75] dark:text-[#8f8f8f] tabular-nums">Sesi <?= str_pad((string) ($sIdx + 1), 2, '0', STR_PAD_LEFT) ?></span>
                        <span class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums <?= $sessBadgeCls ?>">
                            <?= $sessDoneCount ?>/<?= $sessTotalCount ?>
                        </span>
                    </div>
                    <p class="text-[13px] font-semibold text-[#25292e] dark:text-[#ededed] truncate"><?= e((string) ($outlineSession['title'] ?? 'Sesi')) ?></p>
                </div>
                <span class="material-symbols-outlined text-[18px] text-[#8f8f8f] transition-transform duration-150 group-open:rotate-180 shrink-0" aria-hidden="true">expand_more</span>
            </summary>

            <div class="pb-2.5 pt-0.5 space-y-1 px-2.5">
                <?php foreach ($sessionMats as $mIdx => $outlineMat) {
                    dlsRenderLearningSyllabusMaterialItem($outlineMat, $outlineSession, (int) $mIdx, $isCurrentSession, $materialIndex, $coursePublicId);
                }
                if ($quizEntry !== null) {
                    dlsRenderLearningSyllabusQuizItem($quizEntry);
                } ?>
            </div>
        </details>
    <?php
}

// Counts total and completed materials + evaluation items across all syllabus sessions.
function dlsCountSyllabusProgress(array $courseSessions, array $courseArr, string $coursePublicIdStr): array
{
    $total = 0;
    $done = 0;
    foreach ($courseSessions as $sess) {
        $mats = is_array($sess['materials'] ?? null) ? $sess['materials'] : [];
        $total += count($mats);
        $done += count(array_filter($mats, static fn ($m): bool => ($m['status'] ?? '') === 'selesai'));
        $qEntry = dlsResolveLearningSyllabusQuizEntry($sess, $courseArr, $coursePublicIdStr);
        if ($qEntry !== null) {
            $total++;
            $done += empty($qEntry['done']) ? 0 : 1;
        }
    }
    return [$total, $done];
}

// Renders the curriculum drawer/sidebar partial for Student Learning.
function dlsRenderPartialDxLmsTLearningSyllabus(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $courseArr = is_array($course ?? null) ? $course : [];
    $courseSessions = is_array($courseSessions ?? null) ? $courseSessions : [];
    $courseProgressPct = $courseProgressPct ?? 0;
    $activeSessionId = $session['id'] ?? '';
    $materialIdx = (int) ($materialIndex ?? 0);
    $coursePublicIdStr = (string) ($coursePublicId ?? '');

    [$outlineTotalItems, $outlineDoneItems] = dlsCountSyllabusProgress($courseSessions, $courseArr, $coursePublicIdStr);
    $outlinePct = $outlineTotalItems > 0
        ? (int) round(($outlineDoneItems / $outlineTotalItems) * 100)
        : (int) $courseProgressPct;
    $barCls = $outlinePct === 100 ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-[#d71920]';
    ?>
<aside id="curriculumDropdown" data-open="false" data-dls-spin-ignore="true" aria-label="Daftar Materi Course">
    <div class="shrink-0 border-b border-[#e2dfda] dark:border-[#2e2e2e] px-4 pt-3.5 pb-3 bg-[#f8f7f5] dark:bg-[#202020]">
        <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
                <h2 class="text-[13.5px] font-bold text-[#25292e] dark:text-[#ededed] flex items-center gap-2">
                    <span class="material-symbols-outlined text-[18px] text-[#d71920] dark:text-[#ff5f63]" aria-hidden="true">menu_book</span>
                    <span>Daftar Materi Course</span>
                </h2>
                <p class="mt-0.5 text-[11px] font-medium text-[#666d75] dark:text-[#8f8f8f] tabular-nums">
                    <?= $outlineDoneItems ?> dari <?= $outlineTotalItems ?> item selesai &middot; <?= $outlinePct ?>%
                </p>
            </div>
            <button type="button" id="closeCurriculumBtn" aria-label="Tutup Daftar Materi" class="inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#1a1a1a] text-[#666d75] dark:text-[#b8b8b8] hover:text-[#25292e] dark:hover:text-white transition cursor-pointer">
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
            </button>
        </div>

        <div class="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#e2dfda] dark:bg-[#2e2e2e]">
            <div class="h-full rounded-full <?= $barCls ?> transition-all duration-300" style="width: <?= $outlinePct ?>%;"></div>
        </div>

        <?php if ($outlineTotalItems > 3) : ?>
        <div class="curriculum-search-wrap mt-3">
            <span class="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px] text-[#8f8f8f]" aria-hidden="true">search</span>
            <input id="curriculumSearchInput"
                   type="search"
                   aria-label="Cari materi di daftar ini"
                   placeholder="Cari judul materi atau sesi..."
                   class="h-8.5 w-full rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] pl-8 pr-3 text-xs text-[#25292e] dark:text-[#ededed] placeholder:text-[#8f8f8f] transition">
        </div>
        <?php endif; ?>
    </div>

    <div id="curriculumScrollBody" class="curriculum-scroll-body content-scroll divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e]">
        <?php foreach ($courseSessions as $sIdx => $outlineSession) :
            dlsRenderLearningSyllabusSession($outlineSession, (int) $sIdx, $activeSessionId, $materialIdx, $coursePublicIdStr, $courseArr);
        endforeach; ?>

        <div id="curriculumSearchEmpty" class="hidden px-4 py-8 text-center text-xs text-[#666d75] dark:text-[#8f8f8f]">
            Tidak ada materi yang cocok dengan pencarian.
        </div>
    </div>
</aside>
    <?php
}
