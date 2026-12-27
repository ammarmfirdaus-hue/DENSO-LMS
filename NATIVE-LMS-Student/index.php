<?php

declare(strict_types=1);
ini_set('display_errors', '0');
error_reporting(E_ALL);

require_once __DIR__ . '/includes/Config.php';
require_once __DIR__ . '/includes/DevLogger.php';
require_once __DIR__ . '/includes/Security.php';
require_once __DIR__ . '/includes/Lang.php';
Lang::boot();
require_once __DIR__ . '/Core/DX_LMS_M_Request_Middleware.php';
require_once __DIR__ . '/Core/DX_LMS_M_Route_Catalog.php';
require_once __DIR__ . '/includes/DX_LMS_M_Functions.php';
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
$apiParts = parse_url(SSO_API_URL);
$apiOrigin = isset($apiParts['scheme'], $apiParts['host'])
    ? $apiParts['scheme'] . '://' . $apiParts['host'] . (isset($apiParts['port']) ? ':' . $apiParts['port'] : '')
    : "'self'";
$apiOriginsList = [$apiOrigin];
if (str_contains($apiOrigin, '://127.0.0.1')) {
    $apiOriginsList[] = str_replace('://127.0.0.1', '://localhost', $apiOrigin);
} elseif (str_contains($apiOrigin, '://localhost')) {
    $apiOriginsList[] = str_replace('://localhost', '://127.0.0.1', $apiOrigin);
}
$apiOriginsCsp = implode(' ', array_unique($apiOriginsList));
$frontendParts = parse_url(defined('SSO_FRONTEND_URL') ? SSO_FRONTEND_URL : '');
$frontendOriginsList = [];
if (isset($frontendParts['scheme'], $frontendParts['host'])) {
    $feOrigin = $frontendParts['scheme'] . '://' . $frontendParts['host'] . (isset($frontendParts['port']) ? ':' . $frontendParts['port'] : '');
    $frontendOriginsList[] = $feOrigin;
    if (str_contains($feOrigin, '://127.0.0.1')) {
        $frontendOriginsList[] = str_replace('://127.0.0.1', '://localhost', $feOrigin);
    } elseif (str_contains($feOrigin, '://localhost')) {
        $frontendOriginsList[] = str_replace('://localhost', '://127.0.0.1', $feOrigin);
    }
}
$formActionCsp = trim("'self' " . implode(' ', array_unique($frontendOriginsList)));
header("Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://www.youtube.com https://s.ytimg.com https://player.vimeo.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action {$formActionCsp}; connect-src 'self' {$apiOriginsCsp}; img-src 'self' data: blob: {$apiOriginsCsp} https://*.google.com https://*.googleapis.com; media-src 'self' data: blob: {$apiOriginsCsp}; frame-src 'self' blob: {$apiOriginsCsp} https://maps.google.com https://www.google.com https://youtube.com https://www.youtube.com https://youtube-nocookie.com https://www.youtube-nocookie.com https://youtu.be https://www.youtu.be https://vimeo.com https://www.vimeo.com https://player.vimeo.com");
if (APP_ENV === 'production' || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')) {
    header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
}
DX_LMS_M_Request_Middleware::handle();

date_default_timezone_set('Asia/Jakarta');
dlsInstallDevErrorHandlers();
$router = new DX_LMS_M_Router();
$router->add('/', 'DX_LMS_M_Auth@login');
$router->add('/login', 'DX_LMS_M_Auth@login');
$router->add('/auth/process', 'DX_LMS_M_Auth@processLogin');
$router->add('/auth/logout', 'DX_LMS_M_Auth@logout');
$router->add('/auth/teacher-mode', 'DX_LMS_M_Auth@teacherMode');
$router->add('/lang/switch', 'DX_LMS_M_Auth@login'); // handled below before auth guard
$router->add('/auth/2fa', 'DX_LMS_M_TwoFactor@verifyPage');
$router->add('/auth/2fa/cancel', 'DX_LMS_M_TwoFactor@cancel');
$router->add('/api/auth/2fa/assert-options', 'DX_LMS_M_TwoFactor@assertOptions');
$router->add('/api/auth/2fa/verify-assertion', 'DX_LMS_M_TwoFactor@verifyAssertion');
$router->add('/api/auth/2fa/email/resend', 'DX_LMS_M_TwoFactor@emailResend');
$router->add('/api/auth/2fa/email/verify', 'DX_LMS_M_TwoFactor@emailVerify');
$router->add('/api/student/2fa/status', 'DX_LMS_M_TwoFactor@status');
$router->add('/api/student/2fa/set-method', 'DX_LMS_M_TwoFactor@setMethod');
$router->add('/api/student/2fa/email/confirm-enable', 'DX_LMS_M_TwoFactor@emailConfirmEnable');
$router->add('/api/student/2fa/register-options', 'DX_LMS_M_TwoFactor@registerOptions');
$router->add('/api/student/2fa/register-verify', 'DX_LMS_M_TwoFactor@registerVerify');
$router->add('/api/student/2fa/toggle', 'DX_LMS_M_TwoFactor@toggle');
$router->add('/api/student/2fa/delete', 'DX_LMS_M_TwoFactor@deleteDevice');
$routes = studentRouteCatalog();
foreach ($routes as $path => $action) {
    $router->add($path, $action);
}

$route = $_GET['route'] ?? '/';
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
