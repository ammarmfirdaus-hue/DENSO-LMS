<?php
declare(strict_types=1);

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
            throw new RuntimeException('Data klien WebAuthn tidak valid.');
        }
        if (($clientData['type'] ?? '') !== $expectedType) {
            throw new RuntimeException('Tipe respons WebAuthn tidak sesuai.');
        }
        $receivedChallenge = (string) ($clientData['challenge'] ?? '');
        if ($receivedChallenge === '' || !hash_equals($expectedChallenge, $receivedChallenge)) {
            throw new RuntimeException('Challenge keamanan tidak cocok atau kedaluwarsa.');
        }
        $origin = strtolower(rtrim((string) ($clientData['origin'] ?? ''), '/'));
        if ($origin === '' || !in_array($origin, self::allowedOrigins(), true)) {
            throw new RuntimeException('Origin permintaan WebAuthn tidak diizinkan.');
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
            throw new RuntimeException('Payload registrasi biometrik tidak valid.');
        }

        self::verifyClientData($clientDataJson, 'webauthn.create', $expectedChallenge);

        $offset = 0;
        $attObj = self::cborDecode($attestationBin, $offset);
        if (!is_array($attObj) || !isset($attObj['authData']) || !is_string($attObj['authData'])) {
            throw new RuntimeException('Struktur attestationObject tidak dapat dibaca.');
        }

        $authData = $attObj['authData'];
        if (strlen($authData) < 55) {
            throw new RuntimeException('Authenticator data terlalu pendek.');
        }

        $rpIdHash = substr($authData, 0, 32);
        if (!hash_equals(hash('sha256', $rpId, true), $rpIdHash)) {
            throw new RuntimeException('Domain RP ID tidak cocok.');
        }

        $flags = ord($authData[32]);
        $userPresent = ($flags & 0x01) !== 0;
        $userVerified = ($flags & 0x04) !== 0;
        $attestedCredData = ($flags & 0x40) !== 0;

        if (!$userPresent) {
            throw new RuntimeException('Kehadiran pengguna (User Present) tidak terverifikasi.');
        }
        if ($requireUserVerification && !$userVerified) {
            throw new RuntimeException('Verifikasi sidik jari/biometrik (User Verification) wajib dilakukan.');
        }
        if (!$attestedCredData) {
            throw new RuntimeException('Data kredensial perangkat tidak ditemukan.');
        }

        $signCount = unpack('N', substr($authData, 33, 4))[1];
        // Skip 16-byte AAGUID (bytes 37..52), read 2-byte big-endian credential ID length.
        $credIdLen = unpack('n', substr($authData, 53, 2))[1];
        if ($credIdLen < 1 || strlen($authData) < 55 + $credIdLen) {
            throw new RuntimeException('Panjang ID kredensial tidak valid.');
        }
        $credIdBin = substr($authData, 55, $credIdLen);
        $coseKeyBin = substr($authData, 55 + $credIdLen);

        $coseOffset = 0;
        $coseKey = self::cborDecode($coseKeyBin, $coseOffset);
        if (!is_array($coseKey)) {
            throw new RuntimeException('Kunci publik perangkat tidak valid.');
        }

        [$pem, $alg] = self::coseKeyToPem($coseKey);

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
        string $authenticatorDataB64,
        string $clientDataJsonB64,
        string $signatureB64,
        string $expectedChallenge,
        string $publicKeyPem,
        int $storedSignCount,
        string $rpId,
        bool $requireUserVerification = true
    ): int {
        $authData = self::base64UrlDecode($authenticatorDataB64);
        $clientDataJson = self::base64UrlDecode($clientDataJsonB64);
        $signature = self::base64UrlDecode($signatureB64);
        if ($authData === null || $clientDataJson === null || $signature === null) {
            throw new RuntimeException('Payload verifikasi sidik jari tidak lengkap.');
        }

        self::verifyClientData($clientDataJson, 'webauthn.get', $expectedChallenge);

        if (strlen($authData) < 37) {
            throw new RuntimeException('Authenticator data tidak valid.');
        }
        $rpIdHash = substr($authData, 0, 32);
        if (!hash_equals(hash('sha256', $rpId, true), $rpIdHash)) {
            throw new RuntimeException('Domain RP ID tidak cocok.');
        }
        $flags = ord($authData[32]);
        if (($flags & 0x01) === 0) {
            throw new RuntimeException('Kehadiran pengguna tidak terverifikasi.');
        }
        if ($requireUserVerification && ($flags & 0x04) === 0) {
            throw new RuntimeException('Verifikasi sidik jari wajib diselesaikan.');
        }

        $signCount = unpack('N', substr($authData, 33, 4))[1];
        if ($storedSignCount > 0 && $signCount > 0 && $signCount <= $storedSignCount) {
            throw new RuntimeException('Terdeteksi anomali counter perangkat (duplikasi kredensial).');
        }

        $signedData = $authData . hash('sha256', $clientDataJson, true);
        $verify = openssl_verify($signedData, $signature, $publicKeyPem, OPENSSL_ALGO_SHA256);
        if ($verify !== 1) {
            throw new RuntimeException('Tanda tangan biometrik tidak valid.');
        }

        return (int) $signCount;
    }

    // Converts a COSE_Key map (ES256 P-256 or RS256) into a standard X.509 SPKI PEM public key.
    private static function coseKeyToPem(array $cose): array
    {
        $kty = (int) ($cose[1] ?? 0);
        $alg = (int) ($cose[3] ?? 0);

        if ($kty === 2 && ($alg === -7 || $alg === 0)) {
            // EC2 P-256
            $crv = (int) ($cose[-1] ?? 0);
            $x = $cose[-2] ?? null;
            $y = $cose[-3] ?? null;
            if ($crv !== 1 || !is_string($x) || !is_string($y) || strlen($x) !== 32 || strlen($y) !== 32) {
                throw new RuntimeException('Parameter kunci publik ES256 (P-256) tidak valid.');
            }
            $uncompressedPoint = "\x04" . $x . $y;
            // Fixed ASN.1 DER SubjectPublicKeyInfo header for EC id-ecPublicKey + prime256v1
            $derHeader = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200');
            $der = $derHeader . $uncompressedPoint;
            return [self::derToPem($der, 'PUBLIC KEY'), -7];
        }

        if ($kty === 3 && ($alg === -257 || $alg === 0)) {
            // RSA RS256
            $n = $cose[-1] ?? null;
            $e = $cose[-2] ?? null;
            if (!is_string($n) || !is_string($e)) {
                throw new RuntimeException('Parameter kunci publik RS256 tidak valid.');
            }
            $rsaPub = self::asn1Seq(self::asn1Int($n) . self::asn1Int($e));
            $algId = self::asn1Seq(hex2bin('06092a864886f70d0101010500')); // rsaEncryption + NULL
            $bitString = "\x03" . self::asn1Len(strlen($rsaPub) + 1) . "\x00" . $rsaPub;
            $der = self::asn1Seq($algId . $bitString);
            return [self::derToPem($der, 'PUBLIC KEY'), -257];
        }

        throw new RuntimeException('Algoritma kunci publik belum didukung (gunakan ES256 atau RS256).');
    }

    private static function derToPem(string $der, string $label): string
    {
        return "-----BEGIN {$label}-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END {$label}-----\n";
    }

    private static function asn1Len(int $len): string
    {
        if ($len < 0x80) return chr($len);
        $bin = ltrim(pack('N', $len), "\x00");
        return chr(0x80 | strlen($bin)) . $bin;
    }

    private static function asn1Seq(string $data): string
    {
        return "\x30" . self::asn1Len(strlen($data)) . $data;
    }

    private static function asn1Int(string $bytes): string
    {
        $bytes = ltrim($bytes, "\x00");
        if ($bytes === '' || (ord($bytes[0]) & 0x80) !== 0) {
            $bytes = "\x00" . $bytes;
        }
        return "\x02" . self::asn1Len(strlen($bytes)) . $bytes;
    }

    // Minimal RFC 8949 CBOR decoder covering WebAuthn attestation & COSE key types.
    private static function cborDecode(string $data, int &$offset): mixed
    {
        $len = strlen($data);
        if ($offset >= $len) {
            throw new RuntimeException('Data CBOR terpotong.');
        }
        $initial = ord($data[$offset++]);
        $major = $initial >> 5;
        $info = $initial & 0x1F;

        $readLen = static function (int $add) use ($data, &$offset, $len): int {
            if ($add < 24) return $add;
            if ($add === 24) {
                if ($offset + 1 > $len) throw new RuntimeException('CBOR uint8 terpotong.');
                return ord($data[$offset++]);
            }
            if ($add === 25) {
                if ($offset + 2 > $len) throw new RuntimeException('CBOR uint16 terpotong.');
                $val = unpack('n', substr($data, $offset, 2))[1];
                $offset += 2;
                return $val;
            }
            if ($add === 26) {
                if ($offset + 4 > $len) throw new RuntimeException('CBOR uint32 terpotong.');
                $val = unpack('N', substr($data, $offset, 4))[1];
                $offset += 4;
                return $val;
            }
            if ($add === 27) {
                if ($offset + 8 > $len) throw new RuntimeException('CBOR uint64 terpotong.');
                $val = unpack('J', substr($data, $offset, 8))[1];
                $offset += 8;
                return $val;
            }
            throw new RuntimeException('Encoding panjang CBOR tidak didukung.');
        };

        return match ($major) {
            0 => $readLen($info),
            1 => -1 - $readLen($info),
            2 => (static function () use ($data, &$offset, $info, $readLen, $len): string {
                $n = $readLen($info);
                if ($offset + $n > $len) throw new RuntimeException('CBOR bstr terpotong.');
                $out = substr($data, $offset, $n);
                $offset += $n;
                return $out;
            })(),
            3 => (static function () use ($data, &$offset, $info, $readLen, $len): string {
                $n = $readLen($info);
                if ($offset + $n > $len) throw new RuntimeException('CBOR tstr terpotong.');
                $out = substr($data, $offset, $n);
                $offset += $n;
                return $out;
            })(),
            4 => (static function () use ($data, &$offset, $info, $readLen): array {
                $n = $readLen($info);
                $arr = [];
                for ($i = 0; $i < $n; $i++) $arr[] = self::cborDecode($data, $offset);
                return $arr;
            })(),
            5 => (static function () use ($data, &$offset, $info, $readLen): array {
                $n = $readLen($info);
                $map = [];
                for ($i = 0; $i < $n; $i++) {
                    $k = self::cborDecode($data, $offset);
                    $v = self::cborDecode($data, $offset);
                    $map[$k] = $v;
                }
                return $map;
            })(),
            7 => match ($info) {
                20 => false,
                21 => true,
                22 => null,
                23 => null,
                default => null,
            },
            default => throw new RuntimeException('Tipe data CBOR tidak didukung.'),
        };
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
            if ($pdo->inTransaction()) $pdo->rollBack();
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

