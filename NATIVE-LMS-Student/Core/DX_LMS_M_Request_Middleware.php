<?php

declare(strict_types=1);

// Global request hardening middleware: security headers, input guards, and rate limits.
final class DxLmsMRequestMiddleware
{
    private const WINDOW_SECONDS = 60;
    private const MAX_REQUESTS = 180;
    private const IP_WINDOW_SECONDS = 60;
    private const IP_MAX_REQUESTS = 300;
    private const INVALID_REQUEST_TITLE = 'Permintaan Tidak Valid';

    // Runs all request checks before dispatching to a controller or API handler.
    public static function handle(): void
    {
        startAppSession();
        self::setSecurityHeaders();
        self::validateRequestShape();
        self::enforceIpRateLimit();
        self::enforceSessionRateLimit();
    }

    // Sets defensive HTTP response headers and disables caching on dynamic pages.
    private static function setSecurityHeaders(): void
    {
        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: DENY');
        header('Referrer-Policy: strict-origin-when-cross-origin');
        header('Permissions-Policy: camera=(), microphone=(), geolocation=(self), payment=()');
        header('Cross-Origin-Opener-Policy: same-origin');
        header('Cross-Origin-Resource-Policy: same-origin');
        header('X-XSS-Protection: 1; mode=block');
        header('Cache-Control: no-store, private');
    }

    // Collects normalized allowed request origins from APP_URL, SSO_FRONTEND_URL, and optional APP_EXTRA_ORIGINS.
    private static function resolveAllowedOrigins(): array
    {
        $extra = defined('APP_EXTRA_ORIGINS')
            ? array_map('trim', explode(',', (string) APP_EXTRA_ORIGINS))
            : [];
        $baseUrls = array_filter([
            rtrim((string) APP_URL, '/'),
            rtrim((string) SSO_FRONTEND_URL, '/'),
            ...array_map(static fn (string $url): string => rtrim($url, '/'), $extra),
        ]);
        $allowed = [];
        foreach ($baseUrls as $baseUrl) {
            $parts = parse_url($baseUrl);
            if (!is_array($parts) || empty($parts['scheme']) || empty($parts['host'])) {
                continue;
            }
            $portSuffix = isset($parts['port']) ? ':' . $parts['port'] : '';
            $allowed[] = $parts['scheme'] . '://' . $parts['host'] . $portSuffix;
            if ($parts['host'] === '127.0.0.1') {
                $allowed[] = $parts['scheme'] . '://localhost' . $portSuffix;
            } elseif ($parts['host'] === 'localhost') {
                $allowed[] = $parts['scheme'] . '://127.0.0.1' . $portSuffix;
            }
        }
        return array_unique($allowed);
    }

    // Rejects oversized payloads, disallowed origins, and suspicious query/post input.
    private static function validateRequestShape(): void
    {
        $contentLength = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
        if ($contentLength > 8 * 1024 * 1024) {
            header('Retry-After: 60');
            renderStudentErrorPage(413, 'Request Terlalu Besar', 'Ukuran data yang dikirim melebihi batas 8 MB. Kurangi ukuran lalu coba lagi.');
        }
        $origin = trim((string) ($_SERVER['HTTP_ORIGIN'] ?? ''));
        if ($origin !== '' && !in_array($origin, self::resolveAllowedOrigins(), true)) {
            renderStudentErrorPage(403, 'Akses Ditolak', 'Origin permintaan ini tidak berada dalam daftar yang diizinkan.');
        }
        if (self::containsControlByte($_GET) || self::containsControlByte($_POST)) {
            renderStudentErrorPage(400, self::INVALID_REQUEST_TITLE, 'Input request mengandung karakter yang tidak valid.');
        }
        if (self::hasPathTraversal($_GET) || self::hasPathTraversal($_POST)) {
            renderStudentErrorPage(400, self::INVALID_REQUEST_TITLE, 'Request mencurigakan diblokir oleh sistem keamanan.');
        }
        if (self::hasScriptInjection($_GET)) {
            renderStudentErrorPage(400, self::INVALID_REQUEST_TITLE, 'Karakter berbahaya terdeteksi pada input request.');
        }
        if (self::hasSqlInjection($_GET)) {
            renderStudentErrorPage(400, self::INVALID_REQUEST_TITLE, 'Pola query tidak diizinkan pada input request.');
        }
    }

    // Recursively detects raw or URL-encoded directory traversal sequences.
    private static function hasPathTraversal(mixed $value): bool
    {
        if (is_array($value)) {
            foreach ($value as $item) {
                if (self::hasPathTraversal($item)) {
                    return true;
                }
            }
            return false;
        }
        return is_string($value) && (
            str_contains($value, '../') || str_contains($value, '..\\') ||
            str_contains($value, '%2e%2e') || str_contains($value, '%2f') || str_contains($value, '%5c')
        );
    }

    // Recursively flags common script/HTML injection markers in GET parameters.
    private static function hasScriptInjection(mixed $value): bool
    {
        if (is_array($value)) {
            foreach ($value as $item) {
                if (self::hasScriptInjection($item)) {
                    return true;
                }
            }
            return false;
        }
        return is_string($value) && preg_match('/<\s*script|javascript:|data:text\/html|<\s*iframe|<\s*object/i', $value) === 1;
    }

    // Recursively flags obvious SQL injection signatures in GET parameters.
    private static function hasSqlInjection(mixed $value): bool
    {
        if (is_array($value)) {
            foreach ($value as $item) {
                if (self::hasSqlInjection($item)) {
                    return true;
                }
            }
            return false;
        }
        return is_string($value) && preg_match('/(?:\bunion\s+select\b|\binformation_schema\b|\bwaitfor\s+delay\b|\bbenchmark\(|\bpg_sleep\(|--\s*$|\/\*.*?\*\/)/i', $value) === 1;
    }

    // Recursively blocks non-printable ASCII control bytes (preserving tab/CR/LF).
    private static function containsControlByte(mixed $value): bool
    {
        if (is_array($value)) {
            foreach ($value as $item) {
                if (self::containsControlByte($item)) {
                    return true;
                }
            }
            return false;
        }
        return is_string($value) && preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', $value) === 1;
    }

    // In-process per-IP fixed-window rate limiter (300 requests / 60s).
    private static function enforceIpRateLimit(): void
    {
        static $buckets = [];
        $now = time();
        $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
        $bucket = $buckets[$ip] ?? null;
        if (!is_array($bucket) || $now - (int) ($bucket['started_at'] ?? 0) >= self::IP_WINDOW_SECONDS) {
            $bucket = ['started_at' => $now, 'count' => 0];
        }
        $bucket['count']++;
        $buckets[$ip] = $bucket;
        if ($bucket['count'] <= self::IP_MAX_REQUESTS) {
            return;
        }
        $retryAfter = max(1, self::IP_WINDOW_SECONDS - ($now - (int) $bucket['started_at']));
        header('Retry-After: ' . $retryAfter);
        renderStudentErrorPage(429, 'Terlalu Banyak Permintaan', 'Terlalu banyak permintaan dari jaringan Anda. Silakan coba lagi nanti.');
    }

    // Session-scoped fixed-window rate limiter (180 requests / 60s) with JSON/HTML 429 output.
    private static function enforceSessionRateLimit(): void
    {
        $now = time();
        $window = $_SESSION['_request_limit'] ?? null;
        if (!is_array($window) || ($now - (int) ($window['started_at'] ?? 0)) >= self::WINDOW_SECONDS) {
            $window = ['started_at' => $now, 'count' => 0];
        }

        $window['count'] = (int) $window['count'] + 1;
        $_SESSION['_request_limit'] = $window;
        if ($window['count'] <= self::MAX_REQUESTS) {
            return;
        }

        $retryAfter = max(1, self::WINDOW_SECONDS - ($now - (int) $window['started_at']));
        http_response_code(429);
        header('Retry-After: ' . $retryAfter);
        header('Cache-Control: no-store');

        $requestUri = (string) ($_SERVER['REQUEST_URI'] ?? '');
        if (str_starts_with($requestUri, '/api/') || (defined('APP_BASE_PATH') && APP_BASE_PATH !== '' && str_starts_with($requestUri, APP_BASE_PATH . '/api/'))) {
            jsonResponse(['error' => ['code' => 'RATE_LIMITED', 'message' => 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.']], 429);
        }

        renderStudentErrorPage(429, 'Terlalu Banyak Permintaan', 'Anda mengirim terlalu banyak permintaan dalam waktu singkat. Silakan tunggu sebentar sebelum melanjutkan.');
    }
}
