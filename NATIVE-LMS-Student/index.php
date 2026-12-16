<?php
declare(strict_types=1);
ini_set('display_errors', '0');
error_reporting(E_ALL);

require_once __DIR__ . '/includes/Config.php';
require_once __DIR__ . '/includes/DevLogger.php';
require_once __DIR__ . '/includes/Security.php';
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
$devLiveHighlightConnect = APP_ENV === 'development' ? ' http://127.0.0.1:47821' : '';
header("Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://www.youtube.com https://s.ytimg.com https://player.vimeo.com{$devLiveHighlightConnect}; style-src 'self' 'unsafe-inline'; font-src 'self' data:; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; connect-src 'self' {$apiOriginsCsp}{$devLiveHighlightConnect}; img-src 'self' data: blob: {$apiOriginsCsp} https://*.google.com https://*.googleapis.com; media-src 'self' data: blob: {$apiOriginsCsp}; frame-src 'self' blob: {$apiOriginsCsp} https://maps.google.com https://www.google.com https://youtube.com https://www.youtube.com https://youtube-nocookie.com https://www.youtube-nocookie.com https://youtu.be https://www.youtu.be https://vimeo.com https://www.vimeo.com https://player.vimeo.com");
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
$routes = studentRouteCatalog();
foreach ($routes as $path => $action) $router->add($path, $action);

$route = $_GET['route'] ?? '/';
if (!is_string($route) || $route === '' || strlen($route) > 160 || !preg_match('/^\/[a-zA-Z0-9_\-\/]*$/', $route)) {
    renderStudentErrorPage(404);
}
if (isset($routes[$route])) requireStudent();
$router->dispatch($route);
