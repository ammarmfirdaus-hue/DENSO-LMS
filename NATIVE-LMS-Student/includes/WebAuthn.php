<?php

declare(strict_types=1);

require_once __DIR__ . '/DlsExceptions.php';
require_once __DIR__ . '/webauthn/WebAuthnCrypto.php';

/**
 * Pure-PHP WebAuthn (FIDO2) verifier & progressive exponential lockout engine.
 * Supports ES256 (ECDSA P-256 SHA-256) and RS256 (RSA SHA-256) using ext-openssl.
 */
class DlsWebAuthn
{
    public const MAX_ATTEMPTS_PER_WINDOW = 3;
    public const BASE_LOCKOUT_MINUTES = 5;
    public const MAX_LOCKOUT_MINUTES = 1440; // 24 hours cap

    public static function base64UrlEncode(string $bin): string
    {
        return rtrim(strtr(base64_encode($bin), '+/', '-_'), '=');
    }

    public static function base64UrlDecode(string $b64): ?string
    {
        $b64 = trim($b64);
        if ($b64 === '' || !preg_match('/^[A-Za-z0-9_-]+$/D', $b64)) {
            return null;
        }
        $pad = (4 - (strlen($b64) % 4)) % 4;
        $decoded = base64_decode(strtr($b64, '-_', '+/') . str_repeat('=', $pad), true);
        return $decoded === false ? null : $decoded;
    }

    public static function generateChallenge(): string
    {
        return self::base64UrlEncode(random_bytes(32));
    }

    // Derives the Relying Party ID (hostname without port) matching the active request/config.
    public static function rpId(): string
    {
        $host = (string) ($_SERVER['HTTP_HOST'] ?? '');
        if ($host !== '') {
            $parsedHost = parse_url('https://' . $host, PHP_URL_HOST);
            if (is_string($parsedHost) && $parsedHost !== '') {
                return strtolower($parsedHost);
            }
        }
        $appHost = parse_url(APP_URL, PHP_URL_HOST);
        return is_string($appHost) && $appHost !== '' ? strtolower($appHost) : '127.0.0.1';
    }

    // Builds allowed origins for WebAuthn clientDataJSON verification.
    public static function allowedOrigins(): array
    {
        $origins = [];
        $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
        $host = trim((string) ($_SERVER['HTTP_HOST'] ?? ''));
        if ($host !== '') {
            $origins[] = strtolower($scheme . '://' . $host);
        }
        $appParts = parse_url(APP_URL);
        if (isset($appParts['scheme'], $appParts['host'])) {
            $port = isset($appParts['port']) ? ':' . $appParts['port'] : '';
            $origins[] = strtolower($appParts['scheme'] . '://' . $appParts['host'] . $port);
        }
        return array_values(array_unique($origins));
    }

    // Validates clientDataJSON type, constant-time challenge match, and allowed origin.
    public static function verifyClientData(string $clientDataJsonRaw, string $expectedType, string $expectedChallenge): array
    {
        $clientData = json_decode($clientDataJsonRaw, true);
        if (!is_array($clientData)) {
            throw new DlsWebAuthnException('Data klien WebAuthn tidak valid.');
        }
        if (($clientData['type'] ?? '') !== $expectedType) {
            throw new DlsWebAuthnException('Tipe respons WebAuthn tidak sesuai.');
        }
        $receivedChallenge = (string) ($clientData['challenge'] ?? '');
        if ($receivedChallenge === '' || !hash_equals($expectedChallenge, $receivedChallenge)) {
            throw new DlsWebAuthnException('Challenge keamanan tidak cocok atau kedaluwarsa.');
        }
        $origin = strtolower(rtrim((string) ($clientData['origin'] ?? ''), '/'));
        if ($origin === '' || !in_array($origin, self::allowedOrigins(), true)) {
            throw new DlsWebAuthnException('Origin permintaan WebAuthn tidak diizinkan.');
        }
        return $clientData;
    }

    /**
     * Parses and validates a WebAuthn registration attestationObject, returning
     * credentialId (base64url), publicKeyPem, coseAlg, and signCount.
     */
    public static function verifyRegistration(
        string $attestationObjectB64,
        string $clientDataJsonB64,
        string $expectedChallenge,
        string $rpId,
        bool $requireUserVerification = true
    ): array {
        $clientDataJson = self::base64UrlDecode($clientDataJsonB64);
        $attestationBin = self::base64UrlDecode($attestationObjectB64);
        if ($clientDataJson === null || $attestationBin === null) {
            throw new DlsWebAuthnException('Payload registrasi biometrik tidak valid.');
        }

        self::verifyClientData($clientDataJson, 'webauthn.create', $expectedChallenge);

        $offset = 0;
        $attObj = DlsWebAuthnCrypto::cborDecode($attestationBin, $offset);
        if (!is_array($attObj) || !isset($attObj['authData']) || !is_string($attObj['authData'])) {
            throw new DlsWebAuthnException('Struktur attestationObject tidak dapat dibaca.');
        }

        $authData = $attObj['authData'];
        if (strlen($authData) < 55) {
            throw new DlsWebAuthnException('Authenticator data terlalu pendek.');
        }

        $rpIdHash = substr($authData, 0, 32);
        if (!hash_equals(hash('sha256', $rpId, true), $rpIdHash)) {
            throw new DlsWebAuthnException('Domain RP ID tidak cocok.');
        }

        $flags = ord($authData[32]);
        $userPresent = ($flags & 0x01) !== 0;
        $userVerified = ($flags & 0x04) !== 0;
        $attestedCredData = ($flags & 0x40) !== 0;

        if (!$userPresent) {
            throw new DlsWebAuthnException('Kehadiran pengguna (User Present) tidak terverifikasi.');
        }
        if ($requireUserVerification && !$userVerified) {
            throw new DlsWebAuthnException('Verifikasi sidik jari/biometrik (User Verification) wajib dilakukan.');
        }
        if (!$attestedCredData) {
            throw new DlsWebAuthnException('Data kredensial perangkat tidak ditemukan.');
        }

        $signCount = unpack('N', substr($authData, 33, 4))[1];
        // Skip 16-byte AAGUID (bytes 37..52), read 2-byte big-endian credential ID length.
        $credIdLen = unpack('n', substr($authData, 53, 2))[1];
        if ($credIdLen < 1 || strlen($authData) < 55 + $credIdLen) {
            throw new DlsWebAuthnException('Panjang ID kredensial tidak valid.');
        }
        $credIdBin = substr($authData, 55, $credIdLen);
        $coseKeyBin = substr($authData, 55 + $credIdLen);

        $coseOffset = 0;
        $coseKey = DlsWebAuthnCrypto::cborDecode($coseKeyBin, $coseOffset);
        if (!is_array($coseKey)) {
            throw new DlsWebAuthnException('Kunci publik perangkat tidak valid.');
        }

        [$pem, $alg] = DlsWebAuthnCrypto::coseKeyToPem($coseKey);

        return [
            'credential_id' => self::base64UrlEncode($credIdBin),
            'public_key_pem' => $pem,
            'cose_alg' => $alg,
            'sign_count' => (int) $signCount,
        ];
    }

    /**
     * Verifies a WebAuthn authentication assertion signature, challenge, RP ID, UV flag,
     * and returns the updated signCount.
     */
    public static function verifyAssertion(
        array $assertion,
        string $expectedChallenge,
        string $publicKeyPem,
        int $storedSignCount,
        string $rpId,
        bool $requireUserVerification = true
    ): int {
        $authData = self::base64UrlDecode((string) ($assertion['authenticatorData'] ?? ''));
        $clientDataJson = self::base64UrlDecode((string) ($assertion['clientDataJSON'] ?? ''));
        $signature = self::base64UrlDecode((string) ($assertion['signature'] ?? ''));
        if ($authData === null || $clientDataJson === null || $signature === null) {
            throw new DlsWebAuthnException('Payload verifikasi sidik jari tidak lengkap.');
        }

        self::verifyClientData($clientDataJson, 'webauthn.get', $expectedChallenge);

        if (strlen($authData) < 37) {
            throw new DlsWebAuthnException('Authenticator data tidak valid.');
        }
        $rpIdHash = substr($authData, 0, 32);
        if (!hash_equals(hash('sha256', $rpId, true), $rpIdHash)) {
            throw new DlsWebAuthnException('Domain RP ID tidak cocok.');
        }
        $flags = ord($authData[32]);
        if (($flags & 0x01) === 0) {
            throw new DlsWebAuthnException('Kehadiran pengguna tidak terverifikasi.');
        }
        if ($requireUserVerification && ($flags & 0x04) === 0) {
            throw new DlsWebAuthnException('Verifikasi sidik jari wajib diselesaikan.');
        }

        $signCount = unpack('N', substr($authData, 33, 4))[1];
        if ($storedSignCount > 0 && $signCount > 0 && $signCount <= $storedSignCount) {
            throw new DlsWebAuthnException('Terdeteksi anomali counter perangkat (duplikasi kredensial).');
        }

        $signedData = $authData . hash('sha256', $clientDataJson, true);
        $verify = openssl_verify($signedData, $signature, $publicKeyPem, OPENSSL_ALGO_SHA256);
        if ($verify !== 1) {
            throw new DlsWebAuthnException('Tanda tangan biometrik tidak valid.');
        }

        return (int) $signCount;
    }

    /**
     * Returns lockout status for a student_accounts row:
     * locked (bool), remaining_seconds (int), lockout_level (int), failed_attempts (int).
     */
    public static function getLockoutState(array $row): array
    {
        $lockedUntilRaw = (string) ($row['two_factor_locked_until'] ?? '');
        $lockedUntilTs = $lockedUntilRaw !== '' ? (int) strtotime($lockedUntilRaw . ' UTC') : 0;
        $remaining = max(0, $lockedUntilTs - time());
        return [
            'locked' => $remaining > 0,
            'remaining_seconds' => $remaining,
            'lockout_level' => (int) ($row['two_factor_lockout_level'] ?? 0),
            'failed_attempts' => (int) ($row['two_factor_failed_attempts'] ?? 0),
            'max_attempts' => self::MAX_ATTEMPTS_PER_WINDOW,
        ];
    }

    /**
     * Calculates progressive lockout minutes:
     * Level 1 = 5m, Level 2 = 10m, Level 3 = 20m, Level 4 = 40m, ... capped at 24h.
     */
    public static function calculateLockoutMinutes(int $level): int
    {
        $safeLevel = max(1, min(10, $level));
        return min(self::MAX_LOCKOUT_MINUTES, self::BASE_LOCKOUT_MINUTES * (2 ** ($safeLevel - 1)));
    }

    /**
     * Records a failed 2FA verification attempt atomically in MySQL.
     * Triggers progressive lockout every MAX_ATTEMPTS_PER_WINDOW failures.
     */
    public static function recordFailure(PDO $pdo, int $studentId): array
    {
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare('SELECT two_factor_failed_attempts, two_factor_lockout_level, two_factor_locked_until FROM student_accounts WHERE student_id = :id FOR UPDATE');
            $stmt->execute(['id' => $studentId]);
            $row = $stmt->fetch();
            if (!$row) {
                $pdo->rollBack();
                return ['locked' => false, 'remaining_seconds' => 0, 'lockout_level' => 0, 'failed_attempts' => 0, 'max_attempts' => self::MAX_ATTEMPTS_PER_WINDOW];
            }

            $attempts = (int) ($row['two_factor_failed_attempts'] ?? 0) + 1;
            $level = (int) ($row['two_factor_lockout_level'] ?? 0);
            $lockedUntil = null;
            $justLocked = false;
            $lockMinutes = 0;

            if ($attempts >= self::MAX_ATTEMPTS_PER_WINDOW) {
                $level += 1;
                $lockMinutes = self::calculateLockoutMinutes($level);
                $lockedUntil = gmdate('Y-m-d H:i:s', time() + ($lockMinutes * 60));
                $attempts = 0;
                $justLocked = true;
            }

            $upd = $pdo->prepare(
                'UPDATE student_accounts
                 SET two_factor_failed_attempts = :attempts,
                     two_factor_lockout_level = :level,
                     two_factor_locked_until = :locked_until
                 WHERE student_id = :id'
            );
            $upd->execute([
                'attempts' => $attempts,
                'level' => $level,
                'locked_until' => $lockedUntil,
                'id' => $studentId,
            ]);
            $pdo->commit();

            return [
                'locked' => $justLocked,
                'lockout_minutes' => $lockMinutes,
                'remaining_seconds' => $justLocked ? ($lockMinutes * 60) : 0,
                'lockout_level' => $level,
                'failed_attempts' => $attempts,
                'attempts_left' => $justLocked ? 0 : (self::MAX_ATTEMPTS_PER_WINDOW - $attempts),
                'max_attempts' => self::MAX_ATTEMPTS_PER_WINDOW,
            ];
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    // Resets all 2FA failure and lockout counters upon successful biometric verification.
    public static function resetLockout(PDO $pdo, int $studentId): void
    {
        $pdo->prepare(
            'UPDATE student_accounts
             SET two_factor_failed_attempts = 0,
                 two_factor_lockout_level = 0,
                 two_factor_locked_until = NULL
             WHERE student_id = :id'
        )->execute(['id' => $studentId]);
    }
}
