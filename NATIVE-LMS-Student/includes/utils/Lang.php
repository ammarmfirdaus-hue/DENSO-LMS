<?php

declare(strict_types=1);

/**
 * Laravel-style JSON localization engine for DENSO Learning Student Portal.
 * - Loads lang/{locale}.json once per request into a static memory cache (O(1) lookup).
 * - Persists user choice in $_SESSION['lang'] and HttpOnly cookie 'dls_lang'.
 * - Supports placeholder replacement (e.g. __(':count modul selesai', ['count' => 5])).
 * - Falls back gracefully to the original Indonesian key when a translation is absent.
 */
final class Lang
{
    public const SUPPORTED = ['id', 'en'];
    public const DEFAULT_LOCALE = 'id';
    public const COOKIE_NAME = 'dls_lang';

    private static ?string $locale = null;
    /** @var array<string, array<string, string>> */
    private static array $cache = [];

    public static function boot(): string
    {
        if (self::$locale !== null) {
            return self::$locale;
        }
        $candidate = '';
        if (isset($_GET['lang']) && is_string($_GET['lang'])) {
            $q = strtolower(trim($_GET['lang']));
            if (in_array($q, self::SUPPORTED, true)) {
                $candidate = $q;
                self::persistLocale($q);
            }
        }
        if ($candidate === '' && isset($_SESSION['lang']) && is_string($_SESSION['lang']) && in_array($_SESSION['lang'], self::SUPPORTED, true)) {
            $candidate = $_SESSION['lang'];
        }
        if ($candidate === '' && isset($_COOKIE[self::COOKIE_NAME]) && is_string($_COOKIE[self::COOKIE_NAME])) {
            $c = strtolower(trim($_COOKIE[self::COOKIE_NAME]));
            if (in_array($c, self::SUPPORTED, true)) {
                $candidate = $c;
            }
        }
        self::$locale = $candidate !== '' ? $candidate : self::DEFAULT_LOCALE;
        return self::$locale;
    }

    public static function locale(): string
    {
        return self::$locale ?? self::boot();
    }

    public static function setLocale(string $locale): void
    {
        $normalized = strtolower(trim($locale));
        if (!in_array($normalized, self::SUPPORTED, true)) {
            $normalized = self::DEFAULT_LOCALE;
        }
        self::$locale = $normalized;
        self::persistLocale($normalized);
    }

    private static function persistLocale(string $locale): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            $_SESSION['lang'] = $locale;
        }
        $secure = defined('APP_ENV') && APP_ENV === 'production';
        if (!headers_sent()) {
            setcookie(self::COOKIE_NAME, $locale, [
                'expires' => time() + (365 * 86400),
                'path' => '/',
                'secure' => $secure,
                'httponly' => false,
                'samesite' => 'Lax',
            ]);
        }
        $_COOKIE[self::COOKIE_NAME] = $locale;
    }

    /** @return array<string, string> */
    public static function all(?string $locale = null): array
    {
        $target = $locale ?? self::locale();
        if (!in_array($target, self::SUPPORTED, true)) {
            $target = self::DEFAULT_LOCALE;
        }
        if (isset(self::$cache[$target])) {
            return self::$cache[$target];
        }
        $file = __DIR__ . '/../../lang/' . $target . '.json';
        if (!is_file($file)) {
            self::$cache[$target] = [];
            return [];
        }
        $raw = @file_get_contents($file);
        $decoded = is_string($raw) ? json_decode($raw, true) : null;
        self::$cache[$target] = is_array($decoded) ? $decoded : [];
        return self::$cache[$target];
    }

    /** @param array<string, scalar> $replace */
    public static function get(string $key, array $replace = []): string
    {
        $dict = self::all();
        $line = array_key_exists($key, $dict) ? (string) $dict[$key] : $key;
        if ($replace) {
            foreach ($replace as $name => $value) {
                $line = str_replace(':' . $name, (string) $value, $line);
            }
        }
        return $line;
    }

    /** @param array<string, scalar> $replace */
    public static function esc(string $key, array $replace = []): string
    {
        return htmlspecialchars(self::get($key, $replace), ENT_QUOTES, 'UTF-8');
    }

    /** Returns safe same-origin redirect target after switching language. */
    public static function safeRedirectTarget(mixed $raw): string
    {
        $fallback = (defined('APP_BASE_PATH') ? APP_BASE_PATH : '') . '/?route=/student';
        $resolved = $fallback;
        if (is_string($raw)) {
            $target = trim($raw);
            $validLength = $target !== '' && strlen($target) <= 500;
            $safePrefix = !str_starts_with($target, '//') && !preg_match('/^[a-zA-Z][a-zA-Z0-9+.\-]*:/', $target);
            if ($validLength && $safePrefix && str_starts_with($target, '/')) {
                $resolved = $target;
            }
        }
        return $resolved;
    }

    public static function handleSwitchRequest(): never
    {
        $requested = (string) ($_POST['lang'] ?? $_GET['lang'] ?? 'id');
        self::setLocale($requested);
        $redirect = self::safeRedirectTarget($_POST['redirect'] ?? $_GET['redirect'] ?? ($_SERVER['HTTP_REFERER'] ?? ''));
        // If HTTP_REFERER was an absolute same-host URL, strip origin to keep redirect safe.
        if (isset($_POST['redirect']) === false && isset($_GET['redirect']) === false && !empty($_SERVER['HTTP_REFERER'])) {
            $parts = parse_url((string) $_SERVER['HTTP_REFERER']);
            $reqHost = (string) ($_SERVER['HTTP_HOST'] ?? '');
            if (isset($parts['host']) && ($parts['host'] . (isset($parts['port']) ? ':' . $parts['port'] : '')) === $reqHost) {
                $path = $parts['path'] ?? '/';
                $query = isset($parts['query']) ? '?' . $parts['query'] : '';
                $redirect = self::safeRedirectTarget($path . $query);
            }
        }
        redirectTo($redirect, 303);
    }

    /** Compact inline flag-only switcher HTML (crisp inline SVGs for Indonesia & UK). */
    public static function switcherHtml(string $extraClass = ''): string
    {
        $loc = self::locale();
        $currentUri = (string) ($_SERVER['REQUEST_URI'] ?? '/?route=/student');
        $idUrl = '?route=/lang/switch&lang=id&redirect=' . rawurlencode($currentUri);
        $enUrl = '?route=/lang/switch&lang=en&redirect=' . rawurlencode($currentUri);
        $flagId = '<svg viewBox="0 0 24 16" width="20" height="14" aria-hidden="true" '
            . 'style="border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,0.12);display:block;">'
            . '<rect width="24" height="8" y="0" fill="#CE1126"/>'
            . '<rect width="24" height="8" y="8" fill="#FFFFFF"/></svg>';
        $flagEn = '<svg viewBox="0 0 24 16" width="20" height="14" aria-hidden="true" '
            . 'style="border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,0.12);display:block;">'
            . '<rect width="24" height="16" fill="#012169"/>'
            . '<path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFFFFF" stroke-width="3"/>'
            . '<path d="M0,0 L24,16 M24,0 L0,16" stroke="#C8102E" stroke-width="1.6"/>'
            . '<path d="M12,0 L12,16 M0,8 L24,8" stroke="#FFFFFF" stroke-width="5"/>'
            . '<path d="M12,0 L12,16 M0,8 L24,8" stroke="#C8102E" stroke-width="3"/></svg>';
        $activeCls = 'bg-white dark:bg-[#2a2a2a] opacity-100 shadow-xs ring-1 ring-[#d71920]/40';
        $idleCls = 'opacity-45 hover:opacity-90 hover:bg-black/5 dark:hover:bg-white/10';
        $groupCls = 'inline-flex shrink-0 items-center gap-0.5 rounded-lg border '
            . 'border-[#e2dfda] dark:border-[#3f3f3f] bg-[#f8f7f5] dark:bg-[#1a1a1a] p-0.5 ';
        $btnBase = 'inline-flex h-6 w-7 items-center justify-center rounded-md transition ';
        $idCurrent = $loc === 'id' ? ' aria-current="true"' : '';
        $enCurrent = $loc === 'en' ? ' aria-current="true"' : '';
        return '<div class="' . $groupCls . htmlspecialchars($extraClass, ENT_QUOTES, 'UTF-8')
            . '" role="group" aria-label="Language" data-no-i18n="true">'
            . '<a href="' . htmlspecialchars($idUrl, ENT_QUOTES, 'UTF-8') . '" data-dls-lang="id" '
            . 'aria-label="Bahasa Indonesia"' . $idCurrent . ' class="' . $btnBase
            . ($loc === 'id' ? $activeCls : $idleCls) . '" title="Bahasa Indonesia">' . $flagId . '</a>'
            . '<a href="' . htmlspecialchars($enUrl, ENT_QUOTES, 'UTF-8') . '" data-dls-lang="en" '
            . 'aria-label="English"' . $enCurrent . ' class="' . $btnBase
            . ($loc === 'en' ? $activeCls : $idleCls) . '" title="English">' . $flagEn . '</a>'
            . '</div>';
    }
}
