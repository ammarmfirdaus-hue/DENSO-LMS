<?php

declare(strict_types=1);
require_once dirname(__DIR__) . '/includes/security/Security.php';
require_once dirname(__DIR__) . '/Core/DX_LMS_M_Request_Middleware.php';
require_once dirname(__DIR__) . '/includes/services/DX_LMS_M_Student_Api.php';
require_once dirname(__DIR__) . '/includes/utils/Pagination.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    jsonResponse(['error' => ['code' => 'METHOD_NOT_ALLOWED', 'message' => 'API ini hanya menerima GET.']], 405);
}
header('Permissions-Policy: camera=(), microphone=(), geolocation=(self)');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
if (APP_ENV === 'production') {
    header('Strict-Transport-Security: max-age=31536000');
}
DxLmsMRequestMiddleware::handle();
requireStudent();

$studentId = (int) ($_SESSION['student_id'] ?? 0);
$studentNpk = (string) ($_SESSION['student_npk'] ?? '');
$studentName = (string) ($_SESSION['student_name'] ?? '');
$ssoToken = readStudentSsoToken();
// Release PHP's exclusive session file lock immediately on read-only API requests so concurrent calls run in parallel.
if (session_status() === PHP_SESSION_ACTIVE) {
    session_write_close();
}

try {
    $resource = $_GET['resource'] ?? '';
    if ($resource === 'courses') {
        $page = paginateApiRows(apiCourses($studentId));
        $payload = ['data' => $page['data']];
        if ($page['pagination'] !== null) {
            $payload['pagination'] = $page['pagination'];
        }
        jsonResponse($payload);
    }
    if ($resource === 'dashboard') {
        jsonResponse(['data' => apiDashboard($studentId)]);
    }
    if ($resource === 'me') {
        jsonResponse(['data' => ['npk' => $studentNpk, 'fullname' => $studentName]]);
    }
    if ($resource === 'sso-token') {
        if ($ssoToken === '') {
            jsonResponse(['error' => ['code' => 'UNAUTHENTICATED', 'message' => 'Silakan masuk kembali.']], 401);
        }
        jsonResponse(['data' => ['token' => $ssoToken]]);
    }
    jsonResponse(['error' => ['code' => 'NOT_FOUND', 'message' => 'Resource tidak tersedia.']], 404);
} catch (Throwable $error) {
    error_log($error->__toString());
    jsonResponse(['error' => ['code' => 'INTERNAL_ERROR', 'message' => 'Data belum dapat dimuat.']], 500);
}
