<?php

// Live/demo course catalog, notification, notice, forum thread, and summary stats queries.
/** @mixin DxLmsMStudentData */
trait StudentCatalogQueriesTrait
{
    // Aggregates active, completed, certificate, and average score stats for the current student session.
    private static function currentStudentStats(): ?array
    {
        $studentId = (int) ($_SESSION['student_id'] ?? 0);
        if ($studentId < 1) {
            return null;
        }
        require_once dirname(__DIR__, 3) . '/includes/Database.php';
        $statement = db()->prepare("SELECT
            SUM(CASE WHEN enrollment_status='active' THEN 1 ELSE 0 END) AS active_count,
            SUM(CASE WHEN enrollment_status='completed' THEN 1 ELSE 0 END) AS completed_count,
            AVG(CASE WHEN enrollment_status='completed' THEN COALESCE(quiz_score, score, 0) ELSE NULL END) AS avg_score,
            SUM(CASE WHEN enrollment_status='completed' THEN 1 ELSE 0 END) AS total_certificates
            FROM course_enrollments WHERE student_id=:student_id");
        $statement->execute(['student_id' => $studentId]);
        $row = $statement->fetch() ?: [];
        $active = (int) ($row['active_count'] ?? 0);
        $completed = (int) ($row['completed_count'] ?? 0);
        $avgScore = round((float) ($row['avg_score'] ?? 0));
        $certs = (int) ($row['total_certificates'] ?? $completed);

        return [
            'active_count' => $active,
            'completed_count' => $completed,
            'avg_score' => $avgScore,
            'total_certificates' => $certs,
            'active_courses' => $active,
            'completed_courses' => $completed,
            'certificates' => $certs,
        ];
    }

    // Returns courses from live MySQL for authenticated students, or deterministic demo courses otherwise.
    public static function getCourses(): array
    {
        static $requestCache = [];
        DxLmsMStudentData::initData();
        $studentId = (int) ($_SESSION['student_id'] ?? 0);
        if ($studentId <= 0) {
            return DxLmsMStudentData::$courses;
        }
        $canMemoize = PHP_SAPI === 'cli-server' && strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET')) === 'GET';
        if ($canMemoize && isset($requestCache[$studentId])) {
            return $requestCache[$studentId];
        }
        $result = [];
        try {
            require_once dirname(__DIR__, 3) . '/includes/StudentApi.php';
            $list = publishedStudentCourses($studentId);
            if ($canMemoize) {
                $requestCache[$studentId] = $list;
            }
            $result = $list;
        } catch (Throwable $error) {
            error_log('Live course lookup failed: ' . $error->getMessage());
        }
        return $result;
    }

    public static function getActiveCourses(): array
    {
        return array_values(array_filter(self::getCourses(), static fn ($c) => $c['status'] === 'sedang_dipelajari'));
    }

    public static function getCompletedCourses(): array
    {
        return array_values(array_filter(self::getCourses(), static fn ($c) => $c['status'] === 'selesai'));
    }

    // Fetches a single course by code from live MySQL (optionally recording opened_at) or demo cache.
    public static function getCourseById($id, bool $markOpened = false): ?array
    {
        DxLmsMStudentData::initData();
        $studentId = (int) ($_SESSION['student_id'] ?? 0);
        if ($studentId > 0) {
            try {
                require_once dirname(__DIR__, 3) . '/includes/StudentApi.php';
                return publishedStudentCourse((string) $id, $studentId, $markOpened);
            } catch (Throwable $error) {
                error_log('Live course lookup failed: ' . $error->getMessage());
                return null;
            }
        }
        $found = null;
        foreach (DxLmsMStudentData::$courses as $c) {
            if ($c['id'] === $id) {
                $found = $c;
                break;
            }
        }
        return $found;
    }

    public static function getNotices(): array
    {
        DxLmsMStudentData::initData();
        if (!empty($_SESSION['student_id'])) {
            return [];
        }
        return DxLmsMStudentData::$notices;
    }

    public static function getForumThreads(): array
    {
        DxLmsMStudentData::initData();
        if (!empty($_SESSION['student_id'])) {
            return [];
        }
        return DxLmsMStudentData::$forums;
    }

    public static function getNotifications(): array
    {
        if (!empty($_SESSION['student_id'])) {
            return [];
        }
        return [
            self::makeNotif('N-1', [
                'title' => 'Final Assessment Tersedia',
                'message' => 'Final assessment untuk course ini telah dibuka. Segera kerjakan sebelum batas waktu.',
                'time' => '10 menit yang lalu',
                'is_read' => false,
                'priority' => 'penting',
                'type' => 'assessment',
                'time_group' => 'hari_ini',
                'context' => 'Dasar-dasar K3 Produksi',
                'action_label' => 'Buka Assessment',
                'action_url' => '?route=/student/quiz',
            ]),
            self::makeNotif('N-2', [
                'title' => 'Pengumuman Sistem',
                'message' => 'Akan ada pemeliharaan server pada pukul 22:00 WIB selama kurang lebih 2 jam. Harap simpan semua pekerjaan Anda.',
                'time' => '1 jam yang lalu',
                'is_read' => true,
                'priority' => 'normal',
                'type' => 'system',
                'time_group' => 'hari_ini',
                'context' => 'Maintenance Server',
                'action_label' => '',
                'action_url' => '',
            ]),
            self::makeNotif('N-3', [
                'title' => 'Komentar Baru di Forum',
                'message' => 'Budi Santoso membalas diskusi yang Anda ikuti.',
                'time' => '3 jam yang lalu',
                'is_read' => true,
                'priority' => 'normal',
                'type' => 'forum',
                'time_group' => 'hari_ini',
                'context' => 'Forum: Prosedur Kesela...',
                'action_label' => 'Buka Forum',
                'action_url' => '?route=/student/forum',
            ]),
            self::makeNotif('N-4', [
                'title' => 'Course Baru Ditugaskan',
                'message' => 'Anda ditugaskan untuk menyelesaikan course baru berdasarkan jabatan dan golongan Anda.',
                'time' => '5 jam yang lalu',
                'is_read' => false,
                'priority' => 'penting',
                'type' => 'course',
                'time_group' => 'hari_ini',
                'context' => 'Advanced Lean Manufa...',
                'action_label' => 'Lihat Course',
                'action_url' => '?route=/student/course/detail&id=CRS002',
            ]),
            self::makeNotif('N-5', [
                'title' => 'Sesi Baru Dibuka',
                'message' => 'Teacher Ahmad Hidayat baru saja membuka Sesi 2 untuk dipelajari.',
                'time' => '18 jam yang lalu',
                'is_read' => true,
                'priority' => 'normal',
                'type' => 'course',
                'time_group' => 'minggu_lalu',
                'context' => 'Sesi 2: Bagian Pembelaj...',
                'action_label' => 'Pelajari Sesi',
                'action_url' => '?route=/student/learning&id=CRS001&session=SES002',
            ]),
            self::makeNotif('N-6', [
                'title' => 'Hasil Kuis Keluar',
                'message' => 'Anda mendapatkan nilai 85. Kuis telah berhasil diselesaikan.',
                'time' => 'Kemarin, 14:20',
                'is_read' => true,
                'priority' => 'normal',
                'type' => 'assessment',
                'time_group' => 'minggu_lalu',
                'context' => 'Kuis: Sesi 1',
                'action_label' => 'Lihat Hasil',
                'action_url' => '?route=/student/quiz/result',
            ]),
            self::makeNotif('N-7', [
                'title' => 'Materi Video Tersedia',
                'message' => 'Materi video terbaru telah diunggah ke dalam sesi Anda.',
                'time' => 'Selasa, 09:00',
                'is_read' => true,
                'priority' => 'normal',
                'type' => 'video',
                'time_group' => 'minggu_lalu',
                'context' => 'Materi: Safety Protocol ...',
                'action_label' => 'Tonton Video',
                'action_url' => '?route=/student/learning',
            ]),
            self::makeNotif('N-8', [
                'title' => 'Reminder Aktivitas Belajar',
                'message' => 'Anda belum menyelesaikan Sesi 1. Jangan lupa untuk melanjutkannya agar tetap on track.',
                'time' => 'Senin, 08:30',
                'is_read' => true,
                'priority' => 'penting',
                'type' => 'course',
                'time_group' => 'minggu_lalu',
                'context' => 'Dasar-dasar K3 Produksi',
                'action_label' => 'Lanjutkan Course',
                'action_url' => '?route=/student/learning',
            ]),
            self::makeNotif('N-9', [
                'title' => 'Course Berhasil Diselesaikan',
                'message' => 'Selamat! Anda telah menyelesaikan seluruh sesi dan lulus assessment untuk course ini.',
                'time' => '12 Mei 2026',
                'is_read' => true,
                'priority' => 'normal',
                'type' => 'course',
                'time_group' => 'bulan_lalu',
                'context' => 'Dasar-dasar Manajeme...',
                'action_label' => 'Lihat Riwayat',
                'action_url' => '?route=/student/riwayat',
            ]),
        ];
    }

    private static function makeNotif(string $id, array $payload): array
    {
        return array_merge(['id' => $id], $payload);
    }

    // Returns summary stats from live DB when signed in, falling back to computed demo stats.
    public static function getStats(): array
    {
        $databaseStats = self::currentStudentStats();
        if ($databaseStats !== null) {
            return [
                'active_count' => $databaseStats['active_count'],
                'completed_count' => $databaseStats['completed_count'],
                'avg_score' => $databaseStats['avg_score'],
                'total_certificates' => $databaseStats['total_certificates'],
                'active_courses' => $databaseStats['active_count'],
                'completed_courses' => $databaseStats['completed_count'],
                'certificates' => $databaseStats['total_certificates'],
                'unread_notifs' => 0,
            ];
        }
        $active = self::getActiveCourses();
        $completed = self::getCompletedCourses();
        $scores = array_filter(array_column($completed, 'quiz_score'), static fn ($s) => $s !== null);
        $avgScore = count($scores) > 0 ? array_sum($scores) / count($scores) : 0;
        $unreadNotifs = count(array_filter(self::getNotifications(), static fn ($n) => !$n['is_read']));
        $activeCount = count($active);
        $completedCount = count($completed);
        $roundedAvg = round($avgScore);

        return [
            'active_count' => $activeCount,
            'completed_count' => $completedCount,
            'avg_score' => $roundedAvg,
            'total_certificates' => $completedCount,
            'active_courses' => $activeCount,
            'completed_courses' => $completedCount,
            'certificates' => $completedCount,
            'unread_notifs' => $unreadNotifs,
        ];
    }
}
