<?php

/**
 * Komponen Hero Card Bersama untuk Detail Course & Detail Riwayat.
 * Single source of truth agar tampilan selalu konsisten di kedua halaman.
 *
 * Variabel yang diharapkan:
 * - $heroCourse (array): data course (title, description, category, thumbnail, thumbnail_path)
 * - $heroIsCompleted (bool): true jika halaman Detail Riwayat / course 100% selesai
 * - $heroBadgeText (string): teks badge status hijau (opsional)
 * - $heroMetaItems (array<int, array{icon:string, html:string}>): daftar meta inline
 */

$heroCourse = is_array($heroCourse ?? null) ? $heroCourse : [];
$heroThumb = trim((string) ($heroCourse['thumbnail'] ?? ($heroCourse['thumbnail_path'] ?? '')));
$heroCategory = (string) ($heroCourse['category'] ?? 'Wajib');
$heroIsPilihan = strcasecmp(trim($heroCategory), 'Pilihan') === 0;
$heroIsCompleted = !empty($heroIsCompleted);
$heroBadgeText = (string) ($heroBadgeText ?? 'Selesai');
$heroMetaItems = is_array($heroMetaItems ?? null) ? $heroMetaItems : [];
?>
<section class="dls-course-hero relative overflow-hidden rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#173e67]">
    <?php if ($heroThumb !== '') : ?>
    <img src="<?= e($heroThumb) ?>"
         alt=""
         width="1280"
         height="400"
         aria-hidden="true"
         loading="eager"
         fetchpriority="high"
         decoding="async"
         class="absolute inset-0 h-full w-full object-cover"
         onerror="this.style.display='none';">
    <?php endif; ?>
    <div class="absolute inset-0 bg-linear-to-t from-black/85 via-black/65 to-black/45" aria-hidden="true"></div>

    <div class="relative z-10 p-4 sm:p-6">
        <div class="flex flex-wrap items-center gap-2 mb-2.5 sm:mb-3">
            <span class="inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-semibold bg-white/95 <?= $heroIsPilihan ? 'text-[#173e67]' : 'text-[#d71920]' ?>">
                <?= e($heroCategory) ?>
            </span>
            <?php if ($heroIsCompleted) : ?>
            <span class="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                <span class="material-symbols-outlined text-[14px]" aria-hidden="true">check_circle</span>
                <span><?= e($heroBadgeText) ?></span>
            </span>
            <?php endif; ?>
        </div>

        <h1 class="text-lg sm:text-2xl font-bold tracking-tight text-white leading-snug">
            <?= e((string) ($heroCourse['title'] ?? 'Course')) ?>
        </h1>

        <?php if (!empty($heroCourse['description'])) : ?>
        <p class="mt-2 sm:mt-2.5 text-[13px] sm:text-sm leading-relaxed text-white/85 max-w-[78ch]">
            <?= nl2br(e((string) $heroCourse['description'])) ?>
        </p>
        <?php endif; ?>

        <?php if (!empty($heroMetaItems)) : ?>
        <div class="mt-3.5 sm:mt-4 pt-3.5 sm:pt-4 border-t border-white/20 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/80">
            <?php foreach ($heroMetaItems as $meta) : ?>
            <span class="inline-flex items-center gap-1.5">
                <span class="material-symbols-outlined text-[16px] text-white/90" aria-hidden="true"><?= e((string) ($meta['icon'] ?? 'info')) ?></span>
                <span><?= $meta['html'] ?? '' ?></span>
            </span>
            <?php endforeach; ?>
        </div>
        <?php endif; ?>
    </div>
</section>

