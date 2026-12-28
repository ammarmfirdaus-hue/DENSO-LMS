<?php

declare(strict_types=1);

/**
 * In-memory SQLite PDO shim translating MySQL functions, FOR UPDATE locks, and upsert clauses for offline PHP tests.
 */
final class TestSqlShimPdo extends PDO
{
    private const ON_DUPLICATE_KEY_PATTERN = '/\bON\s+DUPLICATE\s+KEY\s+UPDATE\b/i';

    public function __construct()
    {
        parent::__construct('sqlite::memory:', null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $this->registerMysqlFunctions();
        $this->bootstrapSchema();
        $this->seedFixtures();
    }

    // Registers SQLite user-defined functions emulating MySQL helpers used in Student queries.
    private function registerMysqlFunctions(): void
    {
        $this->sqliteCreateFunction('UTC_TIMESTAMP', static fn (): string => gmdate('Y-m-d H:i:s'), 0);
        $this->sqliteCreateFunction('NOW', static fn (): string => date('Y-m-d H:i:s'), 0);
        $this->sqliteCreateFunction('IF', static fn (mixed $c, mixed $a, mixed $b): mixed => $c ? $a : $b, 3);
        $this->sqliteCreateFunction('GREATEST', static fn (...$args): mixed => max($args), -1);
        $this->sqliteCreateFunction('LEAST', static fn (...$args): mixed => min($args), -1);
        $this->sqliteCreateFunction('CONCAT', static fn (...$args): string => implode('', array_map('strval', $args)), -1);
        $this->sqliteCreateFunction('UNIX_TIMESTAMP', static fn (?string $d = null): int => $d ? (int) strtotime($d . ' UTC') : time(), -1);
        $this->sqliteCreateFunction('FIELD', static function (mixed $needle, mixed ...$haystack): int {
            foreach ($haystack as $i => $val) {
                if ((string) $val === (string) $needle) {
                    return $i + 1;
                }
            }
            return 0;
        }, -1);
        $this->sqliteCreateFunction('TIMESTAMPDIFF', static function (string $unit, string $a, string $b): int {
            $diff = strtotime($b) - strtotime($a);
            return strtoupper($unit) === 'MINUTE' ? (int) floor($diff / 60) : (int) $diff;
        }, 3);
    }

    // Translates MySQL CREATE/INSERT/locking syntax variants into valid SQLite statements.
    private static function translateSql(string $sql): string
    {
        $out = preg_replace('/\bENGINE\s*=\s*\w+/i', '', $sql) ?? $sql;
        $out = preg_replace('/\bDEFAULT\s+CHARSET\s*=\s*\w+/i', '', $out) ?? $out;
        $out = preg_replace('/\bCOLLATE\s*=\s*\w+/i', '', $out) ?? $out;
        $out = preg_replace('/\bON\s+UPDATE\s+CURRENT_TIMESTAMP\b/i', '', $out) ?? $out;
        $out = preg_replace('/\bINT(\(\d+\))?\s+NOT\s+NULL\s+AUTO_INCREMENT\s+PRIMARY\s+KEY\b/i', 'INTEGER PRIMARY KEY AUTOINCREMENT', $out) ?? $out;
        $out = preg_replace('/\bBIGINT\s+UNSIGNED\s+NOT\s+NULL\s+AUTO_INCREMENT\s+PRIMARY\s+KEY\b/i', 'INTEGER PRIMARY KEY AUTOINCREMENT', $out) ?? $out;
        $out = preg_replace('/\bFOR\s+UPDATE\b/i', '', $out) ?? $out;
        $out = preg_replace('/DATE_ADD\s*\(\s*UTC_TIMESTAMP\(\)\s*,\s*INTERVAL\s+(\?\s*|:\w+|\d+)\s+MINUTE\s*\)/i', "datetime('now', '+' || ($1) || ' minutes')", $out) ?? $out;
        $out = preg_replace('/DATE_ADD\s*\(\s*UTC_TIMESTAMP\(\)\s*,\s*INTERVAL\s+(\?\s*|:\w+|\d+)\s+SECOND\s*\)/i', "datetime('now', '+' || ($1) || ' seconds')", $out) ?? $out;
        // Translate bare "UTC_TIMESTAMP() +/- INTERVAL n UNIT" arithmetic used in login rate-limit updates.
        $out = preg_replace('/\bUTC_TIMESTAMP\(\)\s*\+\s*INTERVAL\s+(\d+)\s+MINUTE\b/i', "datetime('now','+$1 minutes')", $out) ?? $out;
        $out = preg_replace('/\bUTC_TIMESTAMP\(\)\s*-\s*INTERVAL\s+(\d+)\s+MINUTE\b/i', "datetime('now','-$1 minutes')", $out) ?? $out;
        $out = preg_replace('/\bUTC_TIMESTAMP\(\)\s*-\s*INTERVAL\s+(\d+)\s+SECOND\b/i', "datetime('now','-$1 seconds')", $out) ?? $out;
        $out = preg_replace('/\bTIMESTAMPDIFF\s*\(\s*(SECOND|MINUTE)\s*,/i', "TIMESTAMPDIFF('$1',", $out) ?? $out;
        $out = preg_replace('/VALUES\s*\((\w+)\)/i', 'excluded.$1', $out) ?? $out;
        if (str_contains(strtolower($out), 'material_progress')) {
            $out = preg_replace(self::ON_DUPLICATE_KEY_PATTERN, 'ON CONFLICT(student_id, material_id) DO UPDATE SET', $out) ?? $out;
        } elseif (str_contains(strtolower($out), 'course_enrollments')) {
            $out = preg_replace(self::ON_DUPLICATE_KEY_PATTERN, 'ON CONFLICT(student_id, course_id) DO UPDATE SET', $out) ?? $out;
        } else {
            $out = preg_replace(self::ON_DUPLICATE_KEY_PATTERN, 'ON CONFLICT(student_id) DO UPDATE SET', $out) ?? $out;
        }
        $out = str_ireplace('INSERT IGNORE INTO', 'INSERT OR IGNORE INTO', $out);
        return $out;
    }

    public function exec(string $statement): int|false
    {
        return parent::exec(self::translateSql($statement));
    }

    public function prepare(string $query, array $options = []): PDOStatement|false
    {
        return parent::prepare(self::translateSql($query), $options);
    }

    // Executes semicolon-delimited SQL statements on the underlying SQLite connection.
    private function executeDdlStatements(string $ddl): void
    {
        foreach (explode(";\n", $ddl) as $stmt) {
            if (trim($stmt) !== '') {
                parent::exec($stmt);
            }
        }
    }

    // Creates SQLite tables matching all columns queried across Student Models, Includes, and Controllers.
    private function bootstrapSchema(): void
    {
        $this->bootstrapIdentityAndCourseSchema();
        $this->bootstrapProgressAndQuizSchema();
        $this->bootstrapSecurityAndOrgSchema();
    }

    private function bootstrapIdentityAndCourseSchema(): void
    {
        $this->executeDdlStatements(<<<'SQL'
CREATE TABLE student_accounts (
  student_id INTEGER PRIMARY KEY AUTOINCREMENT,
  npk TEXT NOT NULL UNIQUE,
  fullname TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  department TEXT NULL,
  position_name TEXT NULL,
  phone_number TEXT NULL,
  birth_date TEXT NULL,
  birth_place TEXT NULL,
  plant TEXT NULL,
  plant_name TEXT NULL,
  avatar_path TEXT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  account_type TEXT NOT NULL DEFAULT 'student',
  two_factor_enabled INTEGER NOT NULL DEFAULT 0,
  two_factor_method TEXT NOT NULL DEFAULT 'none',
  two_factor_failed_attempts INTEGER NOT NULL DEFAULT 0,
  two_factor_lockout_level INTEGER NOT NULL DEFAULT 0,
  two_factor_locked_until TEXT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE courses (
  course_id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NULL,
  category TEXT NOT NULL DEFAULT 'Wajib',
  target_division TEXT NULL,
  thumbnail_path TEXT NULL,
  enrollment_scope TEXT NOT NULL DEFAULT 'all',
  status TEXT NOT NULL DEFAULT 'active',
  assigned_trainer_name TEXT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE course_target_students (
  course_id INTEGER NOT NULL,
  student_npk TEXT NOT NULL,
  PRIMARY KEY (course_id, student_npk)
);
CREATE TABLE course_sessions (
  session_id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL,
  source_session_id INTEGER NULL,
  title TEXT NOT NULL,
  session_category TEXT NOT NULL DEFAULT 'modul',
  sort_order INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active'
);
CREATE TABLE course_materials (
  material_id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  material_type TEXT NOT NULL DEFAULT 'text',
  content TEXT NULL,
  file_path TEXT NULL,
  original_file_name TEXT NULL,
  min_read_minutes INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1
);
SQL);
    }

    private function bootstrapProgressAndQuizSchema(): void
    {
        $this->executeDdlStatements(<<<'SQL'
CREATE TABLE material_progress (
  progress_id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL,
  material_id INTEGER NOT NULL,
  progress_status TEXT NOT NULL DEFAULT 'not_started',
  reading_seconds INTEGER NOT NULL DEFAULT 0,
  opened_at TEXT NULL,
  last_active_at TEXT NULL,
  completed_at TEXT NULL,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (student_id, material_id)
);
CREATE TABLE course_enrollments (
  enrollment_id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL,
  course_id INTEGER NOT NULL,
  enrollment_status TEXT NOT NULL DEFAULT 'active',
  progress REAL NOT NULL DEFAULT 0,
  score REAL NULL,
  quiz_score REAL NULL,
  grade_feedback TEXT NULL,
  opened_at TEXT NULL,
  completed_at TEXT NULL,
  graded_at TEXT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (student_id, course_id)
);
CREATE TABLE course_enrollment_requests (
  request_id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL,
  course_id INTEGER NOT NULL,
  request_type TEXT NOT NULL DEFAULT 'student_request',
  requested_by_npk TEXT NULL,
  requested_by_role TEXT NOT NULL DEFAULT 'student',
  request_note TEXT NULL,
  decision_note TEXT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  pending_key TEXT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE course_quizzes (
  quiz_id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL,
  session_id INTEGER NOT NULL DEFAULT 0,
  quiz_type TEXT NOT NULL DEFAULT 'post_test',
  title TEXT NOT NULL,
  description TEXT NULL,
  passing_score REAL NOT NULL DEFAULT 75,
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  duration_seconds INTEGER NOT NULL DEFAULT 1800,
  max_tab_violations INTEGER NOT NULL DEFAULT 3,
  status TEXT NOT NULL DEFAULT 'published'
);
CREATE TABLE course_quiz_questions (
  question_id INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id INTEGER NOT NULL,
  question_type TEXT NOT NULL DEFAULT 'pg',
  question_text TEXT NOT NULL,
  image_path TEXT NULL,
  options TEXT NULL,
  correct_option INTEGER NOT NULL DEFAULT 0,
  answer_key TEXT NULL,
  points REAL NOT NULL DEFAULT 10,
  sort_order INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE course_quiz_attempts (
  attempt_id INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id INTEGER NOT NULL,
  student_id INTEGER NOT NULL,
  score REAL NOT NULL DEFAULT 0,
  score_released INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  answers TEXT NULL,
  question_scores TEXT NULL,
  grader_feedback TEXT NULL,
  is_auto_submit INTEGER NOT NULL DEFAULT 0,
  violation_count INTEGER NOT NULL DEFAULT 0,
  released_at TEXT NULL,
  released_by TEXT NULL,
  submitted_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE course_quiz_attempt_sessions (
  session_token TEXT PRIMARY KEY,
  quiz_id INTEGER NOT NULL,
  student_id INTEGER NOT NULL,
  started_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  violation_count INTEGER NOT NULL DEFAULT 0,
  violation_logs TEXT NULL
);
SQL);
    }

    private function bootstrapSecurityAndOrgSchema(): void
    {
        $this->executeDdlStatements(<<<'SQL'
CREATE TABLE activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  action TEXT NOT NULL,
  description TEXT NOT NULL,
  ip_address TEXT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE login_rate_limits (
  ip_hash TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  window_started_at TEXT NULL,
  locked_until TEXT NULL
);
CREATE TABLE departments (department_id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE positions (position_id INTEGER PRIMARY KEY AUTOINCREMENT, department_id INTEGER NULL, name TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE plants (plant_id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE student_webauthn_credentials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL,
  credential_id TEXT NOT NULL UNIQUE,
  public_key_pem TEXT NOT NULL,
  cose_alg INTEGER NOT NULL DEFAULT -7,
  sign_count INTEGER NOT NULL DEFAULT 0,
  device_label TEXT NOT NULL DEFAULT 'Fingerprint Device',
  transports TEXT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  last_used_at TEXT NULL
);
CREATE TABLE student_2fa_email_otps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL,
  code_hash TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'login',
  expires_at TEXT NOT NULL,
  consumed_at TEXT NULL,
  sent_at TEXT NOT NULL
);
CREATE TABLE student_notification_preferences (
  student_id INTEGER PRIMARY KEY,
  notif_course INTEGER NOT NULL DEFAULT 1,
  notif_remind INTEGER NOT NULL DEFAULT 1,
  notif_quiz INTEGER NOT NULL DEFAULT 1,
  notif_system INTEGER NOT NULL DEFAULT 1,
  notif_forum INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
SQL);
    }

    // Seeds deterministic student, course, evaluation, and org-unit rows.
    private function seedFixtures(): void
    {
        parent::exec("INSERT INTO departments (name) VALUES ('Produksi'), ('Quality Assurance');");
        parent::exec("INSERT INTO positions (name) VALUES ('Operator'), ('Leader');");
        parent::exec("INSERT INTO plants (name) VALUES ('Bekasi'), ('Sunter');");
        $hash = password_hash('StudentTest123!', PASSWORD_BCRYPT);
        $stmt = $this->prepare(
            "INSERT INTO student_accounts (student_id, npk, fullname, email, password_hash, department, position_name, plant_name, status)
             VALUES (1, '400001', 'Dina Rahmawati', 'dina@denso.co.id', ?, 'Produksi', 'Operator', 'Bekasi', 'active')"
        );
        $stmt->execute([$hash]);

        parent::exec("INSERT INTO courses (course_id, course_code, title, description, category, target_division, enrollment_scope, status, assigned_trainer_name) VALUES
          (10, 'DX-K3-001', 'Keselamatan Kerja LOTO', 'Panduan LOTO area produksi', 'Wajib', 'Produksi', 'all', 'active', 'Raka Pratama'),
          (11, 'DX-6SIG-009', 'Lean Six Sigma DMAIC', 'Optimasi kualitas manufaktur', 'Pilihan', NULL, 'all', 'active', 'Maya Anggraini'),
          (12, 'DX-OPT-012', 'Course Katalog Pilihan', 'Course opsional siap request akses', 'Pilihan', NULL, 'specific', 'active', 'Raka Pratama'),
          (13, 'DX-OPT-ALL', 'Course Pilihan Terbuka', 'Course pilihan open enrollment', 'Pilihan', NULL, 'all', 'active', 'Maya Anggraini')");
        parent::exec("INSERT INTO course_sessions (session_id, course_id, source_session_id, title, session_category, sort_order, status) VALUES
          (101, 10, 101, 'Pretest K3', 'pretest', 1, 'active'),
          (102, 10, 102, 'Modul 1: Prosedur LOTO', 'modul', 2, 'active'),
          (103, 10, 103, 'Post-Test K3', 'posttest', 3, 'active'),
          (111, 11, 111, 'Modul 1: DMAIC', 'modul', 1, 'active'),
          (112, 11, 112, 'Post-Test DMAIC', 'posttest', 2, 'active')");
        parent::exec("INSERT INTO course_materials (material_id, session_id, title, material_type, content, min_read_minutes, sort_order, is_active) VALUES
          (201, 102, 'Materi Teks LOTO', 'text', '<p>Isolasi energi berbahaya sebelum servis.</p>', 1, 1, 1),
          (202, 102, 'Video Simulasi', 'video', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 0, 2, 1),
          (203, 111, 'Panduan DMAIC', 'text', '<p>Define Measure Analyze Improve Control</p>', 1, 1, 1)");
        parent::exec("INSERT INTO course_enrollments (student_id, course_id, enrollment_status, progress, quiz_score, score, completed_at, graded_at) VALUES
          (1, 10, 'active', 50, NULL, NULL, NULL, NULL),
          (1, 11, 'completed', 100, 92, 92, '2026-12-20 10:00:00', '2026-12-20 11:00:00')");
        parent::exec("INSERT INTO material_progress (student_id, material_id, progress_status, reading_seconds, opened_at, completed_at) VALUES
          (1, 201, 'completed', 65, '2026-12-21 08:00:00', '2026-12-21 08:02:00'),
          (1, 203, 'completed', 70, '2026-12-20 08:00:00', '2026-12-20 08:05:00')");
        parent::exec("INSERT INTO course_quizzes (quiz_id, course_id, session_id, quiz_type, title, passing_score, duration_minutes, max_tab_violations, status) VALUES
          (301, 10, 101, 'module_quiz', 'Pretest K3', 75, 15, 3, 'published'),
          (302, 10, 0, 'post_test', 'Post Test LOTO', 75, 30, 3, 'published'),
          (303, 11, 0, 'post_test', 'Post Test DMAIC', 75, 30, 3, 'published')");
        parent::exec("INSERT INTO course_quiz_questions (question_id, quiz_id, question_type, question_text, options, correct_option, points, sort_order) VALUES
          (401, 301, 'pg', 'Arti LOTO?', '[\"Lock Out Tag Out\",\"Light On Time Out\"]', 0, 100, 1),
          (402, 302, 'pg', 'Langkah pertama LOTO?', '[\"Matikan sumber energi\",\"Pasang stiker\"]', 0, 50, 1),
          (403, 302, 'essay', 'Jelaskan fungsi gembok.', '[]', 0, 50, 2),
          (404, 303, 'pg', 'Urutan D pada DMAIC?', '[\"Define\",\"Design\"]', 0, 100, 1)");
        parent::exec("INSERT INTO course_quiz_attempts (attempt_id, quiz_id, student_id, score, score_released, correct_count, total_questions, answers, submitted_at) VALUES
          (501, 303, 1, 92, 1, 1, 1, '{\"404\":0}', '2026-12-20 09:30:00')");
    }
}
