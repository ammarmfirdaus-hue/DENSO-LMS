<?php

/**
 * Confirmation view before logging out from Student portal.
 */
function dlsRenderViewDxLmsMAuthLogoutConfirm(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $pageTitle = 'Konfirmasi Keluar - DENSO Learning';
    $csrfVal = (string) ($csrf_token ?? '');
    ?>
<!DOCTYPE html>
<html lang="<?= class_exists('Lang') ? Lang::locale() : 'id' ?>">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['page_title' => $pageTitle, 'skip_head_title' => true]); ?>
</head>
<body class="min-h-screen bg-[#f8f7f5] dark:bg-[#121212] flex items-center justify-center p-4 text-[#25292e] dark:text-slate-100">
    <div class="fixed top-4 right-4 z-50">
        <?= class_exists('Lang') ? Lang::switcherHtml() : '' ?>
    </div>
    <main class="w-full max-w-md rounded-2xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-[24px] shadow-sm sm:p-[30px]">
        <div class="mb-[18px] flex items-center gap-[12px]">
            <div class="inline-flex shrink-0 items-center justify-center">
                <img src="assets/img/icon/denso-vector-logo.png" alt="DENSO" class="size-10 object-contain dark:hidden">
                <img src="assets/img/icon/denso-vector-logo-dark.png" alt="DENSO" class="hidden size-10 object-contain dark:block">
            </div>
            <div>
                <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d71920]">DENSO Learning</p>
                <p class="text-[12px] text-[#737373]">Konfirmasi Keamanan Sesi</p>
            </div>
        </div>
        <h1 class="fd-h1 text-[24px] font-bold leading-[30px] text-[#171717]">Keluar dari akun?</h1>
        <p class="mt-[12px] text-[14px] leading-[22px] text-[#525252]">Konfirmasi untuk mengakhiri sesi Anda di perangkat ini. Anda dapat masuk kembali kapan saja dengan akun DENSO Anda.</p>
        <form method="POST" action="?route=/auth/logout" class="mt-[24px] flex flex-col-reverse gap-[12px] sm:flex-row sm:justify-end">
            <input type="hidden" name="_csrf" value="<?= htmlspecialchars($csrfVal, ENT_QUOTES, 'UTF-8') ?>">
            <a href="?route=/student" class="fd-btn fd-btn-secondary fd-btn-md w-full rounded-full sm:w-auto">Kembali</a>
            <button type="submit" class="fd-btn fd-btn-primary fd-btn-md w-full rounded-full sm:w-auto">
                <span class="material-symbols-outlined" style="font-size:18px;">logout</span>
                <span>Ya, keluar</span>
            </button>
        </form>
    </main>
</body>
</html>
    <?php
}
