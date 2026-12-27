<?php
/** Pengaturan properti basis evaluasi diturunkan oleh Pengontrol (Controller).
 * @var mixed $realQuiz
 * @var mixed $course
 * @var mixed $quizSession
 * @var bool $isRealCourseQuiz
 * @var mixed $quizData
 * @var bool $isHistoryMode
 * @var string|int $targetQuizId
 * @var ?string $quizError
 * @var string $base_path
 */

$evalLabel = 'Post Test';
if (!empty($realQuiz['quiz_type']) && $realQuiz['quiz_type'] === 'module_quiz') {
    $evalLabel = 'Quiz / Evaluasi';
    foreach (($course['sessions'] ?? []) as $cs) {
        if ((int) ($cs['session_quiz']['quiz_id'] ?? 0) === (int) ($realQuiz['quiz_id'] ?? 0)) {
            $evalLabel = ($cs['session_category'] ?? '') === 'pretest' ? 'Pretest' : 'Quiz Modul';
            break;
        }
    }
}
$serverViolationCount = max(0, (int) ($quizSession['violation_count'] ?? 0));
$isPostTest = $evalLabel === 'Post Test';
$isStrictExam = $isRealCourseQuiz && empty($realQuiz['attempt']) && (($realQuiz['status'] ?? '') === 'belum_dimulai');
$maxTabViolations = max(0, (int) ($realQuiz['max_tab_violations'] ?? 3));
$title = $evalLabel . ': ' . ($realQuiz['title'] ?? $course['title']);

$questions = $quizData['full_questions'] ?? [];
$totalQuestions = count($questions);
$totalBobot = 0;
foreach ($questions as $q) {
    $totalBobot += $q['weight'] ?? 0;
}
$quizProtectionEnabled = $isStrictExam;
$coursePublicId = $course['public_id'] ?? publicCourseId($course['id'] ?? '');

$backUrl =
    $course['status'] === 'selesai'
        ? '?route=/student/riwayat/detail&id=' . urlencode($coursePublicId)
        : '?route=/student/course/detail&id=' . urlencode($coursePublicId);

if ($isHistoryMode) {
    $title = 'Riwayat ' . $title;
}

$expiresTimestamp = !empty($quizSession['expires_at']) ? strtotime((string) $quizSession['expires_at'] . ' UTC') : 0;
$draftKey = 'denso_quiz_draft_v1:' . (int) ($_SESSION['student_id'] ?? 0) . ':' . (string) ($course['id'] ?? '') . ':' . (int) ($realQuiz['quiz_id'] ?? ($targetQuizId ?? 0));
$attemptData = is_array($realQuiz['attempt'] ?? null) ? $realQuiz['attempt'] : null;
$attemptReleased = !empty($attemptData['score_released']);
$attemptPassed = $attemptReleased && (float) ($attemptData['score'] ?? 0) >= (float) ($realQuiz['passing_score'] ?? 75);
$quizJsConfig = [
    'draftKey' => $draftKey,
    'quizError' => (string) ($quizError ?? ''),
    'submittedToast' => (($_GET['submitted'] ?? '') === '1'),
    'hasAttempt' => !empty($attemptData),
    'attemptReleased' => $attemptReleased,
    'attemptPassed' => $attemptPassed,
    'scoreFormatted' => $attemptReleased ? number_format((float) ($attemptData['score'] ?? 0), 2, ',', '.') : '',
    'evalLabel' => $evalLabel,
    'isStrictExam' => (bool) $isStrictExam,
    'maxViolations' => (int) $maxTabViolations,
    'serverViolationCount' => (int) $serverViolationCount,
    'examSessionToken' => (string) ($quizSession['session_token'] ?? 'active'),
    'isHistoryMode' => (bool) $isHistoryMode,
];
?>
<!DOCTYPE html>
<html lang="id">

<head>
    <?php
    $page_title = 'LMS - ' . e($title);
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php';
    $ebLayoutCss = ($base_path ?? '') . 'assets/css/pages/exambro-layout.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/pages/exambro-layout.css');
    $ebPanelsCss = ($base_path ?? '') . 'assets/css/pages/exambro-panels.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/pages/exambro-panels.css');
    ?>
    <link rel="stylesheet" href="<?= htmlspecialchars($ebLayoutCss, ENT_QUOTES, 'UTF-8') ?>">
    <link rel="stylesheet" href="<?= htmlspecialchars($ebPanelsCss, ENT_QUOTES, 'UTF-8') ?>">
</head>

<body class="eb-body <?= $quizProtectionEnabled ? 'dls-quiz-protected' : '' ?>">
    <header id="ebTopbar" class="eb-topbar">
        <div class="eb-topbar-inner">
            <div class="eb-topbar-left">
                <a id="examBackLink" href="<?= e($backUrl) ?>" class="eb-exit-btn">
                    <span class="material-symbols-outlined" style="font-size:18px;">arrow_back</span>
                    <span>Keluar</span>
                </a>
            </div>
            <div class="eb-topbar-right">
                <?php if ($isStrictExam && $expiresTimestamp > 0) : ?>
                <span id="examCountdownPill" class="eb-pill eb-pill-timer" data-expires="<?= (int) $expiresTimestamp ?>">
                    <span class="material-symbols-outlined" style="font-size:16px;">timer</span>
                    <span id="examCountdownText">--:--</span>
                </span>
                <?php endif; ?>
                <?php if ($isRealCourseQuiz && !empty($realQuiz['questions'])) : ?>
                <span id="examAnsweredBadge" class="eb-pill eb-pill-progress">
                    0 / <?= count($realQuiz['questions']) ?> Terjawab
                </span>
                <?php endif; ?>
            </div>
        </div>
    </header>

    <main class="eb-main">
        <div>
            <?php if ($isRealCourseQuiz) : ?>
                <?php include APP_ROOT . '/Views/Student/Learning/partials/quiz/DX_LMS_T_Quiz_Real.php'; ?>
            <?php else : ?>
                <?php include APP_ROOT . '/Views/Student/Learning/partials/quiz/DX_LMS_T_Quiz_Legacy.php'; ?>
            <?php endif; ?>
        </div>
    </main>

    <?php if ($quizProtectionEnabled) : ?>
    <script src="<?= e($base_path . 'assets/js/DX_LMS_M_Quiz_Protection.js') ?>" defer></script>
    <?php endif; ?>
    <script type="application/json" id="dlsQuizConfig"><?= json_encode($quizJsConfig, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>
    <script src="assets/js/DX_LMS_M_SweetAlert2.min.js" defer></script>
    <script src="assets/js/DX_LMS_M_Helpers.js" defer></script>
    <?php
    $ebDraftsJs = ($base_path ?? '') . 'assets/js/pages/exambro/DX_LMS_T_Quiz_Drafts.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/exambro/DX_LMS_T_Quiz_Drafts.js');
    $ebProctorJs = ($base_path ?? '') . 'assets/js/pages/exambro/DX_LMS_T_Quiz_Proctoring.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/exambro/DX_LMS_T_Quiz_Proctoring.js');
    $ebRunnerJs = ($base_path ?? '') . 'assets/js/pages/exambro/DX_LMS_T_Quiz_Runner.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/exambro/DX_LMS_T_Quiz_Runner.js');
    ?>
    <script src="<?= htmlspecialchars($ebDraftsJs, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <script src="<?= htmlspecialchars($ebProctorJs, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <script src="<?= htmlspecialchars($ebRunnerJs, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Course_Live_Guard.php'; ?>

</body>

</html>
