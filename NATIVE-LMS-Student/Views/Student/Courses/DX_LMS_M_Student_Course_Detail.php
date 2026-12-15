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
            animation: fadeInUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }

        @keyframes fadeInUp {
            0% {
                opacity: 0;
                transform: translateY(20px);
            }

            100% {
                opacity: 1;
                transform: translateY(0);
            }
        }
    </style>
</head>

<body class="dls-app-shell bg-surface text-on-surface antialiased min-h-screen flex flex-col pt-safe pb-[80px]">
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
                <a href="?route=/student/courses/filters&filter=<?= urlencode(
                    $tag,
                ) ?>" class="mt-2 px-3 py-1 bg-[#F5F5F5] text-[#525252] hover:bg-[#DC2626] hover:text-white transition-colors duration-200 text-[12px] font-medium rounded-full cursor-pointer flex items-center">
                    <?= e($tag) ?>
                </a>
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

        <?php if ($tab === 'materi'): ?>
        <!-- Content Area: Materi (FoodDash 64px List Rows Inside Session Cards) -->
        <div class="p-[18px] flex flex-col gap-[18px] mt-[6px]">
            <div class="flex flex-col gap-[18px]">
                <?php if (!empty($course['sessions'])): ?>
                <label class="relative block"><span class="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[#737373]" style="font-size:20px;">search</span><input id="courseMaterialSearch" type="search" class="fd-input fd-search-input w-full rounded-full pl-11 pr-4" placeholder="Cari sesi atau materi..." aria-label="Cari sesi dan materi"></label>
                <?php foreach ($course['sessions'] as $index => $session):
                    $sessCat = (string) ($session['session_category'] ?? 'modul');
                    $isPretestSess = $sessCat === 'pretest';
                    $isPosttestSess = $sessCat === 'posttest';
                    $sessQuiz = is_array($session['session_quiz'] ?? null) ? $session['session_quiz'] : null;
                ?>
                <div class="course-session-card fd-card bg-white rounded-[12px] p-[18px] shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
                    <div class="flex justify-between items-start mb-[12px] gap-[12px]">
                        <div>
                            <div class="flex items-center gap-2 flex-wrap">
                                <span class="fd-mono text-[12px] font-medium text-[#737373] uppercase tracking-wider">Sesi <?= $index + 1 ?></span>
                                <span class="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide <?= $isPretestSess ? 'bg-amber-50 text-amber-800 border border-amber-200' : ($isPosttestSess ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-blue-50 text-blue-700 border border-blue-200') ?>">
                                    <?= $isPretestSess ? 'Pretest' : ($isPosttestSess ? 'Posttest' : 'Modul') ?>
                                </span>
                            </div>
                            <h3 class="fd-h3 text-[#171717] mt-[3px]"><?= e(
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
                    <div class="fd-list divide-y divide-[#F5F5F5] rounded-[12px] overflow-hidden border border-[#F5F5F5]">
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
                            : 'Selesaikan materi dan assessment untuk meraih sertifikat.' ?>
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

            <!-- Sertifikat Section -->
            <section class="flex flex-col gap-[12px]">
                <h3 class="fd-h4 text-[#171717]">Sertifikat Digital</h3>
                <div class="fd-card bg-white rounded-[12px] shadow-[0_1px_3px_rgba(0,0,0,0.08)] overflow-hidden relative <?= !$isCoursePassed ? 'opacity-85' : '' ?>">
                    <div class="h-44 fd-cover-fallback relative overflow-hidden">
                        <div class="flex flex-col items-center justify-center text-white/90 gap-[8px]">
                            <span class="fd-cover-icon-badge">
                                <span class="material-symbols-outlined" style="font-size:32px; font-variation-settings:'FILL' 1;"><?= $isCoursePassed ? 'workspace_premium' : 'lock' ?></span>
                            </span>
                            <span class="text-[12px] font-medium text-white/80"><?= $isCoursePassed ? 'Sertifikat Siap Diunduh' : 'Terkunci Hingga Lulus' ?></span>
                        </div>
                        <?php if ($isCoursePassed): ?>
                        <div class="fd-chip fd-chip-success absolute top-[12px] right-[12px] shadow-sm">
                            <span class="material-symbols-outlined text-[14px]" style="font-variation-settings:'FILL' 1;">verified</span> Valid
                        </div>
                        <?php endif; ?>
                    </div>
                    <div class="p-[18px] bg-white flex flex-col gap-[12px]">
                        <div>
                            <p class="fd-h4 text-[#171717]">Certificate of Completion</p>
                            <p class="fd-body text-[#525252] mt-1">
                                <?= $isCoursePassed
                                    ? 'Diterbitkan secara otomatis oleh sistem LMS. Dapat digunakan sebagai bukti kelulusan.'
                                    : 'Selesaikan seluruh materi (100%) dan capai nilai Final Assessment minimal 75 untuk membuka sertifikat.' ?>
                            </p>
                        </div>
                        <button type="button" class="fd-btn <?= $isCoursePassed ? 'fd-btn-primary' : 'fd-btn-secondary' ?> fd-btn-md w-full rounded-full" <?= !$isCoursePassed ? 'disabled' : '' ?>>
                            <span class="material-symbols-outlined text-[18px]"><?= $isCoursePassed ? 'download' : 'lock' ?></span>
                            <span><?= $isCoursePassed ? 'Unduh Sertifikat (PDF)' : 'Sertifikat Terkunci' ?></span>
                        </button>
                    </div>
                </div>
            </section>
        </div>
        <?php endif; ?>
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
