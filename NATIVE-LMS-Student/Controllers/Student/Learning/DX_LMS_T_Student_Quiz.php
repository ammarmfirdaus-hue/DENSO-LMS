<?php

// Handles quiz/assessment delivery, server-side timers, focus-violation logging, and attempt submission.
class DxLmsTStudentQuiz extends DxLmsMController
{
    private const QUIZ_ROUTE_PREFIX = '?route=/student/quiz&id=';

    private function collectUploadedAnswerFiles(): array
    {
        $uploadedFiles = [];
        if (empty($_FILES['answer_files']['name']) || !is_array($_FILES['answer_files']['name'])) {
            return $uploadedFiles;
        }
        foreach ($_FILES['answer_files']['name'] as $qKey => $fName) {
            $uploadedFiles[(string) $qKey] = [
                'name' => $fName,
                'type' => $_FILES['answer_files']['type'][$qKey] ?? '',
                'tmp_name' => $_FILES['answer_files']['tmp_name'][$qKey] ?? '',
                'error' => $_FILES['answer_files']['error'][$qKey] ?? UPLOAD_ERR_NO_FILE,
                'size' => $_FILES['answer_files']['size'][$qKey] ?? 0,
            ];
        }
        return $uploadedFiles;
    }

    private function isServerViolationCountExceeded(string $quizToken, int $studentId, array $targetQuizMeta): bool
    {
        if ($quizToken === '' || !preg_match('/^[a-f0-9-]{36}$/i', $quizToken)) {
            return false;
        }
        $maxAllowedViol = max(0, (int) ($targetQuizMeta['max_tab_violations'] ?? 3));
        $svStmt = db()->prepare('SELECT COALESCE(violation_count, 0) AS violation_count FROM course_quiz_attempt_sessions WHERE session_token=:t AND student_id=:sid LIMIT 1');
        $svStmt->execute(['t' => $quizToken, 'sid' => $studentId]);
        $svRow = $svStmt->fetch();
        return $svRow && ((int) $svRow['violation_count']) > $maxAllowedViol;
    }

    private function buildQuizRedirectUrl(string $publicId, ?int $targetQuizId, bool $isAutoSubmit): string
    {
        $quizIdQuery = $targetQuizId ? '&quiz_id=' . $targetQuizId : '';
        $autoFlag = $isAutoSubmit ? '&auto_submitted=1' : '&submitted=1';
        return self::QUIZ_ROUTE_PREFIX . rawurlencode($publicId) . '&type=quiz' . $quizIdQuery . $autoFlag;
    }

    private function assertQuizPostCsrfAndPublishStatus(string $id, int $studentId): void
    {
        if (!verifyCsrf()) {
            renderStudentErrorPage(
                403,
                'Permintaan Tidak Valid',
                'Token keamanan formulir telah kedaluwarsa atau tidak valid. Muat ulang halaman lalu coba kembali.'
            );
        }
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Student_Api.php';
        $postAction = (string) ($_GET['action'] ?? ($_POST['action'] ?? ''));
        if ($postAction === 'record_violation') {
            $vToken = is_string($_POST['_quiz_session'] ?? null) ? $_POST['_quiz_session'] : '';
            $vType = is_string($_POST['violation_type'] ?? null) ? $_POST['violation_type'] : 'focus_lost';
            $vReason = is_string($_POST['reason'] ?? null) ? $_POST['reason'] : '';
            jsonResponse(apiRecordStudentQuizViolation($vToken, $studentId, $vType, $vReason), 200);
        }
        $pubStatus = apiGetCoursePublishStatus($id);
        if ($pubStatus['found'] && !$pubStatus['published']) {
            $titleParam = $pubStatus['title'] !== '' ? '&course_title=' . rawurlencode($pubStatus['title']) : '';
            redirectTo('?route=/student/courses&course_unpublished=1' . $titleParam, 303);
        }
    }

    private function handleRealQuizPost(string $id, array $course, ?int $targetQuizId, array $submittedAnswers): void
    {
        $studentId = (int) ($_SESSION['student_id'] ?? 0);
        $this->assertQuizPostCsrfAndPublishStatus($id, $studentId);
        $targetQuizMeta = apiStudentCourseQuizDetails($id, $studentId, $targetQuizId);
        $quizToken = is_string($_POST['_quiz_session'] ?? null) ? $_POST['_quiz_session'] : '';
        $shouldValidateTimer = (!empty($targetQuizMeta['has_quiz']) && $quizToken !== '')
            || (($targetQuizMeta['quiz_type'] ?? 'post_test') !== 'module_quiz');
        if ($shouldValidateTimer) {
            apiValidateStudentQuizTimer($quizToken, $studentId);
        }
        $uploadedFiles = $this->collectUploadedAnswerFiles();
        $isAutoSubmit = $this->isServerViolationCountExceeded($quizToken, $studentId, $targetQuizMeta ?? [])
            || ((string) ($_POST['auto_submit'] ?? '0') === '1');
        apiSubmitStudentCourseQuiz($id, $studentId, $submittedAnswers, $targetQuizId, $uploadedFiles, $isAutoSubmit);
        if ($quizToken !== '') {
            apiFinishStudentQuizSession($quizToken, $studentId);
        }
        redirectTo($this->buildQuizRedirectUrl((string) $course['public_id'], $targetQuizId, $isAutoSubmit), 303);
    }

    private function recoverRealQuizOnError(string $id, int $studentId, ?int $targetQuizId): array
    {
        try {
            $realQuiz = apiStudentCourseQuizDetails($id, $studentId, $targetQuizId);
            $quizSession = null;
            if (!empty($realQuiz['has_quiz']) && ($realQuiz['status'] ?? '') === 'belum_dimulai' && empty($realQuiz['attempt'])) {
                $quizSession = apiStartStudentCourseQuiz($id, $studentId, $targetQuizId);
            }
            return [$realQuiz, $quizSession];
        } catch (Throwable $reloadError) {
            error_log('Student quiz reload failed: ' . $reloadError->getMessage());
            return [null, null];
        }
    }

    private function loadRealCourseQuizState(string $id, array $course, ?int $targetQuizId, array &$submittedAnswers, string &$quizError): array
    {
        $realQuiz = null;
        $quizSession = null;
        $studentId = (int) ($_SESSION['student_id'] ?? 0);
        try {
            if ($_SERVER['REQUEST_METHOD'] === 'POST') {
                $this->handleRealQuizPost($id, $course, $targetQuizId, $submittedAnswers);
            }
            $realQuiz = apiStudentCourseQuizDetails($id, $studentId, $targetQuizId);
            if (!empty($realQuiz['has_quiz']) && ($realQuiz['status'] ?? '') === 'belum_dimulai' && empty($realQuiz['attempt'])) {
                $quizSession = apiStartStudentCourseQuiz($id, $studentId, $targetQuizId);
                $maxAllowedOnLoad = max(0, (int) ($realQuiz['max_tab_violations'] ?? 3));
                if ($quizSession && ((int) ($quizSession['violation_count'] ?? 0)) > $maxAllowedOnLoad) {
                    apiSubmitStudentCourseQuiz($id, $studentId, [], $targetQuizId, [], true);
                    apiFinishStudentQuizSession((string) $quizSession['session_token'], $studentId);
                    redirectTo($this->buildQuizRedirectUrl((string) $course['public_id'], $targetQuizId, true), 303);
                }
            }
        } catch (DlsTestJsonExitException $testExit) {
            throw $testExit;
        } catch (PDOException $error) {
            error_log('Student quiz database error: ' . $error->getMessage());
            $quizError = 'Quiz belum dapat dimuat atau disimpan. Coba lagi sebentar.';
            $submittedAnswers = [];
            $realQuiz = null;
        } catch (RuntimeException $error) {
            $quizError = $error->getMessage();
            $submittedAnswers = [];
            [$realQuiz, $quizSession] = $this->recoverRealQuizOnError($id, $studentId, $targetQuizId);
        }
        $realQuiz = $realQuiz ?: ['has_quiz' => false, 'status' => 'terkunci', 'questions' => [], 'question_count' => 0, 'attempt' => null];
        $quizData = [
            'title' => $realQuiz['title'] ?? 'Quiz Course',
            'description' => $realQuiz['description'] ?? '',
            'passing_score' => $realQuiz['passing_score'] ?? 75,
            'status' => $realQuiz['status'] ?? 'terkunci',
            'full_questions' => $realQuiz['questions'] ?? [],
            'has_quiz' => $realQuiz['has_quiz'] ?? false,
            'all_materials_completed' => $realQuiz['all_materials_completed'] ?? false,
        ];
        return [$realQuiz, $quizData, $quizSession];
    }

    private function areCourseSessionsCompleted(array $sessions): bool
    {
        if (empty($sessions)) {
            return false;
        }
        foreach ($sessions as $s) {
            if (($s['status'] ?? '') !== 'selesai') {
                return false;
            }
        }
        return true;
    }

    private function loadLegacyQuestionPayloads(array $quizData): array
    {
        $bank = DxLmsMStudentData::getQuestionBank();
        $fullQuestions = [];
        foreach (($quizData['questions'] ?? []) as $qId) {
            if (isset($bank[$qId])) {
                $fullQuestions[] = $bank[$qId];
            }
        }
        usort($fullQuestions, static function (array $a, array $b): int {
            $isEssayA = in_array($a['type'], ['essay', 'essay_image'], true) ? 1 : 0;
            $isEssayB = in_array($b['type'], ['essay', 'essay_image'], true) ? 1 : 0;
            return $isEssayA === $isEssayB ? ($a['id'] <=> $b['id']) : ($isEssayA <=> $isEssayB);
        });
        return $fullQuestions;
    }

    private function buildSyntheticAttemptAnswers(array $fullQuestions): array
    {
        $userAnswers = [];
        foreach ($fullQuestions as $q) {
            $isPg = $q['type'] === 'pg' || $q['type'] === 'pg_image';
            if ($isPg) {
                $userAnswers[$q['id']] = random_int(1, 10) > 2 ? $q['correct_answer'] : 'A';
            } else {
                $userAnswers[$q['id']] = 'Ini adalah jawaban essay dari student.';
            }
        }
        return $userAnswers;
    }

    private function findLegacyHistoryAttempt(array $quizData, array $fullQuestions, ?int $attemptId): array
    {
        if ($attemptId === null || empty($quizData['history'])) {
            return [false, null];
        }
        foreach ($quizData['history'] as $hist) {
            if (($hist['attempt'] ?? null) !== $attemptId) {
                continue;
            }
            if (!isset($hist['user_answers'])) {
                $hist['user_answers'] = $this->buildSyntheticAttemptAnswers($fullQuestions);
                $hist['review_status'] = 'under_review';
            }
            return [true, $hist];
        }
        return [false, null];
    }

    private function prepareQuizDeliveryState(string $id, string $type, array $course, ?int $targetQuizId, ?int $attemptId, array &$submittedAnswers, string &$quizError): array
    {
        $isRealCourseQuiz = $type === 'quiz' && !empty($course['is_live']);
        $realQuiz = null;
        $quizSession = null;
        $quizData = $type === 'quiz' ? $course['quiz'] : $course['final_assessment'];

        if ($isRealCourseQuiz) {
            [$realQuiz, $quizData, $quizSession] = $this->loadRealCourseQuizState($id, $course, $targetQuizId, $submittedAnswers, $quizError);
        }

        $allSessionsCompleted = $this->areCourseSessionsCompleted($course['sessions'] ?? []);
        $isLegacyFinalLocked = $type === 'final_assessment' && $quizData && $quizData['status'] === 'terkunci';
        if ($isLegacyFinalLocked && $allSessionsCompleted && (empty($course['quiz']['has_quiz']) || $course['quiz']['status'] === 'selesai')) {
            $quizData['status'] = 'belum_dimulai';
        }
        if (!$isRealCourseQuiz && (!$quizData || $quizData['status'] === 'terkunci')) {
            redirectTo('?route=/student/course/detail&id=' . urlencode($id));
        }

        $isHistoryMode = $isRealCourseQuiz && !empty($realQuiz['attempt']);
        $historyAttempt = $isHistoryMode ? $realQuiz['attempt'] : null;
        if (!$isRealCourseQuiz) {
            $fullQuestions = $this->loadLegacyQuestionPayloads($quizData);
            $quizData['full_questions'] = $fullQuestions;
            [$isHistoryMode, $historyAttempt] = $this->findLegacyHistoryAttempt($quizData, $fullQuestions, $attemptId);
        }

        return [$quizData, $isHistoryMode, $historyAttempt, $isRealCourseQuiz, $realQuiz, $quizSession];
    }

    // Serves active quizzes or read-only attempt reviews; handles submission, file uploads, and violation beacons on POST.
    public function index()
    {
        startAppSession();
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        header('Pragma: no-cache');
        header('Expires: 0');

        $id = resolveCourseId($_GET['id'] ?? '');
        $type = $_GET['type'] ?? 'quiz';
        $quizIdRaw = $_GET['quiz_id'] ?? ($_POST['quiz_id'] ?? null);
        $targetQuizId = is_string($quizIdRaw) && ctype_digit($quizIdRaw) && (int) $quizIdRaw > 0 ? (int) $quizIdRaw : null;
        $attemptRaw = $_GET['attempt'] ?? null;
        if (!is_string($id) || $id === '' || !is_string($type) || !in_array($type, ['quiz', 'final_assessment'], true)) {
            redirectTo('?route=/student/courses');
        }
        $attemptId = is_string($attemptRaw) && ctype_digit($attemptRaw) ? (int) $attemptRaw : null;
        $course = $this->loadAccessibleCourseOrRedirect($id);

        $quizError = '';
        $submittedAnswers = is_array($_POST['answers'] ?? null) ? $_POST['answers'] : [];
        [$quizData, $isHistoryMode, $historyAttempt, $isRealCourseQuiz, $realQuiz, $quizSession] = $this->prepareQuizDeliveryState(
            $id,
            $type,
            $course,
            $targetQuizId,
            $attemptId,
            $submittedAnswers,
            $quizError
        );

        $this->view('DX_LMS_T_Student_Quiz', [
            'course' => $course,
            'session' => null,
            'quizData' => $quizData,
            'type' => $type,
            'isHistoryMode' => $isHistoryMode,
            'historyAttempt' => $historyAttempt,
            'isRealCourseQuiz' => $isRealCourseQuiz,
            'realQuiz' => $realQuiz,
            'quizError' => $quizError,
            'submittedAnswers' => $submittedAnswers,
            'quizSession' => $quizSession,
            'targetQuizId' => $targetQuizId,
        ]);
    }
}
