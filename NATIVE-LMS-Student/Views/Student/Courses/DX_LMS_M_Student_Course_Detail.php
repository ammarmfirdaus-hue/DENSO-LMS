<?php
$tab = $tab ?? ($_GET['tab'] ?? 'materi');
$courseId = $course['id'] ?? 'CRS001';
$coursePublicId = $course['public_id'] ?? publicCourseId($courseId);
$all_sessions_completed = $all_sessions_completed ?? false;
?>
<!DOCTYPE html>
<html lang="id">

<head>
    <?php
    $page_title = 'Learning Management System - Course Detail';
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php';
    ?>
    <style>
        .pb-safe {
            padding-bottom: env(safe-area-inset-bottom, 20px);
        }

        .pt-safe {
            padding-top: env(safe-area-inset-top, 44px);
        }



        .animate-fade-in-up {
            animation: none;
        }

        /* Course material list redesign */
        body.dls-course-detail-page .dls-course-materials {
            display: grid;
            grid-template-columns: minmax(0, 1fr);
            align-items: start;
            gap: 16px;
        }
        body.dls-course-detail-page .dls-course-material-heading {
            grid-column: 1 / -1;
            display: flex;
            align-items: flex-end;
            justify-content: space-between;
            gap: 16px;
            padding: 4px 2px 2px;
        }
        body.dls-course-detail-page .dls-course-material-heading h2 {
            margin: 4px 0 0;
            color: #17212e;
            font-size: clamp(20px, 2vw, 27px);
            font-weight: 750;
            line-height: 1.2;
            letter-spacing: -.035em;
        }
        body.dls-course-detail-page .dls-course-material-heading p {
            margin: 6px 0 0;
            color: #647184;
            font-size: 13px;
            line-height: 1.5;
        }
        body.dls-course-detail-page .dls-course-session-count {
            display: inline-flex;
            min-height: 38px;
            flex: 0 0 auto;
            align-items: center;
            gap: 7px;
            padding: 0 12px;
            border: 1px solid #e5e9ef;
            border-radius: 999px;
            background: #fff;
            color: #3b4756;
            font-size: 12px;
            font-weight: 700;
        }
        body.dls-course-detail-page .dls-course-session-count .material-symbols-outlined { color: #c91f2a; font-size: 17px; }
        body.dls-course-detail-page .dls-course-material-search {
            grid-column: 1 / -1;
            position: sticky;
            top: 122px;
            z-index: 20;
            padding: 3px 0 8px;
            background: #f7f8fa;
        }
        body.dls-course-detail-page .dls-course-material-search input {
            min-height: 48px;
            border: 1px solid #dfe3e8;
            border-radius: 14px;
            background: #fff;
            box-shadow: 0 3px 12px rgb(18 28 45 / 5%);
        }
        body.dls-course-detail-page .course-session-card {
            min-width: 0;
            padding: 16px;
            border: 1px solid #e4e8ed;
            border-radius: 18px;
            background: #fff;
            box-shadow: 0 5px 18px rgb(20 30 45 / 5%);
            transition: border-color .18s ease, box-shadow .18s ease, transform .18s ease;
        }
        body.dls-course-detail-page .course-session-card:hover {
            border-color: #d3d9e0;
            box-shadow: 0 9px 24px rgb(20 30 45 / 8%);
            transform: translateY(-1px);
        }
        body.dls-course-detail-page .dls-course-session-head {
            display: grid;
            grid-template-columns: minmax(0, 1fr) auto;
            align-items: start;
            gap: 10px;
            margin-bottom: 14px;
        }
        body.dls-course-detail-page .dls-course-session-title {
            margin-top: 7px;
            color: #1d2733;
            font-size: 16px;
            font-weight: 750;
            line-height: 1.4;
            overflow-wrap: anywhere;
        }
        body.dls-course-detail-page .dls-course-session-kicker {
            display: inline-flex;
            min-height: 27px;
            align-items: center;
            padding: 0 10px;
            border-radius: 8px;
            background: #f1f3f6;
            color: #344154;
            font-size: 11px;
            font-weight: 750;
            letter-spacing: .04em;
        }
        body.dls-course-detail-page .dls-course-material-list {
            display: flex;
            flex-direction: column;
            gap: 7px;
            padding: 7px;
            overflow: visible;
            border: 1px solid #edf0f3;
            border-radius: 15px;
            background: #f8f9fb;
        }
        body.dls-course-detail-page .dls-course-material-list .fd-list-row {
            display: flex;
            min-width: 0;
            min-height: 68px;
            align-items: center;
            gap: 12px;
            padding: 10px 11px;
            border: 1px solid transparent;
            border-radius: 11px;
            background: #fff;
            color: inherit;
            text-decoration: none;
            transition: border-color .16s ease, background .16s ease, transform .16s ease;
        }
        body.dls-course-detail-page .dls-course-material-list a.fd-list-row:hover,
        body.dls-course-detail-page .dls-course-material-list a.fd-list-row:focus-visible {
            border-color: #f0b8bc;
            background: #fffafa;
            outline: none;
            transform: translateX(2px);
        }
        body.dls-course-detail-page .dls-course-material-list .fd-list-row.is-selected {
            border-color: #f2c9cc;
            background: #fff8f8;
        }
        body.dls-course-detail-page .dls-course-material-list .fd-list-row[aria-disabled="true"] {
            background: #f1f3f5;
            opacity: .68;
        }
        body.dls-course-detail-page .dls-course-material-list .fd-list-thumb {
            display: flex;
            width: 42px;
            height: 42px;
            flex: 0 0 42px;
            align-items: center;
            justify-content: center;
            border-radius: 12px;
        }
        body.dls-course-detail-page .dls-course-material-list .fd-list-row > .flex-1 {
            flex: 1 1 auto;
            min-width: 0;
        }
        body.dls-course-detail-page .dls-course-material-list .fd-list-row p:first-child {
            white-space: normal;
            overflow-wrap: anywhere;
        }
        body.dls-course-detail-page .dls-course-material-list .fd-chip {
            max-width: 132px;
            white-space: normal;
            text-align: center;
            line-height: 1.25;
        }
        body.dls-course-detail-page #paginationContainer {
            grid-column: 1 / -1;
            width: 100%;
        }
        @media (min-width: 900px) {
            body.dls-course-detail-page .dls-course-materials {
                grid-template-columns: minmax(0, 1fr);
                gap: 18px;
            }
            body.dls-course-detail-page .course-session-card { padding: 20px; }
        }
        @media (max-width: 520px) {
            body.dls-course-detail-page .dls-course-materials { gap: 13px; }
            body.dls-course-detail-page .dls-course-material-search { top: 62px; }
            body.dls-course-detail-page .course-session-card { padding: 13px; border-radius: 16px; }
            body.dls-course-detail-page .dls-course-session-head { grid-template-columns: minmax(0, 1fr); gap: 8px; }
            body.dls-course-detail-page .dls-course-session-head > .fd-chip { justify-self: start; }
            body.dls-course-detail-page .dls-course-session-title { font-size: 15px; }
            body.dls-course-detail-page .dls-course-material-list { padding: 5px; gap: 5px; }
            body.dls-course-detail-page .dls-course-material-list .fd-list-row { min-height: 64px; gap: 9px; padding: 9px; }
            body.dls-course-detail-page .dls-course-material-list .fd-list-thumb { width: 38px; height: 38px; flex-basis: 38px; border-radius: 11px; }
            body.dls-course-detail-page .dls-course-material-list .fd-chip { max-width: 88px; font-size: 10px; }
            body.dls-course-detail-page .dls-course-material-heading { align-items: flex-start; }
            body.dls-course-detail-page .dls-course-material-heading p { max-width: 34ch; }
            body.dls-course-detail-page .dls-course-session-count { min-height: 32px; padding: 0 9px; font-size: 11px; }
        }

        /* Page level polish: clear rhythm, readable content width, calmer controls */
        body.dls-course-detail-page main.dls-main {
            gap: 18px;
            padding-bottom: max(28px, env(safe-area-inset-bottom));
        }
        body.dls-course-detail-page main.dls-main > .dls-course-summary,
        body.dls-course-detail-page main.dls-main > .dls-course-tabs,
        body.dls-course-detail-page main.dls-main > [data-dls-content-skeleton] {
            margin-top: 0 !important;
        }
        body.dls-course-detail-page .dls-course-hero,
        body.dls-course-detail-page .dls-course-summary,
        body.dls-course-detail-page .dls-course-tabs,
        body.dls-course-detail-page [data-dls-content-skeleton],
        body.dls-course-detail-page [data-dls-content-target] {
            width: 100%;
            max-width: 1440px;
            margin-left: auto;
            margin-right: auto;
        }
        body.dls-course-detail-page .dls-course-hero {
            min-height: 250px;
            border: 1px solid rgb(15 23 42 / 7%);
            border-radius: 22px;
            box-shadow: 0 12px 30px rgb(15 23 42 / 10%);
        }
        body.dls-course-detail-page .dls-course-hero-overlay {
            background: linear-gradient(90deg, rgb(9 14 22 / 82%) 0%, rgb(9 14 22 / 52%) 56%, rgb(9 14 22 / 10%) 100%),
                        linear-gradient(0deg, rgb(9 14 22 / 34%), transparent 72%);
        }
        body.dls-course-detail-page .dls-course-summary {
            gap: 16px;
            border: 1px solid #e7ebf0;
            border-radius: 18px;
            box-shadow: 0 4px 16px rgb(15 23 42 / 4%);
        }
        body.dls-course-detail-page .dls-course-summary .fd-body {
            max-width: 92ch;
            color: #4b5563;
            line-height: 1.7;
        }
        body.dls-course-detail-page .dls-course-tabs {
            top: 66px;
            z-index: 32;
            padding: 5px;
            border: 1px solid #e3e7ed;
            background: rgb(247 248 250 / 94%);
            box-shadow: 0 6px 18px rgb(15 23 42 / 7%);
            backdrop-filter: blur(14px);
        }
        body.dls-course-detail-page .dls-course-tab {
            min-height: 42px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 650;
        }
        body.dls-course-detail-page .dls-course-tab.is-active {
            background: #c91f2a;
            box-shadow: 0 3px 9px rgb(201 31 42 / 22%);
        }
        body.dls-course-detail-page .dls-course-tab:focus-visible {
            outline: 3px solid rgb(201 31 42 / 32%);
            outline-offset: 2px;
        }
        body.dls-course-detail-page .dls-course-material-search {
            position: relative;
            top: auto;
            z-index: 1;
            padding: 0 0 2px;
            background: transparent;
        }
        body.dls-course-detail-page .dls-course-material-search input {
            padding-top: 13px;
            padding-bottom: 13px;
            color: #202a36;
            font-size: 14px;
        }
        body.dls-course-detail-page .dls-course-material-search input::placeholder { color: #8993a1; }
        body.dls-course-detail-page .dls-course-material-search:focus-within input {
            border-color: #d94b54;
            box-shadow: 0 0 0 3px rgb(201 31 42 / 11%);
            outline: none;
        }
        body.dls-course-detail-page .course-session-card { box-shadow: 0 4px 16px rgb(15 23 42 / 4%); }
        body.dls-course-detail-page .dls-course-material-list .fd-list-row p:first-child {
            color: #222d3a;
            font-size: 14px;
            font-weight: 650;
            line-height: 1.45;
        }
        body.dls-course-detail-page .dls-course-material-list .fd-list-row p:nth-child(2) {
            color: #687385;
            line-height: 1.45;
        }
        body.dls-course-detail-page .dls-course-material-list .fd-list-row:focus-visible {
            outline: 3px solid rgb(201 31 42 / 25%);
            outline-offset: 1px;
        }
        @media (min-width: 1024px) {
            body.dls-course-detail-page main.dls-main { gap: 20px; }
            body.dls-course-detail-page .dls-course-hero { min-height: 300px; }
        }
        @media (max-width: 640px) {
            body.dls-course-detail-page main.dls-main { gap: 12px; }
            body.dls-course-detail-page .dls-course-hero {
                min-height: 220px;
                border-radius: 16px;
            }
            body.dls-course-detail-page .dls-course-tabs {
                top: 60px;
                border-radius: 15px;
            }
            body.dls-course-detail-page .dls-course-tab {
                min-height: 40px;
                padding-left: 8px;
                padding-right: 8px;
                font-size: 13px;
            }
        }
    </style>
</head>

<body class="dls-app-shell dls-course-detail-page bg-surface text-on-surface antialiased min-h-screen flex flex-col pt-safe pb-[80px]">
    <!-- TopAppBar Shared Component -->
    <?php
    $header_title = 'Detail Course';
    $show_back = true;
    $back_url = '?route=/student/courses';
    $notif_count = isset($stats['unread_notifs']) ? $stats['unread_notifs'] : 0;
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php';
    ?>

    <main class="dls-main flex-1 w-full bg-[#FAFAFA]">
        <!-- Hero Banner (FoodDash Dark Charcoal Cover) -->
        <div class="dls-course-hero <?= !empty($course['thumbnail']) ? 'dls-lazy-host ' : '' ?>relative w-full min-h-[210px] md:min-h-[240px] rounded-[12px] overflow-hidden shadow-[0_4px_12px_rgba(0,0,0,0.12)] bg-[#171717]">
            <?php if (!empty($course['thumbnail'])): ?>
            <img alt="<?= e(
                $course['title'],
            ) ?> banner" class="dls-lazy-img absolute inset-0 w-full h-full object-cover" decoding="async" data-fallback-next="1" data-fallback-display="flex" data-src="<?= e(
     $course['thumbnail'],
 ) ?>">
            <?php endif; ?>
            <?php
            $icon = $course['thumbnail_icon'] ?? 'school';
            $showFallback = empty($course['thumbnail']) ? 'flex' : 'none';
            $courseProgress = max(0, min(100, (int) ($course['progress'] ?? 0)));
            ?>
            <div class="dls-course-hero-fallback absolute inset-0 w-full h-full items-center justify-center<?= !empty($course['thumbnail']) ? ' hidden' : '' ?>" style="display:<?= $showFallback ?>">
                <span class="material-symbols-outlined text-white/25" style="font-variation-settings: 'FILL' 1;"><?= e($icon) ?></span>
            </div>
            <div class="dls-course-hero-overlay absolute inset-0"></div>
            <div class="absolute bottom-0 left-0 right-0 z-10 flex flex-col justify-end p-[18px] sm:p-[24px] text-white">
                <span class="fd-chip fd-chip-promo mb-[8px] w-fit text-[11px]"><?= e((string) ($course['category'] ?? 'Course')) ?></span>
                <h2 class="fd-h1 text-[22px] sm:text-[26px] leading-tight text-white mb-[12px]"><?= e($course['title']) ?></h2>
                <div class="w-full">
                    <div class="flex justify-between items-center mb-[6px]">
                        <span class="text-[12px] font-medium text-white/80">Progress Pembelajaran</span>
                        <span class="fd-mono text-[14px] font-bold text-white"><?= $courseProgress ?>%</span>
                    </div>
                    <div class="w-full bg-white/20 h-[6px] rounded-full overflow-hidden">
                        <div class="<?= $courseProgress === 100 ? 'bg-[#16A34A]' : 'bg-[#DC2626]' ?> h-full rounded-full transition-all duration-300" style="width: <?= $courseProgress ?>%;"></div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Description and Tags Section -->
        <div class="dls-course-summary fd-card mt-[18px] w-full rounded-[12px] bg-white p-[18px] sm:p-[24px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] flex flex-col gap-[14px]">
            <?php if (!empty($course['description'])): ?>
            <div class="flex flex-col gap-[6px]">
                <h3 class="fd-h4 text-[#171717] flex items-center gap-[8px]">
                    <span class="material-symbols-outlined text-[#DC2626] text-[20px]" style="font-variation-settings: 'FILL' 1;">info</span> Deskripsi Course
                </h3>
                <p class="fd-body text-[#525252] leading-[22px]">
                    <?= nl2br(e($course['description'])) ?>
                </p>
            </div>
            <?php endif; ?>

            <?php if (!empty($course['filters'])): ?>
            <div class="flex items-center flex-wrap gap-[8px] pt-[4px] border-t border-[#F5F5F5]">
                <span class="text-[12px] text-[#737373] font-semibold mr-1 flex items-center gap-1 pt-2">
                    <span class="material-symbols-outlined text-[16px]">sell</span> Tags:
                </span>
                <?php foreach ($course['filters'] as $tag): ?>
                <?php endforeach; ?>
            </div>
            <?php endif; ?>
        </div>

        <!-- Navigation Tabs (FoodDash Pill Tabs) -->
        <div class="dls-course-tabs w-full bg-[#F5F5F5] rounded-full sticky top-[66px] z-30 p-[6px] mt-[18px]">
            <nav class="flex overflow-x-auto hide-scrollbar gap-[6px]">
                <a href="?route=/student/course/detail&id=<?= e(
                    $coursePublicId,
                ) ?>&tab=materi" class="dls-course-tab flex-1 py-[10px] px-[14px] text-center text-[14px] rounded-full whitespace-nowrap transition-all <?= $tab === 'materi'
    ? 'is-active bg-[#DC2626] text-white font-semibold'
    : 'text-[#525252] hover:text-[#171717]' ?>">
                    <span class="truncate">Materi</span>
                </a>
                <a href="?route=/student/course/detail&id=<?= e(
                    $coursePublicId,
                ) ?>&tab=quiz" class="dls-course-tab flex-1 py-[10px] px-[14px] text-center text-[14px] rounded-full whitespace-nowrap transition-all <?= $tab === 'quiz'
    ? 'is-active bg-[#DC2626] text-white font-semibold'
    : 'text-[#525252] hover:text-[#171717]' ?>">
                    <span class="truncate">Post Test</span>
                </a>
                <a href="?route=/student/course/detail&id=<?= e(
                    $coursePublicId,
                ) ?>&tab=forum" class="dls-course-tab flex-1 py-[10px] px-[14px] text-center text-[14px] rounded-full whitespace-nowrap transition-all <?= $tab === 'forum'
    ? 'is-active bg-[#DC2626] text-white font-semibold'
    : 'text-[#525252] hover:text-[#171717]' ?>">
                    <span class="truncate">Forum</span>
                </a>
                <a href="?route=/student/course/detail&id=<?= e(
                    $coursePublicId,
                ) ?>&tab=capaian" class="dls-course-tab flex-1 py-[10px] px-[14px] text-center text-[14px] rounded-full whitespace-nowrap transition-all <?= $tab === 'capaian'
    ? 'is-active bg-[#DC2626] text-white font-semibold'
    : 'text-[#525252] hover:text-[#171717]' ?>">
                    <span class="truncate">Capaian</span>
                </a>
            </nav>
        </div>

        <!-- List-Only Static Loading Skeleton (Hero, Deskripsi, Tags & Tabs tetap langsung tampil) -->
        <div data-dls-content-skeleton aria-hidden="true" class="grid grid-cols-1 gap-3 mt-4 pb-8">
            <?php for ($sk = 0; $sk < 3; $sk++): ?>
            <div class="rounded-xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 space-y-2.5">
                <div class="dls-skel-box h-4 w-1/3"></div>
                <div class="dls-skel-box h-3.5 w-3/4"></div>
                <div class="dls-skel-box h-3 w-1/2"></div>
            </div>
            <?php endfor; ?>
        </div>

        <div data-dls-content-target>
        <?php if ($tab === 'materi'): ?>
        <!-- Content Area: Materi (FoodDash 64px List Rows Inside Session Cards) -->
        <div class="p-[14px] sm:p-[22px] mt-[6px]">
            <div class="dls-course-materials">
                <?php if (!empty($course['sessions'])): ?>
                <div class="dls-course-material-heading">
                    <div>
                        <span class="text-[11px] font-bold uppercase tracking-[.14em] text-[#C91F2A]">Rencana belajar</span>
                        <h2>Materi course</h2>
                        <p>Pilih materi untuk melanjutkan pembelajaran. Progres tersimpan pada setiap sesi.</p>
                    </div>
                    <span class="dls-course-session-count"><span class="material-symbols-outlined">view_module</span><?= count($course['sessions']) ?> sesi</span>
                </div>
                <label class="dls-course-material-search block"><span class="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[#737373]" style="font-size:20px;">search</span><input id="courseMaterialSearch" type="search" class="fd-input fd-search-input w-full pl-11 pr-4" placeholder="Cari sesi atau materi..." aria-label="Cari sesi dan materi"></label>
                <?php foreach ($course['sessions'] as $index => $session):
                    $sessCat = (string) ($session['session_category'] ?? 'modul');
                    $isPretestSess = $sessCat === 'pretest';
                    $isPosttestSess = $sessCat === 'posttest';
                    $sessQuiz = is_array($session['session_quiz'] ?? null) ? $session['session_quiz'] : null;
                ?>
                <div class="course-session-card fd-card">
                    <div class="dls-course-session-head">
                        <div>
                            <div class="flex items-center gap-2 flex-wrap">
                                <span class="dls-course-session-kicker">Sesi <?= str_pad((string) ($index + 1), 2, '0', STR_PAD_LEFT) ?></span>
                                <span class="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide <?= $isPretestSess ? 'bg-amber-50 text-amber-800 border border-amber-200' : ($isPosttestSess ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-blue-50 text-blue-700 border border-blue-200') ?>">
                                    <?= $isPretestSess ? 'Pretest' : ($isPosttestSess ? 'Posttest' : 'Modul') ?>
                                </span>
                            </div>
                            <h3 class="dls-course-session-title fd-h3"><?= e(
                                $session['title'],
                            ) ?></h3>
                        </div>
                        <?php if ($session['status'] === 'selesai'): ?>
                        <span class="fd-chip fd-chip-success">
                            <span class="material-symbols-outlined text-[15px]" style="font-variation-settings: 'FILL' 1;">check_circle</span>
                            <span>Selesai</span>
                        </span>
                        <?php elseif ($session['status'] === 'sedang_dipelajari'): ?>
                        <span class="fd-chip fd-chip-info">
                            <span class="material-symbols-outlined text-[15px]">schedule</span>
                            <span>In Progress</span>
                        </span>
                        <?php else: ?>
                        <span class="fd-chip fd-chip-neutral">
                            <span class="material-symbols-outlined text-[15px]">lock</span>
                            <span>Terkunci</span>
                        </span>
                        <?php endif; ?>
                    </div>

                    <!-- Materials (FoodDash 64px List Rows, 48px Square Radius 8px Thumbnail Slots) -->
                    <div class="fd-list dls-course-material-list">
                        <?php foreach ($session['materials'] as $mIndex => $material): ?>
                        <?php
                        $isLockedMat = ($material['status'] ?? '') === 'terkunci';
                        $isDoneMat = ($material['status'] ?? '') === 'selesai';
                        $isCurrentMat = !$isLockedMat && !$isDoneMat;
                        $icon = 'article';
                        if ($material['type'] === 'video') {
                            $icon = 'play_circle';
                        }
                        if ($material['type'] === 'pdf') {
                            $icon = 'picture_as_pdf';
                        }
                        if ($material['type'] === 'image') {
                            $icon = 'image';
                        }
                        ?>
                        <?php if ($isLockedMat): ?>
                        <div aria-disabled="true" class="fd-list-row opacity-45 cursor-not-allowed select-none">
                        <?php else: ?>
                        <a href="<?= '?route=/student/learning&id=' .
                            e($coursePublicId) .
                            '&session_id=' .
                            rawurlencode(publicSessionId($session['id'])) .
                            '&material_index=' .
                            $mIndex ?>" class="fd-list-row <?= $isCurrentMat ? 'is-selected' : '' ?>">
                        <?php endif; ?>
                            <div class="fd-list-thumb <?= $isLockedMat
                                ? 'bg-[#F5F5F5] text-[#737373]'
                                : ($isDoneMat ? 'bg-[#DCFCE7] text-[#16A34A]' : 'bg-[#FEF2F2] text-[#DC2626]') ?>">
                                <span class="material-symbols-outlined text-[22px]" style="font-variation-settings: 'FILL' <?= $isDoneMat ? '1' : '0' ?>;"><?= $icon ?></span>
                            </div>
                            <div class="flex-1 min-w-0">
                                <p class="font-medium text-[14px] leading-[20px] text-[#171717] truncate"><?= e($material['title']) ?></p>
                                <p class="fd-mono text-[12px] leading-[18px] text-[#737373] mt-[2px]"><?= e($material['duration']) ?></p>
                            </div>
                            <?php if ($isDoneMat): ?>
                            <span class="fd-chip fd-chip-success shrink-0">Selesai</span>
                            <?php elseif ($isCurrentMat): ?>
                            <span class="fd-chip fd-chip-info shrink-0">Buka</span>
                            <?php else: ?>
                            <span class="material-symbols-outlined text-[#737373] text-[18px] shrink-0">lock</span>
                            <?php endif; ?>
                        <?= $isLockedMat ? '</div>' : '</a>' ?>
                        <?php endforeach; ?>

                        <?php if ($isPretestSess || ($sessQuiz && (int) ($sessQuiz['question_count'] ?? 0) > 0)):
                            $sqCount = (int) ($sessQuiz['question_count'] ?? 0);
                            $sqStatus = (string) ($sessQuiz['status'] ?? 'terkunci');
                            $sqLocked = $sqStatus === 'terkunci' || $sqCount === 0;
                            $sqDone = $sqStatus === 'selesai';
                            $sqLabel = $isPretestSess ? 'Pretest' : 'Quiz Modul';
                            $sqHref = '?route=/student/quiz&id=' . rawurlencode($coursePublicId) . '&type=quiz&quiz_id=' . (int) ($sessQuiz['quiz_id'] ?? 0);
                        ?>
                        <?php if ($sqLocked): ?>
                        <div aria-disabled="true" class="fd-list-row opacity-50 cursor-not-allowed select-none">
                        <?php else: ?>
                        <a href="<?= e($sqHref) ?>" <?= !$sqDone ? 'data-eval-start-link="true" data-eval-type="' . e($sqLabel) . '" data-max-warnings="' . (int) ($sessQuiz['max_tab_violations'] ?? 3) . '"' : '' ?> class="fd-list-row <?= !$sqDone ? 'is-selected' : '' ?>">
                        <?php endif; ?>
                            <div class="fd-list-thumb <?= $sqLocked ? 'bg-[#F5F5F5] text-[#737373]' : ($sqDone ? 'bg-[#DCFCE7] text-[#16A34A]' : 'bg-[#FEF2F2] text-[#DC2626]') ?>">
                                <span class="material-symbols-outlined text-[22px]" style="font-variation-settings: 'FILL' <?= $sqDone ? '1' : '0' ?>;">quiz</span>
                            </div>
                            <div class="flex-1 min-w-0">
                                <p class="font-medium text-[14px] leading-[20px] text-[#171717] truncate"><?= e($sessQuiz['title'] ?? ($sqLabel . ' ' . $session['title'])) ?></p>
                                <p class="fd-mono text-[12px] leading-[18px] text-[#737373] mt-[2px]">
                                    <?= $sqCount > 0 ? ($sqCount . ' Soal · KKM ' . (int) ($sessQuiz['passing_score'] ?? 75)) : 'Belum ada soal ' . $sqLabel ?>
                                    <?= $sqDone ? ($sessQuiz['score'] !== null ? ' · Skor: ' . e((string) $sessQuiz['score']) : ' · Menunggu Penilaian') : '' ?>
                                </p>
                            </div>
                            <?php if ($sqDone): ?>
                            <span class="fd-chip fd-chip-success shrink-0">Selesai</span>
                            <?php elseif (!$sqLocked): ?>
                            <span class="fd-chip fd-chip-promo shrink-0">Mulai <?= $sqLabel ?></span>
                            <?php else: ?>
                            <span class="material-symbols-outlined text-[#737373] text-[18px] shrink-0">lock</span>
                            <?php endif; ?>
                        <?= $sqLocked ? '</div>' : '</a>' ?>
                        <?php elseif ($isPosttestSess):
                            $ptQuiz = $course['quiz'] ?? [];
                            $ptStatus = (string) ($ptQuiz['status'] ?? 'terkunci');
                            $ptLocked = $ptStatus === 'terkunci';
                            $ptDone = $ptStatus === 'selesai';
                            $ptCount = (int) ($ptQuiz['question_count'] ?? 0);
                        ?>
                        <?php if ($ptLocked): ?>
                        <div aria-disabled="true" class="fd-list-row opacity-50 cursor-not-allowed select-none">
                        <?php else: ?>
                        <a href="?route=/student/quiz&id=<?= e($coursePublicId) ?>&type=quiz" <?= !$ptDone ? 'data-eval-start-link="true" data-eval-type="Post Test" data-max-warnings="' . (int) ($ptQuiz['max_tab_violations'] ?? 3) . '"' : '' ?> class="fd-list-row <?= !$ptDone ? 'is-selected' : '' ?>">
                        <?php endif; ?>
                            <div class="fd-list-thumb <?= $ptLocked ? 'bg-[#F5F5F5] text-[#737373]' : ($ptDone ? 'bg-[#DCFCE7] text-[#16A34A]' : 'bg-[#FEF2F2] text-[#DC2626]') ?>">
                                <span class="material-symbols-outlined text-[22px]" style="font-variation-settings: 'FILL' <?= $ptDone ? '1' : '0' ?>;">assignment_turned_in</span>
                            </div>
                            <div class="flex-1 min-w-0">
                                <p class="font-medium text-[14px] leading-[20px] text-[#171717] truncate"><?= e($ptQuiz['title'] ?? 'Post Test Evaluasi Akhir') ?></p>
                                <p class="fd-mono text-[12px] leading-[18px] text-[#737373] mt-[2px]">
                                    <?= $ptCount > 0 ? ($ptCount . ' Soal Post Test') : 'Post Test belum tersedia' ?>
                                    <?= $ptDone ? (($ptQuiz['score'] ?? null) !== null ? ' · Skor: ' . e((string) $ptQuiz['score']) : ' · Menunggu Penilaian') : '' ?>
                                </p>
                            </div>
                            <?php if ($ptDone): ?>
                            <span class="fd-chip fd-chip-success shrink-0">Selesai</span>
                            <?php elseif (!$ptLocked): ?>
                            <span class="fd-chip fd-chip-promo shrink-0">Mulai Post Test</span>
                            <?php else: ?>
                            <span class="material-symbols-outlined text-[#737373] text-[18px] shrink-0">lock</span>
                            <?php endif; ?>
                        <?= $ptLocked ? '</div>' : '</a>' ?>
                        <?php endif; ?>
                    </div>



                </div>
                <?php endforeach; ?>
                <?php include APP_ROOT . '/includes/components/DX_LMS_M_Pagination.php'; ?>
                <?php else: ?>
                <div class="text-center py-8 text-on-surface-variant">
                    <span class="material-symbols-outlined text-4xl mb-2 opacity-50">hourglass_empty</span>
                    <p class="font-body-md">Sesi belum tersedia untuk course ini.</p>
                </div>
                <?php endif; ?>
            </div>
        </div>

        <?php elseif ($tab === 'quiz'): ?>
        <!-- Content Area: Quiz (FoodDash Borderless White Cards & Semantic Status Chips) -->
        <div class="p-[18px] flex flex-col gap-[12px] mt-[6px]">
            <?php if (!empty($course['quiz'])): ?>
            <?php $quiz = $course['quiz']; ?>
            <?php $quizQuestionCount = (int) ($quiz['question_count'] ?? count($quiz['questions'] ?? [])); ?>
            <!-- Post Test (Tahap Akhir Course) -->
            <div class="fd-list rounded-[12px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)] overflow-hidden w-full">
                <?php if ($quiz['status'] === 'terkunci'): ?>
                <div aria-disabled="true" class="fd-list-row w-full text-left opacity-50 cursor-not-allowed select-none">
                <?php else: ?>
                <a href="?route=/student/quiz&id=<?= e($coursePublicId) ?>&type=quiz" <?= $quiz['status'] !== 'selesai' ? 'data-eval-start-link="true" data-eval-type="Post Test" data-max-warnings="' . (int) ($quiz['max_tab_violations'] ?? 3) . '"' : '' ?> class="fd-list-row w-full text-left is-selected">
                <?php endif; ?>
                    <div class="fd-list-thumb <?= $quiz['status'] === 'terkunci'
                        ? 'bg-[#F5F5F5] text-[#737373]'
                        : ($quiz['status'] === 'selesai' ? 'bg-[#DCFCE7] text-[#16A34A]' : 'bg-[#FEF2F2] text-[#DC2626]') ?>">
                        <span class="material-symbols-outlined" style="font-variation-settings: 'FILL' <?= $quiz[
                            'status'
                        ] === 'selesai'
                            ? '1'
                            : '0' ?>;">quiz</span>
                    </div>
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-[8px] flex-wrap">
                            <h3 class="fd-h4 text-[#171717]"><?= e($quiz['title'] ?? 'Post Test Course') ?></h3>
                            <?php if ($quiz['status'] === 'terkunci'): ?>
                            <span class="fd-chip fd-chip-error">Terkunci (Selesaikan 100% Materi)</span>
                            <?php elseif ($quiz['status'] === 'selesai'): ?>
                            <span class="fd-chip fd-chip-success">Selesai</span>
                            <?php else: ?>
                            <span class="fd-chip fd-chip-promo">Siap Dikerjakan</span>
                            <?php endif; ?>
                        </div>
                        <p class="fd-mono text-[13px] text-[#525252] mt-[3px]">
                            <?= $quizQuestionCount > 0 ? $quizQuestionCount . ' Pertanyaan' : (!empty($quiz['has_quiz']) ? 'Soal belum tersedia' : 'Post Test belum dibuat') ?>
                            <?= $quiz['status'] === 'selesai' && $quiz['score'] !== null ? ' · Nilai Post Test: ' . e($quiz['score']) : '' ?>
                        </p>
                    </div>
                    <div class="shrink-0">
                        <?php if ($quiz['status'] === 'selesai'): ?>
                        <span class="material-symbols-outlined text-[#16A34A]">check_circle</span>
                        <?php elseif ($quiz['status'] === 'terkunci'): ?>
                        <span class="material-symbols-outlined text-[#737373]">lock</span>
                        <?php else: ?>
                        <span class="fd-btn fd-btn-primary fd-btn-sm rounded-full">Mulai Post Test <span class="material-symbols-outlined text-[16px]">arrow_forward</span></span>
                        <?php endif; ?>
                    </div>
                <?= $quiz['status'] === 'terkunci' ? '</div>' : '</a>' ?>
            </div>
            <?php else: ?>
            <div class="fd-card rounded-[12px] bg-white p-[24px] text-center text-[#525252]">
                <span class="material-symbols-outlined text-4xl mb-2 opacity-50">assignment</span>
                <p class="fd-body">Post Test belum tersedia untuk course ini.</p>
            </div>
            <?php endif; ?>

        </div>
        <?php elseif ($tab === 'forum'): ?>
        <?php
        $isCoursePassed = $course['status'] === 'selesai';
        $forumsMateri = $course['forums']['materi'] ?? [];
        $forumQuiz = $course['forums']['quiz'] ?? [];
        $quizStatus = $course['quiz']['status'] ?? 'terkunci';
        ?>
        <!-- Content Area: Forum -->
        <div class="p-[18px] space-y-[18px] mt-[6px]">

            <div class="fd-card bg-white rounded-[12px] p-[18px] sm:p-[24px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] flex items-start gap-[12px]">
                <div class="flex shrink-0 items-center justify-center text-[#2563EB]">
                    <span class="material-symbols-outlined text-[32px]">forum</span>
                </div>
                <div>
                    <h3 class="fd-h3 text-[#171717] mb-[3px]">Forum Diskusi Course</h3>
                    <p class="fd-body text-[#525252]">
                        Pilih kategori diskusi di bawah ini untuk melihat topik, bertanya, atau berdiskusi dengan peserta lain dan pengajar.
                    </p>
                </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-[18px]">
                <!-- Session Forums -->
                <?php if (!empty($course['sessions'])): ?>
                <?php foreach ($course['sessions'] as $session):
                    $sessId = $session['id'];
                    $isLocked = false;
                ?>
                <a href="<?= $isLocked
                    ? '#'
                    : '?route=/student/forum/category&course_id=' .
                        urlencode($coursePublicId) .
                        '&category_type=materi&session_id=' .
                        urlencode(publicSessionId($sessId)) ?>" class="fd-card fd-card-interactive block rounded-[12px] bg-white p-[18px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] group relative overflow-hidden <?= $isLocked ? 'opacity-70 cursor-not-allowed' : '' ?>">
                    <div class="flex items-start justify-between gap-[12px]">
                        <div class="min-w-0">
                            <h4 class="fd-h4 text-[#171717] mb-[6px] flex items-center gap-[8px] group-hover:text-[#DC2626] transition-colors">
                                <span class="material-symbols-outlined text-[20px] <?= $isLocked ? 'text-[#737373]' : 'text-[#DC2626]' ?>">auto_stories</span>
                                <span class="truncate">Forum <?= e($session['title']) ?></span>
                            </h4>
                            <p class="fd-body text-[#525252] mb-[12px] line-clamp-2">Diskusi materi dan tugas terkait sesi ini.</p>
                            <span class="fd-chip fd-chip-neutral text-[11px]">Forum sesi</span>
                        </div>
                        <div class="shrink-0 w-10 h-10 rounded-full <?= $isLocked ? 'bg-[#F5F5F5] text-[#737373]' : 'bg-[#FEF2F2] text-[#DC2626] group-hover:bg-[#DC2626] group-hover:text-white' ?> flex items-center justify-center transition-colors">
                            <span class="material-symbols-outlined text-[20px]"><?= $isLocked ? 'lock' : 'arrow_forward' ?></span>
                        </div>
                    </div>
                </a>
                <?php endforeach; ?>
                <?php endif; ?>

                <div class="fd-card rounded-[12px] bg-[#FAFAFA] p-[18px] shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
                    <h4 class="fd-h4 text-[#171717]">Diskusi per sesi</h4>
                    <p class="mt-[6px] fd-body text-[#525252]">Setiap ruang diskusi mengikuti sesi course dan dapat dibuka atau ditutup oleh Admin atau Teacher.</p>
                </div>
            </div>
        </div>

        </div>

        <?php elseif ($tab === 'capaian'): ?>
        <!-- Content Area: Capaian Pembelajaran -->
        <?php
        $quizInfo = $course['quiz'] ?? [];
        $passingScore = (float) ($quizInfo['passing_score'] ?? 75);
        $nilaiFa = (float) ($quizInfo['score'] ?? ($course['quiz_score'] ?? 0));
        $isFaLulus = ($quizInfo['status'] ?? '') === 'selesai' && $nilaiFa >= $passingScore;
        $progress = (int) ($course['progress'] ?? 0);
        $is100 = $progress === 100;
        $isCoursePassed = $isFaLulus && $is100;

        $scoreColorClass = 'text-[#EF4444]';
        $scoreStrokeColor = '#EF4444';
        if ($nilaiFa >= $passingScore) {
            $scoreColorClass = 'text-[#16A34A]';
            $scoreStrokeColor = '#16A34A';
        } elseif ($nilaiFa >= 50) {
            $scoreColorClass = 'text-[#D97706]';
            $scoreStrokeColor = '#D97706';
        }
        ?>
        <div class="p-[18px] sm:p-[24px] flex flex-col gap-[18px] mt-[6px] pb-8 animate-fade-in-up">

            <!-- Hero Banner Status -->
            <div class="fd-card rounded-[12px] p-[18px] sm:p-[24px] flex items-center gap-[14px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] <?= $isCoursePassed
                ? 'bg-[#DCFCE7] text-[#15803D]'
                : 'bg-white text-[#171717]' ?>">
                <div class="w-12 h-12 rounded-full flex items-center justify-center shrink-0 <?= $isCoursePassed
                    ? 'bg-[#16A34A] text-white'
                    : 'bg-[#FEF2F2] text-[#DC2626]' ?>">
                    <span class="material-symbols-outlined text-[26px]" style="font-variation-settings: 'FILL' 1;"><?= $isCoursePassed
                        ? 'emoji_events'
                        : 'pending_actions' ?></span>
                </div>
                <div class="flex-1 min-w-0">
                    <h3 class="fd-h3 font-bold mb-[2px]">
                        <?= $isCoursePassed ? 'Selamat! Anda Lulus.' : 'Sedang Berjalan...' ?>
                    </h3>
                    <p class="fd-body <?= $isCoursePassed ? 'text-[#15803D]' : 'text-[#525252]' ?>">
                        <?= $isCoursePassed
                            ? 'Anda telah menyelesaikan course ini dengan baik.'
                            : 'Selesaikan materi dan assessment untuk menuntaskan course.' ?>
                    </p>
                </div>
            </div>

            <!-- Kriteria Kelulusan Checklist -->
            <section class="flex flex-col gap-[12px]">
                <h3 class="fd-h4 text-[#171717]">Kriteria Kelulusan</h3>
                <div class="fd-card bg-white rounded-[12px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] overflow-hidden">
                    <div class="p-[16px] flex items-center gap-[12px] border-b border-[#F5F5F5]">
                        <span class="material-symbols-outlined <?= $is100 ? 'text-[#16A34A]' : 'text-[#A3A3A3]' ?>" style="font-variation-settings: 'FILL' <?= $is100 ? '1' : '0' ?>;">
                            <?= $is100 ? 'check_circle' : 'radio_button_unchecked' ?>
                        </span>
                        <div class="flex-1">
                            <p class="text-[14px] font-semibold text-[#171717]">Menyelesaikan Semua Materi (100%)</p>
                            <p class="text-[12px] text-[#525252] mt-0.5">Progress saat ini: <strong class="fd-mono text-[#171717]"><?= $progress ?>%</strong></p>
                        </div>
                    </div>
                    <div class="p-[16px] flex items-center gap-[12px]">
                        <span class="material-symbols-outlined <?= $isFaLulus ? 'text-[#16A34A]' : 'text-[#A3A3A3]' ?>" style="font-variation-settings: 'FILL' <?= $isFaLulus ? '1' : '0' ?>;">
                            <?= $isFaLulus ? 'check_circle' : 'radio_button_unchecked' ?>
                        </span>
                        <div class="flex-1">
                            <p class="text-[14px] font-semibold text-[#171717]">Lulus Post Test (Min. Skor <?= e((string) $passingScore) ?>)</p>
                            <p class="text-[12px] text-[#525252] mt-0.5">Skor saat ini: <strong class="fd-mono text-[#171717]"><?= e((string) $nilaiFa) ?></strong></p>
                        </div>
                    </div>
                </div>
            </section>

            <!-- Summary stats -->
            <section class="flex flex-col gap-[12px]">
                <h3 class="fd-h4 text-[#171717]">Statistik Capaian</h3>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-[18px]">
                    <!-- Score Card (Gauge) -->
                    <div class="fd-card bg-white rounded-[12px] p-[18px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] flex flex-col items-center justify-center gap-[8px] text-center">
                        <div class="relative w-24 h-16 flex items-end justify-center overflow-hidden">
                            <svg class="w-24 h-24 absolute top-0 transform -rotate-90" viewBox="0 0 36 36">
                                <path class="text-[#F5F5F5]" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="50, 100"></path>
                                <path stroke="<?= $scoreStrokeColor ?>" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke-width="4" stroke-dasharray="<?= $nilaiFa / 2 ?>, 100" stroke-linecap="round"></path>
                            </svg>
                            <div class="absolute bottom-1 flex flex-col items-center justify-center">
                                <span class="fd-mono text-[22px] <?= $scoreColorClass ?> font-bold leading-none"><?= e((string) $nilaiFa) ?></span>
                            </div>
                        </div>
                        <div class="mt-1">
                            <p class="text-[14px] font-semibold text-[#171717]">Skor Akhir</p>
                            <p class="text-[12px] <?= $scoreColorClass ?> mt-0.5 font-semibold"><?= $isFaLulus ? 'Lulus' : 'Belum Lulus' ?></p>
                        </div>
                    </div>

                    <!-- Attendance Card -->
                    <div class="fd-card bg-white rounded-[12px] p-[18px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] flex flex-col items-center justify-center gap-[8px] text-center">
                        <div class="w-14 h-14 rounded-full <?= $is100 ? 'bg-[#DCFCE7] text-[#16A34A]' : 'bg-[#F5F5F5] text-[#737373]' ?> flex items-center justify-center mb-1">
                            <span class="material-symbols-outlined text-[28px]" style="font-variation-settings: 'FILL' <?= $is100 ? '1' : '0' ?>;"><?= $is100 ? 'task_alt' : 'incomplete_circle' ?></span>
                        </div>
                        <div>
                            <p class="fd-mono text-[22px] text-[#171717] font-bold"><?= $progress ?>%</p>
                            <p class="text-[12px] <?= $is100 ? 'text-[#16A34A]' : 'text-[#737373]' ?> mt-0.5 font-semibold"><?= $is100 ? 'Tuntas' : 'Belum Tuntas' ?></p>
                        </div>
                    </div>
                </div>
            </section>

            <!-- Rincian Nilai Quiz / Post Test -->
            <section class="flex flex-col gap-[12px]">
                <h3 class="fd-h4 text-[#171717]">Rincian Nilai Quiz / Post Test</h3>
                <div class="fd-card bg-white rounded-[12px] p-[18px] shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
                    <?php $quizHistory = is_array($quizInfo['history'] ?? null) ? $quizInfo['history'] : []; ?>
                    <?php if (!empty($quizHistory)): ?>
                    <div class="divide-y divide-[#F5F5F5]">
                        <?php foreach ($quizHistory as $h): ?>
                        <?php
                        $val = (float) ($h['score'] ?? ($h['nilai'] ?? 0));
                        $isPassed = $val >= $passingScore;
                        $scClass = $isPassed ? 'text-[#16A34A]' : ($val >= 50 ? 'text-[#D97706]' : 'text-[#EF4444]');
                        ?>
                        <div class="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                            <div class="flex items-center gap-3 min-w-0">
                                <span class="material-symbols-outlined text-[20px] <?= $isPassed ? 'text-[#16A34A]' : 'text-[#EF4444]' ?>">
                                    <?= $isPassed ? 'check_circle' : 'cancel' ?>
                                </span>
                                <div class="min-w-0">
                                    <p class="text-[13px] font-semibold text-[#171717]">Percobaan <?= e((string) ($h['attempt'] ?? 1)) ?></p>
                                    <?php if (!empty($h['date'])): ?>
                                    <p class="fd-mono text-[11px] text-[#737373] mt-0.5"><?= date('d M Y, H:i', strtotime((string) $h['date'])) ?></p>
                                    <?php endif; ?>
                                </div>
                            </div>
                            <div class="flex items-center gap-2 shrink-0">
                                <span class="fd-chip <?= $isPassed ? 'fd-chip-success' : 'fd-chip-error' ?> text-[10px]"><?= $isPassed ? 'Lulus' : 'Remedial' ?></span>
                                <span class="fd-mono text-[16px] font-bold <?= $scClass ?>"><?= e((string) $val) ?></span>
                            </div>
                        </div>
                        <?php endforeach; ?>
                    </div>
                    <?php elseif (($quizInfo['score'] ?? null) !== null || ($course['quiz_score'] ?? null) !== null): ?>
                    <div class="flex items-center justify-between gap-3">
                        <div class="flex items-center gap-3">
                            <span class="material-symbols-outlined text-[22px] <?= $isFaLulus ? 'text-[#16A34A]' : 'text-[#D97706]' ?>">quiz</span>
                            <div>
                                <p class="text-[13.5px] font-semibold text-[#171717]"><?= e($quizInfo['title'] ?? 'Post Test Course') ?></p>
                                <p class="text-[12px] text-[#737373]">Nilai minimum kelulusan: <?= e((string) $passingScore) ?></p>
                            </div>
                        </div>
                        <div class="flex items-center gap-2.5 shrink-0">
                            <span class="fd-chip <?= $isFaLulus ? 'fd-chip-success' : 'fd-chip-error' ?> text-[11px]"><?= $isFaLulus ? 'Lulus' : 'Belum Lulus' ?></span>
                            <span class="fd-mono text-[20px] font-bold <?= $scoreColorClass ?>"><?= e((string) $nilaiFa) ?></span>
                        </div>
                    </div>
                    <?php else: ?>
                    <div class="flex items-center justify-between gap-3">
                        <p class="text-[13px] text-[#737373]">Belum ada nilai Quiz / Post Test untuk course ini.</p>
                        <span class="fd-mono text-[14px] font-semibold text-[#737373]">—</span>
                    </div>
                    <?php endif; ?>
                </div>
            </section>

        </div>
        <?php endif; ?>
        </div>
    </main>

    <!-- BottomNavBar Shared Component -->
    <?php
    $active_tab = 'course';
    include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php';
    ?>

    <script>
        document.addEventListener('DOMContentLoaded', () => {
            const search = document.getElementById('courseMaterialSearch');
            const sessions = Array.from(document.querySelectorAll('.course-session-card'));
            const pageSize = document.getElementById('pageSizeSelect');
            const pagination = document.getElementById('paginationContainer');
            let page = 1;
            const renderSessions = () => {
                const query = (search?.value || '').trim().toLocaleLowerCase('id');
                const matching = sessions.filter(session => session.textContent.toLocaleLowerCase('id').includes(query));
                const size = Number(pageSize?.value) || 15;
                const pages = Math.max(1, Math.ceil(matching.length / size));
                page = Math.min(Math.max(page, 1), pages);
                sessions.forEach(session => { session.hidden = true; });
                matching.slice((page - 1) * size, page * size).forEach(session => { session.hidden = false; });
                if (pagination) {
                    pagination.classList.toggle('hidden', matching.length <= size);
                    document.getElementById('pageIndicator').textContent = `Halaman ${page} dari ${pages}`;
                    document.getElementById('prevPageBtn').disabled = page === 1;
                    document.getElementById('nextPageBtn').disabled = page === pages;
                }
            };
            search?.addEventListener('input', () => { page = 1; renderSessions(); });
            pageSize?.addEventListener('change', () => { page = 1; renderSessions(); });
            document.getElementById('prevPageBtn')?.addEventListener('click', () => { page--; renderSessions(); });
            document.getElementById('nextPageBtn')?.addEventListener('click', () => { page++; renderSessions(); });
            renderSessions();
        });

        // Save scroll position saat klik tab
        document.addEventListener('DOMContentLoaded', function() {
            var tabLinks = document.querySelectorAll('nav a[href*="tab="]');

            tabLinks.forEach(function(link) {
                link.addEventListener('click', function() {
                    sessionStorage.setItem('courseDetailScrollPos', window.scrollY.toString());
                });
            });
        });

        function toggleAccordion(id) {
            const body = document.getElementById(id);
            const chevron = document.getElementById(id + '-chevron');
            if (!body || !chevron) return;

            if (body.style.display === 'none') {
                body.style.display = 'block';
                chevron.style.transform = 'rotate(0deg)';
            } else {
                body.style.display = 'none';
                chevron.style.transform = 'rotate(-90deg)';
            }
        }

        function switchForumTab(tabName) {
            const btnMateri = document.getElementById('btn-forum-materi');
            const btnQuiz = document.getElementById('btn-forum-quiz');
            const containerMateri = document.getElementById('container-forum-materi');
            const containerQuiz = document.getElementById('container-forum-quiz');

            if (tabName === 'materi') {
                btnMateri.className = 'flex-1 py-2 px-4 rounded-full font-label-md font-bold transition-all duration-300 bg-secondary text-on-secondary shadow-md transform scale-100';
                btnQuiz.className = 'flex-1 py-2 px-4 rounded-full font-label-md font-bold transition-all duration-300 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest';
                containerMateri.style.display = 'flex';
                containerQuiz.style.display = 'none';
            } else {
                btnQuiz.className = 'flex-1 py-2 px-4 rounded-full font-label-md font-bold transition-all duration-300 bg-secondary text-on-secondary shadow-md transform scale-100';
                btnMateri.className = 'flex-1 py-2 px-4 rounded-full font-label-md font-bold transition-all duration-300 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest';
                containerQuiz.style.display = 'flex';
                containerMateri.style.display = 'none';
            }
        }

        document.addEventListener('DOMContentLoaded', function() {
            const searchInput = document.getElementById('forum-search-input');
            if (searchInput) {
                searchInput.addEventListener('keyup', function(e) {
                    const term = e.target.value.toLowerCase();
                    const forumSections = document.querySelectorAll('.forum-section-wrapper');

                    forumSections.forEach(section => {
                        const threads = section.querySelectorAll('.forum-thread-item');
                        let hasVisibleThread = false;

                        threads.forEach(thread => {
                            const title = thread.querySelector('.forum-title').textContent.toLowerCase();
                            if (term === '' || title.includes(term)) {
                                thread.style.display = 'flex';
                                hasVisibleThread = true;
                            } else {
                                thread.style.display = 'none';
                            }
                        });

                        const emptyState = section.querySelector('.empty-state');
                        if (emptyState) {
                            if (term === '') {
                                emptyState.style.display = threads.length === 0 ? 'block' : 'none';
                            } else {
                                emptyState.style.display = hasVisibleThread ? 'none' : 'block';
                            }
                        }
                    });
                });
            }
        });

        function toggleShowAll(listId, btn) {
            const list = document.getElementById(listId);
            if (!list) return;

            const hiddenItems = list.querySelectorAll('.riwayat-hidden');
            const isShowingAll = btn.getAttribute('data-showing') === 'true';

            if (isShowingAll) {
                hiddenItems.forEach(item => {
                    item.style.display = 'none';
                });
                btn.setAttribute('data-showing', 'false');
                btn.querySelector('.material-symbols-outlined').textContent = 'unfold_more';

                if (!btn.hasAttribute('data-original-text')) {
                    btn.setAttribute('data-original-text', btn.querySelector('.btn-text').textContent);
                }
                btn.querySelector('.btn-text').textContent = btn.getAttribute('data-original-text');
            } else {
                hiddenItems.forEach(item => {
                    item.style.display = ''; /** Mengembalikan konfigurasi properti tampilan CSS ke setelan semula. */
                });
                btn.setAttribute('data-showing', 'true');
                btn.querySelector('.material-symbols-outlined').textContent = 'unfold_less';

                if (!btn.hasAttribute('data-original-text')) {
                    btn.setAttribute('data-original-text', btn.querySelector('.btn-text').textContent);
                }
                btn.querySelector('.btn-text').textContent = 'Sembunyikan';
            }
        }

        // Modal peringatan terpadu sebelum masuk ke seluruh evaluasi (Pretest, Quiz Modul, Post Test)
        document.addEventListener('click', function (e) {
            const link = e.target.closest('a[data-eval-start-link="true"]');
            if (!link) return;
            e.preventDefault();
            const targetUrl = link.getAttribute('href');
            if (!targetUrl) return;
            const evalType = link.getAttribute('data-eval-type') || 'Evaluasi';
            const parsedMax = parseInt(link.getAttribute('data-max-warnings') || '3', 10);
            const maxWarnings = Number.isFinite(parsedMax) && parsedMax >= 0 ? parsedMax : 3;
            const ruleViolationLine = maxWarnings > 0
                ? '<li>Toleransi pelanggaran maksimal <strong>' + maxWarnings + ' kali peringatan</strong>. Pada pelanggaran ke-<strong>' + (maxWarnings + 1) + '</strong>, <strong>jawaban akan langsung dikirim (auto-submit) secara otomatis</strong>.</li>'
                : '<li>Tanpa toleransi peringatan (0×): setiap pelanggaran fokus atau aktivitas terlarang <strong>langsung mengirim jawaban (auto-submit) secara otomatis</strong>.</li>';
            if (window.Swal) {
                window.Swal.fire({
                    icon: 'warning',
                    title: 'Perhatian Sebelum Memulai ' + evalType,
                    html: '<div style="text-align:left;font-size:13.5px;line-height:1.65;">'
                        + '<p style="margin-bottom:8px;">Mohon perhatikan aturan pengawasan ketat sebelum memulai <strong>' + evalType + '</strong>:</p>'
                        + '<ul style="padding-left:18px;margin:0;list-style:disc;">'
                        + '<li>Evaluasi hanya dapat dikerjakan <strong>1 kali</strong> dan seluruh urutan soal diacak per peserta.</li>'
                        + '<li><strong>Dilarang berpindah tab, membuka jendela/aplikasi lain, split-screen, membuka tab evaluasi ganda, Developer Tools / Inspect, Print/Screenshot, maupun menyalin soal.</strong></li>'
                        + ruleViolationLine
                        + '<li>Seluruh pelanggaran dicatat langsung oleh server. Pastikan koneksi internet stabil sebelum memulai.</li>'
                        + '</ul></div>',
                    showCancelButton: true,
                    confirmButtonText: 'Ya, Saya Mengerti & Mulai ' + evalType,
                    cancelButtonText: 'Batal',
                    confirmButtonColor: '#DC2626',
                    cancelButtonColor: '#64748B',
                    reverseButtons: true
                }).then(function (result) {
                    if (result.isConfirmed) {
                        if ('Notification' in window && Notification.permission === 'default') {
                            try {
                                Promise.resolve(Notification.requestPermission()).finally(function () {
                                    window.location.href = targetUrl;
                                });
                                return;
                            } catch (_) {}
                        }
                        window.location.href = targetUrl;
                    }
                });
            } else if (window.confirm('Perhatian: ' + evalType + ' hanya dapat dikerjakan 1 kali (batas peringatan pindah tab: ' + maxWarnings + 'x). Lanjutkan memulai?')) {
                window.location.href = targetUrl;
            }
        });
    </script>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Course_Live_Guard.php'; ?>
</body>

</html>
