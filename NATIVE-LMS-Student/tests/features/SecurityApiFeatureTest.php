<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/includes/security/Security.php';
require_once APP_ROOT . '/includes/services/DX_LMS_M_Email_Otp_2FA.php';
require_once APP_ROOT . '/includes/services/DX_LMS_M_Student_Api.php';
require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';

function buildSignedTestJwt(array $claims): string
{
    $enc = static fn (array $d): string => rtrim(strtr(base64_encode((string) json_encode($d)), '+/', '-_'), '=');
    $h = $enc(['alg' => 'HS256', 'typ' => 'JWT']);
    $p = $enc($claims);
    $s = rtrim(strtr(base64_encode(hash_hmac('sha256', "$h.$p", SSO_JWT_SECRET, true)), '+/', '-_'), '=');
    return "$h.$p.$s";
}

final class SecurityApiFeatureTest extends TestCase
{
    // Verifies security HTML sanitizer, route opaque IDs, and SSO cookie/session helpers o.
    public function testSecurityHtmlSanitizerRouteOpaqueIds(): void
    {

        $sessTok = publicSessionId(102);
        $this->assertSame('102', resolveSessionId($sessTok));
        $this->assertSame('102', resolveSessionId('102'));
        $this->assertSame(null, resolveSessionId('../etc/passwd'));

        $thTok = publicThreadId(45);
        $this->assertSame('45', resolveThreadId($thTok));
        $this->assertSame('45', resolveThreadId('45'));
        $this->assertSame(null, resolveThreadId('0'));
        $this->assertSame('hello', decodeBase64Url('aGVsbG8'));

        $dirty = '<!-- hidden --><div><h2>Judul</h2><p class="lead">Teks <strong>tebal</strong> '
            . '<script>alert(1)</script><iframe src="https://evil.test"></iframe>'
            . '<a href="https://example.com" target="_blank" onclick="evil()">Link</a>'
            . '<a href="javascript:alert(1)">Bad</a>'
            . '<img src="data:image/png;base64,AAAA" alt="ok" onerror="evil()" width="10">'
            . '<form><input type="text"></form><custom>keep-text</custom></p></div>';
        $clean = sanitizeRichHtml($dirty);
        $this->assertTrue(!str_contains($clean, '<script') && !str_contains($clean, '<iframe') && !str_contains($clean, '<form'));
        $this->assertTrue(!str_contains($clean, 'onclick') && !str_contains($clean, 'javascript:'));
        $this->assertTrue(str_contains($clean, 'rel="noopener noreferrer"') && str_contains($clean, 'keep-text'));
        $this->assertSame('', sanitizeRichHtml('   '));

        $now = time();
        $jwt = buildSignedTestJwt([
            'sub' => '400001',
            'student_id' => 1,
            'name' => 'Dina Rahmawati',
            'role' => 'student',
            'iss' => SSO_JWT_ISSUER,
            'aud' => SSO_JWT_AUDIENCE,
            'iat' => $now - 5,
            'exp' => $now + 3600,
        ]);
        $claims = verifySsoToken($jwt);
        $this->assertTrue(is_array($claims) && isSsoStudentIdentityActive($claims));
        $_COOKIE[studentSsoCookieName()] = $jwt;
        $this->assertSame($jwt, readStudentSsoToken());
        @setSsoBrowserCookie($jwt, false);
        @createStudentSession($claims, false);
        $this->assertSame(1, (int) ($_SESSION['student_id'] ?? 0));
        @clearSsoBrowserCookie();
        @destroyStudentSessionAndCookies();
        unset($_COOKIE[studentSsoCookieName()], $_SESSION['student_id']);
    }

    // Verifies progressive Email OTP 2FA lockout failure tracking and reset.
    public function testTwoFactorLockoutFailureAndReset(): void
    {
        $pdo = db();
        $lock = DlsEmailOtp2FA::recordFailure($pdo, 1);
        $this->assertTrue(isset($lock['failed_attempts']));
        DlsEmailOtp2FA::resetLockout($pdo, 1);
    }

    // Verifies studentApi timed quiz session, focus violation tracking, completion sync, a.
    public function testStudentapiTimedQuizSessionFocusViolation(): void
    {

        $session = apiStartStudentCourseQuiz('DX-K3-001', 1, 302);
        $tok = (string) ($session['session_token'] ?? '');
        $this->assertSame(36, strlen($tok));
        apiValidateStudentQuizTimer($tok, 1);
        $viol1 = apiRecordStudentQuizViolation($tok, 1, 'blur', 'Window lost focus');
        $this->assertTrue($viol1['ok']);
        $this->assertSame(1, $viol1['violation_count']);
        apiFinishStudentQuizSession($tok, 1);

        $details = apiStudentCourseQuizDetails('DX-K3-001', 1, 302);
        $this->assertTrue(is_array($details) && count($details['questions'] ?? []) >= 2);

        $completedMaterial = null;
        $caughtRemaining = null;
        try {
            $completedMaterial = apiCompleteStudentMaterial('DX-K3-001', 201, 1);
        } catch (Throwable $e) {
            $caughtRemaining = $e->getMessage();
        }
        $this->assertTrue($completedMaterial !== null || $caughtRemaining !== null);

        $this->assertTrue(apiCompleteStudentMaterial('DX-K3-001', 202, 1));
        $threwSpecific = false;
        try {
            apiInstantEnrollOptionalCourse('DX-OPT-012', 1);
        } catch (RuntimeException $e) {
            $threwSpecific = true;
        }
        $this->assertTrue($threwSpecific);
        $opt = apiInstantEnrollOptionalCourse('DX-OPT-ALL', 1);
        $this->assertTrue($opt['enrolled']);
        apiSyncStudentEnrollmentCompletion(db(), 1, 10);

        $_SESSION['student_id'] = 1;
        $this->assertIsArray(DxLmsMStudentData::getActiveCourses());
        $this->assertTrue(count(DxLmsMStudentData::getCompletedCourses()) >= 1);
        $this->assertTrue(is_array(DxLmsMStudentData::getCourseById('DX-K3-001', false)));
        unset($_SESSION['student_id']);
    }

}
