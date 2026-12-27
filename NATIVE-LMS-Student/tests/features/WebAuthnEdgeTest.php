<?php

declare(strict_types=1);

// Edge-case tests for WebAuthn clientData/CBOR attestation validation, course URL normalization, and quiz timer validation.

use PHPUnit\Framework\TestCase;

final class WebAuthnEdgeTest extends TestCase
{
    private function b64u(string $bin): string
    {
        return rtrim(strtr(base64_encode($bin), '+/', '-_'), '=');
    }

    // Verifies WebAuthn rejects malformed clientData, invalid CBOR/authData, RP mismatches, missing flags, and invalid quiz timer tokens.
    public function testWebAuthnRejectsInvalidPayloads(): void
    {
        require_once APP_ROOT . '/includes/Database.php';
        require_once APP_ROOT . '/includes/WebAuthn.php';
        require_once APP_ROOT . '/includes/StudentApi.php';

        // 1. verifyClientData validation guards
        $badClientInputs = [
            ['not-json', 'webauthn.create', 'ch1', 'Data klien'],
            [json_encode(['type' => 'webauthn.get']), 'webauthn.create', 'ch1', 'Tipe respons'],
            [json_encode(['type' => 'webauthn.create', 'challenge' => 'wrong']), 'webauthn.create', 'ch1', 'Challenge'],
            [json_encode(['type' => 'webauthn.create', 'challenge' => 'ch1', 'origin' => 'https://evil.attacker']), 'webauthn.create', 'ch1', 'Origin'],
        ];
        foreach ($badClientInputs as [$raw, $expectedType, $challenge, $needle]) {
            try {
                DlsWebAuthn::verifyClientData($raw, $expectedType, $challenge);
                $this->fail("Expected RuntimeException containing {$needle}");
            } catch (RuntimeException $e) {
                $this->assertStringContainsString($needle, $e->getMessage());
            }
        }

        // 2. verifyRegistration binary structure guards (CBOR map {'authData': bstr})
        $_SERVER['HTTP_HOST'] = '127.0.0.1:8082';
        $validClientB64 = $this->b64u((string) json_encode([
            'type' => 'webauthn.create',
            'challenge' => 'ch-reg-1',
            'origin' => 'http://127.0.0.1:8082',
        ]));

        $cborAuthData = static fn (string $authData): string =>
            "\xa1" . "\x68" . 'authData' . "\x58" . chr(strlen($authData)) . $authData;

        // Invalid base64url
        try {
            DlsWebAuthn::verifyRegistration('***', $validClientB64, 'ch-reg-1', '127.0.0.1');
            $this->fail('Expected base64 error');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('Payload registrasi', $e->getMessage());
        }

        // Missing authData key
        try {
            DlsWebAuthn::verifyRegistration($this->b64u("\xa0"), $validClientB64, 'ch-reg-1', '127.0.0.1');
            $this->fail('Expected structure error');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('attestationObject', $e->getMessage());
        }

        // Too short authData (< 55 bytes)
        $shortAuth = str_repeat("\x00", 20);
        try {
            DlsWebAuthn::verifyRegistration($this->b64u("\xa1\x68authData\x54" . $shortAuth), $validClientB64, 'ch-reg-1', '127.0.0.1');
            $this->fail('Expected short authData error');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('terlalu pendek', $e->getMessage());
        }

        // RP ID mismatch
        $badRpAuth = str_repeat("\x11", 32) . "\x45" . str_repeat("\x00", 22);
        try {
            DlsWebAuthn::verifyRegistration($this->b64u($cborAuthData($badRpAuth)), $validClientB64, 'ch-reg-1', '127.0.0.1');
            $this->fail('Expected RP mismatch');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('RP ID', $e->getMessage());
        }

        // Missing UP, UV, AT flags and invalid credential length
        $rpHash = hash('sha256', '127.0.0.1', true);
        foreach ([
            [0x00, 'User Present'],
            [0x01, 'User Verification'],
            [0x05, 'kredensial perangkat'],
            [0x45, 'Panjang ID kredensial'],
        ] as [$flags, $needle]) {
            $tail = pack('N', 1) . str_repeat("\x00", 16) . pack('n', 99);
            $auth = $rpHash . chr($flags) . $tail;
            try {
                DlsWebAuthn::verifyRegistration($this->b64u($cborAuthData($auth)), $validClientB64, 'ch-reg-1', '127.0.0.1');
                $this->fail("Expected {$needle} error");
            } catch (RuntimeException $e) {
                $this->assertStringContainsString($needle, $e->getMessage());
            }
        }

        // 3. PublishedCourse URL normalization & Quiz timer validation
        $this->assertSame('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', resolveCourseMaterialDisplayUrl('video', 'https://youtu.be/dQw4w9WgXcQ'));
        $this->assertSame('https://www.youtube-nocookie.com/embed/abc12345', resolveCourseMaterialDisplayUrl('video', 'https://www.youtube.com/embed/abc12345'));
        $this->assertSame('https://example.test/doc', resolveCourseMaterialDisplayUrl('link', 'https://example.test/doc'));

        try {
            apiValidateStudentQuizTimer('not-a-uuid', 1);
            $this->fail('Expected invalid quiz session');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('tidak valid', $e->getMessage());
        }
    }
}
