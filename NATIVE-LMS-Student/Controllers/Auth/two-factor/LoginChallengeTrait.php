<?php

declare(strict_types=1);

// Login-time Email OTP 2FA challenge verification handlers.
trait TwoFactorLoginChallengeTrait
{
    private const MSG_TOO_MANY_ATTEMPTS = 'Terlalu banyak percobaan gagal. Akun dikunci selama ';
    private const UNIT_MINUTES = ' menit.';

    // Validates CSRF, active pending 2FA session, email_otp method, active student row, and lockout status.
    private function guardPending2faPost(string $expiredMsg, string $lockedMsg): array
    {
        startAppSession();
        if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !verifyCsrf()) {
            jsonResponse(['error' => 'Permintaan tidak valid.'], 403);
        }
        $pending = $this->requirePending2fa();
        $methodMatches = ($pending['method'] ?? '') === 'email_otp';
        if (!$pending || !$methodMatches) {
            jsonResponse(['error' => $expiredMsg, 'expired' => true], 401);
        }
        $studentId = (int) $pending['claims']['student_id'];
        $pdo = db();
        $row = $this->loadStudent2faRow($studentId);
        if (!$row || $row['status'] !== 'active') {
            jsonResponse(['error' => 'Akun tidak aktif.', 'expired' => true], 401);
        }
        $lock = DlsEmailOtp2FA::getLockoutState($row);
        if ($lock['locked']) {
            jsonResponse(['error' => $lockedMsg, 'lockout' => $lock], 429);
        }
        return [$pending, $studentId, $pdo, $row, $lock];
    }

    // Renders the post-login Email OTP verification gate.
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
        $lock = DlsEmailOtp2FA::getLockoutState($row);
        $resendCooldown = DlsEmailOtp2FA::resendRemainingSeconds(db(), $studentId, 'login');

        $this->view('DX_LMS_M_Auth_2FA_Verify', [
            'csrf_token' => csrfToken(),
            'student_name' => (string) ($row['fullname'] ?? 'Student'),
            'student_npk' => (string) ($row['npk'] ?? ''),
            'method' => 'email_otp',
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
            'Sesi login OTP kedaluwarsa. Silakan masuk kembali.',
            'Verifikasi OTP masih dikunci sementara.'
        );

        $body = $this->readJsonBody();
        $code = trim((string) ($body['code'] ?? ''));
        if (!preg_match('/^\d{6}$/', $code)) {
            jsonResponse(['error' => 'Masukkan 6 digit angka kode OTP.'], 400);
        }

        if (!DlsEmailOtp2FA::verifyAndConsume($pdo, $studentId, $code, 'login')) {
            $next = DlsEmailOtp2FA::recordFailure($pdo, $studentId);
            $msg = $next['locked']
                ? self::MSG_TOO_MANY_ATTEMPTS . $next['lockout_minutes'] . self::UNIT_MINUTES
                : 'Kode OTP salah atau sudah kedaluwarsa. Sisa percobaan: ' . $next['attempts_left'] . '.';
            jsonResponse(['error' => $msg, 'lockout' => $next], $next['locked'] ? 429 : 401);
        }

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
