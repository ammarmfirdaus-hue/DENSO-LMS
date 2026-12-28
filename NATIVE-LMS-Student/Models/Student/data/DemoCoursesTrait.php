<?php

// Deterministic demo course, session, material, assessment, forum, and notification generator for offline fallback.
/** @mixin DxLmsMStudentData */
trait StudentDemoCoursesTrait
{
    /** @internal Initializes in-memory demo datasets once per request. */
    public static function initData(): void
    {
        if (DxLmsMStudentData::$courses !== null) {
            return;
        }

        DxLmsMStudentData::$courses = [];
        DxLmsMStudentData::$forums = [];
        DxLmsMStudentData::$notifications = [];
        DxLmsMStudentData::$notices = [
            [
                'title' => 'Pemeliharaan Sistem Terjadwal pada Akhir Pekan',
                'date' => date('Y-m-d', strtotime('-1 days')),
                'is_new' => true,
            ],
            [
                'title' => 'Pembaruan Kebijakan K3 Global',
                'date' => date('Y-m-d', strtotime('-3 days')),
                'is_new' => false,
            ],
        ];

        foreach (self::demoCourseSpecs() as $spec) {
            self::generateCourse(...$spec);
        }
    }

    private static function demoDateTimeAgo(string $offset): string
    {
        return date(DxLmsMStudentData::DEMO_DATE_FORMAT, strtotime($offset));
    }

    private static function demoDaysAgo(int $min, int $max): string
    {
        return self::demoDateTimeAgo('-' . random_int($min, $max) . DxLmsMStudentData::DEMO_UNIT_DAYS);
    }

    private static function demoCourseSpecs(): array
    {
        return [
            ['CRS-TPM-001', 'Total Productive Maintenance (TPM) Basics', 'Modul komprehensif mengenai dasar penerapan TPM di area produksi. Course ini akan memandu Anda untuk memahami 8 pilar TPM, meminimalisasi downtime, mengurangi defect, dan pada akhirnya meningkatkan Overall Equipment Effectiveness (OEE). Target Role: Operator & Leader.', 'Wajib', ['Engineering', 'Maintenance', 'Core'], 'selesai', 100],
            ['CRS-K3-002', 'Dasar-dasar K3 Produksi & Penanganan Darurat', 'Pelatihan esensial yang mencakup standar keselamatan, kesehatan kerja, dan lingkungan (K3L) di area shopfloor. Mempelajari prosedur lockout/tagout (LOTO), penggunaan APD, dan evakuasi. Target Role: Seluruh Karyawan (All Levels).', 'Wajib', ['Safety', 'Compliance'], 'selesai', 100],
            ['CRS-5S-003', 'Penerapan Budaya 5S Tingkat Lanjut', 'Tidak sekadar teori, course ini membahas studi kasus nyata implementasi Seiri, Seiton, Seiso, Seiketsu, Shitsuke di lingkungan manufaktur. Bagaimana membangun kebiasaan dan kedisiplinan tingkat tinggi. Target Role: Staff & Leader.', 'Pilihan', ['Quality', 'Culture'], 'selesai', 100],
            ['CRS-AUT-004', 'Pengenalan PLC & Otomasi Industri Terapan', 'Membahas arsitektur Programmable Logic Controller (PLC) dan penerapannya pada mesin otomasi lini produksi modern. Di akhir sesi terdapat studi kasus programming logika dasar ladder diagram. Target Role: Engineering Staff & Technician.', 'Wajib', ['Engineering', 'Automation'], 'sedang_dipelajari', 45],
            ['CRS-LNM-005', 'Konsep Lean Manufacturing & Continuous Kaizen', 'Strategi mendalam untuk meningkatkan produktivitas dengan mengeliminasi 7 bentuk pemborosan (Muda). Memberikan kerangka kerja untuk menginisiasi project Kaizen pertama Anda di divisi. Target Role: Leader & Supervisor.', 'Wajib', ['Productivity', 'Management'], 'sedang_dipelajari', 80],
            ['CRS-QCC-006', 'Metodologi Quality Control Circle (QCC)', 'Panduan praktis menyelesaikan masalah kualitas di line menggunakan siklus PDCA (Plan-Do-Check-Action) dan penggunaan efektif 7 QC Tools. Target Role: Operator Gol. 2 & Leader.', 'Pilihan', ['Quality', 'Problem Solving'], 'sedang_dipelajari', 15],
            ['CRS-COM-007', 'Effective Business Communication & Negotiation', 'Pelatihan intensif teknik komunikasi profesional, negosiasi antar-departemen, tata cara email perusahaan (email etiquette), serta keterampilan menyajikan presentasi yang persuasif. Target Role: Staff, Leader, & Supervisor.', 'Pilihan', ['Soft Skill', 'HR'], 'sedang_dipelajari', 60],
            ['CRS-LDR-008', 'Shopfloor Leadership Skills: The Frontline Manager', 'Program pengembangan kepemimpinan bagi supervisor dan leader di area produksi. Membahas penanganan konflik, pembagian tugas (delegation), dan motivasi tim. Target Role: Leader & Supervisor.', 'Pilihan', ['Leadership', 'Management'], 'belum_dimulai', 0],
            ['CRS-ISO-009', 'Awareness ISO 9001:2015 Quality Management', 'Pemahaman fundamental terkait klausul-klausul dalam Sistem Manajemen Mutu ISO 9001:2015. Persiapan perusahaan menghadapi audit eksternal. Target Role: All Staff & Management.', 'Wajib', ['Compliance', 'Quality'], 'belum_dimulai', 0],
            ['CRS-ENV-010', 'Environmental Awareness ISO 14001', 'Standar Sistem Manajemen Lingkungan untuk mewujudkan operasional perusahaan yang ramah lingkungan dan berkelanjutan (sustainable). Target Role: All Employees.', 'Wajib', ['Compliance', 'Safety'], 'belum_dimulai', 0],
            ['CRS-SPC-011', 'Statistical Process Control (SPC) Dasar', 'Memahami teknik statistik untuk memonitor dan mengontrol proses agar sesuai standar. Belajar membaca control chart dan menghitung kapabilitas proses (Cp, Cpk).', 'Wajib', ['Quality', 'Engineering'], 'selesai', 100],
            ['CRS-SMED-012', 'Single Minute Exchange of Die (SMED)', 'Teknik mengurangi waktu setup dan changeover mesin untuk meningkatkan fleksibilitas produksi tanpa mengorbankan kualitas.', 'Pilihan', ['Productivity', 'Maintenance'], 'sedang_dipelajari', 35],
            ['CRS-PKB-013', 'Pencegahan Kebakaran di Area Produksi', 'Pelatihan esensial penanganan bahan mudah terbakar, penggunaan APAR, dan rute evakuasi. Simulasi pemadaman api secara virtual.', 'Wajib', ['Safety', 'Compliance'], 'sedang_dipelajari', 90],
            ['CRS-EHS-014', 'Environmental, Health, and Safety (EHS) Awareness', 'Sistem terintegrasi mengenai kesehatan kerja dan kepedulian lingkungan. Pemahaman dasar pengelolaan limbah B3 di pabrik.', 'Wajib', ['Safety', 'Compliance'], 'belum_dimulai', 0],
            ['CRS-DMAIC-015', 'Metodologi Six Sigma DMAIC', 'Define, Measure, Analyze, Improve, Control. Metodologi terstruktur untuk mengurangi cacat produk hingga titik paling minim.', 'Pilihan', ['Quality', 'Problem Solving'], 'sedang_dipelajari', 50],
            ['CRS-PKA-016', 'Pelatihan Keterampilan Assembling', 'Standar prosedur assembling komponen otomotif. Fokus pada ergonomi kerja, kecepatan, dan menghindari kesalahan perakitan (poka-yoke).', 'Wajib', ['Core', 'Productivity'], 'selesai', 100],
            ['CRS-TQM-017', 'Total Quality Management (TQM)', 'Membangun komitmen perusahaan secara keseluruhan untuk secara berkesinambungan memperbaiki kualitas proses dan produk demi kepuasan pelanggan.', 'Wajib', ['Management', 'Quality'], 'sedang_dipelajari', 75],
            ['CRS-SCM-018', 'Supply Chain Management Basic', 'Aliran material dari supplier hingga barang jadi ke customer. Memahami Just-In-Time (JIT) dan pengaturan Kanban system.', 'Pilihan', ['Management', 'Productivity'], 'belum_dimulai', 0],
            ['CRS-IoT-019', 'Industrial IoT & Industry 4.0', 'Pengenalan sensor cerdas dan analisis data langsung di line produksi (Real-time monitoring).', 'Pilihan', ['Automation', 'Engineering'], 'sedang_dipelajari', 25],
            ['CRS-GMP-020', 'Good Manufacturing Practices (GMP)', 'Standar praktik manufaktur yang baik untuk mencegah kontaminasi dan mempertahankan kualitas produk.', 'Wajib', ['Quality', 'Compliance'], 'sedang_dipelajari', 10],
        ];
    }

    private static function generateCourse($id, $title, $description, $category, $filters, $status, $progress)
    {
        $courseIcons = [
            'CRS-TPM-001' => 'build', 'CRS-K3-002' => 'health_and_safety', 'CRS-5S-003' => 'cleaning_services',
            'CRS-AUT-004' => 'precision_manufacturing', 'CRS-LNM-005' => 'trending_up', 'CRS-QCC-006' => 'verified',
            'CRS-COM-007' => 'forum', 'CRS-LDR-008' => 'groups', 'CRS-ISO-009' => 'gavel', 'CRS-ENV-010' => 'eco',
            'CRS-SPC-011' => 'bar_chart', 'CRS-SMED-012' => 'timer', 'CRS-PKB-013' => 'local_fire_department',
            'CRS-EHS-014' => 'health_and_safety', 'CRS-DMAIC-015' => 'timeline', 'CRS-PKA-016' => 'precision_manufacturing',
            'CRS-TQM-017' => 'verified', 'CRS-SCM-018' => 'inventory', 'CRS-IoT-019' => 'router', 'CRS-GMP-020' => 'factory',
        ];

        $thumbnailIcon = $courseIcons[$id] ?? 'school';
        $sessions = self::generateSessions($id, $status, $progress);
        $isCompleted = $status === 'selesai';
        if ($isCompleted) {
            $quizScore = random_int(75, 100);
        } else {
            $quizScore = $progress > 80 ? random_int(60, 90) : null;
        }

        $course = [
            'id' => $id,
            'title' => $title,
            'description' => $description,
            'thumbnail' => null,
            'thumbnail_icon' => $thumbnailIcon,
            'category' => $category,
            'filters' => $filters,
            'modules_count' => count($sessions),
            'status' => $status,
            'progress' => $progress,
            'last_accessed' => self::demoDateTimeAgo('-' . random_int(1, 48) . ' hours'),
            'sessions' => $sessions,
        ];

        if ($isCompleted) {
            $course['completion_date'] = self::demoDaysAgo(1, 30);
            $course['quiz_score'] = $quizScore;
            $course['attendance'] = 100;
            $quizData = self::generateFinalAssessment(true, $quizScore);
            $quizData['type'] = 'quiz';
            $course['quiz'] = $quizData;
            $faData = self::generateFinalAssessment(true, $quizScore);
            $faData['nilai'] = $quizScore;
            $course['final_assessment'] = $faData;
        } elseif ($progress > 0) {
            $quizData = self::generateFinalAssessment(false);
            $quizData['type'] = 'quiz';
            $course['quiz'] = $quizData;
            $faData = self::generateFinalAssessment(false);
            $faData['nilai'] = null;
            $course['final_assessment'] = $faData;
        } else {
            $quizData = self::generateFinalAssessment(false, null, true);
            $quizData['type'] = 'quiz';
            $course['quiz'] = $quizData;
            $faData = self::generateFinalAssessment(false, null, true);
            $faData['nilai'] = null;
            $course['final_assessment'] = $faData;
        }

        $course['forums'] = self::generateForumData($id, $title, $sessions, $progress > 0);
        DxLmsMStudentData::$courses[] = $course;
        self::generateNotificationsForCourse($id, $title, $status);
    }

    private static function generateSessions($courseId, $courseStatus, $progress)
    {
        $sessionsCount = random_int(2, 4);
        $sessions = [];
        $completedSessions = floor(($progress / 100) * $sessionsCount);

        for ($i = 1; $i <= $sessionsCount; $i++) {
            $sessStatus = 'belum_dimulai';
            if ($i <= $completedSessions || $courseStatus === 'selesai') {
                $sessStatus = 'selesai';
            } elseif ($i == $completedSessions + 1 && $progress > 0) {
                $sessStatus = 'sedang_dipelajari';
            }

            $sessions[] = [
                'id' => $courseId . '-S' . $i,
                'title' => 'Sesi ' . $i . ': ' . ['Pengantar', 'Konsep Inti', 'Implementasi', 'Evaluasi'][$i - 1],
                'status' => $sessStatus,
                'materials' => self::generateMaterials($courseId . '-S' . $i, $sessStatus),
            ];
        }

        return $sessions;
    }

    private static function generateMaterials($sessionId, $sessStatus)
    {
        $materialCount = 4;
        $materials = [];
        $patterns = ['text_heavy', 'video_interactive', 'pdf_reference', 'office_presentation', 'mixed_media'];
        $titles = ['Dasar Teori', 'Studi Kasus', 'Panduan Praktis', 'Regulasi', 'Review'];

        for ($i = 1; $i <= $materialCount; $i++) {
            $pattern = $patterns[($i - 1) % count($patterns)];
            $typeMap = ['video_interactive' => 'video', 'pdf_reference' => 'pdf', 'office_presentation' => 'office'];
            $type = $typeMap[$pattern] ?? 'text';

            $matStatus = 'belum_dimulai';
            if ($sessStatus === 'selesai' || ($sessStatus === 'sedang_dipelajari' && $i == 1)) {
                $matStatus = 'selesai';
            } elseif ($sessStatus === 'sedang_dipelajari' && $i == 2) {
                $matStatus = 'sedang_dipelajari';
            }

            $materials[] = [
                'id' => $sessionId . '-M' . $i,
                'title' => 'Materi ' . $i . ': ' . $titles[$i - 1],
                'type' => $type,
                'status' => $matStatus,
                'duration' => random_int(10, 45) . ($type === 'pdf' || $type === 'office' ? ' halaman' : ' min'),
                'content_blocks' => self::sampleContentBlocks($pattern),
            ];
        }

        return $materials;
    }

    private static function sampleContentBlocks(string $pattern): array
    {
        return match ($pattern) {
            'text_heavy' => [
                ['type' => 'heading', 'content' => 'Pengenalan Konsep Esensial'],
                ['type' => 'text', 'content' => 'Dalam lingkungan kerja manufaktur yang dinamis, pemahaman komprehensif terkait prosedur kerja '
                    . 'tidak hanya meningkatkan efisiensi, tetapi juga menjamin keselamatan seluruh elemen perusahaan.'],
                ['type' => 'subheading', 'content' => 'Poin-poin Penting'],
                ['type' => 'checklist', 'items' => ['Identifikasi potensi bahaya', 'Gunakan APD yang sesuai', 'Patuhi instruksi kerja (IK)', 'Lakukan pelaporan jika ada anomali']],
                ['type' => 'info', 'content' => 'Prosedur ini berlaku untuk seluruh area shopfloor tanpa terkecuali.'],
                ['type' => 'image', 'url' => 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=800&auto=format&fit=crop', 'caption' => 'Ilustrasi proses manufaktur dan penerapan standar'],
                ['type' => 'quote', 'content' => 'Safety First, Quality Always. Tidak ada kompromi untuk standar.'],
            ],
            'video_interactive' => [
                ['type' => 'heading', 'content' => 'Video Panduan Pelaksanaan'],
                ['type' => 'video_embed', 'url' => 'https://www.youtube.com/embed/dQw4w9WgXcQ'],
                ['type' => 'warning', 'content' => 'Pastikan Anda menonton video ini hingga selesai. Sistem akan mencatat durasi tontonan Anda.'],
                ['type' => 'text', 'content' => 'Video di atas mendemonstrasikan langkah demi langkah pelaksanaan inspeksi harian. Anda wajib mempraktekkannya di area kerja masing-masing.'],
                ['type' => 'divider', 'content' => ''],
                ['type' => 'external_link', 'url' => 'https://example.com/panduan-lengkap', 'title' => 'Baca Panduan Lengkap di Portal Internal'],
            ],
            'pdf_reference' => [
                ['type' => 'heading', 'content' => 'Buku Panduan & Regulasi'],
                ['type' => 'text', 'content' => 'Silakan baca modul PDF terlampir. Modul ini merupakan referensi utama untuk regulasi yang berlaku secara global.'],
                ['type' => 'file_attachment', 'filename' => 'Standard_Operating_Procedure_V2.pdf', 'size' => '4.2 MB'],
                ['type' => 'subheading', 'content' => 'Ringkasan Eksekutif'],
                ['type' => 'text', 'content' => '<table class="w-full text-sm text-left"><tr class="border-b">'
                    . '<th class="py-2">Bab</th><th class="py-2">Fokus Utama</th></tr>'
                    . '<tr class="border-b"><td class="py-2">Bab 1</td><td class="py-2">Kebijakan Umum</td></tr>'
                    . '<tr><td class="py-2">Bab 2</td><td class="py-2">Instruksi Spesifik</td></tr></table>'],
                ['type' => 'checklist', 'items' => ['Wajib dibaca sebelum turun ke lapangan', 'Cetak jika diperlukan', 'Diskusikan dengan Leader jika ada kendala']],
            ],
            'office_presentation' => [
                ['type' => 'heading', 'content' => 'Materi Presentasi Kelas'],
                ['type' => 'text', 'content' => 'Unduh presentasi berikut untuk dipelajari secara offline. File ini mencakup seluruh slide yang digunakan saat training offline.'],
                ['type' => 'file_attachment', 'filename' => 'Training_Deck_Management.pptx', 'size' => '8.5 MB'],
                ['type' => 'info', 'content' => 'File presentasi bersifat rahasia perusahaan (Confidential). Dilarang menyebarkan ke pihak eksternal.'],
            ],
            default => [
                ['type' => 'heading', 'content' => 'Studi Kasus & Analisis'],
                ['type' => 'image', 'url' => 'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?w=800&auto=format&fit=crop', 'caption' => 'Diagram Analisis Masalah'],
                ['type' => 'text', 'content' => 'Berdasarkan diagram di atas, kita dapat menyimpulkan bahwa faktor terbesar dari downtime mesin adalah kurangnya preventive maintenance rutin.'],
                ['type' => 'video_embed', 'url' => 'https://www.youtube.com/embed/ScMzIvxBSi4'],
                ['type' => 'warning', 'content' => 'Perhatikan bagaimana teknisi pada video menangani anomali mesin tanpa mematikan sistem utama.'],
                ['type' => 'file_attachment', 'filename' => 'Form_Laporan_Anomali.xlsx', 'size' => '120 KB'],
            ],
        };
    }

    private static function generateFinalAssessment($isDone, $finalScore = null, $isLocked = false)
    {
        $questionPool = range(1, 20);
        shuffle($questionPool);
        $questions = array_slice($questionPool, 0, 10);

        if ($isLocked) {
            return ['status' => 'terkunci', 'type' => 'final_assessment', 'questions' => $questions];
        }
        if (!$isDone) {
            return ['status' => 'tersedia', 'type' => 'final_assessment', 'questions' => $questions, 'time_limit' => 60];
        }

        $userAnswers = [];
        foreach ($questions as $qId) {
            $userAnswers[$qId] = 'Jawaban dummy untuk riwayat';
        }
        $reviewStatuses = ['under_review', 'reviewed', 'published'];
        return [
            'status' => 'selesai',
            'type' => 'final_assessment',
            'score' => $finalScore,
            'questions' => $questions,
            'time_limit' => 60,
            'passed' => $finalScore >= 70,
            'completion_date' => self::demoDaysAgo(1, 20),
            'feedback' => 'Hasil sangat memuaskan, terus pertahankan performa Anda. Pastikan untuk selalu menerapkan prinsip yang telah diajarkan di area kerja.',
            'history' => [[
                'attempt' => 1,
                'date' => self::demoDaysAgo(1, 20),
                'score' => $finalScore,
                'user_answers' => $userAnswers,
                'review_status' => $reviewStatuses[random_int(0, count($reviewStatuses) - 1)],
            ]],
        ];
    }

    private static function generateForumData($courseId, $courseTitle, $sessions, $hasProgress)
    {
        $topicIdeas = [
            'Pertanyaan terkait detail parameter setting mesin pada modul ini',
            'Sharing pengalaman Kaizen di divisi Assembling',
            'Apakah form inspeksi harian wajib diisi manual jika sistem error?',
            'Kendala penerapan 5S di area gudang bahan baku',
            'Mohon contoh riil defect rate pada bulan lalu',
            'Diskusi: Mengapa OEE sering drop di shift malam?',
            'Mohon arahan terkait standar APD terbaru',
            'Bagaimana cara perhitungan Control Chart jika datanya outlier?',
            'Ada yang punya form checklist LOTO versi excel terbaru?',
            'Batas toleransi downtime mesin per shift idealnya berapa?',
            'Saran penerapan Poka-Yoke di perakitan part B-34',
            'Menanggapi video materi sesi 2, apakah prakteknya mudah?',
            'Tips menghafal 8 pilar TPM bagi operator baru',
            'Bagaimana mengatasi resistensi tim saat implementasi 5S?',
            'Sharing: Penggunaan IoT sensor suhu pada mesin injection',
        ];
        $forums = ['materi' => [], 'quiz' => ['threads' => [], 'has_created_thread' => false], 'final_assessment' => ['threads' => [], 'has_created_thread' => false]];
        if (!$hasProgress) {
            foreach ($sessions as $session) {
                $forums['materi'][$session['id']] = ['threads' => [], 'has_created_thread' => false];
            }
            return $forums;
        }

        $createThreads = function ($prefix) use ($courseId, $courseTitle, $topicIdeas) {
            $threads = [];
            $authors = ['Budi Santoso', 'Siti Aminah', 'Rudi Hermawan', 'Dewi Lestari', 'Agus Supriyadi', 'Eko Prasetyo', 'Nurul Huda', 'Iwan Fals', 'Rina Nose', 'Joko Widodo'];
            $roles = ['Teacher', 'Student', 'Student', 'Student', 'Admin'];
            $threadCount = random_int(2, 5);
            for ($i = 0; $i < $threadCount; $i++) {
                $thread = [
                    'id' => 'FRM-' . $courseId . '-' . $prefix . '-' . $i,
                    'course_id' => $courseId,
                    'course_title' => $courseTitle,
                    'title' => $topicIdeas[random_int(0, count($topicIdeas) - 1)],
                    'author' => $authors[random_int(0, 9)],
                    'role' => $roles[random_int(0, 4)],
                    'replies_count' => random_int(5, 45),
                    'last_reply_time' => date('Y-m-d H:i', strtotime('-' . random_int(1, 72) . ' hours')),
                    'is_unread' => random_int(0, 1) === 1,
                ];
                $threads[] = $thread;
                DxLmsMStudentData::$forums[] = $thread;
            }
            return $threads;
        };

        foreach ($sessions as $session) {
            $forums['materi'][$session['id']] = ['has_created_thread' => random_int(0, 1) === 1, 'threads' => $createThreads('S' . $session['id'])];
        }
        $forums['quiz'] = ['has_created_thread' => random_int(0, 1) === 1, 'threads' => $createThreads('QZ')];
        $forums['final_assessment'] = ['has_created_thread' => random_int(0, 1) === 1, 'threads' => $createThreads('FA')];
        return $forums;
    }

    private static function generateNotificationsForCourse($courseId, $courseTitle, $status)
    {
        if ($status === 'selesai') {
            DxLmsMStudentData::$notifications[] = [
                'id' => 'NOTIF-' . $courseId . '-1',
                'title' => 'Course Selesai & Sertifikat Tersedia!',
                'message' => 'Selamat, Anda telah menuntaskan course <span class="font-label-md text-label-md">"' . $courseTitle . '"</span>. Sertifikat kelulusan kini sudah bisa diunduh di halaman riwayat.',
                'time' => self::demoDaysAgo(1, 5),
                'is_read' => true, 'priority' => 'normal', 'action_url' => '?route=/student/riwayat/detail&id=' . $courseId,
                'type' => 'course', 'time_group' => 'minggu_lalu',
            ];
            if (random_int(0, 1) === 1) {
                DxLmsMStudentData::$notifications[] = [
                    'id' => 'NOTIF-' . $courseId . '-2',
                    'title' => 'Penilaian Essay Selesai',
                    'message' => 'Instruktur telah memberikan nilai untuk jawaban essay Anda pada course <span class="font-label-md text-label-md">"' . $courseTitle . '"</span>.',
                    'time' => self::demoDaysAgo(6, 10),
                    'is_read' => true, 'priority' => 'penting', 'action_url' => '?route=/student/riwayat/detail&id=' . $courseId,
                    'type' => 'quiz', 'time_group' => 'minggu_lalu',
                ];
            }
        } elseif ($status === 'sedang_dipelajari') {
            DxLmsMStudentData::$notifications[] = [
                'id' => 'NOTIF-' . $courseId . '-3',
                'title' => 'Materi Baru Tersedia',
                'message' => 'Instruktur baru saja mengunggah PDF dan Video simulasi terbaru untuk course <span class="font-label-md text-label-md">"' . $courseTitle . '"</span>.',
                'time' => '10 menit yang lalu', 'is_read' => false, 'priority' => 'normal',
                'action_url' => '?route=/student/course/detail&id=' . $courseId, 'type' => 'materi', 'time_group' => 'hari_ini',
            ];
            if (random_int(0, 1) === 1) {
                DxLmsMStudentData::$notifications[] = [
                    'id' => 'NOTIF-' . $courseId . '-4',
                    'title' => 'Balasan Forum Baru',
                    'message' => 'Ada balasan baru pada diskusi yang Anda ikuti di course <span class="font-label-md text-label-md">"' . $courseTitle . '"</span>.',
                    'time' => '1 jam yang lalu', 'is_read' => false, 'priority' => 'normal',
                    'action_url' => '?route=/student/forum', 'type' => 'materi', 'time_group' => 'hari_ini',
                ];
            }
        }
    }
}
