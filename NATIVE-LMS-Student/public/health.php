<?php

declare(strict_types=1);

if (function_exists('header_remove')) {
    @header_remove('X-Powered-By');
}
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');

$payload = ['ok' => true, 'service' => 'student'];
if (($_GET['db'] ?? '') === '1') {
    try {
        require_once dirname(__DIR__) . '/includes/config/Database.php';
        db()->query('SELECT 1');
        $payload['db'] = 'up';
    } catch (Throwable $error) {
        error_log('Student health DB check failed: ' . $error->getMessage());
        http_response_code(503);
        $payload = ['ok' => false, 'service' => 'student', 'db' => 'down'];
    }
}

echo json_encode($payload);
