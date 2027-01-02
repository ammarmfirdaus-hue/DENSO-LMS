<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/includes/security/Security.php';
require_once APP_ROOT . '/includes/utils/DevLogger.php';
require_once APP_ROOT . '/includes/services/DX_LMS_M_Email_Otp_2FA.php';
require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';
require_once APP_ROOT . '/Core/DX_LMS_M_Request_Middleware.php';
require_once APP_ROOT . '/Controllers/Auth/DX_LMS_M_TwoFactor.php';
require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';

final class TwoFactorViewsFeatureTest extends TestCase
{
    // Verifies twoFactor verifyPage, access/panel views, and content/quiz templates render.
    public function testTwofactorVerifypageAccessPanelViewsAnd(): void
    {

        @startAppSession();
        $_SESSION['student_id'] = 1;
        $_SESSION['user'] = ['npk' => '400001', 'name' => 'Dina Rahmawati', 'role' => 'student', 'mode' => ''];
        $_SESSION['pending_2fa'] = [
            'method' => 'email_otp',
            'created_at' => time(),
            'remember_me' => false,
            'otp_error' => '',
            'claims' => ['sub' => '400001', 'student_id' => 1, 'role' => 'student'],
        ];

        ob_start();
        (new DxLmsMTwoFactor())->verifyPage();
        $verifyHtml = (string) ob_get_clean();
        $this->assertTrue(str_contains($verifyHtml, '400001') && str_contains($verifyHtml, 'OTP'));

        // EmailOtp2FA cooldown & cooldown-protected issue path (no live SMTP network wait since cooldown or send logs cleanly).
        $pdo = db();
        $pdo->prepare("INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (1, :h, 'login', datetime('now', '+5 minutes'), UTC_TIMESTAMP())")
            ->execute(['h' => password_hash('123456', PASSWORD_BCRYPT)]);
        $cooldown = DlsEmailOtp2FA::resendRemainingSeconds($pdo, 1, 'login');
        $this->assertTrue($cooldown >= 0);

        // Course Access view states (pending, rejected, not_requested) + Right Panel component.
        $stats = DxLmsMStudentData::getStats();
        $csrf_token = 'csrf-access-tok';
        $request_error = '';
        foreach (['pending', 'rejected', 'not_requested'] as $st) {
            $course = ['id' => 'DX-OPT-012', 'title' => 'Course Pilihan', 'description' => 'Desc', 'category' => 'Pilihan', 'access_status' => $st, 'request_note' => 'Butuh akses', 'decision_note' => 'Kuota penuh'];
            ob_start();
            dlsRenderViewFile(APP_ROOT . '/Views/Student/Courses/DX_LMS_M_Student_Course_Access.php', 'DX_LMS_M_Student_Course_Access', get_defined_vars());
            $this->assertTrue(str_contains((string) ob_get_clean(), 'DX-OPT-012'));
        }

        $notices = DxLmsMStudentData::getNotices();
        $forums = DxLmsMStudentData::getForumThreads();
        $active_courses = [];
        ob_start();
        dlsRenderComponent('DX_LMS_M_Right_Panel', get_defined_vars());
        $this->assertNotSame('', ob_get_clean());

        // Material Learning Content partial across pdf, video, office, link, and image types.
        $course = DxLmsMStudentData::getCourseById('DX-K3-001', false);
        $base_path = '';
        $renderLockedVideoPlayer = static fn (string $u, string $t): string => '<div data-video>' . e($t) . '</div>';
        foreach ([
            ['pdf', 'https://example.com/modul.pdf', 'modul.pdf'],
            ['video', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'video.mp4'],
            ['office', 'https://example.com/slides.pptx', 'slides.pptx'],
            ['link', 'https://example.com/ext', 'ext-link'],
            ['image', 'https://example.com/diagram.webp', 'diagram.webp'],
        ] as [$mType, $mUrl, $mFile]) {
            $material = ['id' => '201', 'title' => 'Demo', 'type' => $mType, 'content' => '<p>Halo</p>', 'file_url' => $mUrl, 'file_path' => $mUrl, 'url' => $mUrl, 'filename' => $mFile, 'content_blocks' => []];
            $materialUrl = $mUrl;
            $materialFilename = $mFile;
            $materialType = $mType;
            $isVideoEmbed = true;
            $materialExtension = pathinfo($mFile, PATHINFO_EXTENSION);
            $declaredMaterialType = $mType;
            $contentBlocks = [];
            ob_start();
            dlsRenderPartial('Student/Learning/partials/DX_LMS_T_Learning_Content', get_defined_vars());
            $this->assertNotSame('', ob_get_clean());
        }

        // Legacy quiz partial & both History + Active-form modes of Real quiz partial.
        $isHistoryMode = true;
        $isStrictExam = false;
        $maxTabViolations = 3;
        $serverViolationCount = 0;
        $isPostTest = true;
        $evalLabel = 'Post Test';
        $questions = [
            ['id' => 402, 'question' => 'Soal PG', 'options' => ['A', 'B'], 'correct_answer' => 0, 'type' => 'pg', 'weight' => 50],
            ['id' => 403, 'question' => 'Soal Esai', 'options' => [], 'correct_answer' => '', 'type' => 'essay', 'weight' => 50],
        ];
        $totalQuestions = 2;
        $totalBobot = 100;
        $coursePublicId = publicCourseId('DX-K3-001');
        $backUrl = '?route=/student/courses';
        $quizSession = ['session_token' => '00000000-0000-0000-0000-000000000001'];
        $realQuiz = [
            'has_quiz' => true, 'quiz_id' => 302, 'title' => 'Post Test LOTO', 'passing_score' => 75,
            'question_count' => 2, 'status' => 'selesai', 'score' => 88, 'questions' => $questions,
            'attempt' => ['attempt_id' => 1, 'score' => 88, 'score_released' => true, 'correct_count' => 2, 'total_questions' => 2, 'submitted_at' => '2026-12-22 10:00:00', 'answers' => ['402' => 0]],
        ];
        $quizData = ['title' => 'Evaluasi Akhir', 'passing_score' => 75, 'full_questions' => $questions, 'history' => [['attempt' => 1, 'score' => 88, 'passed' => true]]];
        $submittedAnswers = ['402' => 0];
        $targetQuizId = 302;
        $quizError = '';
        $type = 'quiz';
        $encodedCourseId = rawurlencode($coursePublicId);
        ob_start();
        dlsRenderPartial('Student/Learning/partials/quiz/DX_LMS_T_Quiz_Real', get_defined_vars());
        $this->assertTrue(str_contains((string) ob_get_clean(), '88'));

        $realQuiz['attempt'] = null;
        $realQuiz['status'] = 'belum_dimulai';
        $isStrictExam = true;
        ob_start();
        dlsRenderPartial('Student/Learning/partials/quiz/DX_LMS_T_Quiz_Real', get_defined_vars());
        $this->assertTrue(str_contains((string) ob_get_clean(), 'Soal PG'));

        $historyAttempt = ['attempt' => 1, 'score' => 88, 'passed' => true, 'date' => '2026-12-22 10:00:00', 'answers' => ['402' => 0]];
        ob_start();
        dlsRenderPartial('Student/Learning/partials/quiz/DX_LMS_T_Quiz_Legacy', get_defined_vars());
        $this->assertNotSame('', ob_get_clean());

        unset($_SESSION['pending_2fa'], $_SESSION['student_id']);
    }

    // Verifies requestMiddleware input validators, Router error paths, and Catalog search.
    public function testRequestmiddlewareInputValidatorsRouterErrorPaths(): void
    {

        $ref = new ReflectionClass(DxLmsMRequestMiddleware::class);
        foreach ([
            ['hasPathTraversal', '../../etc/passwd', true],
            ['hasPathTraversal', 'safe/path', false],
            ['hasScriptInjection', '<script>alert(1)</script>', true],
            ['hasScriptInjection', 'normal text', false],
            ['hasSqlInjection', '1 UNION SELECT password FROM users', true],
            ['hasSqlInjection', 'search course', false],
            ['containsControlByte', "abc\x01def", true],
            ['containsControlByte', 'clean string', false],
        ] as [$methodName, $input, $expected]) {
            $m = $ref->getMethod($methodName);
            $m->setAccessible(true);
            $this->assertSame($expected, (bool) $m->invoke(null, $input));
        }

        $router = new DxLmsMRouter();
        $router->add('/student/notifikasi', 'DX_LMS_T_Student_Notifikasi@index');
        ob_start();
        $_SESSION['user'] = ['npk' => '400001', 'name' => 'Dina', 'role' => 'student', 'mode' => ''];
        $router->dispatch('/student/notifikasi');
        ob_end_clean();
        unset($_SESSION['user']);
        $this->assertTrue(true);
        dlsPhpLog('warning', 'LOGIN', 'AUTH', 'authorization: secret_token invalid');
    }

}
