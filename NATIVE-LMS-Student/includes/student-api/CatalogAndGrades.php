<?php
declare(strict_types=1);

// Rewrites API asset URLs (thumbnails, material files) to the active SSO_API_URL to avoid mixed content or stale tunnel hosts.
function resolvePublicApiAssetUrl(?string $rawUrl): ?string
{
    $value = trim((string) $rawUrl);
    if ($value === '') return null;
    $apiBase = defined('SSO_API_URL') ? rtrim((string) SSO_API_URL, '/') : '';
    if (preg_match('/^https?:\/\//i', $value) === 1) {
        if ($apiBase !== '' && preg_match('#^https?://(?:127\.0\.0\.1|localhost|[^/]+\.trycloudflare\.com)(?::\d+)?/api/v1(/.*)$#i', $value, $matches) === 1) {
            return $apiBase . $matches[1];
        }
        return $value;
    }
    if ($apiBase === '') return null;
    return $apiBase . (str_starts_with($value, '/') ? $value : '/' . $value);
}

// Resolves a stored thumbnail_path to a browser-loadable URL.
function resolveCourseThumbnailUrl(?string $thumbnailPath): ?string
{
    return resolvePublicApiAssetUrl($thumbnailPath);
}

// Maps an internal quiz/session category pair to a localized evaluation type label.
function classifyQuizEvalType(string $sessionCategory, string $quizType, int $sessionId): string
{
    if ($sessionCategory === 'pretest') return 'Pretest';
    if ($quizType === 'module_quiz' || $sessionId > 0) return 'Quiz Modul';
    return 'Post Test';
}

// Fetches active catalog courses enriched with this student's enrollment, request status, and division flags.
function apiCourses(int $studentId): array
{
    if ($studentId < 1) return [];
    $query = db()->prepare("SELECT c.course_id,c.course_code,c.title,c.description,c.category,c.target_division,c.enrollment_scope,c.thumbnail_path,
      account.department AS student_department,
      COALESCE(e.progress,0) AS progress,COALESCE(e.enrollment_status,'available') AS enrollment_status,
      CASE WHEN e.enrollment_status IN ('active','completed') THEN 1 ELSE 0 END AS has_access,
      access_request.status AS access_status,access_request.request_type,access_request.request_note,access_request.decision_note
      FROM courses c
      JOIN student_accounts account ON account.student_id=:account_student_id AND account.status='active'
      LEFT JOIN course_enrollments e ON e.course_id=c.course_id AND e.student_id=:enrollment_student_id
      LEFT JOIN course_enrollment_requests access_request ON access_request.request_id=(
        SELECT MAX(request_id) FROM course_enrollment_requests WHERE student_id=:request_student_id AND course_id=c.course_id
      )
      WHERE c.status='active' ORDER BY COALESCE(e.updated_at, c.created_at, c.updated_at) DESC, c.course_id DESC");
    $query->execute(['account_student_id' => $studentId, 'enrollment_student_id' => $studentId, 'request_student_id' => $studentId]);
    return array_map(static function (array $row): array {
        $resolved = resolveCourseThumbnailUrl($row['thumbnail_path'] ?? null);
        $row['thumbnail_path'] = $resolved;
        $row['thumbnail'] = $resolved;
        $targetDiv = trim((string) ($row['target_division'] ?? ''));
        $studentDiv = trim((string) ($row['student_department'] ?? ''));
        $isMandatory = strtolower(trim((string) ($row['category'] ?? ''))) === 'wajib';
        $row['target_division'] = $targetDiv !== '' ? $targetDiv : null;
        $row['is_division_mandatory'] = $isMandatory && $targetDiv !== '' && $studentDiv !== '' && strcasecmp($targetDiv, $studentDiv) === 0;
        $row['is_cross_division'] = $isMandatory && $targetDiv !== '' && $studentDiv !== '' && strcasecmp($targetDiv, $studentDiv) !== 0;
        return $row;
    }, $query->fetchAll());
}

// Returns aggregate enrollment counts and average completed progress for a student's dashboard.
function apiDashboard(int $studentId): array
{
    $query = db()->prepare("SELECT COUNT(*) AS total_courses,
      SUM(CASE WHEN e.enrollment_status='active' THEN 1 ELSE 0 END) AS active_courses,
      SUM(CASE WHEN e.enrollment_status='completed' THEN 1 ELSE 0 END) AS completed_courses,
      COALESCE(AVG(CASE WHEN e.enrollment_status='completed' THEN e.progress END),0) AS average_progress
      FROM course_enrollments e WHERE e.student_id=:student_id");
    $query->execute(['student_id' => $studentId]);
    return $query->fetch() ?: ['total_courses' => 0, 'active_courses' => 0, 'completed_courses' => 0, 'average_progress' => 0];
}

// Loads course grades and per-quiz evaluation statuses (pretest, module quizzes, post-test) for the authenticated student.
function apiStudentGrades(int $studentId): array
{
    if ($studentId < 1) return [];
    $connection = db();
    $query = $connection->prepare("SELECT c.course_id, c.course_code, c.title AS course_title, c.category,
        e.score, e.quiz_score, e.grade_feedback, e.graded_at, e.progress, e.enrollment_status,
        e.opened_at, e.created_at AS enrolled_at, e.completed_at,
        (SELECT COUNT(*) FROM course_materials cm
         JOIN course_sessions cs ON cs.session_id = cm.session_id
         WHERE cs.course_id = c.course_id AND cs.status = 'active' AND cm.is_active = 1) AS total_materials,
        (SELECT COUNT(*) FROM material_progress mp
         JOIN course_materials cm ON cm.material_id = mp.material_id
         JOIN course_sessions cs ON cs.session_id = cm.session_id
         WHERE cs.course_id = c.course_id AND cs.status = 'active' AND cm.is_active = 1
           AND mp.student_id = e.student_id AND mp.progress_status = 'completed') AS completed_materials
      FROM course_enrollments e
      JOIN courses c ON c.course_id = e.course_id
      WHERE e.student_id = :student_id
      ORDER BY COALESCE(e.graded_at, e.updated_at) DESC, c.course_id DESC");
    $query->execute(['student_id' => $studentId]);
    $rows = $query->fetchAll();
    if (!$rows) return [];

    $courseIds = array_values(array_unique(array_map(static fn($r) => (int) $r['course_id'], $rows)));
    $placeholders = implode(',', array_fill(0, count($courseIds), '?'));
    $evalsByCourse = [];
    try {
        $qStmt = $connection->prepare("
            SELECT q.course_id, q.quiz_id, q.quiz_type, q.session_id, q.title AS quiz_title, q.passing_score,
                cs.title AS session_title, cs.session_category,
                a.attempt_id, a.score, COALESCE(a.score_released, 0) AS score_released,
                a.released_at, a.grader_feedback, a.submitted_at
            FROM course_quizzes q
            LEFT JOIN course_sessions cs ON cs.course_id = q.course_id
              AND (cs.source_session_id = q.session_id OR cs.session_id = q.session_id)
            LEFT JOIN course_quiz_attempts a ON a.quiz_id = q.quiz_id AND a.student_id = ?
            WHERE q.course_id IN ({$placeholders}) AND q.status <> 'inactive'
            ORDER BY FIELD(COALESCE(cs.session_category, IF(q.quiz_type = 'post_test', 'posttest', 'modul')), 'pretest', 'modul', 'module', 'posttest'),
                     COALESCE(cs.sort_order, 9999) ASC, q.quiz_id ASC
        ");
        $qStmt->execute(array_merge([$studentId], $courseIds));
        foreach ($qStmt->fetchAll() as $qRow) {
            $cid = (int) $qRow['course_id'];
            $evalType = classifyQuizEvalType((string) ($qRow['session_category'] ?? ''), (string) ($qRow['quiz_type'] ?? ''), (int) ($qRow['session_id'] ?? 0));
            $hasAttempt = $qRow['attempt_id'] !== null;
            $released = $hasAttempt && (int) ($qRow['score_released'] ?? 0) === 1;
            $evalsByCourse[$cid][] = [
                'quiz_id' => (int) $qRow['quiz_id'],
                'eval_type' => $evalType,
                'quiz_title' => (string) ($qRow['quiz_title'] ?? $evalType),
                'passing_score' => (float) ($qRow['passing_score'] ?? 75),
                'has_attempt' => $hasAttempt,
                'score_released' => $released,
                'score' => $released ? (float) $qRow['score'] : null,
                'submitted_at' => $qRow['submitted_at'] ?? null,
                'released_at' => $qRow['released_at'] ?? null,
                'grader_feedback' => $released ? ($qRow['grader_feedback'] ?? null) : null,
            ];
        }
    } catch (Throwable $e) {
        // Fallback if schema differs
    }

    foreach ($rows as &$r) {
        $cid = (int) $r['course_id'];
        $evals = $evalsByCourse[$cid] ?? [];
        $pretest = null;
        $posttest = null;
        $moduleQuizzes = [];
        $pendingCount = 0;
        foreach ($evals as $ev) {
            if ($ev['has_attempt'] && !$ev['score_released']) $pendingCount++;
            if ($ev['eval_type'] === 'Pretest' && $pretest === null) $pretest = $ev;
            elseif ($ev['eval_type'] === 'Post Test' && $posttest === null) $posttest = $ev;
            elseif ($ev['eval_type'] === 'Quiz Modul') $moduleQuizzes[] = $ev;
        }
        $r['public_id'] = function_exists('publicCourseId') ? publicCourseId((string) $r['course_code']) : (string) $r['course_code'];
        $r['pretest'] = $pretest;
        $r['posttest'] = $posttest;
        $r['module_quizzes'] = $moduleQuizzes;
        $r['evaluations'] = $evals;
        $r['pending_grading_count'] = $pendingCount;
    }
    unset($r);
    return $rows;
}

// Returns full course payloads (with sessions, materials, and progress) for every active course.
function publishedStudentCourses(int $studentId): array
{
    if ($studentId < 1) return [];
    $query = db()->prepare("SELECT c.course_code
      FROM courses c
      LEFT JOIN course_enrollments e ON e.course_id = c.course_id AND e.student_id = :student_id
      WHERE c.status = 'active'
      ORDER BY COALESCE(e.created_at, c.created_at, c.updated_at) DESC, c.course_id DESC");
    $query->execute(['student_id' => $studentId]);
    $courses = [];
    foreach ($query->fetchAll() as $row) {
        $course = publishedStudentCourse((string) $row['course_code'], $studentId, false);
        if ($course) $courses[] = $course;
    }
    return $courses;
}

// Checks whether a course code exists and is currently published (status = 'active').
function apiGetCoursePublishStatus(string $courseCode): array
{
    $courseCode = trim($courseCode);
    if ($courseCode === '') return ['found' => false, 'published' => false, 'title' => '', 'course_code' => ''];
    try {
        $stmt = db()->prepare('SELECT course_code, title, status FROM courses WHERE course_code = :code LIMIT 1');
        $stmt->execute(['code' => $courseCode]);
        $row = $stmt->fetch();
        if (!$row) return ['found' => false, 'published' => false, 'title' => '', 'course_code' => $courseCode];
        return [
            'found' => true,
            'published' => ((string) ($row['status'] ?? '')) === 'active',
            'title' => (string) ($row['title'] ?? ''),
            'course_code' => (string) ($row['course_code'] ?? $courseCode),
        ];
    } catch (Throwable $error) {
        error_log('apiGetCoursePublishStatus failed: ' . $error->getMessage());
        return ['found' => false, 'published' => true, 'title' => '', 'course_code' => $courseCode];
    }
}

