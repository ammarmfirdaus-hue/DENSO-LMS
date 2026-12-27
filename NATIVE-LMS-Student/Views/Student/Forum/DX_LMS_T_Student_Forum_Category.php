<?php
/**
 * @var mixed $course
 * @var string|int $courseId
 * @var string|int $sessionId
 * @var string $categoryType
 * @var bool $isRiwayat
 * @var string $categoryTitle
 * @var bool $isLocked
 */
$pageTitle = 'Forum Diskusi - ' . e($course['title']);
$coursePublicId = publicCourseId($courseId);
$sessionPublicId = publicSessionId($sessionId);
$categoryUrl = '?route=/student/forum/category&course_id=' . rawurlencode($coursePublicId)
    . '&category_type=' . rawurlencode((string) $categoryType) . '&session_id=' . rawurlencode($sessionPublicId)
    . ($isRiwayat ? '&is_riwayat=true' : '');
$backUrl = '?route=/student/course/detail&id=' . rawurlencode($coursePublicId) . '&tab=forum'
    . ($isRiwayat ? '&is_riwayat=true' : '');
?>
<!doctype html>
<html lang="id">
<head>
    <?php $page_title = $pageTitle;
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php'; ?>
    <script>window.DLS_FORUM_API_BASE = <?= json_encode(SSO_API_URL, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?>;</script>
    <script src="assets/js/forum/DX_LMS_M_Forum_Utils.js?v=20261227" defer></script>
    <script src="assets/js/forum/DX_LMS_M_Forum_Category_View.js?v=20261227" defer></script>
    <script src="assets/js/forum/DX_LMS_M_Forum_Thread_View.js?v=20261227" defer></script>
    <script src="assets/js/DX_LMS_M_Forum_Client.js?v=20261227" defer></script>
</head>
<body class="dls-app-shell min-h-screen bg-surface text-on-surface antialiased flex flex-col pt-safe">
    <?php $header_title = 'Forum Diskusi';
    $show_back = true;
    $back_url = $backUrl;
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php'; ?>
    <main class="dls-main flex-1 min-w-0 overflow-y-auto px-4 pb-24 pt-[76px] sm:px-6 lg:pb-10">
        <div class="mx-auto w-full max-w-4xl min-w-0 space-y-4">
            <!-- Hero Header Card -->
            <section class="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div class="h-1 w-full bg-linear-to-r from-[#d71920] via-[#EF4444] to-amber-500"></div>
                <div class="p-4 sm:p-6">
                    <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div class="min-w-0 flex-1 space-y-2">
                            <div class="flex flex-wrap items-center gap-2 text-xs">
                                <a href="<?= e($backUrl) ?>"
                                   class="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-semibold text-slate-700 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                    <span class="material-symbols-outlined text-[15px]" aria-hidden="true">arrow_back</span>
                                    <span>Kembali</span>
                                </a>
                                <span class="inline-flex items-center rounded-md bg-red-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#d71920] dark:bg-red-950/50 dark:text-red-300">
                                    <?= e((string) $courseId) ?>
                                </span>
                                <span class="truncate font-medium text-slate-500 dark:text-slate-400">
                                    <?= e((string) ($course['title'] ?? '')) ?>
                                </span>
                            </div>

                            <h1 class="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-white">
                                <?= e((string) $categoryTitle) ?>
                            </h1>

                            <div class="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                <span data-forum-status class="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                    Memuat status…
                                </span>
                                <span data-thread-count class="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                    0 diskusi
                                </span>
                            </div>
                        </div>

                        <?php if (!$isRiwayat && !$isLocked) : ?>
                        <div class="shrink-0 sm:self-center">
                            <a data-new-topic-link
                               href="?route=/student/forum/new&amp;course_id=<?= rawurlencode($coursePublicId) ?>&amp;category_type=<?= rawurlencode((string) $categoryType) ?>&amp;session_id=<?= rawurlencode($sessionPublicId) ?>"
                               class="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#d71920] px-4 py-2.5 text-xs font-bold !text-white shadow-xs transition hover:bg-[#b9141b] hover:!text-white dark:bg-[#d71920] dark:hover:bg-[#EF4444] dark:!text-white active:scale-[0.98] sm:w-auto">
                                <span class="material-symbols-outlined text-[18px] !text-white" aria-hidden="true">edit_square</span>
                                <span>Mulai Diskusi</span>
                            </a>
                        </div>
                        <?php endif; ?>
                    </div>
                </div>
            </section>

            <?php if ($isRiwayat) : ?>
            <div class="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                <span class="material-symbols-outlined shrink-0 text-[18px] text-slate-500" aria-hidden="true">lock_clock</span>
                <span>Course telah tuntas. Forum ini bersifat arsip (hanya baca).</span>
            </div>
            <?php elseif ($isLocked) : ?>
            <div class="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                <span class="material-symbols-outlined shrink-0 text-[18px]" aria-hidden="true">lock</span>
                <span>Selesaikan materi sesi ini terlebih dahulu untuk berpartisipasi.</span>
            </div>
            <?php endif; ?>

            <div class="space-y-4"
                 data-forum-view="category"
                 data-course-code="<?= e((string) $courseId) ?>"
                 data-session-code="<?= e((string) $sessionId) ?>"
                 data-read-only="<?= $isRiwayat ? 'true' : 'false' ?>"
                 data-locked="<?= $isLocked ? 'true' : 'false' ?>"
                 data-category-url="<?= e($categoryUrl) ?>">
                <p data-forum-message hidden></p>

                <!-- Search & Sort Toolbar -->
                <div class="flex flex-col gap-2.5 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
                    <div class="relative flex-1">
                        <span class="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-slate-400" aria-hidden="true">search</span>
                        <label for="forumCategorySearchInput" class="sr-only">Cari topik diskusi</label>
                        <input id="forumCategorySearchInput"
                               type="search"
                               data-forum-search
                               aria-label="Cari topik diskusi"
                               placeholder="Cari topik, isi diskusi, atau penulis..."
                               class="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#d71920] focus:bg-white focus:ring-2 focus:ring-red-500/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                    </div>
                    <div data-dls-action-ignore="true" class="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50 p-1 text-[11px] dark:border-slate-700 dark:bg-slate-800/60" role="group" aria-label="Urutkan diskusi">
                        <button type="button" data-cat-sort="latest" class="cursor-pointer rounded-lg bg-white px-2.5 py-1 font-bold text-slate-900 shadow-xs transition dark:bg-slate-700 dark:text-white">Terbaru</button>
                        <button type="button" data-cat-sort="popular" class="cursor-pointer rounded-lg px-2.5 py-1 font-semibold text-slate-500 transition hover:text-slate-800 dark:text-slate-400 dark:hover:text-white">Terpopuler</button>
                        <button type="button" data-cat-sort="replies" class="cursor-pointer rounded-lg px-2.5 py-1 font-semibold text-slate-500 transition hover:text-slate-800 dark:text-slate-400 dark:hover:text-white">Teraktif</button>
                    </div>
                </div>

                <div data-forum-list class="min-w-0 space-y-3" aria-live="polite">
                    <div class="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                        <div class="h-4 w-1/3 rounded bg-slate-200 dark:bg-slate-800"></div>
                        <div class="h-3.5 w-3/4 rounded bg-slate-100 dark:bg-slate-800/60"></div>
                    </div>
                </div>

                <div class="mt-4">
                    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Pagination.php'; ?>
                </div>
            </div>
        </div>
    </main>
    <?php $active_tab = $isRiwayat ? 'riwayat' : 'course';
    include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php'; ?>
</body>
</html>
