<?php
/**
 * Detail Course — Pure Flat Tailwind Remake (Frappe Learning & Khan Academy inspired).
 * - Clean 2-column layout (Main content + Sticky Progress Summary Rail on Desktop)
 * - Text-free clean course header (zero broken tofu thumbnail banners)
 * - Spacious non-sticky search bar with clear spacing above & below
 * - Collapsible session accordions, bare monochrome icons, full light/neutral-dark harmony

 * @var mixed $course
 * @var string $base_path
 * @var mixed $stats
 */
$tab = $tab ?? ($_GET['tab'] ?? 'materi');
$courseId = $course['id'] ?? 'CRS001';
$coursePublicId = $course['public_id'] ?? publicCourseId($courseId);
$all_sessions_completed = $all_sessions_completed ?? false;
$courseProgress = max(0, min(100, (int) ($course['progress'] ?? 0)));
$courseSessions = is_array($course['sessions'] ?? null) ? $course['sessions'] : [];
$totalSessionsCount = count($courseSessions);
$totalMaterialsCount = 0;
$doneMaterialsCount = 0;
$nextActionUrl = '';
$nextActionLabel = 'Mulai Belajar';

foreach ($courseSessions as $sess) {
    foreach (($sess['materials'] ?? []) as $mIdx => $mat) {
        $totalMaterialsCount++;
        $st = (string) ($mat['status'] ?? '');
        if ($st === 'selesai') {
            $doneMaterialsCount++;
        } elseif ($nextActionUrl === '' && $st !== 'terkunci') {
            $nextActionUrl = '?route=/student/learning&id=' . urlencode($coursePublicId) . '&session_id=' . rawurlencode(publicSessionId($sess['id'])) . '&material_index=' . $mIdx;
            $nextActionLabel = $doneMaterialsCount > 0 ? 'Lanjutkan Materi' : 'Mulai Belajar';
        }
    }
}
$quizMeta = is_array($course['quiz'] ?? null) ? $course['quiz'] : [];
$quizStatus = (string) ($quizMeta['status'] ?? 'terkunci');
$quizQuestionCount = (int) ($quizMeta['question_count'] ?? count($quizMeta['questions'] ?? []));
$isPilihan = strcasecmp(trim((string) ($course['category'] ?? '')), 'Pilihan') === 0;
$courseThumb = trim((string) ($course['thumbnail'] ?? ($course['thumbnail_path'] ?? '')));
if ($nextActionUrl === '' && $quizStatus !== 'terkunci' && $quizStatus !== 'selesai') {
    $nextActionUrl = '?route=/student/quiz&id=' . urlencode($coursePublicId) . '&type=quiz';
    $nextActionLabel = 'Mulai Post Test';
}
?>
<!DOCTYPE html>
<html lang="id">

<head>
    <?php
    $page_title = ((string) ($course['title'] ?? 'Detail Course')) . ' | DENSO Learning';
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php';
    ?>
    <link rel="stylesheet" href="<?= htmlspecialchars(($base_path ?? '') . 'assets/css/smarted/DX_LMS_M_Course_Tree.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/smarted/DX_LMS_M_Course_Tree.css'), ENT_QUOTES, 'UTF-8') ?>">
</head>

<body class="dls-app-shell dls-course-detail-page antialiased min-h-screen">
    <?php
    $header_title = 'Detail Course';
    $show_back = true;
    $back_url = '?route=/student/courses';
    $notif_count = (int) ($stats['unread_notifs'] ?? 0);
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php';
    ?>

    <main class="dls-main">
        <!-- Breadcrumb -->
        <nav aria-label="Breadcrumb" class="flex items-center gap-1.5 text-xs text-[#666d75] dark:text-[#8f8f8f] min-w-0">
            <a href="?route=/student/courses" class="shrink-0 hover:text-[#d71920]">Course Saya</a>
            <span class="material-symbols-outlined text-[15px] shrink-0" aria-hidden="true">chevron_right</span>
            <span class="truncate font-medium text-[#25292e] dark:text-[#ededed]"><?= e((string) ($course['title'] ?? 'Course')) ?></span>
        </nav>

        <!-- Clean 2-Column Layout (Frappe Learning inspired) -->
        <div class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_310px] gap-5 items-start">

            <!-- LEFT MAIN COLUMN -->
            <div class="min-w-0 flex flex-col gap-5">

                <!-- Shared Course Hero Card (Single Source of Truth) -->
                <?php
                $heroCourse = $course;
                $heroIsCompleted = $courseProgress === 100;
                $heroBadgeText = 'Selesai';
                $heroMetaItems = [
                ['icon' => 'view_module', 'html' => '<strong class="font-semibold text-white tabular-nums">' . $totalSessionsCount . '</strong> sesi'],
                ['icon' => 'menu_book', 'html' => '<strong class="font-semibold text-white tabular-nums">' . $doneMaterialsCount . '/' . $totalMaterialsCount . '</strong> materi selesai'],
                ['icon' => 'quiz', 'html' => 'Post Test: <strong class="font-semibold text-white">' . ($quizStatus === 'selesai' ? 'Selesai' : ($quizStatus === 'terkunci' ? 'Terkunci' : 'Siap')) . '</strong>'],
                ];
                include APP_ROOT . '/includes/components/DX_LMS_M_Course_Hero.php';
                ?>

                <!-- Clean Underline Tab Navigation (No blurry rounded-full pill) -->
                <div class="border-b border-[#e2dfda] dark:border-[#2e2e2e] overflow-x-auto hide-scrollbar">
                    <nav class="flex items-center gap-1 min-w-max" aria-label="Tab detail course">
                        <?php
                        $tabsList = [
                        'materi' => ['label' => 'Materi', 'icon' => 'menu_book'],
                        'quiz' => ['label' => 'Post Test', 'icon' => 'quiz'],
                        'forum' => ['label' => 'Forum', 'icon' => 'forum'],
                        'capaian' => ['label' => 'Capaian', 'icon' => 'workspace_premium'],
                        ];
                        foreach ($tabsList as $tKey => $tMeta) :
                            $isAct = $tab === $tKey;
                            ?>
                        <a href="?route=/student/course/detail&amp;id=<?= e($coursePublicId) ?>&amp;tab=<?= $tKey ?>"
                           class="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition whitespace-nowrap <?= $isAct ? 'border-[#d71920] text-[#d71920] dark:text-[#ff5f63]' : 'border-transparent text-[#666d75] dark:text-[#8f8f8f] hover:text-[#25292e] dark:hover:text-[#ededed]' ?>">
                            <span class="material-symbols-outlined text-[18px]" aria-hidden="true"><?= $tMeta['icon'] ?></span>
                            <span><?= $tMeta['label'] ?></span>
                        </a>
                        <?php endforeach; ?>
                    </nav>
                </div>

                <!-- Tab Content Container -->
                <div data-dls-content-target class="space-y-4">
                    <?php if ($tab === 'materi') : ?>
                        <?php include __DIR__ . '/partials/DX_LMS_M_Course_Detail_Materi.php'; ?>
                    <?php elseif ($tab === 'quiz') : ?>
                        <?php if (!empty($course['quiz'])) : ?>
                        <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div class="flex items-start gap-3 min-w-0">
                                <span class="material-symbols-outlined text-[24px] shrink-0 mt-0.5 <?= $quizStatus === 'selesai' ? 'text-emerald-600' : 'text-[#d71920] dark:text-[#ff5f63]' ?>" aria-hidden="true">quiz</span>
                                <div class="min-w-0">
                                    <h3 class="text-base font-bold text-[#25292e] dark:text-[#ededed]"><?= e((string) ($quizMeta['title'] ?? 'Post Test Course')) ?></h3>
                                    <p class="mt-1 text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">
                                        <?= $quizQuestionCount > 0 ? $quizQuestionCount . ' pertanyaan' : (!empty($quizMeta['has_quiz']) ? 'Soal belum tersedia' : 'Post Test belum dibuat') ?>
                                        &middot; KKM <?= (int) ($quizMeta['passing_score'] ?? 75) ?>
                                        <?= $quizStatus === 'selesai' && ($quizMeta['score'] ?? null) !== null ? ' · Nilai: ' . e((string) $quizMeta['score']) : '' ?>
                                    </p>
                                    <?php if ($quizStatus === 'terkunci') : ?>
                                    <p class="mt-1.5 text-xs text-[#d71920] dark:text-[#ff5f63]">Selesaikan seluruh materi (100%) untuk membuka Post Test.</p>
                                    <?php endif; ?>
                                </div>
                            </div>
                            <?php if ($quizStatus === 'selesai') : ?>
                            <span class="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                <span class="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span> Selesai
                            </span>
                            <?php elseif ($quizStatus === 'terkunci') : ?>
                            <span class="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#f3f1ee] dark:bg-[#242424] px-3 py-2 text-xs font-semibold text-[#666d75] dark:text-[#8f8f8f]">
                                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">lock</span> Terkunci
                            </span>
                            <?php else : ?>
                            <a href="?route=/student/quiz&amp;id=<?= e($coursePublicId) ?>&amp;type=quiz"
                               data-eval-start-link="true" data-eval-type="Post Test" data-max-warnings="<?= (int) ($quizMeta['max_tab_violations'] ?? 3) ?>"
                               class="shrink-0 inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#d71920] px-4 text-sm font-semibold text-white transition hover:bg-[#b9141b]">
                                Mulai Post Test
                            </a>
                            <?php endif; ?>
                        </div>
                        <?php else : ?>
                        <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-10 text-center">
                            <p class="text-sm text-[#666d75] dark:text-[#8f8f8f]">Post Test belum tersedia untuk course ini.</p>
                        </div>
                        <?php endif; ?>

                    <?php elseif ($tab === 'forum') : ?>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                            <?php foreach ($courseSessions as $session) :
                                $sessId = $session['id'];
                                ?>
                            <a href="?route=/student/forum/category&amp;course_id=<?= urlencode($coursePublicId) ?>&amp;category_type=materi&amp;session_id=<?= urlencode(publicSessionId($sessId)) ?>"
                               class="group flex items-start justify-between gap-3 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-4 transition hover:border-[#d71920]">
                                <div class="min-w-0">
                                    <h4 class="text-sm font-bold text-[#25292e] dark:text-[#ededed] group-hover:text-[#d71920] dark:group-hover:text-[#ff5f63] truncate">
                                        Forum <?= e((string) $session['title']) ?>
                                    </h4>
                                    <p class="mt-1 text-xs text-[#666d75] dark:text-[#8f8f8f] line-clamp-2">Diskusi materi dan pertanyaan terkait sesi ini.</p>
                                </div>
                                <span class="material-symbols-outlined shrink-0 text-[18px] text-[#8f8f8f] group-hover:text-[#d71920]" aria-hidden="true">arrow_forward</span>
                            </a>
                            <?php endforeach; ?>
                        </div>

                    <?php elseif ($tab === 'capaian') :
                        $passingScore = (float) ($quizMeta['passing_score'] ?? 75);
                        $nilaiFa = (float) ($quizMeta['score'] ?? ($course['quiz_score'] ?? 0));
                        $isFaLulus = $quizStatus === 'selesai' && $nilaiFa >= $passingScore;
                        $is100 = $courseProgress === 100;
                        $isCoursePassed = $isFaLulus && $is100;
                        $quizHistory = is_array($quizMeta['history'] ?? null) ? $quizMeta['history'] : [];
                        ?>
                        <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 flex items-center gap-3.5">
                            <span class="material-symbols-outlined text-[28px] shrink-0 <?= $isCoursePassed ? 'text-emerald-600' : 'text-[#666d75] dark:text-[#8f8f8f]' ?>" aria-hidden="true"><?= $isCoursePassed ? 'emoji_events' : 'pending_actions' ?></span>
                            <div>
                                <h3 class="text-base font-bold text-[#25292e] dark:text-[#ededed]"><?= $isCoursePassed ? 'Selamat! Anda Lulus.' : 'Sedang Berjalan' ?></h3>
                                <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] mt-0.5"><?= $isCoursePassed ? 'Seluruh materi dan evaluasi sudah tuntas.' : 'Selesaikan semua materi dan evaluasi untuk lulus course ini.' ?></p>
                            </div>
                        </div>

                        <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e]">
                            <div class="flex items-center gap-3 p-4">
                                <span class="material-symbols-outlined text-[20px] <?= $is100 ? 'text-emerald-600' : 'text-[#8f8f8f]' ?>" aria-hidden="true"><?= $is100 ? 'check_circle' : 'radio_button_unchecked' ?></span>
                                <div class="flex-1">
                                    <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Selesaikan Semua Materi (100%)</p>
                                    <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">Progres saat ini: <?= $courseProgress ?>%</p>
                                </div>
                            </div>
                            <div class="flex items-center gap-3 p-4">
                                <span class="material-symbols-outlined text-[20px] <?= $isFaLulus ? 'text-emerald-600' : 'text-[#8f8f8f]' ?>" aria-hidden="true"><?= $isFaLulus ? 'check_circle' : 'radio_button_unchecked' ?></span>
                                <div class="flex-1">
                                    <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Lulus Post Test (Min. Nilai <?= e((string) $passingScore) ?>)</p>
                                    <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums">Nilai saat ini: <?= $nilaiFa > 0 ? e((string) $nilaiFa) : '—' ?></p>
                                </div>
                            </div>
                        </div>

                        <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5">
                            <h3 class="text-sm font-bold text-[#25292e] dark:text-[#ededed] mb-3">Riwayat Nilai Quiz / Post Test</h3>
                            <?php if (!empty($quizHistory)) : ?>
                            <div class="divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e]">
                                <?php foreach ($quizHistory as $h) :
                                    $val = (float) ($h['score'] ?? ($h['nilai'] ?? 0));
                                    $ok = $val >= $passingScore;
                                    ?>
                                <div class="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                                    <div>
                                        <p class="text-sm font-semibold text-[#25292e] dark:text-[#ededed]">Percobaan <?= e((string) ($h['attempt'] ?? 1)) ?></p>
                                        <?php if (!empty($h['date'])) : ?>
                                        <p class="text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= date('d M Y, H:i', strtotime((string) $h['date'])) ?></p>
                                        <?php endif; ?>
                                    </div>
                                    <span class="text-base font-bold tabular-nums <?= $ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#d71920] dark:text-[#ff5f63]' ?>"><?= e((string) $val) ?></span>
                                </div>
                                <?php endforeach; ?>
                            </div>
                            <?php else : ?>
                            <p class="text-xs text-[#666d75] dark:text-[#8f8f8f]">Belum ada nilai Quiz / Post Test untuk course ini.</p>
                            <?php endif; ?>
                        </div>
                    <?php endif; ?>
                </div>
            </div>

            <!-- RIGHT STICKY SUMMARY RAIL (Desktop) -->
            <aside class="space-y-4 min-w-0 lg:sticky lg:top-[84px] lg:self-start">
                <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 space-y-4">
                    <div>
                        <div class="flex items-center justify-between text-xs mb-1.5">
                            <span class="font-medium text-[#666d75] dark:text-[#8f8f8f]">Progres Pembelajaran</span>
                            <span class="font-bold tabular-nums text-[#25292e] dark:text-[#ededed]"><?= $courseProgress ?>%</span>
                        </div>
                        <div class="h-2 w-full rounded-full bg-[#f3f1ee] dark:bg-[#2e2e2e] overflow-hidden">
                            <div class="h-full rounded-full <?= $courseProgress === 100 ? 'bg-emerald-600' : 'bg-[#d71920]' ?> transition-all" style="width:<?= $courseProgress ?>%"></div>
                        </div>
                        <p class="mt-1.5 text-xs text-[#666d75] dark:text-[#8f8f8f] tabular-nums"><?= $doneMaterialsCount ?> dari <?= $totalMaterialsCount ?> materi selesai</p>
                    </div>

                    <?php if ($nextActionUrl !== '') : ?>
                    <a href="<?= e($nextActionUrl) ?>"
                       class="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-[#d71920] px-4 text-sm font-semibold text-white transition hover:bg-[#b9141b]">
                        <span><?= e($nextActionLabel) ?></span>
                        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
                    </a>
                    <?php elseif ($courseProgress === 100) : ?>
                    <a href="?route=/student/riwayat"
                       class="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700">
                        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">workspace_premium</span>
                        <span>Lihat Riwayat</span>
                    </a>
                    <?php endif; ?>

                    <dl class="space-y-2.5 border-t border-[#f3f1ee] dark:border-[#2e2e2e] pt-3.5 text-xs m-0">
                        <div class="flex items-center justify-between gap-2">
                            <dt class="text-[#666d75] dark:text-[#8f8f8f]">Kategori</dt>
                            <dd class="font-semibold text-[#25292e] dark:text-[#ededed]"><?= e((string) ($course['category'] ?? 'Wajib')) ?></dd>
                        </div>
                        <div class="flex items-center justify-between gap-2">
                            <dt class="text-[#666d75] dark:text-[#8f8f8f]">Jumlah Sesi</dt>
                            <dd class="font-semibold tabular-nums text-[#25292e] dark:text-[#ededed]"><?= $totalSessionsCount ?> sesi</dd>
                        </div>
                        <div class="flex items-center justify-between gap-2">
                            <dt class="text-[#666d75] dark:text-[#8f8f8f]">Post Test</dt>
                            <dd class="font-semibold text-[#25292e] dark:text-[#ededed]"><?= $quizStatus === 'selesai' ? 'Selesai' : ($quizStatus === 'terkunci' ? 'Terkunci' : 'Siap') ?></dd>
                        </div>
                    </dl>
                </section>
            </aside>
        </div>
    </main>

    <?php
    $active_tab = 'course';
    include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php';
    ?>

    <script src="<?= htmlspecialchars(($base_path ?? '') . 'assets/js/DX_LMS_M_Session_List.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Session_List.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <script src="<?= htmlspecialchars(($base_path ?? '') . 'assets/js/DX_LMS_M_Course_Detail.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Course_Detail.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Course_Live_Guard.php'; ?>
</body>

</html>
