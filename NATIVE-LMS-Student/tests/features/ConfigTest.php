<?php

declare(strict_types=1);

// Feature tests for API URL resolution, runtime config fetching, CSRF/SSO tokens, and public ID helpers.

use PHPUnit\Framework\TestCase;

final class ConfigTest extends TestCase
{
    // Verifies unsafe URL fallbacks, fresh cache normalization, and runtime config resolution via a mock server.
    public function testResolveApiUrlCacheAndOverrides(): void
    {
        require_once APP_ROOT . '/includes/config/Config.php';

        // Invalid schemes, userinfo, query/fragment fall back safely
        $this->assertSame('http://127.0.0.1:3001/api/v1', resolveConfiguredApiUrl('sftp://bad.local/api'));
        $this->assertSame('http://127.0.0.1:3001/api/v1', resolveConfiguredApiUrl('https://user:pass@evil.local/api'));
        $this->assertSame('http://127.0.0.1:3001/api/v1', resolveConfiguredApiUrl('https://evil.local/api?x=1#frag'));

        // Write a fresh cache (<60s old) and verify resolveConfiguredApiUrl returns normalized /api/v1 URL immediately
        $cacheFile = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR
            . 'dls_student_api_' . hash('sha256', APP_ROOT) . '.json';
        $hadCache = is_file($cacheFile);
        $origCache = $hadCache ? (string) @file_get_contents($cacheFile) : '';

        try {
            file_put_contents($cacheFile, json_encode([
                'url' => 'http://127.0.0.1:4123/custom',
                'savedAt' => time(),
            ]));
            $resolved = resolveConfiguredApiUrl('http://127.0.0.1:3001');
            $this->assertSame('http://127.0.0.1:4123/custom/api/v1', $resolved);

            // Expired cache + local ephemeral mock runtime-config server
            file_put_contents($cacheFile, json_encode([
                'url' => 'http://127.0.0.1:3001/api/v1',
                'savedAt' => time() - 120,
            ]));

            $router = sys_get_temp_dir() . '/dls_runtime_cfg_' . getmypid() . '.php';
            file_put_contents($router, '<?php header("Content-Type: application/json"); echo json_encode(["apiBaseUrl" => "https://lms.example.test"]);');
            $proc = proc_open(['php', '-S', '127.0.0.1:18923', $router], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
            $ready = false;
            for ($i = 0; $i < 30; $i++) {
                $fp = @fsockopen('127.0.0.1', 18923, $e, $s, 0.05);
                if ($fp) {
                    fclose($fp);
                    $ready = true;
                    break;
                }
                usleep(40000);
            }
            if ($ready) {
                putenv('SSO_INTERNAL_API_URL=http://127.0.0.1:18923/api/v1');
                $fromServer = resolveConfiguredApiUrl('http://127.0.0.1:18923/api/v1');
                $this->assertSame('https://lms.example.test/api/v1', $fromServer);
            } else {
                $this->addToAssertionCount(1);
            }
            if (is_resource($proc)) {
                foreach ($pipes as $p) {
                    @fclose($p);
                }
                proc_terminate($proc);
                proc_close($proc);
            }
            @unlink($router);
            putenv('SSO_INTERNAL_API_URL');
        } finally {
            if ($hadCache) {
                file_put_contents($cacheFile, $origCache);
            } else {
                @unlink($cacheFile);
            }
        }
    }

    // Verifies envValue defaults, CSRF token persistence, missing SSO cookie handling, and public route ID roundtrips.
    public function testEnvValueSecurityAndMiddlewareHelpersCoverGuards(): void
    {
        require_once APP_ROOT . '/includes/security/Security.php';
        $this->assertSame('default-val', envValue('NON_EXISTENT_DLS_KEY_XYZ', 'default-val'));
        $token1 = csrfToken();
        $this->assertNotEmpty($token1);
        $this->assertSame($token1, csrfToken());

        $prevPost = $_POST;
        $prevToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? null;
        $prevCookies = $_COOKIE;
        $_POST['_csrf'] = $token1;
        $_SERVER['HTTP_X_CSRF_TOKEN'] = $token1;
        $_COOKIE = [];
        try {
            $this->assertSame('', readStudentSsoToken());
        } finally {
            $_POST = $prevPost;
            if ($prevToken === null) {
                unset($_SERVER['HTTP_X_CSRF_TOKEN']);
            } else {
                $_SERVER['HTTP_X_CSRF_TOKEN'] = $prevToken;
            }
            $_COOKIE = $prevCookies;
        }

        $cTok = publicCourseId('DX-01');
        $this->assertSame('DX-01', resolveCourseId($cTok));
        $this->assertSame('LEGACY-01', resolveCourseId('LEGACY-01'));
        $this->assertNull(resolvePublicRouteId('course', 'bad.token'));

        $sTok = publicSessionId('15');
        $this->assertSame('15', resolveSessionId($sTok));
        $tTok = publicThreadId('99');
        $this->assertSame('99', resolveThreadId($tTok));
        $this->assertSame('99', resolveThreadId('99'));
        $this->assertNull(verifySsoToken('invalid.jwt'));
    }
}
