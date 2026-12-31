<?php

/**
 * Forum single thread & replies view.
 */
function dlsRenderViewDxLmsTStudentForumThread(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $courseIdStr = (string) ($courseId ?? '');
    $sessionIdStr = (string) ($sessionId ?? '');
    $isRiwayatFlag = !empty($isRiwayat);
    $sessionTitle = 'Diskusi Sesi';
    foreach (($course['sessions'] ?? []) as $sessItem) {
        if ((string) ($sessItem['id'] ?? '') === $sessionIdStr) {
            $sessionTitle = (string) ($sessItem['title'] ?? 'Diskusi Sesi');
            break;
        }
    }
    $pageTitle = 'Diskusi - ' . e((string) ($course['title'] ?? ''));
    $backUrl = '?route=/student/forum/category&course_id=' . rawurlencode(publicCourseId($courseIdStr))
        . '&category_type=materi&session_id=' . rawurlencode(publicSessionId($sessionIdStr))
        . ($isRiwayatFlag ? '&is_riwayat=true' : '');
    ?>
<!doctype html>
<html lang="id">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['page_title' => $pageTitle, 'skip_head_title' => true]); ?>
    <script nonce="<?= function_exists('dlsCspNonce') ? htmlspecialchars(dlsCspNonce(), ENT_QUOTES, 'UTF-8') : '' ?>">window.DLS_FORUM_API_BASE = <?= json_encode(function_exists('dlsBrowserApiBase') ? dlsBrowserApiBase() : SSO_API_URL, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?>;</script>
    <script src="assets/js/forum/DX_LMS_M_Forum_Utils.js?v=20261229" defer></script>
    <script src="assets/js/forum/DX_LMS_M_Forum_Category_View.js?v=20261227" defer></script>
    <script src="assets/js/forum/DX_LMS_M_Forum_Thread_View.js?v=20261227" defer></script>
    <script src="assets/js/forum/DX_LMS_M_Forum_Client.js?v=20261227" defer></script>
</head>
<body class="dls-app-shell min-h-screen bg-surface text-on-surface antialiased flex flex-col pt-safe">
    <?php dlsRenderComponent('DX_LMS_M_Header', ['header_title' => 'Diskusi', 'show_back' => true, 'back_url' => $backUrl]); ?>
    <main class="dls-main flex-1 min-w-0 overflow-y-auto px-4 pb-24 pt-[76px] sm:px-6 lg:pb-10">
        <div class="mx-auto w-full max-w-4xl min-w-0 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div class="flex min-w-0 flex-wrap items-center gap-2 text-xs">
                    <a href="<?= e($backUrl) ?>" class="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-semibold text-slate-700 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-red-800 dark:hover:text-red-300">
                        <span class="material-symbols-outlined text-[15px]" aria-hidden="true">arrow_back</span>
                        <span>Daftar Topik</span>
                    </a>
                    <span class="text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
                    <span class="inline-flex items-center rounded-md bg-red-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#d71920] dark:bg-red-950/50 dark:text-red-300"><?= e($courseIdStr) ?></span>
                    <span class="truncate font-semibold text-slate-700 dark:text-slate-200"><?= e((string) ($course['title'] ?? '')) ?></span>
                    <span class="hidden text-slate-300 sm:inline dark:text-slate-700" aria-hidden="true">·</span>
                    <span class="hidden truncate text-slate-500 sm:inline dark:text-slate-400"><?= e($sessionTitle) ?></span>
                </div>

                <div class="flex shrink-0 items-center gap-2">
                    <span data-forum-status class="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">Memuat status…</span>
                </div>
            </div>

            <div data-forum-view="thread" data-thread-id="<?= e((string) ($threadId ?? '')) ?>" data-course-code="<?= e($courseIdStr) ?>" data-session-code="<?= e($sessionIdStr) ?>" data-read-only="<?= $isRiwayatFlag ? 'true' : 'false' ?>" data-current-user-name="<?= e((string) ($_SESSION['student_name'] ?? 'Student')) ?>">
                <p data-forum-message hidden class="mb-3"></p>
                <div data-thread-content aria-live="polite" class="space-y-4">
                    <div class="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div class="flex items-center gap-3">
                            <div class="size-10 rounded-full bg-slate-200 dark:bg-slate-800"></div>
                            <div class="space-y-2">
                                <div class="h-3.5 w-36 rounded bg-slate-200 dark:bg-slate-800"></div>
                                <div class="h-3 w-24 rounded bg-slate-100 dark:bg-slate-800/60"></div>
                            </div>
                        </div>
                        <div class="h-5 w-2/3 rounded bg-slate-200 dark:bg-slate-800"></div>
                        <div class="space-y-2">
                            <div class="h-3.5 w-full rounded bg-slate-100 dark:bg-slate-800/60"></div>
                            <div class="h-3.5 w-4/5 rounded bg-slate-100 dark:bg-slate-800/60"></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </main>
    <?php dlsRenderComponent('DX_LMS_M_Student_Bottom_Nav', ['active_tab' => $isRiwayatFlag ? 'riwayat' : 'course']); ?>
</body>
</html>
    <?php
}
