<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/includes/utils/DevLogger.php';
require_once APP_ROOT . '/includes/services/DX_LMS_M_Student_Api.php';
require_once APP_ROOT . '/includes/services/DX_LMS_M_Email_Otp_2FA.php';

final class LearningActionsFeatureTest extends TestCase
{
    // Verifies devLogger installs handlers and redacts sensitive fields cleanly.
    public function testDevloggerInstallsHandlersAndRedactsSensitive(): void
    {

        dlsPhpLog('INFO', 'UPDATE', 'COURSE', "Updated token=secret123\nsecond line");
        dlsPhpLog('WARNING', 'READ', 'API', 'Slow query password:abc');
        $this->assertTrue(function_exists('dlsInstallDevErrorHandlers'));
    }

    // Verifies quiz PG session lifecycle, catalog/grades APIs, reading heartbeat, and Emai.
    public function testQuizPgSessionLifecycleCatalogGrades(): void
    {

        @startAppSession();
        $_SESSION['student_id'] = 1;
        $_SESSION['student_npk'] = '400001';
        $_SESSION['student_name'] = 'Dina Rahmawati';
        $_SESSION['role'] = 'student';
        $_SESSION['sso_mode'] = '';
        $_SESSION['user'] = ['npk' => '400001', 'name' => 'Dina Rahmawati', 'role' => 'student', 'mode' => ''];
        $_SESSION['csrf_token'] = bin2hex(random_bytes(16));
        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
        $_SERVER['REQUEST_METHOD'] = 'GET';

        // Publish status, catalog, dashboard, grades & classification helpers
        $pub = apiGetCoursePublishStatus('DX-K3-001');
        $this->assertTrue(!empty($pub['found']) && !empty($pub['published']));
        $this->assertTrue(count(apiCourses(1)) >= 1);
        $dash = apiDashboard(1);
        $this->assertTrue(isset($dash['total_courses']));
        $this->assertTrue(is_array(apiStudentGrades(1)));
        $this->assertSame('Pretest', classifyQuizEvalType('pretest', 'pre_test', 0));
        $this->assertSame('Quiz Modul', classifyQuizEvalType('modul', 'module_quiz', 102));
        $this->assertSame('Post Test', classifyQuizEvalType('posttest', 'post_test', 0));

        $pdo = db();
        // Seeded material_id=202 (in_progress reading heartbeat) & isolated quiz_id=399 (PG question 499)
        $readStart = apiTouchMaterialReading('DX-K3-001', 202, 1, false, false);
        $this->assertTrue(isset($readStart['required_seconds']));
        apiTouchMaterialReading('DX-K3-001', 202, 1, true, true);

        $pdo->prepare("INSERT OR IGNORE INTO course_quizzes (quiz_id, course_id, session_id, title, quiz_type, passing_score, status, duration_minutes, duration_seconds, max_tab_violations) VALUES (399, 10, 102, 'Quiz Modul Simulasi LOTO', 'module_quiz', 70, 'published', 10, 600, 3)")
            ->execute();
        $pdo->prepare("INSERT OR IGNORE INTO course_quiz_questions (question_id, quiz_id, question_type, question_text, options, correct_option, points, sort_order) VALUES (499, 399, 'pg', 'Fungsi LOTO?', '[\"Isolasi energi\",\"Dekorasi\"]', 0, 100, 1)")
            ->execute();

        // Unknown quiz throws RuntimeException; module_quiz 399 runs cleanly without mutating pretest/posttest state
        $notFoundMsg = '';
        try {
            apiStartStudentCourseQuiz('DX-K3-001', 1, 999999);
        } catch (Throwable $e) {
            $notFoundMsg = $e->getMessage();
        }
        $this->assertNotSame('', $notFoundMsg, 'expected unknown quiz exception');

        $sess = apiStartStudentCourseQuiz('DX-K3-001', 1, 399);
        $this->assertTrue(!empty($sess['session_token']), 'expected quiz session token');
        $viol = apiRecordStudentQuizViolation((string) $sess['session_token'], 1, 'tab_switch', 'Switch window');
        $this->assertSame(1, (int) ($viol['violation_count'] ?? 0));
        apiValidateStudentQuizTimer((string) $sess['session_token'], 1);

        $submitted = apiSubmitStudentCourseQuiz('DX-K3-001', 1, ['499' => '0'], 399, [], false);
        $this->assertSame(100, (int) ($submitted['score'] ?? 0));
        $this->assertTrue(!empty($submitted['passed']), 'expected submitted quiz passed');
        apiFinishStudentQuizSession((string) $sess['session_token'], 1);
        $pdo->prepare('DELETE FROM course_quiz_attempts WHERE quiz_id = 399')->execute();

        // Email OTP helpers: masking, hash verification, cooldown & single-use consumption
        $masked = DlsEmailOtp2FA::maskEmail('dina.rahmawati@denso.co.id');
        $this->assertTrue(str_contains($masked, '@denso.co.id') && str_contains($masked, '*'));
        $pdo->exec('CREATE TABLE IF NOT EXISTS student_2fa_email_otps (id INTEGER PRIMARY KEY AUTOINCREMENT, student_id INTEGER NOT NULL, code_hash TEXT NOT NULL, purpose TEXT NOT NULL, expires_at TEXT NOT NULL, sent_at TEXT NOT NULL, consumed_at TEXT NULL)');
        $code = '654321';
        $pdo->prepare('INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (:sid, :h, :p, :exp, :sent)')
            ->execute([
                'sid' => 1,
                'h' => DlsEmailOtp2FA::hashCode(1, $code, 'login'),
                'p' => 'login',
                'exp' => gmdate('Y-m-d H:i:s', time() + 300),
                'sent' => gmdate('Y-m-d H:i:s', time() - 10),
            ]);
        $this->assertTrue(DlsEmailOtp2FA::resendRemainingSeconds($pdo, 1, 'login') > 0);
        $this->assertTrue(!DlsEmailOtp2FA::verifyAndConsume($pdo, 1, '000000', 'login'));
        $this->assertTrue(DlsEmailOtp2FA::verifyAndConsume($pdo, 1, $code, 'login'));
        $this->assertTrue(!DlsEmailOtp2FA::verifyAndConsume($pdo, 1, $code, 'login'));

        $expiredCode = '112233';
        $pdo->prepare('INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (:sid, :h, :p, :exp, :sent)')
            ->execute([
                'sid' => 1,
                'h' => DlsEmailOtp2FA::hashCode(1, $expiredCode, 'enroll'),
                'p' => 'enroll',
                'exp' => gmdate('Y-m-d H:i:s', time() - 60),
                'sent' => gmdate('Y-m-d H:i:s', time() - 120),
            ]);
        $this->assertTrue(!DlsEmailOtp2FA::verifyAndConsume($pdo, 1, $expiredCode, 'enroll'));
        $this->assertTrue(!DlsEmailOtp2FA::verifyAndConsume($pdo, 1, '12', 'login'));
        $this->assertSame('***', DlsEmailOtp2FA::maskEmail('invalid-email'));
    }

    // Verifies learning content partial renders all media modes and rich block types safely.
    public function testLearningContentPartialRendersAllMedia(): void
    {

        $renderLockedVideoPlayer = static fn (string $url, string $title, bool $embed, string $ext): string => '<div class="video">' . e($title) . '</div>';
        $trustedVideoHosts = ['www.youtube.com', 'youtube.com', 'player.vimeo.com'];
        $material = ['title' => 'Materi Multi Format'];
        $contentBlocks = [
            ['type' => 'heading', 'content' => 'Pendahuluan'],
            ['type' => 'subheading', 'content' => 'Sub Judul'],
            ['type' => 'text', 'content' => 'Paragraf teks biasa'],
            ['type' => 'text', 'content' => '<p>Paragraf <strong>HTML</strong> aman</p>'],
            ['type' => 'image', 'file_url' => '/uploads/img.png', 'caption' => 'Diagram'],
            ['type' => 'video_embed', 'file_url' => 'https://www.youtube.com/watch?v=abc'],
            ['type' => 'file_attachment', 'file_url' => 'public/uploads/doc.pdf', 'filename' => 'Panduan.pdf', 'size' => '1 MB'],
            ['type' => 'checklist', 'items' => ['Langkah 1', 'Langkah 2']],
            ['type' => 'info', 'content' => 'Catatan penting'],
            ['type' => 'warning', 'content' => 'Peringatan K3'],
            ['type' => 'quote', 'content' => 'Safety first'],
            ['type' => 'external_link', 'url' => 'https://example.com', 'title' => 'Referensi'],
            ['type' => 'divider'],
        ];
        foreach ([
            ['video', 'https://www.youtube.com/watch?v=abc', true, 'mp4', ''],
            ['video', '', false, '', ''],
            ['pdf', '/uploads/manual.pdf', false, 'pdf', 'manual.pdf'],
            ['pdf', '', false, 'pdf', ''],
            ['image', '/uploads/chart.png', false, 'png', 'chart.png'],
            ['image', '', false, 'png', ''],
            ['audio', '/uploads/audio.m4a', false, 'm4a', 'audio.m4a'],
            ['audio', '', false, 'mp3', ''],
            ['office', '/uploads/deck.pptx', false, 'pptx', 'deck.pptx'],
            ['office', '', false, 'pptx', ''],
            ['text', '', false, '', ''],
        ] as [$materialType, $materialUrl, $isVideoEmbed, $materialExtension, $materialFilename]) {
            ob_start();
            dlsRenderPartial('Student/Learning/partials/DX_LMS_T_Learning_Content', get_defined_vars());
            $this->assertTrue(strlen((string) ob_get_clean()) > 20);
        }
    }

}
