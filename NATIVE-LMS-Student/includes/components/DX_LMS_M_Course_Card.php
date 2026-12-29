<?php

// Translates an optional UI label cleanly with fallback when Lang is unloaded.
function dlsCourseCardLabel(string $label, bool $escape = true): string
{
    if (!class_exists('Lang')) {
        return $escape ? e($label) : $label;
    }
    return $escape ? Lang::esc($label) : Lang::get($label);
}

// Renders the 16:9 thumbnail box, fallback icon, category pill, and status badge.
function dlsRenderCourseCardMedia(array $mediaVars): void
{
    $cThumb = $mediaVars['thumb'];
    $cTitle = $mediaVars['title'];
    $cIcon = $mediaVars['icon'];
    $cCategory = $mediaVars['category'];
    $cStatus = $mediaVars['status'];
    $isNewCourse = $mediaVars['is_new'];
    $newBadgeCls = 'absolute right-3 top-3 inline-flex items-center gap-1 rounded-md '
        . 'bg-[#d71920] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white shadow-sm';
    ?>
    <div class="relative aspect-video bg-[#173e67] overflow-hidden">
        <?php if ($cThumb !== '') : ?>
            <img src="<?= e($cThumb) ?>" alt="<?= e($cTitle) ?>" width="640" height="360" loading="lazy" decoding="async"
                 class="h-full w-full object-cover"
                 data-img-fallback="hide-show-next"
                 data-fallback-display="flex">
        <?php endif; ?>
        <div class="h-full w-full items-center justify-center bg-[#173e67] text-white/90" style="display:<?= $cThumb === '' ? 'flex' : 'none' ?>;">
            <span class="material-symbols-outlined text-[36px]"><?= e($cIcon) ?></span>
        </div>

        <span class="absolute left-3 top-3 rounded-md bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold <?= $cCategory === 'Pilihan' ? 'text-[#173e67]' : 'text-[#d71920]' ?>">
            <?= dlsCourseCardLabel($cCategory) ?>
        </span>
        <?php if ($cStatus === 'selesai') : ?>
            <span class="absolute right-3 top-3 rounded-md bg-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold text-white"><?= dlsCourseCardLabel('Selesai') ?></span>
        <?php elseif ($isNewCourse) : ?>
            <span class="<?= $newBadgeCls ?>" title="<?= dlsCourseCardLabel('Course baru, belum pernah dibuka') ?>">
                <span class="material-symbols-outlined text-[13px] leading-none" aria-hidden="true">fiber_new</span>
                <span><?= dlsCourseCardLabel('Baru') ?></span>
            </span>
        <?php endif; ?>
    </div>
    <?php
}

// Renders the progress bar and primary CTA button/form at the bottom of a course card.
function dlsRenderCourseCardFooterAction(array $actionVars): void
{
    $cardContext = $actionVars['card_context'];
    $hasAccess = $actionVars['has_access'];
    $cStatus = $actionVars['status'];
    $cProgress = $actionVars['progress'];
    $cDoneModules = $actionVars['done_modules'];
    $cModulesCount = $actionVars['modules_count'];
    $publicCourseId = $actionVars['public_id'];
    $rawId = $actionVars['raw_id'];

    $isCatalogLocked = $cardContext === 'catalog' && !$hasAccess;
    $progressColor = $cStatus === 'selesai' ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#25292e] dark:text-slate-200';
    $startCourseCls = 'inline-flex h-10 w-full items-center justify-center rounded-lg border '
        . 'border-[#fecdd3] bg-[#fff1f2] dark:bg-red-950/30 dark:border-red-900/50 '
        . 'px-4 text-sm font-semibold text-[#d71920] transition hover:bg-[#d71920] hover:text-white';
    $detailCourseCls = 'inline-flex h-10 w-full items-center justify-center rounded-lg border '
        . 'border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#242424] '
        . 'px-4 text-sm font-semibold text-[#25292e] dark:text-slate-200 transition hover:bg-[#f8f7f5]';
    ?>
        <div class="mt-auto space-y-3 pt-2">
            <?php if (!$isCatalogLocked) : ?>
            <div class="space-y-1.5">
                <div class="flex items-center justify-between text-xs text-[#666d75] dark:text-slate-400">
                    <span class="tabular-nums"><?= $cDoneModules ?>/<?= $cModulesCount ?> modul</span>
                    <span class="font-semibold tabular-nums <?= $progressColor ?>"><?= $cProgress ?>%</span>
                </div>
                <div class="h-1.5 w-full overflow-hidden rounded-full bg-[#f3f1ee] dark:bg-[#2e2e2e]">
                    <div class="h-full rounded-full <?= $cStatus === 'selesai' ? 'bg-emerald-600' : 'bg-[#d71920]' ?>" style="width:<?= $cProgress ?>%"></div>
                </div>
            </div>
            <?php else : ?>
            <p class="text-xs font-medium text-[#666d75] dark:text-slate-400"><?= $cModulesCount ?> modul tersedia</p>
            <?php endif; ?>

            <?php if ($isCatalogLocked) : ?>
                <?php if (!empty($actionVars['prerequisite_blocked'])) :
                    $prereqBtnCls = 'inline-flex h-10 w-full cursor-not-allowed items-center justify-center gap-1.5 '
                        . 'rounded-lg border border-[#e2dfda] bg-[#f3f1ee] px-4 text-xs font-semibold text-[#666d75] '
                        . 'dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#8f8f8f]';
                    ?>
                <button type="button" disabled
                        title="<?= dlsCourseCardLabel('Selesaikan course prasyarat terlebih dahulu') ?>"
                        class="<?= $prereqBtnCls ?>">
                    <span class="material-symbols-outlined text-[16px]" aria-hidden="true">lock</span>
                    <span><?= dlsCourseCardLabel('Prasyarat Belum Lulus') ?></span>
                </button>
                <?php else : ?>
                <form method="POST" action="?route=/student/course/enroll" class="m-0">
                    <input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>">
                    <input type="hidden" name="course_code" value="<?= e($rawId) ?>">
                    <input type="hidden" name="public_id" value="<?= e($publicCourseId) ?>">
                    <button type="submit" data-dls-action-ignore="true"
                            class="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-lg bg-[#d71920] px-4 text-sm font-semibold text-white transition hover:bg-[#b9141b]">
                        <?= dlsCourseCardLabel('Daftar Course') ?>
                    </button>
                </form>
                <?php endif; ?>
            <?php elseif ($cStatus === 'sedang_dipelajari') : ?>
            <a href="?route=/student/course/detail&amp;id=<?= urlencode($publicCourseId) ?>"
               class="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#d71920] px-4 text-sm font-semibold text-white transition hover:bg-[#b9141b]">
                <?= dlsCourseCardLabel('Lanjutkan Belajar') ?>
            </a>
            <?php elseif ($cStatus === 'belum_dimulai') : ?>
            <a href="?route=/student/course/detail&amp;id=<?= urlencode($publicCourseId) ?>"
               class="<?= $startCourseCls ?>">
                <?= dlsCourseCardLabel('Mulai Course') ?>
            </a>
            <?php else : ?>
            <a href="?route=/student/riwayat/detail&amp;id=<?= urlencode($publicCourseId) ?>"
               class="<?= $detailCourseCls ?>">
                <?= dlsCourseCardLabel($cardContext === 'riwayat' ? 'Lihat Riwayat' : 'Lihat Detail') ?>
            </a>
            <?php endif; ?>
        </div>
    <?php
}

// Renders a single shared course card across My Courses, Catalog, and Riwayat.
function dlsRenderComponentDxLmsMCourseCard(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $cardContext = $card_context ?? 'course';
    $c = is_array($c ?? null) ? $c : [];
    $publicCourseId = (string) ($c['public_id'] ?? publicCourseId((string) ($c['id'] ?? '')));
    $cStatus = (string) ($c['status'] ?? ($cardContext === 'riwayat' ? 'selesai' : 'belum_dimulai'));
    $hasAccess = $cardContext === 'dashboard'
        ? !array_key_exists('has_access', $c) || !empty($c['has_access'])
        : !empty($c['has_access']);
    $cProgress = $cardContext === 'riwayat' ? 100 : (int) ($c['progress'] ?? 0);
    $cTitle = (string) ($c['title'] ?? 'Course');
    $cDesc = (string) ($c['description'] ?? '');
    $cModulesCount = (int) ($c['modules_count'] ?? 0);
    $fallbackDoneModules = $cStatus === 'selesai' ? $cModulesCount : 0;
    $cDoneModules = isset($c['completed_modules']) ? (int) $c['completed_modules'] : $fallbackDoneModules;
    $cFilters = is_array($c['filters'] ?? null) ? $c['filters'] : [];
    $isNewCourse = ($cardContext !== 'riwayat') && $hasAccess && ($cStatus === 'belum_dimulai') && empty($c['opened_at']);
    ?>
<article class="course-card flex h-full flex-col overflow-hidden rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] transition hover:border-[#cfd5dc] hover:shadow-sm"
         data-course-status="<?= e($cStatus) ?>"
         data-filters="<?= htmlspecialchars(json_encode($cFilters, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT)) ?>">
    <?php
    dlsRenderCourseCardMedia([
        'thumb' => (string) ($c['thumbnail'] ?? ''),
        'title' => $cTitle,
        'icon' => (string) ($c['thumbnail_icon'] ?? 'school'),
        'category' => (string) ($c['category'] ?? 'Wajib'),
        'status' => $cStatus,
        'is_new' => $isNewCourse,
    ]);
    ?>
    <div class="flex flex-1 flex-col gap-3 p-4">
        <div class="space-y-1">
            <h3 data-no-i18n="true" class="course-title line-clamp-2 text-[15px] font-bold leading-snug text-[#25292e] dark:text-slate-100" title="<?= e($cTitle) ?>"><?= e($cTitle) ?></h3>
            <p data-no-i18n="true" class="line-clamp-2 text-[12.5px] leading-relaxed text-[#666d75] dark:text-slate-400"><?= e($cDesc) ?></p>
        </div>
        <?php
        dlsRenderCourseCardFooterAction([
            'card_context' => $cardContext,
            'has_access' => $hasAccess,
            'status' => $cStatus,
            'progress' => $cProgress,
            'done_modules' => $cDoneModules,
            'modules_count' => $cModulesCount,
            'public_id' => $publicCourseId,
            'raw_id' => (string) ($c['id'] ?? ''),
            'prerequisite_blocked' => !empty($c['prerequisite_blocked']),
        ]);
        ?>
    </div>
</article>
    <?php
}

