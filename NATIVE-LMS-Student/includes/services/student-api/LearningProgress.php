<?php

declare(strict_types=1);

// Validates active student, active course, and non-existing enrollment before requesting access.
function assertStudentEligibleForCourseRequest(PDO $connection, string $courseCode, int $studentId, string $studentNpk, string $requesterRole): int
{
    $accountQuery = $connection->prepare("SELECT student_id,account_type FROM student_accounts WHERE student_id=:id AND npk=:npk AND status='active' LIMIT 1 FOR UPDATE");
    $accountQuery->execute(['id' => $studentId, 'npk' => $studentNpk]);
    $account = $accountQuery->fetch();
    if (!$account || ($account['account_type'] === 'teacher_shadow' && $requesterRole !== 'teacher')) {
        throw new DlsValidationException('Akun Student tidak aktif atau tidak valid.');
    }
    $courseQuery = $connection->prepare("SELECT course_id FROM courses WHERE course_code=:code AND status='active' LIMIT 1 FOR UPDATE");
    $courseQuery->execute(['code' => $courseCode]);
    $course = $courseQuery->fetch();
    if (!$course) {
        throw new DlsValidationException('Course tidak tersedia atau sudah tidak aktif.');
    }
    $enrollmentQuery = $connection->prepare('SELECT enrollment_status FROM course_enrollments WHERE student_id=:student_id AND course_id=:course_id LIMIT 1 FOR UPDATE');
    $enrollmentQuery->execute(['student_id' => $studentId, 'course_id' => $course['course_id']]);
    $enrollment = $enrollmentQuery->fetch();
    if ($enrollment && in_array($enrollment['enrollment_status'], ['active', 'completed'], true)) {
        throw new DlsValidationException('Anda sudah memiliki akses ke course ini.');
    }
    return (int) $course['course_id'];
}

// Submits a course access request atomically; deduplicates pending requests via pending_key.
function apiRequestStudentCourseAccess(string $courseCode, int $studentId, string $studentNpk, string $requestNote = '', string $requesterRole = 'student'): array
{
    if ($studentId < 1 || !in_array($requesterRole, ['student', 'teacher'], true)) {
        throw new DlsValidationException('Sesi Student tidak valid. Silakan masuk kembali.');
    }
    $connection = db();
    $connection->beginTransaction();
    try {
        $courseId = assertStudentEligibleForCourseRequest($connection, $courseCode, $studentId, $studentNpk, $requesterRole);
        $pendingQuery = $connection->prepare("SELECT request_id FROM course_enrollment_requests WHERE pending_key=CONCAT(:student_id,':',:course_id) LIMIT 1");
        $pendingQuery->execute(['student_id' => $studentId, 'course_id' => $courseId]);
        $alreadyPending = (bool) $pendingQuery->fetch();
        if (!$alreadyPending) {
            $insertReqSql = 'INSERT INTO course_enrollment_requests'
                . '(student_id,course_id,request_type,requested_by_npk,requested_by_role,request_note) '
                . "VALUES(:student_id,:course_id,'student_request',:npk,:requester_role,:note)";
            $connection->prepare($insertReqSql)
                ->execute([
                    'student_id' => $studentId, 'course_id' => $courseId, 'npk' => $studentNpk,
                    'requester_role' => $requesterRole, 'note' => $requestNote !== '' ? $requestNote : null,
                ]);
        }
        $connection->commit();
        return ['status' => 'pending', 'already_pending' => $alreadyPending];
    } catch (Throwable $error) {
        if ($connection->inTransaction()) {
            $connection->rollBack();
        }
        if ($error instanceof PDOException && (string) ($error->errorInfo[1] ?? '') === '1062') {
            return ['status' => 'pending', 'already_pending' => true];
        }
        throw $error;
    }
}

// Fetches the course_id and material row when the student has active/completed enrollment access.
function resolveEnrolledCourseMaterial(PDO $connection, string $courseCode, int $materialId, int $studentId): ?array
{
    $courseQuery = $connection->prepare("SELECT c.course_id FROM courses c JOIN student_accounts student
      ON student.student_id=:student_id AND student.status='active'
      JOIN course_enrollments enrollment ON enrollment.course_id=c.course_id AND enrollment.student_id=student.student_id
        AND enrollment.enrollment_status IN ('active','completed')
      WHERE c.course_code=:course_code AND c.status='active' LIMIT 1");
    $courseQuery->execute(['student_id' => $studentId, 'course_code' => $courseCode]);
    $course = $courseQuery->fetch();
    if (!$course) {
        return null;
    }

    $materialQuery = $connection->prepare("SELECT m.material_id, COALESCE(m.min_read_minutes, 1) AS min_read_minutes
      FROM course_materials m
      JOIN course_sessions cs ON cs.session_id=m.session_id AND cs.status='active'
      WHERE cs.course_id=:course_id AND m.material_id=:material_id AND m.is_active=1 LIMIT 1");
    $materialQuery->execute(['course_id' => $course['course_id'], 'material_id' => $materialId]);
    $mat = $materialQuery->fetch();
    return $mat ? ['course_id' => (int) $course['course_id'], 'min_read_minutes' => (int) ($mat['min_read_minutes'] ?? 1)] : null;
}

// Persists incremental active reading progress or initializes the row on first open.
function recordMaterialReadingProgress(PDO $connection, array $resolved, int $materialId, int $studentId, bool $creditElapsed, bool $pause): array
{
    $minReadMinutes = max(0, $resolved['min_read_minutes']);
    $requiredSeconds = $minReadMinutes * 60;

    $lockQuery = $connection->prepare('SELECT progress_status, COALESCE(reading_seconds, 0) AS reading_seconds, last_active_at,
        CASE WHEN last_active_at IS NULL THEN 0 ELSE GREATEST(0, LEAST(20, TIMESTAMPDIFF(SECOND, last_active_at, UTC_TIMESTAMP()))) END AS delta_seconds
      FROM material_progress WHERE student_id=:student_id AND material_id=:material_id FOR UPDATE');
    $lockQuery->execute(['student_id' => $studentId, 'material_id' => $materialId]);
    $existing = $lockQuery->fetch();

    if (!$existing) {
        $connection->prepare("INSERT INTO material_progress(student_id,material_id,progress_status,opened_at,reading_seconds,last_active_at)
          VALUES(:student_id,:material_id,'in_progress',UTC_TIMESTAMP(),0," . ($pause ? 'NULL' : 'UTC_TIMESTAMP()') . ')')
            ->execute(['student_id' => $studentId, 'material_id' => $materialId]);
        $connection->prepare('UPDATE course_enrollments SET opened_at=COALESCE(opened_at, UTC_TIMESTAMP()) WHERE student_id=:student_id AND course_id=:course_id AND opened_at IS NULL')
            ->execute(['student_id' => $studentId, 'course_id' => $resolved['course_id']]);
        return ['reading_seconds' => 0, 'required_seconds' => $requiredSeconds, 'min_read_minutes' => $minReadMinutes, 'completed' => false];
    }

    if (($existing['progress_status'] ?? '') === 'completed') {
        return ['reading_seconds' => max((int) $existing['reading_seconds'], $requiredSeconds), 'required_seconds' => $requiredSeconds, 'min_read_minutes' => $minReadMinutes, 'completed' => true];
    }

    $nextSeconds = max(0, (int) $existing['reading_seconds']) + (($creditElapsed && $existing['last_active_at'] !== null) ? max(0, (int) $existing['delta_seconds']) : 0);
    $connection->prepare("UPDATE material_progress
      SET progress_status=IF(progress_status='not_started','in_progress',progress_status),
          opened_at=COALESCE(opened_at, UTC_TIMESTAMP()),
          reading_seconds=:reading_seconds,
          last_active_at=" . ($pause ? 'NULL' : 'UTC_TIMESTAMP()') . '
      WHERE student_id=:student_id AND material_id=:material_id')
        ->execute(['reading_seconds' => $nextSeconds, 'student_id' => $studentId, 'material_id' => $materialId]);
    return ['reading_seconds' => $nextSeconds, 'required_seconds' => $requiredSeconds, 'min_read_minutes' => $minReadMinutes, 'completed' => false];
}

/**
 * Tracks active material reading time server-side.
 * Heartbeats credit up to 20s per tick to limit idle inflation; pause=true clears last_active_at.
 */
function apiTouchMaterialReading(string $courseCode, int $materialId, int $studentId, bool $creditElapsed = false, bool $pause = false): array
{
    $defaultState = ['reading_seconds' => 0, 'required_seconds' => 60, 'min_read_minutes' => 1, 'completed' => false];
    if ($studentId < 1 || $materialId < 1) {
        return $defaultState;
    }
    $connection = db();
    $connection->beginTransaction();
    try {
        $resolved = resolveEnrolledCourseMaterial($connection, $courseCode, $materialId, $studentId);
        if (!$resolved) {
            $connection->rollBack();
            return $defaultState;
        }
        $result = recordMaterialReadingProgress($connection, $resolved, $materialId, $studentId, $creditElapsed, $pause);
        $connection->commit();
        return $result;
    } catch (Throwable $error) {
        if ($connection->inTransaction()) {
            $connection->rollBack();
        }
        throw $error;
    }
}

// Verifies minimum reading time for a material and returns required seconds.
function assertMaterialReadingRequirementMet(PDO $connection, int $studentId, int $materialId, int $minReadMinutes): int
{
    $requiredSeconds = max(0, $minReadMinutes) * 60;
    if ($requiredSeconds <= 0) {
        return $requiredSeconds;
    }
    $progQuery = $connection->prepare('SELECT progress_status, COALESCE(reading_seconds, 0) AS reading_seconds, last_active_at,
        CASE WHEN last_active_at IS NULL THEN 0 ELSE GREATEST(0, LEAST(20, TIMESTAMPDIFF(SECOND, last_active_at, UTC_TIMESTAMP()))) END AS delta_seconds
      FROM material_progress WHERE student_id=:student_id AND material_id=:material_id FOR UPDATE');
    $progQuery->execute(['student_id' => $studentId, 'material_id' => $materialId]);
    $prog = $progQuery->fetch();
    $delta = ($prog && $prog['last_active_at'] !== null) ? (int) $prog['delta_seconds'] : 0;
    $accumulated = $prog ? ((int) $prog['reading_seconds'] + $delta) : 0;
    if ((!$prog || ($prog['progress_status'] ?? '') !== 'completed') && $accumulated < $requiredSeconds) {
        $remaining = $requiredSeconds - $accumulated;
        $connection->rollBack();
        throw new InvalidArgumentException(sprintf('Harap baca dan pahami materi minimal %d menit sebelum menandai selesai (sisa waktu %02d:%02d).', $minReadMinutes, intdiv($remaining, 60), $remaining % 60));
    }
    return $requiredSeconds;
}

// Recomputes session module progress percentage for a student enrollment.
function recalculateCourseEnrollmentProgress(PDO $connection, int $studentId, int $courseId): void
{
    $countsQuery = $connection->prepare("SELECT COUNT(*) AS total_modules,
        SUM(CASE WHEN mat_total > 0 AND mat_completed = mat_total THEN 1 ELSE 0 END) AS completed_modules
      FROM (
        SELECT cs.session_id, COUNT(m.material_id) AS mat_total,
          SUM(CASE WHEN mp.progress_status='completed' THEN 1 ELSE 0 END) AS mat_completed
        FROM course_sessions cs JOIN course_materials m ON m.session_id=cs.session_id AND m.is_active=1
        LEFT JOIN material_progress mp ON mp.material_id=m.material_id AND mp.student_id=:student_id
        WHERE cs.course_id=:course_id AND cs.status='active' GROUP BY cs.session_id
      ) AS session_stats");
    $countsQuery->execute(['student_id' => $studentId, 'course_id' => $courseId]);
    $counts = $countsQuery->fetch() ?: ['total_modules' => 0, 'completed_modules' => 0];
    $progress = (int) $counts['total_modules'] > 0 ? (int) floor(((int) $counts['completed_modules'] / (int) $counts['total_modules']) * 100) : 0;
    $connection->prepare("UPDATE course_enrollments SET progress=IF(enrollment_status='completed',100,:progress) WHERE student_id=:student_id AND course_id=:course_id")
        ->execute(['progress' => $progress, 'student_id' => $studentId, 'course_id' => $courseId]);
}

// Marks a material completed once min_read_minutes is satisfied, then recalculates course progress.
function apiCompleteStudentMaterial(string $courseCode, int $materialId, int $studentId): bool
{
    if ($studentId < 1 || $materialId < 1) {
        return false;
    }
    $connection = db();
    $connection->beginTransaction();
    try {
        $resolved = resolveEnrolledCourseMaterial($connection, $courseCode, $materialId, $studentId);
        if (!$resolved) {
            $connection->rollBack();
            return false;
        }
        $requiredSeconds = assertMaterialReadingRequirementMet($connection, $studentId, $materialId, $resolved['min_read_minutes']);
        $upsertProgSql = 'INSERT INTO material_progress'
            . "(student_id,material_id,progress_status,opened_at,reading_seconds,last_active_at,completed_at)\n"
            . "          VALUES(:student_id,:material_id,'completed',UTC_TIMESTAMP(),:req_sec,NULL,UTC_TIMESTAMP())\n"
            . "          ON DUPLICATE KEY UPDATE progress_status='completed',"
            . 'opened_at=COALESCE(opened_at,UTC_TIMESTAMP()),'
            . 'reading_seconds=GREATEST(COALESCE(reading_seconds,0),:req_sec2),'
            . 'last_active_at=NULL,completed_at=COALESCE(completed_at,UTC_TIMESTAMP())';
        $connection->prepare($upsertProgSql)
            ->execute(['student_id' => $studentId, 'material_id' => $materialId, 'req_sec' => $requiredSeconds, 'req_sec2' => $requiredSeconds]);
        $connection->prepare('UPDATE course_enrollments SET opened_at=COALESCE(opened_at, UTC_TIMESTAMP()) WHERE student_id=:student_id AND course_id=:course_id AND opened_at IS NULL')
            ->execute(['student_id' => $studentId, 'course_id' => $resolved['course_id']]);

        recalculateCourseEnrollmentProgress($connection, $studentId, $resolved['course_id']);
        apiSyncStudentEnrollmentCompletion($connection, $studentId, $resolved['course_id']);
        $connection->commit();
        return true;
    } catch (Throwable $error) {
        if ($connection->inTransaction()) {
            $connection->rollBack();
        }
        throw $error;
    }
}

// Checks whether all active materials and non-empty quizzes in a course are completed.
function hasStudentCompletedAllCourseWork(PDO $connection, int $studentId, int $courseId): bool
{
    $matQ = $connection->prepare("SELECT COUNT(m.material_id) AS total_mats, SUM(CASE WHEN mp.progress_status = 'completed' THEN 1 ELSE 0 END) AS done_mats
      FROM course_sessions cs JOIN course_materials m ON m.session_id = cs.session_id AND m.is_active = 1
      LEFT JOIN material_progress mp ON mp.material_id = m.material_id AND mp.student_id = :student_id
      WHERE cs.course_id = :course_id AND cs.status = 'active'");
    $matQ->execute(['student_id' => $studentId, 'course_id' => $courseId]);
    $mat = $matQ->fetch() ?: ['total_mats' => 0, 'done_mats' => 0];
    $totalMats = (int) ($mat['total_mats'] ?? 0);
    $doneMats = (int) ($mat['done_mats'] ?? 0);

    $quizQ = $connection->prepare("SELECT COUNT(q.quiz_id) AS total_quizzes, SUM(CASE WHEN a.attempt_id IS NOT NULL THEN 1 ELSE 0 END) AS done_quizzes
      FROM course_quizzes q LEFT JOIN course_quiz_attempts a ON a.quiz_id = q.quiz_id AND a.student_id = :student_id
      WHERE q.course_id = :course_id AND q.status <> 'inactive' AND EXISTS (SELECT 1 FROM course_quiz_questions qq WHERE qq.quiz_id = q.quiz_id)");
    $quizQ->execute(['student_id' => $studentId, 'course_id' => $courseId]);
    $qz = $quizQ->fetch() ?: ['total_quizzes' => 0, 'done_quizzes' => 0];
    $totalQuizzes = (int) ($qz['total_quizzes'] ?? 0);
    $doneQuizzes = (int) ($qz['done_quizzes'] ?? 0);

    $materialsOk = $totalMats === 0 || $doneMats >= $totalMats;
    $quizzesOk = $totalQuizzes === 0 || $doneQuizzes >= $totalQuizzes;
    return ($totalMats > 0 || $totalQuizzes > 0) && $materialsOk && $quizzesOk;
}

// Promotes enrollment to 'completed' (progress=100) once all active materials and non-empty quizzes are done.
function apiSyncStudentEnrollmentCompletion(PDO $connection, int $studentId, int $courseId): bool
{
    if ($studentId < 1 || $courseId < 1 || !hasStudentCompletedAllCourseWork($connection, $studentId, $courseId)) {
        return false;
    }

    $markDoneSql = "UPDATE course_enrollments SET enrollment_status = 'completed', progress = 100, "
        . 'completed_at = COALESCE(completed_at, UTC_TIMESTAMP()) '
        . "WHERE student_id = :student_id AND course_id = :course_id AND enrollment_status <> 'completed'";
    $connection->prepare($markDoneSql)
        ->execute(['student_id' => $studentId, 'course_id' => $courseId]);
    return true;
}

// Immediately enrolls a student in an optional, open-scope course.
function apiInstantEnrollOptionalCourse(string $courseCode, int $studentId): array
{
    if ($studentId < 1) {
        throw new DlsValidationException('Sesi Student tidak valid.');
    }
    $connection = db();
    $courseQuery = $connection->prepare("SELECT course_id, category, enrollment_scope FROM courses WHERE course_code=:code AND status='active' LIMIT 1");
    $courseQuery->execute(['code' => $courseCode]);
    $course = $courseQuery->fetch();
    if (!$course) {
        throw new DlsValidationException('Course tidak ditemukan atau belum aktif.');
    }
    $category = strtolower(trim((string) ($course['category'] ?? '')));
    $isOptionalAll = in_array($category, ['pilihan', 'opsional', 'optional'], true)
        && in_array(strtolower(trim((string) ($course['enrollment_scope'] ?? 'all'))), ['', 'all'], true);
    if (!$isOptionalAll) {
        throw new DlsValidationException('Anda tidak terdaftar pada course wajib atau terbatas ini.');
    }
    if (function_exists('studentIncompletePrerequisiteCourseIds')) {
        $missingPrereqs = studentIncompletePrerequisiteCourseIds($connection, (int) $course['course_id'], $studentId);
        if ($missingPrereqs !== []) {
            throw new DlsValidationException('Selesaikan course prasyarat terlebih dahulu sebelum mendaftar course ini.');
        }
    }
    $connection->prepare("INSERT INTO course_enrollments (course_id, student_id, enrollment_status, progress, created_at, updated_at)
      VALUES (:course_id, :student_id, 'active', 0, UTC_TIMESTAMP(), UTC_TIMESTAMP())
      ON DUPLICATE KEY UPDATE enrollment_status = IF(enrollment_status = 'completed', 'completed', 'active'), updated_at = UTC_TIMESTAMP()")
        ->execute(['course_id' => (int) $course['course_id'], 'student_id' => $studentId]);
    return ['course_code' => $courseCode, 'enrolled' => true];
}
