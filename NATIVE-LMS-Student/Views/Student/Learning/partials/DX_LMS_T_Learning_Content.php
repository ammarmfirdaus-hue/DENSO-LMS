<?php

/**
 * Material Content Viewer partial for Student Learning.
 * Supports video, PDF, image, audio, office document, and rich-text block streams.
 */

// Normalizes and validates a block media/attachment URL for safe rendering.
function dlsNormalizeLearningBlockUrl(array $block): array
{
    $blockUrl = trim((string) ($block['file_url'] ?? $block['file_path'] ?? $block['url'] ?? ''));
    if (str_starts_with($blockUrl, 'public/')) {
        $blockUrl = substr($blockUrl, strlen('public/'));
    }
    if (preg_match('~^(assets|uploads|storage)/~i', $blockUrl)) {
        $blockUrl = '/' . $blockUrl;
    }
    $parts = $blockUrl !== '' ? parse_url($blockUrl) : false;
    $isHttp = is_array($parts)
        && in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)
        && filter_var($blockUrl, FILTER_VALIDATE_URL);
    $isLocal = str_starts_with($blockUrl, '/')
        && !str_starts_with($blockUrl, '//')
        && !str_contains($blockUrl, '..')
        && !str_contains($blockUrl, '\\');
    if (!$isHttp && !$isLocal) {
        return ['', false];
    }
    return [$blockUrl, $parts];
}

// Renders video or PDF material viewer section.
function dlsRenderLearningVideoOrPdfSection(array $ctx): void
{
    $materialType = $ctx['materialType'];
    $materialUrl = $ctx['materialUrl'];
    $material = $ctx['material'];
    if ($materialType === 'video') :
        $renderVideo = $ctx['renderLockedVideoPlayer'];
        ?>
<section class="overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
    <div class="w-full aspect-video bg-slate-950 overflow-hidden">
        <?php if ($materialUrl !== '') : ?>
            <?= $renderVideo($materialUrl, (string) $material['title'], (bool) $ctx['isVideoEmbed'], (string) $ctx['materialExtension']) ?>
        <?php else : ?>
        <div class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
            <span class="grid size-14 place-items-center rounded-2xl bg-white/10"><span class="material-symbols-outlined text-[32px]">video_file</span></span>
            <p class="text-sm text-white/85">File video belum ditambahkan pada materi ini.</p>
        </div>
        <?php endif; ?>
    </div>
    <div class="p-5 sm:p-7 space-y-4">
        <p class="text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
            Simak video pembelajaran di atas secara saksama untuk memahami konsep <strong><?= e($material['title']) ?></strong>.
        </p>
        <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-4">
            <h3 class="text-[14px] font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-2.5">
                <span class="material-symbols-outlined text-[18px] text-amber-600">lightbulb</span>
                Fokus Pemahaman Materi
            </h3>
            <ul class="space-y-2 text-[13.5px] text-slate-600 dark:text-slate-300 list-disc list-inside marker:text-[#d71920]">
                <li>Pahami tujuan utama serta prosedur standar pada materi yang dijelaskan.</li>
                <li>Perhatikan poin keselamatan kerja dan pengendalian kualitas operasional.</li>
                <li>Catat detail penting sebagai persiapan evaluasi Post Test akhir.</li>
            </ul>
        </div>
    </div>
</section>
        <?php
        return;
    endif;
    $materialFilename = (string) $ctx['materialFilename'];
    $pdfHeaderLabel = $materialFilename !== '' ? $materialFilename : $material['title'] . '.pdf';
    ?>
<section class="overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-5 py-3.5">
        <div class="flex items-center gap-2 min-w-0">
            <span class="material-symbols-outlined text-[20px] text-[#d71920]">picture_as_pdf</span>
            <span class="text-[13px] font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[50vw]">
                <?= e($pdfHeaderLabel) ?>
            </span>
        </div>
        <?php if ($materialUrl !== '') : ?>
        <div class="flex flex-wrap items-center gap-2">
            <a href="<?= e($materialUrl) ?>" target="_blank" rel="noopener noreferrer" class="dls-solid-red-btn inline-flex items-center gap-1.5 rounded-full bg-[#d71920] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#b9141b] transition">
                <span class="material-symbols-outlined text-[15px]">open_in_new</span> Buka Tab Baru
            </a>
            <a href="<?= e($materialUrl) ?>" download class="inline-flex items-center gap-1.5 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-1.5 text-[12px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#d71920] transition">
                <span class="material-symbols-outlined text-[15px]">download</span> Unduh
            </a>
        </div>
        <?php endif; ?>
    </div>
    <div class="p-3 sm:p-5 bg-slate-100 dark:bg-slate-950/60">
        <?php if ($materialUrl !== '') : ?>
        <iframe src="<?= e($materialUrl) ?>#toolbar=0&navpanes=0&scrollbar=1&view=FitH" title="Pratinjau PDF: <?= e($material['title']) ?>" class="w-full h-[74vh] min-h-[520px] rounded-xl bg-white shadow-xs border border-slate-200 dark:border-slate-800" loading="lazy">
            Browser tidak dapat menampilkan PDF. <a href="<?= e($materialUrl) ?>">Unduh PDF</a>.
        </iframe>
        <?php else : ?>
        <div class="mx-auto flex min-h-[300px] max-w-2xl flex-col items-center justify-center rounded-xl bg-white dark:bg-slate-900 p-8 text-center">
            <span class="material-symbols-outlined text-[36px] text-[#666d75] mb-2">picture_as_pdf</span>
            <h3 class="text-base font-bold text-slate-900 dark:text-white">File PDF belum tersedia</h3>
            <p class="mt-1.5 text-sm text-slate-600 dark:text-slate-400">File lampiran PDF belum diunggah pada materi ini.</p>
        </div>
        <?php endif; ?>
    </div>
</section>
    <?php
}

// Renders image or audio media viewer section.
function dlsRenderLearningImageOrAudioSection(string $materialType, string $materialUrl, array $material, array $ctx): bool
{
    if ($materialType === 'image') {
        $altLabel = $ctx['materialFilename'] !== '' ? $ctx['materialFilename'] : (string) $material['title'];
        ?>
<section class="overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-xs">
        <?php if ($materialUrl !== '') : ?>
    <figure class="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 border border-slate-200/60 dark:border-slate-800">
        <img data-src="<?= e($materialUrl) ?>" decoding="async" class="dls-lazy-img mx-auto max-h-[76vh] w-full rounded-lg object-contain" alt="<?= e($altLabel) ?>">
    </figure>
        <?php else : ?>
    <div class="flex min-h-[260px] flex-col items-center justify-center text-center p-6">
        <span class="material-symbols-outlined text-[36px] text-[#666d75] mb-2">image</span>
        <h3 class="text-base font-bold text-slate-900 dark:text-white">File gambar belum tersedia</h3>
    </div>
        <?php endif; ?>
</section>
        <?php
        return true;
    }
    if ($materialType !== 'audio') {
        return false;
    }
    $ext = (string) $ctx['materialExtension'];
    $audioMime = $ext === 'm4a' ? 'mp4' : $ext;
    ?>
<section class="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xs">
    <p class="text-sm text-slate-600 dark:text-slate-400 mb-4">Dengarkan rekaman audio pembelajaran berikut hingga selesai:</p>
    <?php if ($materialUrl !== '') : ?>
    <audio class="w-full" controls preload="metadata">
        <source src="<?= e($materialUrl) ?>"<?= $ext !== '' ? ' type="audio/' . e($audioMime) . '"' : '' ?>>
        Browser Anda tidak mendukung pemutar audio. <a href="<?= e($materialUrl) ?>">Buka file audio</a>.
    </audio>
    <?php else : ?>
    <p class="rounded-xl bg-slate-50 dark:bg-slate-800 p-4 text-sm text-slate-600 dark:text-slate-300">File audio belum ditambahkan pada materi ini.</p>
    <?php endif; ?>
</section>
    <?php
    return true;
}

// Renders image, audio, or office document viewer section.
function dlsRenderLearningMediaSection(array $ctx): void
{
    $materialType = $ctx['materialType'];
    $materialUrl = $ctx['materialUrl'];
    $material = $ctx['material'];
    if (dlsRenderLearningImageOrAudioSection($materialType, $materialUrl, $material, $ctx)) {
        return;
    }
    ?>
<section class="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xs space-y-4">
    <p class="text-[15px] text-slate-600 dark:text-slate-300">Dokumen presentasi / Office ini dapat Anda unduh atau buka di perangkat untuk dipelajari.</p>
    <?php if ($materialUrl !== '') : ?>
    <div class="flex flex-wrap gap-3">
        <a href="<?= e($materialUrl) ?>" target="_blank" rel="noopener noreferrer" class="dls-solid-red-btn inline-flex items-center gap-2 rounded-full bg-[#d71920] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#b9141b] transition">
            <span class="material-symbols-outlined text-[18px]">open_in_new</span> Buka Dokumen
        </a>
        <a href="<?= e($materialUrl) ?>" download class="inline-flex items-center gap-2 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:border-[#d71920] transition">
            <span class="material-symbols-outlined text-[18px]">download</span> Unduh File
        </a>
    </div>
    <?php else : ?>
    <p class="rounded-xl bg-amber-50 dark:bg-amber-950/40 p-4 text-sm font-medium text-amber-800 dark:text-amber-200">File dokumen belum tersedia.</p>
    <?php endif; ?>
</section>
    <?php
}

// Renders callout boxes, quotes, links, and dividers for article materials.
function dlsRenderLearningArticleExtraBlock(string $blockType, array $block, string $blockContent, string $blockUrl): void
{
    if (in_array($blockType, ['info', 'warning'], true)) : ?>
        <aside class="rounded-xl border-l-4 <?= $blockType === 'warning' ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30' : 'border-blue-500 bg-blue-50 dark:bg-blue-950/30' ?> p-4 text-sm"><?= e($blockContent) ?></aside>
    <?php elseif ($blockType === 'quote') : ?>
        <blockquote class="border-l-4 border-[#d71920] pl-4 italic text-slate-600 dark:text-slate-300"><?= e($blockContent) ?></blockquote>
    <?php elseif ($blockType === 'external_link' && $blockUrl !== '') : ?>
        <a href="<?= e($blockUrl) ?>" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3 font-semibold text-[#d71920] hover:border-[#d71920] transition">
            <span class="material-symbols-outlined text-[18px]">open_in_new</span>
            <span><?= e($block['title'] ?? $blockUrl) ?></span>
        </a>
    <?php elseif ($blockType === 'divider') : ?>
        <hr class="border-slate-200 dark:border-slate-800">
    <?php endif;
}

// Renders text, heading, checklist, or callout article blocks.
function dlsRenderLearningTextArticleBlock(string $blockType, array $block, string $blockContent, string $blockUrl): void
{
    if ($blockType === 'heading') : ?>
        <h3 class="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white"><?= e($blockContent) ?></h3>
    <?php elseif ($blockType === 'subheading') : ?>
        <h4 class="text-lg sm:text-xl font-bold text-slate-800 dark:text-slate-100"><?= e($blockContent) ?></h4>
    <?php elseif ($blockType === 'text') : ?>
        <?php if ($blockContent !== strip_tags($blockContent)) : ?>
        <div class="tinymce-content"><?= sanitizeRichHtml($blockContent) ?></div>
        <?php else : ?>
        <p class="whitespace-pre-line text-[15.5px] leading-[1.78] text-slate-700 dark:text-slate-300"><?= e($blockContent) ?></p>
        <?php endif; ?>
    <?php elseif ($blockType === 'checklist' && is_array($block['items'] ?? null)) : ?>
        <ul class="list-disc space-y-2 pl-6 marker:text-[#d71920] text-[15.5px] leading-relaxed text-slate-700 dark:text-slate-300"><?php foreach ($block['items'] as $item) :
            ?><li><?= e($item) ?></li><?php
                                                                                                                                    endforeach; ?></ul>
    <?php else :
        dlsRenderLearningArticleExtraBlock($blockType, $block, $blockContent, $blockUrl);
    endif;
}

// Renders one rich-text or media block inside an article material.
function dlsRenderLearningArticleBlock(array $block, callable $renderVideo, array $trustedVideoHosts): void
{
    $blockType = strtolower((string) ($block['type'] ?? 'text'));
    $blockContent = (string) ($block['content'] ?? '');
    [$blockUrl, $blockParts] = dlsNormalizeLearningBlockUrl($block);

    if ($blockType === 'image' && $blockUrl !== '') : ?>
        <figure><img data-src="<?= e($blockUrl) ?>" decoding="async" alt="<?= e($block['caption'] ?? 'Gambar materi') ?>" class="dls-lazy-img mx-auto max-h-[70vh] w-full rounded-xl object-contain"><figcaption class="mt-2 text-center text-sm text-slate-500"><?= e($block['caption'] ?? '') ?></figcaption></figure>
    <?php elseif ($blockType === 'video_embed' && $blockUrl !== '') :
        $blockHost = strtolower((string) ($blockParts['host'] ?? ''));
        $blockIsEmbed = in_array($blockHost, $trustedVideoHosts, true) && strtolower((string) ($blockParts['scheme'] ?? '')) === 'https';
        $blockExt = strtolower(pathinfo((string) ($blockParts['path'] ?? ''), PATHINFO_EXTENSION));
        ?>
        <div class="rounded-xl overflow-hidden"><?= $renderVideo($blockUrl, 'Video materi', $blockIsEmbed, $blockExt) ?></div>
    <?php elseif ($blockType === 'file_attachment') : ?>
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4">
            <div class="flex min-w-0 items-center gap-3"><span class="material-symbols-outlined text-2xl text-[#d71920]">attach_file</span><div class="min-w-0"><p class="truncate font-semibold text-slate-800 dark:text-slate-100"><?= e($block['filename'] ?? 'Lampiran materi') ?></p><?php if (!empty($block['size'])) :
                ?><p class="text-sm text-slate-500"><?= e($block['size']) ?></p><?php
                                                                                                                                                                                                                                     endif; ?></div></div>
            <?php if ($blockUrl !== '') :
                ?><a href="<?= e($blockUrl) ?>" target="_blank" rel="noopener noreferrer" class="dls-solid-red-btn inline-flex items-center gap-2 rounded-lg bg-[#d71920] px-3 py-2 text-sm font-semibold text-white"><span class="material-symbols-outlined text-[18px]">download</span> Buka / unduh</a><?php
            else :
                ?><span class="text-sm text-amber-700">File belum tersedia</span><?php
            endif; ?>
        </div>
    <?php else :
        dlsRenderLearningTextArticleBlock($blockType, $block, $blockContent, $blockUrl);
    endif;
}

// Renders the active material content section in Student Learning.
function dlsRenderPartialDxLmsTLearningContent(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $ctx = [
        'materialType' => (string) ($materialType ?? 'article'),
        'materialUrl' => (string) ($materialUrl ?? ''),
        'renderLockedVideoPlayer' => $renderLockedVideoPlayer ?? static fn () => '',
        'material' => $material ?? [],
        'isVideoEmbed' => !empty($isVideoEmbed),
        'materialExtension' => (string) ($materialExtension ?? ''),
        'materialFilename' => (string) ($materialFilename ?? ''),
    ];

    if (in_array($ctx['materialType'], ['video', 'pdf'], true)) {
        dlsRenderLearningVideoOrPdfSection($ctx);
        return;
    }
    if (in_array($ctx['materialType'], ['image', 'audio', 'office'], true)) {
        dlsRenderLearningMediaSection($ctx);
        return;
    }

    $blocks = is_array($contentBlocks ?? null) ? $contentBlocks : [];
    $trustedHosts = is_array($trustedVideoHosts ?? null) ? $trustedVideoHosts : [];
    ?>
<article class="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-8 lg:p-10 shadow-xs">
    <div class="mx-auto max-w-[74ch] space-y-5">
        <?php if (!$blocks) : ?>
        <p class="text-slate-500 dark:text-slate-400">Belum ada konten materi yang ditambahkan.</p>
        <?php endif; ?>
        <?php foreach ($blocks as $block) :
            if (is_array($block)) {
                dlsRenderLearningArticleBlock($block, $ctx['renderLockedVideoPlayer'], $trustedHosts);
            }
        endforeach; ?>
    </div>
</article>
    <?php
}
