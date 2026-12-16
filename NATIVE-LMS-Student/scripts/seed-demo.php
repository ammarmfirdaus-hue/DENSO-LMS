<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
if (getenv('SEED_DEMO') !== 'true') {
    fwrite(STDERR, "Refusing to seed: set SEED_DEMO=true for a non-production environment.\n");
    exit(2);
}

require_once dirname(__DIR__) . '/includes/Database.php';

if (preg_match('/(^|[_-])(prod|production|live)([_-]|$)/i', DB_NAME)) {
    fwrite(STDERR, "Refusing to seed a production-like database. Use a separate staging database.\n");
    exit(2);
}

$studentBirthMeta = [
    '400001' => ['1995-03-14', 'Bekasi', 'Bekasi'],
    '400002' => ['1994-07-22', 'Jakarta', 'Sunter'],
    '400003' => ['1993-11-08', 'Bandung', 'Fajar'],
    '400004' => ['1996-01-19', 'Karawang', 'Bekasi'],
    '400005' => ['1992-05-30', 'Semarang', 'Fajar'],
    '400006' => ['1997-09-12', 'Tangerang', 'Sunter'],
    '400007' => ['1994-12-03', 'Surabaya', 'Bekasi'],
    '400008' => ['1995-06-25', 'Cikarang', 'Fajar'],
    '400009' => ['1993-02-17', 'Bogor', 'Sunter'],
    '400010' => ['1996-08-29', 'Depok', 'Bekasi'],
];

$students = [
    ['400001', 'Dina Rahmawati', 'dina.rahmawati@denso-lms.co.id', 'Produksi', 'Operator', '0812-8400-0001'],
    ['400002', 'Bima Prasetyo', 'bima.prasetyo@denso-lms.co.id', 'Quality Assurance', 'QC Inspector', '0812-8400-0002'],
    ['400003', 'Sari Wulandari', 'sari.wulandari@denso-lms.co.id', 'Engineering', 'Process Engineer', '0812-8400-0003'],
    ['400004', 'Rizky Ramadhan', 'rizky.ramadhan@denso-lms.co.id', 'Produksi', 'Operator', '0812-8400-0004'],
    ['400005', 'Nadia Putri', 'nadia.putri@denso-lms.co.id', 'PPIC & Warehouse', 'Warehouse Staff', '0812-8400-0005'],
    ['400006', 'Ilham Saputra', 'ilham.saputra@denso-lms.co.id', 'Engineering', 'Process Engineer', '0812-8400-0006'],
    ['400007', 'Putri Maharani', 'putri.maharani@denso-lms.co.id', 'Quality Assurance', 'QA Staff', '0812-8400-0007'],
    ['400008', 'Arif Hidayat', 'arif.hidayat@denso-lms.co.id', 'Produksi', 'Line Leader', '0812-8400-0008'],
    ['400009', 'Lina Marlina', 'lina.marlina@denso-lms.co.id', 'PPIC & Warehouse', 'Warehouse Staff', '0812-8400-0009'],
    ['400010', 'Yoga Mahendra', 'yoga.mahendra@denso-lms.co.id', 'Maintenance', 'Mechanical Technician', '0812-8400-0010'],
];

$courses = [
    ['DX-K3-001', 'Keselamatan Kerja Manufaktur & LOTO (OSHA 1910.147)', 'Standar wajib K3 manufaktur mencakup penggunaan APD, identifikasi sumber energi berbahaya, dan 6 langkah baku Lockout/Tagout (LOTO) sesuai OSHA 1910.147.', 'Wajib', 'all', '300001', []],
    ['DX-QA-002', 'Pengendalian Kualitas & Implementasi 5S Area Kerja', 'Pembekalan pengendalian mutu berbasis Built-in Quality dan penerapan 5 pilar 5S (Seiri, Seiton, Seiso, Seiketsu, Shitsuke) untuk menjaga lingkungan kerja bebas defect.', 'Wajib', 'all', '300001', []],
    ['DX-LEAN-003', 'Lean Manufacturing & Siklus Kaizen PDCA', 'Metodologi Lean Manufacturing untuk mengidentifikasi 7+1 pemborosan (Muda), pemetaan Value Stream (VSM), serta eksekusi perbaikan berkelanjutan dengan siklus PDCA.', 'Pilihan', 'all', '300001', []],
    ['DX-PLC-004', 'Otomasi Industri & Safety Light Curtain (ISO 13849)', 'Pelatihan teknis bagi tim Engineering dan Maintenance mengenai arsitektur Safety PLC, sensor optik/induktif, sinyal dual-channel OSSD, dan verifikasi safety light curtain.', 'Pilihan', 'specific', '300001', ['400003', '400006', '400010']],
    ['DX-MNT-005', 'Autonomous Maintenance & Total Productive Maintenance (TPM)', 'Penerapan 8 pilar TPM dengan fokus pada Autonomous Maintenance (Jishu Hozen) agar operator mampu mendeteksi keabnormalan mesin sejak dini dan mencegah unplanned breakdown.', 'Wajib', 'all', '300001', []],
    ['DX-FMEA-006', 'Process FMEA (AIAG-VDA) & Mitigasi Risiko Manufaktur', 'Analisis mode kegagalan proses (PFMEA) berbasis standar harmonisasi AIAG-VDA untuk memprioritaskan tindakan pencegahan (Prevention) sebelum cacat mencapai pelanggan.', 'Pilihan', 'specific', '300001', ['400002', '400003', '400007']],
    ['DX-POKA-007', 'Poka-Yoke (Error Proofing) di Lini Perakitan', 'Teknik pencegahan kesalahan manusia (human error) di lini perakitan melalui desain jig asimetris, sensor kehadiran part, dan mekanisme shutdown otomatis.', 'Wajib', 'all', '300001', []],
    ['DX-SPC-008', 'Statistical Process Control (SPC) & Kapabilitas Proses (Cp/Cpk)', 'Pengendalian proses statistik menggunakan peta kendali X-bar R dan P-chart untuk membedakan variasi alami (common cause) dan variasi khusus (special cause).', 'Pilihan', 'specific', '300001', ['400002', '400003', '400007']],
    ['DX-6SIG-009', 'Lean Six Sigma Yellow Belt: Metodologi DMAIC', 'Pelatihan terstruktur pemecahan masalah kompleks berbasis data melalui 5 fase DMAIC (Define, Measure, Analyze, Improve, Control) untuk menurunkan variasi proses.', 'Pilihan', 'all', '300001', []],
    ['DX-ISO9-010', 'Sistem Manajemen Mutu ISO 9001:2015 & IATF 16949', 'Pemahaman standar manajemen mutu ISO 9001:2015 dan persyaratan spesifik industri otomotif IATF 16949 terkait pengendalian dokumen, traceability, dan audit internal.', 'Wajib', 'all', '300001', []],
];

// Password setiap student di-hash dari tanggal lahir (DD-MM-YYYY) masing-masing.
$pdo = db();

try {
    $pdo->beginTransaction();

    $pdo->exec('DELETE FROM course_quiz_attempt_sessions');
    $pdo->exec('DELETE FROM course_quiz_attempts');
    $pdo->exec('DELETE FROM course_quiz_questions');
    $pdo->exec('DELETE FROM course_quizzes');
    $pdo->exec('DELETE FROM material_progress');
    $pdo->exec('DELETE FROM course_enrollment_requests');
    $pdo->exec('DELETE FROM course_enrollments');
    $pdo->exec('DELETE FROM activity_logs');
    $pdo->exec('DELETE FROM login_rate_limits');
    $pdo->exec('DELETE FROM course_materials');
    $pdo->exec('DELETE FROM course_sessions');
    $pdo->exec('DELETE FROM courses');
    $pdo->exec('DELETE FROM student_accounts');

    $studentIds = [];
    $stuInsert = $pdo->prepare(
        "INSERT INTO student_accounts(npk,fullname,email,password_hash,department,position_name,phone_number,birth_date,birth_place,plant,status,account_type)
         VALUES(:npk,:fullname,:email,:password_hash,:department,:position_name,:phone_number,:birth_date,:birth_place,:plant,'active','student')"
    );
    foreach ($students as [$npk, $fullname, $email, $department, $position, $phoneNumber]) {
        [$birthDate, $birthPlace, $plant] = $studentBirthMeta[$npk] ?? ['1995-01-01', 'Bekasi', 'Bekasi'];
        $parts = explode('-', $birthDate);
        $dobPassword = $parts[2] . '-' . $parts[1] . '-' . $parts[0];
        $stuInsert->execute([
            'npk' => $npk,
            'fullname' => $fullname,
            'email' => $email,
            'password_hash' => password_hash($dobPassword, PASSWORD_BCRYPT, ['cost' => 12]),
            'department' => $department,
            'position_name' => $position,
            'phone_number' => $phoneNumber,
            'birth_date' => $birthDate,
            'birth_place' => $birthPlace,
            'plant' => $plant,
        ]);
        $studentIds[$npk] = (int) $pdo->lastInsertId();
    }

    $courseIds = [];
    $courseCreators = [];
    $courseTitles = [];
    $courseSpecsMap = [];

    $courseInsert = $pdo->prepare(
        "INSERT INTO courses(course_code,title,description,category,enrollment_scope,status)
         VALUES(:code,:title,:description,:category,:scope,'active')"
    );
    foreach ($courses as [$code, $title, $description, $category, $scope, $trainerNpk, $targets]) {
        $courseInsert->execute([
            'code' => $code,
            'title' => $title,
            'description' => $description,
            'category' => $category,
            'scope' => $scope,
        ]);
        $courseIds[$code] = (int) $pdo->lastInsertId();
        $courseCreators[$code] = $trainerNpk;
        $courseTitles[$code] = $title;
        $courseSpecsMap[$code] = ['scope' => $scope, 'targets' => $targets];
    }

    $enrollInsert = $pdo->prepare(
        "INSERT INTO course_enrollments(student_id,course_id,progress,enrollment_status,opened_at,score,quiz_score,grade_feedback,graded_at,completed_at)
         VALUES(:student_id,:course_id,0,'active',NULL,NULL,NULL,NULL,NULL,NULL)"
    );

    // Enrollment awal: hanya course Wajib (all) dan course Specific yang ditargetkan; semua progress = 0% (belum dikerjakan)
    foreach ($students as [$npk]) {
        foreach ($courses as [$code, , , $category, $scope, , $targets]) {
            $shouldEnroll = ($category === 'Wajib' && $scope === 'all')
                || ($scope === 'specific' && in_array($npk, $targets, true));
            if (!$shouldEnroll) continue;
            $enrollInsert->execute([
                'student_id' => $studentIds[$npk],
                'course_id' => $courseIds[$code],
            ]);
        }
    }

    // Seed Post-Tests (4 PG x 20 poin + 1 Essay x 20 poin = tepat 100 poin sesuai validasi terbaru)
    $quizInsert = $pdo->prepare(
        "INSERT INTO course_quizzes(course_id,session_id,quiz_type,title,description,passing_score,status,created_by,updated_by)
         VALUES(:course_id,0,'post_test',:title,:description,75,'published',:created_by,:updated_by)"
    );
    $questionInsert = $pdo->prepare(
        'INSERT INTO course_quiz_questions(quiz_id,question_type,question_text,options,correct_option,answer_key,points,sort_order)
         VALUES(:quiz_id,:question_type,:question_text,:options,:correct_option,:answer_key,:points,:sort_order)'
    );

    $pgQuestions = [
        ['Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?', ['Periksa kondisi mesin dan pastikan APD lengkap', 'Langsung nyalakan mesin', 'Abaikan checklist harian', 'Gunakan alat tanpa inspeksi'], 0],
        ['Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?', ['Mencegah pelepasan energi berbahaya secara tidak sengaja', 'Mempercepat waktu produksi', 'Menggantikan fungsi sensor', 'Mengurangi kebutuhan dokumentasi'], 0],
        ['Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?', ['Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan', 'Lanjutkan produksi hingga akhir shift', 'Perbaiki tanpa melapor', 'Abaikan selama tidak mengganggu target'], 0],
        ['Prinsip utama Built-in Quality dalam pengendalian mutu adalah:', ['Jangan menerima, membuat, atau mengirim defect', 'Sortir seluruh produk hanya di gudang akhir', 'Kurangi inspeksi saat shift malam', 'Andalkan perbaikan ulang'], 0],
    ];

    foreach ($courseIds as $code => $courseId) {
        $creator = $courseCreators[$code];
        $quizInsert->execute([
            'course_id' => $courseId,
            'title' => 'Post-Test: ' . $courseTitles[$code],
            'description' => 'Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP (Total skor 100 poin).',
            'created_by' => $creator,
            'updated_by' => $creator,
        ]);
        $postQuizId = (int) $pdo->lastInsertId();

        foreach ($pgQuestions as $idx => [$qText, $opts, $correct]) {
            $questionInsert->execute([
                'quiz_id' => $postQuizId,
                'question_type' => 'pg',
                'question_text' => $qText,
                'options' => json_encode($opts, JSON_THROW_ON_ERROR),
                'correct_option' => $correct,
                'answer_key' => null,
                'points' => 20,
                'sort_order' => $idx + 1,
            ]);
        }
        $questionInsert->execute([
            'quiz_id' => $postQuizId,
            'question_type' => 'essay',
            'question_text' => 'Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',
            'options' => json_encode([], JSON_THROW_ON_ERROR),
            'correct_option' => 0,
            'answer_key' => 'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',
            'points' => 20,
            'sort_order' => count($pgQuestions) + 1,
        ]);
    }

    $pdo->commit();
    echo "Clean Student dataset seeded (MySQL): 10 Students, 10 Courses, Post-Tests (100 pts each), 0% progress, 0 quiz attempts.\n";
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}
