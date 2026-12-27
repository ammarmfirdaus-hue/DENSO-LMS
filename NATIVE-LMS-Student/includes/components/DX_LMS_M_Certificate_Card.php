<?php

/**
 * Shared clean corporate flat card for Student Certificates, Awards, and Official Documents.
 *
 * Expected variable:
 * - $cert (array): certificate row from backend GET /api/v1/certificates
 */

$cert = is_array($cert ?? null) ? $cert : [];
$certId = (int) ($cert['certificate_id'] ?? 0);
$certType = strtolower((string) ($cert['award_type'] ?? 'certificate'));
$certTypeMeta = match ($certType) {
    'award' => [
        'label' => 'Penghargaan',
        'icon' => 'emoji_events',
        'badgeClass' => 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/60',
    ],
    'document' => [
        'label' => 'Dokumen',
        'icon' => 'description',
        'badgeClass' => 'bg-[#e8eef5] text-[#173e67] border-[#cfd8e3] dark:bg-[#2c5282]/25 dark:text-[#93c5fd] dark:border-[#2c5282]/50',
    ],
    default => [
        'label' => 'Sertifikat',
        'icon' => 'workspace_premium',
        'badgeClass' => 'bg-[#fff1f2] text-[#b9141b] border-[#fecdd3] dark:bg-red-950/50 dark:text-red-200 dark:border-red-800/60',
    ],
};
$certIsImg = function_exists('studentCertificateIsImage') ? studentCertificateIsImage($cert) : false;
$certFileUrl = '?route=/student/certificates/file&id=' . $certId;
$certDownloadUrl = $certFileUrl . '&download=1';
$certDate = function_exists('studentCertificateFormatDate')
    ? studentCertificateFormatDate($cert['issued_at'] ?? null)
    : '—';
$certSize = function_exists('studentCertificateFormatSize')
    ? studentCertificateFormatSize($cert['file_size'] ?? 0)
    : '-';
$certTitle = (string) ($cert['title'] ?? 'Sertifikat');
$certNo = trim((string) ($cert['certificate_no'] ?? ''));
$certCourse = trim((string) ($cert['course_title'] ?? ''));
$certIssuer = trim((string) ($cert['issued_by_name'] ?? 'Teacher / Admin'));
$certFilename = trim((string) ($cert['original_filename'] ?? 'dokumen'));
$certDesc = trim((string) ($cert['description'] ?? ''));
$certCollapsible = !empty($riwayatCertsCollapsible);
?>
<article class="flex flex-col overflow-hidden rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] transition-colors hover:border-[#d71920]/40 dark:hover:border-red-500/40<?= $certCollapsible ? ' cursor-pointer' : '' ?>" <?= $certCollapsible ? 'data-riwayat-cert-card="true"' : '' ?>>
    <!-- Thumbnail / File Preview Area -->
    <a href="<?= e($certFileUrl) ?>"
       target="_blank"
       rel="noopener noreferrer"
       <?= $certCollapsible ? 'data-card-middle="true"' : '' ?>
       class="relative flex h-36 w-full items-center justify-center overflow-hidden border-b border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#121212]<?= $certCollapsible ? ' hidden' : '' ?>">
        <?php if ($certIsImg && $certId > 0) : ?>
        <img src="<?= e($certFileUrl) ?>"
             alt="<?= e($certTitle) ?>"
             loading="lazy"
             decoding="async"
             class="h-full w-full object-cover transition duration-300 hover:scale-[1.03]">
        <?php else : ?>
        <div class="flex flex-col items-center justify-center px-4 text-center">
            <span class="grid size-12 place-items-center rounded-xl border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#1a1a1a] text-[#d71920] dark:text-[#ff5f63]">
                <span class="material-symbols-outlined text-[26px]" aria-hidden="true"><?= $certTypeMeta['icon'] ?></span>
            </span>
            <span class="mt-2 max-w-[200px] truncate text-[11px] font-medium text-[#666d75] dark:text-[#8f8f8f]">
                <?= e($certFilename) ?>
            </span>
        </div>
        <?php endif; ?>
    </a>

    <!-- Metadata & Body -->
    <div class="flex flex-1 flex-col p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight <?= $certTypeMeta['badgeClass'] ?>">
                <?= e($certTypeMeta['label']) ?>
            </span>
            <span class="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <span class="material-symbols-outlined text-[14px]" aria-hidden="true">verified</span>
                <span>Terverifikasi</span>
            </span>
        </div>

        <div class="mt-2.5 flex items-start justify-between gap-2">
            <h3 class="min-w-0 flex-1 line-clamp-2 text-[15px] font-bold leading-snug text-[#25292e] dark:text-[#ededed]" data-no-i18n="true">
                <?= e($certTitle) ?>
            </h3>
            <?php if ($certCollapsible) : ?>
            <button type="button"
                    data-card-toggle-btn="true"
                    data-dls-action-ignore="true"
                    aria-expanded="false"
                    title="Tampilkan isi konten"
                    aria-label="Tampilkan isi sertifikat <?= e($certTitle) ?>"
                    class="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-[#f8f7f5] dark:bg-[#242424] text-[#666d75] dark:text-[#b8b8b8] transition hover:border-[#d71920] hover:text-[#d71920]">
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">expand_more</span>
            </button>
            <?php endif; ?>
        </div>

        <div <?= $certCollapsible ? 'data-card-middle="true" class="hidden"' : '' ?>>
        <?php if ($certCourse !== '') : ?>
        <p class="mt-1 truncate text-xs font-medium text-[#475569] dark:text-[#b8b8b8]" data-no-i18n="true">
            <?= e($certCourse) ?>
        </p>
        <?php endif; ?>

        <div class="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#666d75] dark:text-[#8f8f8f]">
            <span class="inline-flex items-center gap-1">
                <span class="material-symbols-outlined text-[14px]" aria-hidden="true">calendar_today</span>
                <span><?= e($certDate) ?></span>
            </span>
            <span class="inline-flex items-center gap-1">
                <span class="material-symbols-outlined text-[14px]" aria-hidden="true">attach_file</span>
                <span><?= e($certSize) ?></span>
            </span>
            <?php if ($certNo !== '') : ?>
            <span class="font-mono font-semibold text-[#475569] dark:text-[#b8b8b8]">
                No: <?= e($certNo) ?>
            </span>
            <?php endif; ?>
        </div>

        <p class="mt-1.5 text-[11px] text-[#666d75] dark:text-[#8f8f8f]">
            <span>Diterbitkan oleh</span> <strong class="font-semibold text-[#25292e] dark:text-[#ededed]" data-no-i18n="true"><?= e($certIssuer) ?></strong>
        </p>

        <?php if ($certDesc !== '') : ?>
        <p class="mt-2.5 line-clamp-2 rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#242424] px-3 py-2 text-[11.5px] leading-relaxed text-[#475569] dark:text-[#b8b8b8]" data-no-i18n="true">
            <?= e($certDesc) ?>
        </p>
        <?php endif; ?>
        </div>

        <!-- Actions -->
        <div class="mt-auto grid grid-cols-2 gap-2 pt-4">
            <a href="<?= e($certFileUrl) ?>"
               target="_blank"
               rel="noopener noreferrer"
               class="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#242424] px-3 text-xs font-semibold text-[#25292e] dark:text-[#ededed] transition hover:bg-[#f3f1ee] dark:hover:bg-[#2e2e2e]">
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">visibility</span>
                <span>Pratinjau</span>
            </a>
            <a href="<?= e($certDownloadUrl) ?>"
               class="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#d71920] px-3 text-xs font-semibold text-white transition hover:bg-[#b9141b]">
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
                <span>Unduh</span>
            </a>
        </div>
    </div>
</article>

