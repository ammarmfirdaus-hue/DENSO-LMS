<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

final class CsrfSessionSecurityTest extends TestCase
{
    // Verifies CSRF validation requires an exact string match with the session token.
    public function testCsrfValidationRequiresExactSessionTokenMatch(): void
    {
        startAppSession();
        $_SESSION['csrf_token'] = str_repeat('a', 64);

        $_SERVER['HTTP_X_CSRF_TOKEN'] = str_repeat('b', 64);
        $this->assertFalse(verifyCsrf());

        $_SERVER['HTTP_X_CSRF_TOKEN'] = ['array', 'payload'];
        $this->assertFalse(verifyCsrf());

        $_SERVER['HTTP_X_CSRF_TOKEN'] = str_repeat('a', 64);
        $this->assertTrue(verifyCsrf());
        unset($_SERVER['HTTP_X_CSRF_TOKEN']);
    }

    // Verifies session configuration enforces strict IDs, cookies-only, HttpOnly, and Lax SameSite.
    public function testSessionUsesStrictHttpOnlyCookies(): void
    {
        startAppSession();
        $this->assertSame('1', ini_get('session.use_strict_mode'));
        $this->assertSame('1', ini_get('session.use_only_cookies'));
        $cookie = session_get_cookie_params();
        $this->assertTrue($cookie['httponly']);
        $this->assertSame('Lax', $cookie['samesite']);
    }
}
