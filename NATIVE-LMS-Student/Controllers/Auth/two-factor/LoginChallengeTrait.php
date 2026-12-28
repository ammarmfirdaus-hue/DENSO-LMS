<?php

declare(strict_types=1);

// Login-time 2FA challenge verification handlers (Email OTP & WebAuthn passkey assertion).
trait TwoFactorLoginChallengeTrait
{
    private const ERR_EXPIRED_WEBAUTHN = 'Sesi login 2FA kedaluwarsa. Silakan masuk kembali.';
    private const MSG_TOO_MANY_ATTEMPTS = 'Terlalu banyak percobaan gagal. Akun dikunci selama ';
    private const UNIT_MINUTES = ' menit.';

    // Validates CSRF, active pending 2FA session, expected method, active student row, and lockout status.
    private function guardPending2faPost(string $expectedMethod, string $expiredMsg, string $lockedMsg): array
    {
        startAppSession();
        if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !verifyCsrf()) {
            jsonResponse(['error' => 'Permintaan tidak valid.'], 403);
        }
        $pending = $this->requirePending2fa();
        $methodMatches = ($pending['method'] ?? 'webauthn') === $expectedMethod;
        if (!$pending || !$methodMatches) {
            jsonResponse(['error' => $expiredMsg, 'expired' => true], 401);
        }
        $studentId = (int) $pending['claims']['student_id'];
        $pdo = db();
        $row = $this->loadStudent2faRow($studentId);
        if (!$row || $row['status'] !== 'active') {
            jsonResponse(['error' => 'Akun tidak aktif.', 'expired' => true], 401);
        }
        $lock = DlsWebAuthn::getLockoutState($row);
        if ($lock['locked']) {
            jsonResponse(['error' => $lockedMsg, 'lockout' => $lock], 429);
        }
        return [$pending, $studentId, $pdo, $row, $lock];
    }

    // Renders the post-login 2FA verification gate matching the active method ('webauthn' or 'email_otp').
    public function verifyPage(): void
    {
        $pending = $this->requirePending2fa();
        if (!$pending) {
            redirectTo(APP_BASE_PATH . '/?route=/login&error=timeout', 303);
        }
        $studentId = (int) $pending['claims']['student_id'];
        $row = $this->loadStudent2faRow($studentId);
        if (!$row || $row['status'] !== 'active') {
            unset($_SESSION['pending_2fa']);
            redirectTo(APP_BASE_PATH . '/?route=/login&error=unauthorized', 303);
        }
        $method = (string) ($pending['method'] ?? ($row['two_factor_method'] ?? 'webauthn'));
        if (!in_array($method, ['webauthn', 'email_otp'], true)) {
            $method = 'webauthn';
        }
        $lock = DlsWebAuthn::getLockoutState($row);
        $resendCooldown = $method === 'email_otp'
            ? DlsEmailOtp2FA::resendRemainingSeconds(db(), $studentId, 'login')
            : 0;

        $this->view('DX_LMS_M_Auth_2FA_Verify', [
            'csrf_token' => csrfToken(),
            'student_name' => (string) ($row['fullname'] ?? 'Student'),
            'student_npk' => (string) ($row['npk'] ?? ''),
            'method' => $method,
            'masked_email' => DlsEmailOtp2FA::maskEmail((string) ($row['email'] ?? '')),
            'resend_cooldown' => $resendCooldown,
            'otp_error' => (string) ($pending['otp_error'] ?? ''),
            'lockout' => $lock,
        ]);
    }

    // Resends a 6-digit login OTP email during pending 2FA verification (60s cooldown).
    public function emailResend(): void
    {
        [, $studentId, $pdo, $row] = $this->guardPending2faPost(
            'email_otp',
            'Sesi login OTP kedaluwarsa. Silakan masuk kembali.',
            'Verifikasi masih dikunci sementara.'
        );
        try {
            $sent = DlsEmailOtp2FA::issueAndSend($pdo, $row, 'login');
            unset($_SESSION['pending_2fa']['otp_error']);
            jsonResponse(['ok' => true] + $sent);
        } catch (Throwable $e) {
            $cooldown = DlsEmailOtp2FA::resendRemainingSeconds($pdo, $studentId, 'login');
            jsonResponse(['error' => $e->getMessage(), 'cooldown_seconds' => $cooldown], 429);
        }
    }

    // Verifies the 6-digit login OTP code; applies progressive lockout on repeated failures.
    public function emailVerify(): void
    {
        [$pending, $studentId, $pdo] = $this->guardPending2faPost(
            'email_otp',
            'Sesi login OTP kedaluwarsa. Silakan masuk kembali.',
            'Verifikasi OTP masih dikunci sementara.'
        );

        $body = $this->readJsonBody();
        $code = trim((string) ($body['code'] ?? ''));
        if (!preg_match('/^\d{6}$/', $code)) {
            jsonResponse(['error' => 'Masukkan 6 digit angka kode OTP.'], 400);
        }

        if (!DlsEmailOtp2FA::verifyAndConsume($pdo, $studentId, $code, 'login')) {
            $next = DlsWebAuthn::recordFailure($pdo, $studentId);
            $msg = $next['locked']
                ? self::MSG_TOO_MANY_ATTEMPTS . $next['lockout_minutes'] . self::UNIT_MINUTES
                : 'Kode OTP salah atau sudah kedaluwarsa. Sisa percobaan: ' . $next['attempts_left'] . '.';
            jsonResponse(['error' => $msg, 'lockout' => $next], $next['locked'] ? 429 : 401);
        }

        $redirect = $this->completePendingLogin($pending, $studentId);
        jsonResponse(['ok' => true, 'redirect' => $redirect]);
    }

    // Returns WebAuthn authentication options for pending fingerprint 2FA login.
    public function assertOptions(): void
    {
        [, $studentId, $pdo, , $lock] = $this->guardPending2faPost(
            'webauthn',
            self::ERR_EXPIRED_WEBAUTHN,
            'Akses verifikasi dikunci sementara karena gagal berulang.'
        );

        $stmt = $pdo->prepare('SELECT credential_id, transports FROM student_webauthn_credentials WHERE student_id = :id ORDER BY id ASC');
        $stmt->execute(['id' => $studentId]);
        $creds = $stmt->fetchAll();
        if (!$creds) {
            jsonResponse(['error' => 'Tidak ada perangkat sidik jari terdaftar. Hubungi Admin.'], 400);
        }

        $challenge = DlsWebAuthn::generateChallenge();
        $_SESSION['webauthn_auth_challenge'] = $challenge;
        $_SESSION['webauthn_auth_challenge_at'] = time();

        $allowCredentials = [];
        foreach ($creds as $c) {
            $item = ['type' => 'public-key', 'id' => (string) $c['credential_id']];
            $transports = array_values(array_filter(array_map('trim', explode(',', (string) ($c['transports'] ?? '')))));
            if ($transports) {
                $item['transports'] = $transports;
            }
            $allowCredentials[] = $item;
        }

        jsonResponse([
            'publicKey' => [
                'challenge' => $challenge,
                'rpId' => DlsWebAuthn::rpId(),
                'timeout' => 60000,
                'userVerification' => 'required',
                'allowCredentials' => $allowCredentials,
            ],
            'lockout' => $lock,
        ]);
    }

    // Verifies WebAuthn assertion signature and handles failure lockout transitions.
    private function authenticateWebAuthnAssertion(PDO $pdo, int $studentId, array $body, string $expectedChallenge): int
    {
        $credId = trim((string) ($body['id'] ?? ''));
        $cStmt = $pdo->prepare(
            'SELECT id, public_key_pem, sign_count FROM student_webauthn_credentials
             WHERE student_id = :sid AND credential_id = :cid LIMIT 1'
        );
        $cStmt->execute(['sid' => $studentId, 'cid' => $credId]);
        $cred = $cStmt->fetch();

        if (!$cred) {
            $next = DlsWebAuthn::recordFailure($pdo, $studentId);
            $msg = $next['locked']
                ? 'Perangkat tidak dikenali & terlalu banyak percobaan gagal. Dikunci selama ' . $next['lockout_minutes'] . self::UNIT_MINUTES
                : 'Perangkat sidik jari tidak dikenali. Sisa percobaan: ' . $next['attempts_left'] . '.';
            jsonResponse(['error' => $msg, 'lockout' => $next], $next['locked'] ? 429 : 401);
        }

        try {
            $newCount = DlsWebAuthn::verifyAssertion(
                [
                    'authenticatorData' => (string) ($body['authenticatorData'] ?? ''),
                    'clientDataJSON' => (string) ($body['clientDataJSON'] ?? ''),
                    'signature' => (string) ($body['signature'] ?? ''),
                ],
                $expectedChallenge,
                (string) $cred['public_key_pem'],
                (int) $cred['sign_count'],
                DlsWebAuthn::rpId(),
                true
            );
        } catch (Throwable $e) {
            $next = DlsWebAuthn::recordFailure($pdo, $studentId);
            $msg = $next['locked']
                ? 'Terlalu banyak percobaan gagal. Verifikasi dikunci selama ' . $next['lockout_minutes'] . self::UNIT_MINUTES
                : ($e->getMessage() . ' Sisa percobaan: ' . $next['attempts_left'] . '.');
            jsonResponse(['error' => $msg, 'lockout' => $next], $next['locked'] ? 429 : 401);
        }

        $pdo->prepare('UPDATE student_webauthn_credentials SET sign_count = :cnt, last_used_at = UTC_TIMESTAMP() WHERE id = :id')
            ->execute(['cnt' => $newCount, 'id' => (int) $cred['id']]);
        return (int) $cred['id'];
    }

    // Verifies WebAuthn assertion signature; enforces progressive exponential lockout on repeated failures.
    public function verifyAssertion(): void
    {
        [$pending, $studentId, $pdo] = $this->guardPending2faPost(
            'webauthn',
            self::ERR_EXPIRED_WEBAUTHN,
            'Verifikasi sidik jari masih dikunci sementara.'
        );

        $body = $this->readJsonBody();
        $expectedChallenge = (string) ($_SESSION['webauthn_auth_challenge'] ?? '');
        $challengeAt = (int) ($_SESSION['webauthn_auth_challenge_at'] ?? 0);
        unset($_SESSION['webauthn_auth_challenge'], $_SESSION['webauthn_auth_challenge_at']);

        if (!empty($body['failed'])) {
            $next = DlsWebAuthn::recordFailure($pdo, $studentId);
            $msg = $next['locked']
                ? self::MSG_TOO_MANY_ATTEMPTS . $next['lockout_minutes'] . self::UNIT_MINUTES
                : 'Verifikasi sidik jari gagal. Sisa percobaan sebelum kunci sementara: ' . $next['attempts_left'] . '.';
            jsonResponse(['error' => $msg, 'lockout' => $next], $next['locked'] ? 429 : 401);
        }

        if ($expectedChallenge === '' || (time() - $challengeAt) > 120) {
            jsonResponse(['error' => 'Challenge verifikasi kedaluwarsa. Silakan coba lagi.'], 400);
        }

        $this->authenticateWebAuthnAssertion($pdo, $studentId, $body, $expectedChallenge);
        $redirect = $this->completePendingLogin($pending, $studentId);
        jsonResponse(['ok' => true, 'redirect' => $redirect]);
    }

    public function cancel(): void
    {
        startAppSession();
        destroyStudentSessionAndCookies();
        redirectTo(APP_BASE_PATH . '/?route=/login', 303);
    }
}
