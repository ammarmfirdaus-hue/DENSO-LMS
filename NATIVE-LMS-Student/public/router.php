<?php
declare(strict_types=1);
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
if ($path === '/__dev_reload_stamp') {
    $remoteAddr = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    $hostName = strtolower((string) parse_url('http://' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST));
    $isLocalDev = getenv('APP_ENV') !== 'production'
        && in_array($remoteAddr, ['127.0.0.1', '::1'], true)
        && in_array($hostName, ['127.0.0.1', 'localhost'], true);
    if (!$isLocalDev) {
        http_response_code(404);
        return true;
    }
    $root = dirname(__DIR__);
    $watchDirs = ['Views', 'Controllers', 'Models', 'Core', 'includes', 'public/assets/css', 'public/assets/js'];
    $maxMtime = 0;
    foreach ($watchDirs as $dir) {
        $fullDir = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $dir);
        if (!is_dir($fullDir)) {
            continue;
        }
        $it = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($fullDir, FilesystemIterator::SKIP_DOTS)
        );
        foreach ($it as $fileInfo) {
            if ($fileInfo->isFile()) {
                $mtime = $fileInfo->getMTime();
                if ($mtime > $maxMtime) {
                    $maxMtime = $mtime;
                }
            }
        }
    }
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate');
    echo json_encode(['version' => $maxMtime]);
    return true;
}
if (str_starts_with($path, '/api/')) {
    require dirname(__DIR__) . '/api/index.php';
    return true;
}
$publicRoot = realpath(__DIR__);
$decodedPath = rawurldecode($path);
$file = realpath(__DIR__ . DIRECTORY_SEPARATOR . ltrim($decodedPath, '/\\'));
if ($path !== '/' && $publicRoot !== false && $file !== false
    && str_starts_with($file, $publicRoot . DIRECTORY_SEPARATOR)
    && is_file($file)
    && !preg_match('~(^|[\\/])\.[^\\/]+~', $decodedPath)) {
    if (function_exists('header_remove')) {
        @header_remove('X-Powered-By');
    }
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: same-origin');
    if (str_starts_with($decodedPath, '/uploads/quiz-answers/')) {
        require_once dirname(__DIR__) . '/includes/Config.php';
        require_once dirname(__DIR__) . '/includes/Security.php';
        $baseFile = basename($decodedPath);
        $proxyKey = trim((string) ($_SERVER['HTTP_X_INTERNAL_PROXY_KEY'] ?? ''));
        $secret = defined('SSO_JWT_SECRET') ? (string) SSO_JWT_SECRET : '';
        $expectedProxyKey = $secret !== '' ? hash_hmac('sha256', 'answer-file:' . $baseFile, $secret) : '';
        $proxyAuthorized = $secret !== '' && $proxyKey !== '' && hash_equals($expectedProxyKey, $proxyKey);
        if (!$proxyAuthorized) {
            startAppSession();
            $claims = verifySsoToken(readStudentSsoToken());
            $role = strtolower((string) ($claims['role'] ?? ''));
            $isStaff = in_array($role, ['admin', 'teacher'], true);
            $sessionStudentId = (int) ($_SESSION['student_id'] ?? ($claims['student_id'] ?? 0));
            $fileOwnerId = preg_match('/^qa_(\d+)_/i', $baseFile, $m) ? (int) $m[1] : 0;
            $isOwnerStudent = $sessionStudentId > 0 && $fileOwnerId === $sessionStudentId;
            if (!$isStaff && !$isOwnerStudent) {
                http_response_code(403);
                header('Cache-Control: no-store');
                echo 'Akses file jawaban ditolak.';
                return true;
            }
        }
    }
    $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    $mimeMap = [
        'png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg',
        'gif' => 'image/gif', 'webp' => 'image/webp', 'avif' => 'image/avif',
        'svg' => 'image/svg+xml', 'ico' => 'image/x-icon',
        'woff' => 'font/woff', 'woff2' => 'font/woff2', 'ttf' => 'font/ttf', 'otf' => 'font/otf',
        'css' => 'text/css; charset=utf-8', 'js' => 'application/javascript; charset=utf-8',
        'webmanifest' => 'application/manifest+json; charset=utf-8',
        'json' => 'application/json; charset=utf-8',
    ];
    $serveWithHeaders = function (string $cacheControl, array $extraHeaders = []) use ($file, $ext, $mimeMap): bool {
        $mtime = (int) (@filemtime($file) ?: 0);
        $size = (int) (@filesize($file) ?: 0);
        $etag = sprintf('"%x-%x"', $mtime, $size);
        header('Cache-Control: ' . $cacheControl);
        header('ETag: ' . $etag);
        if ($mtime > 0) {
            header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $mtime) . ' GMT');
        }
        foreach ($extraHeaders as $k => $v) {
            header($k . ': ' . $v);
        }
        if (isset($mimeMap[$ext])) {
            header('Content-Type: ' . $mimeMap[$ext]);
        }
        $ifNoneMatch = trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''));
        if ($ifNoneMatch !== '' && $ifNoneMatch === $etag) {
            http_response_code(304);
            return true;
        }
        header('Content-Length: ' . $size);
        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') {
            readfile($file);
        }
        return true;
    };

    if ($decodedPath === '/manifest.webmanifest') {
        return $serveWithHeaders('no-cache');
    } elseif ($decodedPath === '/sw.js') {
        return $serveWithHeaders('no-cache', ['Service-Worker-Allowed' => '/']);
    } elseif (str_starts_with($decodedPath, '/uploads/quiz-answers/')) {
        return $serveWithHeaders('private, max-age=86400');
    } elseif (preg_match('~^/(?:assets/(?:img|fonts)/|uploads/).+\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf)$~i', $decodedPath)) {
        return $serveWithHeaders('public, max-age=31536000, immutable', ['Access-Control-Allow-Origin' => '*']);
    } elseif ($ext === 'css' || $ext === 'js') {
        return $serveWithHeaders('public, max-age=3600');
    }
    return false;
}
require dirname(__DIR__) . '/index.php';
