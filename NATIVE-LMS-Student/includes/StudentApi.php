<?php
declare(strict_types=1);
require_once __DIR__ . '/Database.php';

/**
 * Mengubah URL aset API (thumbnail course, file materi) agar selalu mengarah ke SSO_API_URL aktif
 * (menghindari Mixed Content / pelanggaran CSP jika database menyimpan URL 127.0.0.1 atau tunnel lama).
 */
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

/**
 * Mengubah nilai thumbnail_path course dari MySQL menjadi URL gambar lengkap yang dapat dimuat browser.
 */
function resolveCourseThumbnailUrl(?string $thumbnailPath): ?string
{
    return resolvePublicApiAssetUrl($thumbnailPath);
}

/**
 * Mengambil daftar katalog kursus aktif beserta progres enrollment student dari MySQL.
 *
 * @param int $studentId ID unik student.
 * @return array<array<string, mixed>> Daftar kursus aktif.
 */
function apiCourses(int $studentId): array
{
    if ($studentId < 1) return [];
    $query = db()->prepare("SELECT c.course_id,c.course_code,c.title,c.description,c.category,c.enrollment_scope,c.thumbnail_path,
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
        return $row;
    }, $query->fetchAll());
}

/**
 * Mengambil ringkasan statistik pembelajaran student (total kursus, kursus aktif, selesai, rata-rata progres).
 *
 * @param int $studentId ID unik student.
 * @return array<string, mixed> Statistik pembelajaran student.
 */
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

/**
 * Nilai course milik student aktif saja. Identitas diambil dari sesi SSO yang tervalidasi.
 * @param int $studentId ID akun student.
 * @return array<array<string, mixed>>
 */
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

    // Fetch all quizzes & attempts for this student across enrolled courses in 1 query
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
            $cat = (string) ($qRow['session_category'] ?? '');
            if ($cat === 'pretest') {
                $evalType = 'Pretest';
            } elseif (($qRow['quiz_type'] ?? '') === 'module_quiz' || (int) ($qRow['session_id'] ?? 0) > 0) {
                $evalType = 'Quiz Modul';
            } else {
                $evalType = 'Post Test';
            }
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
            if ($ev['has_attempt'] && !$ev['score_released']) {
                $pendingCount++;
            }
            if ($ev['eval_type'] === 'Pretest' && $pretest === null) {
                $pretest = $ev;
            } elseif ($ev['eval_type'] === 'Post Test' && $posttest === null) {
                $posttest = $ev;
            } elseif ($ev['eval_type'] === 'Quiz Modul') {
                $moduleQuizzes[] = $ev;
            }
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

/**
 * Mengambil detail kursus terbit lengkap beserta sesi dan materi terbit untuk student yang berhak.
 *
 * @param string $courseCode Kode unik kursus.
 * @param int $studentId ID unik student.
 * @param bool $markOpened Catat opened_at ketika student benar-benar membuka kursus.
 * @return array<string, mixed>|null Data detail kursus atau null jika tidak ditemukan/tidak aktif.
 */
function publishedStudentCourse(string $courseCode, int $studentId, bool $markOpened = false): ?array
{
    if ($studentId < 1) return null;
    $query = db()->prepare("SELECT c.course_id,c.course_code,c.title,c.description,c.category,c.enrollment_scope,c.thumbnail_path,c.created_at,c.updated_at,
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
    if (!$row) return null;

    $thumbnailUrl = resolveCourseThumbnailUrl($row['thumbnail_path'] ?? null);
    $publicId = function_exists('publicCourseId') ? publicCourseId((string) $row['course_code']) : (string) $row['course_code'];
    $accessStatus = (string) ($row['access_status'] ?? 'not_requested');
    if ((int) $row['has_access'] !== 1) {
        $modCountStmt = db()->prepare('SELECT COUNT(*) FROM course_materials m INNER JOIN course_sessions s ON s.session_id = m.session_id WHERE s.course_id = :cid AND COALESCE(m.is_active, 1) = 1');
        $modCountStmt->execute(['cid' => (int) $row['course_id']]);
        $modCount = (int) $modCountStmt->fetchColumn();
        if ($modCount === 0) {
            $sessCountStmt = db()->prepare('SELECT COUNT(*) FROM course_sessions WHERE course_id = :cid');
            $sessCountStmt->execute(['cid' => (int) $row['course_id']]);
            $modCount = (int) $sessCountStmt->fetchColumn();
        }
        return [
            'id' => $row['course_code'], 'public_id' => $publicId, 'title' => $row['title'], 'description' => $row['description'] ?? '',
            'thumbnail' => $thumbnailUrl, 'thumbnail_icon' => 'school', 'category' => $row['category'],
            'enrollment_scope' => $row['enrollment_scope'] ?? 'all',
            'filters' => [$row['category']], 'modules_count' => $modCount, 'status' => 'belum_dimulai',
            'progress' => 0, 'created_at' => $row['created_at'] ?? null, 'updated_at' => $row['updated_at'] ?? null,
            'last_accessed' => null, 'sessions' => [], 'is_live' => true,
            'has_access' => false, 'access_status' => $accessStatus,
            'request_type' => $row['request_type'] ?? null, 'request_note' => $row['request_note'] ?? null,
            'decision_note' => $row['decision_note'] ?? null, 'enrollment_status' => $row['enrollment_status'],
            'quiz' => ['has_quiz' => false, 'status' => 'terkunci', 'questions' => [], 'question_count' => 0, 'score' => null, 'attempt' => null],
            'quiz_score' => null, 'final_assessment' => ['status' => 'terkunci', 'history' => []],
            'forums' => ['materi' => [], 'quiz' => ['threads' => []], 'final_assessment' => ['threads' => []]],
        ];
    }

    // Catat waktu pertama kali student benar-benar membuka course ini.
    if ($markOpened && empty($row['opened_at'])) {
        try {
            $markCourseOpen = db()->prepare("UPDATE course_enrollments SET opened_at=COALESCE(opened_at, UTC_TIMESTAMP()) WHERE student_id=:student_id AND course_id=:course_id AND opened_at IS NULL");
            $markCourseOpen->execute(['student_id' => $studentId, 'course_id' => $row['course_id']]);
            $row['opened_at'] = gmdate('Y-m-d H:i:s');
        } catch (Throwable $e) {
            // Abaikan bila kolom belum tersedia di lingkungan lama
        }
    }

    // Fetch all active sessions and their materials together to avoid one query
    // for every session on a course detail page.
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

    // Fetch session-level quizzes (Pretest & Quiz Modul) for this course
    $sessionQuizzesByKey = [];
    try {
        $sqQuery = db()->prepare("SELECT q.quiz_id, q.session_id, q.quiz_type, q.title, q.description, q.passing_score, COALESCE(q.max_tab_violations, 3) AS max_tab_violations, q.status,
            (SELECT COUNT(*) FROM course_quiz_questions qq WHERE qq.quiz_id=q.quiz_id) AS question_count,
            a.attempt_id, a.score, COALESCE(a.score_released, 0) AS score_released, a.correct_count, a.total_questions, a.submitted_at
          FROM course_quizzes q
          LEFT JOIN course_quiz_attempts a ON a.quiz_id=q.quiz_id AND a.student_id=:student_id
          WHERE q.course_id=:course_id AND q.session_id > 0 AND q.status <> 'inactive'");
        $sqQuery->execute(['student_id' => $studentId, 'course_id' => $row['course_id']]);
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

    $sessionsById = [];
    foreach ($sessionQuery->fetchAll() as $item) {
        $sessionKey = (string) $item['session_id'];
        if (!isset($sessionsById[$sessionKey])) {
            $publicSid = (string) ($item['source_session_id'] ?: $item['session_id']);
            $matchedQuiz = $sessionQuizzesByKey[$publicSid] ?? ($sessionQuizzesByKey[$sessionKey] ?? null);
            $sessionsById[$sessionKey] = [
                'id' => $publicSid,
                'title' => $item['session_title'],
                'session_category' => (string) ($item['session_category'] ?? 'modul'),
                'status' => 'sedang_dipelajari',
                'materials' => [],
                'session_quiz' => $matchedQuiz,
            ];
        }
        if ($item['material_id'] === null) continue;
        $material = [
            'material_id' => $item['material_id'], 'title' => $item['material_title'],
            'material_type' => $item['material_type'], 'content' => $item['content'],
            'file_path' => $item['file_path'], 'sort_order' => $item['material_sort'],
        ];
            $type = $material['material_type'] === 'document' ? 'office' : $material['material_type'];
            $content = (string) ($material['content'] ?? '');
            $displayUrl = $content;
            if ($type === 'video') {
                $parts = parse_url($content);
                $host = strtolower((string) ($parts['host'] ?? ''));
                $videoId = '';
                if (in_array($host, ['youtu.be', 'www.youtu.be'], true)) {
                    $videoId = trim((string) ($parts['path'] ?? ''), '/');
                } elseif (in_array($host, ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'], true)) {
                    parse_str((string) ($parts['query'] ?? ''), $queryParams);
                    $videoId = (string) ($queryParams['v'] ?? '');
                    if ($videoId === '' && preg_match('~^/embed/([A-Za-z0-9_-]+)~', (string) ($parts['path'] ?? ''), $matches)) $videoId = $matches[1];
                }
                if (preg_match('/^[A-Za-z0-9_-]{6,20}$/', $videoId)) $displayUrl = 'https://www.youtube-nocookie.com/embed/' . $videoId;
            }
            $resolvedMaterialUrl = resolvePublicApiAssetUrl((string) ($material['file_path'] ?? '')) ?? '';
            $minReadMinutes = max(0, (int) ($item['min_read_minutes'] ?? 1));
            $readingSeconds = max(0, (int) ($item['reading_seconds'] ?? 0));
            $sessionsById[$sessionKey]['materials'][] = [
                'id' => (string) $material['material_id'], 'title' => $material['title'], 'type' => $type,
                'content' => $content, 'file_url' => $resolvedMaterialUrl,
                'file_path' => $resolvedMaterialUrl, 'filename' => $material['title'],
                'url' => in_array($type, ['video', 'link'], true) ? $displayUrl : '',
                'status' => ($item['material_progress_status'] ?? '') === 'completed' ? 'selesai' : (($item['material_progress_status'] ?? '') === 'in_progress' ? 'sedang_dipelajari' : 'belum_dimulai'),
                'material_id' => (int) $item['material_id'],
                'min_read_minutes' => $minReadMinutes,
                'required_seconds' => $minReadMinutes * 60,
                'reading_seconds' => $readingSeconds,
                'opened_at' => $item['material_opened_at'] ?? null,
                'completed_at' => $item['material_completed_at'] ?? null,
                'duration' => $minReadMinutes > 0 ? ($minReadMinutes . ' Menit Baca') : ($type === 'pdf' || $type === 'office' ? 'Dokumen' : 'Materi'),
                'content_blocks' => $type === 'text' ? [['type' => 'text', 'content' => $content]] : ($type === 'link' ? [['type' => 'external_link', 'url' => $displayUrl, 'title' => 'Buka tautan materi']] : []),
            ];
    }
    $sessions = array_values($sessionsById);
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
            // Posttest session status will be synced with course Post Test summary below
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
        $completedCount = count(array_filter($courseSession['materials'], static fn($material) => $material['status'] === 'selesai'));
        $unlockedCount = count(array_filter($courseSession['materials'], static fn($material) => $material['status'] !== 'terkunci'));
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
        } else {
            if ($matsAllDone) {
                $courseSession['status'] = 'selesai';
            } elseif ($unlockedCount > 0) {
                $courseSession['status'] = 'sedang_dipelajari';
            } else {
                $courseSession['status'] = 'terkunci';
            }
        }
        unset($sq);
    }
    unset($courseSession);
    $courseMaterials = array_values($courseMaterials);
    $completedMaterials = count(array_filter($courseMaterials, static fn($material) => $material['status'] === 'selesai'));
    $allMaterialsCompleted = count($courseMaterials) > 0 && $completedMaterials === count($courseMaterials);
    $modulesWithMaterials = array_values(array_filter($sessions, static fn($s) => count($s['materials']) > 0 || !empty($s['session_quiz']['question_count'])));
    $totalModules = count($modulesWithMaterials);
    $completedModules = count(array_filter($modulesWithMaterials, static fn($s) => ($s['status'] ?? '') === 'selesai'));
    $moduleProgress = $totalModules > 0 ? (int) floor(($completedModules / $totalModules) * 100) : 0;
    $quiz = apiStudentCourseQuizSummary((string) $row['course_code'], $studentId, $allMaterialsCompleted && $previousAllCompleted);
    $hasPostTest = !empty($quiz['has_quiz']) && (int) ($quiz['question_count'] ?? 0) > 0;
    $postTestDone = !$hasPostTest || ($quiz['status'] ?? '') === 'selesai';
    $allCourseWorkDone = $moduleProgress >= 100 && ($allMaterialsCompleted || $totalModules > 0) && $previousAllCompleted && $postTestDone;

        if ($allCourseWorkDone && ($row['enrollment_status'] ?? '') !== 'completed' && $studentId > 0 && !empty($row['course_id'])) {
        try {
            $syncDone = db()->prepare("UPDATE course_enrollments SET enrollment_status='completed', progress=100, completed_at=COALESCE(completed_at, UTC_TIMESTAMP()) WHERE student_id=:student_id AND course_id=:course_id AND enrollment_status <> 'completed'");
            $syncDone->execute(['student_id' => $studentId, 'course_id' => (int) $row['course_id']]);
            $row['enrollment_status'] = 'completed';
            if (empty($row['completed_at'])) {
                $row['completed_at'] = gmdate('Y-m-d H:i:s');
            }
        } catch (Throwable $e) {
            // abaikan jika gagal sinkronisasi oportunistik
        }
    }

    $progress = ($row['enrollment_status'] === 'completed' || $allCourseWorkDone) ? 100 : $moduleProgress;
    $status = ($row['enrollment_status'] === 'completed' || $allCourseWorkDone)
        ? 'selesai'
        : ($progress > 0 || $completedMaterials > 0 ? 'sedang_dipelajari' : 'belum_dimulai');
    foreach ($sessions as &$csPost) {
        if (($csPost['session_category'] ?? '') === 'posttest') {
            $csPost['status'] = ($quiz['status'] ?? 'terkunci') === 'selesai'
                ? 'selesai'
                : (($quiz['status'] ?? 'terkunci') === 'belum_dimulai' ? 'sedang_dipelajari' : 'terkunci');
        }
    }
    unset($csPost);
    return [
        'id' => $row['course_code'], 'title' => $row['title'], 'description' => $row['description'] ?? '',
        'thumbnail' => $thumbnailUrl, 'thumbnail_icon' => 'school', 'category' => $row['category'],
        'filters' => [$row['category']], 'modules_count' => $totalModules > 0 ? $totalModules : count($sessions),
        'completed_modules' => $completedModules, 'status' => $status,
        'progress' => $progress, 'created_at' => $row['created_at'] ?? null, 'updated_at' => $row['updated_at'] ?? null,
        'enrolled_at' => $row['enrolled_at'] ?? null,
        'opened_at' => $row['opened_at'] ?? null,
        'completed_at' => $row['completed_at'] ?? null,
        'completion_date' => $row['completed_at'] ?? null,
        'graded_at' => $row['graded_at'] ?? null,
        'grade_feedback' => $row['grade_feedback'] ?? null,
        'last_accessed' => $row['completed_at'] ?? ($row['opened_at'] ?? date('Y-m-d H:i:s')), 'sessions' => $sessions, 'is_live' => true,
        'has_access' => true, 'access_status' => $accessStatus,
        'quiz' => $quiz, 'quiz_score' => $row['quiz_score'] === null ? null : (float) $row['quiz_score'],
        'final_assessment' => ['status' => 'terkunci', 'history' => []],
        'forums' => ['materi' => [], 'quiz' => ['threads' => []], 'final_assessment' => ['threads' => []]],
    ];
}

/** Ringkasan quiz course tanpa membocorkan kunci jawaban ke halaman Student. */
function apiStudentCourseQuizSummary(string $courseCode, int $studentId, bool $allMaterialsCompleted = false, ?int $quizId = null): array
{
    $quiz = ['has_quiz' => false, 'status' => 'terkunci', 'questions' => [], 'question_count' => 0, 'score' => null, 'attempt' => null];
    if ($studentId < 1) return $quiz;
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
    if ($quizId !== null && $quizId > 0) $params['quiz_id'] = $quizId;
    $query->execute($params);
    $row = $query->fetch();
    if (!$row) return $quiz;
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

/** Mengambil seluruh daftar evaluasi (Pretest, Quiz Modul, Post Test) beserta status publikasi nilainya untuk Detail Riwayat. */
function apiStudentCourseQuizScoresList(string $courseCode, int $studentId): array
{
    if ($studentId < 1 || trim($courseCode) === '') return [];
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
    $rows = $query->fetchAll();
    $list = [];
    foreach ($rows as $r) {
        $cat = (string) ($r['session_category'] ?? '');
        if ($cat === 'pretest') {
            $evalType = 'Pretest';
        } elseif (($r['quiz_type'] ?? '') === 'module_quiz' || (int) ($r['session_id'] ?? 0) > 0) {
            $evalType = 'Quiz Modul';
        } else {
            $evalType = 'Post Test';
        }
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

/** Detail quiz yang sudah terbit, berisi opsi tanpa kolom jawaban benar. */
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
    if (!$course) return null;
    if ($quizId !== null && $quizId > 0) {
        $quizQuery = db()->prepare("SELECT quiz_id,session_id,quiz_type,title,description,passing_score,COALESCE(max_tab_violations,3) AS max_tab_violations,status FROM course_quizzes
          WHERE course_id=:course_id AND quiz_id=:quiz_id LIMIT 1");
        $quizQuery->execute(['course_id' => $course['course_id'], 'quiz_id' => $quizId]);
    } else {
        $quizQuery = db()->prepare("SELECT quiz_id,session_id,quiz_type,title,description,passing_score,COALESCE(max_tab_violations,3) AS max_tab_violations,status FROM course_quizzes
          WHERE course_id=:course_id AND (quiz_type='post_test' OR session_id=0) LIMIT 1");
        $quizQuery->execute(['course_id' => $course['course_id']]);
    }
    $quiz = $quizQuery->fetch();
    if (!$quiz) return ['has_quiz' => false, 'status' => 'terkunci', 'questions' => [], 'attempt' => null, 'all_materials_completed' => false];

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
    $questionQuery = db()->prepare("SELECT question_id,question_type,question_text,options,sort_order,image_path,points
      FROM course_quiz_questions WHERE quiz_id=:quiz_id ORDER BY sort_order,question_id");
    $questionQuery->execute(['quiz_id' => $quiz['quiz_id']]);
    $questions = [];
    foreach ($questionQuery->fetchAll() as $question) {
        $qType = (string) ($question['question_type'] ?: 'pg');
        $options = is_array($question['options']) ? $question['options'] : json_decode((string) $question['options'], true);
        if (!is_array($options)) $options = [];
        $questions[] = [
            'id' => (int) $question['question_id'], 'question' => $question['question_text'],
            'options' => $qType === 'pg' ? array_values($options) : [], 'type' => $qType,
            'weight' => (float) ($question['points'] ?? 1),
            'image_path' => $question['image_path'] ?? null,
        ];
    }
    if (count($questions) > 1 && $studentId > 0) {
        $targetQId = (int) $quiz['quiz_id'];
        usort($questions, static function (array $a, array $b) use ($studentId, $targetQId): int {
            $hashA = hash('sha256', "denso_q_order:{$studentId}:{$targetQId}:{$a['id']}");
            $hashB = hash('sha256', "denso_q_order:{$studentId}:{$targetQId}:{$b['id']}");
            return strcmp($hashA, $hashB);
        });
    }
    return [
        'has_quiz' => true, 'quiz_id' => (int) $quiz['quiz_id'],
        'session_id' => (int) ($quiz['session_id'] ?? 0),
        'quiz_type' => (string) ($quiz['quiz_type'] ?? 'post_test'),
        'title' => $quiz['title'],
        'description' => $quiz['description'] ?? '', 'passing_score' => (float) $quiz['passing_score'],
        'max_tab_violations' => (int) ($quiz['max_tab_violations'] ?? 3),
        'status' => $summary['status'], 'publication_status' => $quiz['status'], 'questions' => $questions, 'question_count' => count($questions),
        'attempt' => $summary['attempt'], 'score' => $summary['score'], 'all_materials_completed' => $allMaterialsCompleted,
        'total_materials' => (int) $materialCounts['total'], 'completed_materials' => (int) $materialCounts['completed'],
    ];
}

/** Membuat atau mengambil timer quiz yang disimpan di database server. */
function apiStartStudentCourseQuiz(string $courseCode, int $studentId, ?int $quizId = null): array
{
    if ($studentId < 1) throw new RuntimeException('Sesi Student tidak valid.');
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
    if ($quizId !== null && $quizId > 0) $params['quiz_id'] = $quizId;
    $query->execute($params);
    $quiz = $query->fetch();
    if (!$quiz) throw new RuntimeException('Quiz belum tersedia atau akses course belum aktif.');
    $existing = $connection->prepare("SELECT session_token,started_at,expires_at,COALESCE(violation_count,0) AS violation_count,TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), expires_at) AS remaining_seconds FROM course_quiz_attempt_sessions
      WHERE quiz_id=:quiz_id AND student_id=:student_id AND status='active' ORDER BY started_at DESC LIMIT 1");
    $existing->execute(['quiz_id' => $quiz['quiz_id'], 'student_id' => $studentId]);
    $session = $existing->fetch();
    if ($session && (int) ($session['remaining_seconds'] ?? -999) + 10 >= 0) return $session;
    if ($session) $connection->prepare("UPDATE course_quiz_attempt_sessions SET status='expired' WHERE session_token=:token")->execute(['token' => $session['session_token']]);
    $token = sprintf('%s-%s-%s-%s-%s', bin2hex(random_bytes(4)), bin2hex(random_bytes(2)), bin2hex(random_bytes(2)), bin2hex(random_bytes(2)), bin2hex(random_bytes(6)));
    $duration = max(60, min(86400, (int) ($quiz['duration_seconds'] ?? 1800)));
    $insert = $connection->prepare("INSERT INTO course_quiz_attempt_sessions(session_token,quiz_id,student_id,started_at,expires_at)
      VALUES(:token,:quiz_id,:student_id,UTC_TIMESTAMP(),DATE_ADD(UTC_TIMESTAMP(),INTERVAL {$duration} SECOND))");
    $insert->execute(['token' => $token, 'quiz_id' => $quiz['quiz_id'], 'student_id' => $studentId]);
    $read = $connection->prepare('SELECT session_token,started_at,expires_at,COALESCE(violation_count,0) AS violation_count FROM course_quiz_attempt_sessions WHERE session_token=:token');
    $read->execute(['token' => $token]);
    return $read->fetch() ?: throw new RuntimeException('Session quiz tidak dapat dibuat.');
}

/** Mencatat pelanggaran fokus / integritas ujian di sisi server secara atomik. */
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
          WHERE s.session_token = :token AND s.student_id = :student_id AND s.status = 'active'
          FOR UPDATE");
        $stmt->execute(['token' => $token, 'student_id' => $studentId]);
        $row = $stmt->fetch();
        if (!$row) {
            $connection->rollBack();
            return ['ok' => false, 'violation_count' => 0, 'max_tab_violations' => 3, 'must_auto_submit' => false];
        }
        $nextCount = ((int) $row['violation_count']) + 1;
        $maxAllowed = max(0, (int) ($row['max_tab_violations'] ?? 3));
        $logs = [];
        if (!empty($row['violation_logs'])) {
            $decoded = json_decode((string) $row['violation_logs'], true);
            if (is_array($decoded)) $logs = $decoded;
        }
        $logs[] = [
            'count' => $nextCount,
            'type' => $cleanType,
            'reason' => $cleanReason,
            'at' => gmdate('c'),
        ];
        if (count($logs) > 50) {
            $logs = array_slice($logs, -50);
        }
        $upd = $connection->prepare("UPDATE course_quiz_attempt_sessions SET violation_count = :cnt, violation_logs = :logs WHERE session_token = :token");
        $upd->execute([
            'cnt' => $nextCount,
            'logs' => json_encode($logs, JSON_UNESCAPED_UNICODE),
            'token' => $token,
        ]);
        $connection->commit();
        return [
            'ok' => true,
            'violation_count' => $nextCount,
            'max_tab_violations' => $maxAllowed,
            'must_auto_submit' => $nextCount > $maxAllowed,
        ];
    } catch (Throwable $e) {
        if ($connection->inTransaction()) $connection->rollBack();
        throw $e;
    }
}

function apiValidateStudentQuizTimer(string $token, int $studentId): void
{
    if (!preg_match('/^[a-f0-9-]{36}$/i', $token)) throw new RuntimeException('Session quiz tidak valid.');
    $query = db()->prepare("SELECT expires_at, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), expires_at) AS remaining_seconds FROM course_quiz_attempt_sessions WHERE session_token=:token AND student_id=:student_id AND status='active' LIMIT 1");
    $query->execute(['token' => $token, 'student_id' => $studentId]);
    $session = $query->fetch();
    if (!$session || (int) ($session['remaining_seconds'] ?? -999) + 10 < 0) {
        if ($session) db()->prepare("UPDATE course_quiz_attempt_sessions SET status='expired' WHERE session_token=:token")->execute(['token' => $token]);
        throw new RuntimeException('Waktu quiz sudah habis. Jawaban ditolak.');
    }
}

function apiFinishStudentQuizSession(string $token, int $studentId): void
{
    db()->prepare("UPDATE course_quiz_attempt_sessions SET status='submitted' WHERE session_token=:token AND student_id=:student_id AND status='active'")
        ->execute(['token' => $token, 'student_id' => $studentId]);
}

/** Student mengajukan akses course; materi tetap terkunci sampai Admin menyetujui. */
function apiRequestStudentCourseAccess(string $courseCode, int $studentId, string $studentNpk, string $requestNote = '', string $requesterRole = 'student'): array
{
    if ($studentId < 1 || !in_array($requesterRole, ['student', 'teacher'], true)) {
        throw new RuntimeException('Sesi Student tidak valid. Silakan masuk kembali.');
    }
    $connection = db();
    $connection->beginTransaction();
    try {
        $accountQuery = $connection->prepare("SELECT student_id,account_type FROM student_accounts WHERE student_id=:id AND npk=:npk AND status='active' LIMIT 1 FOR UPDATE");
        $accountQuery->execute(['id' => $studentId, 'npk' => $studentNpk]);
        $account = $accountQuery->fetch();
        if (!$account || ($account['account_type'] === 'teacher_shadow' && $requesterRole !== 'teacher')) {
            throw new RuntimeException('Akun Student tidak aktif atau tidak valid.');
        }
        $courseQuery = $connection->prepare("SELECT course_id FROM courses WHERE course_code=:code AND status='active' LIMIT 1 FOR UPDATE");
        $courseQuery->execute(['code' => $courseCode]);
        $course = $courseQuery->fetch();
        if (!$course) throw new RuntimeException('Course tidak tersedia atau sudah tidak aktif.');
        $enrollmentQuery = $connection->prepare('SELECT enrollment_status FROM course_enrollments WHERE student_id=:student_id AND course_id=:course_id LIMIT 1 FOR UPDATE');
        $enrollmentQuery->execute(['student_id' => $studentId, 'course_id' => $course['course_id']]);
        $enrollment = $enrollmentQuery->fetch();
        if ($enrollment && in_array($enrollment['enrollment_status'], ['active', 'completed'], true)) {
            throw new RuntimeException('Anda sudah memiliki akses ke course ini.');
        }
        $pendingQuery = $connection->prepare("SELECT request_id FROM course_enrollment_requests WHERE pending_key=CONCAT(:student_id,':',:course_id) LIMIT 1");
        $pendingQuery->execute(['student_id' => $studentId, 'course_id' => $course['course_id']]);
        if ($pendingQuery->fetch()) {
            $connection->commit();
            return ['status' => 'pending', 'already_pending' => true];
        }
        $requestQuery = $connection->prepare("INSERT INTO course_enrollment_requests(student_id,course_id,request_type,requested_by_npk,requested_by_role,request_note)
          VALUES(:student_id,:course_id,'student_request',:npk,:requester_role,:note)");
        $requestQuery->execute([
            'student_id' => $studentId, 'course_id' => $course['course_id'], 'npk' => $studentNpk,
            'requester_role' => $requesterRole, 'note' => $requestNote !== '' ? $requestNote : null,
        ]);
        $connection->commit();
        return ['status' => 'pending', 'already_pending' => false];
    } catch (Throwable $error) {
        if ($connection->inTransaction()) $connection->rollBack();
        if ($error instanceof PDOException && (string) ($error->errorInfo[1] ?? '') === '1062') {
            return ['status' => 'pending', 'already_pending' => true];
        }
        throw $error;
    }
}

/**
 * Mencatat waktu baca aktif per materi secara real-time di database.
 * - Saat masuk materi: memulai sesi aktif (last_active_at = UTC_TIMESTAMP()) tanpa menambah waktu jeda sebelumnya.
 * - Saat heartbeat: menambah selisih detik aktif (dibatasi maks 20 detik/tick agar aman terhadap idle/manipulasi).
 * - Saat keluar halaman (pause=true): menyimpan detik terakhir dan mengosongkan last_active_at agar waktu terjeda.
 */
function apiTouchMaterialReading(string $courseCode, int $materialId, int $studentId, bool $creditElapsed = false, bool $pause = false): array
{
    if ($studentId < 1 || $materialId < 1) {
        return ['reading_seconds' => 0, 'required_seconds' => 60, 'min_read_minutes' => 1, 'completed' => false];
    }
    $connection = db();
    $connection->beginTransaction();
    try {
        $courseQuery = $connection->prepare("SELECT c.course_id FROM courses c JOIN student_accounts student
          ON student.student_id=:student_id AND student.status='active'
          JOIN course_enrollments enrollment ON enrollment.course_id=c.course_id AND enrollment.student_id=student.student_id
            AND enrollment.enrollment_status IN ('active','completed')
          WHERE c.course_code=:course_code AND c.status='active'
          LIMIT 1");
        $courseQuery->execute(['student_id' => $studentId, 'course_code' => $courseCode]);
        $course = $courseQuery->fetch();
        if (!$course) {
            $connection->rollBack();
            return ['reading_seconds' => 0, 'required_seconds' => 60, 'min_read_minutes' => 1, 'completed' => false];
        }

        $materialQuery = $connection->prepare("SELECT m.material_id, COALESCE(m.min_read_minutes, 1) AS min_read_minutes
          FROM course_materials m
          JOIN course_sessions cs ON cs.session_id=m.session_id AND cs.status='active'
          WHERE cs.course_id=:course_id AND m.material_id=:material_id AND m.is_active=1 LIMIT 1");
        $materialQuery->execute(['course_id' => $course['course_id'], 'material_id' => $materialId]);
        $mat = $materialQuery->fetch();
        if (!$mat) {
            $connection->rollBack();
            return ['reading_seconds' => 0, 'required_seconds' => 60, 'min_read_minutes' => 1, 'completed' => false];
        }

        $minReadMinutes = max(0, (int) ($mat['min_read_minutes'] ?? 1));
        $requiredSeconds = $minReadMinutes * 60;

        $lockQuery = $connection->prepare("SELECT progress_status, COALESCE(reading_seconds, 0) AS reading_seconds,
            last_active_at,
            CASE WHEN last_active_at IS NULL THEN 0 ELSE GREATEST(0, LEAST(20, TIMESTAMPDIFF(SECOND, last_active_at, UTC_TIMESTAMP()))) END AS delta_seconds
          FROM material_progress
          WHERE student_id=:student_id AND material_id=:material_id
          FOR UPDATE");
        $lockQuery->execute(['student_id' => $studentId, 'material_id' => $materialId]);
        $existing = $lockQuery->fetch();

        if (!$existing) {
            $insertQuery = $connection->prepare("INSERT INTO material_progress(student_id,material_id,progress_status,opened_at,reading_seconds,last_active_at)
              VALUES(:student_id,:material_id,'in_progress',UTC_TIMESTAMP(),0," . ($pause ? 'NULL' : 'UTC_TIMESTAMP()') . ")");
            $insertQuery->execute(['student_id' => $studentId, 'material_id' => $materialId]);
            $markCourseOpen = $connection->prepare("UPDATE course_enrollments SET opened_at=COALESCE(opened_at, UTC_TIMESTAMP()) WHERE student_id=:student_id AND course_id=:course_id AND opened_at IS NULL");
            $markCourseOpen->execute(['student_id' => $studentId, 'course_id' => $course['course_id']]);
            $connection->commit();
            return [
                'reading_seconds' => 0,
                'required_seconds' => $requiredSeconds,
                'min_read_minutes' => $minReadMinutes,
                'completed' => false,
            ];
        }

        if (($existing['progress_status'] ?? '') === 'completed') {
            $connection->commit();
            return [
                'reading_seconds' => max((int) $existing['reading_seconds'], $requiredSeconds),
                'required_seconds' => $requiredSeconds,
                'min_read_minutes' => $minReadMinutes,
                'completed' => true,
            ];
        }

        $currentSeconds = max(0, (int) $existing['reading_seconds']);
        $delta = ($creditElapsed && $existing['last_active_at'] !== null) ? max(0, (int) $existing['delta_seconds']) : 0;
        $nextSeconds = $currentSeconds + $delta;

        $updateQuery = $connection->prepare("UPDATE material_progress
          SET progress_status=IF(progress_status='not_started','in_progress',progress_status),
              opened_at=COALESCE(opened_at, UTC_TIMESTAMP()),
              reading_seconds=:reading_seconds,
              last_active_at=" . ($pause ? 'NULL' : 'UTC_TIMESTAMP()') . "
          WHERE student_id=:student_id AND material_id=:material_id");
        $updateQuery->execute([
            'reading_seconds' => $nextSeconds,
            'student_id' => $studentId,
            'material_id' => $materialId,
        ]);

        $connection->commit();
        return [
            'reading_seconds' => $nextSeconds,
            'required_seconds' => $requiredSeconds,
            'min_read_minutes' => $minReadMinutes,
            'completed' => false,
        ];
    } catch (Throwable $error) {
        if ($connection->inTransaction()) $connection->rollBack();
        throw $error;
    }
}

/** Tandai satu materi selesai dan perbarui persentase progres course siswa. */
function apiCompleteStudentMaterial(string $courseCode, int $materialId, int $studentId): bool
{
    if ($studentId < 1 || $materialId < 1) return false;
    $connection = db();
    $connection->beginTransaction();
    try {
        $courseQuery = $connection->prepare("SELECT c.course_id FROM courses c JOIN student_accounts student
          ON student.student_id=:student_id AND student.status='active'
          JOIN course_enrollments enrollment ON enrollment.course_id=c.course_id AND enrollment.student_id=student.student_id
            AND enrollment.enrollment_status IN ('active','completed')
          WHERE c.course_code=:course_code AND c.status='active'
          LIMIT 1");
        $courseQuery->execute(['student_id' => $studentId, 'course_code' => $courseCode]);
        $course = $courseQuery->fetch();
        if (!$course) { $connection->rollBack(); return false; }

        $materialQuery = $connection->prepare("SELECT m.material_id, COALESCE(m.min_read_minutes, 1) AS min_read_minutes FROM course_materials m
          JOIN course_sessions cs ON cs.session_id=m.session_id AND cs.status='active'
          WHERE cs.course_id=:course_id AND m.material_id=:material_id AND m.is_active=1 LIMIT 1");
        $materialQuery->execute(['course_id' => $course['course_id'], 'material_id' => $materialId]);
        $mat = $materialQuery->fetch();
        if (!$mat) { $connection->rollBack(); return false; }

        $requiredSeconds = max(0, (int) ($mat['min_read_minutes'] ?? 1)) * 60;
        if ($requiredSeconds > 0) {
            $progQuery = $connection->prepare("SELECT progress_status, COALESCE(reading_seconds, 0) AS reading_seconds, last_active_at,
                CASE WHEN last_active_at IS NULL THEN 0 ELSE GREATEST(0, LEAST(20, TIMESTAMPDIFF(SECOND, last_active_at, UTC_TIMESTAMP()))) END AS delta_seconds
              FROM material_progress
              WHERE student_id=:student_id AND material_id=:material_id
              FOR UPDATE");
            $progQuery->execute(['student_id' => $studentId, 'material_id' => $materialId]);
            $prog = $progQuery->fetch();
            $accumulated = $prog
                ? ((int) $prog['reading_seconds'] + ($prog['last_active_at'] !== null ? (int) $prog['delta_seconds'] : 0))
                : 0;
            if ((!$prog || ($prog['progress_status'] ?? '') !== 'completed') && $accumulated < $requiredSeconds) {
                $remaining = $requiredSeconds - $accumulated;
                $mins = intdiv($remaining, 60);
                $secs = $remaining % 60;
                $connection->rollBack();
                throw new InvalidArgumentException(sprintf(
                    'Harap baca dan pahami materi minimal %d menit sebelum menandai selesai (sisa waktu %02d:%02d).',
                    (int) ($mat['min_read_minutes'] ?? 1),
                    $mins,
                    $secs
                ));
            }
        }

        $completeQuery = $connection->prepare("INSERT INTO material_progress(student_id,material_id,progress_status,opened_at,reading_seconds,last_active_at,completed_at)
          VALUES(:student_id,:material_id,'completed',UTC_TIMESTAMP(),:req_sec,NULL,UTC_TIMESTAMP())
          ON DUPLICATE KEY UPDATE progress_status='completed',opened_at=COALESCE(opened_at,UTC_TIMESTAMP()),reading_seconds=GREATEST(COALESCE(reading_seconds,0),:req_sec2),last_active_at=NULL,completed_at=COALESCE(completed_at,UTC_TIMESTAMP())");
        $completeQuery->execute(['student_id' => $studentId, 'material_id' => $materialId, 'req_sec' => $requiredSeconds, 'req_sec2' => $requiredSeconds]);
        $markCourseOpen = $connection->prepare("UPDATE course_enrollments SET opened_at=COALESCE(opened_at, UTC_TIMESTAMP()) WHERE student_id=:student_id AND course_id=:course_id AND opened_at IS NULL");
        $markCourseOpen->execute(['student_id' => $studentId, 'course_id' => $course['course_id']]);

        $countsQuery = $connection->prepare("SELECT COUNT(*) AS total_modules,
            SUM(CASE WHEN mat_total > 0 AND mat_completed = mat_total THEN 1 ELSE 0 END) AS completed_modules
          FROM (
            SELECT cs.session_id,
              COUNT(m.material_id) AS mat_total,
              SUM(CASE WHEN mp.progress_status='completed' THEN 1 ELSE 0 END) AS mat_completed
            FROM course_sessions cs JOIN course_materials m ON m.session_id=cs.session_id AND m.is_active=1
            LEFT JOIN material_progress mp ON mp.material_id=m.material_id AND mp.student_id=:student_id
            WHERE cs.course_id=:course_id AND cs.status='active'
            GROUP BY cs.session_id
          ) AS session_stats");
        $countsQuery->execute(['student_id' => $studentId, 'course_id' => $course['course_id']]);
        $counts = $countsQuery->fetch() ?: ['total_modules' => 0, 'completed_modules' => 0];
        $progress = (int) $counts['total_modules'] > 0
            ? (int) floor(((int) $counts['completed_modules'] / (int) $counts['total_modules']) * 100)
            : 0;
        $updateQuery = $connection->prepare("UPDATE course_enrollments SET progress=IF(enrollment_status='completed',100,:progress) WHERE student_id=:student_id AND course_id=:course_id");
        $updateQuery->execute(['progress' => $progress, 'student_id' => $studentId, 'course_id' => $course['course_id']]);
        apiSyncStudentEnrollmentCompletion($connection, $studentId, (int) $course['course_id']);
        $connection->commit();
        return true;
    } catch (Throwable $error) {
        if ($connection->inTransaction()) $connection->rollBack();
        throw $error;
    }
}

/** Sinkronisasi status enrollment menjadi 'completed' otomatis jika seluruh materi & ujian aktif course telah selesai dikerjakan. */
function apiSyncStudentEnrollmentCompletion(PDO $connection, int $studentId, int $courseId): bool
{
    if ($studentId < 1 || $courseId < 1) return false;

    $matQ = $connection->prepare("SELECT
        COUNT(m.material_id) AS total_mats,
        SUM(CASE WHEN mp.progress_status = 'completed' THEN 1 ELSE 0 END) AS done_mats
      FROM course_sessions cs
      JOIN course_materials m ON m.session_id = cs.session_id AND m.is_active = 1
      LEFT JOIN material_progress mp ON mp.material_id = m.material_id AND mp.student_id = :student_id
      WHERE cs.course_id = :course_id AND cs.status = 'active'");
    $matQ->execute(['student_id' => $studentId, 'course_id' => $courseId]);
    $mat = $matQ->fetch() ?: ['total_mats' => 0, 'done_mats' => 0];
    $totalMats = (int) ($mat['total_mats'] ?? 0);
    $doneMats = (int) ($mat['done_mats'] ?? 0);
    if ($totalMats > 0 && $doneMats < $totalMats) return false;

    $quizQ = $connection->prepare("SELECT
        COUNT(q.quiz_id) AS total_quizzes,
        SUM(CASE WHEN a.attempt_id IS NOT NULL THEN 1 ELSE 0 END) AS done_quizzes
      FROM course_quizzes q
      LEFT JOIN course_quiz_attempts a ON a.quiz_id = q.quiz_id AND a.student_id = :student_id
      WHERE q.course_id = :course_id
        AND q.status <> 'inactive'
        AND EXISTS (SELECT 1 FROM course_quiz_questions qq WHERE qq.quiz_id = q.quiz_id)");
    $quizQ->execute(['student_id' => $studentId, 'course_id' => $courseId]);
    $qz = $quizQ->fetch() ?: ['total_quizzes' => 0, 'done_quizzes' => 0];
    $totalQuizzes = (int) ($qz['total_quizzes'] ?? 0);
    $doneQuizzes = (int) ($qz['done_quizzes'] ?? 0);
    if ($totalQuizzes > 0 && $doneQuizzes < $totalQuizzes) return false;

    if ($totalMats === 0 && $totalQuizzes === 0) return false;

    $upd = $connection->prepare("UPDATE course_enrollments
      SET enrollment_status = 'completed', progress = 100, completed_at = COALESCE(completed_at, UTC_TIMESTAMP())
      WHERE student_id = :student_id AND course_id = :course_id AND enrollment_status <> 'completed'");
    $upd->execute(['student_id' => $studentId, 'course_id' => $courseId]);
    return true;
}

/** Simpan dan nilai satu-satunya attempt quiz dengan constraint unik di database. */
function apiSubmitStudentCourseQuiz(string $courseCode, int $studentId, array $answers, ?int $quizId = null, array $uploadedFiles = [], bool $allowPartial = false): array
{
    if ($studentId < 1) throw new RuntimeException('Sesi Student tidak valid. Silakan masuk kembali.');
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
        if ($quizId !== null && $quizId > 0) $qParams['quiz_id'] = $quizId;
        $quizQuery->execute($qParams);
        $quiz = $quizQuery->fetch();
        $isSessionQuiz = $quiz && (((int) ($quiz['session_id'] ?? 0)) > 0 || ($quiz['quiz_type'] ?? '') === 'module_quiz');
        if (!$quiz || $quiz['status'] === 'inactive' || (!$isSessionQuiz && $quiz['status'] !== 'published')) {
            throw new RuntimeException('Quiz belum tersedia untuk course ini.');
        }

        $attemptQuery = $connection->prepare('SELECT attempt_id FROM course_quiz_attempts WHERE quiz_id=:quiz_id AND student_id=:student_id LIMIT 1');
        $attemptQuery->execute(['quiz_id' => $quiz['quiz_id'], 'student_id' => $studentId]);
        if ($attemptQuery->fetch()) throw new RuntimeException('Quiz ini sudah pernah Anda kerjakan. Percobaan ulang tidak tersedia.');

        if (!$isSessionQuiz) {
            $materialQuery = $connection->prepare("SELECT COUNT(*) AS total,
                SUM(CASE WHEN mp.progress_status='completed' THEN 1 ELSE 0 END) AS completed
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
        if (!$questions) throw new RuntimeException('Quiz belum memiliki pertanyaan.');

        $uploadDir = APP_ROOT . '/public/uploads/quiz-answers';
        $allowedExt = ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];
        $answerSnapshot = [];
        $initialQuestionScores = [];
        $correctCount = 0;
        $earnedPoints = 0.0;
        $totalPoints = 0.0;
        $pgTotalPoints = 0.0;
        $hasManualQuestions = false;

        foreach ($questions as $question) {
            $questionId = (string) $question['question_id'];
            $qType = (string) ($question['question_type'] ?: 'pg');
            $points = (float) ($question['points'] ?? 10);
            $totalPoints += $points;

            if ($qType === 'pg') {
                $pgTotalPoints += $points;
                $hasAnswer = array_key_exists($questionId, $answers) && is_string($answers[$questionId]) && ctype_digit($answers[$questionId]);
                if (!$hasAnswer) {
                    if (!$allowPartial) throw new RuntimeException('Jawab semua pertanyaan pilihan ganda sebelum mengirim.');
                    $answerSnapshot[$questionId] = ['type' => 'pg', 'value' => null];
                    $initialQuestionScores[$questionId] = 0;
                    continue;
                }
                $options = is_array($question['options']) ? $question['options'] : json_decode((string) $question['options'], true);
                $selectedIndex = (int) $answers[$questionId];
                if (!is_array($options) || !array_key_exists($selectedIndex, $options)) {
                    if (!$allowPartial) throw new RuntimeException('Pilih salah satu opsi untuk setiap pertanyaan pilihan ganda.');
                    $answerSnapshot[$questionId] = ['type' => 'pg', 'value' => null];
                    $initialQuestionScores[$questionId] = 0;
                    continue;
                }
                $answerSnapshot[$questionId] = [
                    'type' => 'pg',
                    'value' => $selectedIndex,
                ];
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
                if ($textAnswer === '' && !$allowPartial) throw new RuntimeException('Isi semua pertanyaan essay sebelum mengirim.');
                if (mb_strlen($textAnswer) > 10000) throw new RuntimeException('Jawaban essay terlalu panjang (maksimal 10.000 karakter).');
                $answerSnapshot[$questionId] = [
                    'type' => 'essay',
                    'text' => $textAnswer,
                ];
                $initialQuestionScores[$questionId] = null;
            } elseif ($qType === 'file_upload') {
                $hasManualQuestions = true;
                $fileInfo = $uploadedFiles[$questionId] ?? null;
                if (!$fileInfo || (int) ($fileInfo['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
                    if (!$allowPartial) throw new RuntimeException('Unggah file jawaban untuk setiap soal bertipe Upload File.');
                    $answerSnapshot[$questionId] = ['type' => 'file_upload', 'file_path' => null, 'original_name' => null, 'mime_type' => null, 'size' => 0];
                    $initialQuestionScores[$questionId] = null;
                    continue;
                }
                $size = (int) ($fileInfo['size'] ?? 0);
                if ($size < 1 || $size > 10 * 1024 * 1024) {
                    throw new RuntimeException('Ukuran file jawaban maksimal 10 MB.');
                }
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
                    'jpg' => ['image/jpeg'],
                    'jpeg' => ['image/jpeg'],
                    'png' => ['image/png'],
                    'webp' => ['image/webp'],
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
                if (!is_dir($uploadDir)) {
                    @mkdir($uploadDir, 0775, true);
                }
                $storedName = sprintf('qa_%d_%d_%s.%s', $studentId, (int) $question['question_id'], bin2hex(random_bytes(8)), $ext);
                $destPath = $uploadDir . '/' . $storedName;
                if (!move_uploaded_file((string) $fileInfo['tmp_name'], $destPath)) {
                    throw new RuntimeException('Gagal menyimpan file jawaban. Silakan coba kembali.');
                }
                $savedFilePaths[] = $destPath;
                $mimeType = function_exists('mime_content_type') ? (string) (@mime_content_type($destPath) ?: '') : (string) ($fileInfo['type'] ?? '');
                $answerSnapshot[$questionId] = [
                    'type' => 'file_upload',
                    'file_path' => $storedName,
                    'original_name' => $origName,
                    'mime_type' => $mimeType,
                    'size' => $size,
                ];
                $initialQuestionScores[$questionId] = null;
            }
        }

        // Catat apakah submit ini merupakan auto-submit dan jumlah pelanggaran fokus pada sesi terakhir
        $sessQuery = $connection->prepare("SELECT COALESCE(violation_count, 0) AS violation_count
          FROM course_quiz_attempt_sessions
          WHERE quiz_id = :quiz_id AND student_id = :student_id
          ORDER BY started_at DESC LIMIT 1");
        $sessQuery->execute(['quiz_id' => $quiz['quiz_id'], 'student_id' => $studentId]);
        $sessRow = $sessQuery->fetch();
        $sessionViolationCount = (int) ($sessRow['violation_count'] ?? 0);
        $maxTabAllowed = max(0, (int) ($quiz['max_tab_violations'] ?? 3));
        $isAutoSubmitFlag = ($allowPartial || $sessionViolationCount > $maxTabAllowed) ? 1 : 0;

        // Skor awal dihitung dari poin soal PG yang benar (maks 100); tetap menunggu koreksi & publikasi Teacher/Admin (score_released=0)
        $score = min(100.0, round($earnedPoints, 2));
        $saveQuery = $connection->prepare("INSERT INTO course_quiz_attempts(quiz_id,student_id,score,score_released,correct_count,total_questions,is_auto_submit,violation_count,answers,question_scores,submitted_at)
          VALUES(:quiz_id,:student_id,:score,0,:correct_count,:total_questions,:is_auto_submit,:violation_count,:answers,:question_scores,UTC_TIMESTAMP())");
        $saveQuery->execute([
            'quiz_id' => $quiz['quiz_id'], 'student_id' => $studentId, 'score' => $score,
            'correct_count' => $correctCount, 'total_questions' => count($questions),
            'is_auto_submit' => $isAutoSubmitFlag, 'violation_count' => $sessionViolationCount,
            'answers' => json_encode($answerSnapshot, JSON_THROW_ON_ERROR),
            'question_scores' => json_encode($initialQuestionScores, JSON_THROW_ON_ERROR),
        ]);
        $passingScore = (float) ($quiz['passing_score'] ?? 75);
        apiSyncStudentEnrollmentCompletion($connection, $studentId, (int) $quiz['course_id']);
        $connection->commit();
        return ['score' => null, 'score_released' => false, 'passing_score' => $passingScore, 'passed' => false, 'has_manual_questions' => $hasManualQuestions, 'correct_count' => $correctCount, 'total_questions' => count($questions)];
    } catch (Throwable $error) {
        if ($connection->inTransaction()) $connection->rollBack();
        foreach ($savedFilePaths as $fp) {
            @unlink($fp);
        }
        if ($error instanceof PDOException && (string) ($error->errorInfo[1] ?? '') === '1062') {
            throw new RuntimeException('Quiz ini sudah pernah Anda kerjakan. Percobaan ulang tidak tersedia.', 0, $error);
        }
        throw $error;
    }
}

/**
 * Mendaftarkan student secara langsung (instant enroll) ke course Opsional / Catalog.
 *
 * @param string $courseCode Kode course.
 * @param int $studentId ID student.
 * @return array<string, mixed>
 */
function apiInstantEnrollOptionalCourse(string $courseCode, int $studentId): array
{
    if ($studentId < 1) {
        throw new RuntimeException('Sesi Student tidak valid.');
    }
    $connection = db();
    $courseQuery = $connection->prepare("SELECT course_id, category, enrollment_scope FROM courses WHERE course_code=:code AND status='active' LIMIT 1");
    $courseQuery->execute(['code' => $courseCode]);
    $course = $courseQuery->fetch();
    if (!$course) {
        throw new RuntimeException('Course tidak ditemukan atau belum aktif.');
    }
    $category = strtolower(trim((string) ($course['category'] ?? '')));
    $isOptionalAll = in_array($category, ['pilihan', 'opsional', 'optional'], true)
        && in_array(strtolower(trim((string) ($course['enrollment_scope'] ?? 'all'))), ['', 'all'], true);
    if (!$isOptionalAll) {
        throw new RuntimeException('Anda tidak terdaftar pada course wajib atau terbatas ini.');
    }
    $stmt = $connection->prepare("INSERT INTO course_enrollments (course_id, student_id, enrollment_status, progress, created_at, updated_at)
      VALUES (:course_id, :student_id, 'active', 0, UTC_TIMESTAMP(), UTC_TIMESTAMP())
      ON DUPLICATE KEY UPDATE enrollment_status = IF(enrollment_status = 'completed', 'completed', 'active'), updated_at = UTC_TIMESTAMP()");
    $stmt->execute([
        'course_id' => (int) $course['course_id'],
        'student_id' => $studentId,
    ]);
    return ['course_code' => $courseCode, 'enrolled' => true];
}

/**
 * Mengambil seluruh daftar kursus terbit lengkap beserta sesi dan materinya untuk student tertentu.
 *
 * @param int $studentId ID unik student.
 * @return array<array<string, mixed>> Daftar objek kursus terbit lengkap.
 */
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

/**
 * Memeriksa apakah course masih berstatus aktif/dipublikasikan di portal Student.
 *
 * @param string $courseCode Kode course.
 * @return array{found:bool,published:bool,title:string,course_code:string}
 */
function apiGetCoursePublishStatus(string $courseCode): array
{
    $courseCode = trim($courseCode);
    if ($courseCode === '') {
        return ['found' => false, 'published' => false, 'title' => '', 'course_code' => ''];
    }
    try {
        $stmt = db()->prepare('SELECT course_code, title, status FROM courses WHERE course_code = :code LIMIT 1');
        $stmt->execute(['code' => $courseCode]);
        $row = $stmt->fetch();
        if (!$row) {
            return ['found' => false, 'published' => false, 'title' => '', 'course_code' => $courseCode];
        }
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
