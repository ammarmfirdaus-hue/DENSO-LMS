<?php

/**
 * ExamBro Quiz / Pretest / Post Test main page view.
 */

// Resolves the human-readable evaluation type label for the current quiz.
function dlsResolveQuizEvalLabel(array $realQuiz, array $course): string
{
    if (($realQuiz['quiz_type'] ?? '') !== 'module_quiz') {
        return 'Post Test';
    }
    $targetQuizId = (int) ($realQuiz['quiz_id'] ?? 0);
    foreach (($course['sessions'] ?? []) as $cs) {
        if ((int) ($cs['session_quiz']['quiz_id'] ?? 0) === $targetQuizId) {
            return ($cs['session_category'] ?? '') === 'pretest' ? 'Pretest' : 'Quiz Modul';
        }
    }
    return 'Quiz / Evaluasi';
}

// Resolves evaluation label and ExamBro JS configuration from quiz metadata.
function dlsBuildStudentQuizState(array $dlsVars): array
{
    $realQuiz = is_array($dlsVars['realQuiz'] ?? null) ? $dlsVars['realQuiz'] : [];
    $course = is_array($dlsVars['course'] ?? null) ? $dlsVars['course'] : [];
    $quizSession = is_array($dlsVars['quizSession'] ?? null) ? $dlsVars['quizSession'] : [];
    $isRealCourseQuiz = !empty($dlsVars['isRealCourseQuiz']);
    $quizData = is_array($dlsVars['quizData'] ?? null) ? $dlsVars['quizData'] : [];
    $isHistoryMode = !empty($dlsVars['isHistoryMode']);
    $targetQuizId = $dlsVars['targetQuizId'] ?? 0;

    $evalLabel = dlsResolveQuizEvalLabel($realQuiz, $course);

    $isStrictExam = $isRealCourseQuiz && empty($realQuiz['attempt']) && (($realQuiz['status'] ?? '') === 'belum_dimulai');
    $title = $evalLabel . ': ' . ($realQuiz['title'] ?? ($course['title'] ?? ''));
    if ($isHistoryMode) {
        $title = 'Riwayat ' . $title;
    }

    $questions = $quizData['full_questions'] ?? [];
    $coursePublicId = $course['public_id'] ?? publicCourseId($course['id'] ?? '');
    $backUrl = (($course['status'] ?? '') === 'selesai'
        ? '?route=/student/riwayat/detail&id='
        : '?route=/student/course/detail&id=') . urlencode($coursePublicId);

    $attemptData = is_array($realQuiz['attempt'] ?? null) ? $realQuiz['attempt'] : null;
    $isPostTest = ($realQuiz['quiz_type'] ?? '') !== 'module_quiz';
    $attemptReleased = !empty($attemptData['score_released']);
    $attemptPassed = $isPostTest && $attemptReleased && (float) ($attemptData['score'] ?? 0) >= (float) ($realQuiz['passing_score'] ?? 75);
    $draftKey = 'denso_quiz_draft_v1:' . (int) ($_SESSION['student_id'] ?? 0)
        . ':' . (string) ($course['id'] ?? '')
        . ':' . (int) ($realQuiz['quiz_id'] ?? $targetQuizId);

    return [
        'evalLabel' => $evalLabel,
        'title' => $title,
        'isStrictExam' => $isStrictExam,
        'questions' => $questions,
        'totalQuestions' => count($questions),
        'coursePublicId' => $coursePublicId,
        'backUrl' => $backUrl,
        'expiresTimestamp' => !empty($quizSession['expires_at']) ? strtotime((string) $quizSession['expires_at'] . ' UTC') : 0,
        'jsConfig' => [
            'draftKey' => $draftKey,
            'quizError' => (string) ($dlsVars['quizError'] ?? ''),
            'submittedToast' => (($_GET['submitted'] ?? '') === '1'),
            'hasAttempt' => !empty($attemptData),
            'attemptReleased' => $attemptReleased,
            'attemptPassed' => $attemptPassed,
            'isPostTest' => $isPostTest,
            'scoreFormatted' => $attemptReleased ? number_format((float) ($attemptData['score'] ?? 0), 2, ',', '.') : '',
            'evalLabel' => $evalLabel,
            'isStrictExam' => (bool) $isStrictExam,
            'maxViolations' => max(0, (int) ($realQuiz['max_tab_violations'] ?? 3)),
            'serverViolationCount' => max(0, (int) ($quizSession['violation_count'] ?? 0)),
            'examSessionToken' => (string) ($quizSession['session_token'] ?? 'active'),
            'isHistoryMode' => $isHistoryMode,
        ],
    ];
}

// Renders the Student Quiz view.
function dlsRenderViewDxLmsTStudentQuiz(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $basePathStr = (string) ($base_path ?? '');
    $isRealQuizFlag = !empty($isRealCourseQuiz);
    $state = dlsBuildStudentQuizState($dlsVars);
    $pageTitle = 'LMS - ' . e($state['title']);
    $ebLayoutCss = $basePathStr . 'assets/css/pages/DX_LMS_T_Exambro_Layout.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/pages/DX_LMS_T_Exambro_Layout.css');
    $ebPanelsCss = $basePathStr . 'assets/css/pages/DX_LMS_T_Exambro_Panels.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/pages/DX_LMS_T_Exambro_Panels.css');
    $ebDraftsJs = $basePathStr . 'assets/js/pages/exambro/DX_LMS_T_Quiz_Drafts.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/exambro/DX_LMS_T_Quiz_Drafts.js');
    $ebProctorJs = $basePathStr . 'assets/js/pages/exambro/DX_LMS_T_Quiz_Proctoring.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/exambro/DX_LMS_T_Quiz_Proctoring.js');
    $ebRunnerJs = $basePathStr . 'assets/js/pages/exambro/DX_LMS_T_Quiz_Runner.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/pages/exambro/DX_LMS_T_Quiz_Runner.js');
    ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['page_title' => $pageTitle, 'base_path' => $basePathStr, 'skip_head_title' => true]); ?>
    <link rel="stylesheet" href="<?= htmlspecialchars($ebLayoutCss, ENT_QUOTES, 'UTF-8') ?>">
    <link rel="stylesheet" href="<?= htmlspecialchars($ebPanelsCss, ENT_QUOTES, 'UTF-8') ?>">
</head>
<body class="eb-body <?= $state['isStrictExam'] ? 'dls-quiz-protected' : '' ?>">
    <header id="ebTopbar" class="eb-topbar">
        <div class="eb-topbar-inner">
            <div class="eb-topbar-left">
                <a id="examBackLink" href="<?= e($state['backUrl']) ?>" class="eb-exit-btn">
                    <span class="material-symbols-outlined" style="font-size:18px;">arrow_back</span>
                    <span>Keluar</span>
                </a>
            </div>
            <div class="eb-topbar-right">
                <?php if ($state['isStrictExam'] && $state['expiresTimestamp'] > 0) : ?>
                <span id="examCountdownPill" class="eb-pill eb-pill-timer" data-expires="<?= (int) $state['expiresTimestamp'] ?>">
                    <span class="material-symbols-outlined" style="font-size:16px;">timer</span>
                    <span id="examCountdownText">--:--</span>
                </span>
                <?php endif; ?>
                <?php if ($isRealQuizFlag && !empty($realQuiz['questions'])) : ?>
                <span id="examAnsweredBadge" class="eb-pill eb-pill-progress">
                    0 / <?= count($realQuiz['questions']) ?> Terjawab
                </span>
                <?php endif; ?>
            </div>
        </div>
    </header>

    <main class="eb-main">
        <div>
            <?php if ($isRealQuizFlag) :
                dlsRenderPartial('Student/Learning/partials/quiz/DX_LMS_T_Quiz_Real', [
                    'evalLabel' => $state['evalLabel'],
                    'quizError' => $quizError ?? null,
                    'backUrl' => $state['backUrl'],
                    'realQuiz' => $realQuiz ?? [],
                    'targetQuizId' => $targetQuizId ?? '',
                    'coursePublicId' => $state['coursePublicId'],
                    'quizSession' => $quizSession ?? [],
                    'submittedAnswers' => $submittedAnswers ?? [],
                ]);
            else :
                dlsRenderPartial('Student/Learning/partials/quiz/DX_LMS_T_Quiz_Legacy', [
                    'isHistoryMode' => !empty($isHistoryMode),
                    'historyAttempt' => $historyAttempt ?? [],
                    'totalQuestions' => $state['totalQuestions'],
                    'type' => $type ?? 'quiz',
                    'questions' => $state['questions'],
                    'backUrl' => $state['backUrl'],
                ]);
            endif; ?>
        </div>
    </main>

    <?php if ($state['isStrictExam']) : ?>
    <script src="<?= e($basePathStr . 'assets/js/services/DX_LMS_M_Quiz_Protection.js') ?>" defer></script>
    <?php endif; ?>
    <script type="application/json" id="dlsQuizConfig"><?= json_encode($state['jsConfig'], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?></script>
    <script src="assets/js/vendor/DX_LMS_M_SweetAlert2.min.js" defer></script>
    <script src="assets/js/utils/DX_LMS_M_Helpers.js" defer></script>
    <script src="<?= htmlspecialchars($ebDraftsJs, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <script src="<?= htmlspecialchars($ebProctorJs, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <script src="<?= htmlspecialchars($ebRunnerJs, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php dlsRenderComponent('DX_LMS_M_Course_Live_Guard', ['course' => $course ?? []]); ?>
</body>
</html>
    <?php
}
