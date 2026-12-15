<?php
/** Menerima parameter data dari sistem pengontrol (Controller) untuk rendering visual. */
$contentBlocks = is_array($material['content_blocks'] ?? null) ? $material['content_blocks'] : [];
$materialUrl = trim((string) ($material['file_url'] ?? ''));
if ($materialUrl === '') $materialUrl = trim((string) ($material['file_path'] ?? ''));
if ($materialUrl === '') $materialUrl = trim((string) ($material['url'] ?? ''));
$materialFilename = (string) ($material['filename'] ?? '');
$declaredMaterialType = strtolower((string) ($material['type'] ?? 'text'));

if ($materialUrl === '') {
    foreach ($contentBlocks as $block) {
        if (!is_array($block)) {
            continue;
        }

        $blockType = strtolower((string) ($block['type'] ?? ''));
        $isRelevantBlock = $blockType === 'file_attachment'
            || ($declaredMaterialType === 'video' && $blockType === 'video_embed')
            || ($declaredMaterialType === 'image' && $blockType === 'image');
        if (!$isRelevantBlock) {
            continue;
        }

        $candidate = $block['file_url'] ?? $block['file_path'] ?? $block['url'] ?? '';
        if ($candidate !== '') {
            $materialUrl = trim((string) $candidate);
            $materialFilename = $materialFilename ?: (string) ($block['filename'] ?? '');
            break;
        }
        $materialFilename = $materialFilename ?: (string) ($block['filename'] ?? '');
    }
}

// Public file paths may be relative to the web root; reject filesystem paths and unsafe schemes.
if (str_starts_with($materialUrl, 'public/')) {
    $materialUrl = substr($materialUrl, strlen('public/'));
}
if (preg_match('~^(assets|uploads|storage)/~i', $materialUrl)) {
    $materialUrl = '/' . $materialUrl;
}
$parsedMaterialUrl = $materialUrl !== '' ? parse_url($materialUrl) : false;
$isHttpMaterialUrl = is_array($parsedMaterialUrl)
    && in_array(strtolower($parsedMaterialUrl['scheme'] ?? ''), ['http', 'https'], true)
    && filter_var($materialUrl, FILTER_VALIDATE_URL);
$isLocalMaterialUrl = str_starts_with($materialUrl, '/')
    && !str_starts_with($materialUrl, '//')
    && !str_contains($materialUrl, '..')
    && !str_contains($materialUrl, "\\");
if (!$isHttpMaterialUrl && !$isLocalMaterialUrl) {
    $materialUrl = '';
}

$materialPath = $materialUrl !== '' ? (parse_url($materialUrl, PHP_URL_PATH) ?: '') : '';
$materialExtension = strtolower(pathinfo($materialUrl !== '' ? ($materialFilename ?: $materialPath) : '', PATHINFO_EXTENSION));
$materialType = strtolower((string) ($material['type'] ?? 'text'));
$extensionTypes = [
    'pdf' => 'pdf',
    'png' => 'image', 'jpg' => 'image', 'jpeg' => 'image', 'gif' => 'image', 'webp' => 'image', 'svg' => 'image',
    'mp4' => 'video', 'webm' => 'video', 'ogv' => 'video', 'mov' => 'video',
    'mp3' => 'audio', 'wav' => 'audio', 'ogg' => 'audio', 'm4a' => 'audio',
    'doc' => 'office', 'docx' => 'office', 'ppt' => 'office', 'pptx' => 'office',
    'xls' => 'office', 'xlsx' => 'office', 'odt' => 'office', 'ods' => 'office', 'odp' => 'office',
];
if (isset($extensionTypes[$materialExtension])) {
    $materialType = $extensionTypes[$materialExtension];
}
$videoHost = strtolower((string) ($parsedMaterialUrl['host'] ?? ''));
$trustedVideoHosts = [
    'youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com',
    'youtu.be', 'www.youtu.be', 'vimeo.com', 'www.vimeo.com', 'player.vimeo.com',
];
$isVideoEmbed = $materialType === 'video'
    && in_array($videoHost, $trustedVideoHosts, true)
    && strtolower((string) ($parsedMaterialUrl['scheme'] ?? '')) === 'https';

$readingState = $readingState ?? [
    'reading_seconds' => (int) ($material['reading_seconds'] ?? 0),
    'required_seconds' => (int) ($material['required_seconds'] ?? 60),
    'min_read_minutes' => (int) ($material['min_read_minutes'] ?? 1),
    'completed' => !empty($materialIsCompleted),
];
$minReadMinutes = max(0, (int) ($readingState['min_read_minutes'] ?? 1));
$requiredSeconds = max(0, (int) ($readingState['required_seconds'] ?? ($minReadMinutes * 60)));
$initialReadingSeconds = max(0, (int) ($readingState['reading_seconds'] ?? 0));
$isCompleted = ($course['status'] ?? '') === 'selesai';
$needsTimerGate = !empty($isLiveCourse) && empty($materialIsCompleted) && !$isCompleted && $requiredSeconds > 0;
$initialRemainingSeconds = max(0, $requiredSeconds - $initialReadingSeconds);
$timerAlreadySatisfied = !$needsTimerGate || $initialRemainingSeconds <= 0;

$formatSeconds = static function (int $seconds): string {
    $seconds = max(0, $seconds);
    $mins = intdiv($seconds, 60);
    $secs = $seconds % 60;
    return sprintf('%02d:%02d', $mins, $secs);
};

$courseSessions = is_array($course['sessions'] ?? null) ? $course['sessions'] : [];
$completedMaterialsCount = 0;
$totalMaterialsCount = 0;
$completedModulesCount = 0;
$totalModulesCount = 0;
foreach ($courseSessions as $outlineSession) {
    $sessionMats = is_array($outlineSession['materials'] ?? null) ? $outlineSession['materials'] : [];
    $sessionMatCount = count($sessionMats);
    $sessionDoneCount = 0;
    foreach ($sessionMats as $outlineMat) {
        $totalMaterialsCount++;
        if (($outlineMat['status'] ?? '') === 'selesai') {
            $completedMaterialsCount++;
            $sessionDoneCount++;
        }
    }
    if ($sessionMatCount > 0) {
        $totalModulesCount++;
        if ($sessionDoneCount === $sessionMatCount) {
            $completedModulesCount++;
        }
    }
}
$courseProgressPct = !empty($isLiveCourse)
    ? max(0, min(100, (int) ($course['progress'] ?? 0)))
    : ($totalModulesCount > 0 ? (int) floor(($completedModulesCount / $totalModulesCount) * 100) : 0);

$typeMetaMap = [
    'video' => ['icon' => 'smart_display', 'label' => 'Video Pembelajaran', 'chip' => 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/60'],
    'pdf' => ['icon' => 'picture_as_pdf', 'label' => 'Dokumen PDF', 'chip' => 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900/60'],
    'image' => ['icon' => 'image', 'label' => 'Infografis / Gambar', 'chip' => 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900/60'],
    'audio' => ['icon' => 'headphones', 'label' => 'Audio Pembelajaran', 'chip' => 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900/60'],
    'office' => ['icon' => 'description', 'label' => 'Dokumen / Presentasi', 'chip' => 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900/60'],
    'link' => ['icon' => 'link', 'label' => 'Tautan Eksternal', 'chip' => 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900/60'],
    'text' => ['icon' => 'article', 'label' => 'Materi Bacaan', 'chip' => 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/60'],
];
$activeTypeMeta = $typeMetaMap[$materialType] ?? $typeMetaMap['text'];
?>
<!DOCTYPE html>
<html lang="id">

<head>
    <?php
    $page_title = 'Pembelajaran: ' . e($material['title']);
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php';
    ?>
    <style>
        .pb-safe { padding-bottom: env(safe-area-inset-bottom, 20px); }
        .pt-safe { padding-top: env(safe-area-inset-top, 0px); }

        @media (min-width: 1024px) {
            .content-scroll::-webkit-scrollbar { width: 7px; }
            .content-scroll::-webkit-scrollbar-track { background: transparent; }
            .content-scroll::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, 0.45); border-radius: 999px; }
            .content-scroll::-webkit-scrollbar-thumb:hover { background: rgba(100, 116, 139, 0.7); }
        }

        .fade-in { animation: fadeIn 0.35s ease-out forwards; }
        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(10px); }
            to { opacity: 1; transform: translateY(0); }
        }

        .tinymce-content { font-size: 15.5px; line-height: 1.78; color: #334155; }
        .dark .tinymce-content { color: #cbd5e1; }
        .tinymce-content h1, .tinymce-content h2, .tinymce-content h3 { font-weight: 700; color: #0f172a; margin: 1.25em 0 0.5em; line-height: 1.3; }
        .dark .tinymce-content h1, .dark .tinymce-content h2, .dark .tinymce-content h3 { color: #f8fafc; }
        .tinymce-content h1 { font-size: 1.65rem; }
        .tinymce-content h2 { font-size: 1.35rem; }
        .tinymce-content h3 { font-size: 1.125rem; }
        .tinymce-content p { margin: 0.75em 0; }
        .tinymce-content ul, .tinymce-content ol { padding-left: 1.5rem; margin: 0.75em 0; }
        .tinymce-content ul { list-style-type: disc; }
        .tinymce-content ol { list-style-type: decimal; }
        .tinymce-content li { margin: 0.3em 0; }
        .tinymce-content a { color: #dc2626; text-decoration: underline; }
        .tinymce-content strong, .tinymce-content b { font-weight: 700; }
        .tinymce-content blockquote { border-left: 4px solid #dc2626; padding: 0.5rem 1rem; background: #fef2f2; border-radius: 0 0.5rem 0.5rem 0; color: #475569; font-style: italic; margin: 1em 0; }
        .dark .tinymce-content blockquote { background: rgba(127, 29, 29, 0.25); color: #e2e8f0; }
        .tinymce-content table { display: block; border-collapse: collapse; width: max-content; min-width: 100%; max-width: 100%; overflow-x: auto; margin: 1em 0; font-size: 0.9em; }
        .tinymce-content td, .tinymce-content th { border: 1px solid #e2e8f0; padding: 8px 12px; }
        .dark .tinymce-content td, .dark .tinymce-content th { border-color: #334155; }
        .tinymce-content th { background: #f8fafc; font-weight: 600; }
        .dark .tinymce-content th { background: #1e293b; }
        .tinymce-content img { max-width: 100%; border-radius: 0.75rem; margin: 0.75rem auto; }
        .tinymce-content pre, .tinymce-content code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-family: monospace; font-size: 0.88em; }
        .dark .tinymce-content pre, .dark .tinymce-content code { background: #1e293b; color: #f1f5f9; }

        /* Override overflow-x:hidden with clip + disable fade transform so sticky/fixed stay locked */
        html, body {
            overflow-x: clip !important;
        }
        .dls-main > .learning-shell-inner {
            animation: none !important;
            transform: none !important;
        }
        #learningProgressBar.dls-learning-progress-track {
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            right: 0 !important;
            width: 100% !important;
            z-index: 9999 !important;
            pointer-events: none;
        }
        #classroomHeaderWrap {
            position: sticky;
            top: 66px;
            z-index: 38;
        }
        @media (min-width: 1024px) {
            #classroomHeaderWrap {
                top: 20px;
            }
        }

        a.dls-solid-red-btn,
        a.dls-solid-red-btn span,
        a.dls-solid-red-btn:hover {
            color: #ffffff !important;
        }

        /* Curriculum Dropdown anchored right below #classroomStickyHeader */
        #curriculumDropdown {
            position: absolute;
            top: calc(100% + 8px);
            right: 0;
            width: 100%;
            max-width: 440px;
            z-index: 45;
            display: none;
            flex-direction: column;
            border-radius: 14px;
            border: 1px solid #e6e8ec;
            background: #ffffff;
            color: #1e2329;
            box-shadow: 0 24px 56px -12px rgba(15, 23, 42, 0.22), 0 4px 18px rgba(15, 23, 42, 0.08);
            overflow: hidden;
        }
        #curriculumDropdown[data-open="true"] {
            display: flex;
            animation: dls-curr-drop 160ms cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        html.dark #curriculumDropdown {
            border-color: rgba(51, 65, 85, 0.85);
            background: #0f172a;
            color: #f1f5f9;
            box-shadow: 0 28px 60px -12px rgba(0, 0, 0, 0.62);
        }
        #curriculumDropdown .curriculum-scroll-body {
            max-height: min(65vh, 480px);
            overflow-y: auto;
        }
        #toggleCurriculumBtn[aria-expanded="true"] {
            border-color: rgba(215, 25, 32, 0.45);
            color: #dc2626;
            background: #fff5f5;
        }
        html.dark #toggleCurriculumBtn[aria-expanded="true"] {
            border-color: rgba(248, 113, 113, 0.45);
            color: #fca5a5;
            background: rgba(127, 29, 29, 0.3);
        }
        #toggleCurriculumBtn[aria-expanded="true"] #toggleCurriculumChevron {
            transform: rotate(180deg);
        }
        @keyframes dls-curr-drop {
            from { opacity: 0; transform: translateY(-6px) scale(0.985); }
            to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @media (prefers-reduced-motion: reduce) {
            #curriculumDropdown[data-open="true"] { animation: none; }
        }
    </style>
</head>

<body class="dls-app-shell bg-[#F8FAFC] dark:bg-slate-950 text-[#171717] dark:text-slate-100 antialiased min-h-screen flex flex-col pt-safe">
    <!-- TopAppBar Shared Component -->
    <?php
    $header_title = (string) $material['title'];
    $show_back = true;
    $coursePublicId = $course['public_id'] ?? publicCourseId($course['id'] ?? '');
    $back_url = $isCompleted
        ? '?route=/student/riwayat/detail&id=' . urlencode($coursePublicId)
        : '?route=/student/course/detail&id=' . urlencode($coursePublicId);
    $notif_count = isset($stats['unread_notifs']) ? $stats['unread_notifs'] : 0;
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php';
    ?>

    <!-- Top Edge Course Progress Bar (paling atas layar) -->
    <div id="learningProgressBar" class="dls-learning-progress-track fixed top-0 left-0 right-0 w-full bg-slate-200/80 dark:bg-slate-800 h-1 transition-all duration-300" style="z-index: 9999;">
        <div class="bg-[#DC2626] h-full rounded-r-full transition-all duration-500 ease-out shadow-[0_0_8px_rgba(220,38,38,0.45)]" style="width: <?= $courseProgressPct ?>%;"></div>
    </div>

    <!-- Main Classroom Area -->
    <main id="learningScrollMain" class="dls-main flex-1 w-full bg-[#F8FAFC] dark:bg-slate-950 relative flex flex-col transition-all duration-300 pt-[66px] pb-[92px] lg:pb-8">
        <div id="learningShellInner" class="learning-shell-inner w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex-1 flex flex-col gap-5 pb-8">

            <!-- Classroom Sub-Header: Sticky Breadcrumb + Dropdown Daftar Materi -->
            <div id="classroomHeaderWrap" class="mt-4">
                <div id="classroomStickyHeader" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-3 shadow-sm">
                    <nav aria-label="Breadcrumb Materi" class="flex flex-wrap items-center gap-1.5 text-[12.5px] font-medium text-slate-600 dark:text-slate-400 min-w-0">
                        <a href="<?= e($back_url) ?>" class="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-200 hover:text-[#DC2626] transition truncate max-w-[220px] sm:max-w-xs">
                            <span class="material-symbols-outlined text-[16px]">menu_book</span>
                            <span class="truncate"><?= e((string) ($course['title'] ?? 'Course')) ?></span>
                        </a>
                        <span class="text-slate-400" aria-hidden="true">&rsaquo;</span>
                        <span class="truncate max-w-[180px] sm:max-w-xs">Sesi <?= (int) ($sessionNumber ?? 1) ?>: <?= e((string) ($session['title'] ?? 'Sesi')) ?></span>
                        <span class="text-slate-400" aria-hidden="true">&rsaquo;</span>
                        <span class="font-semibold text-[#DC2626] truncate max-w-[220px] sm:max-w-sm"><?= e((string) ($material['title'] ?? 'Materi')) ?></span>
                    </nav>

                    <div class="flex items-center gap-2 shrink-0">
                        <div class="hidden sm:flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 py-1 text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                            <span class="text-[#DC2626] font-bold"><?= $courseProgressPct ?>%</span>
                            <span>Progres Course</span>
                        </div>
                        <button type="button"
                                id="toggleCurriculumBtn"
                                data-dls-action-ignore="true"
                                aria-expanded="false"
                                aria-controls="curriculumDropdown"
                                class="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-1.5 text-[12px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#DC2626]/50 hover:text-[#DC2626] transition cursor-pointer">
                            <span class="material-symbols-outlined text-[16px]" id="toggleCurriculumIcon">format_list_bulleted</span>
                            <span id="toggleCurriculumLabel">Daftar Materi</span>
                            <span class="material-symbols-outlined text-[16px] transition-transform duration-150" id="toggleCurriculumChevron">expand_more</span>
                        </button>
                    </div>
                </div>

                <!-- Dropdown Daftar Materi Course (tepat di bawah header breadcrumb) -->
                <aside id="curriculumDropdown" data-open="false" aria-label="Daftar Materi Course">
                    <div class="border-b border-slate-200/80 dark:border-slate-800 px-4 py-3.5 bg-slate-50/70 dark:bg-slate-800/50">
                        <div class="flex items-center justify-between gap-2">
                            <h2 class="text-[13.5px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <span class="material-symbols-outlined text-[18px] text-[#DC2626]">format_list_bulleted</span>
                                <span>Daftar Materi Course</span>
                            </h2>
                            <span class="rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-slate-700 dark:text-slate-300">
                                <?= $completedModulesCount ?> / <?= $totalModulesCount ?> Modul
                            </span>
                        </div>
                        <div class="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                            <div class="h-full rounded-full bg-emerald-500 transition-all duration-500" style="width: <?= $courseProgressPct ?>%;"></div>
                        </div>
                    </div>

                    <div class="curriculum-scroll-body content-scroll divide-y divide-slate-100 dark:divide-slate-800">
                        <?php foreach ($courseSessions as $sIdx => $outlineSession): ?>
                        <?php
                        $isCurrentSession = (string) ($outlineSession['id'] ?? '') === (string) ($session['id'] ?? '');
                        $sessionMats = is_array($outlineSession['materials'] ?? null) ? $outlineSession['materials'] : [];
                        ?>
                        <details <?= $isCurrentSession ? 'open' : '' ?> class="group">
                            <summary class="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 select-none">
                                <div class="min-w-0">
                                    <p class="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Sesi <?= $sIdx + 1 ?></p>
                                    <p class="text-[13px] font-semibold text-slate-800 dark:text-slate-200 truncate"><?= e((string) ($outlineSession['title'] ?? 'Sesi')) ?></p>
                                </div>
                                <span class="material-symbols-outlined text-[18px] text-slate-400 transition-transform group-open:rotate-180">expand_more</span>
                            </summary>

                            <div class="pb-2 space-y-1 px-2">
                                <?php foreach ($sessionMats as $mIdx => $outlineMat): ?>
                                <?php
                                $matStatus = (string) ($outlineMat['status'] ?? 'belum_dimulai');
                                $isCurrentMat = $isCurrentSession && ((int) $mIdx === (int) $materialIndex);
                                $isLockedMat = $matStatus === 'terkunci';
                                $isDoneMat = $matStatus === 'selesai';
                                $matMin = max(0, (int) ($outlineMat['min_read_minutes'] ?? 1));
                                $matUrl = '?route=/student/learning&id=' . rawurlencode((string) $coursePublicId)
                                    . '&session_id=' . rawurlencode(publicSessionId((string) ($outlineSession['id'] ?? '')))
                                    . '&material_index=' . (int) $mIdx;
                                $matIcon = match (strtolower((string) ($outlineMat['type'] ?? 'text'))) {
                                    'video' => 'play_circle',
                                    'pdf' => 'picture_as_pdf',
                                    'image' => 'image',
                                    'audio' => 'headphones',
                                    'link' => 'link',
                                    default => 'article',
                                };
                                ?>
                                <?php if ($isLockedMat): ?>
                                <div aria-disabled="true" class="flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-[12.5px] text-slate-400 opacity-60 cursor-not-allowed">
                                    <span class="material-symbols-outlined text-[16px] mt-0.5 shrink-0">lock</span>
                                    <div class="min-w-0 flex-1">
                                        <p class="truncate font-medium"><?= e((string) ($outlineMat['title'] ?? 'Materi')) ?></p>
                                        <?php if ($matMin > 0): ?><p class="text-[11px] text-slate-400"><?= $matMin ?> mnt</p><?php endif; ?>
                                    </div>
                                </div>
                                <?php else: ?>
                                <a href="<?= e($matUrl) ?>" class="flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-[12.5px] transition <?= $isCurrentMat ? 'bg-red-50/90 dark:bg-red-950/40 text-[#DC2626] font-semibold border-l-4 border-[#DC2626]' : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60' ?>">
                                    <?php if ($isDoneMat): ?>
                                    <span class="material-symbols-outlined text-[16px] text-emerald-600 mt-0.5 shrink-0" style="font-variation-settings:'FILL' 1;">check_circle</span>
                                    <?php else: ?>
                                    <span class="material-symbols-outlined text-[16px] <?= $isCurrentMat ? 'text-[#DC2626]' : 'text-slate-400' ?> mt-0.5 shrink-0"><?= $matIcon ?></span>
                                    <?php endif; ?>
                                    <div class="min-w-0 flex-1">
                                        <p class="line-clamp-2 leading-snug"><?= e((string) ($outlineMat['title'] ?? 'Materi')) ?></p>
                                        <?php if ($matMin > 0): ?>
                                        <p class="mt-0.5 text-[11px] <?= $isCurrentMat ? 'text-red-700/80 dark:text-red-300/80' : 'text-slate-500 dark:text-slate-400' ?>"><?= $matMin ?> menit baca</p>
                                        <?php endif; ?>
                                    </div>
                                </a>
                                <?php endif; ?>
                                <?php endforeach; ?>
                            </div>
                        </details>
                        <?php endforeach; ?>
                    </div>
                </aside>
            </div>

            <?php if (!empty($completionError)): ?>
            <div role="alert" class="flex items-start gap-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-[13.5px] font-medium text-red-800 dark:text-red-200">
                <span class="material-symbols-outlined text-[20px] text-red-600 shrink-0">error</span>
                <span><?= e($completionError) ?></span>
            </div>
            <?php endif; ?>

            <?php if (($_GET['completed'] ?? '') === '1'): ?>
            <div role="status" class="flex items-start gap-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-[13.5px] font-medium text-emerald-800 dark:text-emerald-200">
                <span class="material-symbols-outlined text-[20px] text-emerald-600 shrink-0" style="font-variation-settings:'FILL' 1;">check_circle</span>
                <span>Materi ditandai selesai. Anda dapat melanjutkan ke materi berikutnya.</span>
            </div>
            <?php endif; ?>

            <!-- Classroom Content + Fixed Desktop Curriculum Outline -->
            <div id="classroomGrid" class="flex flex-col gap-6">

                <!-- LEFT / CENTER: Primary Lesson Viewer & Reading Bar -->
                <div class="min-w-0 flex flex-col gap-5">

                    <!-- Lesson Hero Card + Realtime Reading Timer -->
                    <section class="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-xs">
                        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
                            <div class="flex flex-wrap items-center gap-2">
                                <span class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold <?= $activeTypeMeta['chip'] ?>">
                                    <span class="material-symbols-outlined text-[15px]"><?= $activeTypeMeta['icon'] ?></span>
                                    <span><?= e($activeTypeMeta['label']) ?></span>
                                </span>
                                <?php if ($minReadMinutes > 0): ?>
                                <span class="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1 text-[12px] font-semibold text-slate-700 dark:text-slate-200">
                                    <span class="material-symbols-outlined text-[15px] text-amber-600">schedule</span>
                                    <span>Waktu Baca &amp; Pahami: <?= $minReadMinutes ?> Menit</span>
                                </span>
                                <?php endif; ?>
                            </div>

                            <?php if (!empty($materialIsCompleted)): ?>
                            <span class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-[12px] font-bold text-emerald-700 dark:text-emerald-300">
                                <span class="material-symbols-outlined text-[15px]" style="font-variation-settings:'FILL' 1;">verified</span>
                                <span>Materi Selesai</span>
                            </span>
                            <?php endif; ?>
                        </div>

                        <h1 class="text-[22px] sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
                            <?= e($material['title']) ?>
                        </h1>
                    </section>

                    <!-- Content Viewer Surface -->
                    <?php if ($materialType === 'video'): ?>
                    <section class="overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
                        <div class="w-full aspect-video bg-slate-950 overflow-hidden">
                            <?php if ($materialUrl !== '' && $isVideoEmbed): ?>
                            <iframe src="<?= e($materialUrl) ?>" title="<?= e($material['title']) ?>" class="w-full h-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe>
                            <?php elseif ($materialUrl !== ''): ?>
                            <video class="w-full h-full" controls playsinline preload="metadata">
                                <source src="<?= e($materialUrl) ?>"<?= $materialExtension !== '' ? ' type="video/' . e($materialExtension === 'ogv' ? 'ogg' : $materialExtension) . '"' : '' ?>>
                                Browser Anda tidak mendukung pemutar video. <a href="<?= e($materialUrl) ?>">Buka video</a>.
                            </video>
                            <?php else: ?>
                            <div class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
                                <span class="grid size-14 place-items-center rounded-2xl bg-white/10"><span class="material-symbols-outlined text-[32px]">video_file</span></span>
                                <p class="text-sm text-white/85">File video belum ditambahkan pada materi ini.</p>
                            </div>
                            <?php endif; ?>
                        </div>
                        <div class="p-5 sm:p-7 space-y-4">
                            <p class="text-[15px] leading-relaxed text-slate-700 dark:text-slate-300">
                                Simak video pembelajaran di atas secara saksama untuk memahami konsep <strong><?= e($material['title']) ?></strong>.
                            </p>
                            <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-4">
                                <h3 class="text-[14px] font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-2.5">
                                    <span class="material-symbols-outlined text-[18px] text-amber-600">lightbulb</span>
                                    Fokus Pemahaman Materi
                                </h3>
                                <ul class="space-y-2 text-[13.5px] text-slate-600 dark:text-slate-300 list-disc list-inside marker:text-[#DC2626]">
                                    <li>Pahami tujuan utama serta prosedur standar pada materi yang dijelaskan.</li>
                                    <li>Perhatikan poin keselamatan kerja dan pengendalian kualitas operasional.</li>
                                    <li>Catat detail penting sebagai persiapan evaluasi Post Test akhir.</li>
                                </ul>
                            </div>
                        </div>
                    </section>

                    <?php elseif ($materialType === 'pdf'): ?>
                    <section class="overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
                        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-5 py-3.5">
                            <div class="flex items-center gap-2 min-w-0">
                                <span class="material-symbols-outlined text-[20px] text-[#DC2626]">picture_as_pdf</span>
                                <span class="text-[13px] font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[50vw]">
                                    <?= e($materialFilename !== '' ? $materialFilename : $material['title'] . '.pdf') ?>
                                </span>
                            </div>
                            <?php if ($materialUrl !== ''): ?>
                            <div class="flex flex-wrap items-center gap-2">
                                <a href="<?= e($materialUrl) ?>" target="_blank" rel="noopener noreferrer" class="dls-solid-red-btn inline-flex items-center gap-1.5 rounded-full bg-[#DC2626] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#B91C1C] transition">
                                    <span class="material-symbols-outlined text-[15px]">open_in_new</span> Buka Tab Baru
                                </a>
                                <a href="<?= e($materialUrl) ?>" download class="inline-flex items-center gap-1.5 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-1.5 text-[12px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#DC2626] transition">
                                    <span class="material-symbols-outlined text-[15px]">download</span> Unduh
                                </a>
                            </div>
                            <?php endif; ?>
                        </div>
                        <div class="p-3 sm:p-5 bg-slate-100 dark:bg-slate-950/60">
                            <?php if ($materialUrl !== ''): ?>
                            <iframe src="<?= e($materialUrl) ?>#toolbar=0&navpanes=0&scrollbar=1&view=FitH" title="Pratinjau PDF: <?= e($material['title']) ?>" class="w-full h-[74vh] min-h-[520px] rounded-xl bg-white shadow-xs border border-slate-200 dark:border-slate-800" loading="lazy">
                                Browser tidak dapat menampilkan PDF. <a href="<?= e($materialUrl) ?>">Unduh PDF</a>.
                            </iframe>
                            <?php else: ?>
                            <div class="mx-auto flex min-h-[300px] max-w-2xl flex-col items-center justify-center rounded-xl bg-white dark:bg-slate-900 p-8 text-center">
                                <span class="inline-flex size-14 items-center justify-center rounded-full bg-red-50 text-[#DC2626] mb-3">
                                    <span class="material-symbols-outlined text-[28px]">picture_as_pdf</span>
                                </span>
                                <h3 class="text-base font-bold text-slate-900 dark:text-white">File PDF belum tersedia</h3>
                                <p class="mt-1.5 text-sm text-slate-600 dark:text-slate-400">File lampiran PDF belum diunggah pada materi ini.</p>
                            </div>
                            <?php endif; ?>
                        </div>
                    </section>

                    <?php elseif ($materialType === 'image'): ?>
                    <section class="overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-xs">
                        <?php if ($materialUrl !== ''): ?>
                        <figure class="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 border border-slate-200/60 dark:border-slate-800">
                            <img data-src="<?= e($materialUrl) ?>" decoding="async" class="dls-lazy-img mx-auto max-h-[76vh] w-full rounded-lg object-contain" alt="<?= e($materialFilename ?: $material['title']) ?>">
                        </figure>
                        <?php else: ?>
                        <div class="flex min-h-[260px] flex-col items-center justify-center text-center p-6">
                            <span class="inline-flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 mb-3"><span class="material-symbols-outlined text-[28px]">image</span></span>
                            <h3 class="text-base font-bold text-slate-900 dark:text-white">File gambar belum tersedia</h3>
                        </div>
                        <?php endif; ?>
                    </section>

                    <?php elseif ($materialType === 'audio'): ?>
                    <section class="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xs">
                        <p class="text-sm text-slate-600 dark:text-slate-400 mb-4">Dengarkan rekaman audio pembelajaran berikut hingga selesai:</p>
                        <?php if ($materialUrl !== ''): ?>
                        <audio class="w-full" controls preload="metadata">
                            <source src="<?= e($materialUrl) ?>"<?= $materialExtension !== '' ? ' type="audio/' . e($materialExtension === 'm4a' ? 'mp4' : $materialExtension) . '"' : '' ?>>
                            Browser Anda tidak mendukung pemutar audio. <a href="<?= e($materialUrl) ?>">Buka file audio</a>.
                        </audio>
                        <?php else: ?>
                        <p class="rounded-xl bg-slate-50 dark:bg-slate-800 p-4 text-sm text-slate-600 dark:text-slate-300">File audio belum ditambahkan pada materi ini.</p>
                        <?php endif; ?>
                    </section>

                    <?php elseif ($materialType === 'office'): ?>
                    <section class="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-xs space-y-4">
                        <p class="text-[15px] text-slate-600 dark:text-slate-300">Dokumen presentasi / Office ini dapat Anda unduh atau buka di perangkat untuk dipelajari.</p>
                        <?php if ($materialUrl !== ''): ?>
                        <div class="flex flex-wrap gap-3">
                            <a href="<?= e($materialUrl) ?>" target="_blank" rel="noopener noreferrer" class="dls-solid-red-btn inline-flex items-center gap-2 rounded-full bg-[#DC2626] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#B91C1C] transition">
                                <span class="material-symbols-outlined text-[18px]">open_in_new</span> Buka Dokumen
                            </a>
                            <a href="<?= e($materialUrl) ?>" download class="inline-flex items-center gap-2 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:border-[#DC2626] transition">
                                <span class="material-symbols-outlined text-[18px]">download</span> Unduh File
                            </a>
                        </div>
                        <?php else: ?>
                        <p class="rounded-xl bg-amber-50 dark:bg-amber-950/40 p-4 text-sm font-medium text-amber-800 dark:text-amber-200">File dokumen belum tersedia.</p>
                        <?php endif; ?>
                    </section>

                    <?php else: ?>
                    <!-- Article / Rich Text Reader (Optimal 68ch–75ch reading typography inspired by Dicoding / Coursera) -->
                    <article class="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-8 lg:p-10 shadow-xs">
                        <div class="mx-auto max-w-[74ch] space-y-5">
                            <?php if (!$contentBlocks): ?>
                            <p class="text-slate-500 dark:text-slate-400">Belum ada konten materi yang ditambahkan.</p>
                            <?php endif; ?>
                            <?php foreach ($contentBlocks as $block): ?>
                            <?php
                            if (!is_array($block)) {
                                continue;
                            }
                            $blockType = strtolower((string) ($block['type'] ?? 'text'));
                            $blockContent = (string) ($block['content'] ?? '');
                            $blockUrl = trim((string) ($block['file_url'] ?? $block['file_path'] ?? $block['url'] ?? ''));
                            if (str_starts_with($blockUrl, 'public/')) {
                                $blockUrl = substr($blockUrl, strlen('public/'));
                            }
                            if (preg_match('~^(assets|uploads|storage)/~i', $blockUrl)) {
                                $blockUrl = '/' . $blockUrl;
                            }
                            $blockParts = $blockUrl !== '' ? parse_url($blockUrl) : false;
                            $blockIsHttp = is_array($blockParts)
                                && in_array(strtolower($blockParts['scheme'] ?? ''), ['http', 'https'], true)
                                && filter_var($blockUrl, FILTER_VALIDATE_URL);
                            $blockIsLocal = str_starts_with($blockUrl, '/')
                                && !str_starts_with($blockUrl, '//')
                                && !str_contains($blockUrl, '..')
                                && !str_contains($blockUrl, "\\");
                            if (!$blockIsHttp && !$blockIsLocal) {
                                $blockUrl = '';
                            }
                            ?>
                            <?php if ($blockType === 'heading'): ?>
                            <h3 class="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white"><?= e($blockContent) ?></h3>
                            <?php elseif ($blockType === 'subheading'): ?>
                            <h4 class="text-lg sm:text-xl font-bold text-slate-800 dark:text-slate-100"><?= e($blockContent) ?></h4>
                            <?php elseif ($blockType === 'text'): ?>
                            <?php
                            $isHtml = $blockContent !== strip_tags($blockContent);
                            $allowedTags = '<p><br><strong><b><em><i><u><s><h1><h2><h3><h4><h5><h6><ul><ol><li><a><blockquote><table><thead><tbody><tr><td><th><img><hr><pre><code><span><div>';
                            $safeHtml = strip_tags($blockContent, $allowedTags);
                            ?>
                            <?php if ($isHtml): ?>
                            <div class="tinymce-content"><?= $safeHtml ?></div>
                            <?php else: ?>
                            <p class="whitespace-pre-line text-[15.5px] leading-[1.78] text-slate-700 dark:text-slate-300"><?= e($blockContent) ?></p>
                            <?php endif; ?>
                            <?php elseif ($blockType === 'image' && $blockUrl !== ''): ?>
                            <figure><img data-src="<?= e($blockUrl) ?>" decoding="async" alt="<?= e($block['caption'] ?? 'Gambar materi') ?>" class="dls-lazy-img mx-auto max-h-[70vh] w-full rounded-xl object-contain"><figcaption class="mt-2 text-center text-sm text-slate-500"><?= e($block['caption'] ?? '') ?></figcaption></figure>
                            <?php elseif ($blockType === 'video_embed' && $blockUrl !== ''): ?>
                            <?php $blockHost = strtolower((string) ($blockParts['host'] ?? '')); ?>
                            <?php if (in_array($blockHost, $trustedVideoHosts, true) && strtolower((string) ($blockParts['scheme'] ?? '')) === 'https'): ?>
                            <iframe src="<?= e($blockUrl) ?>" title="Video materi" class="aspect-video w-full rounded-xl bg-slate-900" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe>
                            <?php else: ?>
                            <video controls playsinline preload="metadata" class="aspect-video w-full rounded-xl bg-slate-900"><source src="<?= e($blockUrl) ?>">Browser Anda tidak mendukung pemutar video.</video>
                            <?php endif; ?>
                            <?php elseif ($blockType === 'file_attachment'): ?>
                            <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4">
                                <div class="flex min-w-0 items-center gap-3"><span class="material-symbols-outlined text-2xl text-[#DC2626]">attach_file</span><div class="min-w-0"><p class="truncate font-semibold text-slate-800 dark:text-slate-100"><?= e($block['filename'] ?? 'Lampiran materi') ?></p><?php if (!empty($block['size'])): ?><p class="text-sm text-slate-500"><?= e($block['size']) ?></p><?php endif; ?></div></div>
                                <?php if ($blockUrl !== ''): ?><a href="<?= e($blockUrl) ?>" target="_blank" rel="noopener noreferrer" class="dls-solid-red-btn inline-flex items-center gap-2 rounded-lg bg-[#DC2626] px-3 py-2 text-sm font-semibold text-white"><span class="material-symbols-outlined text-[18px]">download</span> Buka / unduh</a><?php else: ?><span class="text-sm text-amber-700">File belum tersedia</span><?php endif; ?>
                            </div>
                            <?php elseif ($blockType === 'checklist' && is_array($block['items'] ?? null)): ?>
                            <ul class="list-disc space-y-2 pl-6 marker:text-[#DC2626] text-[15.5px] leading-relaxed text-slate-700 dark:text-slate-300"><?php foreach ($block['items'] as $item): ?><li><?= e($item) ?></li><?php endforeach; ?></ul>
                            <?php elseif (in_array($blockType, ['info', 'warning'], true)): ?>
                            <aside class="rounded-xl border-l-4 <?= $blockType === 'warning' ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30' : 'border-blue-500 bg-blue-50 dark:bg-blue-950/30' ?> p-4 text-sm"><?= e($blockContent) ?></aside>
                            <?php elseif ($blockType === 'quote'): ?>
                            <blockquote class="border-l-4 border-[#DC2626] pl-4 italic text-slate-600 dark:text-slate-300"><?= e($blockContent) ?></blockquote>
                            <?php elseif ($blockType === 'external_link' && $blockUrl !== ''): ?>
                            <a href="<?= e($blockUrl) ?>" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3 font-semibold text-[#DC2626] hover:border-[#DC2626] transition">
                                <span class="material-symbols-outlined text-[18px]">open_in_new</span>
                                <span><?= e($block['title'] ?? $blockUrl) ?></span>
                            </a>
                            <?php elseif ($blockType === 'divider'): ?>
                            <hr class="border-slate-200 dark:border-slate-800">
                            <?php endif; ?>
                            <?php endforeach; ?>
                        </div>
                    </article>
                    <?php endif; ?>

                    <!-- Bottom Action Bar (Prev / Timer Status / Complete or Next — NO "Materi 1 / 5") -->
                    <div class="sticky bottom-3 z-20 rounded-2xl border border-slate-200/95 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-3 shadow-[0_8px_24px_rgba(15,23,42,0.08)]">
                        <div class="flex flex-wrap items-center justify-between gap-3">
                            <?php if (($isFirstCourseMaterial ?? ($materialIndex === 0)) && !$isCompleted): ?>
                            <a href="<?= e($prevUrl) ?>" class="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 px-4 py-2 text-[13px] font-semibold text-slate-400 opacity-50 pointer-events-none" aria-disabled="true" tabindex="-1">
                                <span class="material-symbols-outlined text-[18px]">arrow_back</span>
                                <span class="hidden sm:inline">Sebelumnya</span>
                            </a>
                            <?php else: ?>
                            <a id="prevLessonLink" href="<?= e($prevUrl) ?>" class="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-[13px] font-semibold text-slate-700 dark:text-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition">
                                <span class="material-symbols-outlined text-[18px]">arrow_back</span>
                                <?php if (($isFirstCourseMaterial ?? ($materialIndex === 0)) && $isCompleted): ?>
                                <span class="hidden sm:inline">Kembali ke Riwayat</span>
                                <span class="sm:hidden">Riwayat</span>
                                <?php else: ?>
                                <span class="hidden sm:inline">Sebelumnya</span>
                                <?php endif; ?>
                            </a>
                            <?php endif; ?>

                            <?php if (!empty($isLiveCourse) && !$materialIsCompleted && !$isCompleted): ?>
                            <form id="markCompleteForm" method="post" action="?route=/student/learning&amp;id=<?= rawurlencode((string) $coursePublicId) ?>&amp;session_id=<?= rawurlencode((string) $session['id']) ?>&amp;material_index=<?= (int) $materialIndex ?>">
                                <input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>">
                                <button
                                    id="markCompleteBtn"
                                    type="submit"
                                    <?= !$timerAlreadySatisfied ? 'disabled' : '' ?>
                                    class="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13.5px] font-semibold transition shadow-xs <?= $timerAlreadySatisfied ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white cursor-pointer' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-not-allowed' ?>"
                                >
                                    <span class="material-symbols-outlined text-[18px]" id="markCompleteIcon"><?= $timerAlreadySatisfied ? 'task_alt' : 'lock_clock' ?></span>
                                    <span id="markCompleteLabel"><?= $timerAlreadySatisfied ? 'Tandai Selesai' : 'Tunggu (' . $formatSeconds($initialRemainingSeconds) . ')' ?></span>
                                </button>
                            </form>
                            <?php else: ?>
                            <?php
                            $sessionQuizObj = is_array($session['session_quiz'] ?? null) ? $session['session_quiz'] : null;
                            $hasPendingModuleQuiz = !empty($isLiveCourse)
                                && ($isLastCourseMaterial || !empty($isNextDifferentModule))
                                && $sessionQuizObj
                                && (int) ($sessionQuizObj['question_count'] ?? 0) > 0
                                && ($sessionQuizObj['status'] ?? '') !== 'selesai'
                                && (int) ($sessionQuizObj['quiz_id'] ?? 0) > 0;
                            $evalModalType = (($session['session_category'] ?? '') === 'pretest') ? 'Pretest' : 'Quiz Modul';
                            $ctaNextUrl = $hasPendingModuleQuiz
                                ? ('?route=/student/quiz&id=' . rawurlencode((string) $coursePublicId) . '&type=quiz&quiz_id=' . (int) $sessionQuizObj['quiz_id'])
                                : $nextUrl;
                            $evalDataAttrs = $hasPendingModuleQuiz
                                ? ' data-eval-start-link="true" data-eval-type="' . e($evalModalType) . '" data-max-warnings="' . (int) ($sessionQuizObj['max_tab_violations'] ?? 3) . '"'
                                : '';
                            ?>
                            <a id="nextLessonLink" href="<?= e($ctaNextUrl) ?>"<?= $evalDataAttrs ?> class="dls-solid-red-btn inline-flex items-center gap-2 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] px-5 py-2.5 text-[13.5px] font-semibold text-white transition shadow-xs">
                                <?php if ($hasPendingModuleQuiz): ?>
                                <span>Lanjut ke Quiz Modul</span>
                                <span class="material-symbols-outlined text-[18px]">quiz</span>
                                <?php elseif (($isLastCourseMaterial ?? false)): ?>
                                <?php if ($isCompleted): ?>
                                <span>Kembali ke Riwayat</span>
                                <span class="material-symbols-outlined text-[18px]">history</span>
                                <?php else: ?>
                                <span>Kembali ke Detail Course</span>
                                <span class="material-symbols-outlined text-[18px]">arrow_forward</span>
                                <?php endif; ?>
                                <?php elseif (!empty($isNextDifferentModule)): ?>
                                <span>Modul Selanjutnya</span>
                                <span class="material-symbols-outlined text-[18px]">arrow_forward</span>
                                <?php else: ?>
                                <span>Materi Selanjutnya</span>
                                <span class="material-symbols-outlined text-[18px]">arrow_forward</span>
                                <?php endif; ?>
                            </a>
                            <?php endif; ?>
                        </div>
                    </div>
                </div>
            </div>

        </div>
    </main>

    <!-- Sidebar / Bottom Nav Component -->
    <?php
    $hide_right_panel = true;
    $active_tab = $isCompleted ? 'riwayat' : 'course';
    include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php';
    ?>

    <!-- Realtime Server-Backed Reading Timer + Curriculum Drawer Toggle -->
    <script>
        (function() {
            var toggleBtn = document.getElementById('toggleCurriculumBtn');
            var dropdown = document.getElementById('curriculumDropdown');
            var headerWrap = document.getElementById('classroomHeaderWrap');
            var toggleLabel = document.getElementById('toggleCurriculumLabel');

            function setDropdownOpen(isOpen) {
                if (!dropdown || !toggleBtn) return;
                dropdown.setAttribute('data-open', isOpen ? 'true' : 'false');
                toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
                if (toggleLabel) toggleLabel.textContent = isOpen ? 'Tutup Daftar' : 'Daftar Materi';
            }

            if (toggleBtn && dropdown) {
                toggleBtn.addEventListener('click', function(e) {
                    e.stopPropagation();
                    var currentlyOpen = dropdown.getAttribute('data-open') === 'true';
                    setDropdownOpen(!currentlyOpen);
                });

                document.addEventListener('click', function(e) {
                    if (dropdown.getAttribute('data-open') !== 'true') return;
                    if (headerWrap && headerWrap.contains(e.target)) return;
                    setDropdownOpen(false);
                });

                document.addEventListener('keydown', function(e) {
                    if (e.key === 'Escape' && dropdown.getAttribute('data-open') === 'true') {
                        setDropdownOpen(false);
                        toggleBtn.focus();
                    }
                });
            }

            <?php if ($needsTimerGate): ?>
            var requiredSeconds = <?= (int) $requiredSeconds ?>;
            var activeSeconds = <?= (int) $initialReadingSeconds ?>;
            var completedSent = false;
            var csrfToken = <?= json_encode(csrfToken(), JSON_UNESCAPED_UNICODE) ?>;
            var coursePublicId = <?= json_encode((string) $coursePublicId, JSON_UNESCAPED_UNICODE) ?>;
            var materialId = <?= (int) ($material['material_id'] ?? 0) ?>;
            var heartbeatUrl = '?route=/student/learning/heartbeat';

            var submitBtn = document.getElementById('markCompleteBtn');
            var submitIcon = document.getElementById('markCompleteIcon');
            var submitLabel = document.getElementById('markCompleteLabel');
            var isSubmitting = false;
            var isPaused = false;
            var lastTickAt = Date.now();
            var activeHeartbeatCounter = 0;

            function isPageCurrentlyActive() {
                if (document.hidden || document.visibilityState === 'hidden') return false;
                if (typeof document.hasFocus === 'function' && !document.hasFocus()) {
                    // Tetap aktif jika fokus hanya berpindah ke iframe PDF/Video di dalam halaman materi yang sama
                    var activeTag = document.activeElement && document.activeElement.tagName;
                    if (activeTag === 'IFRAME') return true;
                    return false;
                }
                return true;
            }

            function fmt(total) {
                total = Math.max(0, Math.floor(total));
                var m = Math.floor(total / 60);
                var s = total % 60;
                return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
            }

            function currentElapsed() {
                return Math.max(0, Math.floor(activeSeconds));
            }

            function buildHeartbeatPayload(pauseFlag, resumeFlag) {
                var fd = new FormData();
                fd.append('_csrf', csrfToken);
                fd.append('course_id', coursePublicId);
                fd.append('material_id', String(materialId));
                fd.append('pause', pauseFlag ? '1' : '0');
                if (resumeFlag) fd.append('resume', '1');
                return fd;
            }

            function syncHeartbeat(pauseFlag, resumeFlag) {
                if (materialId < 1 || isSubmitting) return;
                if (pauseFlag && navigator.sendBeacon) {
                    navigator.sendBeacon(heartbeatUrl, buildHeartbeatPayload(true, false));
                    return;
                }
                fetch(heartbeatUrl, {
                    method: 'POST',
                    body: buildHeartbeatPayload(Boolean(pauseFlag), Boolean(resumeFlag)),
                    credentials: 'same-origin',
                    keepalive: Boolean(pauseFlag)
                })
                    .then(function(r) { return r.ok ? r.json() : null; })
                    .then(function(data) {
                        if (data && data.course_unpublished && typeof window.dlsHandleCourseUnpublished === 'function') {
                            window.dlsHandleCourseUnpublished(data.title, data.message);
                            return;
                        }
                        if (data && data.ok && typeof data.reading_seconds === 'number') {
                            var serverSecs = data.reading_seconds;
                            if (serverSecs > activeSeconds) {
                                activeSeconds = serverSecs;
                                updateRemainingDisplay();
                            }
                        }
                    })
                    .catch(function() {});
            }

            function unlockCompletionUi() {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.className = 'inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13.5px] font-semibold text-white transition shadow-xs bg-[#DC2626] hover:bg-[#B91C1C] cursor-pointer';
                }
                if (submitIcon) submitIcon.textContent = 'task_alt';
                if (submitLabel) submitLabel.textContent = 'Tandai Selesai';
            }

            function updateRemainingDisplay() {
                var remaining = Math.max(0, requiredSeconds - currentElapsed());
                if (remaining <= 0) {
                    unlockCompletionUi();
                    if (!completedSent) {
                        completedSent = true;
                        syncHeartbeat(false, false);
                    }
                    return false;
                }
                var formatted = fmt(remaining);
                if (submitLabel) {
                    submitLabel.textContent = (isPaused ? 'Dijeda (' : 'Tunggu (') + formatted + ')';
                }
                return true;
            }

            function pauseReadingTimer() {
                if (completedSent || isSubmitting) return;
                if (!isPaused) {
                    isPaused = true;
                    updateRemainingDisplay();
                    syncHeartbeat(true, false);
                }
            }

            function resumeReadingTimer() {
                if (completedSent || isSubmitting) return;
                if (!isPageCurrentlyActive()) return;
                if (isPaused) {
                    isPaused = false;
                    lastTickAt = Date.now();
                    activeHeartbeatCounter = 0;
                    updateRemainingDisplay();
                    syncHeartbeat(false, true);
                }
            }

            isPaused = !isPageCurrentlyActive();
            if (updateRemainingDisplay()) {
                var tickTimer = window.setInterval(function() {
                    if (!isPageCurrentlyActive()) {
                        pauseReadingTimer();
                        return;
                    }
                    if (isPaused) {
                        resumeReadingTimer();
                        return;
                    }
                    var now = Date.now();
                    var step = Math.min(2, Math.max(0, Math.floor((now - lastTickAt) / 1000)));
                    if (step > 0) {
                        activeSeconds += step;
                        lastTickAt = now;
                        activeHeartbeatCounter += step;
                    }
                    if (!updateRemainingDisplay()) {
                        window.clearInterval(tickTimer);
                        return;
                    }
                    if (activeHeartbeatCounter >= 5) {
                        activeHeartbeatCounter = 0;
                        syncHeartbeat(false, false);
                    }
                }, 1000);
            }

            document.addEventListener('visibilitychange', function() {
                if (document.hidden || document.visibilityState === 'hidden') {
                    pauseReadingTimer();
                } else if (isPageCurrentlyActive()) {
                    resumeReadingTimer();
                }
            });

            window.addEventListener('blur', function() {
                // Tunda satu frame agar document.activeElement sempat terbarui jika pengguna klik iframe PDF/Video
                window.setTimeout(function() {
                    if (!isPageCurrentlyActive()) {
                        pauseReadingTimer();
                    }
                }, 0);
            });

            window.addEventListener('focus', function() {
                if (isPageCurrentlyActive()) {
                    resumeReadingTimer();
                }
            });

            window.addEventListener('pagehide', function() {
                pauseReadingTimer();
            });

            window.addEventListener('pageshow', function(e) {
                if (e.persisted) {
                    isPaused = true;
                    lastTickAt = Date.now();
                    if (isPageCurrentlyActive()) {
                        resumeReadingTimer();
                    } else {
                        updateRemainingDisplay();
                    }
                }
            });

            // Jika pengguna klik tautan berpindah halaman di LMS, langsung jeda timer
            document.addEventListener('click', function(e) {
                var anchor = e.target && e.target.closest ? e.target.closest('a[href]') : null;
                if (!anchor) return;
                var href = anchor.getAttribute('href') || '';
                if (!href || href.charAt(0) === '#' || anchor.target === '_blank') return;
                pauseReadingTimer();
            });

            var formEl = document.getElementById('markCompleteForm');
            if (formEl) {
                formEl.addEventListener('submit', function(e) {
                    if (currentElapsed() < requiredSeconds) {
                        e.preventDefault();
                        return;
                    }
                    isSubmitting = true;
                });
            }
            <?php endif; ?>

            document.addEventListener('click', function(e) {
                var link = e.target && e.target.closest ? e.target.closest('a[data-eval-start-link="true"]') : null;
                if (!link) return;
                e.preventDefault();
                var targetUrl = link.getAttribute('href');
                if (!targetUrl) return;
                var evalType = link.getAttribute('data-eval-type') || 'Evaluasi';
                var parsedMax = parseInt(link.getAttribute('data-max-warnings') || '3', 10);
                var maxWarnings = Number.isFinite(parsedMax) && parsedMax >= 0 ? parsedMax : 3;
                var ruleViolationLine = maxWarnings > 0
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
                    }).then(function(result) {
                        if (result.isConfirmed) {
                            if ('Notification' in window && Notification.permission === 'default') {
                                try {
                                    Promise.resolve(Notification.requestPermission()).finally(function() {
                                        window.location.href = targetUrl;
                                    });
                                    return;
                                } catch (_) {}
                            }
                            window.location.href = targetUrl;
                        }
                    });
                } else if (window.confirm('Perhatian: ' + evalType + ' hanya dapat dikerjakan 1 kali (batas peringatan pelanggaran: ' + maxWarnings + 'x). Lanjutkan memulai?')) {
                    window.location.href = targetUrl;
                }
            });

            document.addEventListener('keydown', function(e) {
                var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
                if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) return;
                if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
                if (e.key === 'ArrowLeft') {
                    var prevEl = document.getElementById('prevLessonLink');
                    if (prevEl) prevEl.click();
                } else if (e.key === 'ArrowRight') {
                    var nextEl = document.getElementById('nextLessonLink');
                    if (nextEl) nextEl.click();
                }
            });
        })();
    </script>

    <!-- SweetAlert2 & DLS Helpers (loaded with defer for optimal performance) -->
    <script>
        (function() {
            function onDlsReady(fn) {
                if (window.DLS) fn(window.DLS);
                else window.addEventListener('DLSReady', function() { fn(window.DLS); }, { once: true });
            }
            <?php if (!empty($completionError)): ?>
            onDlsReady(function(DLS) {
                DLS.error('Gagal Menyimpan Progres', <?= json_encode((string) $completionError, JSON_UNESCAPED_UNICODE) ?>);
            });
            <?php elseif (($_GET['completed'] ?? '') === '1'): ?>
            onDlsReady(function(DLS) {
                DLS.success('Materi Selesai!', 'Materi berhasil ditandai selesai. Silakan lanjutkan ke materi berikutnya.');
                try {
                    var url = new URL(window.location.href);
                    url.searchParams.delete('completed');
                    window.history.replaceState({}, '', url.toString());
                } catch (_) {}
            });
            <?php endif; ?>

            document.addEventListener('click', function(e) {
                var link = e.target && e.target.closest ? e.target.closest('a[data-eval-start-link="true"]') : null;
                if (!link) return;
                e.preventDefault();
                var targetUrl = link.getAttribute('href');
                if (!targetUrl) return;
                var evalType = link.getAttribute('data-eval-type') || 'Evaluasi';
                var parsedMax = parseInt(link.getAttribute('data-max-warnings') || '3', 10);
                var maxWarnings = Number.isFinite(parsedMax) && parsedMax >= 0 ? parsedMax : 3;
                var ruleViolationLine = maxWarnings > 0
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
                    }).then(function(result) {
                        if (result.isConfirmed) {
                            if ('Notification' in window && Notification.permission === 'default') {
                                try {
                                    Promise.resolve(Notification.requestPermission()).finally(function() {
                                        window.location.href = targetUrl;
                                    });
                                    return;
                                } catch (_) {}
                            }
                            window.location.href = targetUrl;
                        }
                    });
                } else if (window.confirm('Perhatian: ' + evalType + ' hanya dapat dikerjakan 1 kali (batas peringatan pelanggaran: ' + maxWarnings + 'x). Lanjutkan memulai?')) {
                    window.location.href = targetUrl;
                }
            });

            document.addEventListener('keydown', function(e) {
                var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
                if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) return;
                if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
                if (e.key === 'ArrowLeft') {
                    var prevEl = document.getElementById('prevLessonLink');
                    if (prevEl) prevEl.click();
                } else if (e.key === 'ArrowRight') {
                    var nextEl = document.getElementById('nextLessonLink');
                    if (nextEl) nextEl.click();
                }
            });
        })();
    </script>
    <script src="assets/js/DX_LMS_M_SweetAlert2.min.js" defer></script>
    <script src="assets/js/DX_LMS_M_Helpers.js" defer></script>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Course_Live_Guard.php'; ?>

</body>

</html>
