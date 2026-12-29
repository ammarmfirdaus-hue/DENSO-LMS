<?php

declare(strict_types=1);

if (!function_exists('dlsPhpLog')) {
    // Writes a single-line structured log entry to stderr with sensitive values redacted.
    function dlsPhpLog(string $level, string $action, string $resource, string $message): void
    {
        $ts = date('Y-m-d H:i:s');
        $lvl = strtoupper($level);
        $act = strtoupper($action);
        $res = strtoupper($resource);
        $clean = preg_replace('/(password|token|secret|apikey|api_key|authorization)\s*[:=]\s*\S+/i', '$1=[REDACTED]', $message);
        $clean = trim(str_replace(["\r", "\n"], ' ', (string) $clean));
        $useJson = strtolower((string) (getenv('LOG_FORMAT') ?: '')) === 'json';
        if ($useJson) {
            $line = json_encode([
                'timestamp' => gmdate('c'),
                'service' => 'denso-lms-student',
                'level' => $lvl,
                'action' => $act,
                'resource' => $res,
                'message' => $clean,
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . PHP_EOL;
        } else {
            $line = "[{$ts}] [PHP] [{$lvl}] [{$act}] [{$res}] {$clean}" . PHP_EOL;
        }
        $stderr = @fopen('php://stderr', 'wb');
        if ($stderr) {
            @fwrite($stderr, $line);
            @fclose($stderr);
        } else {
            @error_log(rtrim($line));
        }
    }

    // Maps a request route and HTTP method to a structured action tag.
    function dlsResolveRequestAction(string $route, string $method): string
    {
        if (strpos($route, '/auth/process') !== false || (strpos($route, '/login') !== false && $method === 'POST')) {
            return 'LOGIN';
        }
        if (strpos($route, '/auth/logout') !== false) {
            return 'LOGOUT';
        }
        return match ($method) {
            'POST' => 'CREATE',
            'PUT', 'PATCH' => 'UPDATE',
            'DELETE' => 'DELETE',
            default => 'READ',
        };
    }

    // Logs fatal PHP errors and non-asset HTTP request summaries on shutdown.
    function dlsLogShutdownRequest(float $reqStart): void
    {
        $lastError = error_get_last();
        $fatalTypes = [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR];
        if ($lastError && in_array($lastError['type'], $fatalTypes, true)) {
            $shortFile = basename((string) $lastError['file']);
            dlsPhpLog('CRITICAL', 'FATAL', 'PHP_SHUTDOWN', "{$lastError['message']} ({$shortFile}:{$lastError['line']})");
        }

        $uri = (string) ($_SERVER['REQUEST_URI'] ?? '/');
        $path = (string) (parse_url($uri, PHP_URL_PATH) ?? '/');
        if ($path === '/__dev_reload_stamp' || preg_match('/\.(css|js|png|jpg|jpeg|gif|svg|ico|woff2?|ttf|map)$/i', $path)) {
            return;
        }
        $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
        $status = http_response_code();
        if ($status === false) {
            $status = 200;
        }
        $route = (string) ($_GET['route'] ?? $path);
        $durationMs = round((microtime(true) - $reqStart) * 1000, 1);
        $action = dlsResolveRequestAction($route, $method);
        $level = 'INFO';
        if ($status >= 500) {
            $level = 'ERROR';
        } elseif ($status >= 400) {
            $level = 'WARNING';
        }
        dlsPhpLog($level, $action, 'HTTP', "{$method} {$route} -> {$status} ({$durationMs}ms)");
    }

    // Registers PHP error, uncaught exception, and request-duration shutdown loggers once per process.
    function dlsInstallDevErrorHandlers(): void
    {
        static $installed = false;
        if ($installed) {
            return;
        }
        $installed = true;
        $reqStart = microtime(true);

        set_error_handler(static function (int $severity, string $message, string $file, int $line): bool {
            if (!(error_reporting() & $severity)) {
                return false;
            }
            $warnTypes = [E_WARNING, E_NOTICE, E_USER_WARNING, E_USER_NOTICE, E_DEPRECATED, E_USER_DEPRECATED];
            $level = in_array($severity, $warnTypes, true) ? 'WARNING' : 'ERROR';
            $shortFile = basename($file);
            dlsPhpLog($level, 'RUNTIME', 'PHP_ERROR', "{$message} ({$shortFile}:{$line})");
            return false;
        });

        set_exception_handler(static function (Throwable $e): void {
            $shortFile = basename($e->getFile());
            dlsPhpLog('ERROR', 'EXCEPTION', 'UNCAUGHT', get_class($e) . ': ' . $e->getMessage() . " ({$shortFile}:{$e->getLine()})");
            if (!headers_sent()) {
                http_response_code(500);
                echo 'Terjadi kesalahan internal pada aplikasi Student.';
            }
        });

        register_shutdown_function(static function () use ($reqStart): void {
            dlsLogShutdownRequest($reqStart);
        });
    }
}
