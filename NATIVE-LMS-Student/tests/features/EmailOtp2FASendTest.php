<?php

declare(strict_types=1);

// Integration tests for EmailOtp2FA SMTP dispatch, cooldown enforcement, and OTP verification lifecycle.

use PHPUnit\Framework\TestCase;

final class EmailOtp2FASendTest extends TestCase
{
    private ?string $routerScript = null;
    private $serverProc = null;
    private array $pipes = [];

    protected function setUp(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Email_Otp_2FA.php';
        $pdo = db();
        $pdo->exec('CREATE TABLE IF NOT EXISTS student_2fa_email_otps (
            id INT AUTO_INCREMENT PRIMARY KEY,
            student_id INT NOT NULL,
            code_hash CHAR(64) NOT NULL,
            purpose VARCHAR(32) NOT NULL DEFAULT \'login\',
            expires_at DATETIME NOT NULL,
            consumed_at DATETIME NULL,
            sent_at DATETIME NULL
        )');
        $pdo->exec('DELETE FROM student_2fa_email_otps WHERE student_id = 919');
    }

    protected function tearDown(): void
    {
        if (is_resource($this->serverProc)) {
            @proc_terminate($this->serverProc);
            foreach ($this->pipes as $p) {
                if (is_resource($p)) {
                    @fclose($p);
                }
            }
            @proc_close($this->serverProc);
            $this->serverProc = null;
        }
        if ($this->routerScript && is_file($this->routerScript)) {
            @unlink($this->routerScript);
        }
        db()->exec('DELETE FROM student_2fa_email_otps WHERE student_id = 919');
    }

    // Verifies invalid email rejection, 503 SMTP error handling, OTP dispatch with cooldown, and single-use verification.
    public function testIssueSendAndVerifyOtpLifecycle(): void
    {
        $pdo = db();

        // 1. Invalid email rejection
        try {
            DlsEmailOtp2FA::issueAndSend($pdo, ['student_id' => 919, 'email' => 'not-valid']);
            $this->fail('Expected RuntimeException for invalid email');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('Email akun belum valid', $e->getMessage());
        }

        // 2. Start ephemeral HTTP mock SMTP server on the test-dedicated port set in bootstrap.
        $mockPort = 3099;
        $this->routerScript = sys_get_temp_dir() . '/dls_otp_mock_' . getmypid() . '.php';
        file_put_contents(
            $this->routerScript,
            <<<'PHP'
<?php
$body = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
if (($body['to'] ?? '') === 'fail@denso.test') {
    http_response_code(503);
    echo json_encode(['error' => ['message' => 'SMTP offline']]);
    exit;
}
file_put_contents(sys_get_temp_dir() . '/dls_last_otp_' . ($body['npk'] ?? 'x') . '.txt', (string) ($body['code'] ?? ''));
http_response_code(200);
echo json_encode(['ok' => true]);
PHP
        );
        $this->serverProc = proc_open(
            ['php', '-S', '127.0.0.1:' . $mockPort, $this->routerScript],
            [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $this->pipes
        );
        putenv('SSO_INTERNAL_API_URL=http://127.0.0.1:' . $mockPort . '/api/v1');
        $ready = false;
        for ($i = 0; $i < 25; $i++) {
            $fp = @fsockopen('127.0.0.1', $mockPort, $errno, $errstr, 0.2);
            if ($fp) {
                fclose($fp);
                $ready = true;
                break;
            }
            usleep(60000);
        }
        $this->assertTrue($ready, 'Mock OTP HTTP server did not start');

        // 3. Downstream 503 throws clear error without recording cooldown
        try {
            DlsEmailOtp2FA::issueAndSend($pdo, ['student_id' => 919, 'email' => 'fail@denso.test', 'fullname' => 'Fail User', 'npk' => '919']);
            $this->fail('Expected SMTP offline exception');
        } catch (RuntimeException $e) {
            $this->assertSame('SMTP offline', $e->getMessage());
        }

        // 4. Successful OTP dispatch + immediate cooldown rejection
        $sent = DlsEmailOtp2FA::issueAndSend($pdo, ['student_id' => 919, 'email' => 'budi.santoso@denso.co.id', 'fullname' => 'Budi', 'npk' => '919TEST'], 'login');
        $this->assertSame(60, $sent['cooldown_seconds']);
        $this->assertStringContainsString('@denso.co.id', $sent['masked_email']);

        try {
            DlsEmailOtp2FA::issueAndSend($pdo, ['student_id' => 919, 'email' => 'budi.santoso@denso.co.id'], 'login');
            $this->fail('Expected cooldown exception');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('detik sebelum mengirim ulang', $e->getMessage());
        }

        // 5. Verify wrong code fails and real code succeeds once
        $otpFile = sys_get_temp_dir() . '/dls_last_otp_919TEST.txt';
        $capturedCode = is_file($otpFile) ? trim((string) file_get_contents($otpFile)) : '';
        @unlink($otpFile);
        $this->assertMatchesRegularExpression('/^\d{6}$/', $capturedCode);

        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 919, '000000', 'login'));
        $this->assertTrue(DlsEmailOtp2FA::verifyAndConsume($pdo, 919, $capturedCode, 'login'));
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 919, $capturedCode, 'login'));
    }
}
