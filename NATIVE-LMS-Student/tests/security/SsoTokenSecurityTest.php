<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

final class SsoTokenSecurityTest extends TestCase
{
    // Encodes bytes as unpadded Base64Url for forged/test JWT segments.
    private static function encodeSegment(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }

    // Builds an HS256 SSO JWT signed with the test secret and optional claim overrides.
    private static function makeToken(array $claims = [], array $header = []): string
    {
        $now = time();
        $payload = array_merge([
            'sub' => 'employee-17',
            'role' => 'teacher',
            'iss' => SSO_JWT_ISSUER,
            'aud' => SSO_JWT_AUDIENCE,
            'iat' => $now,
            'exp' => $now + 600,
        ], $claims);
        $head = self::encodeSegment(json_encode(array_merge(['typ' => 'JWT', 'alg' => 'HS256'], $header), JSON_THROW_ON_ERROR));
        $body = self::encodeSegment(json_encode($payload, JSON_THROW_ON_ERROR));
        $sig = self::encodeSegment(hash_hmac('sha256', "$head.$body", SSO_JWT_SECRET, true));
        return "$head.$body.$sig";
    }

    // Verifies valid HS256 token yields expected subject and role claims.
    public function testAcceptsValidHs256Claims(): void
    {
        $claims = verifySsoToken(self::makeToken());
        $this->assertIsArray($claims);
        $this->assertSame('employee-17', $claims['sub']);
        $this->assertSame('teacher', $claims['role']);
    }

    // Verifies tampered payloads, malformed strings, and alg=none downgrades fail.
    public function testRejectsTamperedAndAlgNoneTokens(): void
    {
        $token = self::makeToken();
        [$header, $body, $signature] = explode('.', $token);
        $tamperedBody = self::encodeSegment(json_encode([
            'sub' => 'attacker',
            'role' => 'admin',
            'iss' => SSO_JWT_ISSUER,
            'aud' => SSO_JWT_AUDIENCE,
            'exp' => time() + 600,
        ], JSON_THROW_ON_ERROR));

        $this->assertNull(verifySsoToken($header . '.' . $tamperedBody . '.' . $signature));
        $this->assertNull(verifySsoToken('not.a.valid.token'));
        $this->assertNull(verifySsoToken('@@@.@@@.@@@'));

        $noneToken = self::encodeSegment('{"typ":"JWT","alg":"none"}') . '.' . $body . '.' . $signature;
        $this->assertNull(verifySsoToken($noneToken));
    }

    // Verifies expired, future-issued, wrong-issuer, and wrong-audience tokens fail.
    public function testRejectsExpiredAndMismatchedClaimTokens(): void
    {
        $this->assertNull(verifySsoToken(self::makeToken(['exp' => time() - 1])));
        $this->assertNull(verifySsoToken(self::makeToken(['iat' => time() + 120])));
        $this->assertNull(verifySsoToken(self::makeToken(['iss' => 'attacker.local'])));
        $this->assertNull(verifySsoToken(self::makeToken(['aud' => 'different-application'])));
    }

    // Verifies student-role tokens require a positive integer student_id claim.
    public function testStudentTokenRequiresPositiveStudentId(): void
    {
        $this->assertNull(verifySsoToken(self::makeToken(['role' => 'student'])));
        $this->assertNull(verifySsoToken(self::makeToken(['role' => 'student', 'student_id' => 0])));
        $claims = verifySsoToken(self::makeToken(['role' => 'student', 'student_id' => 42]));
        $this->assertIsArray($claims);
        $this->assertSame(42, $claims['student_id']);
    }

    // Verifies unrecognized roles and empty subject claims are rejected.
    public function testRejectsUnknownRolesAndEmptySubjects(): void
    {
        $this->assertNull(verifySsoToken(self::makeToken(['role' => 'root'])));
        $this->assertNull(verifySsoToken(self::makeToken(['sub' => ''])));
    }
}

