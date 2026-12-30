<?php

declare(strict_types=1);

putenv('APP_ENV=testing');
// Note: SQLite PDO extensions for TestSqlShimPdo are preloaded by the PHPUnit runtime/container.
putenv('SSO_JWT_SECRET=native-tests-only-secret-value-32-characters-minimum');
putenv('SSO_JWT_ISSUER=dls-test-suite');
putenv('SSO_JWT_AUDIENCE=dls-test-suite');
putenv('SESSION_NAME=DLS_TEST_SESSION');
// Point SSO calls at a test-dedicated port so mocks never collide with the live backend on :3001.
putenv('SSO_INTERNAL_API_URL=http://127.0.0.1:3099/api/v1');
// Ensure mock `php -S` servers inside tests never inherit the production 1024-worker pool setting.
putenv('PHP_CLI_SERVER_WORKERS=1');
$_ENV['PHP_CLI_SERVER_WORKERS'] = '1';
$_SERVER['PHP_CLI_SERVER_WORKERS'] = '1';

if (!defined('DLS_TEST_EMBEDDED')) {
    define('DLS_TEST_EMBEDDED', true);
}
if (!defined('DLS_TEST_THROW_JSON_RESPONSE')) {
    define('DLS_TEST_THROW_JSON_RESPONSE', true);
}
if (!defined('APP_ROOT')) {
    define('APP_ROOT', dirname(__DIR__));
}

chdir(APP_ROOT);
require_once APP_ROOT . '/tests/helpers/TestSqlShimPdo.php';

if (!function_exists('db')) {
    $GLOBALS['__DLS_TEST_PDO'] = new TestSqlShimPdo();
    // Returns the in-memory SQLite shim PDO instance for offline PHPUnit runs.
    function db(): PDO
    {
        return $GLOBALS['__DLS_TEST_PDO'];
    }
}

require_once APP_ROOT . '/includes/security/Security.php';
require_once APP_ROOT . '/includes/utils/Pagination.php';
require_once APP_ROOT . '/includes/utils/DX_LMS_M_Functions.php';
require_once APP_ROOT . '/Core/DX_LMS_M_Router.php';
require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';

// Initialize strict session settings before PHPUnit prints output to stdout.
if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
    startAppSession();
}

if (!function_exists('signStudentCookieForTest')) {
    // Signs a valid HS256 student SSO cookie token for test requests.
    function signStudentCookieForTest(array $overrides = []): string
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
        ], $overrides));
        $s = rtrim(strtr(base64_encode(hash_hmac('sha256', "$h.$p", SSO_JWT_SECRET, true)), '+/', '-_'), '=');
        return "$h.$p.$s";
    }
}
