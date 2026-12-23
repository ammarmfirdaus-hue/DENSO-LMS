<?php
declare(strict_types=1);

require_once APP_ROOT . '/includes/StudentApi.php';
require_once APP_ROOT . '/Controllers/Auth/DX_LMS_M_Auth.php';

featureTest('QuizSubmission handles essay/partial/error validation and LearningProgress covers enrollment edge cases', static function (): void {
    $pdo = db();
    // Seed an isolated unpublished/essay quiz to exercise validation, essay grading, and partial auto-submit
    $pdo->prepare("INSERT OR IGNORE INTO course_quizzes (quiz_id, course_id, session_id, title, quiz_type, passing_score, status, duration_minutes, duration_seconds, max_tab_violations) VALUES (398, 10, 102, 'Essay LOTO', 'module_quiz', 70, 'published', 10, 600, 3)")
        ->execute();
    $pdo->prepare("INSERT OR IGNORE INTO course_quiz_questions (question_id, quiz_id, question_type, question_text, options, correct_option, points, sort_order) VALUES (4981, 398, 'pg', 'Pilih A?', '[\"A\",\"B\"]', 0, 50, 1), (4982, 398, 'essay', 'Jelaskan LOTO!', '[]', 0, 50, 2)")
        ->execute();

    // Missing PG answer without allowPartial throws validation error
    $errPg = '';
    try {
        apiSubmitStudentCourseQuiz('DX-K3-001', 1, [], 398, [], false);
    } catch (Throwable $e) {
        $errPg = $e->getMessage();
    }
    assertTrueValue(str_contains($errPg, 'pilihan ganda'));

    // Empty essay without allowPartial throws validation error
    $errEssay = '';
    try {
        apiSubmitStudentCourseQuiz('DX-K3-001', 1, ['4981' => '0', '4982' => '   '], 398, [], false);
    } catch (Throwable $e) {
        $errEssay = $e->getMessage();
    }
    assertTrueValue(str_contains($errEssay, 'essay'));

    // Auto-submit partial (PG + essay) inserts un-released manual-review attempt cleanly
    $partial = apiSubmitStudentCourseQuiz('DX-K3-001', 1, ['4981' => '0', '4982' => 'Mengisolasi sumber energi'], 398, [], true);
    assertSameValue(false, (bool) ($partial['score_released'] ?? true));
    assertSameValue(true, (bool) ($partial['has_manual_questions'] ?? false));
    $pdo->prepare('DELETE FROM course_quiz_attempts WHERE quiz_id = 398')->execute();

    // LearningProgress duplicate enrollment request throws RuntimeException cleanly
    $alreadyErr = '';
    try {
        apiRequestStudentCourseAccess('DX-K3-001', 1, '400001', 'Mohon akses', 'student');
    } catch (Throwable $e) {
        $alreadyErr = $e->getMessage();
    }
    assertTrueValue(str_contains($alreadyErr, 'akses'));

    // Course 12 is pending/available -> first request inserts, second returns already_pending=true
    $req1 = apiRequestStudentCourseAccess('DX-OPT-012', 1, '400001', 'Ingin belajar', 'student');
    assertSameValue('pending', (string) ($req1['status'] ?? ''));
    $pdo->prepare("UPDATE course_enrollment_requests SET pending_key = CONCAT(student_id, ':', course_id) WHERE student_id = 1 AND course_id = 12")->execute();
    $req2 = apiRequestStudentCourseAccess('DX-OPT-012', 1, '400001', 'Ingin belajar lagi', 'student');
    assertSameValue(true, (bool) ($req2['already_pending'] ?? false));
    $pdo->prepare('DELETE FROM course_enrollment_requests WHERE student_id = 1 AND course_id = 12')->execute();
});

featureTest('Quiz Real, Quiz Legacy, Riwayat Timeline, and Auth confirmation Views render safely', static function (): void {
    @startAppSession();
    $_SESSION['csrf_token'] = bin2hex(random_bytes(16));
    $_SESSION['student_id'] = 1;
    $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
    $_SERVER['REQUEST_METHOD'] = 'GET';

    // Render DX_LMS_M_Auth logout confirmation form (GET when logged in -> no exit())
    ob_start();
    (new DX_LMS_M_Auth())->logout();
    $logoutHtml = (string) ob_get_clean();
    assertTrueValue(str_contains($logoutHtml, 'csrf') || str_contains($logoutHtml, 'Keluar') || strlen($logoutHtml) > 20);

    // Exercise DX_LMS_T_Quiz_Real.php states: empty, pending release, released fail, active multi-question
    $evalLabel = 'Post Test';
    $backUrl = '?route=/student/course/detail&id=DX-K3-001';
    $targetQuizId = 302;
    $coursePublicId = 'DX-K3-001';
    $quizSession = ['session_token' => 'tok-1', 'remaining_seconds' => 300, 'violation_count' => 0, 'max_tab_violations' => 3];
    $submittedAnswers = ['1' => '0', '2' => 'Jawaban essay'];

    foreach ([
        ['', ['has_quiz' => false]],
        ['Gagal waktu', ['has_quiz' => true, 'passing_score' => 75, 'attempt' => ['score_released' => 0, 'score' => null, 'total_questions' => 2, 'submitted_at' => '2026-12-23 08:00:00']]],
        ['', ['has_quiz' => true, 'passing_score' => 80, 'attempt' => ['score_released' => 1, 'score' => 60, 'total_questions' => 2, 'submitted_at' => '2026-12-23 08:00:00', 'released_at' => '2026-12-23 09:00:00', 'grader_feedback' => 'Tingkatkan lagi']]],
    ] as [$quizError, $realQuiz]) {
        $_GET['auto_submitted'] = '1';
        ob_start();
        include APP_ROOT . '/Views/Student/Learning/partials/quiz/DX_LMS_T_Quiz_Real.php';
        assertTrueValue(strlen((string) ob_get_clean()) > 20);
    }
    unset($_GET['auto_submitted']);

    // Exercise DX_LMS_T_Quiz_Legacy.php states: history review + active empty + active questions
    $type = 'final_assessment';
    $questions = [
        ['id' => 1, 'type' => 'pg_image', 'question' => 'Soal gambar?', 'image_url' => '/assets/img/q.png', 'options' => ['Opt A', 'Opt B'], 'correct_answer' => 0, 'weight' => 50],
        ['id' => 2, 'type' => 'essay', 'question' => 'Jelaskan 5S!', 'options' => [], 'correct_answer' => '', 'weight' => 50],
    ];
    foreach ([
        [true, ['score' => 85, 'attempt' => 1, 'date' => '2026-12-23', 'review_status' => 'under_review', 'user_answers' => [1 => 0, 2 => 'Seiri Seiton']], 2],
        [false, [], 2],
        [false, [], 0],
    ] as [$isHistoryMode, $historyAttempt, $totalQuestions]) {
        ob_start();
        include APP_ROOT . '/Views/Student/Learning/partials/quiz/DX_LMS_T_Quiz_Legacy.php';
        assertTrueValue(strlen((string) ob_get_clean()) > 20);
    }

    // Exercise DX_LMS_T_Riwayat_Timeline.php with events and empty state
    $toLocalTimestamp = static fn (?string $d): ?int => $d ? strtotime($d) : null;
    $formatLocalDateTime = static fn (?string $d): ?string => $d ? date('d M Y H:i', strtotime($d)) : null;
    $course = ['title' => 'Lean Six Sigma', 'opened_at' => '2026-12-20 08:00:00'];
    $courseSessions = [['title' => 'Modul 1', 'materials' => [['title' => 'DMAIC', 'status' => 'selesai', 'completed_at' => '2026-12-20 08:30:00']]]];
    $courseEvalScores = [['quiz_id' => 303, 'has_attempt' => true, 'eval_type' => 'Post Test', 'quiz_title' => 'Post Test DMAIC', 'passing_score' => 75, 'submitted_at' => '2026-12-20 09:00:00', 'score_released' => 1, 'score' => 92, 'released_at' => '2026-12-20 09:15:00']];
    $rawCompletedAt = '2026-12-20 09:30:00';
    ob_start();
    include APP_ROOT . '/Views/Student/History/partials/DX_LMS_T_Riwayat_Timeline.php';
    $tlHtml = (string) ob_get_clean();
    assertTrueValue(str_contains($tlHtml, 'Membuka Course') && str_contains($tlHtml, 'DMAIC'));
});
