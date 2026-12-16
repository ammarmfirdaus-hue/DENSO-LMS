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

$renderLockedVideoPlayer = static function (string $url, string $title, bool $isEmbed, string $ext = ''): string {
    if ($url === '') return '';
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
            <button type="button" data-dls-video-restart aria-label="Mulai Ulang Video" title="Mulai Ulang Video" class="absolute top-2.5 right-[52px] z-20 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-red-600 shadow-md transition hover:bg-white cursor-pointer">
                <span class="material-symbols-outlined text-[18px]" aria-hidden="true">replay</span>
            </button>
        </div>
        <?php
        return (string) ob_get_clean();
    }

    $mimeSuffix = $ext !== '' ? ' type="video/' . e($ext === 'ogv' ? 'ogg' : $ext) . '"' : '';
    ob_start();
    ?>
    <div class="dls-locked-video-wrap relative w-full aspect-video bg-slate-950 overflow-hidden select-none group" data-dls-locked-video="1" tabindex="0">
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
        <button type="button" data-dls-video-restart aria-label="Mulai Ulang Video" title="Mulai Ulang Video" class="absolute top-2.5 right-[52px] z-20 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-red-600 shadow-md transition hover:bg-white cursor-pointer">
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
        /* Learning view is a focused workspace: keep navigation from covering material. */
        body.dls-learning-focus #bottomNavBar,
        body.dls-learning-focus #dlsSidebarEdgeZone,
        body.dls-learning-focus #dlsSidebarShowBtn {
            display: none !important;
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
        body.dls-learning-focus #topAppBar {
            display: block !important;
            position: fixed !important;
            inset: 0 0 auto 0 !important;
            width: 100% !important;
            z-index: 10020 !important;
        }
        body.dls-learning-focus #topAppBar .dls-app-header-inner {
            width: 100% !important;
            max-width: none !important;
        }
        #classroomHeaderWrap {
            position: static !important;
            top: auto !important;
            z-index: 100 !important;
            align-self: stretch;
        }
        #classroomHeaderWrap.dls-learning-header-fixed {
            position: fixed !important;
            z-index: 100 !important;
            margin: 0 !important;
        }
        .dls-learning-header-spacer { display: block; width: 100%; pointer-events: none; }
        @media (min-width: 1024px) {
            body.dls-learning-focus #learningScrollMain { padding-top: 84px !important; }
            body.dls-learning-focus #topAppBar .dls-app-header-inner { padding-inline: 28px !important; }
            #classroomHeaderWrap {
                position: sticky !important;
                top: 14px !important;
            }
            /* This focused page hides the sidebar, so its desktop rail offset must also go. */
            body.dls-learning-focus #learningScrollMain.dls-main {
                width: 100% !important;
                max-width: none !important;
                margin: 0 !important;
                padding-left: 24px !important;
                padding-right: 24px !important;
            }
            body.dls-learning-focus #learningShellInner {
                max-width: 1360px;
                padding-left: 24px;
                padding-right: 24px;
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
        .dls-video-modal-open {
            position: fixed !important;
            inset: 0 !important;
            z-index: 10050 !important;
            width: 100vw !important;
            height: 100dvh !important;
            aspect-ratio: auto !important;
            border-radius: 0 !important;
            background: #020617 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left) !important;
        }
        .dls-video-modal-open .dls-video-stage {
            width: 100% !important;
            max-width: 100vw !important;
            height: auto !important;
            max-height: 100dvh !important;
            aspect-ratio: 16 / 9 !important;
        }
        .dls-learning-focus [data-dls-video-fs],
        .dls-learning-focus [data-dls-video-restart] {
            display: inline-flex !important;
            position: absolute !important;
            bottom: auto !important;
            z-index: 100 !important;
            visibility: visible !important;
            opacity: 1 !important;
            pointer-events: auto !important;
            align-items: center;
            justify-content: center;
            width: 34px !important;
            height: 34px !important;
            min-height: 34px !important;
            min-width: 34px !important;
            padding: 0;
            border: 1px solid rgba(255,255,255,.95);
            border-radius: 9px;
            background: rgba(255,255,255,.96);
            color: #dc2626;
            box-shadow: 0 2px 7px rgba(15,23,42,.28);
            backdrop-filter: blur(6px);
        }
        .dls-learning-focus [data-dls-video-fs] { top: 12px !important; right: 12px !important; left: auto !important; }
        .dls-learning-focus [data-dls-video-restart] { top: 12px !important; right: 54px !important; left: auto !important; }
        .dls-learning-focus [data-dls-video-fs-label] {
            position: absolute !important;
            width: 1px !important;
            height: 1px !important;
            padding: 0 !important;
            margin: -1px !important;
            overflow: hidden !important;
            clip: rect(0, 0, 0, 0) !important;
            white-space: nowrap !important;
            border: 0 !important;
        }
        .dls-learning-focus [data-dls-video-fs-icon] { font-size: 18px !important; }
        .dls-learning-back {
            display: inline-flex;
            flex: 0 0 auto;
            align-items: center;
            justify-content: center;
            gap: 7px;
            min-width: 38px;
            min-height: 38px;
            padding: 0 10px;
            border: 1px solid #e2e8f0;
            border-radius: 11px;
            background: #fff;
            color: #334155;
            font-size: 12px;
            font-weight: 700;
            text-decoration: none;
            transition: color .16s ease, background .16s ease, border-color .16s ease, transform .16s ease;
        }
        .dls-learning-back:hover {
            border-color: #fecaca;
            background: #fff5f5;
            color: #dc2626;
            transform: translateX(-1px);
        }
        .dls-learning-back .material-symbols-outlined { font-size: 19px; }
        .dls-learning-back-label { display: none; }
        html.dark .dls-learning-back { border-color: #334155; background: #0f172a; color: #e2e8f0; }
        html.dark .dls-learning-back:hover { border-color: #7f1d1d; background: #1f1720; color: #fca5a5; }
        @media (min-width: 1024px) {
            .dls-learning-back { min-height: 40px; padding: 0 13px; }
            .dls-learning-back-label { display: inline; }
        }
        .dls-learning-focus [data-dls-video-fs]:hover,
        .dls-learning-focus [data-dls-video-fs]:focus-visible {
            background: #fff;
            color: #b91c1c;
            box-shadow: 0 4px 14px rgba(15,23,42,.4);
            outline: 2px solid rgba(220,38,38,.65);
            outline-offset: 2px;
        }
        .dls-learning-focus [data-dls-embed-icon-wrap],
        .dls-learning-focus [data-dls-video-center-play] > span {
            display: inline-flex !important;
            width: 58px !important;
            height: 58px !important;
            align-items: center !important;
            justify-content: center !important;
            border: 2px solid rgba(255,255,255,.95) !important;
            border-radius: 50% !important;
            background: #dc2626 !important;
            color: #fff !important;
            box-shadow: 0 5px 18px rgba(0,0,0,.35) !important;
            transition: transform .16s ease, background .16s ease, box-shadow .16s ease;
        }
        .dls-learning-focus [data-dls-embed-toggle]:hover [data-dls-embed-icon-wrap],
        .dls-learning-focus [data-dls-video-center-play]:hover > span {
            transform: scale(1.06);
            background: #b91c1c !important;
            box-shadow: 0 7px 22px rgba(0,0,0,.42) !important;
        }
        .dls-learning-focus [data-dls-embed-icon],
        .dls-learning-focus [data-dls-video-center-play] .material-symbols-outlined {
            color: #fff !important;
        }
        .dls-learning-focus [data-dls-embed-toggle] {
            background: transparent !important;
        }
        .dls-learning-focus [data-dls-video-toggle] {
            min-height: 36px;
            padding: 6px 11px !important;
            border: 1px solid rgba(255,255,255,.9) !important;
            border-radius: 10px !important;
            background: #dc2626 !important;
            color: #fff !important;
            box-shadow: 0 3px 10px rgba(0,0,0,.28) !important;
            font-weight: 700 !important;
        }
        .dls-learning-focus [data-dls-video-toggle]:hover,
        .dls-learning-focus [data-dls-video-toggle]:focus-visible {
            background: #b91c1c !important;
            outline: 2px solid rgba(255,255,255,.85);
            outline-offset: 2px;
        }
        .dls-learning-focus [data-dls-video-toggle] .material-symbols-outlined { color: #fff !important; }
        .dls-learning-focus [data-dls-video-restart] { cursor: pointer; }
        .dls-learning-focus [data-dls-video-restart]:hover,
        .dls-learning-focus [data-dls-video-restart]:focus-visible {
            background: #fff !important;
            color: #b91c1c !important;
            outline: 2px solid rgba(220,38,38,.65);
            outline-offset: 2px;
        }
        .dls-learning-focus [data-dls-video-restart] .material-symbols-outlined { font-size: 18px !important; }
        @media (max-width: 640px) {
            .dls-learning-focus #learningScrollMain { padding-bottom: max(20px, env(safe-area-inset-bottom)) !important; }
            .dls-learning-focus #learningShellInner { padding-left: 12px; padding-right: 12px; gap: 14px; }
            .dls-learning-focus #classroomStickyHeader { align-items: stretch; padding: 12px; }
            .dls-learning-focus #classroomStickyHeader > div { width: 100%; justify-content: space-between; }
            .dls-learning-focus [data-dls-video-fs],
            .dls-learning-focus [data-dls-video-restart] { width: 34px !important; height: 34px !important; min-height: 34px !important; min-width: 34px !important; }
            .dls-learning-focus [data-dls-video-fs-icon] { font-size: 17px !important; }
        }
    </style>
</head>

<body class="dls-app-shell dls-learning-focus bg-[#F8FAFC] dark:bg-slate-950 text-[#171717] dark:text-slate-100 antialiased min-h-screen flex flex-col pt-safe">
    <!-- TopAppBar Shared Component -->
    <?php
    $header_title = (string) $material['title'];
    $show_back = true;
    $coursePublicId = $course['public_id'] ?? publicCourseId($course['id'] ?? '');
    // Tombol panah header dan breadcrumb selalu kembali ke detail kursus.
    $back_url = '?route=/student/course/detail&id=' . urlencode($coursePublicId);
    $notif_count = isset($stats['unread_notifs']) ? $stats['unread_notifs'] : 0;
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php';
    ?>

    <!-- Top Edge Course Progress Bar (paling atas layar) -->
    <div id="learningProgressBar" class="dls-learning-progress-track fixed top-0 left-0 right-0 w-full bg-slate-200/80 dark:bg-slate-800 h-1 transition-all duration-300" style="z-index: 9999;">
        <div class="bg-[#DC2626] h-full rounded-r-full transition-all duration-500 ease-out shadow-[0_0_8px_rgba(220,38,38,0.45)]" style="width: <?= $courseProgressPct ?>%;"></div>
    </div>

    <!-- Main Classroom Area -->
    <main id="learningScrollMain" class="dls-main flex-1 w-full bg-[#F8FAFC] dark:bg-slate-950 relative flex flex-col transition-all duration-300 pt-[66px] pb-8">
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
                    <!-- Content Viewer Surface -->
                    <?php if ($materialType === 'video'): ?>
                    <section class="overflow-hidden rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
                        <div class="w-full aspect-video bg-slate-950 overflow-hidden">
                            <?php if ($materialUrl !== ''): ?>
                            <?= $renderLockedVideoPlayer($materialUrl, (string) $material['title'], (bool) $isVideoEmbed, (string) $materialExtension) ?>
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
                            $safeHtml = sanitizeRichHtml($blockContent);
                            ?>
                            <?php if ($isHtml): ?>
                            <div class="tinymce-content"><?= $safeHtml ?></div>
                            <?php else: ?>
                            <p class="whitespace-pre-line text-[15.5px] leading-[1.78] text-slate-700 dark:text-slate-300"><?= e($blockContent) ?></p>
                            <?php endif; ?>
                            <?php elseif ($blockType === 'image' && $blockUrl !== ''): ?>
                            <figure><img data-src="<?= e($blockUrl) ?>" decoding="async" alt="<?= e($block['caption'] ?? 'Gambar materi') ?>" class="dls-lazy-img mx-auto max-h-[70vh] w-full rounded-xl object-contain"><figcaption class="mt-2 text-center text-sm text-slate-500"><?= e($block['caption'] ?? '') ?></figcaption></figure>
                            <?php elseif ($blockType === 'video_embed' && $blockUrl !== ''): ?>
                            <?php
                            $blockHost = strtolower((string) ($blockParts['host'] ?? ''));
                            $blockIsEmbed = in_array($blockHost, $trustedVideoHosts, true) && strtolower((string) ($blockParts['scheme'] ?? '')) === 'https';
                            $blockExt = strtolower(pathinfo((string) ($blockParts['path'] ?? ''), PATHINFO_EXTENSION));
                            ?>
                            <div class="rounded-xl overflow-hidden"><?= $renderLockedVideoPlayer($blockUrl, 'Video materi', $blockIsEmbed, $blockExt) ?></div>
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
                    <div class="sticky bottom-3 mt-2 z-20 rounded-2xl border border-slate-200/95 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-3 shadow-[0_8px_24px_rgba(15,23,42,0.08)]">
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
    $hide_footer = true;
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
            var headerSpacer = null;
            var headerFixed = false;
            var headerActivationY = 0;
            var headerTopOffset = function() { return window.innerWidth >= 1024 ? 14 : 66; };
            var currentScrollTop = function() {
                return Math.max(window.scrollY || 0, document.documentElement.scrollTop || 0, document.body.scrollTop || 0);
            };

            function measureHeaderThreshold() {
                if (!headerWrap || headerFixed) return;
                headerActivationY = headerWrap.getBoundingClientRect().top + currentScrollTop() - headerTopOffset();
            }

            function updateFixedHeader() {
                if (!headerWrap) return;
                var topOffset = headerTopOffset();
                if (!headerFixed) {
                    measureHeaderThreshold();
                    if (currentScrollTop() < headerActivationY) return;
                    var rect = headerWrap.getBoundingClientRect();
                    headerSpacer = document.createElement('div');
                    headerSpacer.className = 'dls-learning-header-spacer';
                    headerSpacer.style.height = rect.height + 'px';
                    headerSpacer.style.width = rect.width + 'px';
                    headerWrap.parentNode.insertBefore(headerSpacer, headerWrap);
                    headerWrap.classList.add('dls-learning-header-fixed');
                    headerFixed = true;
                }
                var anchorRect = headerSpacer.getBoundingClientRect();
                headerWrap.style.top = topOffset + 'px';
                headerWrap.style.left = anchorRect.left + 'px';
                headerWrap.style.width = anchorRect.width + 'px';
            }

            function releaseFixedHeader(force) {
                if (!headerWrap || !headerFixed || (!force && currentScrollTop() >= headerActivationY)) return;
                headerWrap.classList.remove('dls-learning-header-fixed');
                headerWrap.style.top = '';
                headerWrap.style.left = '';
                headerWrap.style.width = '';
                if (headerSpacer && headerSpacer.parentNode) headerSpacer.parentNode.removeChild(headerSpacer);
                headerSpacer = null;
                headerFixed = false;
                measureHeaderThreshold();
            }

            var onHeaderScroll = function() {
                if (currentScrollTop() >= headerActivationY) updateFixedHeader();
                else releaseFixedHeader(false);
            };
            window.addEventListener('scroll', onHeaderScroll, { passive: true });
            document.addEventListener('scroll', onHeaderScroll, { passive: true, capture: true });
            window.addEventListener('resize', function() {
                if (headerFixed) updateFixedHeader();
                else measureHeaderThreshold();
            }, { passive: true });
            measureHeaderThreshold();
            updateFixedHeader();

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
    <script>
        (function () {
            function bindVideoExpand(wrap) {
                var fsBtn = wrap.querySelector('[data-dls-video-fs]');
                var fsIcon = wrap.querySelector('[data-dls-video-fs-icon]');
                var fsLabel = wrap.querySelector('[data-dls-video-fs-label]');
                if (!fsBtn) return;

                function syncExpandState() {
                    var isExpanded = wrap.classList.contains('dls-video-modal-open') || document.fullscreenElement === wrap;
                    if (fsIcon) fsIcon.textContent = isExpanded ? 'fullscreen_exit' : 'fullscreen';
                    if (fsLabel) fsLabel.textContent = isExpanded ? 'Perkecil' : 'Perbesar';
                    fsBtn.setAttribute('title', isExpanded ? 'Keluar Layar Penuh' : 'Perbesar Layar');
                    fsBtn.setAttribute('aria-label', isExpanded ? 'Keluar Layar Penuh' : 'Perbesar Layar');
                }

                function closeExpand() {
                    wrap.classList.remove('dls-video-modal-open');
                    document.documentElement.style.overflow = '';
                    if (document.fullscreenElement === wrap && document.exitFullscreen) {
                        document.exitFullscreen().catch(function () {});
                    }
                    syncExpandState();
                }

                fsBtn.addEventListener('click', function (e) {
                    e.stopPropagation();
                    var isCurrentlyOpen = wrap.classList.contains('dls-video-modal-open') || document.fullscreenElement === wrap;
                    if (isCurrentlyOpen) {
                        closeExpand();
                    } else {
                        wrap.classList.add('dls-video-modal-open');
                        document.documentElement.style.overflow = 'hidden';
                        if (wrap.requestFullscreen) {
                            wrap.requestFullscreen().catch(function () {});
                        }
                        syncExpandState();
                    }
                });

                document.addEventListener('fullscreenchange', function () {
                    if (document.fullscreenElement !== wrap && wrap.classList.contains('dls-video-modal-open')) {
                        wrap.classList.remove('dls-video-modal-open');
                        document.documentElement.style.overflow = '';
                    }
                    syncExpandState();
                });

                document.addEventListener('keydown', function (e) {
                    if (e.key === 'Escape' && wrap.classList.contains('dls-video-modal-open')) {
                        closeExpand();
                    }
                });
            }

            document.querySelectorAll('[data-dls-locked-video]').forEach(function (wrap) {
                var video = wrap.querySelector('video');
                var centerBtn = wrap.querySelector('[data-dls-video-center-play]');
                var toggleBtn = wrap.querySelector('[data-dls-video-toggle]');
                var restartBtn = wrap.querySelector('[data-dls-video-restart]');
                var toggleIcon = wrap.querySelector('[data-dls-video-toggle-icon]');
                var toggleLabel = wrap.querySelector('[data-dls-video-toggle-label]');
                if (!video) return;

                var maxWatched = 0;
                var query = new URLSearchParams(window.location.search);
                var positionKey = 'dls_video_position_v1:' + [query.get('id') || '', query.get('session_id') || '', query.get('material_index') || ''].join(':');
                var savedPosition = 0;
                try { savedPosition = Math.max(0, Number(localStorage.getItem(positionKey)) || 0); } catch (_) {}

                function savePosition() {
                    if (!Number.isFinite(video.currentTime) || video.currentTime < 1) return;
                    try { localStorage.setItem(positionKey, String(Math.floor(video.currentTime))); } catch (_) {}
                }

                function syncPlayState() {
                    var paused = video.paused || video.ended;
                    if (centerBtn) centerBtn.style.display = paused ? 'flex' : 'none';
                    if (toggleBtn) toggleBtn.style.display = paused ? 'none' : 'inline-flex';
                    if (toggleIcon) toggleIcon.textContent = paused ? 'play_arrow' : 'pause';
                    if (toggleLabel) toggleLabel.textContent = paused ? 'Putar' : 'Jeda';
                }

                function togglePlay() {
                    if (video.paused || video.ended) {
                        video.play().catch(function () {});
                    } else {
                        video.pause();
                    }
                }

                if (centerBtn) centerBtn.addEventListener('click', togglePlay);
                if (toggleBtn) toggleBtn.addEventListener('click', togglePlay);
                if (restartBtn) restartBtn.addEventListener('click', function() {
                    maxWatched = 0;
                    try { localStorage.removeItem(positionKey); } catch (_) {}
                    video.currentTime = 0;
                    video.play().catch(function() {});
                });
                video.addEventListener('click', togglePlay);

                video.addEventListener('play', syncPlayState);
                video.addEventListener('pause', syncPlayState);
                video.addEventListener('ended', syncPlayState);
                syncPlayState();

                video.addEventListener('timeupdate', function () {
                    if (!video.seeking && video.currentTime - maxWatched <= 1.5) {
                        if (video.currentTime > maxWatched) maxWatched = video.currentTime;
                    }
                    var dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
                    if (progressBar && dur > 0) {
                        progressBar.style.width = Math.min(100, (video.currentTime / dur) * 100).toFixed(2) + '%';
                    }
                    if (timeEl) {
                        timeEl.textContent = fmtTime(video.currentTime) + ' / ' + fmtTime(dur);
                    }
                    if (Math.floor(video.currentTime) % 2 === 0) savePosition();
                });

                video.addEventListener('loadedmetadata', function () {
                    if (savedPosition > 0 && Number.isFinite(video.duration) && savedPosition < video.duration - 2) {
                        video.currentTime = savedPosition;
                        maxWatched = savedPosition;
                    }
                    if (timeEl) timeEl.textContent = fmtTime(video.currentTime) + ' / ' + fmtTime(video.duration);
                });
                video.addEventListener('pause', savePosition);
                video.addEventListener('ended', function () {
                    try { localStorage.removeItem(positionKey); } catch (_) {}
                });
                window.addEventListener('pagehide', savePosition);

                video.addEventListener('seeking', function () {
                    if (video.currentTime > maxWatched + 0.5) {
                        video.currentTime = maxWatched;
                    }
                });

                video.addEventListener('ratechange', function () {
                    if (video.playbackRate !== 1) video.playbackRate = 1;
                });

                wrap.addEventListener('contextmenu', function (e) { e.preventDefault(); });
                wrap.addEventListener('keydown', function (e) {
                    if (['ArrowRight', 'ArrowLeft', 'l', 'L', 'j', 'J'].indexOf(e.key) !== -1 || /^[0-9]$/.test(e.key)) {
                        e.preventDefault();
                        e.stopPropagation();
                    }
                });

                bindVideoExpand(wrap);
            });

            document.querySelectorAll('[data-dls-locked-embed]').forEach(function (wrap) {
                var iframe = wrap.querySelector('iframe');
                var btn = wrap.querySelector('[data-dls-embed-toggle]');
                var iconWrap = wrap.querySelector('[data-dls-embed-icon-wrap]');
                var icon = wrap.querySelector('[data-dls-embed-icon]');
                var restartBtn = wrap.querySelector('[data-dls-video-restart]');
                var embedPlayer = null;
                var embedProvider = '';
                if (!iframe || !btn) return;

                var query = new URLSearchParams(window.location.search);
                var positionKey = 'dls_video_position_v1:' + [query.get('id') || '', query.get('session_id') || '', query.get('material_index') || ''].join(':');
                var embedHost = '';
                try { embedHost = new URL(iframe.src).hostname.toLowerCase(); } catch (_) {}

                function startEmbedResume(player, provider) {
                    embedPlayer = player;
                    embedProvider = provider;
                    var saved = 0;
                    try { saved = Math.max(0, Number(localStorage.getItem(positionKey)) || 0); } catch (_) {}
                    var restored = false;
                    var lastSave = 0;
                    var poll = window.setInterval(function () {
                        if (provider === 'youtube') {
                            try {
                                var now = player.getCurrentTime();
                                if (Number.isFinite(now) && now > 1 && Date.now() - lastSave > 1800) {
                                    localStorage.setItem(positionKey, String(Math.floor(now)));
                                    lastSave = Date.now();
                                }
                                if (!restored && saved > 0 && now >= 0) {
                                    player.seekTo(saved, true);
                                    restored = true;
                                }
                            } catch (_) {}
                        } else {
                            player.getCurrentTime().then(function (now) {
                                if (Number.isFinite(now) && now > 1 && Date.now() - lastSave > 1800) {
                                    localStorage.setItem(positionKey, String(Math.floor(now)));
                                    lastSave = Date.now();
                                }
                            }).catch(function () {});
                            if (!restored && saved > 0) {
                                player.setCurrentTime(saved).then(function () { restored = true; }).catch(function () { restored = true; });
                            }
                        }
                    }, 1000);
                    window.addEventListener('pagehide', function () {
                        if (provider === 'youtube') {
                            try { localStorage.setItem(positionKey, String(Math.floor(player.getCurrentTime()))); } catch (_) {}
                        } else {
                            player.getCurrentTime().then(function (now) {
                                if (Number.isFinite(now) && now > 1) localStorage.setItem(positionKey, String(Math.floor(now)));
                            }).catch(function () {});
                        }
                        window.clearInterval(poll);
                    }, { once: true });
                    return player;
                }

                function syncEmbedPlayState(isPlaying) {
                    wrap.setAttribute('data-playing', isPlaying ? '1' : '0');
                    if (icon) icon.textContent = isPlaying ? 'pause' : 'play_arrow';
                    if (iconWrap) iconWrap.style.opacity = isPlaying ? '0' : '1';
                    btn.style.background = 'transparent';
                }

                if (embedHost.indexOf('youtube') !== -1 || embedHost.indexOf('youtu.be') !== -1) {
                    window.dlsYouTubePlayers = window.dlsYouTubePlayers || [];
                    var initYouTubePlayer = function () {
                        if (!window.YT || !window.YT.Player || iframe.dataset.resumeBound === '1') return;
                        iframe.dataset.resumeBound = '1';
                        new window.YT.Player(iframe, { events: {
                            onReady: function (event) { startEmbedResume(event.target, 'youtube'); syncEmbedPlayState(false); },
                            onStateChange: function (event) {
                                if (event.data === window.YT.PlayerState.PLAYING) syncEmbedPlayState(true);
                                else if (event.data === window.YT.PlayerState.PAUSED || event.data === window.YT.PlayerState.ENDED || event.data === window.YT.PlayerState.CUED) syncEmbedPlayState(false);
                                if (event.data === window.YT.PlayerState.ENDED) {
                                    try { localStorage.removeItem(positionKey); } catch (_) {}
                                }
                            }
                        } });
                    };
                    if (window.YT && window.YT.Player) {
                        initYouTubePlayer();
                    } else {
                        window.dlsYouTubePlayers.push(initYouTubePlayer);
                        if (!window.dlsYouTubeApiLoading) {
                            window.dlsYouTubeApiLoading = true;
                            var previousYouTubeReady = window.onYouTubeIframeAPIReady;
                            window.onYouTubeIframeAPIReady = function () {
                                if (typeof previousYouTubeReady === 'function') previousYouTubeReady();
                                window.dlsYouTubePlayers.forEach(function (init) { init(); });
                            };
                            var ytScript = document.createElement('script');
                            ytScript.src = 'https://www.youtube.com/iframe_api';
                            document.head.appendChild(ytScript);
                        }
                    }
                } else if (embedHost.indexOf('vimeo') !== -1) {
                    var initVimeoPlayer = function () {
                        if (!window.Vimeo || !window.Vimeo.Player || iframe.dataset.resumeBound === '1') return;
                        iframe.dataset.resumeBound = '1';
                        var vimeoPlayer = new window.Vimeo.Player(iframe);
                        vimeoPlayer.ready().then(function () {
                            startEmbedResume(vimeoPlayer, 'vimeo');
                            syncEmbedPlayState(false);
                            vimeoPlayer.on('play', function() { syncEmbedPlayState(true); });
                            vimeoPlayer.on('pause', function() { syncEmbedPlayState(false); });
                            vimeoPlayer.on('ended', function() {
                                syncEmbedPlayState(false);
                                try { localStorage.removeItem(positionKey); } catch (_) {}
                            });
                        }).catch(function () {});
                    };
                    if (window.Vimeo && window.Vimeo.Player) {
                        initVimeoPlayer();
                    } else {
                        var vimeoScript = document.createElement('script');
                        vimeoScript.src = 'https://player.vimeo.com/api/player.js';
                        vimeoScript.onload = initVimeoPlayer;
                        document.head.appendChild(vimeoScript);
                    }
                }

                bindVideoExpand(wrap);

                if (restartBtn) restartBtn.addEventListener('click', function() {
                    try { localStorage.removeItem(positionKey); } catch (_) {}
                    if (embedPlayer && embedProvider === 'youtube') {
                        try { embedPlayer.seekTo(0, true); embedPlayer.playVideo(); } catch (_) {}
                        syncEmbedPlayState(true);
                    } else if (embedPlayer && embedProvider === 'vimeo') {
                        embedPlayer.setCurrentTime(0).then(function() { return embedPlayer.play(); }).then(function() {
                            syncEmbedPlayState(true);
                        }).catch(function() {});
                    } else {
                        var src = iframe.getAttribute('src') || '';
                        try {
                            if (src.indexOf('vimeo.com') !== -1) {
                                iframe.contentWindow.postMessage(JSON.stringify({ method: 'setCurrentTime', value: 0 }), '*');
                                iframe.contentWindow.postMessage(JSON.stringify({ method: 'play' }), '*');
                            } else {
                                iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'seekTo', args: [0, true] }), '*');
                                iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'playVideo', args: [] }), '*');
                            }
                        } catch (_) {}
                        syncEmbedPlayState(true);
                    }
                });

                btn.addEventListener('click', function () {
                    var isPlaying = wrap.getAttribute('data-playing') === '1';
                    var nextPlaying = !isPlaying;
                    var src = iframe.getAttribute('src') || '';
                    try {
                        if (embedPlayer && embedProvider === 'youtube') {
                            if (nextPlaying) embedPlayer.playVideo(); else embedPlayer.pauseVideo();
                        } else if (embedPlayer && embedProvider === 'vimeo') {
                            if (nextPlaying) embedPlayer.play(); else embedPlayer.pause();
                        } else if (src.indexOf('vimeo.com') !== -1) {
                            iframe.contentWindow.postMessage(JSON.stringify({ method: nextPlaying ? 'play' : 'pause' }), '*');
                        } else {
                            iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: nextPlaying ? 'playVideo' : 'pauseVideo', args: [] }), '*');
                        }
                    } catch (_) {}
                    syncEmbedPlayState(nextPlaying);
                });
                wrap.addEventListener('contextmenu', function (e) { e.preventDefault(); });
            });
        })();
    </script>
    <script src="assets/js/DX_LMS_M_SweetAlert2.min.js" defer></script>
    <script src="assets/js/DX_LMS_M_Helpers.js" defer></script>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Course_Live_Guard.php'; ?>

</body>

</html>
