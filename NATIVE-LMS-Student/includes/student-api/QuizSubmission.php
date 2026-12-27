<?php

declare(strict_types=1);

// Validates and persists an uploaded answer file for a file_upload quiz question.
function saveQuizAnswerUploadedFile(array $fileInfo, int $studentId, int $questionId, array &$savedFilePaths): array
{
    $size = (int) ($fileInfo['size'] ?? 0);
    if ($size < 1 || $size > 10 * 1024 * 1024) {
        throw new RuntimeException('Ukuran file jawaban maksimal 10 MB.');
    }
    $allowedExt = ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];
    $origName = basename((string) ($fileInfo['name'] ?? 'jawaban'));
    $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
    if (!in_array($ext, $allowedExt, true)) {
        throw new RuntimeException('Format file tidak didukung. Gunakan PDF, gambar (JPG/PNG/WebP), atau dokumen Office.');
    }
    $tmpMime = '';
    if (function_exists('finfo_open')) {
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        if ($finfo) {
            $tmpMime = (string) (@finfo_file($finfo, (string) $fileInfo['tmp_name']) ?: '');
            finfo_close($finfo);
        }
    } elseif (function_exists('mime_content_type')) {
        $tmpMime = (string) (@mime_content_type((string) $fileInfo['tmp_name']) ?: '');
    }
    $allowedMimeByExt = [
        'pdf' => ['application/pdf'],
        'jpg' => ['image/jpeg'], 'jpeg' => ['image/jpeg'],
        'png' => ['image/png'], 'webp' => ['image/webp'], 'gif' => ['image/gif'],
        'doc' => ['application/msword', 'application/x-ole-storage', 'application/octet-stream'],
        'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip'],
        'xls' => ['application/vnd.ms-excel', 'application/x-ole-storage', 'application/octet-stream'],
        'xlsx' => ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip'],
        'ppt' => ['application/vnd.ms-powerpoint', 'application/x-ole-storage', 'application/octet-stream'],
        'pptx' => ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/zip'],
    ];
    if ($tmpMime === '' || !isset($allowedMimeByExt[$ext]) || !in_array(strtolower($tmpMime), $allowedMimeByExt[$ext], true)) {
        throw new RuntimeException('Tipe konten file jawaban tidak cocok dengan ekstensi yang diizinkan.');
    }
    $uploadDir = APP_ROOT . '/public/uploads/quiz-answers';
    if (!is_dir($uploadDir)) {
        @mkdir($uploadDir, 0775, true);
    }
    $storedName = sprintf('qa_%d_%d_%s.%s', $studentId, $questionId, bin2hex(random_bytes(8)), $ext);
    $destPath = $uploadDir . '/' . $storedName;
    if (!move_uploaded_file((string) $fileInfo['tmp_name'], $destPath)) {
        throw new RuntimeException('Gagal menyimpan file jawaban. Silakan coba kembali.');
    }
    $savedFilePaths[] = $destPath;
    $mimeType = function_exists('mime_content_type') ? (string) (@mime_content_type($destPath) ?: '') : (string) ($fileInfo['type'] ?? '');
    return ['type' => 'file_upload', 'file_path' => $storedName, 'original_name' => $origName, 'mime_type' => $mimeType, 'size' => $size];
}

// Validates, grades, stores uploaded files, and records a single quiz attempt in a DB transaction.
// Pure multiple-choice quizzes auto-release scores; essays/file uploads wait for manual grading.
function apiSubmitStudentCourseQuiz(string $courseCode, int $studentId, array $answers, ?int $quizId = null, array $uploadedFiles = [], bool $allowPartial = false): array
{
    if ($studentId < 1) {
        throw new RuntimeException('Sesi Student tidak valid. Silakan masuk kembali.');
    }
    $connection = db();
    $connection->beginTransaction();
    $savedFilePaths = [];
    try {
        $whereQuiz = ($quizId !== null && $quizId > 0)
            ? 'course.course_code=:course_code AND quiz.quiz_id=:quiz_id'
            : "course.course_code=:course_code AND (quiz.quiz_type='post_test' OR quiz.session_id=0)";
        $quizQuery = $connection->prepare("SELECT quiz.quiz_id,quiz.course_id,quiz.session_id,quiz.quiz_type,quiz.status,quiz.passing_score,COALESCE(quiz.max_tab_violations,3) AS max_tab_violations FROM course_quizzes quiz
          JOIN courses course ON course.course_id=quiz.course_id AND course.status='active'
          JOIN student_accounts student ON student.student_id=:student_id AND student.status='active'
          JOIN course_enrollments enrollment ON enrollment.course_id=course.course_id AND enrollment.student_id=student.student_id
            AND enrollment.enrollment_status IN ('active','completed')
          WHERE {$whereQuiz} LIMIT 1");
        $qParams = ['student_id' => $studentId, 'course_code' => $courseCode];
        if ($quizId !== null && $quizId > 0) {
            $qParams['quiz_id'] = $quizId;
        }
        $quizQuery->execute($qParams);
        $quiz = $quizQuery->fetch();
        $isSessionQuiz = $quiz && (((int) ($quiz['session_id'] ?? 0)) > 0 || ($quiz['quiz_type'] ?? '') === 'module_quiz');
        if (!$quiz || $quiz['status'] === 'inactive' || (!$isSessionQuiz && $quiz['status'] !== 'published')) {
            throw new RuntimeException('Quiz belum tersedia untuk course ini.');
        }

        $attemptQuery = $connection->prepare('SELECT attempt_id FROM course_quiz_attempts WHERE quiz_id=:quiz_id AND student_id=:student_id LIMIT 1');
        $attemptQuery->execute(['quiz_id' => $quiz['quiz_id'], 'student_id' => $studentId]);
        if ($attemptQuery->fetch()) {
            throw new RuntimeException('Quiz ini sudah pernah Anda kerjakan. Percobaan ulang tidak tersedia.');
        }

        if (!$isSessionQuiz) {
            $materialQuery = $connection->prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN mp.progress_status='completed' THEN 1 ELSE 0 END) AS completed
              FROM course_sessions cs JOIN course_materials m ON m.session_id=cs.session_id
              LEFT JOIN material_progress mp ON mp.material_id=m.material_id AND mp.student_id=:student_id
              WHERE cs.course_id=:course_id AND cs.status='active' AND m.is_active=1");
            $materialQuery->execute(['student_id' => $studentId, 'course_id' => $quiz['course_id']]);
            $materials = $materialQuery->fetch() ?: ['total' => 0, 'completed' => 0];
            if ((int) $materials['total'] < 1 || (int) $materials['completed'] !== (int) $materials['total']) {
                throw new RuntimeException('Selesaikan dan tandai semua materi course sebelum mengerjakan Post Test.');
            }
        }

        $questionQuery = $connection->prepare('SELECT question_id,question_type,options,correct_option,points FROM course_quiz_questions WHERE quiz_id=:quiz_id ORDER BY sort_order,question_id');
        $questionQuery->execute(['quiz_id' => $quiz['quiz_id']]);
        $questions = $questionQuery->fetchAll();
        if (!$questions) {
            throw new RuntimeException('Quiz belum memiliki pertanyaan.');
        }

        $answerSnapshot = [];
        $initialQuestionScores = [];
        $correctCount = 0;
        $earnedPoints = 0.0;
        $totalPoints = 0.0;
        $hasManualQuestions = false;

        foreach ($questions as $question) {
            $questionId = (string) $question['question_id'];
            $qType = strtolower(trim((string) ($question['question_type'] ?: 'pg')));
            if ($qType === 'multiple_choice' || $qType === 'pilgan') {
                $qType = 'pg';
            }
            $points = (float) ($question['points'] ?? 10);
            $totalPoints += $points;

            if ($qType === 'pg') {
                $hasAnswer = array_key_exists($questionId, $answers) && is_string($answers[$questionId]) && ctype_digit($answers[$questionId]);
                if (!$hasAnswer) {
                    if (!$allowPartial) {
                        throw new RuntimeException('Jawab semua pertanyaan pilihan ganda sebelum mengirim.');
                    }
                    $answerSnapshot[$questionId] = ['type' => 'pg', 'value' => null];
                    $initialQuestionScores[$questionId] = 0;
                    continue;
                }
                $options = is_array($question['options']) ? $question['options'] : json_decode((string) $question['options'], true);
                $selectedIndex = (int) $answers[$questionId];
                if (!is_array($options) || !array_key_exists($selectedIndex, $options)) {
                    if (!$allowPartial) {
                        throw new RuntimeException('Pilih salah satu opsi untuk setiap pertanyaan pilihan ganda.');
                    }
                    $answerSnapshot[$questionId] = ['type' => 'pg', 'value' => null];
                    $initialQuestionScores[$questionId] = 0;
                    continue;
                }
                $answerSnapshot[$questionId] = ['type' => 'pg', 'value' => $selectedIndex];
                if ($selectedIndex === (int) $question['correct_option']) {
                    $correctCount++;
                    $earnedPoints += $points;
                    $initialQuestionScores[$questionId] = $points;
                } else {
                    $initialQuestionScores[$questionId] = 0;
                }
            } elseif ($qType === 'essay') {
                $hasManualQuestions = true;
                $textAnswer = trim((string) ($answers[$questionId] ?? ''));
                if ($textAnswer === '' && !$allowPartial) {
                    throw new RuntimeException('Isi semua pertanyaan essay sebelum mengirim.');
                }
                if (mb_strlen($textAnswer) > 10000) {
                    throw new RuntimeException('Jawaban essay terlalu panjang (maksimal 10.000 karakter).');
                }
                $answerSnapshot[$questionId] = ['type' => 'essay', 'text' => $textAnswer];
                $initialQuestionScores[$questionId] = null;
            } elseif ($qType === 'file_upload') {
                $hasManualQuestions = true;
                $fileInfo = $uploadedFiles[$questionId] ?? null;
                if (!$fileInfo || (int) ($fileInfo['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
                    if (!$allowPartial) {
                        throw new RuntimeException('Unggah file jawaban untuk setiap soal bertipe Upload File.');
                    }
                    $answerSnapshot[$questionId] = ['type' => 'file_upload', 'file_path' => null, 'original_name' => null, 'mime_type' => null, 'size' => 0];
                    $initialQuestionScores[$questionId] = null;
                    continue;
                }
                $answerSnapshot[$questionId] = saveQuizAnswerUploadedFile($fileInfo, $studentId, (int) $question['question_id'], $savedFilePaths);
                $initialQuestionScores[$questionId] = null;
            }
        }

        $sessQuery = $connection->prepare('SELECT COALESCE(violation_count, 0) AS violation_count FROM course_quiz_attempt_sessions WHERE quiz_id = :quiz_id AND student_id = :student_id ORDER BY started_at DESC LIMIT 1');
        $sessQuery->execute(['quiz_id' => $quiz['quiz_id'], 'student_id' => $studentId]);
        $sessionViolationCount = (int) (($sessQuery->fetch())['violation_count'] ?? 0);
        $isAutoSubmitFlag = ($allowPartial || $sessionViolationCount > max(0, (int) ($quiz['max_tab_violations'] ?? 3))) ? 1 : 0;

        $score = $totalPoints > 0 ? min(100.0, max(0.0, round(($earnedPoints / $totalPoints) * 100, 2))) : 0.0;
        $scoreReleased = !$hasManualQuestions ? 1 : 0;
        $connection->prepare('INSERT INTO course_quiz_attempts(quiz_id,student_id,score,score_released,released_at,correct_count,total_questions,is_auto_submit,violation_count,answers,question_scores,submitted_at)
          VALUES(:quiz_id,:student_id,:score,:score_released,IF(:released_flag=1, UTC_TIMESTAMP(), NULL),:correct_count,:total_questions,:is_auto_submit,:violation_count,:answers,:question_scores,UTC_TIMESTAMP())')
            ->execute([
                'quiz_id' => $quiz['quiz_id'], 'student_id' => $studentId, 'score' => $score,
                'score_released' => $scoreReleased, 'released_flag' => $scoreReleased,
                'correct_count' => $correctCount, 'total_questions' => count($questions),
                'is_auto_submit' => $isAutoSubmitFlag, 'violation_count' => $sessionViolationCount,
                'answers' => json_encode($answerSnapshot, JSON_THROW_ON_ERROR),
                'question_scores' => json_encode($initialQuestionScores, JSON_THROW_ON_ERROR),
            ]);
        if ($scoreReleased === 1 && !$isSessionQuiz) {
            $connection->prepare('UPDATE course_enrollments SET quiz_score = :quiz_score WHERE student_id = :student_id AND course_id = :course_id')
                ->execute(['quiz_score' => $score, 'student_id' => $studentId, 'course_id' => (int) $quiz['course_id']]);
        }
        $passingScore = (float) ($quiz['passing_score'] ?? 75);
        apiSyncStudentEnrollmentCompletion($connection, $studentId, (int) $quiz['course_id']);
        $connection->commit();
        return [
            'score' => $scoreReleased === 1 ? $score : null,
            'score_released' => $scoreReleased === 1,
            'passing_score' => $passingScore,
            'passed' => ($scoreReleased === 1) && ($score >= $passingScore),
            'has_manual_questions' => $hasManualQuestions,
            'correct_count' => $correctCount,
            'total_questions' => count($questions),
        ];
    } catch (Throwable $error) {
        if ($connection->inTransaction()) {
            $connection->rollBack();
        }
        foreach ($savedFilePaths as $fp) {
            @unlink($fp);
        }
        if ($error instanceof PDOException && (string) ($error->errorInfo[1] ?? '') === '1062') {
            throw new RuntimeException('Quiz ini sudah pernah Anda kerjakan. Percobaan ulang tidak tersedia.', 0, $error);
        }
        throw $error;
    }
}
