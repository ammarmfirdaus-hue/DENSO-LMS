<?php

declare(strict_types=1);
ini_set('display_errors', '0');
error_reporting(E_ALL);

require_once __DIR__ . '/includes/config/Config.php';
require_once __DIR__ . '/includes/utils/DevLogger.php';
require_once __DIR__ . '/includes/security/Security.php';
require_once __DIR__ . '/includes/utils/Lang.php';
Lang::boot();
require_once __DIR__ . '/Core/DX_LMS_M_Request_Middleware.php';
require_once __DIR__ . '/Core/DX_LMS_M_Route_Catalog.php';
require_once __DIR__ . '/includes/utils/DX_LMS_M_Functions.php';
require_once __DIR__ . '/Models/Student/DX_LMS_M_Student_Data.php';
require_once __DIR__ . '/Core/DX_LMS_M_Router.php';
require_once __DIR__ . '/Core/DX_LMS_M_Controller.php';

if (function_exists('header_remove')) {
    @header_remove('X-Powered-By');
}
if (extension_loaded('zlib') && !headers_sent() && str_contains(strtolower((string) ($_SERVER['HTTP_ACCEPT_ENCODING'] ?? '')), 'gzip')) {
    ob_start('ob_gzhandler');
}

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('X-Frame-Options: DENY');
header('Permissions-Policy: camera=(), microphone=(), geolocation=(self), payment=()');
$buildOriginAliases = static function (string $urlValue, array $fallback): array {
    $parts = parse_url($urlValue);
    if (!isset($parts['scheme'], $parts['host'])) {
        return $fallback;
    }
    $port = isset($parts['port']) ? ':' . $parts['port'] : '';
    $origin = $parts['scheme'] . '://' . $parts['host'] . $port;
    $loopbackIp = '://127.0.0.1';
    $loopbackHost = '://localhost';
    $list = [$origin];
    if (str_contains($origin, $loopbackIp)) {
        $list[] = str_replace($loopbackIp, $loopbackHost, $origin);
    } elseif (str_contains($origin, $loopbackHost)) {
        $list[] = str_replace($loopbackHost, $loopbackIp, $origin);
    }
    return array_unique($list);
};
$apiOriginsList = $buildOriginAliases(SSO_API_URL, ["'self'"]);
$apiOriginsCsp = implode(' ', $apiOriginsList);
$frontendUrl = defined('SSO_FRONTEND_URL') ? SSO_FRONTEND_URL : '';
$frontendOriginsList = $buildOriginAliases($frontendUrl, []);
$localApiWildcard = APP_ENV === 'production' ? '' : ' http://127.0.0.1:* http://localhost:*';
$formActionCsp = trim("'self' " . implode(' ', $frontendOriginsList) . $localApiWildcard);
$cspNonce = dlsCspNonce();
header("Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-{$cspNonce}' https://www.youtube.com https://s.ytimg.com https://player.vimeo.com https://static.cloudflareinsights.com; script-src-attr 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action {$formActionCsp}; connect-src 'self' https: {$apiOriginsCsp}{$localApiWildcard}; img-src 'self' data: blob: https: {$apiOriginsCsp}{$localApiWildcard}; media-src 'self' data: blob: https: {$apiOriginsCsp}{$localApiWildcard}; frame-src 'self' blob: https: {$apiOriginsCsp}{$localApiWildcard}");
if (APP_ENV === 'production' || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')) {
    header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
}
DxLmsMRequestMiddleware::handle();

date_default_timezone_set('Asia/Jakarta');
dlsInstallDevErrorHandlers();
$authLoginAction = 'DX_LMS_M_Auth@login';
$router = new DxLmsMRouter();
$router->add('/', $authLoginAction);
$router->add('/login', $authLoginAction);
$router->add('/auth/process', 'DX_LMS_M_Auth@processLogin');
$router->add('/auth/logout', 'DX_LMS_M_Auth@logout');
$router->add('/auth/teacher-mode', 'DX_LMS_M_Auth@teacherMode');
$router->add('/lang/switch', $authLoginAction); // handled below before auth guard
$router->add('/auth/2fa', 'DX_LMS_M_TwoFactor@verifyPage');
$router->add('/auth/2fa/cancel', 'DX_LMS_M_TwoFactor@cancel');
$router->add('/api/auth/2fa/email/resend', 'DX_LMS_M_TwoFactor@emailResend');
$router->add('/api/auth/2fa/email/verify', 'DX_LMS_M_TwoFactor@emailVerify');
$router->add('/api/student/2fa/status', 'DX_LMS_M_TwoFactor@status');
$router->add('/api/student/2fa/set-method', 'DX_LMS_M_TwoFactor@setMethod');
$router->add('/api/student/2fa/email/confirm-enable', 'DX_LMS_M_TwoFactor@emailConfirmEnable');
$router->add('/api/student/2fa/toggle', 'DX_LMS_M_TwoFactor@toggle');
$router->add('/verify', 'DX_LMS_M_Auth@verifyCertificate');
$routes = studentRouteCatalog();
foreach ($routes as $path => $action) {
    $router->add($path, $action);
}

$route = $_GET['route'] ?? null;
if (!is_string($route) || $route === '') {
    $reqPath = parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
    $route = is_string($reqPath) && $reqPath !== '' ? $reqPath : '/';
    if ($route !== '/index.php' && $route !== '/') {
        $route = rtrim($route, '/') ?: '/';
    } else {
        $route = '/';
    }
}
if ($route === '/lang/switch') {
    startAppSession();
    Lang::handleSwitchRequest();
}
if (!is_string($route) || $route === '' || strlen($route) > 160 || !preg_match('/^\/[a-zA-Z0-9_\-\/]*$/', $route)) {
    renderStudentErrorPage(404);
}
if (isset($routes[$route])) {
    requireStudent();
}
$router->dispatch($route);
