<?php

/**
 * Dashboard Student — Pure Tailwind, 100% Real DB Data, Zero Fake Charts.
 */

// Summarizes one course into normalized progress counts and a chart entry.
function dlsSummarizeDashboardCourse(array $cr): array
{
    $mc = (int) ($cr['modules_count'] ?? 0);
    $st = (string) ($cr['status'] ?? '');
    $isDone = $st === 'selesai';
    $fallbackDone = $isDone ? $mc : (int) round(((int) ($cr['progress'] ?? 0) / 100) * $mc);
    $dm = isset($cr['completed_modules']) ? (int) $cr['completed_modules'] : $fallbackDone;
    $dm = min($mc, max(0, $dm));
    $pct = $isDone ? 100 : (int) ($cr['progress'] ?? 0);

    $chartStatus = 'belum';
    if ($isDone) {
        $chartStatus = 'selesai';
    } elseif ($st === 'sedang_dipelajari' || $pct > 0 || $dm > 0) {
        $chartStatus = 'berjalan';
    }

    $rawTitle = trim((string) ($cr['title'] ?? 'Kursus'));
    $shortTitle = mb_strlen($rawTitle) > 26 ? mb_substr($rawTitle, 0, 24) . '…' : $rawTitle;
    $cid = (string) ($cr['public_id'] ?? publicCourseId((string) ($cr['id'] ?? '')));
    return [
        'modules_count' => $mc,
        'done_modules' => $dm,
        'bucket' => $chartStatus,
        'chart_entry' => [
            'label' => $shortTitle,
            'title' => $rawTitle,
            'progress' => max(0, min(100, $pct)),
            'done' => $dm,
            'total' => $mc,
            'status' => $chartStatus,
            'category' => (string) ($cr['category'] ?? 'Wajib'),
            'url' => '?route=/student/course/detail&id=' . urlencode($cid),
        ],
    ];
}

// Builds summary counts, Chart.js dataset, next course pointer, and week strip data for dashboard rendering.
function dlsBuildStudentDashboardViewState(array $courses, array $allCourses, array $stats): array
{
    $totalModules = 0;
    $doneModules = 0;
    $counts = ['selesai' => 0, 'berjalan' => 0, 'belum' => 0];
    $chartCourses = [];

    foreach ($courses as $cr) {
        $item = dlsSummarizeDashboardCourse($cr);
        $totalModules += $item['modules_count'];
        $doneModules += $item['done_modules'];
        $counts[$item['bucket']]++;
        $chartCourses[] = $item['chart_entry'];
    }

    $nextCourse = dlsFindDashboardNextCourse($courses);
    $catalogAvailableCount = count(array_filter($allCourses, static function (array $c): bool {
        $hasAccess = !empty($c['has_access']);
        $scope = strtolower(trim((string) ($c['enrollment_scope'] ?? 'all')));
        $isOpt = in_array(strtolower(trim((string) ($c['category'] ?? ''))), ['pilihan', 'opsional', 'optional'], true);
        return !$hasAccess && $isOpt && ($scope === '' || $scope === 'all');
    }));

    return [
        'totalModules' => $totalModules,
        'doneModules' => $doneModules,
        'overallPct' => $totalModules > 0 ? (int) round(($doneModules / $totalModules) * 100) : 0,
        'inProgressCount' => $counts['berjalan'],
        'notStartedCount' => $counts['belum'],
        'completedCourseCount' => $counts['selesai'],
        'chartCourses' => $chartCourses,
        'nextCourse' => $nextCourse,
        'catalogAvailableCount' => $catalogAvailableCount,
        'activeCount' => (int) ($stats['active_count'] ?? 0),
        'completedCount' => (int) ($stats['completed_count'] ?? 0),
        'avgScore' => (int) round((float) ($stats['avg_score'] ?? 0)),
        'certCount' => (int) ($stats['total_certificates'] ?? (int) ($stats['completed_count'] ?? 0)),
        'unreadNotifs' => (int) ($stats['unread_notifs'] ?? 0),
        'weekStrip' => dlsBuildDashboardWeekStrip(),
    ];
}

// Finds the first in-progress or not-yet-completed course for the primary CTA.
function dlsFindDashboardNextCourse(array $courses): ?array
{
    foreach ($courses as $c) {
        if (($c['status'] ?? '') === 'sedang_dipelajari') {
            return $c;
        }
    }
    foreach ($courses as $c) {
        if (($c['status'] ?? '') !== 'selesai') {
            return $c;
        }
    }
    return null;
}

// Builds the 5-day localized week strip centered on today.
function dlsBuildDashboardWeekStrip(): array
{
    $isEnLocale = class_exists('Lang') && Lang::locale() === 'en';
    $dayNames = $isEnLocale
        ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
        : ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    $monthShort = $isEnLocale
        ? [1 => 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
        : [1 => 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    $weekDays = [];
    for ($offset = -2; $offset <= 2; $offset++) {
        $ts = strtotime(($offset >= 0 ? '+' : '') . $offset . ' days');
        $weekDays[] = ['name' => $dayNames[(int) date('w', $ts)], 'num' => date('d', $ts), 'today' => $offset === 0];
    }
    return [
        'days' => $weekDays,
        'currentMonth' => $monthShort[(int) date('n')] . ' ' . date('Y'),
    ];
}

// Renders the primary continue-learning CTA card and interactive Chart.js analytics section.
function dlsRenderDashboardHeroAndCharts(array $state, string $surfaceCls): void
{
    $nextCourse = $state['nextCourse'];
    $chartCourses = $state['chartCourses'];
    $doneModules = $state['doneModules'];
    $totalModules = $state['totalModules'];
    $overallPct = $state['overallPct'];
    $activeCount = $state['activeCount'];
    $completedCount = $state['completedCount'];
    $avgScore = $state['avgScore'];
    $certCount = $state['certCount'];
    $avgScoreText = ($completedCount > 0 || $avgScore > 0) ? ($avgScore . '%') : '—';
    $statBtnCls = 'flex flex-col items-start gap-1 rounded-xl border border-[#f0ede8] dark:border-[#2a2a2a] bg-[#f8f7f5] dark:bg-[#222222] px-3 py-2.5 text-left transition hover:border-[#d71920]/40 hover:bg-[#f3f1ee] dark:hover:bg-[#282828] sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:py-2 cursor-pointer min-w-0';
    ?>
    <?php if ($nextCourse) :
        $ncId = (string) ($nextCourse['public_id'] ?? publicCourseId((string) ($nextCourse['id'] ?? '')));
        $ncProg = (int) ($nextCourse['progress'] ?? 0);
        $ncMod = (int) ($nextCourse['modules_count'] ?? 0);
        $ncDone = isset($nextCourse['completed_modules']) ? (int) $nextCourse['completed_modules'] : 0;
        $ncStarted = ($nextCourse['status'] ?? '') === 'sedang_dipelajari';
        ?>
    <section class="<?= $surfaceCls ?> p-4 sm:p-5">
        <p class="text-[11px] font-bold uppercase tracking-wider text-[#d71920]"><?= $ncStarted ? 'Lanjutkan Belajar' : 'Mulai Dari Sini' ?></p>
        <div class="mt-3 flex flex-col sm:flex-row sm:items-center gap-4">
            <div class="w-full sm:w-40 aspect-video rounded-lg overflow-hidden bg-[#173e67] shrink-0">
                <?php if (!empty($nextCourse['thumbnail'])) : ?>
                    <img src="<?= e((string) $nextCourse['thumbnail']) ?>" alt="<?= e((string) $nextCourse['title']) ?>" width="320" height="180" fetchpriority="high" decoding="async" class="w-full h-full object-cover">
                <?php else : ?>
                    <div class="w-full h-full flex items-center justify-center text-white/90"><span class="material-symbols-outlined text-[32px]">school</span></div>
                <?php endif; ?>
            </div>
            <div class="flex-1 min-w-0 space-y-2.5">
                <div>
                    <h3 class="text-base font-bold text-[#25292e] dark:text-white leading-snug line-clamp-2"><?= e((string) $nextCourse['title']) ?></h3>
                    <p class="mt-0.5 text-xs text-[#666d75] dark:text-slate-400"><?= e((string) ($nextCourse['category'] ?? 'Wajib')) ?> &middot; <?= $ncDone ?>/<?= $ncMod ?> modul selesai</p>
                </div>
                <div class="flex items-center gap-3">
                    <div class="h-1.5 flex-1 rounded-full bg-[#f3f1ee] dark:bg-[#2e2e2e] overflow-hidden"><div class="h-full rounded-full bg-[#d71920]" style="width:<?= $ncProg ?>%"></div></div>
                    <span class="text-xs font-semibold tabular-nums text-[#25292e] dark:text-slate-200"><?= $ncProg ?>%</span>
                </div>
            </div>
            <a href="?route=/student/course/detail&amp;id=<?= urlencode($ncId) ?>" class="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#d71920] px-5 text-sm font-semibold text-white transition hover:bg-[#b9141b]">
                <span><?= $ncStarted ? 'Lanjutkan' : 'Mulai Belajar' ?></span>
                <span class="material-symbols-outlined text-[18px]">arrow_forward</span>
            </a>
        </div>
    </section>
    <?php endif; ?>

    <section class="grid grid-cols-1 lg:grid-cols-12 gap-4" aria-label="Statistik Belajar">
        <div class="lg:col-span-7 <?= $surfaceCls ?> p-4 sm:p-5 min-w-0">
            <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                    <h3 class="text-[15px] font-bold text-[#25292e] dark:text-[#ededed]">Progres Tiap Course</h3>
                    <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f]">Klik batang kursus untuk melihat ringkasan detail</p>
                </div>
                <div class="flex items-center gap-2">
                    <span class="hidden sm:inline text-xs font-medium tabular-nums text-[#666d75] dark:text-[#8f8f8f]"><?= $doneModules ?>/<?= $totalModules ?> modul</span>
                    <?php if (!empty($chartCourses)) : ?>
                    <div data-dls-action-ignore="true" class="inline-flex rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#242424] p-0.5 text-[11px] font-semibold">
                        <button type="button" data-chart-sort="progress" class="rounded-md bg-white dark:bg-[#1a1a1a] px-2 py-1 text-[#25292e] dark:text-[#ededed] cursor-pointer transition">Progres</button>
                        <button type="button" data-chart-sort="alpha" class="rounded-md px-2 py-1 text-[#666d75] dark:text-[#8f8f8f] cursor-pointer transition">A–Z</button>
                    </div>
                    <?php endif; ?>
                </div>
            </div>
            <?php if (!empty($chartCourses)) : ?>
            <div class="relative w-full" style="height: <?= max(200, min(360, count($chartCourses) * 40)) ?>px;"><canvas id="dlsCourseProgressChart" aria-label="Grafik progres per course"></canvas></div>
            <?php else : ?>
            <div class="flex h-48 items-center justify-center rounded-lg border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] text-xs text-[#666d75] dark:text-[#8f8f8f]">Belum ada data kursus untuk ditampilkan.</div>
            <?php endif; ?>
        </div>

        <div class="lg:col-span-5 <?= $surfaceCls ?> p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
            <div class="flex items-baseline justify-between gap-2">
                <h3 class="text-[15px] font-bold text-[#25292e] dark:text-[#ededed]">Ringkasan Belajar</h3>
                <a href="?route=/student/nilai" class="text-xs font-semibold text-[#d71920] hover:underline">Detail Nilai</a>
            </div>
            <div class="relative mx-auto flex h-[176px] w-[176px] items-center justify-center">
                <canvas id="dlsStatusDoughnutChart" aria-label="Grafik status kursus"></canvas>
                <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span class="text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-[#ededed]"><?= $overallPct ?>%</span>
                    <span class="text-[11px] font-medium text-[#666d75] dark:text-[#8f8f8f]">Progres Modul</span>
                </div>
            </div>
            <div data-dls-action-ignore="true" class="grid grid-cols-2 gap-2.5 border-t border-[#f3f1ee] dark:border-[#2e2e2e] pt-3.5 text-xs">
                <button type="button" data-stat-detail="active" class="<?= $statBtnCls ?>"><span class="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[#666d75] dark:text-[#9ca3af] whitespace-nowrap"><span class="size-2 shrink-0 rounded-full bg-[#2c5282] dark:bg-[#5b8fd9]"></span>Kursus Aktif</span><strong class="text-[15px] sm:text-xs font-bold tabular-nums text-[#25292e] dark:text-[#ededed]" data-api-active-courses><?= $activeCount ?></strong></button>
                <button type="button" data-stat-detail="completed" class="<?= $statBtnCls ?>"><span class="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[#666d75] dark:text-[#9ca3af] whitespace-nowrap"><span class="size-2 shrink-0 rounded-full bg-[#15803d] dark:bg-[#22c55e]"></span>Selesai</span><strong class="text-[15px] sm:text-xs font-bold tabular-nums text-[#25292e] dark:text-[#ededed]" data-api-completed-courses><?= $completedCount ?></strong></button>
                <button type="button" data-stat-detail="avg_score" class="<?= $statBtnCls ?>"><span class="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[#666d75] dark:text-[#9ca3af] whitespace-nowrap"><span class="size-2 shrink-0 rounded-full bg-[#94a3b8]"></span>Rata-Rata Nilai</span><strong class="text-[15px] sm:text-xs font-bold tabular-nums text-[#25292e] dark:text-[#ededed]"><?= $avgScoreText ?></strong></button>
                <button type="button" data-stat-detail="certificates" class="<?= $statBtnCls ?>"><span class="flex items-center gap-1.5 text-[11px] sm:text-xs font-medium text-[#666d75] dark:text-[#9ca3af] whitespace-nowrap"><span class="size-2 shrink-0 rounded-full bg-[#d97706]"></span>Sertifikat</span><strong class="text-[15px] sm:text-xs font-bold tabular-nums text-[#25292e] dark:text-[#ededed]"><?= $certCount ?></strong></button>
            </div>
        </div>
    </section>
    <?php
}

// Renders a single compact course progress row inside the dashboard course list.
function dlsRenderDashboardCourseRow(array $c, int $idx): void
{
    $cid = (string) ($c['public_id'] ?? publicCourseId((string) ($c['id'] ?? '')));
    $cDone = ($c['status'] ?? '') === 'selesai';
    $cProg = $cDone ? 100 : (int) ($c['progress'] ?? 0);
    $cMod = (int) ($c['modules_count'] ?? 0);
    $fallbackDone = $cDone ? $cMod : 0;
    $cDoneMod = isset($c['completed_modules']) ? (int) $c['completed_modules'] : $fallbackDone;

    $cKey = 'belum';
    $cAction = 'Mulai';
    if ($cDone) {
        $cKey = 'selesai';
        $cAction = 'Lihat';
    } elseif ($cProg > 0 || $cDoneMod > 0) {
        $cKey = 'berjalan';
        $cAction = $cProg > 0 ? 'Lanjut' : 'Mulai';
    }
    ?>
                    <a href="?route=/student/course/detail&amp;id=<?= urlencode($cid) ?>" data-dash-row data-status="<?= $cKey ?>" data-title="<?= e(strtolower((string) $c['title'])) ?>" class="flex items-center gap-3 py-3.5 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424] -mx-2 px-2 rounded-lg">
                        <span class="w-6 shrink-0 text-center text-xs font-semibold tabular-nums <?= $cDone ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#475569] dark:text-slate-400' ?>">
                            <?php if ($cDone) : ?>
                                <span class="material-symbols-outlined text-[18px]">check_circle</span>
                            <?php else : ?>
                                <?= str_pad((string) ($idx + 1), 2, '0', STR_PAD_LEFT) ?>
                            <?php endif; ?>
                        </span>
                        <div class="min-w-0 flex-1">
                            <p class="truncate text-sm font-semibold text-[#25292e] dark:text-slate-100"><?= e((string) $c['title']) ?></p>
                            <div class="mt-1.5 flex items-center gap-2.5 min-w-0">
                                <div class="h-1.5 w-24 sm:w-40 rounded-full bg-[#e8e5e0] dark:bg-[#333333] overflow-hidden shrink-0"><div class="h-full rounded-full <?= $cDone ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-[#d71920]' ?>" style="width:<?= $cProg ?>%"></div></div>
                                <span class="truncate text-xs text-[#666d75] dark:text-[#9ca3af] tabular-nums"><?= $cDoneMod ?>/<?= $cMod ?> modul &middot; <?= $cProg ?>%</span>
                            </div>
                        </div>
                        <span class="hidden sm:inline-flex shrink-0 items-center rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] px-3 py-1.5 text-xs font-semibold text-[#25292e] dark:text-slate-200 transition hover:border-[#d71920] hover:text-[#d71920]"><?= $cAction ?></span>
                    </a>
    <?php
}

// Renders the filterable course list block inside the dashboard workspace grid.
function dlsRenderDashboardCourseListSection(array $courses, array $state, string $surfaceCls): void
{
    $tabBtnCls = 'shrink-0 whitespace-nowrap rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#222222] px-2.5 py-1.5 text-[11.5px] sm:text-xs font-semibold text-[#666d75] dark:text-[#b8b8b8] hover:text-[#25292e] dark:hover:text-[#ededed] cursor-pointer transition';
    ?>
            <section id="dashCourseListSection" class="<?= $surfaceCls ?> p-4 sm:p-5 scroll-mt-20">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h3 class="text-[15px] font-bold text-[#25292e] dark:text-white">Daftar Kursus Saya</h3>
                    <a href="?route=/student/courses" class="text-xs font-semibold text-[#d71920] hover:underline">Lihat semua</a>
                </div>
                <?php if (!empty($courses)) : ?>
                <div class="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div data-dls-action-ignore="true" class="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" id="dashCourseFilterTabs" role="tablist" aria-label="Filter status kursus">
                        <button type="button" data-dash-filter="all" role="tab" aria-selected="true" class="shrink-0 whitespace-nowrap rounded-lg bg-[#d71920] px-2.5 py-1.5 text-[11.5px] sm:text-xs font-semibold text-white cursor-pointer transition">Semua <span class="opacity-85 tabular-nums"><?= count($courses) ?></span></button>
                        <button type="button" data-dash-filter="berjalan" role="tab" aria-selected="false" class="<?= $tabBtnCls ?>">Berjalan <span class="tabular-nums"><?= $state['inProgressCount'] ?></span></button>
                        <button type="button" data-dash-filter="belum" role="tab" aria-selected="false" class="<?= $tabBtnCls ?>">Belum Mulai <span class="tabular-nums"><?= $state['notStartedCount'] ?></span></button>
                        <button type="button" data-dash-filter="selesai" role="tab" aria-selected="false" class="<?= $tabBtnCls ?>">Selesai <span class="tabular-nums"><?= $state['completedCourseCount'] ?></span></button>
                    </div>
                    <label class="relative w-full sm:w-52 shrink-0">
                        <span class="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px] text-[#8f8f8f]" aria-hidden="true">search</span>
                        <input id="dashCourseSearch" type="search" aria-label="Cari course saya" placeholder="Cari kursus..." class="h-9 w-full rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#222222] pl-8 pr-9 text-xs text-[#25292e] dark:text-[#ededed] focus:border-[#d71920] focus:outline-none">
                    </label>
                </div>
                <div class="divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e]" data-api-course-list id="dashCourseRows">
                    <?php foreach (array_slice($courses, 0, 30) as $idx => $c) {
                        dlsRenderDashboardCourseRow($c, (int) $idx);
                    } ?>
                </div>
                <div id="dashCourseEmpty" class="hidden py-8 text-center">
                    <p class="text-xs font-medium text-[#666d75] dark:text-[#8f8f8f]">Tidak ada kursus yang cocok dengan filter ini.</p>
                    <button type="button" id="dashCourseResetBtn" data-dls-action-ignore="true" class="mt-2 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] px-3 py-1.5 text-xs font-semibold text-[#25292e] dark:text-[#ededed] cursor-pointer hover:border-[#d71920]">Reset Filter</button>
                </div>
                <?php else : ?>
                <div class="py-10 text-center">
                    <p class="text-sm font-medium text-[#666d75] dark:text-slate-400">Belum ada kursus yang diikuti.</p>
                    <a href="?route=/student/catalog" class="mt-3 inline-flex h-9 items-center rounded-lg bg-[#d71920] px-4 text-xs font-semibold text-white hover:bg-[#b9141b]">Buka Katalog</a>
                </div>
                <?php endif; ?>
            </section>
    <?php
}

// Renders the filterable course list and right sticky week/shortcut sidebar.
function dlsRenderDashboardWorkspaceGrid(array $courses, array $state, string $surfaceCls): void
{
    $quickLinkCls = 'flex items-center justify-between rounded-lg px-2 py-2 text-sm text-[#25292e] dark:text-slate-200 hover:bg-[#f8f7f5] dark:hover:bg-[#242424]';
    $weekDays = $state['weekStrip']['days'];
    $currentMonth = $state['weekStrip']['currentMonth'];
    ?>
    <div class="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] gap-5 items-start">
        <div class="space-y-5 min-w-0">
            <?php dlsRenderDashboardCourseListSection($courses, $state, $surfaceCls); ?>
        </div>

        <aside class="space-y-5 min-w-0 xl:sticky xl:top-[84px] xl:self-start">
            <section class="<?= $surfaceCls ?> p-5">
                <div class="flex items-center justify-between mb-3">
                    <h3 class="text-sm font-bold text-[#25292e] dark:text-white">Hari Ini</h3>
                    <span class="text-xs font-medium text-[#666d75] dark:text-slate-400"><?= e($currentMonth) ?></span>
                </div>
                <div data-dls-action-ignore="true" class="grid grid-cols-5 gap-1.5" id="dashWeekPicker">
                    <?php foreach ($weekDays as $wd) : ?>
                    <button type="button" data-day-today="<?= $wd['today'] ? '1' : '0' ?>" data-day-label="<?= e($wd['name'] . ' ' . $wd['num'] . ' ' . $currentMonth) ?>" class="flex flex-col items-center rounded-lg py-2 cursor-pointer transition <?= $wd['today'] ? 'bg-[#d71920] text-white' : 'bg-[#f8f7f5] dark:bg-[#242424] text-[#666d75] dark:text-slate-400 hover:border-[#d71920]' ?>">
                        <span class="text-[10px] font-medium"><?= e($wd['name']) ?></span>
                        <span class="mt-0.5 text-sm font-bold tabular-nums <?= $wd['today'] ? 'text-white' : 'text-[#25292e] dark:text-slate-200' ?>"><?= e($wd['num']) ?></span>
                    </button>
                    <?php endforeach; ?>
                </div>
                <p id="dashDayNote" class="mt-3 border-t border-[#f3f1ee] dark:border-[#2e2e2e] pt-2.5 text-[11.5px] leading-relaxed text-[#666d75] dark:text-[#8f8f8f]">
                    Hari ini: <strong class="font-semibold text-[#25292e] dark:text-[#ededed]"><?= $state['activeCount'] ?> kursus aktif</strong> &middot; <?= $state['doneModules'] ?>/<?= $state['totalModules'] ?> modul selesai.
                </p>
            </section>
            <section class="<?= $surfaceCls ?> p-4 space-y-1">
                <h3 class="px-2 pb-1 text-sm font-bold text-[#25292e] dark:text-white">Menu Cepat</h3>
                <a href="?route=/student/catalog" class="<?= $quickLinkCls ?>"><span>Katalog Kursus</span><span class="text-xs font-semibold text-[#666d75]"><?= $state['catalogAvailableCount'] ?> baru</span></a>
                <a href="?route=/student/nilai" class="<?= $quickLinkCls ?>"><span>Nilai &amp; Evaluasi</span><span class="material-symbols-outlined text-[16px] text-[#666d75]">chevron_right</span></a>
                <a href="?route=/student/riwayat" class="<?= $quickLinkCls ?>"><span>Riwayat &amp; Sertifikat</span><span class="material-symbols-outlined text-[16px] text-[#666d75]">chevron_right</span></a>
            </section>
        </aside>
    </div>
    <?php
}

// Renders the full Student Dashboard view.
function dlsRenderViewDxLmsTStudentDashboard(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $userName = $userName ?? ($_SESSION['student_name'] ?? ($_SESSION['user']['name'] ?? 'Siswa'));
    $firstName = trim((string) explode(' ', trim((string) $userName))[0]);
    /** @var array<int, array<string, mixed>> $rawCourses */
    $rawCourses = is_array($courses ?? null) ? $courses : [];
    $courses = array_map(static function (array $course): array {
        $course['public_id'] = publicCourseId((string) ($course['id'] ?? ''));
        return $course;
    }, $rawCourses);
    $allCourses = is_array($all_courses ?? null) ? $all_courses : $courses;
    $statsArr = is_array($stats ?? null) ? $stats : [];
    $basePath = (string) ($base_path ?? '');
    $state = dlsBuildStudentDashboardViewState($courses, $allCourses, $statsArr);
    $surfaceCls = 'rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a]';
    $avgDisplay = ($state['completedCount'] > 0 || $state['avgScore'] > 0) ? ($state['avgScore'] . '%') : '—';
    $dashboardPayload = [
        'courses' => $state['chartCourses'],
        'status' => [
            'completed' => $state['completedCourseCount'],
            'inProgress' => $state['inProgressCount'],
            'notStarted' => $state['notStartedCount'],
        ],
        'summary' => [
            'activeCount' => $state['activeCount'],
            'completedCount' => $state['completedCount'],
            'doneModules' => $state['doneModules'],
            'totalModules' => $state['totalModules'],
            'overallPct' => $state['overallPct'],
            'avgScore' => $avgDisplay,
            'certCount' => $state['certCount'],
        ],
    ];
    $dashJsUrl = $basePath . 'assets/js/pages/DX_LMS_T_Student_Dashboard.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_T_Student_Dashboard.js');
    $dashChartJsUrl = $basePath . 'assets/js/pages/DX_LMS_T_Dashboard_Charts.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_T_Dashboard_Charts.js');
    $pageTitle = 'Home | DENSO Learning';
    ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['page_title' => $pageTitle, 'skip_head_title' => true, 'base_path' => $basePath]); ?>
</head>
<body class="dls-app-shell antialiased min-h-screen">
    <?php dlsRenderComponent('DX_LMS_M_Header', ['header_title' => 'Beranda', 'notif_count' => $state['unreadNotifs'], 'base_path' => $basePath]); ?>
    <main class="dls-main" data-student-dashboard>
        <output data-api-status hidden class="block rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"></output>
        <div>
            <h2 class="text-xl font-bold tracking-tight text-[#25292e] dark:text-slate-100">Halo, <?= e($firstName) ?></h2>
            <p class="mt-0.5 text-sm text-[#666d75] dark:text-slate-400">
                <?php if ($state['activeCount'] > 0) : ?>
                    Kamu punya <strong class="font-semibold text-[#25292e] dark:text-white"><?= $state['activeCount'] ?> kursus aktif</strong> yang siap dilanjutkan.
                <?php else : ?>
                    Semua kursus aktif sudah selesai. Jelajahi katalog untuk materi baru.
                <?php endif; ?>
            </p>
        </div>
        <?php dlsRenderDashboardHeroAndCharts($state, $surfaceCls); ?>
        <?php dlsRenderDashboardWorkspaceGrid($courses, $state, $surfaceCls); ?>
    </main>
    <?php dlsRenderComponent('DX_LMS_M_Student_Bottom_Nav', ['active_tab' => 'beranda', 'base_path' => $basePath]); ?>
    <script type="application/json" id="dlsDashboardConfig"><?= json_encode($dashboardPayload, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?></script>
    <script src="<?= e($basePath) ?>assets/vendor/chartjs/chart.umd.min.js" defer></script>
    <script src="<?= htmlspecialchars($dashJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <script src="<?= htmlspecialchars($dashChartJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <dialog id="dlsStatDetailModal" aria-modal="true" aria-hidden="true" aria-labelledby="dlsStatModalTitle" class="fixed inset-0 z-[10060] m-0 w-full h-full max-w-none max-h-none border-0 hidden items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
        <div class="w-full max-w-lg overflow-hidden rounded-2xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] shadow-2xl">
            <div class="flex items-start justify-between gap-3 border-b border-[#f3f1ee] dark:border-[#2e2e2e] px-5 py-4">
                <div class="min-w-0">
                    <h3 id="dlsStatModalTitle" class="text-base font-bold text-[#25292e] dark:text-[#ededed] truncate">Detail Statistik</h3>
                    <p id="dlsStatModalSub" class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f]"></p>
                </div>
                <button type="button" id="dlsStatModalClose" data-dls-action-ignore="true" aria-label="Tutup detail statistik" class="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] text-[#666d75] dark:text-[#b8b8b8] hover:text-[#25292e] dark:hover:text-white transition cursor-pointer"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span></button>
            </div>
            <div id="dlsStatModalBody" class="max-h-[55vh] overflow-y-auto p-5"></div>
            <div class="flex flex-wrap items-center justify-end gap-2 border-t border-[#f3f1ee] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#202020] px-5 py-3.5">
                <button type="button" id="dlsStatModalFilterBtn" data-dls-action-ignore="true" class="hidden [&:not(.hidden)]:inline-flex h-9 items-center justify-center rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#242424] px-3.5 text-xs font-semibold text-[#25292e] dark:text-[#ededed] hover:bg-[#f3f1ee] dark:hover:bg-[#2e2e2e] transition cursor-pointer">Filter di Daftar</button>
                <a id="dlsStatModalCta" href="?route=/student/courses" class="inline-flex h-9 items-center justify-center rounded-lg bg-[#d71920] px-4 text-xs font-semibold text-white transition hover:bg-[#b9141b]">Lihat Detail</a>
            </div>
        </div>
    </dialog>
</body>
</html>
    <?php
}
