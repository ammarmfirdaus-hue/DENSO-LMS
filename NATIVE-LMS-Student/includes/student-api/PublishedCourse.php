<?php

declare(strict_types=1);

// Converts standard YouTube URLs into privacy-enhanced nocookie embed URLs.
function resolveCourseMaterialDisplayUrl(string $type, string $content): string
{
    if ($type !== 'video') {
        return $content;
    }
    $parts = parse_url($content);
    $host = strtolower((string) ($parts['host'] ?? ''));
    $videoId = '';
    if (in_array($host, ['youtu.be', 'www.youtu.be'], true)) {
        $videoId = trim((string) ($parts['path'] ?? ''), '/');
    } elseif (in_array($host, ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'], true)) {
        parse_str((string) ($parts['query'] ?? ''), $queryParams);
        $videoId = (string) ($queryParams['v'] ?? '');
        if ($videoId === '' && preg_match('~^/embed/([A-Za-z0-9_-]+)~', (string) ($parts['path'] ?? ''), $matches)) {
            $videoId = $matches[1];
        }
    }
    return preg_match('/^[A-Za-z0-9_-]{6,20}$/', $videoId)
        ? 'https://www.youtube-nocookie.com/embed/' . $videoId
        : $content;
}

// Loads session-level quizzes (Pretest & Quiz Modul) keyed by session_id.
function loadCourseSessionQuizzes(int $courseId, int $studentId): array
{
    $sessionQuizzesByKey = [];
    try {
        $sqQuery = db()->prepare("SELECT q.quiz_id, q.session_id, q.quiz_type, q.title, q.description, q.passing_score, COALESCE(q.max_tab_violations, 3) AS max_tab_violations, q.status,
            (SELECT COUNT(*) FROM course_quiz_questions qq WHERE qq.quiz_id=q.quiz_id) AS question_count,
            a.attempt_id, a.score, COALESCE(a.score_released, 0) AS score_released, a.correct_count, a.total_questions, a.submitted_at
          FROM course_quizzes q
          LEFT JOIN course_quiz_attempts a ON a.quiz_id=q.quiz_id AND a.student_id=:student_id
          WHERE q.course_id=:course_id AND q.session_id > 0 AND q.status <> 'inactive'");
        $sqQuery->execute(['student_id' => $studentId, 'course_id' => $courseId]);
        foreach ($sqQuery->fetchAll() as $sqRow) {
            $sqReleased = $sqRow['attempt_id'] !== null && (int) ($sqRow['score_released'] ?? 0) === 1;
            $sessionQuizzesByKey[(string) $sqRow['session_id']] = [
                'quiz_id' => (int) $sqRow['quiz_id'],
                'title' => (string) $sqRow['title'],
                'description' => (string) ($sqRow['description'] ?? ''),
                'passing_score' => (float) ($sqRow['passing_score'] ?? 75),
                'max_tab_violations' => (int) ($sqRow['max_tab_violations'] ?? 3),
                'question_count' => (int) ($sqRow['question_count'] ?? 0),
                'attempt_id' => $sqRow['attempt_id'] !== null ? (int) $sqRow['attempt_id'] : null,
                'score_released' => $sqReleased,
                'score' => $sqReleased && $sqRow['score'] !== null ? (float) $sqRow['score'] : null,
                'submitted_at' => $sqRow['submitted_at'] ?? null,
                'status' => $sqRow['attempt_id'] !== null ? 'selesai' : 'terkunci',
            ];
        }
    } catch (Throwable $e) {
        // Ignore if schema differs
    }
    return $sessionQuizzesByKey;
}

// Applies sequential unlock state across pretest, modules, materials, and session quizzes.
function computeSequentialSessionUnlockState(array &$sessions): array
{
    $courseMaterials = [];
    $previousAllCompleted = true;
    foreach ($sessions as &$courseSession) {
        $cat = (string) ($courseSession['session_category'] ?? 'modul');
        if ($cat === 'pretest') {
            $sq = &$courseSession['session_quiz'];
            if ($sq && (int) ($sq['question_count'] ?? 0) > 0) {
                if ($sq['attempt_id'] !== null) {
                    $sq['status'] = 'selesai';
                    $courseSession['status'] = 'selesai';
                } elseif ($previousAllCompleted) {
                    $sq['status'] = 'belum_dimulai';
                    $courseSession['status'] = 'sedang_dipelajari';
                    $previousAllCompleted = false;
                } else {
                    $sq['status'] = 'terkunci';
                    $courseSession['status'] = 'terkunci';
                }
            } else {
                $courseSession['status'] = $previousAllCompleted ? 'sedang_dipelajari' : 'terkunci';
            }
            unset($sq);
            continue;
        }
        if ($cat === 'posttest') {
            $courseSession['status'] = $previousAllCompleted ? 'sedang_dipelajari' : 'terkunci';
            continue;
        }

        foreach ($courseSession['materials'] as &$courseMaterial) {
            if ($courseMaterial['status'] !== 'selesai') {
                if (!$previousAllCompleted) {
                    $courseMaterial['status'] = 'terkunci';
                }
                $previousAllCompleted = false;
            }
            $courseMaterials[] = $courseMaterial;
        }
        unset($courseMaterial);

        $materialCount = count($courseSession['materials']);
        $completedCount = count(array_filter($courseSession['materials'], static fn ($m) => $m['status'] === 'selesai'));
        $unlockedCount = count(array_filter($courseSession['materials'], static fn ($m) => $m['status'] !== 'terkunci'));
        $matsAllDone = $materialCount > 0 && $completedCount === $materialCount;

        $sq = &$courseSession['session_quiz'];
        if ($sq && (int) ($sq['question_count'] ?? 0) > 0) {
            if ($sq['attempt_id'] !== null) {
                $sq['status'] = 'selesai';
            } elseif ($matsAllDone || ($materialCount === 0 && $previousAllCompleted)) {
                $sq['status'] = 'belum_dimulai';
                $previousAllCompleted = false;
            } else {
                $sq['status'] = 'terkunci';
            }
            if ($matsAllDone && $sq['status'] === 'selesai') {
                $courseSession['status'] = 'selesai';
            } elseif ($unlockedCount > 0 || $sq['status'] === 'belum_dimulai') {
                $courseSession['status'] = 'sedang_dipelajari';
            } else {
                $courseSession['status'] = 'terkunci';
            }
        } elseif ($matsAllDone) {
            $courseSession['status'] = 'selesai';
        } elseif ($unlockedCount > 0) {
            $courseSession['status'] = 'sedang_dipelajari';
        } else {
            $courseSession['status'] = 'terkunci';
        }
        unset($sq);
    }
    unset($courseSession);
    return [array_values($courseMaterials), $previousAllCompleted];
}

// Builds normalized post-test summary from a raw quiz/attempt row without hitting the DB.
function buildPostTestSummaryFromRow(?array $row, bool $allMaterialsCompleted): array
{
    if (!$row) {
        return ['has_quiz' => false, 'status' => 'terkunci', 'questions' => [], 'question_count' => 0, 'score' => null, 'attempt' => null];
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

// Formats a raw course_quizzes + attempt row into a session_quiz payload.
function formatSessionQuizEntry(array $sqRow): array
{
    $sqReleased = $sqRow['attempt_id'] !== null && (int) ($sqRow['score_released'] ?? 0) === 1;
    return [
        'quiz_id' => (int) $sqRow['quiz_id'],
        'title' => (string) $sqRow['title'],
        'description' => (string) ($sqRow['description'] ?? ''),
        'passing_score' => (float) ($sqRow['passing_score'] ?? 75),
        'max_tab_violations' => (int) ($sqRow['max_tab_violations'] ?? 3),
        'question_count' => (int) ($sqRow['question_count'] ?? 0),
        'attempt_id' => $sqRow['attempt_id'] !== null ? (int) $sqRow['attempt_id'] : null,
        'score_released' => $sqReleased,
        'score' => $sqReleased && $sqRow['score'] !== null ? (float) $sqRow['score'] : null,
        'submitted_at' => $sqRow['submitted_at'] ?? null,
        'status' => $sqRow['attempt_id'] !== null ? 'selesai' : 'terkunci',
    ];
}

// Shared payload builder used by both single-course detail and batched catalog loading.
function assemblePublishedStudentCourse(array $row, array $sessionItems, array $sessionQuizzesByKey, ?array $postTestRow, int $studentId): array
{
    $thumbnailUrl = resolveCourseThumbnailUrl($row['thumbnail_path'] ?? null);
    $accessStatus = (string) ($row['access_status'] ?? 'not_requested');
    $sessionsById = [];
    foreach ($sessionItems as $item) {
        $sessionKey = (string) $item['session_id'];
        if (!isset($sessionsById[$sessionKey])) {
            $publicSid = (string) ($item['source_session_id'] ?: $item['session_id']);
            $sessionsById[$sessionKey] = [
                'id' => $publicSid,
                'title' => $item['session_title'],
                'session_category' => (string) ($item['session_category'] ?? 'modul'),
                'status' => 'sedang_dipelajari',
                'materials' => [],
                'session_quiz' => $sessionQuizzesByKey[$publicSid] ?? ($sessionQuizzesByKey[$sessionKey] ?? null),
            ];
        }
        if ($item['material_id'] === null) {
            continue;
        }
        $type = $item['material_type'] === 'document' ? 'office' : $item['material_type'];
        $content = (string) ($item['content'] ?? '');
        $displayUrl = resolveCourseMaterialDisplayUrl($type, $content);
        $resolvedMaterialUrl = resolvePublicApiAssetUrl((string) ($item['file_path'] ?? '')) ?? '';
        $minReadMinutes = max(0, (int) ($item['min_read_minutes'] ?? 1));
        $sessionsById[$sessionKey]['materials'][] = [
            'id' => (string) $item['material_id'], 'title' => $item['material_title'], 'type' => $type,
            'content' => $content, 'file_url' => $resolvedMaterialUrl, 'file_path' => $resolvedMaterialUrl,
            'filename' => $item['material_title'], 'url' => in_array($type, ['video', 'link'], true) ? $displayUrl : '',
            'status' => ($item['material_progress_status'] ?? '') === 'completed' ? 'selesai' : (($item['material_progress_status'] ?? '') === 'in_progress' ? 'sedang_dipelajari' : 'belum_dimulai'),
            'material_id' => (int) $item['material_id'], 'min_read_minutes' => $minReadMinutes,
            'required_seconds' => $minReadMinutes * 60, 'reading_seconds' => max(0, (int) ($item['reading_seconds'] ?? 0)),
            'opened_at' => $item['material_opened_at'] ?? null, 'completed_at' => $item['material_completed_at'] ?? null,
            'duration' => $minReadMinutes > 0 ? ($minReadMinutes . ' Menit Baca') : ($type === 'pdf' || $type === 'office' ? 'Dokumen' : 'Materi'),
            'content_blocks' => $type === 'text' ? [['type' => 'text', 'content' => $content]] : ($type === 'link' ? [['type' => 'external_link', 'url' => $displayUrl, 'title' => 'Buka tautan materi']] : []),
        ];
    }

    $sessions = array_values($sessionsById);
    [$courseMaterials, $previousAllCompleted] = computeSequentialSessionUnlockState($sessions);
    $completedMaterials = count(array_filter($courseMaterials, static fn ($m) => $m['status'] === 'selesai'));
    $allMaterialsCompleted = count($courseMaterials) > 0 && $completedMaterials === count($courseMaterials);
    $modulesWithMaterials = array_values(array_filter($sessions, static fn ($s) => count($s['materials']) > 0 || !empty($s['session_quiz']['question_count'])));
    $totalModules = count($modulesWithMaterials);
    $completedModules = count(array_filter($modulesWithMaterials, static fn ($s) => ($s['status'] ?? '') === 'selesai'));
    $moduleProgress = $totalModules > 0 ? (int) floor(($completedModules / $totalModules) * 100) : 0;
    $quiz = buildPostTestSummaryFromRow($postTestRow, $allMaterialsCompleted && $previousAllCompleted);
    $hasPostTest = !empty($quiz['has_quiz']) && (int) ($quiz['question_count'] ?? 0) > 0;
    $allCourseWorkDone = $moduleProgress >= 100 && ($allMaterialsCompleted || $totalModules > 0) && $previousAllCompleted && (!$hasPostTest || ($quiz['status'] ?? '') === 'selesai');

    if ($allCourseWorkDone && ($row['enrollment_status'] ?? '') !== 'completed' && $studentId > 0 && !empty($row['course_id'])) {
        try {
            db()->prepare("UPDATE course_enrollments SET enrollment_status='completed', progress=100, completed_at=COALESCE(completed_at, UTC_TIMESTAMP()) WHERE student_id=:student_id AND course_id=:course_id AND enrollment_status <> 'completed'")
                ->execute(['student_id' => $studentId, 'course_id' => (int) $row['course_id']]);
            $row['enrollment_status'] = 'completed';
            if (empty($row['completed_at'])) {
                $row['completed_at'] = gmdate('Y-m-d H:i:s');
            }
        } catch (Throwable $e) {
            // Ignore opportunistic completion sync failures.
        }
    }

    $progress = ($row['enrollment_status'] === 'completed' || $allCourseWorkDone) ? 100 : $moduleProgress;
    $status = ($row['enrollment_status'] === 'completed' || $allCourseWorkDone)
        ? 'selesai'
        : ($progress > 0 || $completedMaterials > 0 ? 'sedang_dipelajari' : 'belum_dimulai');
    foreach ($sessions as &$csPost) {
        if (($csPost['session_category'] ?? '') === 'posttest') {
            $csPost['status'] = ($quiz['status'] ?? 'terkunci') === 'selesai' ? 'selesai' : (($quiz['status'] ?? 'terkunci') === 'belum_dimulai' ? 'sedang_dipelajari' : 'terkunci');
        }
    }
    unset($csPost);

    $targetDiv = trim((string) ($row['target_division'] ?? ''));
    $studentDiv = trim((string) ($row['student_department'] ?? ''));
    $isMandatory = strtolower(trim((string) ($row['category'] ?? ''))) === 'wajib';
    $isDivisionMandatory = $isMandatory && $targetDiv !== '' && $studentDiv !== '' && strcasecmp($targetDiv, $studentDiv) === 0;
    $isCrossDivision = $isMandatory && $targetDiv !== '' && $studentDiv !== '' && strcasecmp($targetDiv, $studentDiv) !== 0;
    $courseFilters = [$row['category']];
    if ($targetDiv !== '') {
        $courseFilters[] = $targetDiv;
    }
    if ($isDivisionMandatory) {
        $courseFilters[] = 'Wajib Divisi';
    }

    return [
        'id' => $row['course_code'], 'title' => $row['title'], 'description' => $row['description'] ?? '',
        'thumbnail' => $thumbnailUrl, 'thumbnail_icon' => 'school', 'category' => $row['category'],
        'target_division' => $targetDiv !== '' ? $targetDiv : null,
        'is_division_mandatory' => $isDivisionMandatory, 'is_cross_division' => $isCrossDivision,
        'filters' => array_values(array_unique($courseFilters)), 'modules_count' => $totalModules > 0 ? $totalModules : count($sessions),
        'completed_modules' => $completedModules, 'status' => $status, 'progress' => $progress,
        'created_at' => $row['created_at'] ?? null, 'updated_at' => $row['updated_at'] ?? null,
        'enrolled_at' => $row['enrolled_at'] ?? null, 'opened_at' => $row['opened_at'] ?? null,
        'completed_at' => $row['completed_at'] ?? null, 'completion_date' => $row['completed_at'] ?? null,
        'graded_at' => $row['graded_at'] ?? null, 'grade_feedback' => $row['grade_feedback'] ?? null,
        'last_accessed' => $row['completed_at'] ?? ($row['opened_at'] ?? date('Y-m-d H:i:s')),
        'sessions' => $sessions, 'is_live' => true, 'has_access' => true, 'access_status' => $accessStatus,
        'quiz' => $quiz, 'quiz_score' => $row['quiz_score'] === null ? null : (float) $row['quiz_score'],
        'final_assessment' => ['status' => 'terkunci', 'history' => []],
        'forums' => ['materi' => [], 'quiz' => ['threads' => []], 'final_assessment' => ['threads' => []]],
    ];
}

// Formats a locked/catalog course row with zero enrollment access.
function buildLockedPublishedCourse(array $row, int $modCount): array
{
    $thumbnailUrl = resolveCourseThumbnailUrl($row['thumbnail_path'] ?? null);
    $publicId = function_exists('publicCourseId') ? publicCourseId((string) $row['course_code']) : (string) $row['course_code'];
    return [
        'id' => $row['course_code'], 'public_id' => $publicId, 'title' => $row['title'], 'description' => $row['description'] ?? '',
        'thumbnail' => $thumbnailUrl, 'thumbnail_icon' => 'school', 'category' => $row['category'],
        'enrollment_scope' => $row['enrollment_scope'] ?? 'all',
        'filters' => [$row['category']], 'modules_count' => $modCount, 'status' => 'belum_dimulai',
        'progress' => 0, 'created_at' => $row['created_at'] ?? null, 'updated_at' => $row['updated_at'] ?? null,
        'last_accessed' => null, 'sessions' => [], 'is_live' => true,
        'has_access' => false, 'access_status' => (string) ($row['access_status'] ?? 'not_requested'),
        'request_type' => $row['request_type'] ?? null, 'request_note' => $row['request_note'] ?? null,
        'decision_note' => $row['decision_note'] ?? null, 'enrollment_status' => $row['enrollment_status'],
        'quiz' => ['has_quiz' => false, 'status' => 'terkunci', 'questions' => [], 'question_count' => 0, 'score' => null, 'attempt' => null],
        'quiz_score' => null, 'final_assessment' => ['status' => 'terkunci', 'history' => []],
        'forums' => ['materi' => [], 'quiz' => ['threads' => []], 'final_assessment' => ['threads' => []]],
    ];
}

// Fetches a published course with its sessions, materials, quizzes, unlock state, and progress for a student.
function publishedStudentCourse(string $courseCode, int $studentId, bool $markOpened = false): ?array
{
    if ($studentId < 1) {
        return null;
    }
    $query = db()->prepare("SELECT c.course_id,c.course_code,c.title,c.description,c.category,c.target_division,c.enrollment_scope,c.thumbnail_path,c.created_at,c.updated_at,
      account.department AS student_department,
      COALESCE(e.progress,0) AS progress,COALESCE(e.enrollment_status,'available') AS enrollment_status,e.quiz_score,e.created_at AS enrolled_at,
      e.opened_at,e.completed_at,e.graded_at,e.grade_feedback,
      CASE WHEN e.enrollment_status IN ('active','completed') THEN 1 ELSE 0 END AS has_access,
      access_request.status AS access_status,access_request.request_type,access_request.request_note,access_request.decision_note
      FROM courses c
      JOIN student_accounts account ON account.student_id=:account_student_id AND account.status='active'
      LEFT JOIN course_enrollments e ON e.course_id=c.course_id AND e.student_id=:enrollment_student_id
      LEFT JOIN course_enrollment_requests access_request ON access_request.request_id=(
        SELECT MAX(request_id) FROM course_enrollment_requests WHERE student_id=:request_student_id AND course_id=c.course_id
      )
      WHERE c.course_code=:code AND c.status='active' LIMIT 1");
    $query->execute(['account_student_id' => $studentId, 'enrollment_student_id' => $studentId, 'request_student_id' => $studentId, 'code' => $courseCode]);
    $row = $query->fetch();
    if (!$row) {
        return null;
    }

    if ((int) $row['has_access'] !== 1) {
        $modCountStmt = db()->prepare('SELECT COUNT(*) FROM course_materials m INNER JOIN course_sessions s ON s.session_id = m.session_id WHERE s.course_id = :cid AND COALESCE(m.is_active, 1) = 1');
        $modCountStmt->execute(['cid' => (int) $row['course_id']]);
        $modCount = (int) $modCountStmt->fetchColumn();
        if ($modCount === 0) {
            $sessCountStmt = db()->prepare('SELECT COUNT(*) FROM course_sessions WHERE course_id = :cid');
            $sessCountStmt->execute(['cid' => (int) $row['course_id']]);
            $modCount = (int) $sessCountStmt->fetchColumn();
        }
        return buildLockedPublishedCourse($row, $modCount);
    }

    if ($markOpened && empty($row['opened_at'])) {
        try {
            db()->prepare('UPDATE course_enrollments SET opened_at=COALESCE(opened_at, UTC_TIMESTAMP()) WHERE student_id=:student_id AND course_id=:course_id AND opened_at IS NULL')
                ->execute(['student_id' => $studentId, 'course_id' => $row['course_id']]);
            $row['opened_at'] = gmdate('Y-m-d H:i:s');
        } catch (Throwable $e) {
            // Ignore if the column does not exist in older schemas.
        }
    }

    $sessionQuery = db()->prepare("SELECT s.session_id,s.source_session_id,s.title AS session_title,
        COALESCE(s.session_category, 'modul') AS session_category,s.sort_order AS session_sort,
        m.material_id,m.title AS material_title,m.material_type,COALESCE(m.min_read_minutes, 1) AS min_read_minutes,m.content,m.file_path,m.sort_order AS material_sort,
        mp.progress_status AS material_progress_status,COALESCE(mp.reading_seconds, 0) AS reading_seconds,
        mp.opened_at AS material_opened_at,mp.completed_at AS material_completed_at
      FROM course_sessions s LEFT JOIN course_materials m ON m.session_id=s.session_id AND m.is_active=1
      LEFT JOIN material_progress mp ON mp.material_id=m.material_id AND mp.student_id=:student_id
      WHERE s.course_id=:course_id AND s.status='active'
      ORDER BY CASE COALESCE(s.session_category, 'modul') WHEN 'pretest' THEN 1 WHEN 'modul' THEN 2 WHEN 'posttest' THEN 3 ELSE 2 END,
        s.sort_order,s.session_id,m.sort_order,m.material_id");
    $sessionQuery->execute(['student_id' => $studentId, 'course_id' => $row['course_id']]);

    $sessionQuizzesByKey = loadCourseSessionQuizzes((int) $row['course_id'], $studentId);
    $postTestStmt = db()->prepare("SELECT q.quiz_id,q.session_id,q.quiz_type,q.title,q.description,q.passing_score,COALESCE(q.max_tab_violations,3) AS max_tab_violations,q.status,
        (SELECT COUNT(*) FROM course_quiz_questions question WHERE question.quiz_id=q.quiz_id) AS question_count,
        quiz_attempt.attempt_id,quiz_attempt.score,COALESCE(quiz_attempt.score_released, 0) AS score_released,
        quiz_attempt.released_at,quiz_attempt.grader_feedback,
        quiz_attempt.correct_count,quiz_attempt.total_questions,quiz_attempt.submitted_at
      FROM course_quizzes q
      LEFT JOIN course_quiz_attempts quiz_attempt ON quiz_attempt.quiz_id=q.quiz_id AND quiz_attempt.student_id=:student_id
      WHERE q.course_id=:course_id AND (q.quiz_type='post_test' OR q.session_id=0) LIMIT 1");
    $postTestStmt->execute(['student_id' => $studentId, 'course_id' => (int) $row['course_id']]);
    $postTestRow = $postTestStmt->fetch() ?: null;

    return assemblePublishedStudentCourse($row, $sessionQuery->fetchAll(), $sessionQuizzesByKey, $postTestRow, $studentId);
}
