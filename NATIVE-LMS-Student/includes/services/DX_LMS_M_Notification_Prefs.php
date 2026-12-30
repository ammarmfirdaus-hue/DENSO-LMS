<?php

// MySQL-backed notification category preferences shared by Settings and global header polling.

if (!function_exists('dlsDefaultNotificationPrefs')) {
    function dlsDefaultNotificationPrefs(): array
    {
        return [
            'notif_course' => true,
            'notif_remind' => true,
            'notif_quiz'   => true,
            'notif_system' => true,
            'notif_forum'  => false,
        ];
    }
}

if (!function_exists('dlsEnsureNotificationPrefsTable')) {
    // Ensures student_notification_preferences exists once per request lifecycle.
    function dlsEnsureNotificationPrefsTable(PDO $pdo): void
    {
        static $ensured = false;
        if ($ensured) {
            return;
        }
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS student_notification_preferences (
                student_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
                notif_course TINYINT(1) NOT NULL DEFAULT 1,
                notif_remind TINYINT(1) NOT NULL DEFAULT 1,
                notif_quiz TINYINT(1) NOT NULL DEFAULT 1,
                notif_system TINYINT(1) NOT NULL DEFAULT 1,
                notif_forum TINYINT(1) NOT NULL DEFAULT 0,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                CONSTRAINT fk_notif_prefs_student FOREIGN KEY (student_id) REFERENCES student_accounts(student_id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
        );
        $ensured = true;
    }
}

if (!function_exists('dlsGetNotificationPrefs')) {
    // Loads saved preference flags for a student with a 5-minute session cache (skipping DDL on hot reads).
    function dlsGetNotificationPrefs(int $studentId): array
    {
        $prefs = dlsDefaultNotificationPrefs();
        if ($studentId <= 0) {
            return $prefs;
        }
        $useSessionCache = PHP_SAPI !== 'cli' && session_status() === PHP_SESSION_ACTIVE;
        $cached = $useSessionCache ? ($_SESSION['dls_notif_prefs'] ?? null) : null;
        $cacheValid = is_array($cached)
            && (int) ($cached['student_id'] ?? 0) === $studentId
            && (int) ($cached['expires_at'] ?? 0) > time()
            && is_array($cached['data'] ?? null);
        if ($cacheValid) {
            return $cached['data'];
        }
        try {
            if (!function_exists('db')) {
                require_once APP_ROOT . '/includes/config/Database.php';
            }
            $pdo = db();
            $stmt = $pdo->prepare(
                'SELECT notif_course, notif_remind, notif_quiz, notif_system, notif_forum
                 FROM student_notification_preferences
                 WHERE student_id = :sid
                 LIMIT 1'
            );
            $stmt->execute(['sid' => $studentId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($row) {
                $prefs = [
                    'notif_course' => (int) $row['notif_course'] === 1,
                    'notif_remind' => (int) $row['notif_remind'] === 1,
                    'notif_quiz'   => (int) $row['notif_quiz'] === 1,
                    'notif_system' => (int) $row['notif_system'] === 1,
                    'notif_forum'  => (int) $row['notif_forum'] === 1,
                ];
            }
            if ($useSessionCache) {
                $_SESSION['dls_notif_prefs'] = [
                    'student_id' => $studentId,
                    'expires_at' => time() + 300,
                    'data'       => $prefs,
                ];
            }
        } catch (Throwable) {
            // Fall back to default preferences when the prefs table is temporarily unavailable.
        }
        return $prefs;
    }
}

if (!function_exists('dlsSaveNotificationPrefs')) {
    // Merges and upserts allowlisted notification preference flags into MySQL.
    function dlsSaveNotificationPrefs(int $studentId, array $input): array
    {
        $current = dlsGetNotificationPrefs($studentId);
        $allowed = array_keys(dlsDefaultNotificationPrefs());
        foreach ($allowed as $key) {
            if (array_key_exists($key, $input)) {
                $val = $input[$key];
                $current[$key] = is_bool($val)
                    ? $val
                    : in_array(strtolower(trim((string) $val)), ['1', 'true', 'yes', 'on'], true);
            }
        }
        if ($studentId <= 0) {
            return $current;
        }
        if (!function_exists('db')) {
            require_once APP_ROOT . '/includes/config/Database.php';
        }
        $pdo = db();
        dlsEnsureNotificationPrefsTable($pdo);
        $stmt = $pdo->prepare(
            'INSERT INTO student_notification_preferences
                (student_id, notif_course, notif_remind, notif_quiz, notif_system, notif_forum)
             VALUES
                (:sid, :notif_course, :notif_remind, :notif_quiz, :notif_system, :notif_forum)
             ON DUPLICATE KEY UPDATE
                notif_course = VALUES(notif_course),
                notif_remind = VALUES(notif_remind),
                notif_quiz = VALUES(notif_quiz),
                notif_system = VALUES(notif_system),
                notif_forum = VALUES(notif_forum)'
        );
        $stmt->execute([
            'sid'          => $studentId,
            'notif_course' => $current['notif_course'] ? 1 : 0,
            'notif_remind' => $current['notif_remind'] ? 1 : 0,
            'notif_quiz'   => $current['notif_quiz'] ? 1 : 0,
            'notif_system' => $current['notif_system'] ? 1 : 0,
            'notif_forum'  => $current['notif_forum'] ? 1 : 0,
        ]);
        if (PHP_SAPI !== 'cli' && session_status() === PHP_SESSION_ACTIVE) {
            $_SESSION['dls_notif_prefs'] = [
                'student_id' => $studentId,
                'expires_at' => time() + 300,
                'data'       => $current,
            ];
        }
        return $current;
    }
}
