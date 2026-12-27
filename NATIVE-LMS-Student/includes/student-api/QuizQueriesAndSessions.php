<?php

declare(strict_types=1);

// Returns quiz metadata and attempt state without exposing answer keys to the student portal.
function apiStudentCourseQuizSummary(string $courseCode, int $studentId, bool $allMaterialsCompleted = false, ?int $quizId = null): array
{
    $quiz = ['has_quiz' => false, 'status' => 'terkunci', 'questions' => [], 'question_count' => 0, 'score' => null, 'attempt' => null];
    if ($studentId < 1) {
        return $quiz;
    }
    $whereClause = $quizId !== null && $quizId > 0
        ? 'c.course_code=:course_code AND q.quiz_id=:quiz_id'
        : "c.course_code=:course_code AND (q.quiz_type='post_test' OR q.session_id=0)";
    $query = db()->prepare("SELECT q.quiz_id,q.session_id,q.quiz_type,q.title,q.description,q.passing_score,COALESCE(q.max_tab_violations,3) AS max_tab_violations,q.status,
        (SELECT COUNT(*) FROM course_quiz_questions question WHERE question.quiz_id=q.quiz_id) AS question_count,
        quiz_attempt.attempt_id,quiz_attempt.score,COALESCE(quiz_attempt.score_released, 0) AS score_released,
        quiz_attempt.released_at,quiz_attempt.grader_feedback,
        quiz_attempt.correct_count,quiz_attempt.total_questions,quiz_attempt.submitted_at
      FROM course_quizzes q JOIN courses c ON c.course_id=q.course_id
      LEFT JOIN course_quiz_attempts quiz_attempt ON quiz_attempt.quiz_id=q.quiz_id AND quiz_attempt.student_id=:student_id
      WHERE {$whereClause} LIMIT 1");
    $params = ['student_id' => $studentId, 'course_code' => $courseCode];
    if ($quizId !== null && $quizId > 0) {
        $params['quiz_id'] = $quizId;
    }
    $query->execute($params);
    $row = $query->fetch();
    if (!$row) {
        return $quiz;
    }
    $isSessionQuiz = ((int) ($row['session_id'] ?? 0)) > 0 || ($row['quiz_type'] ?? '') === 'module_quiz';
    $quiz = [
        'has_quiz' => true, 'quiz_id' => (int) $row['quiz_id'], 'session_id' => (int) ($row['session_id'] ?? 0),
        'quiz_type' => (string) ($row['quiz_type'] ?? 'post_test'), 'title' => $row['title'],
        'description' => $row['description'] ?? '', 'passing_score' => (float) $row['passing_score'],
        'max_tab_violations' => (int) ($row['max_tab_violations'] ?? 3),
        'question_count' => (int) $row['question_count'], 'questions' => [], 'score' => null, 'attempt' => null,
        'status' => 'terkunci',
    ];
    if ($row['attempt_id'] !== null) {
        $scoreReleased = (int) ($row['score_released'] ?? 0) === 1;
        $quiz['status'] = 'selesai';
        $quiz['score'] = $scoreReleased ? (float) $row['score'] : null;
        $quiz['attempt'] = [
            'attempt_id' => (int) $row['attempt_id'],
            'score' => $scoreReleased ? (float) $row['score'] : null,
            'score_released' => $scoreReleased,
            'released_at' => $row['released_at'] ?? null,
            'grader_feedback' => $row['grader_feedback'] ?? null,
            'correct_count' => (int) $row['correct_count'], 'total_questions' => (int) $row['total_questions'],
            'submitted_at' => $row['submitted_at'],
        ];
    } elseif ($row['status'] !== 'inactive' && (int) $row['question_count'] > 0 && ($isSessionQuiz || ($row['status'] === 'published' && $allMaterialsCompleted))) {
        $quiz['status'] = 'belum_dimulai';
    }
    return $quiz;
}

// Lists all active evaluations (Pretest, Module Quiz, Post Test) with released scores for the History Detail page.
function apiStudentCourseQuizScoresList(string $courseCode, int $studentId): array
{
    if ($studentId < 1 || trim($courseCode) === '') {
        return [];
    }
    $query = db()->prepare("
        SELECT q.quiz_id, q.quiz_type, q.session_id, q.title AS quiz_title, q.passing_score,
            cs.title AS session_title, cs.session_category,
            (SELECT COUNT(*) FROM course_quiz_questions qq WHERE qq.quiz_id = q.quiz_id) AS question_count,
            a.attempt_id, a.score, COALESCE(a.score_released, 0) AS score_released,
            a.released_at, a.grader_feedback, a.submitted_at
        FROM course_quizzes q
        JOIN courses c ON c.course_id = q.course_id
        LEFT JOIN course_sessions cs ON cs.course_id = q.course_id AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
        LEFT JOIN course_quiz_attempts a ON a.quiz_id = q.quiz_id AND a.student_id = :student_id
        WHERE c.course_code = :course_code AND q.status <> 'inactive'
        ORDER BY FIELD(COALESCE(cs.session_category, IF(q.quiz_type = 'post_test', 'posttest', 'modul')), 'pretest', 'modul', 'module', 'posttest'),
                 COALESCE(cs.sort_order, 9999) ASC, q.quiz_id ASC
    ");
    $query->execute(['student_id' => $studentId, 'course_code' => $courseCode]);
    $list = [];
    foreach ($query->fetchAll() as $r) {
        $evalType = classifyQuizEvalType((string) ($r['session_category'] ?? ''), (string) ($r['quiz_type'] ?? ''), (int) ($r['session_id'] ?? 0));
        $hasAttempt = $r['attempt_id'] !== null;
        $released = $hasAttempt && (int) ($r['score_released'] ?? 0) === 1;
        $list[] = [
            'quiz_id' => (int) $r['quiz_id'],
            'eval_type' => $evalType,
            'quiz_title' => (string) ($r['quiz_title'] ?? $evalType),
            'session_title' => $r['session_title'] ?? null,
            'question_count' => (int) ($r['question_count'] ?? 0),
            'passing_score' => (float) ($r['passing_score'] ?? 75),
            'has_attempt' => $hasAttempt,
            'score_released' => $released,
            'score' => $released ? (float) $r['score'] : null,
            'submitted_at' => $r['submitted_at'] ?? null,
            'released_at' => $r['released_at'] ?? null,
            'grader_feedback' => $released ? ($r['grader_feedback'] ?? null) : null,
        ];
    }
    return $list;
}

// Loads full quiz questions (without correct_option) in deterministic per-student shuffled order.
function apiStudentCourseQuizDetails(string $courseCode, int $studentId, ?int $quizId = null): ?array
{
    $courseQuery = db()->prepare("SELECT c.course_id FROM courses c
      JOIN student_accounts student ON student.student_id=:student_id AND student.status='active'
      JOIN course_enrollments enrollment ON enrollment.course_id=c.course_id AND enrollment.student_id=student.student_id
        AND enrollment.enrollment_status IN ('active','completed')
      WHERE c.course_code=:course_code AND c.status='active'
      LIMIT 1");
    $courseQuery->execute(['student_id' => $studentId, 'course_code' => $courseCode]);
    $course = $courseQuery->fetch();
    if (!$course) {
        return null;
    }
    if ($quizId !== null && $quizId > 0) {
        $quizQuery = db()->prepare('SELECT quiz_id,session_id,quiz_type,title,description,passing_score,COALESCE(max_tab_violations,3) AS max_tab_violations,status FROM course_quizzes WHERE course_id=:course_id AND quiz_id=:quiz_id LIMIT 1');
        $quizQuery->execute(['course_id' => $course['course_id'], 'quiz_id' => $quizId]);
    } else {
        $quizQuery = db()->prepare("SELECT quiz_id,session_id,quiz_type,title,description,passing_score,COALESCE(max_tab_violations,3) AS max_tab_violations,status FROM course_quizzes WHERE course_id=:course_id AND (quiz_type='post_test' OR session_id=0) LIMIT 1");
        $quizQuery->execute(['course_id' => $course['course_id']]);
    }
    $quiz = $quizQuery->fetch();
    if (!$quiz) {
        return ['has_quiz' => false, 'status' => 'terkunci', 'questions' => [], 'attempt' => null, 'all_materials_completed' => false];
    }

    $materialState = db()->prepare("SELECT COUNT(*) AS total,
        SUM(CASE WHEN mp.progress_status='completed' THEN 1 ELSE 0 END) AS completed
      FROM courses c JOIN course_sessions cs ON cs.course_id=c.course_id AND cs.status='active'
      JOIN course_materials m ON m.session_id=cs.session_id AND m.is_active=1
      LEFT JOIN material_progress mp ON mp.material_id=m.material_id AND mp.student_id=:student_id
      WHERE c.course_id=:course_id");
    $materialState->execute(['student_id' => $studentId, 'course_id' => $course['course_id']]);
    $materialCounts = $materialState->fetch() ?: ['total' => 0, 'completed' => 0];
    $allMaterialsCompleted = (int) $materialCounts['total'] > 0 && (int) $materialCounts['completed'] === (int) $materialCounts['total'];
    $summary = apiStudentCourseQuizSummary($courseCode, $studentId, $allMaterialsCompleted, (int) $quiz['quiz_id']);
    $questionQuery = db()->prepare('SELECT question_id,question_type,question_text,options,sort_order,image_path,points FROM course_quiz_questions WHERE quiz_id=:quiz_id ORDER BY sort_order,question_id');
    $questionQuery->execute(['quiz_id' => $quiz['quiz_id']]);
    $questions = [];
    foreach ($questionQuery->fetchAll() as $question) {
        $qType = (string) ($question['question_type'] ?: 'pg');
        $options = is_array($question['options']) ? $question['options'] : json_decode((string) $question['options'], true);
        if (!is_array($options)) {
            $options = [];
        }
        $questions[] = [
            'id' => (int) $question['question_id'], 'question' => $question['question_text'],
            'options' => $qType === 'pg' ? array_values($options) : [], 'type' => $qType,
            'weight' => (float) ($question['points'] ?? 1), 'image_path' => $question['image_path'] ?? null,
        ];
    }
    if (count($questions) > 1 && $studentId > 0) {
        $targetQId = (int) $quiz['quiz_id'];
        usort($questions, static fn (array $a, array $b): int => strcmp(
            hash('sha256', "denso_q_order:{$studentId}:{$targetQId}:{$a['id']}"),
            hash('sha256', "denso_q_order:{$studentId}:{$targetQId}:{$b['id']}")
        ));
    }
    return [
        'has_quiz' => true, 'quiz_id' => (int) $quiz['quiz_id'],
        'session_id' => (int) ($quiz['session_id'] ?? 0), 'quiz_type' => (string) ($quiz['quiz_type'] ?? 'post_test'),
        'title' => $quiz['title'], 'description' => $quiz['description'] ?? '',
        'passing_score' => (float) $quiz['passing_score'], 'max_tab_violations' => (int) ($quiz['max_tab_violations'] ?? 3),
        'status' => $summary['status'], 'publication_status' => $quiz['status'],
        'questions' => $questions, 'question_count' => count($questions),
        'attempt' => $summary['attempt'], 'score' => $summary['score'],
        'all_materials_completed' => $allMaterialsCompleted,
        'total_materials' => (int) $materialCounts['total'], 'completed_materials' => (int) $materialCounts['completed'],
    ];
}

// Reuses or creates a server-side timed attempt session for a quiz (enforced against UTC_TIMESTAMP).
function apiStartStudentCourseQuiz(string $courseCode, int $studentId, ?int $quizId = null): array
{
    if ($studentId < 1) {
        throw new RuntimeException('Sesi Student tidak valid.');
    }
    $connection = db();
    $whereQuiz = ($quizId !== null && $quizId > 0)
        ? "course.course_code=:course_code AND quiz.quiz_id=:quiz_id AND quiz.status <> 'inactive'"
        : "course.course_code=:course_code AND (quiz.quiz_type='post_test' OR quiz.session_id=0) AND quiz.status='published'";
    $query = $connection->prepare("SELECT quiz.quiz_id,quiz.duration_seconds FROM course_quizzes quiz
      JOIN courses course ON course.course_id=quiz.course_id AND course.status='active'
      JOIN course_enrollments enrollment ON enrollment.course_id=course.course_id AND enrollment.student_id=:student_id
        AND enrollment.enrollment_status IN ('active','completed')
      WHERE {$whereQuiz} LIMIT 1");
    $params = ['student_id' => $studentId, 'course_code' => $courseCode];
    if ($quizId !== null && $quizId > 0) {
        $params['quiz_id'] = $quizId;
    }
    $query->execute($params);
    $quiz = $query->fetch();
    if (!$quiz) {
        throw new RuntimeException('Quiz belum tersedia atau akses course belum aktif.');
    }
    $existing = $connection->prepare("SELECT session_token,started_at,expires_at,COALESCE(violation_count,0) AS violation_count,TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), expires_at) AS remaining_seconds FROM course_quiz_attempt_sessions WHERE quiz_id=:quiz_id AND student_id=:student_id AND status='active' ORDER BY started_at DESC LIMIT 1");
    $existing->execute(['quiz_id' => $quiz['quiz_id'], 'student_id' => $studentId]);
    $session = $existing->fetch();
    if ($session && (int) ($session['remaining_seconds'] ?? -999) + 10 >= 0) {
        return $session;
    }
    if ($session) {
        $connection->prepare("UPDATE course_quiz_attempt_sessions SET status='expired' WHERE session_token=:token")->execute(['token' => $session['session_token']]);
    }
    $token = sprintf('%s-%s-%s-%s-%s', bin2hex(random_bytes(4)), bin2hex(random_bytes(2)), bin2hex(random_bytes(2)), bin2hex(random_bytes(2)), bin2hex(random_bytes(6)));
    $duration = max(60, min(86400, (int) ($quiz['duration_seconds'] ?? 1800)));
    $connection->prepare("INSERT INTO course_quiz_attempt_sessions(session_token,quiz_id,student_id,started_at,expires_at) VALUES(:token,:quiz_id,:student_id,UTC_TIMESTAMP(),DATE_ADD(UTC_TIMESTAMP(),INTERVAL {$duration} SECOND))")
        ->execute(['token' => $token, 'quiz_id' => $quiz['quiz_id'], 'student_id' => $studentId]);
    $read = $connection->prepare('SELECT session_token,started_at,expires_at,COALESCE(violation_count,0) AS violation_count FROM course_quiz_attempt_sessions WHERE session_token=:token');
    $read->execute(['token' => $token]);
    return $read->fetch() ?: throw new RuntimeException('Session quiz tidak dapat dibuat.');
}

// Atomically increments tab/focus violation count for an active quiz session and caps log history at 50 entries.
function apiRecordStudentQuizViolation(string $token, int $studentId, string $violationType = 'focus_lost', string $reason = ''): array
{
    if ($studentId < 1 || !preg_match('/^[a-f0-9-]{36}$/i', $token)) {
        throw new RuntimeException('Session evaluasi tidak valid.');
    }
    $cleanType = preg_replace('/[^a-z0-9_:-]/i', '_', substr(trim($violationType), 0, 50)) ?: 'focus_lost';
    $cleanReason = trim(mb_substr(strip_tags($reason), 0, 240));
    $connection = db();
    $connection->beginTransaction();
    try {
        $stmt = $connection->prepare("SELECT s.session_token, s.quiz_id, COALESCE(s.violation_count, 0) AS violation_count, s.violation_logs,
            COALESCE(q.max_tab_violations, 3) AS max_tab_violations
          FROM course_quiz_attempt_sessions s
          JOIN course_quizzes q ON q.quiz_id = s.quiz_id
          WHERE s.session_token = :token AND s.student_id = :student_id AND s.status = 'active' FOR UPDATE");
        $stmt->execute(['token' => $token, 'student_id' => $studentId]);
        $row = $stmt->fetch();
        if (!$row) {
            $connection->rollBack();
            return ['ok' => false, 'violation_count' => 0, 'max_tab_violations' => 3, 'must_auto_submit' => false];
        }
        $nextCount = ((int) $row['violation_count']) + 1;
        $maxAllowed = max(0, (int) ($row['max_tab_violations'] ?? 3));
        $logs = !empty($row['violation_logs']) ? json_decode((string) $row['violation_logs'], true) : [];
        if (!is_array($logs)) {
            $logs = [];
        }
        $logs[] = ['count' => $nextCount, 'type' => $cleanType, 'reason' => $cleanReason, 'at' => gmdate('c')];
        if (count($logs) > 50) {
            $logs = array_slice($logs, -50);
        }
        $connection->prepare('UPDATE course_quiz_attempt_sessions SET violation_count = :cnt, violation_logs = :logs WHERE session_token = :token')
            ->execute(['cnt' => $nextCount, 'logs' => json_encode($logs, JSON_UNESCAPED_UNICODE), 'token' => $token]);
        $connection->commit();
        return ['ok' => true, 'violation_count' => $nextCount, 'max_tab_violations' => $maxAllowed, 'must_auto_submit' => $nextCount > $maxAllowed];
    } catch (Throwable $e) {
        if ($connection->inTransaction()) {
            $connection->rollBack();
        }
        throw $e;
    }
}

// Verifies the quiz session token is still active and within its expiry window (+10s grace).
function apiValidateStudentQuizTimer(string $token, int $studentId): void
{
    if (!preg_match('/^[a-f0-9-]{36}$/i', $token)) {
        throw new RuntimeException('Session quiz tidak valid.');
    }
    $query = db()->prepare("SELECT expires_at, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), expires_at) AS remaining_seconds FROM course_quiz_attempt_sessions WHERE session_token=:token AND student_id=:student_id AND status='active' LIMIT 1");
    $query->execute(['token' => $token, 'student_id' => $studentId]);
    $session = $query->fetch();
    if (!$session || (int) ($session['remaining_seconds'] ?? -999) + 10 < 0) {
        if ($session) {
            db()->prepare("UPDATE course_quiz_attempt_sessions SET status='expired' WHERE session_token=:token")->execute(['token' => $token]);
        }
        throw new RuntimeException('Waktu quiz sudah habis. Jawaban ditolak.');
    }
}

// Marks an active quiz attempt session as submitted.
function apiFinishStudentQuizSession(string $token, int $studentId): void
{
    db()->prepare("UPDATE course_quiz_attempt_sessions SET status='submitted' WHERE session_token=:token AND student_id=:student_id AND status='active'")
        ->execute(['token' => $token, 'student_id' => $studentId]);
}
