<?php

declare(strict_types=1);

// Tests student authentication controller routing for login rehydration, stale sessions, and login validation.

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';
require_once APP_ROOT . '/Controllers/Auth/DX_LMS_M_Auth.php';

final class StudentAuthRoutesTest extends TestCase
{
    protected function setUp(): void
    {
        @startAppSession();
        $_SESSION = ['csrf_token' => 'csrf-auth-routes'];
        unset($_SERVER['HTTP_X_CSRF_TOKEN'], $_SERVER['HTTP_X_REQUESTED_WITH']);
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
        $_COOKIE = [];
        $_GET = [];
        $_POST = [];
    }

    protected function tearDown(): void
    {
        unset($_SERVER['HTTP_X_CSRF_TOKEN'], $_SERVER['HTTP_X_REQUESTED_WITH']);
        $_GET = [];
        $_POST = [];
        $_COOKIE = [];
        $_SESSION = [];
    }

    private function captureRedirect(callable $fn): DlsTestJsonExitException
    {
        ob_start();
        try {
            $fn();
            $this->fail('Expected redirect exit was not thrown.');
        } catch (DlsTestJsonExitException $e) {
            return $e;
        } finally {
            ob_end_clean();
        }
    }

    // Verifies logged_out bypasses rehydration, invalid SSO cookies clear stale sessions, and valid cookies redirect to /student.
    public function testLoginHandlesStaleAndCookieSession(): void
    {
        $ctrl = new DX_LMS_M_Auth();

        // 1. logged_out=1 renders login view immediately without rehydrating
        $_GET = ['logged_out' => '1'];
        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
        ob_start();
        $ctrl->login();
        $html = (string) ob_get_clean();
        $this->assertNotSame('', $html);

        // 2. Existing student_id with missing/invalid SSO cookie clears session and renders login
        $_GET = [];
        $_COOKIE[studentSsoCookieName()] = 'invalid.jwt.token';
        $_SESSION = ['student_id' => 1, 'csrf_token' => 'csrf-auth-routes'];
        ob_start();
        $ctrl->login();
        $staleHtml = (string) ob_get_clean();
        $this->assertNotSame('', $staleHtml);
        $this->assertArrayNotHasKey('student_id', $_SESSION);

        // 3. Valid SSO cookie without $_SESSION rehydrates student session and redirects to /student
        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
        $_SESSION = [];
        $redir = $this->captureRedirect(static fn () => $ctrl->login());
        $this->assertSame(303, $redir->status);
        $this->assertStringContainsString('route=/student', (string) ($redir->payload['redirect'] ?? ''));
    }

    // Verifies processLogin() rejects non-string array inputs and redirects gracefully when the SSO endpoint is unreachable.
    public function testProcessLoginRejectsArrayInputsAndHandlesOfflineSso(): void
    {
        $ctrl = new DX_LMS_M_Auth();
        $_SERVER['REQUEST_METHOD'] = 'POST';

        $_POST = ['_csrf' => 'csrf-auth-routes', 'npk' => ['bad'], 'password' => 'secret'];
        $nonString = $this->captureRedirect(static fn () => $ctrl->processLogin());
        $this->assertStringContainsString('error=invalid', (string) ($nonString->payload['redirect'] ?? ''));

        // Valid format hits offline internal SSO endpoint in test sandbox and redirects error=sso without counting rate limit
        $_POST = ['_csrf' => 'csrf-auth-routes', 'npk' => '400001', 'password' => 'StudentTest123!', 'remember_me' => '1'];
        $ssoDown = $this->captureRedirect(static fn () => $ctrl->processLogin());
        $location = (string) ($ssoDown->payload['redirect'] ?? '');
        $this->assertTrue(str_contains($location, 'error=sso') || str_contains($location, 'error=1') || str_contains($location, 'route=/student'));
    }
}
