<?php

declare(strict_types=1);

// Resolves status alert classes and copy for public verification result.
function dlsVerifyStatusBannerMeta(array $verifyResult): array
{
    if (!empty($verifyResult['valid']) && empty($verifyResult['expired'])) {
        return [
            'boxClass' => 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200',
            'title' => 'Sertifikat Asli & Aktif',
            'detail' => 'Terdaftar resmi pada DENSO LMS.',
        ];
    }
    if (!empty($verifyResult['expired']) || ($verifyResult['status'] ?? '') === 'expired') {
        return [
            'boxClass' => 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200',
            'title' => 'Sertifikat Kedaluwarsa',
            'detail' => 'Masa berlaku telah berakhir dan memerlukan re-sertifikasi.',
        ];
    }
    return [
        'boxClass' => 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200',
        'title' => 'Sertifikat Tidak Ditemukan',
        'detail' => 'Pastikan kode verifikasi benar.',
    ];
}

// Renders the standalone public QR certificate verification view without authentication.
function dlsRenderViewDxLmsMVerifyCertificate(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $verifyCode = trim((string) ($code ?? ''));
    $verifyResult = is_array($result ?? null) ? $result : null;
    $verifyCert = is_array($verifyResult['certificate'] ?? null) ? $verifyResult['certificate'] : null;
    $verifyError = (string) ($error ?? '');
    $bannerMeta = $verifyResult !== null ? dlsVerifyStatusBannerMeta($verifyResult) : null;
    $assetPrefix = defined('APP_BASE_PATH') ? rtrim((string) APP_BASE_PATH, '/') : '';
    ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Verifikasi Sertifikat — DENSO LMS</title>
    <link rel="stylesheet" href="<?= e($assetPrefix) ?>/assets/css/DX_LMS_M_Tailwind_Output.css">
</head>
<body class="min-h-screen bg-[#f6f5f3] text-[#25292e] dark:bg-[#121212] dark:text-[#ededed]">
    <main class="mx-auto max-w-2xl px-4 py-10 space-y-6">
        <section class="rounded-2xl border border-[#e2dfda] bg-white p-6 shadow-sm dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
            <p class="text-[11px] font-semibold uppercase tracking-wider text-[#666d75] dark:text-[#8f8f8f]">
                DENSO LMS · Portal Verifikasi Publik
            </p>
            <h1 class="mt-1 text-xl font-bold">Verifikasi Keaslian Sertifikat</h1>
            <form method="get" action="" class="mt-4 flex flex-col gap-2 sm:flex-row">
                <input type="hidden" name="route" value="/verify">
                <input type="text" name="code" value="<?= e($verifyCode) ?>"
                       placeholder="Masukkan kode verifikasi sertifikat"
                       aria-label="Kode Verifikasi Sertifikat"
                       class="h-11 flex-1 rounded-xl border border-[#e2dfda] bg-white px-3.5 text-sm font-mono dark:border-[#3f3f3f] dark:bg-[#242424]">
                <button type="submit" class="h-11 rounded-xl bg-[#d71920] px-5 text-sm font-semibold text-white hover:bg-[#b9141b]">
                    Verifikasi
                </button>
            </form>
            <?php if ($verifyError !== '') : ?>
            <p class="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300"><?= e($verifyError) ?></p>
            <?php endif; ?>
        </section>

        <?php if ($bannerMeta !== null) : ?>
        <div class="rounded-xl border p-4 text-sm <?= e($bannerMeta['boxClass']) ?>">
            <strong><?= e($bannerMeta['title']) ?></strong> — <?= e($bannerMeta['detail']) ?>
        </div>
        <?php endif; ?>

        <?php if ($verifyCert !== null) : ?>
        <section class="rounded-2xl border border-[#e2dfda] bg-white p-6 shadow-sm dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
            <h2 class="text-lg font-bold" data-no-i18n="true"><?= e((string) ($verifyCert['title'] ?? 'Sertifikat')) ?></h2>
            <?php if (!empty($verifyCert['certificate_no'])) : ?>
            <p class="mt-1 font-mono text-xs text-[#666d75] dark:text-[#8f8f8f]">No: <?= e((string) $verifyCert['certificate_no']) ?></p>
            <?php endif; ?>
            <dl class="mt-4 grid grid-cols-1 gap-4 border-t border-[#e2dfda] pt-4 text-sm sm:grid-cols-2 dark:border-[#2e2e2e]">
                <div>
                    <dt class="text-[11px] font-semibold uppercase text-[#666d75] dark:text-[#8f8f8f]">Penerima</dt>
                    <dd class="mt-0.5 font-semibold" data-no-i18n="true"><?= e((string) ($verifyCert['recipient_name'] ?? '-')) ?></dd>
                </div>
                <div>
                    <dt class="text-[11px] font-semibold uppercase text-[#666d75] dark:text-[#8f8f8f]">Kursus</dt>
                    <dd class="mt-0.5 font-semibold" data-no-i18n="true"><?= e((string) ($verifyCert['course_title'] ?? 'DENSO LMS')) ?></dd>
                </div>
                <div>
                    <dt class="text-[11px] font-semibold uppercase text-[#666d75] dark:text-[#8f8f8f]">Tanggal Terbit</dt>
                    <dd class="mt-0.5"><?= e((string) ($verifyCert['issued_at'] ?? '—')) ?></dd>
                </div>
                <div>
                    <dt class="text-[11px] font-semibold uppercase text-[#666d75] dark:text-[#8f8f8f]">Berlaku Hingga</dt>
                    <dd class="mt-0.5"><?= e(!empty($verifyCert['expires_at']) ? (string) $verifyCert['expires_at'] : 'Seumur Hidup') ?></dd>
                </div>
            </dl>
        </section>
        <?php endif; ?>
    </main>
</body>
</html>
    <?php
}
