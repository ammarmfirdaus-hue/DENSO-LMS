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

$seedPassword = getenv('STUDENT_PASSWORD') ?: '';
if (strlen($seedPassword) < 12) {
    fwrite(STDERR, "Set STUDENT_PASSWORD to a password with at least 12 characters before running this seeder.\n");
    exit(2);
}

$students = [
    ['400001', 'Dina Rahmawati', 'dina.rahmawati@denso-lms.co.id', 'Produksi', 'Operator'],
    ['400002', 'Bima Prasetyo', 'bima.prasetyo@denso-lms.co.id', 'Quality Assurance', 'QC Inspector'],
    ['400003', 'Sari Wulandari', 'sari.wulandari@denso-lms.co.id', 'Engineering', 'Process Engineer'],
    ['400004', 'Rizky Ramadhan', 'rizky.ramadhan@denso-lms.co.id', 'Produksi', 'Operator'],
    ['400005', 'Nadia Putri', 'nadia.putri@denso-lms.co.id', 'Logistik', 'Warehouse Staff'],
    ['400006', 'Ilham Saputra', 'ilham.saputra@denso-lms.co.id', 'Engineering', 'Automation Technician'],
    ['400007', 'Putri Maharani', 'putri.maharani@denso-lms.co.id', 'Quality Assurance', 'QA Analyst'],
    ['400008', 'Arif Hidayat', 'arif.hidayat@denso-lms.co.id', 'Produksi', 'Line Leader'],
    ['400009', 'Lina Marlina', 'lina.marlina@denso-lms.co.id', 'Production Planning', 'PPIC Staff'],
    ['400010', 'Yoga Mahendra', 'yoga.mahendra@denso-lms.co.id', 'Maintenance', 'Maintenance Technician'],
    ['400011', 'Dewi Lestari', 'dewi.lestari@denso-lms.co.id', 'HSE & Safety', 'Safety Officer'],
    ['400012', 'Rian Kurniawan', 'rian.kurniawan@denso-lms.co.id', 'Produksi', 'Operator'],
    ['400013', 'Mira Permata', 'mira.permata@denso-lms.co.id', 'Engineering', 'Industrial Engineer'],
    ['400014', 'Doni Setiawan', 'doni.setiawan@denso-lms.co.id', 'Quality Assurance', 'QC Inspector'],
    ['400015', 'Ayu Puspita', 'ayu.puspita@denso-lms.co.id', 'Produksi', 'Operator'],
    ['400016', 'Eka Nugroho', 'eka.nugroho@denso-lms.co.id', 'HRD & Training', 'Training Coordinator'],
    ['400017', 'Tono Susanto', 'tono.susanto@denso-lms.co.id', 'Logistik', 'Material Handler'],
    ['400018', 'Wulan Sari', 'wulan.sari@denso-lms.co.id', 'Production Planning', 'Planner'],
    ['400019', 'Bayu Aditya', 'bayu.aditya@denso-lms.co.id', 'Maintenance', 'Electrical Technician'],
    ['400020', 'Intan Kusuma', 'intan.kusuma@denso-lms.co.id', 'Produksi', 'Line Leader'],
];

$courses = [
    ['DX-K3-001', 'Keselamatan Kerja Manufaktur & LOTO (OSHA 1910.147)', 'Standar wajib K3 manufaktur mencakup penggunaan APD, identifikasi sumber energi berbahaya, dan 6 langkah baku Lockout/Tagout (LOTO).', 'Wajib', 'all', '300001', []],
    ['DX-QA-002', 'Pengendalian Kualitas & Implementasi 5S Area Kerja', 'Pembekalan pengendalian mutu berbasis Built-in Quality dan penerapan 5 pilar 5S.', 'Wajib', 'all', '300002', []],
    ['DX-LEAN-003', 'Lean Manufacturing & Siklus Kaizen PDCA', 'Metodologi Lean Manufacturing untuk mengidentifikasi 7+1 pemborosan (Muda) dan siklus PDCA.', 'Pilihan', 'all', '300002', []],
    ['DX-PLC-004', 'Otomasi Industri & Safety Light Curtain (ISO 13849)', 'Arsitektur Safety PLC, sensor optik/induktif, sinyal OSSD, dan verifikasi safety light curtain.', 'Pilihan', 'specific', '300001', ['400003', '400006', '400010', '400013', '400019']],
    ['DX-MNT-005', 'Autonomous Maintenance & Total Productive Maintenance (TPM)', 'Penerapan 8 pilar TPM dengan fokus Autonomous Maintenance (Jishu Hozen).', 'Wajib', 'all', '300001', []],
    ['DX-FMEA-006', 'Process FMEA (AIAG-VDA) & Mitigasi Risiko Manufaktur', 'Analisis mode kegagalan proses (PFMEA) berbasis standar AIAG-VDA dan Action Priority.', 'Pilihan', 'specific', '300002', ['400002', '400003', '400007', '400013', '400014']],
    ['DX-POKA-007', 'Poka-Yoke (Error Proofing) di Lini Perakitan', 'Teknik pencegahan kesalahan manusia melalui desain jig asimetris, sensor, dan uji Master NG.', 'Wajib', 'all', '300002', []],
    ['DX-SPC-008', 'Statistical Process Control (SPC) & Kapabilitas Proses (Cp/Cpk)', 'Pengendalian proses statistik menggunakan peta kendali X-bar R dan indeks Cp/Cpk.', 'Pilihan', 'specific', '300002', ['400002', '400003', '400007', '400013', '400014']],
    ['DX-6SIG-009', 'Lean Six Sigma Yellow Belt: Metodologi DMAIC', 'Pemecahan masalah kompleks berbasis data melalui 5 fase DMAIC.', 'Pilihan', 'all', '300002', []],
    ['DX-ISO9-010', 'Sistem Manajemen Mutu ISO 9001:2015 & IATF 16949', 'Persyaratan sistem manajemen mutu otomotif, pengendalian dokumen, dan traceability.', 'Wajib', 'all', '300002', []],
    ['DX-ISO14-011', 'Pengelolaan Lingkungan ISO 14001 & Limbah B3', 'Pemilahan limbah domestik vs B3, Spill Kit, dan efisiensi energi sesuai ISO 14001:2015.', 'Wajib', 'all', '300001', []],
    ['DX-FORK-012', 'Keselamatan Operasi Forklift & Material Handling', 'Pemeriksaan harian P2H forklift, segitiga stabilitas, dan keselamatan jalur logistik.', 'Pilihan', 'specific', '300001', ['400005', '400008', '400011', '400017', '400020']],
    ['DX-ESD-013', 'Pengendalian Electrostatic Discharge (ESD) Area Elektronik', 'Perlindungan komponen elektronik sensitif di zona EPA sesuai ANSI/ESD S20.20.', 'Wajib', 'all', '300001', []],
    ['DX-FIRE-014', 'Tanggap Darurat Kebakaran & Penggunaan APAR (Metode PASS)', 'Klasifikasi api, pemilihan media APAR, teknik PASS, dan prosedur evakuasi pabrik.', 'Wajib', 'all', '300001', []],
    ['DX-ERG-015', 'Ergonomi Industri & Pencegahan Cedera Otot (MSDs)', 'Teknik angkat beban aman, pengaturan zona emas kerja, dan pencegahan MSDs.', 'Wajib', 'all', '300001', []],
    ['DX-ROB-016', 'Keselamatan & Kalibrasi TCP Robot Industri', 'Keselamatan sel robot industri, mode T1/Auto, Deadman Switch, dan kalibrasi TCP.', 'Pilihan', 'specific', '300001', ['400003', '400006', '400010', '400013', '400019']],
    ['DX-CAL-017', 'Dasar Metrologi, Kalibrasi Alat Ukur & MSA', 'Pembacaan alat ukur presisi, status stiker kalibrasi, dan Gage R&R.', 'Pilihan', 'specific', '300002', ['400002', '400003', '400007', '400014']],
    ['DX-CHEM-018', 'Penanganan Bahan Kimia Berbahaya (B3) & Pemahaman SDS/GHS', 'Piktogram bahaya GHS, 16 bagian Safety Data Sheet (SDS), dan APD kimia.', 'Wajib', 'all', '300001', []],
    ['DX-KAN-019', 'Sistem Kanban, Pull Production & Manajemen Inventori', 'Konsep Just-in-Time (JIT), Production/Withdrawal Kanban, dan aturan FIFO.', 'Pilihan', 'all', '300002', []],
    ['DX-LEAD-020', 'Kepemimpinan Lini Produksi, Coaching & Pelaporan Harian', 'Briefing Asaichi, metode coaching 4-langkah TWI-JI, dan pengelolaan papan SQDCM.', 'Pilihan', 'specific', '300002', ['400008', '400011', '400016', '400020']],
];

$passwordHash = password_hash($seedPassword, PASSWORD_BCRYPT, ['cost' => 12]);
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
        "INSERT INTO student_accounts(npk,fullname,email,password_hash,department,position_name,status,account_type)
         VALUES(:npk,:fullname,:email,:password_hash,:department,:position_name,'active','student')"
    );
    foreach ($students as [$npk, $fullname, $email, $department, $position]) {
        $stuInsert->execute([
            'npk' => $npk,
            'fullname' => $fullname,
            'email' => $email,
            'password_hash' => $passwordHash,
            'department' => $department,
            'position_name' => $position,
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
        'INSERT INTO course_enrollments(student_id,course_id,progress,enrollment_status,score,grade_feedback,graded_at,completed_at)
         VALUES(:student_id,:course_id,:progress,:status,:score,:feedback,:graded_at,:completed_at)'
    );

    $enrollments = [];
    foreach ($students as $sIdx => [$npk]) {
        $assigned = [];
        foreach ($courses as [$code, , , , $scope, , $targets]) {
            if ($scope === 'all' || in_array($npk, $targets, true)) {
                $assigned[] = $code;
            }
        }
        foreach ($assigned as $cIdx => $code) {
            $selector = ($sIdx + $cIdx) % 4;
            $progress = $selector === 0 ? 100 : ($selector === 1 ? 80 : ($selector === 2 ? 40 : 0));
            $status = $progress === 100 ? 'completed' : 'active';
            $score = $progress === 100 ? 80 + (($sIdx + $cIdx) % 18) : null;
            $feedback = $progress === 100 ? 'Pemahaman standar kerja, video instruksional, dan dokumen SOP sangat baik.' : null;
            $completedAt = $status === 'completed' ? date('Y-m-d H:i:s', strtotime('-2 days')) : null;
            $gradedAt = $score !== null ? date('Y-m-d H:i:s', strtotime('-2 days')) : null;

            $enrollInsert->execute([
                'student_id' => $studentIds[$npk],
                'course_id' => $courseIds[$code],
                'progress' => $progress,
                'status' => $status,
                'score' => $score,
                'feedback' => $feedback,
                'graded_at' => $gradedAt,
                'completed_at' => $completedAt,
            ]);
            $enrollments[] = [$npk, $code, $progress, $status, $sIdx, $cIdx];
        }
    }

    // Seed Post-Tests (4 PG + 1 Essay per course)
    $quizInsert = $pdo->prepare(
        "INSERT INTO course_quizzes(course_id,session_id,quiz_type,title,description,passing_score,status,created_by,updated_by)
         VALUES(:course_id,0,'post_test',:title,:description,75,'published',:created_by,:updated_by)"
    );
    $questionInsert = $pdo->prepare(
        'INSERT INTO course_quiz_questions(quiz_id,question_type,question_text,options,correct_option,answer_key,points,sort_order)
         VALUES(:quiz_id,:question_type,:question_text,:options,:correct_option,:answer_key,1,:sort_order)'
    );

    $pgQuestions = [
        ['Manakah langkah pertama yang wajib dilakukan sebelum memulai pekerjaan di area mesin?', ['Periksa kondisi mesin dan pastikan APD lengkap', 'Langsung nyalakan mesin', 'Abaikan checklist harian', 'Gunakan alat tanpa inspeksi'], 0],
        ['Apa tujuan utama penerapan Lockout/Tagout (LOTO) saat perbaikan mesin?', ['Mencegah pelepasan energi berbahaya secara tidak sengaja', 'Mempercepat waktu produksi', 'Menggantikan fungsi sensor', 'Mengurangi kebutuhan dokumentasi'], 0],
        ['Tindakan apa yang harus diambil ketika menemukan kondisi abnormal di lini kerja?', ['Hentikan proses berisiko, pasang tanda, dan laporkan ke atasan', 'Lanjutkan produksi hingga akhir shift', 'Perbaiki tanpa melapor', 'Abaikan selama tidak mengganggu target'], 0],
        ['Prinsip utama Built-in Quality dalam pengendalian mutu adalah:', ['Jangan menerima, membuat, atau mengirim defect', 'Sortir seluruh produk hanya di gudang akhir', 'Kurangi inspeksi saat shift malam', 'Andalkan perbaikan ulang'], 0],
    ];

    $postQuizIds = [];
    $postQuestionIds = [];
    foreach ($courseIds as $code => $courseId) {
        $creator = $courseCreators[$code];
        $quizInsert->execute([
            'course_id' => $courseId,
            'title' => 'Post-Test: ' . $courseTitles[$code],
            'description' => 'Evaluasi akhir pemahaman materi bacaan, video instruksional, dan dokumen SOP.',
            'created_by' => $creator,
            'updated_by' => $creator,
        ]);
        $postQuizId = (int) $pdo->lastInsertId();
        $postQuizIds[$code] = $postQuizId;
        $postQuestionIds[$code] = [];

        foreach ($pgQuestions as $idx => [$qText, $opts, $correct]) {
            $questionInsert->execute([
                'quiz_id' => $postQuizId,
                'question_type' => 'pg',
                'question_text' => $qText,
                'options' => json_encode($opts, JSON_THROW_ON_ERROR),
                'correct_option' => $correct,
                'answer_key' => null,
                'sort_order' => $idx + 1,
            ]);
            $postQuestionIds[$code][] = (int) $pdo->lastInsertId();
        }
        $questionInsert->execute([
            'quiz_id' => $postQuizId,
            'question_type' => 'essay',
            'question_text' => 'Jelaskan satu contoh penerapan standar atau langkah pencegahan dari course ini di area kerja Anda.',
            'options' => json_encode([], JSON_THROW_ON_ERROR),
            'correct_option' => 0,
            'answer_key' => 'Menyebutkan kondisi spesifik di area kerja, potensi risiko, serta langkah pengendalian terukur.',
            'sort_order' => count($pgQuestions) + 1,
        ]);
    }

    $attemptInsert = $pdo->prepare(
        'INSERT INTO course_quiz_attempts(quiz_id,student_id,score,correct_count,total_questions,answers,submitted_at)
         VALUES(:quiz_id,:student_id,:score,:correct_count,:total_questions,:answers,:submitted_at)'
    );
    $quizGradeUpdate = $pdo->prepare('UPDATE course_enrollments SET quiz_score=:score WHERE student_id=:student_id AND course_id=:course_id');

    foreach ($enrollments as [$npk, $code, $progress, $status, $sIdx, $cIdx]) {
        if ($status !== 'completed') continue;
        $qIds = $postQuestionIds[$code];
        $correctCount = 3 + (($sIdx + $cIdx) % 2);
        $answers = [];
        foreach ($qIds as $qIdx => $qId) {
            $answers[(string) $qId] = $qIdx < $correctCount ? 0 : 1;
        }
        $score = round(($correctCount / count($qIds)) * 100, 2);
        $attemptInsert->execute([
            'quiz_id' => $postQuizIds[$code],
            'student_id' => $studentIds[$npk],
            'score' => $score,
            'correct_count' => $correctCount,
            'total_questions' => count($qIds),
            'answers' => json_encode($answers, JSON_THROW_ON_ERROR),
            'submitted_at' => date('Y-m-d H:i:s', strtotime('-2 days')),
        ]);
        $quizGradeUpdate->execute([
            'score' => $score,
            'student_id' => $studentIds[$npk],
            'course_id' => $courseIds[$code],
        ]);
    }

    $actInsert = $pdo->prepare(
        'INSERT INTO activity_logs(student_id,activity_type,description,created_at)
         VALUES(:student_id,:type,:description,:created_at)'
    );
    foreach (array_slice($students, 0, 10) as $idx => [$npk, $fullname]) {
        $actInsert->execute([
            'student_id' => $studentIds[$npk],
            'type' => 'course_completed',
            'description' => "$fullname menyelesaikan modul Keselamatan Kerja Manufaktur & LOTO.",
            'created_at' => date('Y-m-d H:i:s', strtotime('-' . ($idx + 1) . ' days')),
        ]);
    }

    $pdo->commit();
    echo "Professional Student dataset seeded (MySQL): 20 Students, 20 Courses, Post-Tests, Enrollments, and Quiz Attempts.\n";
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}
