<?php

declare(strict_types=1);

/**
 * Seeds a batch of load-test students so the student portal can be
 * load-tested with many concurrent logins and quiz submissions.
 *
 * Usage (inside the student container or any PHP 8.4 environment with the
 * portal .env present):
 *   php scripts/seed-load-test-students.php
 *
 * Env overrides:
 *   LOAD_STUDENT_COUNT  number of students to seed (default 300)
 *
 * Each run also resets the load-test students' quiz attempts so repeated
 * load runs start from a fresh Post-Test form.
 * Writes loadtest/load-students.json (repo root) with the generated NPKs,
 * the shared password, and the course code used for quizzes.
 */

require_once __DIR__ . '/../includes/config/Config.php';
require_once __DIR__ . '/../includes/config/Database.php';

$count = (int) (getenv('LOAD_STUDENT_COUNT') ?: 300);
$courseCode = 'DX-ISO9-010';
$password = '1995-03-14'; // same convention as the demo seeders (birthdate-as-password)

$pdo = db();
$hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);

// 1. Resolve (or create) the target course.
$stmt = $pdo->prepare('SELECT course_id, status FROM courses WHERE course_code = :code LIMIT 1');
$stmt->execute(['code' => $courseCode]);
$course = $stmt->fetch();
if (!$course) {
    $pdo->prepare(
        'INSERT INTO courses (course_code, title, description, category, status)
         VALUES (:code, :title, :desc, :cat, :status)'
    )->execute([
        'code' => $courseCode,
        'title' => 'Load Test Course',
        'desc' => 'Course used by the load-test student seeder.',
        'cat' => 'Wajib',
        'status' => 'active'
    ]);
    $courseId = (int) $pdo->lastInsertId();
} else {
    $courseId = (int) $course['course_id'];
    if ($course['status'] !== 'active') {
        $pdo->prepare('UPDATE courses SET status = :status WHERE course_id = :id')
            ->execute(['status' => 'active', 'id' => $courseId]);
    }
}

// 2. Ensure a published quiz exists for the course (one per course in this schema).
$quizStmt = $pdo->prepare('SELECT quiz_id FROM course_quizzes WHERE course_id = :id LIMIT 1');
$quizStmt->execute(['id' => $courseId]);
$quizId = $quizStmt->fetchColumn();
if (!$quizId) {
    $pdo->prepare(
        'INSERT INTO course_quizzes (course_id, title, description, passing_score, status, created_by, updated_by)
         VALUES (:cid, :title, :desc, :score, :status, :by, :by2)'
    )->execute([
        'cid' => $courseId,
        'title' => 'Load Test Post Test',
        'desc' => 'Quiz used by the load-test student seeder.',
        'score' => 70,
        'status' => 'published',
        'by' => 'load-seeder',
        'by2' => 'load-seeder'
    ]);
    $quizId = (int) $pdo->lastInsertId();
}

// 3. Seed three multiple-choice questions so the quiz page renders its form.
$qCount = $pdo->prepare('SELECT COUNT(*) FROM course_quiz_questions WHERE quiz_id = :qid');
$qCount->execute(['qid' => $quizId]);
if ((int) $qCount->fetchColumn() === 0) {
    $insQ = $pdo->prepare(
        'INSERT INTO course_quiz_questions (quiz_id, question_text, options, correct_option, points, sort_order)
         VALUES (:qid, :text, :opts, :correct, :points, :sort)'
    );
    $questions = [
        ['text' => 'What is the main goal of ISO 9001:2015?', 'opts' => '["Improve product quality","Reduce costs","Increase headcount","Speed up delivery"]', 'correct' => 0],
        ['text' => 'What does PDCA stand for?', 'opts' => '["Plan-Do-Check-Act","Plan-Design-Control-Act","Prepare-Do-Check-Adjust","Plan-Do-Check-Audit"]', 'correct' => 0],
        ['text' => 'Which clause covers leadership commitment?', 'opts' => '["Clause 5","Clause 7","Clause 8","Clause 9"]', 'correct' => 0]
    ];
    foreach ($questions as $i => $q) {
        $insQ->execute([
            'qid' => $quizId,
            'text' => $q['text'],
            'opts' => $q['opts'],
            'correct' => $q['correct'],
            'points' => 1,
            'sort' => $i + 1
        ]);
    }
}

// 4. Seed students + enrollments (idempotent).
$studentNpks = [];
$insertStudent = $pdo->prepare(
    'INSERT IGNORE INTO student_accounts
        (npk, fullname, email, password_hash, department, position_name, avatar_path,
         phone_number, birth_date, birth_place, plant, status, account_type)
     VALUES (:npk, :fullname, :email, :hash, :dept, :pos, :avatar, :phone, :birth, :place, :plant, :status, :type)'
);
$insertEnrollment = $pdo->prepare(
    'INSERT IGNORE INTO course_enrollments (student_id, course_id, progress, enrollment_status)
     VALUES (:sid, :cid, 0, :status)'
);

$pdo->beginTransaction();
try {
    for ($i = 1; $i <= $count; $i++) {
        $npk = sprintf('LOAD-%04d', $i);
        $insertStudent->execute([
            'npk' => $npk,
            'fullname' => sprintf('Load Test Student %d', $i),
            'email' => sprintf('load%04d@denso.test', $i),
            'hash' => $hash,
            'dept' => 'Engineering',
            'pos' => 'Operator',
            'avatar' => null,
            'phone' => null,
            'birth' => '1995-03-14',
            'place' => 'Bekasi',
            'plant' => 'Fajar',
            'status' => 'active',
            'type' => 'student'
        ]);
        $studentNpks[] = $npk;
        $sid = (int) $pdo->lastInsertId();
        if ($sid > 0) {
            $insertEnrollment->execute(['sid' => $sid, 'cid' => $courseId, 'status' => 'active']);
        }
    }
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    fwrite(STDERR, 'Seeder failed: ' . $e->getMessage() . PHP_EOL);
    exit(1);
}

// 4b. Mark every course material completed so the Post-Test quiz unlocks for
// the seeded students. Idempotent via the uq_student_material unique key.
$matStmt = $pdo->prepare(
    'INSERT INTO material_progress (student_id, material_id, progress_status, completed_at)
     SELECT s.student_id, m.material_id, \'completed\', NOW()
     FROM student_accounts s
     JOIN course_sessions cs ON cs.course_id = :cid
     JOIN course_materials m ON m.session_id = cs.session_id
     WHERE s.npk LIKE \'LOAD-%\' AND s.account_type = \'student\' AND m.is_active = 1
     ON DUPLICATE KEY UPDATE progress_status = \'completed\', completed_at = NOW()'
);
$matStmt->execute(['cid' => $courseId]);

// 4c. Reset quiz attempts and in-flight quiz sessions for the load-test
// students so every load run starts from a fresh Post-Test form instead of
// the read-only review page the portal shows after a submission.
$pdo->prepare(
    'DELETE FROM course_quiz_attempt_sessions
     WHERE student_id IN (SELECT student_id FROM student_accounts WHERE npk LIKE \'LOAD-%\')'
)->execute();
$pdo->prepare(
    'DELETE FROM course_quiz_attempts
     WHERE student_id IN (SELECT student_id FROM student_accounts WHERE npk LIKE \'LOAD-%\')'
)->execute();

// 5. Publish the manifest for the load simulator.
$manifest = [
    'courseCode' => $courseCode,
    'quizId' => (int) $quizId,
    'password' => $password,
    'count' => $count,
    'students' => $studentNpks
];
$manifestPath = dirname(__DIR__, 2) . '/loadtest/load-students.json';
if (!is_dir(dirname($manifestPath))) {
    @mkdir(dirname($manifestPath), 0775, true);
}
file_put_contents($manifestPath, json_encode($manifest, JSON_PRETTY_PRINT) . PHP_EOL);

fwrite(STDOUT, sprintf(
    'Seeded %d load-test students into course %s (quiz_id=%d). Manifest: %s%s',
    $count,
    $courseCode,
    (int) $quizId,
    $manifestPath,
    PHP_EOL
));
