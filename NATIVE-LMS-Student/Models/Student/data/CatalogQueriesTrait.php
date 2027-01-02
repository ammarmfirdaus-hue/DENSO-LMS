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
        require_once dirname(__DIR__, 3) . '/includes/config/Database.php';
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
            require_once dirname(__DIR__, 3) . '/includes/services/DX_LMS_M_Student_Api.php';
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
                require_once dirname(__DIR__, 3) . '/includes/services/DX_LMS_M_Student_Api.php';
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
        $rows = [
            ['N-1', 'Final Assessment Tersedia', 'Final assessment untuk course ini telah dibuka. Segera kerjakan sebelum batas waktu.', '10 menit yang lalu', false, 'penting', 'assessment', 'hari_ini', 'Dasar-dasar K3 Produksi', 'Buka Assessment', '?route=/student/quiz'],
            ['N-2', 'Pengumuman Sistem', 'Akan ada pemeliharaan server pada pukul 22:00 WIB selama kurang lebih 2 jam. Harap simpan semua pekerjaan Anda.', '1 jam yang lalu', true, 'normal', 'system', 'hari_ini', 'Maintenance Server', '', ''],
            ['N-3', 'Komentar Baru di Forum', 'Budi Santoso membalas diskusi yang Anda ikuti.', '3 jam yang lalu', true, 'normal', 'forum', 'hari_ini', 'Forum: Prosedur Kesela...', 'Buka Forum', '?route=/student/forum'],
            ['N-4', 'Course Baru Ditugaskan', 'Anda ditugaskan untuk menyelesaikan course baru berdasarkan jabatan dan golongan Anda.', '5 jam yang lalu', false, 'penting', 'course', 'hari_ini', 'Advanced Lean Manufa...', 'Lihat Course', '?route=/student/course/detail&id=CRS002'],
            ['N-5', 'Sesi Baru Dibuka', 'Teacher Ahmad Hidayat baru saja membuka Sesi 2 untuk dipelajari.', '18 jam yang lalu', true, 'normal', 'course', 'minggu_lalu', 'Sesi 2: Bagian Pembelaj...', 'Pelajari Sesi', '?route=/student/learning&id=CRS001&session=SES002'],
            ['N-6', 'Hasil Kuis Keluar', 'Anda mendapatkan nilai 85. Kuis telah berhasil diselesaikan.', 'Kemarin, 14:20', true, 'normal', 'assessment', 'minggu_lalu', 'Kuis: Sesi 1', 'Lihat Hasil', '?route=/student/quiz/result'],
            ['N-7', 'Materi Video Tersedia', 'Materi video terbaru telah diunggah ke dalam sesi Anda.', 'Selasa, 09:00', true, 'normal', 'video', 'minggu_lalu', 'Materi: Safety Protocol ...', 'Tonton Video', '?route=/student/learning'],
            ['N-8', 'Reminder Aktivitas Belajar', 'Anda belum menyelesaikan Sesi 1. Jangan lupa untuk melanjutkannya agar tetap on track.', 'Senin, 08:30', true, 'penting', 'course', 'minggu_lalu', 'Dasar-dasar K3 Produksi', 'Lanjutkan Course', '?route=/student/learning'],
            ['N-9', 'Course Berhasil Diselesaikan', 'Selamat! Anda telah menyelesaikan seluruh sesi dan lulus assessment untuk course ini.', '12 Mei 2026', true, 'normal', 'course', 'bulan_lalu', 'Dasar-dasar Manajeme...', 'Lihat Riwayat', '?route=/student/riwayat'],
        ];
        return array_map(static fn (array $r): array => self::buildDemoNotif($r), $rows);
    }

    private static function buildDemoNotif(array $row): array
    {
        return [
            'id' => $row[0],
            'title' => $row[1],
            'message' => $row[2],
            'time' => $row[3],
            'is_read' => $row[4],
            'priority' => $row[5],
            'type' => $row[6],
            'time_group' => $row[7],
            'context' => $row[8],
            'action_label' => $row[9],
            'action_url' => $row[10],
        ];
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
