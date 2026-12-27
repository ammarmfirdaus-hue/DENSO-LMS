<?php
/** Menerima parameter data dari sistem pengontrol (Controller) untuk rendering visual.
 * @var mixed $material
 * @var mixed $course
 * @var mixed $qParams
 * @var string $base_path
 * @var mixed $stats
 * @var int $sessionNumber
 * @var mixed $session
 * @var ?string $completionError
 * @var bool $isFirstCourseMaterial
 * @var int $materialIndex
 * @var string $prevUrl
 * @var bool $materialIsCompleted
 * @var bool $isLastCourseMaterial
 * @var string $nextUrl
 */
$contentBlocks = is_array($material['content_blocks'] ?? null) ? $material['content_blocks'] : [];
$materialUrl = trim((string) ($material['file_url'] ?? ''));
if ($materialUrl === '') {
    $materialUrl = trim((string) ($material['file_path'] ?? ''));
}
if ($materialUrl === '') {
    $materialUrl = trim((string) ($material['url'] ?? ''));
}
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
    && !str_contains($materialUrl, '\\');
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

$renderLockedVideoPlayer = static function (string $url, string $title, bool $isEmbed, string $ext = ''): string {
    if ($url === '') {
        return '';
    }
    if ($isEmbed) {
        $parts = parse_url($url);
        $host = strtolower((string) ($parts['host'] ?? ''));
        $embedSrc = $url;
        $isYouTube = str_contains($host, 'youtube') || str_contains($host, 'youtu.be');
        if ($isYouTube) {
            parse_str((string) ($parts['query'] ?? ''), $qParams);
            $qParams['controls'] = '0';
            $qParams['disablekb'] = '1';
            $qParams['rel'] = '0';
            $qParams['modestbranding'] = '1';
            $qParams['iv_load_policy'] = '3';
            $qParams['playsinline'] = '1';
            $qParams['enablejsapi'] = '1';
            $scheme = $parts['scheme'] ?? 'https';
            $port = isset($parts['port']) ? ':' . $parts['port'] : '';
            $path = $parts['path'] ?? '';
            $embedSrc = "{$scheme}://{$host}{$port}{$path}?" . http_build_query($qParams);
        } elseif (str_contains($host, 'vimeo')) {
            parse_str((string) ($parts['query'] ?? ''), $qParams);
            $qParams['controls'] = '0';
            $qParams['keyboard'] = '0';
            $qParams['api'] = '1';
            $scheme = $parts['scheme'] ?? 'https';
            $path = $parts['path'] ?? '';
            $embedSrc = "{$scheme}://{$host}{$path}?" . http_build_query($qParams);
        }
        ob_start();
        ?>
        <div class="dls-locked-embed-wrap relative w-full aspect-video bg-slate-950 overflow-hidden select-none group" data-dls-locked-embed="1" data-playing="0">
            <div class="dls-video-stage relative w-full h-full overflow-hidden">
                <iframe src="<?= e($embedSrc) ?>" title="<?= e($title) ?>" class="pointer-events-none" style="position:absolute;inset:-64px 0;width:100%;height:calc(100% + 128px);border:0;" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" loading="lazy"></iframe>
                <button type="button" data-dls-embed-toggle aria-label="Putar / Jeda Video" class="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/95 transition cursor-pointer border-0">
                    <span data-dls-embed-icon-wrap class="inline-flex size-14 sm:size-16 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg transition-transform hover:scale-105">
                        <span class="material-symbols-outlined text-[32px] sm:text-[36px]" data-dls-embed-icon>play_arrow</span>
                    </span>
                </button>
            </div>
            <button type="button" data-dls-video-fs aria-label="Perbesar Layar" title="Perbesar Layar" class="absolute bottom-2.5 right-2.5 sm:bottom-3.5 sm:right-3.5 z-20 inline-flex items-center gap-1.5 rounded-full bg-white/95 hover:bg-white text-slate-900 px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11.5px] sm:text-xs font-bold shadow-lg border border-slate-200/90 transition cursor-pointer">
                <span class="material-symbols-outlined text-[18px] sm:text-[20px]" data-dls-video-fs-icon>fullscreen</span>
                <span data-dls-video-fs-label>Perbesar</span>
            </button>
            <button type="button" data-dls-video-restart aria-label="Mulai Ulang Video" title="Mulai Ulang Video" class="absolute top-2.5 right-[52px] z-20 inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-red-600 shadow-md transition hover:bg-white cursor-pointer">
                <span class="material-symbols-outlined text-[18px]" aria-hidden="true">replay</span>
            </button>
        </div>
        <?php
        return (string) ob_get_clean();
    }

    $mimeSuffix = $ext !== '' ? ' type="video/' . e($ext === 'ogv' ? 'ogg' : $ext) . '"' : '';
    ob_start();
    ?>
    <div class="dls-locked-video-wrap relative w-full aspect-video bg-slate-950 overflow-hidden select-none group" data-dls-locked-video="1">
        <div class="dls-video-stage relative w-full h-full overflow-hidden">
            <video class="w-full h-full object-contain cursor-pointer" playsinline preload="metadata" controlsList="nodownload noplaybackrate noremoteplayback" disablePictureInPicture oncontextmenu="return false;">
                <source src="<?= e($url) ?>"<?= $mimeSuffix ?>>
                Browser Anda tidak mendukung pemutar video.
            </video>
            <button type="button" data-dls-video-center-play aria-label="Putar Video" class="absolute inset-0 z-10 flex items-center justify-center bg-black/35 transition cursor-pointer border-0">
                <span class="inline-flex size-14 sm:size-16 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg transition-transform hover:scale-105">
                    <span class="material-symbols-outlined text-[32px] sm:text-[36px]">play_arrow</span>
                </span>
            </button>
        </div>
        <button type="button" data-dls-video-toggle aria-label="Putar / Jeda" class="absolute bottom-2.5 left-2.5 sm:bottom-3.5 sm:left-3.5 z-20 inline-flex items-center gap-1.5 rounded-full bg-white/95 hover:bg-white text-slate-900 px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11.5px] sm:text-xs font-bold shadow-lg border border-slate-200/90 transition cursor-pointer">
            <span class="material-symbols-outlined text-[18px] sm:text-[20px]" data-dls-video-toggle-icon>play_arrow</span>
            <span data-dls-video-toggle-label>Putar</span>
        </button>
        <button type="button" data-dls-video-fs aria-label="Perbesar Layar" title="Perbesar Layar" class="absolute bottom-2.5 right-2.5 sm:bottom-3.5 sm:right-3.5 z-20 inline-flex items-center gap-1.5 rounded-full bg-white/95 hover:bg-white text-slate-900 px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11.5px] sm:text-xs font-bold shadow-lg border border-slate-200/90 transition cursor-pointer">
            <span class="material-symbols-outlined text-[18px] sm:text-[20px]" data-dls-video-fs-icon>fullscreen</span>
            <span data-dls-video-fs-label>Perbesar</span>
        </button>
        <button type="button" data-dls-video-restart aria-label="Mulai Ulang Video" title="Mulai Ulang Video" class="absolute top-2.5 right-[52px] z-20 inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-red-600 shadow-md transition hover:bg-white cursor-pointer">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">replay</span>
        </button>
    </div>
    <?php
    return (string) ob_get_clean();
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
    $learningCssUrl = ($base_path ?? '') . 'assets/css/pages/DX_LMS_T_Student_Learning.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/pages/DX_LMS_T_Student_Learning.css');
    ?>
    <link rel="stylesheet" href="<?= htmlspecialchars($learningCssUrl, ENT_QUOTES, 'UTF-8') ?>">
</head>

<body class="dls-app-shell dls-learning-focus bg-[#f8f7f5] dark:bg-[#121212] text-[#25292e] dark:text-[#ededed] antialiased min-h-screen flex flex-col pt-safe">
    <!-- TopAppBar Shared Component -->
    <?php
    $header_title = (string) $material['title'];
    $show_back = true;
    $coursePublicId = $course['public_id'] ?? publicCourseId($course['id'] ?? '');
// Header arrow and breadcrumb always return to the course detail page.
    $back_url = '?route=/student/course/detail&id=' . urlencode($coursePublicId);
    $notif_count = isset($stats['unread_notifs']) ? $stats['unread_notifs'] : 0;
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php';
    ?>

    <!-- Top Edge Course Progress Bar (paling atas layar) -->
    <div id="learningProgressBar" class="dls-learning-progress-track fixed top-0 left-0 right-0 w-full bg-slate-200/80 dark:bg-slate-800 h-1 transition-all duration-300" style="z-index: 9999;">
        <div class="bg-[#d71920] h-full rounded-r-full transition-all duration-500 ease-out shadow-[0_0_8px_rgba(220,38,38,0.45)]" style="width: <?= $courseProgressPct ?>%;"></div>
    </div>

    <!-- Main Classroom Area -->
    <main id="learningScrollMain" class="dls-main flex-1 w-full bg-[#f8f7f5] dark:bg-[#121212] relative flex flex-col transition-all duration-300 pt-[66px] pb-8">
        <div id="learningShellInner" class="learning-shell-inner w-full max-w-[1440px] mx-auto px-0 lg:px-4 flex-1 flex flex-col gap-5 pb-8">

            <!-- Standard 2-Column LMS Classroom Layout (Left Stage + Right Sticky Syllabus Sidebar on Desktop) -->
            <div id="classroomGrid" class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5 lg:gap-6 items-start mt-2 sm:mt-4">

                <!-- LEFT / CENTER: Primary Lesson Header, Viewer & Action Bar -->
                <div class="min-w-0 flex flex-col gap-4 sm:gap-5">

                    <!-- Classroom Sub-Header (Shows Drawer Toggle on Mobile only) -->
                    <div id="classroomHeaderWrap">
                        <div id="classroomStickyHeader" class="w-full flex items-center justify-between gap-2.5 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] px-3.5 py-2.5 sm:px-4 sm:py-3">
                            <div class="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
                                <span class="material-symbols-outlined text-[19px] text-[#d71920] dark:text-[#ff5f63] shrink-0" aria-hidden="true">layers</span>
                                <div class="min-w-0 flex-1">
                                    <p class="text-[11px] font-semibold uppercase tracking-wider text-[#666d75] dark:text-[#8f8f8f] truncate">
                                        Sesi <?= (int) ($sessionNumber ?? 1) ?><?= !empty($course['title']) ? ' &middot; ' . e((string) $course['title']) : '' ?>
                                    </p>
                                    <p class="text-[13.5px] font-bold text-[#25292e] dark:text-[#ededed] truncate">
                                        <?= e((string) ($session['title'] ?? 'Sesi')) ?>
                                    </p>
                                </div>
                            </div>

                            <div class="flex items-center gap-2 shrink-0">
                                <button type="button"
                                        id="toggleCurriculumBtn"
                                        data-dls-action-ignore="true"
                                        aria-expanded="false"
                                        aria-controls="curriculumDropdown"
                                        class="inline-flex items-center gap-1.5 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#242424] px-3 py-1.5 text-[12px] font-semibold text-[#25292e] dark:text-[#ededed] hover:border-[#d71920] hover:text-[#d71920] transition cursor-pointer whitespace-nowrap">
                                    <span class="material-symbols-outlined text-[16px]" id="toggleCurriculumIcon">menu_book</span>
                                    <span id="toggleCurriculumLabel">Daftar Materi</span>
                                    <span class="material-symbols-outlined text-[16px] transition-transform duration-150" id="toggleCurriculumChevron">expand_more</span>
                                </button>
                            </div>
                        </div>

                        <!-- Backdrop for mobile drawer -->
                        <div id="curriculumBackdrop" data-open="false" aria-hidden="true"></div>
                    </div>

                    <?php if (!empty($completionError)) : ?>
                    <div role="alert" class="flex items-start gap-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-[13.5px] font-medium text-red-800 dark:text-red-200">
                        <span class="material-symbols-outlined text-[20px] text-red-600 shrink-0">error</span>
                        <span><?= e($completionError) ?></span>
                    </div>
                    <?php endif; ?>
                    <!-- Content Viewer Surface -->
                    <?php include APP_ROOT . '/Views/Student/Learning/partials/DX_LMS_T_Learning_Content.php'; ?>

                    <!-- Bottom Action Bar (Prev / Timer Status / Complete or Next) -->
                    <div class="sticky bottom-3 mt-1 z-20 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white/95 dark:bg-[#1a1a1a]/95 backdrop-blur-md px-3 py-2.5 sm:px-4 sm:py-3 shadow-sm">
                        <div class="flex items-center justify-between gap-2.5">
                            <?php if (($isFirstCourseMaterial ?? ($materialIndex === 0)) && !$isCompleted) : ?>
                            <a href="<?= e($prevUrl) ?>" class="inline-flex items-center gap-2 rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] px-4 py-2 text-[13px] font-semibold text-[#8f8f8f] opacity-50 pointer-events-none" aria-disabled="true" tabindex="-1">
                                <span class="material-symbols-outlined text-[18px]">arrow_back</span>
                                <span class="hidden sm:inline">Sebelumnya</span>
                            </a>
                            <?php else : ?>
                            <a id="prevLessonLink" href="<?= e($prevUrl) ?>" class="inline-flex items-center gap-2 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#242424] px-4 py-2 text-[13px] font-semibold text-[#25292e] dark:text-[#ededed] hover:bg-[#f8f7f5] dark:hover:bg-[#2e2e2e] transition">
                                <span class="material-symbols-outlined text-[18px]">arrow_back</span>
                                <?php if (($isFirstCourseMaterial ?? ($materialIndex === 0)) && $isCompleted) : ?>
                                <span class="hidden sm:inline">Kembali ke Riwayat</span>
                                <span class="sm:hidden">Riwayat</span>
                                <?php else : ?>
                                <span class="hidden sm:inline">Sebelumnya</span>
                                <?php endif; ?>
                            </a>
                            <?php endif; ?>

                            <?php if (!empty($isLiveCourse) && !$materialIsCompleted && !$isCompleted) : ?>
                            <form id="markCompleteForm" method="post" action="?route=/student/learning&amp;id=<?= rawurlencode((string) $coursePublicId) ?>&amp;session_id=<?= rawurlencode((string) $session['id']) ?>&amp;material_index=<?= (int) $materialIndex ?>">
                                <input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>">
                                <button
                                    id="markCompleteBtn"
                                    type="submit"
                                    <?= !$timerAlreadySatisfied ? 'disabled' : '' ?>
                                    class="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13.5px] font-semibold transition shadow-xs <?= $timerAlreadySatisfied ? 'bg-[#d71920] hover:bg-[#b9141b] text-white cursor-pointer' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-not-allowed' ?>"
                                >
                                    <span class="material-symbols-outlined text-[18px]" id="markCompleteIcon"><?= $timerAlreadySatisfied ? 'task_alt' : 'lock_clock' ?></span>
                                    <span id="markCompleteLabel"><?= $timerAlreadySatisfied ? 'Tandai Selesai' : 'Tunggu (' . $formatSeconds($initialRemainingSeconds) . ')' ?></span>
                                </button>
                            </form>
                            <?php else : ?>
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
                            <a id="nextLessonLink" href="<?= e($ctaNextUrl) ?>"<?= $evalDataAttrs ?> class="dls-solid-red-btn inline-flex items-center gap-2 rounded-full bg-[#d71920] hover:bg-[#b9141b] px-5 py-2.5 text-[13.5px] font-semibold text-white transition shadow-xs">
                                <?php if ($hasPendingModuleQuiz) : ?>
                                <span>Lanjut ke Quiz Modul</span>
                                <span class="material-symbols-outlined text-[18px]">quiz</span>
                                <?php elseif (($isLastCourseMaterial ?? false)) : ?>
                                    <?php if ($isCompleted) : ?>
                                <span>Kembali ke Riwayat</span>
                                <span class="material-symbols-outlined text-[18px]">history</span>
                                    <?php else : ?>
                                <span>Kembali ke Detail Course</span>
                                <span class="material-symbols-outlined text-[18px]">arrow_forward</span>
                                    <?php endif; ?>
                                <?php elseif (!empty($isNextDifferentModule)) : ?>
                                <span>Modul Selanjutnya</span>
                                <span class="material-symbols-outlined text-[18px]">arrow_forward</span>
                                <?php else : ?>
                                <span>Materi Selanjutnya</span>
                                <span class="material-symbols-outlined text-[18px]">arrow_forward</span>
                                <?php endif; ?>
                            </a>
                            <?php endif; ?>
                        </div>
                    </div>
                </div>

                <!-- RIGHT: Persistent Sticky Syllabus Sidebar (Desktop) / Bottom Sheet (Mobile) -->
                <div id="classroomSidebarSlot" class="min-w-0 lg:sticky lg:top-[84px] lg:self-start">
                    <?php include APP_ROOT . '/Views/Student/Learning/partials/DX_LMS_T_Learning_Syllabus.php'; ?>
                </div>
            </div>

        </div>
    </main>

    <!-- Sidebar / Bottom Nav Component -->
    <?php
    $hide_right_panel = true;
    $hide_footer = true;
    $active_tab = $isCompleted ? 'riwayat' : 'course';
    include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php';
    ?>

    <?php
    $learningPayload = [
    'needsTimerGate' => (bool) $needsTimerGate,
    'requiredSeconds' => (int) $requiredSeconds,
    'initialReadingSeconds' => (int) $initialReadingSeconds,
    'csrfToken' => csrfToken(),
    'coursePublicId' => (string) $coursePublicId,
    'materialId' => (int) ($material['material_id'] ?? 0),
    'completionError' => !empty($completionError) ? (string) $completionError : '',
    'completedToast' => empty($completionError) && (($_GET['completed'] ?? '') === '1'),
    ];
    $learningJsUrl = ($base_path ?? '') . 'assets/js/pages/DX_LMS_T_Student_Learning.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_T_Student_Learning.js');
    $learningVideoJsUrl = ($base_path ?? '') . 'assets/js/pages/DX_LMS_T_Learning_Video.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_T_Learning_Video.js');
    ?>
    <script type="application/json" id="dlsLearningConfig"><?= json_encode($learningPayload, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>
    <script src="assets/js/DX_LMS_M_SweetAlert2.min.js" defer></script>
    <script src="assets/js/DX_LMS_M_Helpers.js" defer></script>
    <script src="<?= htmlspecialchars($learningJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <script src="<?= htmlspecialchars($learningVideoJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Course_Live_Guard.php'; ?>

</body>

</html>
