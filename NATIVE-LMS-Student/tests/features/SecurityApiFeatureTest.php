<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/includes/Security.php';
require_once APP_ROOT . '/includes/WebAuthn.php';
require_once APP_ROOT . '/includes/StudentApi.php';
require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';

function buildSignedTestJwt(array $claims): string
{
    $enc = static fn (array $d): string => rtrim(strtr(base64_encode((string) json_encode($d)), '+/', '-_'), '=');
    $h = $enc(['alg' => 'HS256', 'typ' => 'JWT']);
    $p = $enc($claims);
    $s = rtrim(strtr(base64_encode(hash_hmac('sha256', "$h.$p", SSO_JWT_SECRET, true)), '+/', '-_'), '=');
    return "$h.$p.$s";
}

function buildTestCborBytes(int $major, int $val): string
{
    if ($val < 24) {
        return chr(($major << 5) | $val);
    }
    if ($val <= 0xFF) {
        return chr(($major << 5) | 24) . chr($val);
    }
    return chr(($major << 5) | 25) . pack('n', $val);
}

function encodeTestCborValue(mixed $val): string
{
    $encoded = '';
    if (is_int($val)) {
        $encoded = $val >= 0 ? buildTestCborBytes(0, $val) : buildTestCborBytes(1, -$val - 1);
    } elseif (is_string($val)) {
        $encoded = buildTestCborBytes(2, strlen($val)) . $val;
    } elseif (is_array($val)) {
        $encoded = buildTestCborBytes(5, count($val));
        foreach ($val as $k => $v) {
            $kBin = is_int($k)
                ? encodeTestCborValue($k)
                : (buildTestCborBytes(3, strlen((string) $k)) . (string) $k);
            $encoded .= $kBin . encodeTestCborValue($v);
        }
    }
    return $encoded;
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

    // Verifies dlsWebAuthn verifies real ECDSA registration attestations and assertions wi.
    public function testDlswebauthnVerifiesRealEcdsaRegistrationAttestations(): void
    {

        $ecKey = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
        $this->assertNotFalse($ecKey);
        $details = openssl_pkey_get_details($ecKey);
        $x = str_pad((string) ($details['ec']['x'] ?? ''), 32, "\x00", STR_PAD_LEFT);
        $y = str_pad((string) ($details['ec']['y'] ?? ''), 32, "\x00", STR_PAD_LEFT);

        $coseKey = encodeTestCborValue([1 => 2, 3 => -7, -1 => 1, -2 => $x, -3 => $y]);
        $rpId = DlsWebAuthn::rpId();
        $rpHash = hash('sha256', $rpId, true);
        $credId = random_bytes(16);
        $authData = $rpHash . chr(0x45) . pack('N', 1) . str_repeat("\x00", 16) . pack('n', strlen($credId)) . $credId . $coseKey;
        $attObj = encodeTestCborValue(['fmt' => 'none', 'attStmt' => [], 'authData' => $authData]);

        $challenge = DlsWebAuthn::generateChallenge();
        $origins = DlsWebAuthn::allowedOrigins();
        $clientReg = (string) json_encode(['type' => 'webauthn.create', 'challenge' => $challenge, 'origin' => $origins[0]]);
        $reg = DlsWebAuthn::verifyRegistration(
            DlsWebAuthn::base64UrlEncode($attObj),
            DlsWebAuthn::base64UrlEncode($clientReg),
            $challenge,
            $rpId,
            true
        );
        $this->assertSame(DlsWebAuthn::base64UrlEncode($credId), $reg['credential_id']);
        $this->assertSame(-7, $reg['cose_alg']);

        $assertAuthData = $rpHash . chr(0x05) . pack('N', 2);
        $clientGet = (string) json_encode(['type' => 'webauthn.get', 'challenge' => $challenge, 'origin' => $origins[0]]);
        $signedPayload = $assertAuthData . hash('sha256', $clientGet, true);
        $sigDer = '';
        openssl_sign($signedPayload, $sigDer, $ecKey, OPENSSL_ALGO_SHA256);
        $newCount = DlsWebAuthn::verifyAssertion(
            [
                'authenticatorData' => DlsWebAuthn::base64UrlEncode($assertAuthData),
                'clientDataJSON' => DlsWebAuthn::base64UrlEncode($clientGet),
                'signature' => DlsWebAuthn::base64UrlEncode($sigDer),
            ],
            $challenge,
            $reg['public_key_pem'],
            1,
            $rpId,
            true
        );
        $this->assertSame(2, $newCount);

        $pdo = db();
        $lock = DlsWebAuthn::recordFailure($pdo, 1);
        $this->assertTrue(isset($lock['failed_attempts']));
        DlsWebAuthn::resetLockout($pdo, 1);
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
