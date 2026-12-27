<?php
/**
 * @var string $categoryUrl
 * @var string|int $courseId
 * @var mixed $course
 * @var mixed $session
 * @var string|int $sessionId
 */
$pageTitle = 'Mulai Diskusi - LMS';
$backUrl = $categoryUrl;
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
    <?php $header_title = 'Mulai Diskusi';
    $show_back = true;
    $back_url = $backUrl;
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php'; ?>
    <main class="dls-main flex-1 min-w-0 overflow-y-auto px-4 pb-24 pt-[76px] sm:px-6 lg:pb-10">
        <div class="mx-auto w-full max-w-3xl min-w-0 space-y-4">
            <!-- Contextual Breadcrumb -->
            <div class="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <a href="<?= e($backUrl) ?>"
                   class="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-semibold text-slate-700 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <span class="material-symbols-outlined text-[15px]" aria-hidden="true">arrow_back</span>
                    <span>Daftar Topik</span>
                </a>
                <span class="text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
                <span class="inline-flex items-center rounded-md bg-red-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#d71920] dark:bg-red-950/50 dark:text-red-300">
                    <?= e((string) $courseId) ?>
                </span>
                <span class="truncate font-semibold text-slate-700 dark:text-slate-200">
                    <?= e((string) ($course['title'] ?? '')) ?>
                </span>
                <span class="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                <span class="truncate text-slate-500 dark:text-slate-400">
                    <?= e((string) ($session['title'] ?? '')) ?>
                </span>
            </div>

            <!-- Elevated Composer Card -->
            <section data-forum-view="new"
                     data-course-code="<?= e((string) $courseId) ?>"
                     data-session-code="<?= e((string) $sessionId) ?>"
                     data-category-url="<?= e($categoryUrl) ?>"
                     data-read-only="false"
                     class="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div class="h-1 w-full bg-linear-to-r from-[#d71920] via-[#EF4444] to-amber-500"></div>
                <div class="p-5 sm:p-6">
                    <div class="mb-5 flex items-center gap-3">
                        <span class="grid size-10 shrink-0 place-items-center rounded-xl bg-red-50 text-[#d71920] dark:bg-red-950/50 dark:text-red-300">
                            <span class="material-symbols-outlined text-[22px]" aria-hidden="true">forum</span>
                        </span>
                        <div>
                            <h1 class="text-lg font-bold text-slate-900 sm:text-xl dark:text-white">Mulai Topik Diskusi Baru</h1>
                            <p class="text-xs text-slate-500 dark:text-slate-400">Ajukan pertanyaan atau berbagi temuan lapangan pada sesi ini.</p>
                        </div>
                    </div>

                    <p data-forum-message hidden class="mb-4"></p>

                    <form data-forum-new-form data-persist-form="true" class="space-y-4">
                        <div>
                            <div class="mb-1.5 flex items-center justify-between">
                                <label class="text-xs font-bold text-slate-700 dark:text-slate-200" for="forum-title">Judul Diskusi <span class="text-red-600">*</span></label>
                                <span data-title-counter class="font-mono text-[11px] text-slate-400">0 / 200</span>
                            </div>
                            <input id="forum-title"
                                   name="title"
                                   type="text"
                                   required
                                   minlength="3"
                                   maxlength="200"
                                   class="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#d71920] focus:bg-white focus:ring-2 focus:ring-red-500/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                   placeholder="Contoh: Cara menerapkan standar 5S di stasiun perakitan">
                        </div>

                        <div>
                            <div class="mb-1.5 flex items-center justify-between">
                                <label class="text-xs font-bold text-slate-700 dark:text-slate-200" for="forum-body">Isi Diskusi <span class="text-red-600">*</span></label>
                                <span data-body-counter class="font-mono text-[11px] text-slate-400">0 / 2000</span>
                            </div>
                            <textarea id="forum-body"
                                      name="body"
                                      required
                                      maxlength="2000"
                                      rows="6"
                                      class="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm leading-relaxed text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#d71920] focus:bg-white focus:ring-2 focus:ring-red-500/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                      placeholder="Jelaskan konteks pertanyaan atau pengalaman Anda secara jelas..."></textarea>
                        </div>

                        <div data-new-image-dropzone></div>

                        <div class="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-end dark:border-slate-800">
                            <a href="<?= e($categoryUrl) ?>"
                               class="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                Batal
                            </a>
                            <button type="submit"
                                    class="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#d71920] px-5 text-xs font-bold text-white shadow-xs transition hover:bg-[#b9141b] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50">
                                <span class="material-symbols-outlined text-[17px]" aria-hidden="true">send</span>
                                <span>Publikasikan Diskusi</span>
                            </button>
                        </div>
                    </form>
                </div>
            </section>
        </div>
    </main>
    <?php $active_tab = 'course';
    include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php'; ?>
</body>
</html>
