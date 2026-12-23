<?php
declare(strict_types=1);

putenv('APP_ENV=testing');
putenv('SSO_JWT_SECRET=native-tests-only-secret-value-32-characters-minimum');
putenv('SSO_JWT_ISSUER=dls-test-suite');
putenv('SSO_JWT_AUDIENCE=dls-test-suite');
putenv('SESSION_NAME=DLS_TEST_SESSION');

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
    function db(): PDO
    {
        return $GLOBALS['__DLS_TEST_PDO'];
    }
}

require_once APP_ROOT . '/includes/Security.php';
require_once APP_ROOT . '/includes/Pagination.php';
require_once APP_ROOT . '/includes/DX_LMS_M_Functions.php';
require_once APP_ROOT . '/Core/DX_LMS_M_Router.php';
require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';

if (!function_exists('signStudentCookieForTest')) {
    function signStudentCookieForTest(): string
    {
        $now = time();
        $enc = static fn (array $d): string => rtrim(strtr(base64_encode((string) json_encode($d)), '+/', '-_'), '=');
        $h = $enc(['alg' => 'HS256', 'typ' => 'JWT']);
        $p = $enc([
            'sub' => '400001',
            'student_id' => 1,
            'name' => 'Dina Rahmawati',
            'role' => 'student',
            'iss' => SSO_JWT_ISSUER,
            'aud' => SSO_JWT_AUDIENCE,
            'iat' => $now - 5,
            'exp' => $now + 3600,
        ]);
        $s = rtrim(strtr(base64_encode(hash_hmac('sha256', "$h.$p", SSO_JWT_SECRET, true)), '+/', '-_'), '=');
        return "$h.$p.$s";
    }
}
