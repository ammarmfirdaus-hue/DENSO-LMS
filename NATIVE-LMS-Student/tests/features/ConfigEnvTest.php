<?php

declare(strict_types=1);

// Feature tests for Config env resolution, request middleware detectors, quiz upload validation, and 2FA lockouts.

use PHPUnit\Framework\TestCase;

final class ConfigEnvTest extends TestCase
{
    protected function setUp(): void
    {
        $_GET = [];
        $_POST = [];
        $_COOKIE = [];
        $_FILES = [];
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
        $_SERVER['HTTP_HOST'] = '127.0.0.1:8082';
        $_SERVER['REQUEST_URI'] = '/?route=/student';
        unset($_SERVER['HTTP_ORIGIN'], $_SERVER['CONTENT_LENGTH']);
        startAppSession();
        $_SESSION = [];
    }

    // Verifies envValue lookups and resolveConfiguredApiUrl fresh, stale fallback, and expired cache branches.
    public function testConfigEnvValueAndResolveConfiguredApiUrlBranches(): void
    {
        require_once APP_ROOT . '/includes/config/Config.php';

        // envValue default & existing lookup
        $this->assertSame('native-tests-only-secret-value-32-characters-minimum', envValue('SSO_JWT_SECRET'));
        $this->assertSame('fallback-val', envValue('NON_EXISTENT_TEST_KEY_999', 'fallback-val'));

        // Cache hit & expiry checks in resolveConfiguredApiUrl
        $cacheFile = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR
            . 'dls_student_api_' . hash('sha256', APP_ROOT) . '.json';
        @unlink($cacheFile);

        try {
            file_put_contents($cacheFile, json_encode(['url' => 'http://127.0.0.1:3001/api/v1', 'savedAt' => time()]));
            $resolvedCached = resolveConfiguredApiUrl('http://127.0.0.1:3001');
            $this->assertSame('http://127.0.0.1:3001/api/v1', $resolvedCached);

            // Stale (>60s, <86400s) uses offline cached fallback while backend unreachable
            file_put_contents($cacheFile, json_encode(['url' => 'http://127.0.0.1:3999/api/v1', 'savedAt' => time() - 120]));
            $resolvedFallback = resolveConfiguredApiUrl('http://127.0.0.1:3001/api/v1');
            $this->assertSame('http://127.0.0.1:3999/api/v1', $resolvedFallback);

            // Expired (>86400s) + bad bootstrap URL falls back to safe default
            file_put_contents($cacheFile, json_encode(['url' => 'ftp://bad', 'savedAt' => time() - 90000]));
            $this->assertSame('http://127.0.0.1:3001/api/v1', resolveConfiguredApiUrl('javascript:alert(1)'));
        } finally {
            @unlink($cacheFile);
        }
    }

    // Verifies Request_Middleware::handle() session tracking and path-traversal, XSS, SQLi, and control-byte detectors.
    public function testRequestMiddlewareHandleAndDetectorHelpers(): void
    {
        require_once APP_ROOT . '/Core/DX_LMS_M_Request_Middleware.php';

        $_SERVER['HTTP_ORIGIN'] = APP_URL;
        DxLmsMRequestMiddleware::handle();
        $this->assertArrayHasKey('_request_limit', $_SESSION);

        $traversal = new ReflectionMethod(DxLmsMRequestMiddleware::class, 'hasPathTraversal');
        $traversal->setAccessible(true);
        $this->assertTrue($traversal->invoke(null, ['a' => '../../etc/passwd']));
        $this->assertFalse($traversal->invoke(null, 'safe-slug'));

        $script = new ReflectionMethod(DxLmsMRequestMiddleware::class, 'hasScriptInjection');
        $script->setAccessible(true);
        $this->assertTrue($script->invoke(null, ['q' => '<script>alert(1)</script>']));
        $this->assertFalse($script->invoke(null, 'normal text'));

        $sqli = new ReflectionMethod(DxLmsMRequestMiddleware::class, 'hasSqlInjection');
        $sqli->setAccessible(true);
        $this->assertTrue($sqli->invoke(null, ['q' => '1 UNION SELECT password']));
        $this->assertFalse($sqli->invoke(null, 'LOTO Safety'));

        $ctrlByte = new ReflectionMethod(DxLmsMRequestMiddleware::class, 'containsControlByte');
        $ctrlByte->setAccessible(true);
        $this->assertTrue($ctrlByte->invoke(null, ["bad\x01value"]));
        $this->assertFalse($ctrlByte->invoke(null, "clean\nline"));
    }

    // Verifies quiz file upload size/extension/MIME rejections and 2FA lockout state calculation.
    public function testQuizUploadAndTwoFactorLockoutHelpers(): void
    {
        require_once APP_ROOT . '/includes/services/student-api/QuizSubmission.php';
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Email_Otp_2FA.php';

        $saved = [];
        try {
            saveQuizAnswerUploadedFile(['size' => 0, 'name' => 'a.pdf'], 1, 1, $saved);
            $this->fail('Expected zero-size exception');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('10 MB', $e->getMessage());
        }

        try {
            saveQuizAnswerUploadedFile(['size' => 100, 'name' => 'payload.exe'], 1, 1, $saved);
            $this->fail('Expected bad ext exception');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('tidak didukung', $e->getMessage());
        }

        $tmpTxt = tempnam(sys_get_temp_dir(), 'dls_qa_');
        file_put_contents($tmpTxt, 'plain text not a pdf');
        try {
            saveQuizAnswerUploadedFile(['size' => 20, 'name' => 'fake.pdf', 'tmp_name' => $tmpTxt], 1, 1, $saved);
            $this->fail('Expected mime mismatch exception');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('Tipe konten', $e->getMessage());
        } finally {
            @unlink($tmpTxt);
        }

        $lockState = DlsEmailOtp2FA::getLockoutState([
            'two_factor_failed_attempts' => 2,
            'two_factor_lockout_level' => 1,
            'two_factor_locked_until' => gmdate('Y-m-d H:i:s', time() + 120),
        ]);
        $this->assertTrue($lockState['locked']);
        $this->assertGreaterThan(0, $lockState['remaining_seconds']);
    }
}
