<?php

/**
 * Student classroom learning view: video/PDF/article content stage, reading timer, and syllabus sidebar.
 */

// Formats countdown seconds as MM:SS.
function dlsLearningFormatSeconds(int $seconds): string
{
    $seconds = max(0, $seconds);
    return sprintf('%02d:%02d', intdiv($seconds, 60), $seconds % 60);
}

// Normalizes and validates a raw candidate URL into http/https or safe local path.
function dlsSanitizeLearningAssetUrl(string $rawUrl): array
{
    if (str_starts_with($rawUrl, 'public/')) {
        $rawUrl = substr($rawUrl, strlen('public/'));
    }
    if (preg_match('~^(assets|uploads|storage)/~i', $rawUrl)) {
        $rawUrl = '/' . $rawUrl;
    }
    $parsedUrl = $rawUrl !== '' ? parse_url($rawUrl) : false;
    $urlScheme = is_array($parsedUrl) ? strtolower($parsedUrl['scheme'] ?? '') : '';
    $isHttp = in_array($urlScheme, ['http', 'https'], true) && filter_var($rawUrl, FILTER_VALIDATE_URL);
    $isLocal = str_starts_with($rawUrl, '/') && !str_starts_with($rawUrl, '//') && !str_contains($rawUrl, '..') && !str_contains($rawUrl, '\\');
    if (!$isHttp && !$isLocal) {
        return ['', false, ''];
    }
    return [$rawUrl, $parsedUrl, $urlScheme];
}

// Resolves the sanitized media URL, extension, type, and trusted-embed flag for a material.
function dlsResolveLearningMaterialMedia(array $material): array
{
    $contentBlocks = is_array($material['content_blocks'] ?? null) ? $material['content_blocks'] : [];
    $declaredMaterialType = strtolower((string) ($material['type'] ?? 'text'));
    $materialFilename = (string) ($material['filename'] ?? '');
    $rawUrl = dlsPickLearningMaterialRawUrl($material, $contentBlocks, $declaredMaterialType, $materialFilename);
    [$materialUrl, $parsedUrl, $urlScheme] = dlsSanitizeLearningAssetUrl($rawUrl);

    $materialPath = '';
    if ($materialUrl !== '') {
        $parsedPath = parse_url($materialUrl, PHP_URL_PATH);
        $materialPath = is_string($parsedPath) ? $parsedPath : '';
    }
    $extTarget = $materialFilename !== '' ? $materialFilename : $materialPath;
    $ext = $materialUrl !== '' ? strtolower(pathinfo($extTarget, PATHINFO_EXTENSION)) : '';
    $extensionTypes = [
        'pdf' => 'pdf', 'png' => 'image', 'jpg' => 'image', 'jpeg' => 'image', 'gif' => 'image', 'webp' => 'image', 'svg' => 'image',
        'mp4' => 'video', 'webm' => 'video', 'ogv' => 'video', 'mov' => 'video', 'mp3' => 'audio', 'wav' => 'audio', 'ogg' => 'audio', 'm4a' => 'audio',
        'doc' => 'office', 'docx' => 'office', 'ppt' => 'office', 'pptx' => 'office', 'xls' => 'office', 'xlsx' => 'office', 'odt' => 'office', 'ods' => 'office', 'odp' => 'office',
    ];
    $materialType = $extensionTypes[$ext] ?? $declaredMaterialType;
    $videoHost = is_array($parsedUrl) ? strtolower((string) ($parsedUrl['host'] ?? '')) : '';
    $trustedVideoHosts = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com', 'youtu.be', 'www.youtu.be', 'vimeo.com', 'www.vimeo.com', 'player.vimeo.com'];
    $isVideoEmbed = $materialType === 'video' && in_array($videoHost, $trustedVideoHosts, true) && $urlScheme === 'https';

    return [
        'contentBlocks' => $contentBlocks,
        'materialUrl' => $materialUrl,
        'materialFilename' => $materialFilename,
        'materialExtension' => $ext,
        'materialType' => $materialType,
        'trustedVideoHosts' => $trustedVideoHosts,
        'isVideoEmbed' => $isVideoEmbed,
    ];
}

// Checks if a content block matches the active media fallback rules and returns its candidate URL.
function dlsMatchContentBlockUrl(array $block, string $declaredType, string &$materialFilename): string
{
    $blockType = strtolower((string) ($block['type'] ?? ''));
    $isRelevant = $blockType === 'file_attachment'
        || ($declaredType === 'video' && $blockType === 'video_embed')
        || ($declaredType === 'image' && $blockType === 'image');
    if (!$isRelevant) {
        return '';
    }
    $materialFilename = $materialFilename ?: (string) ($block['filename'] ?? '');
    return trim((string) ($block['file_url'] ?? $block['file_path'] ?? $block['url'] ?? ''));
}

// Extracts the first candidate file/embed URL from top-level fields or content blocks.
function dlsPickLearningMaterialRawUrl(array $material, array $contentBlocks, string $declaredType, string &$materialFilename): string
{
    foreach (['file_url', 'file_path', 'url'] as $field) {
        $val = trim((string) ($material[$field] ?? ''));
        if ($val !== '') {
            return $val;
        }
    }
    foreach ($contentBlocks as $block) {
        if (!is_array($block)) {
            continue;
        }
        $candidate = dlsMatchContentBlockUrl($block, $declaredType, $materialFilename);
        if ($candidate !== '') {
            return $candidate;
        }
    }
    return '';
}

// Renders the locked embed or native HTML5 video player without download controls.
function dlsRenderLearningLockedVideoPlayer(string $url, string $title, bool $isEmbed, string $ext = ''): string
{
    if ($url === '') {
        return '';
    }
    $fsBtnCls = 'absolute bottom-2.5 right-2.5 sm:bottom-3.5 sm:right-3.5 z-20 inline-flex items-center gap-1.5 rounded-full bg-white/95 hover:bg-white text-slate-900 px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11.5px] sm:text-xs font-bold shadow-lg border border-slate-200/90 transition cursor-pointer';
    $restartBtnCls = 'absolute top-2.5 right-[52px] z-20 inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-red-600 shadow-md transition hover:bg-white cursor-pointer';
    if ($isEmbed) {
        $embedSrc = dlsBuildLockedEmbedVideoSrc($url);
        ob_start();
        ?>
        <div class="dls-locked-embed-wrap relative w-full aspect-video bg-slate-950 overflow-hidden select-none group" data-dls-locked-embed="1" data-playing="0">
            <div class="dls-video-stage relative w-full h-full overflow-hidden">
                <iframe src="<?= e($embedSrc) ?>" title="<?= e($title) ?>" class="pointer-events-none" style="position:absolute;inset:-64px 0;width:100%;height:calc(100% + 128px);border:0;" allow="accelerometer; autoplay; encrypted-media; picture-in-picture" loading="lazy"></iframe>
                <button type="button" data-dls-embed-toggle aria-label="Putar / Jeda Video" class="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/95 transition cursor-pointer border-0">
                    <span data-dls-embed-icon-wrap class="inline-flex size-14 sm:size-16 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg transition-transform hover:scale-105"><span class="material-symbols-outlined text-[32px] sm:text-[36px]" data-dls-embed-icon>play_arrow</span></span>
                </button>
            </div>
            <button type="button" data-dls-video-fs aria-label="Perbesar Layar" title="Perbesar Layar" class="<?= $fsBtnCls ?>"><span class="material-symbols-outlined text-[18px] sm:text-[20px]" data-dls-video-fs-icon>fullscreen</span><span data-dls-video-fs-label>Perbesar</span></button>
            <button type="button" data-dls-video-restart aria-label="Mulai Ulang Video" title="Mulai Ulang Video" class="<?= $restartBtnCls ?>"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">replay</span></button>
        </div>
        <?php
        return (string) ob_get_clean();
    }
    $fallbackUrlSuffix = $ext === 'ogv' ? 'ogg' : $ext;
    $mimeSuffix = $ext !== '' ? ' type="video/' . e($fallbackUrlSuffix) . '"' : '';
    ob_start();
    ?>
    <div class="dls-locked-video-wrap relative w-full aspect-video bg-slate-950 overflow-hidden select-none group" data-dls-locked-video="1">
        <div class="dls-video-stage relative w-full h-full overflow-hidden">
            <video class="w-full h-full object-contain cursor-pointer" playsinline preload="metadata" controlsList="nodownload noplaybackrate noremoteplayback" disablePictureInPicture oncontextmenu="return false;"><source src="<?= e($url) ?>"<?= $mimeSuffix ?>>Browser Anda tidak mendukung pemutar video.</video>
            <button type="button" data-dls-video-center-play aria-label="Putar Video" class="absolute inset-0 z-10 flex items-center justify-center bg-black/35 transition cursor-pointer border-0"><span class="inline-flex size-14 sm:size-16 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg transition-transform hover:scale-105"><span class="material-symbols-outlined text-[32px] sm:text-[36px]">play_arrow</span></span></button>
        </div>
        <button type="button" data-dls-video-toggle aria-label="Putar / Jeda" class="absolute bottom-2.5 left-2.5 sm:bottom-3.5 sm:left-3.5 z-20 inline-flex items-center gap-1.5 rounded-full bg-white/95 hover:bg-white text-slate-900 px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11.5px] sm:text-xs font-bold shadow-lg border border-slate-200/90 transition cursor-pointer">
            <span class="material-symbols-outlined text-[18px] sm:text-[20px]" data-dls-video-toggle-icon>play_arrow</span>
            <span data-dls-video-toggle-label>Putar</span>
        </button>
        <button type="button" data-dls-video-fs aria-label="Perbesar Layar" title="Perbesar Layar" class="<?= $fsBtnCls ?>"><span class="material-symbols-outlined text-[18px] sm:text-[20px]" data-dls-video-fs-icon>fullscreen</span><span data-dls-video-fs-label>Perbesar</span></button>
        <button type="button" data-dls-video-restart aria-label="Mulai Ulang Video" title="Mulai Ulang Video" class="<?= $restartBtnCls ?>"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">replay</span></button>
    </div>
    <?php
    return (string) ob_get_clean();
}

// Rewrites YouTube/Vimeo query parameters to lock player controls and keyboard shortcuts.
function dlsBuildLockedEmbedVideoSrc(string $url): string
{
    $parts = parse_url($url);
    $host = strtolower((string) ($parts['host'] ?? ''));
    $scheme = $parts['scheme'] ?? 'https';
    $port = isset($parts['port']) ? ':' . $parts['port'] : '';
    $path = $parts['path'] ?? '';
    parse_str((string) ($parts['query'] ?? ''), $qParams);
    if (str_contains($host, 'youtube') || str_contains($host, 'youtu.be')) {
        $qParams = array_merge($qParams, ['controls' => '0', 'disablekb' => '1', 'rel' => '0', 'modestbranding' => '1', 'iv_load_policy' => '3', 'playsinline' => '1', 'enablejsapi' => '1']);
        return "{$scheme}://{$host}{$port}{$path}?" . http_build_query($qParams);
    }
    if (str_contains($host, 'vimeo')) {
        $qParams = array_merge($qParams, ['controls' => '0', 'keyboard' => '0', 'api' => '1']);
        return "{$scheme}://{$host}{$path}?" . http_build_query($qParams);
    }
    return $url;
}

// Counts total and completed materials and modules across course sessions.
function dlsCountSessionProgressTotals(array $courseSessions): array
{
    $completedModules = 0;
    $totalModules = 0;
    $completedMaterials = 0;
    $totalMaterials = 0;
    foreach ($courseSessions as $outlineSession) {
        $sessionMats = is_array($outlineSession['materials'] ?? null) ? $outlineSession['materials'] : [];
        $sessionDoneCount = count(array_filter($sessionMats, static fn ($m): bool => ($m['status'] ?? '') === 'selesai'));
        $totalMaterials += count($sessionMats);
        $completedMaterials += $sessionDoneCount;
        if (!empty($sessionMats)) {
            $totalModules++;
            if ($sessionDoneCount === count($sessionMats)) {
                $completedModules++;
            }
        }
    }
    return [$completedModules, $totalModules, $completedMaterials, $totalMaterials];
}

// Computes overall module/material progress and badge styling metadata for the learning view.
function dlsComputeLearningProgressSummary(array $course, string $materialType, bool $isLiveCourse): array
{
    $courseSessions = is_array($course['sessions'] ?? null) ? $course['sessions'] : [];
    [$completedModules, $totalModules, $completedMaterials, $totalMaterials] = dlsCountSessionProgressTotals($courseSessions);
    $fallbackPct = $totalModules > 0 ? (int) floor(($completedModules / $totalModules) * 100) : 0;
    $progressPct = $isLiveCourse ? max(0, min(100, (int) ($course['progress'] ?? 0))) : $fallbackPct;

    $typeMetaMap = [
        'video' => ['icon' => 'smart_display', 'label' => 'Video Pembelajaran', 'chip' => 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900/60'],
        'pdf' => ['icon' => 'picture_as_pdf', 'label' => 'Dokumen PDF', 'chip' => 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900/60'],
        'image' => ['icon' => 'image', 'label' => 'Infografis / Gambar', 'chip' => 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-900/60'],
        'audio' => ['icon' => 'headphones', 'label' => 'Audio Pembelajaran', 'chip' => 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900/60'],
        'office' => ['icon' => 'description', 'label' => 'Dokumen / Presentasi', 'chip' => 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900/60'],
        'link' => ['icon' => 'link', 'label' => 'Tautan Eksternal', 'chip' => 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900/60'],
        'text' => ['icon' => 'article', 'label' => 'Materi Bacaan', 'chip' => 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/60'],
    ];

    return [
        'courseSessions' => $courseSessions,
        'completedMaterialsCount' => $completedMaterials,
        'totalMaterialsCount' => $totalMaterials,
        'courseProgressPct' => $progressPct,
        'activeTypeMeta' => $typeMetaMap[$materialType] ?? $typeMetaMap['text'],
    ];
}

// Resolves the target URL, label, icon, and ExamBro data attributes for the next learning action.
function dlsResolveLearningNextCta(array $bar): array
{
    $session = $bar['session'];
    $coursePublicId = $bar['coursePublicId'];
    $isLast = $bar['isLast'];
    $isCompleted = $bar['isCompleted'];
    $isNextDiffMod = $bar['isNextDiffMod'];
    $sessionQuizObj = is_array($session['session_quiz'] ?? null) ? $session['session_quiz'] : null;

    $hasModuleQuiz = $bar['isLive'] && ($isLast || $isNextDiffMod) && $sessionQuizObj
        && (int) ($sessionQuizObj['question_count'] ?? 0) > 0
        && ($sessionQuizObj['status'] ?? '') !== 'selesai'
        && (int) ($sessionQuizObj['quiz_id'] ?? 0) > 0;

    if ($hasModuleQuiz) {
        $evalType = (($session['session_category'] ?? '') === 'pretest') ? 'Pretest' : 'Quiz Modul';
        $maxWarn = (int) ($sessionQuizObj['max_tab_violations'] ?? 3);
        return [
            '?route=/student/quiz&id=' . rawurlencode($coursePublicId) . '&type=quiz&quiz_id=' . (int) $sessionQuizObj['quiz_id'],
            ' data-eval-start-link="true" data-eval-type="' . e($evalType) . '" data-max-warnings="' . $maxWarn . '"',
            'Lanjut ke Quiz Modul',
            'quiz',
        ];
    }
    if ($isLast) {
        return [
            $bar['nextUrl'],
            '',
            $isCompleted ? 'Kembali ke Riwayat' : 'Kembali ke Detail Course',
            $isCompleted ? 'history' : 'arrow_forward',
        ];
    }
    return [$bar['nextUrl'], '', $isNextDiffMod ? 'Modul Selanjutnya' : 'Materi Selanjutnya', 'arrow_forward'];
}

// Renders the "Previous lesson / Back to history" anchor in the learning action bar.
function dlsRenderLearningPrevLink(bool $isFirst, bool $isCompleted, string $prevUrl): void
{
    if ($isFirst && !$isCompleted) : ?>
            <a href="<?= e($prevUrl) ?>" class="inline-flex items-center gap-2 rounded-lg border border-[#e2dfda] dark:border-[#2e2e2e] px-4 py-2 text-[13px] font-semibold text-[#8f8f8f] opacity-50 pointer-events-none" aria-disabled="true" tabindex="-1"><span class="material-symbols-outlined text-[18px]">arrow_back</span><span class="hidden sm:inline">Sebelumnya</span></a>
        <?php
        return;
    endif;
    ?>
            <a id="prevLessonLink" href="<?= e($prevUrl) ?>" class="inline-flex items-center gap-2 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#242424] px-4 py-2 text-[13px] font-semibold text-[#25292e] dark:text-[#ededed] hover:bg-[#f8f7f5] dark:hover:bg-[#2e2e2e] transition">
                <span class="material-symbols-outlined text-[18px]">arrow_back</span>
                <?php if ($isFirst && $isCompleted) : ?>
                    <span class="hidden sm:inline">Kembali ke Riwayat</span><span class="sm:hidden">Riwayat</span>
                <?php else : ?>
                    <span class="hidden sm:inline">Sebelumnya</span>
                <?php endif; ?>
            </a>
    <?php
}

// Renders the sticky bottom lesson navigation & completion button bar.
function dlsRenderLearningBottomActionBar(array $bar): void
{
    $session = $bar['session'];
    $coursePublicId = $bar['coursePublicId'];
    $showCompleteForm = $bar['isLive'] && !$bar['materialIsCompleted'] && !$bar['isCompleted'];
    $timerSatisfied = $bar['timerAlreadySatisfied'];
    $btnStateCls = $timerSatisfied ? 'bg-[#d71920] hover:bg-[#b9141b] text-white cursor-pointer' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-not-allowed';
    [$ctaNextUrl, $evalAttrs, $nextLabel, $nextIcon] = dlsResolveLearningNextCta($bar);
    ?>
    <div class="sticky bottom-3 mt-1 z-20 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white/95 dark:bg-[#1a1a1a]/95 backdrop-blur-md px-3 py-2.5 sm:px-4 sm:py-3 shadow-sm">
        <div class="flex items-center justify-between gap-2.5">
            <?php dlsRenderLearningPrevLink((bool) $bar['isFirst'], (bool) $bar['isCompleted'], (string) $bar['prevUrl']); ?>
            <?php if ($showCompleteForm) : ?>
            <form id="markCompleteForm" method="post" action="?route=/student/learning&amp;id=<?= rawurlencode($coursePublicId) ?>&amp;session_id=<?= rawurlencode((string) $session['id']) ?>&amp;material_index=<?= (int) $bar['materialIndex'] ?>">
                <input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>">
                <button id="markCompleteBtn" type="submit" <?= !$timerSatisfied ? 'disabled' : '' ?> class="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13.5px] font-semibold transition shadow-xs <?= $btnStateCls ?>">
                    <span class="material-symbols-outlined text-[18px]" id="markCompleteIcon"><?= $timerSatisfied ? 'task_alt' : 'lock_clock' ?></span>
                    <span id="markCompleteLabel"><?= $timerSatisfied ? 'Tandai Selesai' : 'Tunggu (' . dlsLearningFormatSeconds($bar['initialRemainingSeconds']) . ')' ?></span>
                </button>
            </form>
            <?php else : ?>
            <a id="nextLessonLink" href="<?= e($ctaNextUrl) ?>"<?= $evalAttrs ?> class="dls-solid-red-btn inline-flex items-center gap-2 rounded-full bg-[#d71920] hover:bg-[#b9141b] px-5 py-2.5 text-[13.5px] font-semibold text-white transition shadow-xs">
                <span><?= $nextLabel ?></span>
                <span class="material-symbols-outlined text-[18px]"><?= $nextIcon ?></span>
            </a>
            <?php endif; ?>
        </div>
    </div>
    <?php
}

// Renders the complete Student Learning classroom view.
function dlsRenderViewDxLmsTStudentLearning(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $materialArr = is_array($material ?? null) ? $material : [];
    $courseArr = is_array($course ?? null) ? $course : [];
    $sessionArr = is_array($session ?? null) ? $session : [];
    $statsArr = is_array($stats ?? null) ? $stats : [];
    $basePath = (string) ($base_path ?? '');
    $isLive = !empty($isLiveCourse);
    $matIsCompleted = !empty($materialIsCompleted);
    $media = dlsResolveLearningMaterialMedia($materialArr);
    $progSummary = dlsComputeLearningProgressSummary($courseArr, $media['materialType'], $isLive);

    $rs = $readingState ?? [
        'reading_seconds' => (int) ($materialArr['reading_seconds'] ?? 0),
        'required_seconds' => (int) ($materialArr['required_seconds'] ?? 60),
        'min_read_minutes' => (int) ($materialArr['min_read_minutes'] ?? 1),
        'completed' => $matIsCompleted,
    ];
    $minReadMinutes = max(0, (int) ($rs['min_read_minutes'] ?? 1));
    $requiredSeconds = max(0, (int) ($rs['required_seconds'] ?? ($minReadMinutes * 60)));
    $initialReadingSeconds = max(0, (int) ($rs['reading_seconds'] ?? 0));
    $isCompleted = ($courseArr['status'] ?? '') === 'selesai';
    $needsTimerGate = $isLive && !$matIsCompleted && !$isCompleted && $requiredSeconds > 0;
    $initialRemaining = max(0, $requiredSeconds - $initialReadingSeconds);
    $coursePublicId = (string) ($courseArr['public_id'] ?? publicCourseId($courseArr['id'] ?? ''));

    $learningPayload = [
        'needsTimerGate' => $needsTimerGate,
        'requiredSeconds' => $requiredSeconds,
        'initialReadingSeconds' => $initialReadingSeconds,
        'csrfToken' => csrfToken(),
        'coursePublicId' => $coursePublicId,
        'materialId' => (int) ($materialArr['material_id'] ?? 0),
        'completionError' => !empty($completionError) ? (string) $completionError : '',
        'completedToast' => empty($completionError) && (($_GET['completed'] ?? '') === '1'),
    ];
    $pageTitle = 'Pembelajaran: ' . e((string) ($materialArr['title'] ?? 'Materi'));
    $learningCssUrl = $basePath . 'assets/css/pages/DX_LMS_T_Student_Learning.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/pages/DX_LMS_T_Student_Learning.css');
    $learningJsUrl = $basePath . 'assets/js/pages/DX_LMS_T_Student_Learning.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_T_Student_Learning.js');
    $learningVideoJsUrl = $basePath . 'assets/js/pages/DX_LMS_T_Learning_Video.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/DX_LMS_T_Learning_Video.js');
    $sharedPartialVars = array_merge($media, $progSummary, [
        'material' => $materialArr,
        'course' => $courseArr,
        'session' => $sessionArr,
        'sessionNumber' => (int) ($sessionNumber ?? 1),
        'materialIndex' => (int) ($materialIndex ?? 0),
        'coursePublicId' => $coursePublicId,
        'minReadMinutes' => $minReadMinutes,
        'renderLockedVideoPlayer' => 'dlsRenderLearningLockedVideoPlayer',
        'base_path' => $basePath,
    ]);
    ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['page_title' => $pageTitle, 'skip_head_title' => true, 'base_path' => $basePath]); ?>
    <link rel="stylesheet" href="<?= htmlspecialchars($learningCssUrl, ENT_QUOTES, 'UTF-8') ?>">
</head>
<body class="dls-app-shell dls-learning-focus bg-[#f8f7f5] dark:bg-[#121212] text-[#25292e] dark:text-[#ededed] antialiased min-h-screen flex flex-col pt-safe">
    <?php dlsRenderComponent('DX_LMS_M_Header', ['header_title' => (string) ($materialArr['title'] ?? ''), 'show_back' => true, 'back_url' => '?route=/student/course/detail&id=' . urlencode($coursePublicId), 'notif_count' => (int) ($statsArr['unread_notifs'] ?? 0), 'base_path' => $basePath]); ?>
    <div id="learningProgressBar" class="dls-learning-progress-track fixed top-0 left-0 right-0 w-full bg-slate-200/80 dark:bg-slate-800 h-1 transition-all duration-300" style="z-index: 9999;">
        <div class="bg-[#d71920] h-full rounded-r-full transition-all duration-500 ease-out shadow-[0_0_8px_rgba(220,38,38,0.45)]" style="width: <?= $progSummary['courseProgressPct'] ?>%;"></div>
    </div>
    <main id="learningScrollMain" class="dls-main flex-1 w-full bg-[#f8f7f5] dark:bg-[#121212] relative flex flex-col transition-all duration-300 pt-[66px] pb-8">
        <div id="learningShellInner" class="learning-shell-inner w-full max-w-[1440px] mx-auto px-0 lg:px-4 flex-1 flex flex-col gap-5 pb-8">
            <div id="classroomGrid" class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5 lg:gap-6 items-start mt-2 sm:mt-4">
                <div class="min-w-0 flex flex-col gap-4 sm:gap-5">
                    <div id="classroomHeaderWrap">
                        <div id="classroomStickyHeader" class="w-full flex items-center justify-between gap-2.5 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] px-3.5 py-2.5 sm:px-4 sm:py-3">
                            <div class="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
                                <span class="material-symbols-outlined text-[19px] text-[#d71920] dark:text-[#ff5f63] shrink-0" aria-hidden="true">layers</span>
                                <div class="min-w-0 flex-1">
                                    <p class="text-[11px] font-semibold uppercase tracking-wider text-[#666d75] dark:text-[#8f8f8f] truncate">Sesi <?= (int) ($sessionNumber ?? 1) ?><?= !empty($courseArr['title']) ? ' &middot; ' . e((string) $courseArr['title']) : '' ?></p>
                                    <p class="text-[13.5px] font-bold text-[#25292e] dark:text-[#ededed] truncate"><?= e((string) ($sessionArr['title'] ?? 'Sesi')) ?></p>
                                </div>
                            </div>
                            <div class="flex items-center gap-2 shrink-0">
                                <button type="button" id="toggleCurriculumBtn" data-dls-action-ignore="true" aria-expanded="false" aria-controls="curriculumDropdown" class="inline-flex items-center gap-1.5 rounded-lg border border-[#e2dfda] dark:border-[#3f3f3f] bg-white dark:bg-[#242424] px-3 py-1.5 text-[12px] font-semibold text-[#25292e] dark:text-[#ededed] hover:border-[#d71920] hover:text-[#d71920] transition cursor-pointer whitespace-nowrap">
                                    <span class="material-symbols-outlined text-[16px]" id="toggleCurriculumIcon">menu_book</span>
                                    <span id="toggleCurriculumLabel">Daftar Materi</span>
                                    <span class="material-symbols-outlined text-[16px] transition-transform duration-150" id="toggleCurriculumChevron">expand_more</span>
                                </button>
                            </div>
                        </div>
                        <div id="curriculumBackdrop" data-open="false" aria-hidden="true"></div>
                    </div>
                    <?php if (!empty($completionError)) : ?>
                    <div role="alert" class="flex items-start gap-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-[13.5px] font-medium text-red-800 dark:text-red-200">
                        <span class="material-symbols-outlined text-[20px] text-red-600 shrink-0">error</span>
                        <span><?= e((string) $completionError) ?></span>
                    </div>
                    <?php endif; ?>
                    <?php dlsRenderPartial('Student/Learning/partials/DX_LMS_T_Learning_Content', $sharedPartialVars); ?>
                    <?php dlsRenderLearningBottomActionBar([
                        'isFirst' => (bool) ($isFirstCourseMaterial ?? ((int) ($materialIndex ?? 0) === 0)),
                        'isCompleted' => $isCompleted,
                        'prevUrl' => (string) ($prevUrl ?? ''),
                        'nextUrl' => (string) ($nextUrl ?? ''),
                        'isLast' => (bool) ($isLastCourseMaterial ?? false),
                        'isNextDiffMod' => !empty($isNextDifferentModule),
                        'isLive' => $isLive,
                        'materialIsCompleted' => $matIsCompleted,
                        'timerAlreadySatisfied' => !$needsTimerGate || $initialRemaining <= 0,
                        'initialRemainingSeconds' => $initialRemaining,
                        'session' => $sessionArr,
                        'materialIndex' => (int) ($materialIndex ?? 0),
                        'coursePublicId' => $coursePublicId,
                    ]); ?>
                </div>
                <div id="classroomSidebarSlot" class="min-w-0 lg:sticky lg:top-[84px] lg:self-start">
                    <?php dlsRenderPartial('Student/Learning/partials/DX_LMS_T_Learning_Syllabus', $sharedPartialVars); ?>
                </div>
            </div>
        </div>
    </main>
    <?php dlsRenderComponent('DX_LMS_M_Student_Bottom_Nav', ['hide_right_panel' => true, 'hide_footer' => true, 'active_tab' => $isCompleted ? 'riwayat' : 'course', 'base_path' => $basePath]); ?>
    <script type="application/json" id="dlsLearningConfig"><?= json_encode($learningPayload, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>
    <script src="assets/js/DX_LMS_M_SweetAlert2.min.js" defer></script>
    <script src="assets/js/DX_LMS_M_Helpers.js" defer></script>
    <script src="<?= htmlspecialchars($learningJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <script src="<?= htmlspecialchars($learningVideoJsUrl, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php dlsRenderComponent('DX_LMS_M_Course_Live_Guard', ['base_path' => $basePath]); ?>
</body>
</html>
    <?php
}
