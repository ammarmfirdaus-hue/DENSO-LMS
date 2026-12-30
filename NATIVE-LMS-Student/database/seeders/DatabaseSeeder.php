<?php

declare(strict_types=1);

/**
 * Seeds the Student Portal (MySQL/MariaDB) with realistic, varied, cross-DB-consistent LMS data.
 */
function runStudentDatabaseSeeder(PDO $pdo): void
{
    $catalog = require __DIR__ . '/data/catalog.php';
    $seedPasswordOverride = trim((string) (getenv('SEED_DEMO_PASSWORD') ?: ''));
    $sharedPasswordHash = $seedPasswordOverride !== ''
        ? password_hash($seedPasswordOverride, PASSWORD_BCRYPT, ['cost' => 12])
        : null;

    $pdo->beginTransaction();
    try {
        // Clear operational tables in FK-safe order.
        foreach ([
            'course_quiz_attempt_sessions',
            'course_quiz_attempts',
            'course_quiz_questions',
            'course_quizzes',
            'material_progress',
            'course_enrollment_requests',
            'course_enrollments',
            'activity_logs',
            'login_rate_limits',
            'student_notification_preferences',
            'course_materials',
            'course_sessions',
            'course_prerequisites',
            'courses',
            'positions',
            'departments',
            'student_accounts',
        ] as $table) {
            $pdo->exec("DELETE FROM {$table}");
        }

        // 1. Departments & Positions
        $deptStmt = $pdo->prepare('INSERT INTO departments (name, is_active) VALUES (:name, 1)');
        $deptMap = [];
        foreach ($catalog['departments'] as $deptName) {
            $deptStmt->execute(['name' => $deptName]);
            $deptMap[$deptName] = (int) $pdo->lastInsertId();
        }
        $posStmt = $pdo->prepare('INSERT INTO positions (department_id, name, is_active) VALUES (:dept_id, :name, 1)');
        foreach ($catalog['positions'] as [$deptName, $posName]) {
            $posStmt->execute([
                'dept_id' => $deptName !== null ? ($deptMap[$deptName] ?? null) : null,
                'name' => $posName,
            ]);
        }

        // 2. 15 Varied Student Accounts + Notification Preferences (with unique professional avatars)
        $avatarMap = [
            '400001' => '/auth/avatars/b25fdb33-c7cb-44d5-a2ad-1150ca997869.webp',
            '400002' => '/auth/avatars/1c98bf15-86a9-4fa7-a359-d873a59b5124.webp',
            '400003' => '/auth/avatars/5b1455d7-b4f4-4843-a8a5-2542121edb99.webp',
            '400004' => '/auth/avatars/4fd342d1-e16e-4438-a8be-c42bb07e0fb7.webp',
            '400005' => '/auth/avatars/26f09a99-25ae-4b88-a665-d119d6e0cf9b.webp',
            '400006' => '/auth/avatars/a07d0a54-d9b6-4c71-a314-eba2241214e2.webp',
            '400007' => '/auth/avatars/46451529-fddc-4e2e-a71f-446a03c50a7a.webp',
            '400008' => '/auth/avatars/ca40dcc1-3180-439a-acf4-16398b024a1d.webp',
            '400009' => '/auth/avatars/51307439-f2f2-4c0b-a00c-72cd8d0bbb44.webp',
            '400010' => '/auth/avatars/b2f4faf6-1402-49c0-aecf-e2e26414f423.webp',
            '400011' => '/auth/avatars/6ca1bdbe-048a-45b4-a498-4d187aac49b0.webp',
            '400012' => '/auth/avatars/872cf866-2772-498f-a025-0f66e8f44378.webp',
            '400013' => '/auth/avatars/6fca2303-c50d-475f-ae0c-cd3d100f6e4b.webp',
            '400014' => '/auth/avatars/edbf8176-6501-4149-a7b7-c6a8cdfc9e94.webp',
            '400015' => '/auth/avatars/af09fdb2-6e6a-4b4e-a8ee-6e5f937599bd.webp',
        ];
        $stuStmt = $pdo->prepare(
            "INSERT INTO student_accounts(npk,fullname,email,password_hash,department,position_name,avatar_path,phone_number,birth_date,birth_place,plant,status,account_type)
             VALUES(:npk,:fullname,:email,:password_hash,:department,:position_name,:avatar_path,:phone_number,:birth_date,:birth_place,:plant,'active','student')"
        );
        $prefStmt = $pdo->prepare(
            'INSERT INTO student_notification_preferences(student_id,notif_course,notif_remind,notif_quiz,notif_system,notif_forum)
             VALUES(:student_id,1,1,1,1,:notif_forum)'
        );
        $studentIds = [];
        foreach ($catalog['students'] as $idx => [$npk, $fullname, $email, $department, $position, $phone, $birthDate, $birthPlace, $plant]) {
            $hash = $sharedPasswordHash ?? password_hash($birthDate, PASSWORD_BCRYPT, ['cost' => 12]);
            $stuStmt->execute([
                'npk' => $npk,
                'fullname' => $fullname,
                'email' => $email,
                'password_hash' => $hash,
                'department' => $department,
                'position_name' => $position,
                'avatar_path' => $avatarMap[$npk] ?? null,
                'phone_number' => $phone,
                'birth_date' => $birthDate,
                'birth_place' => $birthPlace,
                'plant' => $plant,
            ]);
            $sid = (int) $pdo->lastInsertId();
            $studentIds[$npk] = $sid;
            $prefStmt->execute(['student_id' => $sid, 'notif_forum' => ($idx % 2 === 0 ? 1 : 0)]);
        }

        // 3. 10 Published Courses, 40 Sessions, Materials, and Unique Course-Specific Quizzes
        $courseStmt = $pdo->prepare(
            "INSERT INTO courses(course_code,title,description,category,target_division,enrollment_scope,status)
             VALUES(:code,:title,:description,:category,:target_division,:scope,'active')"
        );
        $sessStmt = $pdo->prepare(
            'INSERT INTO course_sessions(course_id,title,session_category,sort_order) VALUES(:course_id,:title,:session_category,:sort_order)'
        );
        $matStmt = $pdo->prepare(
            'INSERT INTO course_materials(session_id,title,material_type,content,min_read_minutes,sort_order,is_active)
             VALUES(:session_id,:title,:material_type,:content,:min_read_minutes,:sort_order,1)'
        );
        $quizStmt = $pdo->prepare(
            "INSERT INTO course_quizzes(course_id,session_id,quiz_type,title,description,passing_score,max_tab_violations,status,created_by,updated_by)
             VALUES(:course_id,:session_id,:quiz_type,:title,:description,75,3,'published',:created_by,:updated_by)"
        );
        $qStmt = $pdo->prepare(
            'INSERT INTO course_quiz_questions(quiz_id,question_type,question_text,options,correct_option,answer_key,points,sort_order)
             VALUES(:quiz_id,:question_type,:question_text,:options,:correct_option,:answer_key,:points,:sort_order)'
        );

        $courseIds = [];
        $courseMeta = [];
        foreach ($catalog['courses'] as $course) {
            $code = $course['code'];
            $courseStmt->execute([
                'code' => $code,
                'title' => $course['title'],
                'description' => $course['description'],
                'category' => $course['category'],
                'target_division' => $course['target_division'],
                'scope' => $course['scope'],
            ]);
            $cid = (int) $pdo->lastInsertId();
            $courseIds[$code] = $cid;

            $sessDefs = [
                ['Pre-Test: ' . $course['title'], 'pretest', 1, []],
                ['Modul 1 — Konsep Dasar & Video Instruksional', 'modul', 2, [
                    [
                        'Ringkasan Materi: ' . $course['title'],
                        'text',
                        '<h3>Tujuan Pembelajaran</h3><p>' . htmlspecialchars($course['description'], ENT_QUOTES, 'UTF-8') . '</p><ul><li>Identifikasi titik kritis proses kerja</li><li>Verifikasi standar sebelum operasi</li><li>Pelaporan kondisi abnormal secara tepat</li></ul>',
                        1,
                    ],
                    [$course['video_title'], 'video', $course['video_url'], 1],
                ]],
                ['Modul 2 — Standar Lapangan & Checklist Audit', 'modul', 3, [
                    [
                        'Panduan SOP Lapangan: ' . $code,
                        'text',
                        '<h3>Prosedur Standar Operasional</h3><p>Terapkan pemeriksaan berkala pada lini kerja menggunakan checklist harian, pastikan seluruh parameter berada dalam batas toleransi, dan dokumentasikan setiap temuan untuk perbaikan berkelanjutan.</p>',
                        1,
                    ],
                    [
                        'Checklist Verifikasi Harian: ' . $code,
                        'text',
                        '<h3>Checklist Harian Operator</h3><ol><li>Pastikan APD lengkap dan area kerja bebas hambatan (5S).</li><li>Verifikasi fungsi sensor, safety guard, dan tombol emergency stop.</li><li>Catat hasil inspeksi part pertama sebelum produksi massal.</li></ol>',
                        1,
                    ],
                    [
                        'Studi Kasus & Evaluasi Lapangan: ' . $code,
                        'text',
                        '<h3>Studi Kasus</h3><p>Analisis penyimpangan proses di lini produksi, tentukan akar masalah menggunakan pendekatan 5-Why, dan susun tindakan pencegahan (countermeasure) agar tidak terulang.</p>',
                        1,
                    ],
                ]],
                ['Post-Test: Evaluasi Akhir ' . $code, 'posttest', 4, []],
            ];

            $matIds = [];
            $preQuizId = null;
            $modQuizIds = [];
            foreach ($sessDefs as [$sTitle, $sCat, $sOrder, $mats]) {
                $sessStmt->execute([
                    'course_id' => $cid,
                    'title' => $sTitle,
                    'session_category' => $sCat,
                    'sort_order' => $sOrder,
                ]);
                $sid = (int) $pdo->lastInsertId();
                foreach ($mats as $mIdx => [$mTitle, $mType, $mContent, $mMin]) {
                    $matStmt->execute([
                        'session_id' => $sid,
                        'title' => $mTitle,
                        'material_type' => $mType,
                        'content' => $mContent,
                        'min_read_minutes' => $mMin,
                        'sort_order' => $mIdx + 1,
                    ]);
                    $matIds[] = (int) $pdo->lastInsertId();
                }

                if ($sCat === 'pretest' || $sCat === 'modul') {
                    $quizStmt->execute([
                        'course_id' => $cid,
                        'session_id' => $sid,
                        'quiz_type' => 'module_quiz',
                        'title' => $sCat === 'pretest' ? 'Pre-Test: ' . $course['title'] : 'Quiz ' . $sTitle,
                        'description' => ($sCat === 'pretest' ? 'Evaluasi awal pemahaman ' : 'Evaluasi pemahaman materi ') . $course['code'] . ' (Total 100 poin).',
                        'created_by' => $course['trainer'],
                        'updated_by' => $course['trainer'],
                    ]);
                    $qid = (int) $pdo->lastInsertId();
                    foreach ($course['questions'] as $idx => [$qText, $opts, $correct]) {
                        $qStmt->execute([
                            'quiz_id' => $qid,
                            'question_type' => 'pg',
                            'question_text' => $qText,
                            'options' => json_encode($opts, JSON_THROW_ON_ERROR),
                            'correct_option' => $correct,
                            'answer_key' => null,
                            'points' => 25,
                            'sort_order' => $idx + 1,
                        ]);
                    }
                    if ($sCat === 'pretest') {
                        $preQuizId = $qid;
                    } else {
                        $modQuizIds[] = $qid;
                    }
                }
            }

            // Post-Test (4 PG * 20 pts + 1 Essay * 20 pts = 100 pts)
            $quizStmt->execute([
                'course_id' => $cid,
                'session_id' => 0,
                'quiz_type' => 'post_test',
                'title' => 'Post-Test: ' . $course['title'],
                'description' => 'Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP ' . $course['code'] . ' (Total 100 poin).',
                'created_by' => $course['trainer'],
                'updated_by' => $course['trainer'],
            ]);
            $postQuizId = (int) $pdo->lastInsertId();
            $postQuestionIds = [];
            foreach ($course['questions'] as $idx => [$qText, $opts, $correct]) {
                $qStmt->execute([
                    'quiz_id' => $postQuizId,
                    'question_type' => 'pg',
                    'question_text' => $qText,
                    'options' => json_encode($opts, JSON_THROW_ON_ERROR),
                    'correct_option' => $correct,
                    'answer_key' => null,
                    'points' => 20,
                    'sort_order' => $idx + 1,
                ]);
                $postQuestionIds[] = (int) $pdo->lastInsertId();
            }
            $qStmt->execute([
                'quiz_id' => $postQuizId,
                'question_type' => 'essay',
                'question_text' => $course['essay'],
                'options' => json_encode([], JSON_THROW_ON_ERROR),
                'correct_option' => 0,
                'answer_key' => 'Menyebutkan kondisi spesifik area kerja, risiko aktual, dan langkah pengendalian terukur.',
                'points' => 20,
                'sort_order' => 5,
            ]);
            $postQuestionIds[] = (int) $pdo->lastInsertId();

            $courseMeta[$code] = [
                'course_id' => $cid,
                'trainer' => $course['trainer'],
                'mat_ids' => $matIds,
                'pre_quiz_id' => $preQuizId,
                'mod_quiz_ids' => $modQuizIds,
                'post_quiz_id' => $postQuizId,
                'post_q_ids' => $postQuestionIds,
            ];
        }

        // 4. Build lookup of custom progress plans keyed by "npk:course_code"
        $planMap = [];
        foreach ($catalog['progress_plans'] as $plan) {
            [$pNpk, $pCode] = $plan;
            $planMap["{$pNpk}:{$pCode}"] = $plan;
        }

        $enrollStmt = $pdo->prepare(
            'INSERT INTO course_enrollments(student_id,course_id,progress,enrollment_status,opened_at,score,quiz_score,grade_feedback,graded_at,completed_at)
             VALUES(:student_id,:course_id,:progress,:status,:opened_at,:score,:quiz_score,:feedback,:graded_at,:completed_at)'
        );
        $mpStmt = $pdo->prepare(
            'INSERT INTO material_progress(student_id,material_id,progress_status,opened_at,completed_at)
             VALUES(:student_id,:material_id,:progress_status,:opened_at,:completed_at)'
        );
        $attemptStmt = $pdo->prepare(
            'INSERT INTO course_quiz_attempts(quiz_id,student_id,score,score_released,released_at,released_by,correct_count,total_questions,is_auto_submit,violation_count,answers,question_scores,grader_feedback,submitted_at)
             VALUES(:quiz_id,:student_id,:score,:score_released,:released_at,:released_by,:correct_count,:total_questions,:is_auto_submit,:violation_count,:answers,:question_scores,:grader_feedback,:submitted_at)'
        );
        $actStmt = $pdo->prepare(
            'INSERT INTO activity_logs(student_id,activity_type,description,created_at)
             VALUES(:student_id,:type,:description,:created_at)'
        );

        $completedCount = 0;
        $attemptCount = 0;
        foreach ($catalog['students'] as [$npk, $fullname]) {
            $sid = $studentIds[$npk];
            foreach ($catalog['courses'] as $course) {
                $code = $course['code'];
                $plan = $planMap["{$npk}:{$code}"] ?? null;
                $shouldEnroll = $plan !== null
                    || ($course['category'] === 'Wajib' && $course['scope'] === 'all')
                    || ($course['scope'] === 'specific' && in_array($npk, $course['targets'], true));
                if (!$shouldEnroll) {
                    continue;
                }

                $meta = $courseMeta[$code];
                $matIds = $meta['mat_ids'];

                if ($plan === null) {
                    $enrollStmt->execute([
                        'student_id' => $sid,
                        'course_id' => $meta['course_id'],
                        'progress' => 0,
                        'status' => 'active',
                        'opened_at' => null,
                        'score' => null,
                        'quiz_score' => null,
                        'feedback' => null,
                        'graded_at' => null,
                        'completed_at' => null,
                    ]);
                    continue;
                }

                [, , $state, $score, $daysAgo, $released, $autoSubmit, $violations, $feedback] = $plan;
                $eventDt = (new DateTimeImmutable("-{$daysAgo} days"))->setTime(9 + ($sid % 7), 15 + (($daysAgo * 7) % 40));
                $openedDt = $eventDt->modify('-2 days');
                $eventStr = $eventDt->format('Y-m-d H:i:s');
                $openedStr = $openedDt->format('Y-m-d H:i:s');

                if (in_array($state, ['completed', 'awaiting_release', 'remedial'], true)) {
                    $isDone = ($state === 'completed' && $score >= 75);
                    $status = $isDone ? 'completed' : 'active';
                    $progress = 100;
                    $releasedInt = $released ? 1 : 0;
                    $enrollStmt->execute([
                        'student_id' => $sid,
                        'course_id' => $meta['course_id'],
                        'progress' => $progress,
                        'status' => $status,
                        'opened_at' => $openedStr,
                        'score' => $releasedInt ? $score : null,
                        'quiz_score' => $score,
                        'feedback' => $releasedInt ? $feedback : null,
                        'graded_at' => $releasedInt ? $eventStr : null,
                        'completed_at' => $isDone ? $eventStr : null,
                    ]);
                    if ($isDone) {
                        $completedCount++;
                    }

                    foreach ($matIds as $mid) {
                        $mpStmt->execute([
                            'student_id' => $sid,
                            'material_id' => $mid,
                            'progress_status' => 'completed',
                            'opened_at' => $openedStr,
                            'completed_at' => $eventStr,
                        ]);
                    }

                    // Build realistic Post-Test answers & per-question scores.
                    $qAnswers = [];
                    $qScores = [];
                    $correctCount = $score >= 90 ? 4 : ($score >= 75 ? 3 : 2);
                    $pgScorePerItem = 20;
                    $essayScore = max(0, min(20, (int) $score - ($correctCount * $pgScorePerItem)));
                    foreach ($meta['post_q_ids'] as $qIdx => $qid) {
                        if ($qIdx < 4) {
                            $isCorrect = $qIdx < $correctCount;
                            $qAnswers[(string) $qid] = $isCorrect ? 0 : 1;
                            $qScores[(string) $qid] = $isCorrect ? $pgScorePerItem : 0;
                        } else {
                            $qAnswers[(string) $qid] = 'Penerapan dilakukan melalui pemeriksaan checklist standar sebelum operasi serta eskalasi segera bila ditemukan penyimpangan.';
                            $qScores[(string) $qid] = $essayScore;
                        }
                    }

                    $attemptStmt->execute([
                        'quiz_id' => $meta['post_quiz_id'],
                        'student_id' => $sid,
                        'score' => $score,
                        'score_released' => $releasedInt,
                        'released_at' => $releasedInt ? $eventStr : null,
                        'released_by' => $releasedInt ? $meta['trainer'] : null,
                        'correct_count' => $correctCount,
                        'total_questions' => 5,
                        'is_auto_submit' => $autoSubmit ? 1 : 0,
                        'violation_count' => (int) $violations,
                        'answers' => json_encode($qAnswers, JSON_THROW_ON_ERROR),
                        'question_scores' => json_encode($qScores, JSON_THROW_ON_ERROR),
                        'grader_feedback' => $releasedInt ? $feedback : null,
                        'submitted_at' => $eventStr,
                    ]);
                    $attemptCount++;

                    $actStmt->execute([
                        'student_id' => $sid,
                        'type' => $autoSubmit ? 'QUIZ_AUTO_SUBMIT' : ($isDone ? 'COURSE_COMPLETED' : 'QUIZ_SUBMITTED'),
                        'description' => $autoSubmit
                            ? "Post-Test {$code} terkirim otomatis ({$violations} pelanggaran pindah tab)."
                            : ($isDone ? "Menyelesaikan kursus {$code} dengan nilai {$score}." : "Mengirim Post-Test {$code} (menunggu rilis/remedial)."),
                        'created_at' => $eventStr,
                    ]);
                } elseif ($state === 'in_progress_60' || $state === 'in_progress_20') {
                    $doneCount = $state === 'in_progress_60' ? 3 : 1;
                    $progress = (int) round(($doneCount / max(1, count($matIds))) * 100);
                    $enrollStmt->execute([
                        'student_id' => $sid,
                        'course_id' => $meta['course_id'],
                        'progress' => $progress,
                        'status' => 'active',
                        'opened_at' => $openedStr,
                        'score' => null,
                        'quiz_score' => null,
                        'feedback' => null,
                        'graded_at' => null,
                        'completed_at' => null,
                    ]);
                    foreach ($matIds as $mIdx => $mid) {
                        $done = $mIdx < $doneCount;
                        $mpStmt->execute([
                            'student_id' => $sid,
                            'material_id' => $mid,
                            'progress_status' => $done ? 'completed' : 'not_started',
                            'opened_at' => $done ? $openedStr : null,
                            'completed_at' => $done ? $eventStr : null,
                        ]);
                    }
                    $actStmt->execute([
                        'student_id' => $sid,
                        'type' => 'MATERIAL_PROGRESS',
                        'description' => "Melanjutkan pembelajaran {$code} ({$progress}% selesai).",
                        'created_at' => $eventStr,
                    ]);
                }
            }
        }

        // 5. Optional Course Enrollment Requests
        $reqStmt = $pdo->prepare(
            "INSERT INTO course_enrollment_requests(student_id,course_id,request_type,requested_by_npk,requested_by_role,request_note,status,decision_by_npk,decision_note,requested_at,decided_at)
             VALUES(:student_id,:course_id,'student_request',:requested_by_npk,'student',:request_note,:status,:decision_by_npk,:decision_note,:requested_at,:decided_at)"
        );
        foreach ($catalog['enrollment_requests'] as $idx => [$rNpk, $rCode, $rStatus, $rReason]) {
            $dt = (new DateTimeImmutable('-' . (2 + $idx) . ' days'))->format('Y-m-d H:i:s');
            $reqStmt->execute([
                'student_id' => $studentIds[$rNpk],
                'course_id' => $courseIds[$rCode],
                'requested_by_npk' => $rNpk,
                'request_note' => $rReason,
                'status' => $rStatus,
                'decision_by_npk' => $rStatus === 'approved' ? '100001' : null,
                'decision_note' => $rStatus === 'approved' ? 'Disetujui untuk pengembangan kompetensi.' : null,
                'requested_at' => $dt,
                'decided_at' => $rStatus === 'approved' ? $dt : null,
            ]);
        }

        // Backfill normalized org master FKs on student_accounts & courses
        $pdo->exec(
            'UPDATE student_accounts s
             LEFT JOIN departments d ON d.name = s.department
             LEFT JOIN plants pl ON pl.name = s.plant
             SET s.department_id = d.department_id, s.plant_id = pl.plant_id'
        );
        $pdo->exec(
            'UPDATE student_accounts s
             INNER JOIN positions p ON p.name = s.position_name
               AND (p.department_id = s.department_id OR p.department_id IS NULL)
             SET s.position_id = p.position_id'
        );
        $pdo->exec(
            'UPDATE courses c
             INNER JOIN departments d ON d.name = c.target_division
             SET c.target_department_id = d.department_id
             WHERE c.target_division IS NOT NULL'
        );

        $pdo->commit();
        echo sprintf(
            "SEEDED   student  %d students, %d courses, %d completed enrollments, %d post-test attempts, %d requests.\n",
            count($catalog['students']),
            count($catalog['courses']),
            $completedCount,
            $attemptCount,
            count($catalog['enrollment_requests'])
        );
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}
