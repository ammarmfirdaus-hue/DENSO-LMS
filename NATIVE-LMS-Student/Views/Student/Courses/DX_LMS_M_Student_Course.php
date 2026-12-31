<?php

/**
 * Student courses list and catalog view.
 * Displays enrolled courses or elective catalog cards.
 */

// Converts a single active course record into a schedule timeline item.
function dlsFormatSingleScheduleCourse(array $sc): array
{
    $rawStart = $sc['start_date'] ?? (!empty($sc['created_at']) ? substr((string) $sc['created_at'], 0, 10) : date('Y-m-d'));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $rawStart)) {
        $rawStart = date('Y-m-d');
    }
    $hasExplicitEnd = !empty($sc['end_date']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $sc['end_date']);
    $days = strcasecmp((string) ($sc['category'] ?? ''), 'Wajib') === 0 ? 30 : 45;
    $rawEnd = $hasExplicitEnd ? (string) $sc['end_date'] : date('Y-m-d', strtotime($rawStart . ' +' . $days . ' days'));
    $sessions = is_array($sc['sessions'] ?? null) ? $sc['sessions'] : [];
    $completedSessions = count(array_filter($sessions, static fn ($s) => ($s['status'] ?? '') === 'selesai'));
    $quizInfo = is_array($sc['quiz'] ?? null) ? $sc['quiz'] : [];
    return [
        'id' => (string) ($sc['id'] ?? ''),
        'title' => (string) ($sc['title'] ?? 'Kursus'),
        'category' => (string) ($sc['category'] ?? 'Umum'),
        'status' => (string) ($sc['status'] ?? 'belum_dimulai'),
        'progress' => (int) ($sc['progress'] ?? 0),
        'has_access' => true,
        'modules_count' => (int) ($sc['modules_count'] ?? count($sessions)),
        'completed_sessions' => $completedSessions,
        'quiz_status' => (string) ($quizInfo['status'] ?? 'terkunci'),
        'quiz_score' => $quizInfo['score'] ?? ($sc['quiz_score'] ?? null),
        'start_date' => $rawStart,
        'deadline' => $rawEnd,
        'is_estimated_deadline' => !$hasExplicitEnd,
        'url' => '?route=/student/course/detail&id=' . urlencode((string) ($sc['id'] ?? '')),
    ];
}

// Builds normalized schedule data items for active student courses.
function dlsBuildStudentCourseScheduleItems(array $source): array
{
    $items = [];
    foreach ($source as $sc) {
        if (!empty($sc['has_access'])) {
            $items[] = dlsFormatSingleScheduleCourse($sc);
        }
    }
    return $items;
}

// Renders the filter chips, inline search bar, sort selector, and view switcher.
function dlsRenderStudentCourseToolbar(bool $isCatalogPage, array $courses, array $filters): void
{
    ?>
        <section data-dls-no-skeleton class="dls-course-list-heading flex flex-col gap-2.5 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-3 sm:flex-row sm:items-center sm:justify-between">
            <?php if (!$isCatalogPage) : ?>
            <div id="chip-container" data-dls-action-ignore="true" class="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <button type="button" class="filter-chip is-active shrink-0 whitespace-nowrap" data-filter="Semua" aria-pressed="true">Semua</button>
                <?php foreach ($filters as $f) : ?>
                <button type="button" class="filter-chip shrink-0 whitespace-nowrap" data-filter="<?= e($f) ?>" aria-pressed="false"><?= e($f) ?></button>
                <?php endforeach; ?>
            </div>
            <?php else : ?>
            <p class="text-xs font-medium text-[#666d75] dark:text-slate-400">Menampilkan <strong class="text-[#25292e] dark:text-white"><?= count($courses) ?></strong> kursus tersedia</p>
            <?php endif; ?>
            <div class="flex flex-nowrap items-center gap-2 w-full sm:w-auto">
                <label class="relative flex-1 min-w-0 sm:flex-none sm:w-56">
                    <span class="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#666d75]" aria-hidden="true">search</span>
                    <input id="inlineCourseSearch" type="search" oninput="var s=document.getElementById('searchInput');if(s){s.value=this.value;s.dispatchEvent(new Event('input'));}" class="h-10 w-full rounded-[10px] border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#121212] pl-9 pr-3 text-[13px] text-[#25292e] dark:text-white outline-none transition focus:border-[#d71920] focus:ring-2 focus:ring-[#d71920]/15" placeholder="Cari judul kursus...">
                </label>
                <select id="courseSortSelect" aria-label="Urutkan course" class="dls-course-sort-select h-10 w-[132px] sm:w-auto shrink-0 rounded-[10px] border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#121212] pl-3 text-[13px] font-semibold text-[#25292e] dark:text-[#ededed] cursor-pointer outline-none transition focus:border-[#d71920] focus:ring-2 focus:ring-[#d71920]/15">
                    <option value="default">Urutkan</option>
                    <?php if (!$isCatalogPage) : ?>
                    <option value="progress_desc">Progres Tertinggi</option>
                    <option value="progress_asc">Progres Terendah</option>
                    <?php endif; ?>
                    <option value="alpha">Nama A–Z</option>
                </select>
                <fieldset data-dls-action-ignore="true" class="hidden sm:inline-flex border-0 m-0 min-w-0 rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#242424] p-0.5" aria-label="Mode tampilan daftar">
                    <button type="button" id="viewGridBtn" title="Tampilan Grid" aria-label="Tampilan Grid" class="inline-flex size-8 cursor-pointer items-center justify-center rounded-md bg-white dark:bg-[#1a1a1a] text-[#25292e] dark:text-[#ededed] transition">
                        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">grid_view</span>
                    </button>
                    <button type="button" id="viewListBtn" title="Tampilan Daftar" aria-label="Tampilan Daftar" class="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-[#666d75] dark:text-[#8f8f8f] transition">
                        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">view_list</span>
                    </button>
                </fieldset>
            </div>
        </section>
    <?php
}

// Renders the course cards grid and empty states.
function dlsRenderStudentCourseGrid(array $coursesList, string $cardContext, string $emptyDesc): void
{
    ?>
        <section id="course-results" data-api-course-list data-dls-content-target class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[18px] pt-[6px]">
            <?php foreach ($coursesList as $c) :
                dlsRenderComponent('DX_LMS_M_Course_Card', ['c' => $c, 'card_context' => $cardContext]);
            endforeach; ?>
            <?php if (empty($coursesList)) : ?>
            <div class="col-span-full flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] px-6 py-12 text-center">
                <span class="material-symbols-outlined mb-3 block text-[44px] text-[#666d75] dark:text-[#8f8f8f] opacity-60" aria-hidden="true">menu_book</span>
                <h2 class="text-[18px] font-bold text-[#25292e] dark:text-[#ededed]">Belum ada kursus tersedia</h2>
                <p class="mt-2 text-[14px] leading-relaxed text-[#666d75] dark:text-[#8f8f8f]"><?= $emptyDesc ?></p>
            </div>
            <?php else : ?>
            <div id="courseFilterEmpty" class="hidden col-span-full [&:not(.hidden)]:flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] px-6 py-12 text-center">
                <span class="material-symbols-outlined mb-3 block text-[40px] text-[#666d75] dark:text-[#8f8f8f] opacity-60" aria-hidden="true">search_off</span>
                <h2 class="text-[16px] font-bold text-[#25292e] dark:text-[#ededed]">Tidak ada kursus yang cocok dengan kriteria filter.</h2>
                <p class="mt-1.5 text-[13px] text-[#666d75] dark:text-[#8f8f8f]">Coba ubah kata kunci pencarian atau pilih filter kategori lainnya.</p>
            </div>
            <?php endif; ?>
        </section>
    <?php
}

// Renders loading skeleton placeholders while course cards hydrate.
function dlsRenderStudentCourseSkeleton(): void
{
    ?>
        <section id="dlsCourseCardsSkeleton" data-dls-content-skeleton aria-hidden="true" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[18px] pt-[6px]">
            <?php for ($sk = 0; $sk < 6; $sk++) : ?>
            <div class="dls-skel-card overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
                <div class="dls-skel-box h-36 w-full rounded-none"></div>
                <div class="space-y-3 p-4">
                    <div class="dls-skel-box h-3 w-20 rounded-full"></div>
                    <div class="dls-skel-box h-4 w-5/6 rounded-md"></div>
                    <div class="dls-skel-box h-3 w-full rounded-md"></div>
                    <div class="dls-skel-box h-3 w-2/3 rounded-md"></div>
                    <div class="pt-2"><div class="dls-skel-box h-9 w-full rounded-xl"></div></div>
                </div>
            </div>
            <?php endfor; ?>
        </section>
    <?php
}

// Renders the My Courses / Catalog page view.
function dlsRenderViewDxLmsMStudentCourse(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $isCatalogPage = ($page_mode ?? 'my_course') === 'catalog';
    $basePathStr = (string) ($base_path ?? '');
    $coursesList = is_array($courses ?? null) ? $courses : [];
    $allCoursesList = is_array($all_courses ?? null) ? $all_courses : $coursesList;
    $filtersList = is_array($filters ?? null) ? $filters : [];
    $pageTitle = ($isCatalogPage ? 'Katalog Kursus' : 'Kursus Saya') . ' - LMS';
    $notifCountVal = (int) ($stats['unread_notifs'] ?? 0);
    $scheduleItems = dlsBuildStudentCourseScheduleItems($allCoursesList);
    $schedCssUrl = $basePathStr . 'assets/css/pages/DX_LMS_M_Course_Schedule.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/pages/DX_LMS_M_Course_Schedule.css');
    $schedJsUrl = $basePathStr . 'assets/js/pages/DX_LMS_M_Course_Schedule.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_M_Course_Schedule.js');
    $courseJsUrl = $basePathStr . 'assets/js/pages/DX_LMS_M_Student_Course.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_M_Student_Course.js');
    $cardContext = $isCatalogPage ? 'catalog' : 'course';
    $introSubtitle = $isCatalogPage
        ? 'Pilih kursus tambahan untuk memperluas keterampilanmu (' . count($coursesList) . ' tersedia).'
        : 'Fokus selesaikan kursus wajib dan pilihan yang sedang berjalan (' . count($coursesList) . ' aktif).';
    $emptyDesc = $isCatalogPage
        ? 'Kursus pilihan yang dapat didaftarkan belum tersedia. Silakan kembali lagi setelah Admin/Teacher memublikasikan kursus.'
        : 'Kursus yang sedang dipelajari belum tersedia.';
    ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['page_title' => $pageTitle, 'base_path' => $basePathStr, 'skip_head_title' => true]); ?>
    <?php if (!$isCatalogPage) : ?>
    <link rel="stylesheet" href="<?= htmlspecialchars($schedCssUrl, ENT_QUOTES, 'UTF-8') ?>">
    <?php endif; ?>
</head>
<body class="dls-app-shell bg-surface text-on-surface font-body-md antialiased min-h-screen flex flex-col pt-safe">
    <?php dlsRenderComponent('DX_LMS_M_Header', [
        'header_title' => $isCatalogPage ? 'Katalog Kursus' : 'Kursus Saya',
        'notif_count' => $notifCountVal,
    ]); ?>

    <main class="dls-main flex-1 overflow-y-auto space-y-[18px] pb-[96px] pt-[72px] px-[18px]" data-student-courses>
        <output data-api-status hidden class="block rounded-[12px] bg-[#FEE2E2] p-[12px] text-[14px] font-medium text-[#EF4444]"></output>
        <?php dlsRenderComponent('DX_LMS_M_Workspace_Topbar', [
            'topbar_title' => $isCatalogPage ? 'Katalog Kursus' : 'Kursus Saya',
            'topbar_subtitle' => $isCatalogPage
                ? 'Daftar seluruh kursus yang tersedia untuk dipelajari.'
                : 'Daftar kursus wajib dan kursus pilihan yang sedang Anda pelajari.',
            'topbar_search_id' => 'searchInput',
            'topbar_search_placeholder' => 'Cari judul kursus...',
            'notif_count' => $notifCountVal,
            'stats' => $stats ?? [],
        ]); ?>

        <div class="flex flex-col gap-3">
            <section class="flex items-center justify-between gap-3">
                <div class="min-w-0 flex-1">
                    <h2 class="hidden lg:block text-xl font-bold tracking-tight text-[#25292e] dark:text-slate-100"><?= $isCatalogPage ? 'Katalog Kursus' : 'Kursus Saya' ?></h2>
                    <p class="text-[13px] leading-snug sm:text-sm text-[#666d75] dark:text-slate-400"><?= $introSubtitle ?></p>
                </div>
                <?php if (!$isCatalogPage) : ?>
                <button type="button" id="btnOpenCourseSchedule" data-dls-action-ignore="true" class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] px-3.5 text-xs font-semibold text-[#25292e] dark:text-slate-200 shadow-sm transition hover:border-[#d71920] hover:text-[#d71920] cursor-pointer">
                    <span class="material-symbols-outlined text-[16px] text-[#d71920]" aria-hidden="true">calendar_month</span>
                    <span>Jadwal</span>
                    <span class="rounded-full bg-[#f3f1ee] dark:bg-[#2e2e2e] px-1.5 py-0.5 text-[10.5px] font-bold leading-none tabular-nums"><?= count($scheduleItems) ?></span>
                </button>
                <?php endif; ?>
            </section>

            <?php dlsRenderStudentCourseToolbar($isCatalogPage, $coursesList, $filtersList); ?>
        </div>

        <?php dlsRenderStudentCourseSkeleton(); ?>

        <?php dlsRenderStudentCourseGrid($coursesList, $cardContext, $emptyDesc); ?>

        <div data-dls-content-target>
            <?php dlsRenderComponent('DX_LMS_M_Pagination'); ?>
        </div>
    </main>

    <?php dlsRenderComponent('DX_LMS_M_Student_Bottom_Nav', [
        'active_tab' => $active_tab ?? ($isCatalogPage ? 'catalog' : 'course'),
        'base_path' => $basePathStr,
        'notif_count' => $notifCountVal,
    ]); ?>
    <?php if (!$isCatalogPage) :
        dlsRenderPartial('Student/Courses/partials/DX_LMS_M_Course_Schedule_Modal', ['scheduleItems' => $scheduleItems]); ?>
    <script src="<?= htmlspecialchars($schedJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php endif; ?>
    <script src="<?= htmlspecialchars($courseJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
</body>
</html>
    <?php
}
