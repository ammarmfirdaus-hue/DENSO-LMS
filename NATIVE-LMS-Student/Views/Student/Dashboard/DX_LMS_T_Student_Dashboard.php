<?php
/**
 * Dashboard Student — Pure Tailwind, 100% Real DB Data, Zero Fake Charts.
 * Fokus UX super jelas ("mudah dipahami seperti bayi"):
 *   1. Apa saja statistik saya hari ini? (4 angka asli dari DB)
 *   2. Apa yang harus saya klik sekarang? (Kartu Lanjutkan Belajar)
 *   3. Daftar course saya beserta progres nyata (nomor urut + bar tipis)

 * @var mixed $all_courses
 * @var mixed $stats
 * @var string $base_path
 */
$userName = $userName ?? ($_SESSION['student_name'] ?? ($_SESSION['user']['name'] ?? 'Siswa'));
$firstName = trim((string) explode(' ', trim((string) $userName))[0]);

$courses = array_map(static function (array $course): array {
    $course['public_id'] = publicCourseId((string) ($course['id'] ?? ''));
    return $course;
}, $courses ?? []);

$allCourses = $all_courses ?? $courses;
$catalogAvailableCount = count(array_filter($allCourses, static function (array $c): bool {
    $hasAccess = !empty($c['has_access']);
    $scope = strtolower(trim((string) ($c['enrollment_scope'] ?? 'all')));
    $isOpt = in_array(strtolower(trim((string) ($c['category'] ?? ''))), ['pilihan', 'opsional', 'optional'], true);
    return !$hasAccess && $isOpt && ($scope === '' || $scope === 'all');
}));

$activeCount    = (int) ($stats['active_count'] ?? 0);
$completedCount = (int) ($stats['completed_count'] ?? 0);
$avgScore       = (int) round((float) ($stats['avg_score'] ?? 0));
$certCount      = (int) ($stats['total_certificates'] ?? $completedCount);
$unreadNotifs   = (int) ($stats['unread_notifs'] ?? 0);

// Real module completion totals & status breakdown for interactive Chart.js
$totalModules = 0;
$doneModules = 0;
$inProgressCount = 0;
$notStartedCount = 0;
$completedCourseCount = 0;
$chartCourses = [];
foreach ($courses as $cr) {
    $mc = (int) ($cr['modules_count'] ?? 0);
    $totalModules += $mc;
    $st = (string) ($cr['status'] ?? '');
    $isDone = $st === 'selesai';
    $dm = isset($cr['completed_modules']) ? (int) $cr['completed_modules'] : ($isDone ? $mc : (int) round(((int) ($cr['progress'] ?? 0) / 100) * $mc));
    $dm = min($mc, max(0, $dm));
    $doneModules += $dm;
    $pct = $isDone ? 100 : (int) ($cr['progress'] ?? 0);

    if ($isDone) {
        $completedCourseCount++;
    } elseif ($st === 'sedang_dipelajari' || $pct > 0 || $dm > 0) {
        $inProgressCount++;
    } else {
        $notStartedCount++;
    }

    $rawTitle = trim((string) ($cr['title'] ?? 'Course'));
    $shortTitle = mb_strlen($rawTitle) > 26 ? mb_substr($rawTitle, 0, 24) . '…' : $rawTitle;
    $cid = (string) ($cr['public_id'] ?? publicCourseId((string) ($cr['id'] ?? '')));
    $chartCourses[] = [
        'label' => $shortTitle,
        'title' => $rawTitle,
        'progress' => max(0, min(100, $pct)),
        'done' => $dm,
        'total' => $mc,
        'status' => $isDone ? 'selesai' : ($pct > 0 || $dm > 0 ? 'berjalan' : 'belum'),
        'category' => (string) ($cr['category'] ?? 'Wajib'),
        'url' => '?route=/student/course/detail&id=' . urlencode($cid),
    ];
}
$overallPct = $totalModules > 0 ? (int) round(($doneModules / $totalModules) * 100) : 0;

// First active/in-progress course for the primary "Continue Learning" action
$nextCourse = null;
foreach ($courses as $c) {
    if (($c['status'] ?? '') === 'sedang_dipelajari') {
        $nextCourse = $c;
        break;
    }
}
if ($nextCourse === null) {
    foreach ($courses as $c) {
        if (($c['status'] ?? '') !== 'selesai') {
            $nextCourse = $c;
            break;
        }
    }
}

// Current real week strip centered on today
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
$currentMonth = $monthShort[(int) date('n')] . ' ' . date('Y');
?>
<!DOCTYPE html>
<html lang="id">

<head>
    <?php
    $page_title = 'Home | DENSO Learning';
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php';
    ?>
</head>

<body class="dls-app-shell antialiased min-h-screen">
    <?php
    $header_title = 'Home';
    $notif_count = $unreadNotifs;
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php';
    ?>

    <main class="dls-main" data-student-dashboard>
        <p data-api-status hidden role="status" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"></p>

        <!-- Greeting (1 line, zero fluff) -->
        <div>
            <h2 class="text-xl font-bold tracking-tight text-[#25292e] dark:text-slate-100">Halo, <?= e($firstName) ?></h2>
            <p class="mt-0.5 text-sm text-[#666d75] dark:text-slate-400">
                <?php if ($activeCount > 0) : ?>
                    Kamu punya <strong class="font-semibold text-[#25292e] dark:text-white"><?= $activeCount ?> course aktif</strong> yang siap dilanjutkan.
                <?php else : ?>
                    Semua course aktif sudah selesai. Jelajahi katalog untuk materi baru.
                <?php endif; ?>
            </p>
        </div>

        <!-- Primary Action Above the Fold: Lanjutkan Belajar -->
        <?php if ($nextCourse) :
            $ncId = (string) ($nextCourse['public_id'] ?? publicCourseId((string) ($nextCourse['id'] ?? '')));
            $ncProg = (int) ($nextCourse['progress'] ?? 0);
            $ncMod = (int) ($nextCourse['modules_count'] ?? 0);
            $ncDone = isset($nextCourse['completed_modules']) ? (int) $nextCourse['completed_modules'] : 0;
            $ncStarted = ($nextCourse['status'] ?? '') === 'sedang_dipelajari';
            ?>
        <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4 sm:p-5">
            <p class="text-[11px] font-bold uppercase tracking-wider text-[#d71920]">
                <?= $ncStarted ? 'Lanjutkan Belajar' : 'Mulai Dari Sini' ?>
            </p>
            <div class="mt-3 flex flex-col sm:flex-row sm:items-center gap-4">
                <div class="w-full sm:w-40 aspect-video rounded-lg overflow-hidden bg-[#173e67] shrink-0">
                    <?php if (!empty($nextCourse['thumbnail'])) : ?>
                        <img src="<?= e((string) $nextCourse['thumbnail']) ?>" alt="<?= e((string) $nextCourse['title']) ?>" width="320" height="180" fetchpriority="high" decoding="async" class="w-full h-full object-cover">
                    <?php else : ?>
                        <div class="w-full h-full flex items-center justify-center text-white/90">
                            <span class="material-symbols-outlined text-[32px]">school</span>
                        </div>
                    <?php endif; ?>
                </div>

                <div class="flex-1 min-w-0 space-y-2.5">
                    <div>
                        <h3 class="text-base font-bold text-[#25292e] dark:text-white leading-snug line-clamp-2"><?= e((string) $nextCourse['title']) ?></h3>
                        <p class="mt-0.5 text-xs text-[#666d75] dark:text-slate-400">
                            <?= e((string) ($nextCourse['category'] ?? 'Wajib')) ?> &middot; <?= $ncDone ?>/<?= $ncMod ?> modul selesai
                        </p>
                    </div>

                    <div class="flex items-center gap-3">
                        <div class="h-1.5 flex-1 rounded-full bg-[#f3f1ee] dark:bg-[#2e2e2e] overflow-hidden">
                            <div class="h-full rounded-full bg-[#d71920]" style="width:<?= $ncProg ?>%"></div>
                        </div>
                        <span class="text-xs font-semibold tabular-nums text-[#25292e] dark:text-slate-200"><?= $ncProg ?>%</span>
                    </div>
                </div>

                <a href="?route=/student/course/detail&amp;id=<?= urlencode($ncId) ?>"
                   class="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#d71920] px-5 text-sm font-semibold text-white transition hover:bg-[#b9141b]">
                    <span><?= $ncStarted ? 'Lanjutkan' : 'Mulai Belajar' ?></span>
                    <span class="material-symbols-outlined text-[18px]">arrow_forward</span>
                </a>
            </div>
        </section>
        <?php endif; ?>

        <!-- Interactive Real-Data Chart.js Statistics (Zero AI Slop, Live Theme Sync) -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-4" aria-label="Statistik Belajar">
            <!-- Left: Horizontal Bar Chart — Progres per Course -->
            <div class="lg:col-span-7 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4 sm:p-5 min-w-0">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                        <h3 class="text-[15px] font-bold text-[#25292e] dark:text-[#ededed]">Progres Tiap Course</h3>
                        <p class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f]">Klik batang course untuk melihat ringkasan detail</p>
                    </div>
                    <div class="flex items-center gap-2">
                        <span class="hidden sm:inline text-xs font-medium tabular-nums text-[#666d75] dark:text-[#8f8f8f]"><?= $doneModules ?>/<?= $totalModules ?> modul</span>
                        <?php if (!empty($chartCourses)) : ?>
                        <div class="inline-flex rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#242424] p-0.5 text-[11px] font-semibold">
                            <button type="button" data-chart-sort="progress" class="rounded-md bg-white dark:bg-[#1a1a1a] px-2 py-1 text-[#25292e] dark:text-[#ededed] cursor-pointer transition">Progres</button>
                            <button type="button" data-chart-sort="alpha" class="rounded-md px-2 py-1 text-[#666d75] dark:text-[#8f8f8f] cursor-pointer transition">A–Z</button>
                        </div>
                        <?php endif; ?>
                    </div>
                </div>
                <?php if (!empty($chartCourses)) : ?>
                <div class="relative w-full" style="height: <?= max(200, min(360, count($chartCourses) * 40)) ?>px;">
                    <canvas id="dlsCourseProgressChart" aria-label="Grafik progres per course"></canvas>
                </div>
                <?php else : ?>
                <div class="flex h-48 items-center justify-center rounded-lg border border-dashed border-[#e2dfda] dark:border-[#2e2e2e] text-xs text-[#666d75] dark:text-[#8f8f8f]">
                    Belum ada data course untuk ditampilkan.
                </div>
                <?php endif; ?>
            </div>

            <!-- Right: Doughnut Chart — Ringkasan Status + Real Key Metrics -->
            <div class="lg:col-span-5 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
                <div class="flex items-baseline justify-between gap-2">
                    <h3 class="text-[15px] font-bold text-[#25292e] dark:text-[#ededed]">Ringkasan Belajar</h3>
                    <a href="?route=/student/nilai" class="text-xs font-semibold text-[#d71920] hover:underline">Detail Nilai</a>
                </div>

                <div class="relative mx-auto flex h-[176px] w-[176px] items-center justify-center">
                    <canvas id="dlsStatusDoughnutChart" aria-label="Grafik status course"></canvas>
                    <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span class="text-2xl font-bold tracking-tight tabular-nums text-[#25292e] dark:text-[#ededed]"><?= $overallPct ?>%</span>
                        <span class="text-[11px] font-medium text-[#666d75] dark:text-[#8f8f8f]">Progres Modul</span>
                    </div>
                </div>

                <div class="grid grid-cols-2 gap-2 border-t border-[#f3f1ee] dark:border-[#2e2e2e] pt-3.5 text-xs">
                    <button type="button" data-stat-detail="active" class="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424] cursor-pointer">
                        <span class="flex items-center gap-1.5 text-[#666d75] dark:text-[#8f8f8f]">
                            <span class="size-2 rounded-full bg-[#2c5282] dark:bg-[#5b8fd9]"></span>
                            Course Aktif
                        </span>
                        <strong class="font-bold tabular-nums text-[#25292e] dark:text-[#ededed]" data-api-active-courses><?= $activeCount ?></strong>
                    </button>
                    <button type="button" data-stat-detail="completed" class="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424] cursor-pointer">
                        <span class="flex items-center gap-1.5 text-[#666d75] dark:text-[#8f8f8f]">
                            <span class="size-2 rounded-full bg-[#15803d] dark:bg-[#22c55e]"></span>
                            Selesai
                        </span>
                        <strong class="font-bold tabular-nums text-[#25292e] dark:text-[#ededed]" data-api-completed-courses><?= $completedCount ?></strong>
                    </button>
                    <button type="button" data-stat-detail="avg_score" class="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424] cursor-pointer">
                        <span class="flex items-center gap-1.5 text-[#666d75] dark:text-[#8f8f8f]">
                            <span class="size-2 rounded-full bg-[#94a3b8]"></span>
                            Rata-Rata Nilai
                        </span>
                        <strong class="font-bold tabular-nums text-[#25292e] dark:text-[#ededed]"><?= $completedCount > 0 || $avgScore > 0 ? ($avgScore . '%') : '—' ?></strong>
                    </button>
                    <button type="button" data-stat-detail="certificates" class="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424] cursor-pointer">
                        <span class="flex items-center gap-1.5 text-[#666d75] dark:text-[#8f8f8f]">
                            <span class="size-2 rounded-full bg-[#d97706]"></span>
                            Sertifikat
                        </span>
                        <strong class="font-bold tabular-nums text-[#25292e] dark:text-[#ededed]"><?= $certCount ?></strong>
                    </button>
                </div>
            </div>
        </section>

        <!-- Main 2-Column Workspace -->
        <div class="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px] gap-5 items-start">

            <!-- LEFT: Primary Learning Actions -->
            <div class="space-y-5 min-w-0">

                <!-- 2. Real Course List with Interactive Status Tabs & Search -->
                <section id="dashCourseListSection" class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4 sm:p-5 scroll-mt-20">
                    <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <h3 class="text-[15px] font-bold text-[#25292e] dark:text-white">Daftar Course Saya</h3>
                        <a href="?route=/student/courses" class="text-xs font-semibold text-[#d71920] hover:underline">Lihat semua</a>
                    </div>

                    <?php if (!empty($courses)) : ?>
                    <div class="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div class="flex flex-wrap items-center gap-1" id="dashCourseFilterTabs" role="tablist" aria-label="Filter status course">
                            <button type="button" data-dash-filter="all" role="tab" aria-selected="true" class="rounded-lg bg-[#d71920] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer transition">Semua <span class="opacity-80 tabular-nums"><?= count($courses) ?></span></button>
                            <button type="button" data-dash-filter="berjalan" role="tab" aria-selected="false" class="rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] px-2.5 py-1 text-xs font-semibold text-[#666d75] dark:text-[#8f8f8f] hover:text-[#25292e] dark:hover:text-[#ededed] cursor-pointer transition">Berjalan <span class="tabular-nums"><?= $inProgressCount ?></span></button>
                            <button type="button" data-dash-filter="belum" role="tab" aria-selected="false" class="rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] px-2.5 py-1 text-xs font-semibold text-[#666d75] dark:text-[#8f8f8f] hover:text-[#25292e] dark:hover:text-[#ededed] cursor-pointer transition">Belum Mulai <span class="tabular-nums"><?= $notStartedCount ?></span></button>
                            <button type="button" data-dash-filter="selesai" role="tab" aria-selected="false" class="rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] px-2.5 py-1 text-xs font-semibold text-[#666d75] dark:text-[#8f8f8f] hover:text-[#25292e] dark:hover:text-[#ededed] cursor-pointer transition">Selesai <span class="tabular-nums"><?= $completedCourseCount ?></span></button>
                        </div>
                        <label class="relative w-full sm:w-52">
                            <span class="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px] text-[#8f8f8f]" aria-hidden="true">search</span>
                            <input id="dashCourseSearch" type="search" aria-label="Cari course saya" placeholder="Cari course..." class="h-8 w-full rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#242424] pl-8 pr-3 text-xs text-[#25292e] dark:text-[#ededed]">
                        </label>
                    </div>

                    <div class="divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e]" data-api-course-list id="dashCourseRows">
                        <?php
                        $dashCoursesLimited = array_slice($courses, 0, 30);
                        foreach ($dashCoursesLimited as $idx => $c) :
                            $cid = (string) ($c['public_id'] ?? publicCourseId((string) ($c['id'] ?? '')));
                            $cDone = ($c['status'] ?? '') === 'selesai';
                            $cProg = $cDone ? 100 : (int) ($c['progress'] ?? 0);
                            $cMod = (int) ($c['modules_count'] ?? 0);
                            $cDoneMod = isset($c['completed_modules']) ? (int) $c['completed_modules'] : ($cDone ? $cMod : 0);
                            $cKey = $cDone ? 'selesai' : ($cProg > 0 || $cDoneMod > 0 ? 'berjalan' : 'belum');
                            ?>
                        <a href="?route=/student/course/detail&amp;id=<?= urlencode($cid) ?>"
                           data-dash-row
                           data-status="<?= $cKey ?>"
                           data-title="<?= e(strtolower((string) $c['title'])) ?>"
                           class="flex items-center gap-3 py-3 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424] -mx-2 px-2 rounded-lg">
                            <span class="w-6 shrink-0 text-center text-xs font-semibold tabular-nums <?= $cDone ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#475569] dark:text-slate-400' ?>">
                                <?php if ($cDone) :
                                    ?><span class="material-symbols-outlined text-[18px]">check_circle</span><?php
                                else :
                                    ?><?= str_pad((string) ($idx + 1), 2, '0', STR_PAD_LEFT) ?><?php
                                endif; ?>
                            </span>
                            <div class="min-w-0 flex-1">
                                <p class="truncate text-sm font-semibold text-[#25292e] dark:text-slate-100"><?= e((string) $c['title']) ?></p>
                                <div class="mt-1 flex items-center gap-2">
                                    <div class="h-1.5 w-28 sm:w-40 rounded-full bg-[#f3f1ee] dark:bg-[#2e2e2e] overflow-hidden shrink-0">
                                        <div class="h-full rounded-full <?= $cDone ? 'bg-emerald-600' : 'bg-[#d71920]' ?>" style="width:<?= $cProg ?>%"></div>
                                    </div>
                                    <span class="text-xs text-[#666d75] dark:text-slate-400 tabular-nums"><?= $cDoneMod ?>/<?= $cMod ?> modul &middot; <?= $cProg ?>%</span>
                                </div>
                            </div>
                            <span class="hidden sm:inline-flex shrink-0 items-center rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] px-3 py-1.5 text-xs font-semibold text-[#25292e] dark:text-slate-200 transition hover:border-[#d71920] hover:text-[#d71920]">
                                <?= $cDone ? 'Lihat' : ($cProg > 0 ? 'Lanjut' : 'Mulai') ?>
                            </span>
                        </a>
                        <?php endforeach; ?>
                    </div>
                    <div id="dashCourseEmpty" class="hidden py-8 text-center">
                        <p class="text-xs font-medium text-[#666d75] dark:text-[#8f8f8f]">Tidak ada course yang cocok dengan filter ini.</p>
                        <button type="button" id="dashCourseResetBtn" class="mt-2 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] px-3 py-1.5 text-xs font-semibold text-[#25292e] dark:text-[#ededed] cursor-pointer hover:border-[#d71920]">Reset Filter</button>
                    </div>
                    <?php else : ?>
                    <div class="py-10 text-center">
                        <p class="text-sm font-medium text-[#666d75] dark:text-slate-400">Belum ada course yang diikuti.</p>
                        <a href="?route=/student/catalog" class="mt-3 inline-flex h-9 items-center rounded-lg bg-[#d71920] px-4 text-xs font-semibold text-white hover:bg-[#b9141b]">Buka Katalog</a>
                    </div>
                    <?php endif; ?>
                </section>
            </div>

            <!-- RIGHT: Sticky on desktop below header (Today's Week + Quick Shortcuts) -->
            <aside class="space-y-5 min-w-0 xl:sticky xl:top-[84px] xl:self-start">

                <!-- Interactive Real Current Week Strip -->
                <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5">
                    <div class="flex items-center justify-between mb-3">
                        <h3 class="text-sm font-bold text-[#25292e] dark:text-white">Hari Ini</h3>
                        <span class="text-xs font-medium text-[#666d75] dark:text-slate-400"><?= e($currentMonth) ?></span>
                    </div>
                    <div class="grid grid-cols-5 gap-1.5" id="dashWeekPicker">
                        <?php foreach ($weekDays as $wd) : ?>
                        <button type="button"
                                data-day-today="<?= $wd['today'] ? '1' : '0' ?>"
                                data-day-label="<?= e($wd['name'] . ' ' . $wd['num'] . ' ' . $currentMonth) ?>"
                                class="flex flex-col items-center rounded-lg py-2 cursor-pointer transition <?= $wd['today'] ? 'bg-[#d71920] text-white' : 'bg-[#f8f7f5] dark:bg-[#242424] text-[#666d75] dark:text-slate-400 hover:border-[#d71920]' ?>">
                            <span class="text-[10px] font-medium"><?= e($wd['name']) ?></span>
                            <span class="mt-0.5 text-sm font-bold tabular-nums <?= $wd['today'] ? 'text-white' : 'text-[#25292e] dark:text-slate-200' ?>"><?= e($wd['num']) ?></span>
                        </button>
                        <?php endforeach; ?>
                    </div>
                    <p id="dashDayNote" class="mt-3 border-t border-[#f3f1ee] dark:border-[#2e2e2e] pt-2.5 text-[11.5px] leading-relaxed text-[#666d75] dark:text-[#8f8f8f]">
                        Hari ini: <strong class="font-semibold text-[#25292e] dark:text-[#ededed]"><?= $activeCount ?> course aktif</strong> &middot; <?= $doneModules ?>/<?= $totalModules ?> modul selesai.
                    </p>
                </section>

                <!-- Clean Actionable Shortcuts -->
                <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4 space-y-1">
                    <h3 class="px-2 pb-1 text-sm font-bold text-[#25292e] dark:text-white">Menu Cepat</h3>
                    <a href="?route=/student/catalog" class="flex items-center justify-between rounded-lg px-2 py-2 text-sm text-[#25292e] dark:text-slate-200 hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                        <span>Katalog Course</span>
                        <span class="text-xs font-semibold text-[#666d75]"><?= $catalogAvailableCount ?> baru</span>
                    </a>
                    <a href="?route=/student/nilai" class="flex items-center justify-between rounded-lg px-2 py-2 text-sm text-[#25292e] dark:text-slate-200 hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                        <span>Nilai &amp; Evaluasi</span>
                        <span class="material-symbols-outlined text-[16px] text-[#666d75]">chevron_right</span>
                    </a>
                    <a href="?route=/student/riwayat" class="flex items-center justify-between rounded-lg px-2 py-2 text-sm text-[#25292e] dark:text-slate-200 hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                        <span>Riwayat &amp; Sertifikat</span>
                        <span class="material-symbols-outlined text-[16px] text-[#666d75]">chevron_right</span>
                    </a>
                </section>
            </aside>
        </div>
    </main>

    <?php
    $active_tab = 'beranda';
    include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php';
    ?>

    <?php
    $dashboardPayload = [
    'courses' => $chartCourses,
    'status' => [
        'completed' => (int) $completedCourseCount,
        'inProgress' => (int) $inProgressCount,
        'notStarted' => (int) $notStartedCount,
    ],
    'summary' => [
        'activeCount' => (int) $activeCount,
        'completedCount' => (int) $completedCount,
        'doneModules' => (int) $doneModules,
        'totalModules' => (int) $totalModules,
        'overallPct' => (int) $overallPct,
        'avgScore' => ($completedCount > 0 || $avgScore > 0) ? ($avgScore . '%') : '—',
        'certCount' => (int) $certCount,
    ],
    ];
    ?>
    <script type="application/json" id="dlsDashboardConfig"><?= json_encode($dashboardPayload, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?></script>
    <script src="<?= e((string) ($base_path ?? '')) ?>assets/vendor/chartjs/chart.umd.min.js" defer></script>
    <?php
    $dashJsUrl = ($base_path ?? '') . 'assets/js/pages/DX_LMS_T_Student_Dashboard.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_T_Student_Dashboard.js');
    $dashChartJsUrl = ($base_path ?? '') . 'assets/js/pages/DX_LMS_T_Dashboard_Charts.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_T_Dashboard_Charts.js');
    ?>
    <script src="<?= htmlspecialchars($dashJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <script src="<?= htmlspecialchars($dashChartJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>

    <!-- Stat Detail Overlay Modal -->
    <div id="dlsStatDetailModal"
         role="dialog"
         aria-modal="true"
         aria-hidden="true"
         aria-labelledby="dlsStatModalTitle"
         class="fixed inset-0 z-[10060] hidden items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
        <div class="w-full max-w-lg overflow-hidden rounded-2xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] shadow-2xl">
            <div class="flex items-start justify-between gap-3 border-b border-[#f3f1ee] dark:border-[#2e2e2e] px-5 py-4">
                <div class="min-w-0">
                    <h3 id="dlsStatModalTitle" class="text-base font-bold text-[#25292e] dark:text-[#ededed] truncate">Detail Statistik</h3>
                    <p id="dlsStatModalSub" class="mt-0.5 text-xs text-[#666d75] dark:text-[#8f8f8f]"></p>
                </div>
                <button type="button" id="dlsStatModalClose" aria-label="Tutup detail statistik" class="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] text-[#666d75] dark:text-[#b8b8b8] hover:text-[#25292e] dark:hover:text-white transition cursor-pointer">
                    <span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
                </button>
            </div>
            <div id="dlsStatModalBody" class="max-h-[55vh] overflow-y-auto p-5"></div>
            <div class="flex flex-wrap items-center justify-end gap-2 border-t border-[#f3f1ee] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#202020] px-5 py-3.5">
                <button type="button" id="dlsStatModalFilterBtn" class="hidden [&:not(.hidden)]:inline-flex h-9 items-center justify-center rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#242424] px-3.5 text-xs font-semibold text-[#25292e] dark:text-[#ededed] hover:bg-[#f3f1ee] dark:hover:bg-[#2e2e2e] transition cursor-pointer">
                    Filter di Daftar
                </button>
                <a id="dlsStatModalCta" href="?route=/student/courses" class="inline-flex h-9 items-center justify-center rounded-lg bg-[#d71920] px-4 text-xs font-semibold text-white transition hover:bg-[#b9141b]">
                    Lihat Detail
                </a>
            </div>
        </div>
    </div>
</body>

</html>
