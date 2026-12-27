<?php

declare(strict_types=1);

// Tests student login redirection to email OTP and WebAuthn two-factor authentication gates.

use PHPUnit\Framework\TestCase;

final class StudentAuth2FALoginTest extends TestCase
{
    private ?string $routerScript = null;
    private $serverProc = null;
    private array $pipes = [];

    protected function setUp(): void
    {
        @startAppSession();
        unset($_SERVER['HTTP_X_CSRF_TOKEN'], $_SERVER['HTTP_X_REQUESTED_WITH']);
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
        $_GET = [];
        $_POST = [];
        $_COOKIE = [];
        $_SESSION = ['csrf_token' => 'csrf-auth-2fa'];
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
        require_once APP_ROOT . '/includes/Database.php';
        $pdo = db();
        $pdo->exec('UPDATE student_accounts SET two_factor_enabled = 0, two_factor_method = \'none\' WHERE student_id = 1');
        $pdo->exec("DELETE FROM student_webauthn_credentials WHERE credential_id = 'dGVzdC1jcmVkLTFhMmI='");
        unset($_SERVER['HTTP_X_CSRF_TOKEN'], $_SERVER['HTTP_X_REQUESTED_WITH']);
        $_SESSION = [];
    }

    // Verifies valid student credentials against a mock SSO server redirect to /auth/2fa for email OTP and WebAuthn users.
    public function testLoginRedirectsToTwoFactorGates(): void
    {
        require_once APP_ROOT . '/includes/Database.php';
        require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';
        require_once APP_ROOT . '/Controllers/Auth/DX_LMS_M_Auth.php';

        $enc = static fn (array $d): string => rtrim(strtr(base64_encode((string) json_encode($d)), '+/', '-_'), '=');
        $now = time();
        $hdr = $enc(['alg' => 'HS256', 'typ' => 'JWT']);
        $pay = $enc([
            'sub' => '400001',
            'student_id' => 1,
            'name' => 'Dina Student',
            'role' => 'student',
            'iss' => SSO_JWT_ISSUER,
            'aud' => SSO_JWT_AUDIENCE,
            'iat' => $now - 5,
            'exp' => $now + 3600,
        ]);
        $sig = rtrim(strtr(base64_encode(hash_hmac('sha256', "$hdr.$pay", SSO_JWT_SECRET, true)), '+/', '-_'), '=');
        $studentJwt = "$hdr.$pay.$sig";

        $this->routerScript = sys_get_temp_dir() . '/dls_2fa_auth_mock_' . getmypid() . '.php';
        file_put_contents(
            $this->routerScript,
            <<<'PHP'
<?php
$uri = $_SERVER['REQUEST_URI'] ?? '/';
if (str_contains($uri, '/auth/login')) {
    http_response_code(200);
    header('Content-Type: application/json');
    header('Set-Cookie: ' . getenv('MOCK_COOKIE_NAME') . '=' . rawurlencode((string) getenv('MOCK_STUDENT_JWT')) . '; Path=/; HttpOnly');
    echo json_encode(['ok' => true]);
    exit;
}
http_response_code(503);
echo json_encode(['error' => ['message' => 'Email deferred']]);
PHP
        );

        $env = array_merge($_ENV, [
            'MOCK_COOKIE_NAME' => SSO_COOKIE_NAME,
            'MOCK_STUDENT_JWT' => $studentJwt,
        ]);
        $this->serverProc = proc_open(
            ['php', '-S', '127.0.0.1:3099', $this->routerScript],
            [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $this->pipes,
            null,
            $env
        );
        $ready = false;
        for ($i = 0; $i < 25; $i++) {
            $fp = @fsockopen('127.0.0.1', 3099, $errno, $errstr, 0.2);
            if ($fp) {
                fclose($fp);
                $ready = true;
                break;
            }
            usleep(60000);
        }
        $this->assertTrue($ready);

        $pdo = db();
        $ctrl = new DX_LMS_M_Auth();

        // 1. email_otp enabled -> sets pending_2fa and redirects to /auth/2fa
        $pdo->exec('UPDATE student_accounts SET email = \'dina.student@denso.co.id\', two_factor_enabled = 1, two_factor_method = \'email_otp\', two_factor_locked_until = NULL WHERE student_id = 1');
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_POST = ['_csrf' => $_SESSION['csrf_token'], 'npk' => '400001', 'password' => 'StudentTest123!'];
        try {
            $ctrl->processLogin();
            $this->fail('Expected redirect to /auth/2fa');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
            $this->assertStringContainsString('route=/auth/2fa', (string) ($e->payload['redirect'] ?? ''));
            $this->assertSame('email_otp', $_SESSION['pending_2fa']['method'] ?? '');
        }

        // 2. webauthn enabled with registered credential -> selects webauthn 2FA gate
        $pdo->exec("INSERT INTO student_webauthn_credentials (student_id, device_label, credential_id, public_key_pem) VALUES (1, 'Key 1', 'dGVzdC1jcmVkLTFhMmI=', 'PEM')");
        $pdo->exec('UPDATE student_accounts SET two_factor_enabled = 1, two_factor_method = \'webauthn\' WHERE student_id = 1');
        $_POST['_csrf'] = (string) ($_SESSION['csrf_token'] ?? '');
        try {
            $ctrl->processLogin();
            $this->fail('Expected redirect to /auth/2fa');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(303, $e->status);
            $this->assertSame('webauthn', $_SESSION['pending_2fa']['method'] ?? '');
        }
    }
}
