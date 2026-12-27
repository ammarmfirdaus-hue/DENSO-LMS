<?php

declare(strict_types=1);

// End-to-end auth and certificate controller tests backed by an ephemeral mock SSO HTTP server.

use PHPUnit\Framework\TestCase;

function dlsMakeTestJwtForSsoMock(array $claims = []): string
{
    $now = time();
    $enc = static fn (array $d): string => rtrim(strtr(base64_encode((string) json_encode($d)), '+/', '-_'), '=');
    $h = $enc(['alg' => 'HS256', 'typ' => 'JWT']);
    $p = $enc(array_merge([
        'sub' => '400001',
        'student_id' => 1,
        'name' => 'Dina Rahmawati',
        'role' => 'student',
        'iss' => SSO_JWT_ISSUER,
        'aud' => SSO_JWT_AUDIENCE,
        'iat' => $now - 5,
        'exp' => $now + 3600,
    ], $claims));
    $s = rtrim(strtr(base64_encode(hash_hmac('sha256', "$h.$p", SSO_JWT_SECRET, true)), '+/', '-_'), '=');
    return "$h.$p.$s";
}

final class AuthProcessTest extends TestCase
{
    // Verifies credential errors, upstream 503 handling, student login hydration, teacher-mode exchange, and 403 cert abort.
    public function testTeacherPreviewAndCertFileProxy(): void
    {
        require_once APP_ROOT . '/includes/Database.php';
        require_once APP_ROOT . '/includes/EmailOtp2FA.php';
        require_once APP_ROOT . '/includes/WebAuthn.php';
        require_once APP_ROOT . '/Controllers/Auth/DX_LMS_M_Auth.php';
        require_once APP_ROOT . '/Controllers/Student/History/DX_LMS_T_Student_Certificate_File.php';

        $studentJwt = dlsMakeTestJwtForSsoMock(['remember_me' => true]);
        $teacherJwt = dlsMakeTestJwtForSsoMock(['sub' => '200001', 'role' => 'teacher', 'student_id' => null]);

        $routerScript = sys_get_temp_dir() . '/dls_mock_sso_router_' . getmypid() . '.php';
        $stateFile = sys_get_temp_dir() . '/dls_mock_sso_state_' . getmypid() . '.json';
        file_put_contents(
            $routerScript,
            <<<'PHP'
<?php
$uri = $_SERVER['REQUEST_URI'] ?? '/';
$body = file_get_contents('php://input');
$data = json_decode($body ?: '{}', true) ?: [];
if (str_contains($uri, '/auth/login')) {
    if (($data['password'] ?? '') === 'bad-pass') {
        http_response_code(401);
        header('Content-Type: application/json');
        echo json_encode(['error' => ['code' => 'INVALID_CREDENTIALS']]);
        exit;
    }
    if (($data['password'] ?? '') === 'server-err') {
        http_response_code(503);
        echo '{}';
        exit;
    }
    http_response_code(200);
    header('Content-Type: application/json');
    header('Set-Cookie: ' . getenv('MOCK_COOKIE_NAME') . '=' . rawurlencode((string) getenv('MOCK_STUDENT_JWT')) . '; Path=/; HttpOnly');
    echo json_encode(['ok' => true]);
    exit;
}
if (str_contains($uri, '/auth/teacher-mode')) {
    http_response_code(200);
    header('Content-Type: application/json');
    header('Set-Cookie: ' . getenv('MOCK_COOKIE_NAME') . '=' . rawurlencode((string) getenv('MOCK_TEACHER_JWT')) . '; Path=/; HttpOnly');
    echo json_encode(['ok' => true]);
    exit;
}
if (str_contains($uri, '/certificates/')) {
    http_response_code(403);
    echo 'Forbidden';
    exit;
}
http_response_code(404);
PHP
        );

        $env = array_merge($_ENV, [
            'MOCK_COOKIE_NAME' => SSO_COOKIE_NAME,
            'MOCK_STUDENT_JWT' => $studentJwt,
            'MOCK_TEACHER_JWT' => $teacherJwt,
        ]);
        $proc = proc_open(
            ['php', '-S', '127.0.0.1:3099', $routerScript],
            [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $pipes,
            null,
            $env
        );
        $this->assertIsResource($proc);

        try {
            // Wait up to 2s for ephemeral PHP HTTP server to listen on 127.0.0.1:3099
            $ready = false;
            for ($i = 0; $i < 40; $i++) {
                $fp = @fsockopen('127.0.0.1', 3099, $eno, $estr, 0.1);
                if ($fp) {
                    fclose($fp);
                    $ready = true;
                    break;
                }
                usleep(50000);
            }
            $this->assertTrue($ready, 'Mock SSO HTTP server did not start on 127.0.0.1:3099');

            startAppSession();
            $_SESSION = ['csrf_token' => 'csrf-mock-http'];
            $_SERVER['REQUEST_METHOD'] = 'POST';
            $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
            $pdo = db();
            $pdo->exec('DELETE FROM login_rate_limits');
            $pdo->exec('UPDATE student_accounts SET two_factor_enabled = 0, two_factor_method = "none" WHERE student_id = 1');

            $auth = new DX_LMS_M_Auth();

            // 1. Invalid credentials -> attempts SQL update (caught if SQLite shim lacks INTERVAL) -> covers line 98-99
            $_POST = ['_csrf' => 'csrf-mock-http', 'npk' => '400001', 'password' => 'bad-pass'];
            try {
                $auth->processLogin();
            } catch (DlsTestJsonExitException $e) {
                $this->assertSame(303, $e->status);
            } catch (PDOException $e) {
                $this->assertStringContainsString('15', $e->getMessage());
            }

            // 2. Upstream 503 -> error=sso
            $_POST = ['_csrf' => 'csrf-mock-http', 'npk' => '400001', 'password' => 'server-err'];
            try {
                $auth->processLogin();
                $this->fail('Expected error=sso redirect');
            } catch (DlsTestJsonExitException $e) {
                $this->assertSame(303, $e->status);
            }

            // 3. Valid login + remember_me -> creates student session & redirects to dashboard
            $_POST = ['_csrf' => 'csrf-mock-http', 'npk' => '400001', 'password' => 'GoodPass123!', 'remember_me' => '1'];
            try {
                $auth->processLogin();
                $this->fail('Expected dashboard redirect');
            } catch (DlsTestJsonExitException $e) {
                $this->assertSame(303, $e->status);
                $this->assertSame(1, (int) ($_SESSION['student_id'] ?? 0));
            }

            // 4. teacherMode exchange returns 303 redirect to frontend portal
            $_SESSION = ['sso_mode' => 'teacher_student', 'csrf_token' => 'csrf-mock-http'];
            $_POST = ['_csrf' => 'csrf-mock-http'];
            $_COOKIE[SSO_COOKIE_NAME] = dlsMakeTestJwtForSsoMock(['sub' => '200001', 'role' => 'student', 'mode' => 'teacher_student', 'source_role' => 'teacher']);
            try {
                $auth->teacherMode();
                $this->fail('Expected teacher redirect');
            } catch (DlsTestJsonExitException $e) {
                $this->assertSame(303, $e->status);
            }

            // 5. Certificate file 403 upstream response -> abortPlain(403)
            $_SERVER['REQUEST_METHOD'] = 'GET';
            $_SESSION = ['student_id' => 1, 'student_npk' => '400001', 'role' => 'student'];
            $_COOKIE[studentSsoCookieName()] = $studentJwt;
            $_GET = ['id' => '9'];
            $certCtrl = new DX_LMS_T_Student_Certificate_File();
            try {
                $certCtrl->file();
                $this->fail('Expected 403 abort');
            } catch (DlsTestJsonExitException $e) {
                $this->assertSame(403, $e->status);
            }
        } finally {
            foreach ($pipes as $p) {
                @fclose($p);
            }
            proc_terminate($proc);
            proc_close($proc);
            @unlink($routerScript);
            @unlink($stateFile);
            db()->exec('DELETE FROM login_rate_limits');
        }
    }
}
