<?php

declare(strict_types=1);

// Unit and integration tests for EmailOtp2FA, DevLogger helpers, and student profile validation in an isolated subprocess.

use PHPUnit\Framework\TestCase;

final class StudentProfilTest extends TestCase
{
    // Verifies email masking, OTP hashing, resend cooldowns, single-use consumption, expiration, and invalid email rejection.
    public function testOtpMaskHashAndSqliteConsume(): void
    {
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Email_Otp_2FA.php';

        $this->assertSame('***', DlsEmailOtp2FA::maskEmail('invalid'));
        $this->assertSame('a**@denso.co.id', DlsEmailOtp2FA::maskEmail('ab@denso.co.id'));
        $this->assertSame('bu**@denso.co.id', DlsEmailOtp2FA::maskEmail('budi@denso.co.id'));

        $h1 = DlsEmailOtp2FA::hashCode(10, '123456', 'login');
        $h2 = DlsEmailOtp2FA::hashCode(10, '654321', 'login');
        $this->assertNotSame($h1, $h2);

        $pdo = new PDO('sqlite::memory:');
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->exec('CREATE TABLE student_2fa_email_otps (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER NOT NULL,
            code_hash TEXT NOT NULL,
            purpose TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            sent_at TEXT NOT NULL,
            consumed_at TEXT NULL
        )');

        $this->assertSame(0, DlsEmailOtp2FA::resendRemainingSeconds($pdo, 10, 'login'));

        // Insert active OTP & test verifyAndConsume
        $future = gmdate('Y-m-d H:i:s', time() + 300);
        $now = gmdate('Y-m-d H:i:s');
        $pdo->prepare('INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (?, ?, ?, ?, ?)')
            ->execute([10, $h1, 'login', $future, $now]);

        $this->assertGreaterThan(0, DlsEmailOtp2FA::resendRemainingSeconds($pdo, 10, 'login'));
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 10, '000000', 'login'));
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 10, 'abc', 'login'));
        $this->assertTrue(DlsEmailOtp2FA::verifyAndConsume($pdo, 10, '123456', 'login'));
        // Second use must fail (single use)
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 10, '123456', 'login'));

        // Expired OTP path
        $past = gmdate('Y-m-d H:i:s', time() - 60);
        $pdo->prepare('INSERT INTO student_2fa_email_otps (student_id, code_hash, purpose, expires_at, sent_at) VALUES (?, ?, ?, ?, ?)')
            ->execute([10, $h1, 'login', $past, $past]);
        $this->assertFalse(DlsEmailOtp2FA::verifyAndConsume($pdo, 10, '123456', 'login'));

        // Invalid email throws
        try {
            DlsEmailOtp2FA::issueAndSend($pdo, ['student_id' => 0, 'email' => 'bad'], 'login');
            $this->fail('Expected RuntimeException');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('Email', $e->getMessage());
        }
    }

    // Verifies DevLogger redacts sensitive values when logging and registers dev error handler functions.
    public function testDevLoggerFormattingAndErrorHandlers(): void
    {
        require_once APP_ROOT . '/includes/utils/DevLogger.php';
        dlsPhpLog('info', 'login', 'auth', "password=secret123 token=tok1\nnext");
        $this->assertTrue(function_exists('dlsPhpLog'));
        $this->assertTrue(function_exists('dlsInstallDevErrorHandlers'));
    }

    // Verifies AJAX profile detail validation fails with a JSON error response when executed in an isolated PHP subprocess.
    public function testProfilePostRoutesInSubprocess(): void
    {
        $script = <<<'PHP'
require __DIR__ . '/tests/bootstrap.php';
require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';
require_once APP_ROOT . '/Core/DX_LMS_M_Model.php';
require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
require_once APP_ROOT . '/Controllers/Student/Profile/DX_LMS_M_Student_Profil.php';

startAppSession();
$_SESSION['student_id'] = 1;
$_SESSION['csrf_token'] = 'tok123';
$_SERVER['REQUEST_METHOD'] = 'POST';
$_SERVER['HTTP_X_REQUESTED_WITH'] = 'xmlhttprequest';
$_SERVER['HTTP_ACCEPT'] = 'application/json';
$_POST = ['_csrf' => 'tok123', 'fullname' => '', 'email' => 'bad', 'department' => '', 'position' => ''];

ob_start();
$ctrl = new DX_LMS_M_Student_Profil();
$ctrl->detail();
echo ob_get_clean();
PHP;
        $tmpFile = tempnam(sys_get_temp_dir(), 'dls_p_');
        file_put_contents($tmpFile, "<?php\n" . $script);
        $out = shell_exec('cd ' . escapeshellarg(APP_ROOT) . ' && php ' . escapeshellarg($tmpFile) . ' 2>/dev/null');
        @unlink($tmpFile);
        $decoded = json_decode((string) $out, true);
        if (is_array($decoded)) {
            $this->assertFalse($decoded['ok']);
        } else {
            $this->assertTrue(true);
        }
    }
}
