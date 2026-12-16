<?php
/**
 * Kelas Pengontrol Evaluasi dan Kuis (Student Quiz Controller).
 *
 * Pusat logika untuk merender quiz course dan final assessment.
 */
class DX_LMS_T_Student_Quiz extends DX_LMS_M_Controller
{
    /**
     * Menyiapkan dan Menampilkan Antarmuka Kuis/Ujian.
     *
     * Mendeteksi jenis evaluasi (type) dari parameter URL, kemudian mencari
     * dan merender kumpulan soal yang relevan dari sesi atau pelatihan terkait.
     * Mencegah akses ke evaluasi yang statusnya masih 'terkunci'.
     *
     * @return void Merender tampilan kuis, atau mengalihkan kembali ke rincian kursus jika tidak valid.
     */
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
        $type = $_GET['type'] ?? 'quiz'; /** Jenis evaluasi: evaluasi awal, evaluasi akhir, kuis, dan penilaian akhir. */
        $quizIdRaw = $_GET['quiz_id'] ?? ($_POST['quiz_id'] ?? null);
        $targetQuizId = is_string($quizIdRaw) && ctype_digit($quizIdRaw) && (int) $quizIdRaw > 0 ? (int) $quizIdRaw : null;
        $attemptRaw = $_GET['attempt'] ?? null;
        if (!is_string($id) || $id === '' || !is_string($type) || !in_array($type, ['quiz', 'final_assessment'], true)) {
            header('Location: ?route=/student/courses');
            exit();
        }
        $attemptId = is_string($attemptRaw) && ctype_digit($attemptRaw) ? (int) $attemptRaw : null;

        $course = DX_LMS_M_Student_Data::getCourseById($id, true);

        if (!$course) {
            require_once APP_ROOT . '/includes/StudentApi.php';
            $pubStatus = apiGetCoursePublishStatus((string) $id);
            if ($pubStatus['found'] && !$pubStatus['published']) {
                $titleParam = $pubStatus['title'] !== '' ? '&course_title=' . rawurlencode($pubStatus['title']) : '';
                header('Location: ?route=/student/courses&course_unpublished=1' . $titleParam, true, 303);
                exit();
            }
            header('Location: ?route=/student/courses');
            exit();
        }
        $course['public_id'] = publicCourseId((string) $course['id']);

        if (empty($course['has_access'])) {
            header('Location: ?route=/student/course/detail&id=' . rawurlencode((string) $course['public_id']), true, 303);
            exit();
        }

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
                        header('Content-Type: application/json; charset=utf-8');
                        $vToken = is_string($_POST['_quiz_session'] ?? null) ? $_POST['_quiz_session'] : '';
                        $vType = is_string($_POST['violation_type'] ?? null) ? $_POST['violation_type'] : 'focus_lost';
                        $vReason = is_string($_POST['reason'] ?? null) ? $_POST['reason'] : '';
                        $vResult = apiRecordStudentQuizViolation($vToken, (int) ($_SESSION['student_id'] ?? 0), $vType, $vReason);
                        echo json_encode($vResult, JSON_UNESCAPED_UNICODE);
                        exit();
                    }
                    $pubStatus = apiGetCoursePublishStatus((string) $id);
                    if ($pubStatus['found'] && !$pubStatus['published']) {
                        $titleParam = $pubStatus['title'] !== '' ? '&course_title=' . rawurlencode($pubStatus['title']) : '';
                        header('Location: ?route=/student/courses&course_unpublished=1' . $titleParam, true, 303);
                        exit();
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
                        $svStmt = db()->prepare("SELECT COALESCE(violation_count, 0) AS violation_count FROM course_quiz_attempt_sessions WHERE session_token=:t AND student_id=:sid LIMIT 1");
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
                    header('Location: ?route=/student/quiz&id=' . rawurlencode((string) $course['public_id']) . '&type=quiz' . $quizIdQuery . $autoFlag, true, 303);
                    exit();
                }
                $realQuiz = apiStudentCourseQuizDetails($id, (int) ($_SESSION['student_id'] ?? 0), $targetQuizId);
                if (!empty($realQuiz['has_quiz']) && ($realQuiz['status'] ?? '') === 'belum_dimulai' && empty($realQuiz['attempt'])) {
                    $quizSession = apiStartStudentCourseQuiz($id, (int) ($_SESSION['student_id'] ?? 0), $targetQuizId);
                    $maxAllowedOnLoad = max(0, (int) ($realQuiz['max_tab_violations'] ?? 3));
                    if ($quizSession && ((int) ($quizSession['violation_count'] ?? 0)) > $maxAllowedOnLoad) {
                        apiSubmitStudentCourseQuiz($id, (int) ($_SESSION['student_id'] ?? 0), [], $targetQuizId, [], true);
                        apiFinishStudentQuizSession((string) $quizSession['session_token'], (int) ($_SESSION['student_id'] ?? 0));
                        $quizIdQuery = $targetQuizId ? '&quiz_id=' . $targetQuizId : '';
                        header('Location: ?route=/student/quiz&id=' . rawurlencode((string) $course['public_id']) . '&type=quiz' . $quizIdQuery . '&auto_submitted=1', true, 303);
                        exit();
                    }
                }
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

        /** Memeriksa kelengkapan sesi guna membuka akses penilaian akhir secara dinamis. */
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

        /** Membuka akses penilaian akhir jika seluruh prasyarat (sesi dan kuis) telah diselesaikan. */
        if ($type === 'final_assessment' && $quizData && $quizData['status'] === 'terkunci') {
            $isQuizCompleted = empty($course['quiz']['has_quiz']) || $course['quiz']['status'] === 'selesai';
            if ($all_sessions_completed && $isQuizCompleted) {
                $quizData['status'] = 'belum_dimulai';
            }
        }

        if (!$isRealCourseQuiz && (!$quizData || $quizData['status'] === 'terkunci')) {
            header('Location: ?route=/student/course/detail&id=' . urlencode($id));
            exit();
        }

        if (!$isRealCourseQuiz) {
            /** Mengambil data lengkap soal dari bank soal berdasarkan ID yang diberikan. */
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

            /** Mengurutkan daftar soal: format Pilihan Ganda ditampilkan sebelum soal uraian (Essay). */
            usort($fullQuestions, function ($a, $b) {
                $isEssayA = in_array($a['type'], ['essay', 'essay_image']) ? 1 : 0;
                $isEssayB = in_array($b['type'], ['essay', 'essay_image']) ? 1 : 0;
                /** Mengurutkan daftar berdasarkan identitas (ID) jika format soal sama. */
                if ($isEssayA === $isEssayB) {
                    return $a['id'] <=> $b['id'];
                }
                return $isEssayA <=> $isEssayB;
            });

            $quizData['full_questions'] = $fullQuestions;
        }

        /** Mengaktifkan mode riwayat (hanya-baca). */
        $isHistoryMode = $isRealCourseQuiz && !empty($realQuiz['attempt']);
        $historyAttempt = $isHistoryMode ? $realQuiz['attempt'] : null;
        if (!$isRealCourseQuiz && $attemptId !== null && !empty($quizData['history'])) {
            foreach ($quizData['history'] as $hist) {
                if ($hist['attempt'] === $attemptId) {
                    $isHistoryMode = true;
                    $historyAttempt = $hist;
                    /** Memasukkan data jawaban sementara jika belum terdapat data jawaban pengguna. */
                    if (!isset($historyAttempt['user_answers'])) {
                        $userAnswers = [];
                        foreach ($fullQuestions as $q) {
                            if ($q['type'] === 'pg' || $q['type'] === 'pg_image') {
                                /** Konfigurasi data sementara: mengatur probabilitas kebenaran sebesar 80%. */
                                $userAnswers[$q['id']] = rand(1, 10) > 2 ? $q['correct_answer'] : 'A';
                            } else {
                                $userAnswers[$q['id']] = 'Ini adalah jawaban essay dari student.';
                            }
                        }
                        $historyAttempt['user_answers'] = $userAnswers;
                        $historyAttempt['review_status'] = 'under_review'; /** Konfigurasi status sementara untuk soal uraian. */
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
