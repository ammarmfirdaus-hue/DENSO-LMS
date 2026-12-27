<?php
/**
 * Kartu Course Bersama — Pure Flat Tailwind (Zero AI Slop).
 * Konsisten di My Courses, Catalog, dan Riwayat.

 * @var string $card_context
 * @var mixed $c
 */
$cardContext = $card_context ?? 'course';
$publicCourseId = (string) ($c['public_id'] ?? publicCourseId((string) ($c['id'] ?? '')));
$cStatus = (string) ($c['status'] ?? ($cardContext === 'riwayat' ? 'selesai' : 'belum_dimulai'));
$hasAccess = $cardContext === 'dashboard'
    ? !array_key_exists('has_access', $c) || !empty($c['has_access'])
    : !empty($c['has_access']);
$cProgress = $cardContext === 'riwayat' ? 100 : (int) ($c['progress'] ?? 0);
$cIcon = (string) ($c['thumbnail_icon'] ?? 'school');
$cTitle = (string) ($c['title'] ?? 'Course');
$cDesc = (string) ($c['description'] ?? '');
$cModulesCount = (int) ($c['modules_count'] ?? 0);
$cDoneModules = isset($c['completed_modules']) ? (int) $c['completed_modules'] : ($cStatus === 'selesai' ? $cModulesCount : 0);
$cCategory = (string) ($c['category'] ?? 'Wajib');
$cFilters = is_array($c['filters'] ?? null) ? $c['filters'] : [];
$cThumb = (string) ($c['thumbnail'] ?? '');
$isNewCourse = ($cardContext !== 'riwayat') && $hasAccess && ($cStatus === 'belum_dimulai') && empty($c['opened_at']);
?>
<article class="course-card flex h-full flex-col overflow-hidden rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] transition hover:border-[#cfd5dc] hover:shadow-sm<?= $cardContext === 'riwayat' ? ' cursor-pointer' : '' ?>"
         <?= $cardContext === 'riwayat' ? 'data-riwayat-course-card="true"' : '' ?>
         data-course-status="<?= e($cStatus) ?>"
         data-filters="<?= htmlspecialchars(json_encode($cFilters, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT)) ?>">

    <div <?= $cardContext === 'riwayat' ? 'data-card-middle="true"' : '' ?> class="relative aspect-video bg-[#173e67] overflow-hidden<?= $cardContext === 'riwayat' ? ' hidden' : '' ?>">
        <?php if ($cThumb !== '') : ?>
            <img src="<?= e($cThumb) ?>" alt="<?= e($cTitle) ?>" width="640" height="360" loading="lazy" decoding="async"
                 class="h-full w-full object-cover"
                 onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';">
        <?php endif; ?>
        <div class="h-full w-full items-center justify-center bg-[#173e67] text-white/90" style="display:<?= $cThumb === '' ? 'flex' : 'none' ?>;">
            <span class="material-symbols-outlined text-[36px]"><?= e($cIcon) ?></span>
        </div>

        <span class="absolute left-3 top-3 rounded-md bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold <?= $cCategory === 'Pilihan' ? 'text-[#173e67]' : 'text-[#d71920]' ?>">
            <?= class_exists('Lang') ? _e($cCategory) : e($cCategory) ?>
        </span>
        <?php if ($cStatus === 'selesai') : ?>
            <span class="absolute right-3 top-3 rounded-md bg-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold text-white"><?= class_exists('Lang') ? _e('Selesai') : 'Selesai' ?></span>
        <?php elseif ($isNewCourse) : ?>
            <span class="absolute right-3 top-3 inline-flex items-center gap-1 rounded-md bg-[#d71920] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white shadow-sm" title="<?= class_exists('Lang') ? _e('Course baru, belum pernah dibuka') : 'Course baru, belum pernah dibuka' ?>">
                <span class="material-symbols-outlined text-[13px] leading-none" aria-hidden="true">fiber_new</span>
                <span><?= class_exists('Lang') ? _e('Baru') : 'Baru' ?></span>
            </span>
        <?php endif; ?>
    </div>

    <div class="flex flex-1 flex-col gap-3 p-4">
        <div class="space-y-1">
            <div class="flex items-start justify-between gap-2">
                <h3 data-no-i18n="true" class="course-title min-w-0 flex-1 line-clamp-2 text-[15px] font-bold leading-snug text-[#25292e] dark:text-slate-100" title="<?= e($cTitle) ?>"><?= e($cTitle) ?></h3>
                <?php if ($cardContext === 'riwayat') : ?>
                <button type="button"
                        data-card-toggle-btn="true"
                        data-dls-action-ignore="true"
                        aria-expanded="false"
                        title="Tampilkan isi konten"
                        aria-label="Tampilkan isi course <?= e($cTitle) ?>"
                        class="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-[#f8f7f5] dark:bg-[#242424] text-[#666d75] dark:text-[#b8b8b8] transition hover:border-[#d71920] hover:text-[#d71920]">
                    <span class="material-symbols-outlined text-[16px]" aria-hidden="true">expand_more</span>
                </button>
                <?php endif; ?>
            </div>
            <p data-no-i18n="true" <?= $cardContext === 'riwayat' ? 'data-card-middle="true"' : '' ?> class="line-clamp-2 text-[12.5px] leading-relaxed text-[#666d75] dark:text-slate-400<?= $cardContext === 'riwayat' ? ' hidden' : '' ?>"><?= e($cDesc) ?></p>
        </div>

        <div class="mt-auto space-y-3 pt-2">
            <?php if (!($cardContext === 'catalog' && !$hasAccess)) : ?>
            <div class="space-y-1.5<?= $cardContext === 'riwayat' ? ' hidden' : '' ?>" <?= $cardContext === 'riwayat' ? 'data-card-middle="true"' : '' ?>>
                <div class="flex items-center justify-between text-xs text-[#666d75] dark:text-slate-400">
                    <span class="tabular-nums"><?= $cDoneModules ?>/<?= $cModulesCount ?> modul</span>
                    <span class="font-semibold tabular-nums <?= $cStatus === 'selesai' ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#25292e] dark:text-slate-200' ?>"><?= $cProgress ?>%</span>
                </div>
                <div class="h-1.5 w-full overflow-hidden rounded-full bg-[#f3f1ee] dark:bg-[#2e2e2e]">
                    <div class="h-full rounded-full <?= $cStatus === 'selesai' ? 'bg-emerald-600' : 'bg-[#d71920]' ?>" style="width:<?= $cProgress ?>%"></div>
                </div>
            </div>
            <?php else : ?>
            <p class="text-xs font-medium text-[#666d75] dark:text-slate-400"><?= $cModulesCount ?> modul tersedia</p>
            <?php endif; ?>

            <?php if ($cardContext === 'catalog' && !$hasAccess) : ?>
            <form method="POST" action="?route=/student/course/enroll" class="m-0">
                <input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>">
                <input type="hidden" name="course_code" value="<?= e((string) ($c['id'] ?? '')) ?>">
                <input type="hidden" name="public_id" value="<?= e($publicCourseId) ?>">
                <button type="submit" data-dls-action-ignore="true"
                        class="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-lg bg-[#d71920] px-4 text-sm font-semibold text-white transition hover:bg-[#b9141b]">
                    <?= class_exists('Lang') ? _e('Daftar Course') : 'Daftar Course' ?>
                </button>
            </form>
            <?php elseif ($cStatus === 'sedang_dipelajari') : ?>
            <a href="?route=/student/course/detail&amp;id=<?= urlencode($publicCourseId) ?>"
               class="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[#d71920] px-4 text-sm font-semibold text-white transition hover:bg-[#b9141b]">
                <?= class_exists('Lang') ? _e('Lanjutkan Belajar') : 'Lanjutkan Belajar' ?>
            </a>
            <?php elseif ($cStatus === 'belum_dimulai') : ?>
            <a href="?route=/student/course/detail&amp;id=<?= urlencode($publicCourseId) ?>"
               class="inline-flex h-10 w-full items-center justify-center rounded-lg border border-[#fecdd3] bg-[#fff1f2] dark:bg-red-950/30 dark:border-red-900/50 px-4 text-sm font-semibold text-[#d71920] transition hover:bg-[#d71920] hover:text-white">
                <?= class_exists('Lang') ? _e('Mulai Course') : 'Mulai Course' ?>
            </a>
            <?php else : ?>
            <a href="?route=/student/riwayat/detail&amp;id=<?= urlencode($publicCourseId) ?>"
               class="inline-flex h-10 w-full items-center justify-center rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#242424] px-4 text-sm font-semibold text-[#25292e] dark:text-slate-200 transition hover:bg-[#f8f7f5]">
                <?= $cardContext === 'riwayat' ? (class_exists('Lang') ? _e('Lihat Riwayat') : 'Lihat Riwayat') : (class_exists('Lang') ? _e('Lihat Detail') : 'Lihat Detail') ?>
            </a>
            <?php endif; ?>
        </div>
    </div>
</article>
