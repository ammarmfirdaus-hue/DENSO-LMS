<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/Core/DX_LMS_M_Request_Middleware.php';
require_once APP_ROOT . '/includes/security/Security.php';

final class RouteIdsAndHardeningSecurityTest extends TestCase
{
    // Verifies encrypted public route tokens are randomized, type-bound, and tamper-proof.
    public function testPublicRouteIdsAreRandomizedAndTamperResistant(): void
    {
        $courseId = 'course_7';
        $first = publicCourseId($courseId);
        $second = publicCourseId($courseId);

        $this->assertNotSame($first, $second);
        $this->assertSame($courseId, resolveCourseId($first));
        $this->assertSame($courseId, resolveCourseId($second));
        $this->assertNull(resolvePublicRouteId('session', $first));

        $parts = explode('.', $first);
        $parts[1] .= 'tampered';
        $this->assertNull(resolvePublicRouteId('course', implode('.', $parts)));

        $sessId = 'session_12';
        $sessToken1 = publicSessionId($sessId);
        $sessToken2 = publicSessionId($sessId);
        $this->assertNotSame($sessToken1, $sessToken2);
        $this->assertSame($sessId, resolveSessionId($sessToken1));

        $threadId = '42';
        $threadToken1 = publicThreadId($threadId);
        $threadToken2 = publicThreadId($threadId);
        $this->assertNotSame($threadToken1, $threadToken2);
        $this->assertSame($threadId, resolveThreadId($threadToken1));
    }

    // Verifies request middleware detectors flag traversal, script injection, and SQLi patterns.
    public function testMiddlewareRejectsTraversalScriptAndSqlPayloads(): void
    {
        $reflection = new ReflectionClass(DxLmsMRequestMiddleware::class);
        $hasPathTraversal = $reflection->getMethod('hasPathTraversal');
        $hasScriptInjection = $reflection->getMethod('hasScriptInjection');
        $hasSqlInjection = $reflection->getMethod('hasSqlInjection');

        $this->assertTrue($hasPathTraversal->invoke(null, '../../etc/passwd'));
        $this->assertTrue($hasPathTraversal->invoke(null, '..\\..\\windows\\system32'));
        $this->assertTrue($hasPathTraversal->invoke(null, ['safe', '%2e%2e/secret']));
        $this->assertFalse($hasPathTraversal->invoke(null, 'valid_slug_123'));

        $this->assertTrue($hasScriptInjection->invoke(null, '<script>alert(1)</script>'));
        $this->assertTrue($hasScriptInjection->invoke(null, 'javascript:alert(1)'));
        $this->assertTrue($hasScriptInjection->invoke(null, '<iframe src="evil"></iframe>'));
        $this->assertFalse($hasScriptInjection->invoke(null, 'Normal text without tags'));

        $this->assertTrue($hasSqlInjection->invoke(null, "1' union select 1,2,3--"));
        $this->assertTrue($hasSqlInjection->invoke(null, 'information_schema.tables'));
        $this->assertFalse($hasSqlInjection->invoke(null, 'normal-query-param'));
    }
}
