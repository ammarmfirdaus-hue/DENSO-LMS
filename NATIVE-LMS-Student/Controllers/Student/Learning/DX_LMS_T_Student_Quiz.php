<?php

// Handles quiz/assessment delivery, server-side timers, focus-violation logging, and attempt submission.
class DX_LMS_T_Student_Quiz extends DX_LMS_M_Controller
{
    // Serves active quizzes or read-only attempt reviews; handles submission, file uploads, and violation beacons on POST.
    public function index()
    {
        startAppSession();
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        header('Pragma: no-cache');
        header('Expires: 0');

        $publicCourseId = $_GET['id'] ?? '';
        $id = resolveCourseId($publicCourseId);
        $rawSessionId = $_GET['session_id'] ?? '';
        $sessionId = resolveSessionId($rawSessionId) ?? '';
        $type = $_GET['type'] ?? 'quiz'; // Evaluation mode: quiz or final_assessment.
        $quizIdRaw = $_GET['quiz_id'] ?? ($_POST['quiz_id'] ?? null);
        $targetQuizId = is_string($quizIdRaw) && ctype_digit($quizIdRaw) && (int) $quizIdRaw > 0 ? (int) $quizIdRaw : null;
        $attemptRaw = $_GET['attempt'] ?? null;
        if (!is_string($id) || $id === '' || !is_string($type) || !in_array($type, ['quiz', 'final_assessment'], true)) {
            redirectTo('?route=/student/courses');
        }
        $attemptId = is_string($attemptRaw) && ctype_digit($attemptRaw) ? (int) $attemptRaw : null;
        $course = $this->loadAccessibleCourseOrRedirect((string) $id);

        $quizData = null;
        $session = null;
        $isRealCourseQuiz = $type === 'quiz' && !empty($course['is_live']);
        $quizError = '';
        $submittedAnswers = is_array($_POST['answers'] ?? null) ? $_POST['answers'] : [];
        $realQuiz = null;
        $quizSession = null;

        if ($type === 'quiz') {
            $quizData = $course['quiz'];
        } elseif ($type === 'final_assessment') {
            $quizData = $course['final_assessment'];
        }

        if ($isRealCourseQuiz) {
            try {
                if ($_SERVER['REQUEST_METHOD'] === 'POST') {
                    if (!verifyCsrf()) {
                        http_response_code(403);
                        exit('Permintaan tidak valid. Muat ulang halaman lalu coba kembali.');
                    }
                    require_once APP_ROOT . '/includes/StudentApi.php';
                    $postAction = (string) ($_GET['action'] ?? ($_POST['action'] ?? ''));
                    if ($postAction === 'record_violation') {
                        $vToken = is_string($_POST['_quiz_session'] ?? null) ? $_POST['_quiz_session'] : '';
                        $vType = is_string($_POST['violation_type'] ?? null) ? $_POST['violation_type'] : 'focus_lost';
                        $vReason = is_string($_POST['reason'] ?? null) ? $_POST['reason'] : '';
                        $vResult = apiRecordStudentQuizViolation($vToken, (int) ($_SESSION['student_id'] ?? 0), $vType, $vReason);
                        jsonResponse($vResult, 200);
                    }
                    $pubStatus = apiGetCoursePublishStatus((string) $id);
                    if ($pubStatus['found'] && !$pubStatus['published']) {
                        $titleParam = $pubStatus['title'] !== '' ? '&course_title=' . rawurlencode($pubStatus['title']) : '';
                        redirectTo('?route=/student/courses&course_unpublished=1' . $titleParam, 303);
                    }
                    $targetQuizMeta = apiStudentCourseQuizDetails($id, (int) ($_SESSION['student_id'] ?? 0), $targetQuizId);
                    $hasQuizSessionCheck = !empty($targetQuizMeta['has_quiz']);
                    $quizToken = is_string($_POST['_quiz_session'] ?? null) ? $_POST['_quiz_session'] : '';
                    if ($hasQuizSessionCheck && $quizToken !== '') {
                        apiValidateStudentQuizTimer($quizToken, (int) ($_SESSION['student_id'] ?? 0));
                    } elseif (($targetQuizMeta['quiz_type'] ?? 'post_test') !== 'module_quiz') {
                        apiValidateStudentQuizTimer($quizToken, (int) ($_SESSION['student_id'] ?? 0));
                    }
                    $uploadedFiles = [];
                    if (!empty($_FILES['answer_files']['name']) && is_array($_FILES['answer_files']['name'])) {
                        foreach ($_FILES['answer_files']['name'] as $qKey => $fName) {
                            $uploadedFiles[(string) $qKey] = [
                                'name' => $fName,
                                'type' => $_FILES['answer_files']['type'][$qKey] ?? '',
                                'tmp_name' => $_FILES['answer_files']['tmp_name'][$qKey] ?? '',
                                'error' => $_FILES['answer_files']['error'][$qKey] ?? UPLOAD_ERR_NO_FILE,
                                'size' => $_FILES['answer_files']['size'][$qKey] ?? 0,
                            ];
                        }
                    }
                    $maxAllowedViol = max(0, (int) ($targetQuizMeta['max_tab_violations'] ?? 3));
                    $serverViolExceeded = false;
                    if ($quizToken !== '' && preg_match('/^[a-f0-9-]{36}$/i', $quizToken)) {
                        $svStmt = db()->prepare('SELECT COALESCE(violation_count, 0) AS violation_count FROM course_quiz_attempt_sessions WHERE session_token=:t AND student_id=:sid LIMIT 1');
                        $svStmt->execute(['t' => $quizToken, 'sid' => (int) ($_SESSION['student_id'] ?? 0)]);
                        $svRow = $svStmt->fetch();
                        if ($svRow && ((int) $svRow['violation_count']) > $maxAllowedViol) {
                            $serverViolExceeded = true;
                        }
                    }
                    $isAutoSubmit = $serverViolExceeded || ((string) ($_POST['auto_submit'] ?? '0') === '1');
                    apiSubmitStudentCourseQuiz($id, (int) ($_SESSION['student_id'] ?? 0), $submittedAnswers, $targetQuizId, $uploadedFiles, $isAutoSubmit);
                    if ($quizToken !== '') {
                        apiFinishStudentQuizSession($quizToken, (int) ($_SESSION['student_id'] ?? 0));
                    }
                    $quizIdQuery = $targetQuizId ? '&quiz_id=' . $targetQuizId : '';
                    $autoFlag = $isAutoSubmit ? '&auto_submitted=1' : '&submitted=1';
                    redirectTo('?route=/student/quiz&id=' . rawurlencode((string) $course['public_id']) . '&type=quiz' . $quizIdQuery . $autoFlag, 303);
                }
                $realQuiz = apiStudentCourseQuizDetails($id, (int) ($_SESSION['student_id'] ?? 0), $targetQuizId);
                if (!empty($realQuiz['has_quiz']) && ($realQuiz['status'] ?? '') === 'belum_dimulai' && empty($realQuiz['attempt'])) {
                    $quizSession = apiStartStudentCourseQuiz($id, (int) ($_SESSION['student_id'] ?? 0), $targetQuizId);
                    $maxAllowedOnLoad = max(0, (int) ($realQuiz['max_tab_violations'] ?? 3));
                    if ($quizSession && ((int) ($quizSession['violation_count'] ?? 0)) > $maxAllowedOnLoad) {
                        apiSubmitStudentCourseQuiz($id, (int) ($_SESSION['student_id'] ?? 0), [], $targetQuizId, [], true);
                        apiFinishStudentQuizSession((string) $quizSession['session_token'], (int) ($_SESSION['student_id'] ?? 0));
                        $quizIdQuery = $targetQuizId ? '&quiz_id=' . $targetQuizId : '';
                        redirectTo('?route=/student/quiz&id=' . rawurlencode((string) $course['public_id']) . '&type=quiz' . $quizIdQuery . '&auto_submitted=1', 303);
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
                try {
                    $realQuiz = apiStudentCourseQuizDetails($id, (int) ($_SESSION['student_id'] ?? 0), $targetQuizId);
                    if (!empty($realQuiz['has_quiz']) && ($realQuiz['status'] ?? '') === 'belum_dimulai' && empty($realQuiz['attempt'])) {
                        $quizSession = apiStartStudentCourseQuiz($id, (int) ($_SESSION['student_id'] ?? 0), $targetQuizId);
                    }
                } catch (Throwable $reloadError) {
                    error_log('Student quiz reload failed: ' . $reloadError->getMessage());
                    $realQuiz = null;
                }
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
        }

        // Check whether all sessions are complete to unlock the final assessment dynamically.
        $all_sessions_completed = true;
        if (!empty($course['sessions'])) {
            foreach ($course['sessions'] as $s) {
                if ($s['status'] !== 'selesai') {
                    $all_sessions_completed = false;
                    break;
                }
            }
        } else {
            $all_sessions_completed = false;
        }

        // Unlock final assessment once all sessions and course quizzes are completed.
        if ($type === 'final_assessment' && $quizData && $quizData['status'] === 'terkunci') {
            $isQuizCompleted = empty($course['quiz']['has_quiz']) || $course['quiz']['status'] === 'selesai';
            if ($all_sessions_completed && $isQuizCompleted) {
                $quizData['status'] = 'belum_dimulai';
            }
        }

        if (!$isRealCourseQuiz && (!$quizData || $quizData['status'] === 'terkunci')) {
            redirectTo('?route=/student/course/detail&id=' . urlencode($id));
        }

        if (!$isRealCourseQuiz) {
            // Hydrate question payloads from the legacy question bank.
            $bank = DX_LMS_M_Student_Data::getQuestionBank();
            $fullQuestions = [];
            if (!empty($quizData['questions'])) {
                foreach ($quizData['questions'] as $qId) {
                    if (isset($bank[$qId])) {
                        $q = $bank[$qId];
                        $fullQuestions[] = $q;
                    }
                }
            }

            // Keep multiple-choice items before essay items.
            usort($fullQuestions, function ($a, $b) {
                $isEssayA = in_array($a['type'], ['essay', 'essay_image']) ? 1 : 0;
                $isEssayB = in_array($b['type'], ['essay', 'essay_image']) ? 1 : 0;
                // Tie-break identical question types by ID.
                if ($isEssayA === $isEssayB) {
                    return $a['id'] <=> $b['id'];
                }
                return $isEssayA <=> $isEssayB;
            });

            $quizData['full_questions'] = $fullQuestions;
        }

        // Enable read-only history mode when reviewing a submitted attempt.
        $isHistoryMode = $isRealCourseQuiz && !empty($realQuiz['attempt']);
        $historyAttempt = $isHistoryMode ? $realQuiz['attempt'] : null;
        if (!$isRealCourseQuiz && $attemptId !== null && !empty($quizData['history'])) {
            foreach ($quizData['history'] as $hist) {
                if ($hist['attempt'] === $attemptId) {
                    $isHistoryMode = true;
                    $historyAttempt = $hist;
                    // Populate placeholder answers for legacy history previews missing user_answers.
                    if (!isset($historyAttempt['user_answers'])) {
                        $userAnswers = [];
                        foreach ($fullQuestions as $q) {
                            if ($q['type'] === 'pg' || $q['type'] === 'pg_image') {
                                // Placeholder accuracy (~80%) for legacy mock history.
                                $userAnswers[$q['id']] = random_int(1, 10) > 2 ? $q['correct_answer'] : 'A';
                            } else {
                                $userAnswers[$q['id']] = 'Ini adalah jawaban essay dari student.';
                            }
                        }
                        $historyAttempt['user_answers'] = $userAnswers;
                        $historyAttempt['review_status'] = 'under_review'; // Default review state for essay items.
                    }
                    break;
                }
            }
        }

        $data = [
            'course' => $course,
            'session' => $session,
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
        ];

        $this->view('DX_LMS_T_Student_Quiz', $data);
    }
}
