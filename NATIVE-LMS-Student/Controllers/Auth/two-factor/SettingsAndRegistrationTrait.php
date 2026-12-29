<?php

declare(strict_types=1);

// Account 2FA settings and Email OTP enrollment handlers.
trait TwoFactorSettingsAndRegistrationTrait
{
    private const ERR_INVALID_REQUEST = 'Permintaan tidak valid.';
    private const METHOD_EMAIL_OTP = 'email_otp';

    // Guard shared by POST settings actions.
    private function requireTwoFactorSettingsPost(): int
    {
        requireStudent();
        if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !verifyCsrf()) {
            jsonResponse(['error' => self::ERR_INVALID_REQUEST], 403);
        }
        return (int) $_SESSION['student_id'];
    }

    // Returns current student's active 2FA method ('none' | 'email_otp'), masked email, and lockout status.
    public function status(): void
    {
        requireStudent();
        $studentId = (int) $_SESSION['student_id'];
        $row = $this->loadStudent2faRow($studentId);

        $rawMethod = (string) ($row['two_factor_method'] ?? 'none');
        $method = (!empty($row['two_factor_enabled']) && $rawMethod === self::METHOD_EMAIL_OTP)
            ? self::METHOD_EMAIL_OTP
            : 'none';

        jsonResponse([
            'enabled' => $method === self::METHOD_EMAIL_OTP,
            'method' => $method,
            'masked_email' => DlsEmailOtp2FA::maskEmail((string) ($row['email'] ?? '')),
            'has_email' => filter_var((string) ($row['email'] ?? ''), FILTER_VALIDATE_EMAIL) !== false,
            'resend_cooldown' => DlsEmailOtp2FA::resendRemainingSeconds(db(), $studentId, 'enable_verify'),
            'lockout' => $row ? DlsEmailOtp2FA::getLockoutState($row) : null,
        ]);
    }

    private function setAccountTwoFactorState(PDO $pdo, int $studentId, int $enabled, string $method): void
    {
        $pdo->prepare('UPDATE student_accounts SET two_factor_enabled = :en, two_factor_method = :method WHERE student_id = :id')
            ->execute(['en' => $enabled, 'method' => $method, 'id' => $studentId]);
    }

    // Switches active 2FA method ('none' | 'email_otp').
    // Enabling 'email_otp' sends a confirmation OTP first to prevent self-lockout.
    public function setMethod(): void
    {
        $studentId = $this->requireTwoFactorSettingsPost();
        $body = $this->readJsonBody();
        $method = (string) ($body['method'] ?? 'none');
        if (!in_array($method, ['none', self::METHOD_EMAIL_OTP], true)) {
            jsonResponse(['error' => 'Metode 2FA tidak dikenal.'], 400);
        }
        $pdo = db();
        $row = $this->loadStudent2faRow($studentId);
        if (!$row) {
            jsonResponse(['error' => 'Akun tidak ditemukan.'], 404);
        }

        if ($method === 'none') {
            $this->setAccountTwoFactorState($pdo, $studentId, 0, 'none');
            DlsEmailOtp2FA::resetLockout($pdo, $studentId);
            jsonResponse(['ok' => true, 'enabled' => false, 'method' => 'none', 'message' => 'Verifikasi 2FA dinonaktifkan.']);
        }

        try {
            $sent = DlsEmailOtp2FA::issueAndSend($pdo, $row, 'enable_verify');
            jsonResponse([
                'ok' => true,
                'verification_required' => true,
                'message' => 'Kode verifikasi 6 digit telah dikirim ke ' . $sent['masked_email'] . '. Masukkan kode untuk mengaktifkan 2FA Email OTP.',
            ] + $sent);
        } catch (Throwable $e) {
            jsonResponse(['error' => $e->getMessage()], 400);
        }
    }

    // Confirms the email OTP setup code and activates 'email_otp'.
    public function emailConfirmEnable(): void
    {
        $studentId = $this->requireTwoFactorSettingsPost();
        $body = $this->readJsonBody();
        $code = trim((string) ($body['code'] ?? ''));
        if (!preg_match('/^\d{6}$/', $code)) {
            jsonResponse(['error' => 'Masukkan 6 digit angka kode OTP.'], 400);
        }
        $pdo = db();
        if (!DlsEmailOtp2FA::verifyAndConsume($pdo, $studentId, $code, 'enable_verify')) {
            jsonResponse(['error' => 'Kode OTP salah atau sudah kedaluwarsa.'], 400);
        }
        $this->setAccountTwoFactorState($pdo, $studentId, 1, self::METHOD_EMAIL_OTP);
        DlsEmailOtp2FA::resetLockout($pdo, $studentId);
        jsonResponse(['ok' => true, 'enabled' => true, 'method' => self::METHOD_EMAIL_OTP, 'message' => '2FA OTP Email berhasil diaktifkan.']);
    }

    // Legacy toggle alias for disabling 2FA or prompting Email OTP verification.
    public function toggle(): void
    {
        $studentId = $this->requireTwoFactorSettingsPost();
        $body = $this->readJsonBody();
        $enable = !empty($body['enabled']);
        $pdo = db();
        if (!$enable) {
            $this->setAccountTwoFactorState($pdo, $studentId, 0, 'none');
            DlsEmailOtp2FA::resetLockout($pdo, $studentId);
            jsonResponse(['ok' => true, 'enabled' => false, 'method' => 'none', 'message' => '2FA dinonaktifkan.']);
        }
        jsonResponse(['error' => 'Aktifkan 2FA melalui verifikasi OTP Email terlebih dahulu.'], 400);
    }
}
