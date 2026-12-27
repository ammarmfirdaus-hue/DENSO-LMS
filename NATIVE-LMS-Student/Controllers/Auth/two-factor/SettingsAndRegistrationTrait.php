<?php

declare(strict_types=1);

// Account 2FA settings, Email OTP enrollment, and WebAuthn device registration handlers.
trait TwoFactorSettingsAndRegistrationTrait
{
    private const ERR_INVALID_REQUEST = 'Permintaan tidak valid.';
    private const METHOD_WEBAUTHN = 'webauthn';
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

    // Returns current student's active 2FA method ('none'|'webauthn'|'email_otp'), masked email, and devices.
    public function status(): void
    {
        requireStudent();
        $studentId = (int) $_SESSION['student_id'];
        $row = $this->loadStudent2faRow($studentId);
        $stmt = db()->prepare(
            'SELECT id, device_label, cose_alg, created_at, last_used_at
             FROM student_webauthn_credentials WHERE student_id = :id ORDER BY id DESC'
        );
        $stmt->execute(['id' => $studentId]);
        $devices = $stmt->fetchAll();

        $method = (string) ($row['two_factor_method'] ?? 'none');
        if (empty($row['two_factor_enabled'])) {
            $method = 'none';
        }

        jsonResponse([
            'enabled' => !empty($row['two_factor_enabled']),
            'method' => $method,
            'masked_email' => DlsEmailOtp2FA::maskEmail((string) ($row['email'] ?? '')),
            'has_email' => filter_var((string) ($row['email'] ?? ''), FILTER_VALIDATE_EMAIL) !== false,
            'device_count' => count($devices),
            'devices' => $devices,
            'resend_cooldown' => DlsEmailOtp2FA::resendRemainingSeconds(db(), $studentId, 'enable_verify'),
            'lockout' => $row ? DlsWebAuthn::getLockoutState($row) : null,
        ]);
    }

    // Switches active 2FA method mutually exclusively ('none' | 'webauthn' | 'email_otp').
    // Enabling 'email_otp' sends a confirmation OTP first to prevent self-lockout.
    public function setMethod(): void
    {
        $studentId = $this->requireTwoFactorSettingsPost();
        $body = $this->readJsonBody();
        $method = (string) ($body['method'] ?? 'none');
        if (!in_array($method, ['none', self::METHOD_WEBAUTHN, self::METHOD_EMAIL_OTP], true)) {
            jsonResponse(['error' => 'Metode 2FA tidak dikenal.'], 400);
        }
        $pdo = db();
        $row = $this->loadStudent2faRow($studentId);
        if (!$row) {
            jsonResponse(['error' => 'Akun tidak ditemukan.'], 404);
        }

        if ($method === 'none') {
            $pdo->prepare("UPDATE student_accounts SET two_factor_enabled = 0, two_factor_method = 'none' WHERE student_id = :id")
                ->execute(['id' => $studentId]);
            DlsWebAuthn::resetLockout($pdo, $studentId);
            jsonResponse(['ok' => true, 'enabled' => false, 'method' => 'none', 'message' => 'Verifikasi 2FA dinonaktifkan.']);
        }

        if ($method === self::METHOD_WEBAUTHN) {
            $cntStmt = $pdo->prepare('SELECT COUNT(*) FROM student_webauthn_credentials WHERE student_id = :id');
            $cntStmt->execute(['id' => $studentId]);
            if ((int) $cntStmt->fetchColumn() < 1) {
                jsonResponse(['error' => 'Daftarkan minimal 1 perangkat sidik jari terlebih dahulu.'], 400);
            }
            $pdo->prepare("UPDATE student_accounts SET two_factor_enabled = 1, two_factor_method = 'webauthn' WHERE student_id = :id")
                ->execute(['id' => $studentId]);
            DlsWebAuthn::resetLockout($pdo, $studentId);
            jsonResponse(['ok' => true, 'enabled' => true, 'method' => self::METHOD_WEBAUTHN, 'message' => '2FA Sidik Jari diaktifkan. (OTP Email otomatis nonaktif)']);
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

    // Confirms the email OTP setup code and activates 'email_otp' exclusively.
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
        $pdo->prepare("UPDATE student_accounts SET two_factor_enabled = 1, two_factor_method = 'email_otp' WHERE student_id = :id")
            ->execute(['id' => $studentId]);
        DlsWebAuthn::resetLockout($pdo, $studentId);
        jsonResponse(['ok' => true, 'enabled' => true, 'method' => self::METHOD_EMAIL_OTP, 'message' => '2FA OTP Email berhasil diaktifkan. (Sidik Jari otomatis nonaktif)']);
    }

    // Legacy toggle alias mapped cleanly onto setMethod().
    public function toggle(): void
    {
        $studentId = $this->requireTwoFactorSettingsPost();
        $body = $this->readJsonBody();
        $enable = !empty($body['enabled']);
        $_SERVER['REQUEST_METHOD'] = 'POST';
        if (!$enable) {
            db()->prepare("UPDATE student_accounts SET two_factor_enabled = 0, two_factor_method = 'none' WHERE student_id = :id")
                ->execute(['id' => $studentId]);
            DlsWebAuthn::resetLockout(db(), $studentId);
            jsonResponse(['ok' => true, 'enabled' => false, 'method' => 'none', 'message' => '2FA dinonaktifkan.']);
        }
        $cntStmt = db()->prepare('SELECT COUNT(*) FROM student_webauthn_credentials WHERE student_id = :id');
        $cntStmt->execute(['id' => $studentId]);
        if ((int) $cntStmt->fetchColumn() < 1) {
            jsonResponse(['error' => 'Pilih metode dan daftarkan sidik jari atau verifikasi email terlebih dahulu.'], 400);
        }
        db()->prepare("UPDATE student_accounts SET two_factor_enabled = 1, two_factor_method = 'webauthn' WHERE student_id = :id")
            ->execute(['id' => $studentId]);
        jsonResponse(['ok' => true, 'enabled' => true, 'method' => self::METHOD_WEBAUTHN, 'message' => '2FA Sidik Jari diaktifkan.']);
    }

    public function registerOptions(): void
    {
        $studentId = $this->requireTwoFactorSettingsPost();
        $row = $this->loadStudent2faRow($studentId);
        if (!$row) {
            jsonResponse(['error' => 'Akun tidak ditemukan.'], 404);
        }

        $existingStmt = db()->prepare('SELECT credential_id FROM student_webauthn_credentials WHERE student_id = :id');
        $existingStmt->execute(['id' => $studentId]);
        $exclude = array_map(
            static fn ($r) => ['type' => 'public-key', 'id' => (string) $r['credential_id']],
            $existingStmt->fetchAll()
        );

        $challenge = DlsWebAuthn::generateChallenge();
        $_SESSION['webauthn_reg_challenge'] = $challenge;
        $_SESSION['webauthn_reg_challenge_at'] = time();

        jsonResponse([
            'publicKey' => [
                'challenge' => $challenge,
                'rp' => ['name' => 'DENSO Learning LMS', 'id' => DlsWebAuthn::rpId()],
                'user' => [
                    'id' => DlsWebAuthn::base64UrlEncode('student-' . $studentId),
                    'name' => (string) $row['npk'],
                    'displayName' => (string) $row['fullname'],
                ],
                'pubKeyCredParams' => [
                    ['type' => 'public-key', 'alg' => -7],
                    ['type' => 'public-key', 'alg' => -257],
                ],
                'authenticatorSelection' => [
                    'authenticatorAttachment' => 'platform',
                    'userVerification' => 'required',
                    'residentKey' => 'preferred',
                ],
                'excludeCredentials' => $exclude,
                'timeout' => 60000,
                'attestation' => 'none',
            ],
        ]);
    }

    public function registerVerify(): void
    {
        $studentId = $this->requireTwoFactorSettingsPost();
        $expectedChallenge = (string) ($_SESSION['webauthn_reg_challenge'] ?? '');
        $challengeAt = (int) ($_SESSION['webauthn_reg_challenge_at'] ?? 0);
        unset($_SESSION['webauthn_reg_challenge'], $_SESSION['webauthn_reg_challenge_at']);

        if ($expectedChallenge === '' || (time() - $challengeAt) > 120) {
            jsonResponse(['error' => 'Challenge pendaftaran kedaluwarsa. Silakan ulangi.'], 400);
        }

        $body = $this->readJsonBody();
        $label = mb_substr(trim((string) ($body['device_label'] ?? '')) ?: 'Perangkat Sidik Jari', 0, 120);
        $transports = is_array($body['transports'] ?? null)
            ? implode(',', array_slice(array_filter(array_map('strval', $body['transports'])), 0, 8))
            : null;

        try {
            $verified = DlsWebAuthn::verifyRegistration(
                (string) ($body['attestationObject'] ?? ''),
                (string) ($body['clientDataJSON'] ?? ''),
                $expectedChallenge,
                DlsWebAuthn::rpId(),
                true
            );
        } catch (Throwable $e) {
            jsonResponse(['error' => $e->getMessage()], 400);
        }

        $pdo = db();
        $dup = $pdo->prepare('SELECT id FROM student_webauthn_credentials WHERE credential_id = :cid LIMIT 1');
        $dup->execute(['cid' => $verified['credential_id']]);
        if ($dup->fetch()) {
            jsonResponse(['error' => 'Perangkat sidik jari ini sudah terdaftar.'], 409);
        }

        $pdo->prepare(
            'INSERT INTO student_webauthn_credentials (student_id, credential_id, public_key_pem, cose_alg, sign_count, device_label, transports)
             VALUES (:sid, :cid, :pem, :alg, :cnt, :label, :transports)'
        )->execute([
            'sid' => $studentId,
            'cid' => $verified['credential_id'],
            'pem' => $verified['public_key_pem'],
            'alg' => $verified['cose_alg'],
            'cnt' => $verified['sign_count'],
            'label' => $label,
            'transports' => $transports,
        ]);

        $pdo->prepare("UPDATE student_accounts SET two_factor_enabled = 1, two_factor_method = 'webauthn' WHERE student_id = :id")
            ->execute(['id' => $studentId]);

        jsonResponse(['ok' => true, 'method' => self::METHOD_WEBAUTHN, 'message' => 'Sidik jari berhasil didaftarkan dan 2FA Sidik Jari aktif.']);
    }

    public function deleteDevice(): void
    {
        $studentId = $this->requireTwoFactorSettingsPost();
        $body = $this->readJsonBody();
        $credRowId = (int) ($body['id'] ?? 0);
        if ($credRowId < 1) {
            jsonResponse(['error' => 'ID perangkat tidak valid.'], 400);
        }

        $pdo = db();
        $pdo->prepare('DELETE FROM student_webauthn_credentials WHERE id = :id AND student_id = :sid')
            ->execute(['id' => $credRowId, 'sid' => $studentId]);

        $cntStmt = $pdo->prepare('SELECT COUNT(*) FROM student_webauthn_credentials WHERE student_id = :id');
        $cntStmt->execute(['id' => $studentId]);
        $remaining = (int) $cntStmt->fetchColumn();

        if ($remaining === 0) {
            $pdo->prepare(
                "UPDATE student_accounts
                 SET two_factor_enabled = IF(two_factor_method = 'webauthn', 0, two_factor_enabled),
                     two_factor_method = IF(two_factor_method = 'webauthn', 'none', two_factor_method)
                 WHERE student_id = :id"
            )->execute(['id' => $studentId]);
        }

        jsonResponse(['ok' => true, 'remaining' => $remaining]);
    }
}
