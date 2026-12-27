<?php

declare(strict_types=1);

require_once __DIR__ . '/Config.php';
require_once __DIR__ . '/security/RouteIds.php';
require_once __DIR__ . '/security/HtmlSanitizer.php';

// Starts the hardened PHP session (strict ID mode, HttpOnly, SameSite=Lax, no caching).
function startAppSession(): void
{
    if (session_status() !== PHP_SESSION_NONE) {
        return;
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.use_trans_sid', '0');
    ini_set('session.cookie_httponly', '1');
    ini_set('session.cookie_samesite', 'Lax');
    ini_set('session.gc_maxlifetime', '259200');
    session_name(SESSION_NAME);
    session_set_cookie_params([ // NOSONAR: local HTTP dev fallback; production enforces HTTPS in Config.php.
        'httponly' => true,
        'secure' => APP_ENV === 'production' || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
        'samesite' => 'Lax',
        'path' => '/'
    ]);
    session_start();
    header('Cache-Control: no-store, private');
    header('Pragma: no-cache');
}

// Decodes a Base64Url-encoded string strictly, returning null on invalid input.
function decodeBase64Url(string $value): ?string
{
    $decoded = base64_decode(strtr($value, '-_', '+/') . str_repeat('=', (4 - strlen($value) % 4) % 4), true);
    return $decoded === false ? null : $decoded;
}

// Verifies HS256 signature, issuer, audience, expiry, and role claims of a backend SSO JWT.
function verifySsoToken(string $token): ?array
{
    if (SSO_JWT_SECRET === '' || strlen(SSO_JWT_SECRET) < 32) {
        return null;
    }
    $parts = explode('.', $token);
    if (count($parts) !== 3) {
        return null;
    }
    [$encodedHeader, $encodedPayload, $encodedSignature] = $parts;
    $headerJson = decodeBase64Url($encodedHeader);
    $payloadJson = decodeBase64Url($encodedPayload);
    $signature = decodeBase64Url($encodedSignature);
    if ($headerJson === null || $payloadJson === null || $signature === null) {
        return null;
    }
    $header = json_decode($headerJson, true);
    $claims = json_decode($payloadJson, true);
    if (!is_array($header) || ($header['alg'] ?? null) !== 'HS256' || !is_array($claims)) {
        return null;
    }
    if (isset($header['typ']) && strtoupper((string) $header['typ']) !== 'JWT') {
        return null;
    }
    $expected = hash_hmac('sha256', $encodedHeader . '.' . $encodedPayload, SSO_JWT_SECRET, true);
    if (!hash_equals($expected, $signature)) {
        return null;
    }
    $now = time();
    $exp = (int) ($claims['exp'] ?? 0);
    $iat = (int) ($claims['iat'] ?? 0);
    $audience = $claims['aud'] ?? null;
    $audienceValid = is_string($audience) ? hash_equals(SSO_JWT_AUDIENCE, $audience)
        : (is_array($audience) && in_array(SSO_JWT_AUDIENCE, $audience, true));
    if (
        !$audienceValid || !isset($claims['iss']) || !hash_equals(SSO_JWT_ISSUER, (string) $claims['iss'])
        || $exp <= $now || ($iat > 0 && $iat > $now + 60) || ($iat > 0 && $exp <= $iat)
        || (isset($claims['nbf']) && (int) $claims['nbf'] > $now + 60)
        || empty($claims['sub']) || !in_array(($claims['role'] ?? ''), ['admin', 'teacher', 'reviewer', 'student'], true)
        || (($claims['role'] ?? '') === 'student' && (int) ($claims['student_id'] ?? 0) < 1)
    ) {
        return null;
    }
    if (isset($claims['mode']) || isset($claims['source_role'])) {
        if (
            ($claims['mode'] ?? '') !== 'teacher_student' || ($claims['source_role'] ?? '') !== 'teacher'
            || ($claims['role'] ?? '') !== 'student'
        ) {
            return null;
        }
    }
    return $claims;
}

// Confirms the JWT role/mode still matches an active student_accounts row in MySQL.
function ssoStudentAccountState(array $claims): ?array
{
    if (($claims['role'] ?? '') !== 'student' || (int) ($claims['student_id'] ?? 0) < 1 || empty($claims['sub'])) {
        return null;
    }
    require_once __DIR__ . '/Database.php';
    try {
        $query = db()->prepare('SELECT student_id,npk,account_type,status FROM student_accounts WHERE student_id=:id AND npk=:npk LIMIT 1');
        $query->execute(['id' => (int) $claims['student_id'], 'npk' => (string) $claims['sub']]);
        $row = $query->fetch();
        if (!$row || $row['status'] !== 'active') {
            return null;
        }
        $expectedType = ($claims['mode'] ?? '') === 'teacher_student' ? 'teacher_shadow' : 'student';
        if (($row['account_type'] ?? 'student') !== $expectedType) {
            return null;
        }
        return $row;
    } catch (Throwable $error) {
        error_log('SSO Student account check failed: ' . $error->getMessage());
        return null;
    }
}

function isSsoStudentIdentityActive(array $claims): bool
{
    return ssoStudentAccountState($claims) !== null;
}

function studentSsoCookieName(): string
{
    return SSO_COOKIE_NAME . '_student';
}

// Reads the dedicated student SSO cookie, falling back to the shared cookie if its role is student.
function readStudentSsoToken(): string
{
    $studentCookie = (string) ($_COOKIE[studentSsoCookieName()] ?? '');
    if ($studentCookie !== '') {
        return $studentCookie;
    }
    $sharedCookie = (string) ($_COOKIE[SSO_COOKIE_NAME] ?? '');
    if ($sharedCookie !== '') {
        $claims = verifySsoToken($sharedCookie);
        if ($claims && ($claims['role'] ?? '') === 'student') {
            return $sharedCookie;
        }
    }
    return '';
}

// Sets the student-scoped HttpOnly SSO cookie (30m for teacher preview, 30d remember-me, else 8h).
function setSsoBrowserCookie(string $token, bool $rememberMe = false): void
{
    $cookieName = studentSsoCookieName();
    if (!preg_match('/^[A-Za-z0-9_-]{3,64}$/', $cookieName)) {
        return;
    }
    $claims = verifySsoToken($token);
    $isTeacherMode = ($claims['mode'] ?? '') === 'teacher_student';
    $maxAge = $isTeacherMode ? 1800 : ($rememberMe ? 30 * 86400 : 28800);
    $options = [
        'expires' => time() + $maxAge,
        'path' => '/',
        'secure' => APP_ENV === 'production',
        'httponly' => true,
        'samesite' => 'Lax'
    ];
    if (SSO_COOKIE_DOMAIN !== '') {
        $options['domain'] = SSO_COOKIE_DOMAIN;
    }
    setcookie($cookieName, $token, $options);
}

// Expires the student SSO cookie unconditionally and clears the shared cookie only if it belongs to a student.
function clearSsoBrowserCookie(): void
{
    $secure = APP_ENV === 'production' || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
    $options = [
        'expires' => time() - 3600,
        'path' => '/',
        'secure' => $secure,
        'httponly' => true,
        'samesite' => 'Lax'
    ];
    if (SSO_COOKIE_DOMAIN !== '') {
        $options['domain'] = SSO_COOKIE_DOMAIN;
    }

    $studentCookie = studentSsoCookieName();
    setcookie($studentCookie, '', $options);
    // Also expire host-only variant in case SSO_COOKIE_DOMAIN changed between requests.
    if (SSO_COOKIE_DOMAIN !== '') {
        $hostOnly = $options;
        unset($hostOnly['domain']);
        setcookie($studentCookie, '', $hostOnly);
    }
    unset($_COOKIE[$studentCookie]);

    $sharedCookie = (string) ($_COOKIE[SSO_COOKIE_NAME] ?? '');
    if ($sharedCookie !== '') {
        $claims = verifySsoToken($sharedCookie);
        if (!$claims || ($claims['role'] ?? '') === 'student') {
            setcookie(SSO_COOKIE_NAME, '', $options);
            unset($_COOKIE[SSO_COOKIE_NAME]);
        }
    }
}

// Fully destroys the PHP session, expires the session cookie, and clears student SSO cookies.
function destroyStudentSessionAndCookies(): void
{
    $_SESSION = [];
    clearSsoBrowserCookie();
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        $secure = APP_ENV === 'production' || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
        setcookie(session_name(), '', [
            'expires' => time() - 42000,
            'path' => $params['path'] ?: '/',
            'domain' => $params['domain'] ?: '',
            'secure' => (bool) ($params['secure'] || $secure),
            'httponly' => true,
            'samesite' => $params['samesite'] ?: 'Lax',
        ]);
        unset($_COOKIE[session_name()]);
    }
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_destroy();
    }
}

// Regenerates the session ID and populates $_SESSION from verified SSO claims.
function createStudentSession(array $claims, bool $rememberMe = false): void
{
    startAppSession();
    session_regenerate_id(true);
    $_SESSION['student_id'] = (int) $claims['student_id'];
    $_SESSION['student_npk'] = (string) $claims['sub'];
    $_SESSION['student_name'] = (string) ($claims['name'] ?? 'Student');
    $_SESSION['role'] = 'student';
    $_SESSION['sso_mode'] = (string) ($claims['mode'] ?? '');
    $_SESSION['user'] = ['npk' => $_SESSION['student_npk'], 'name' => $_SESSION['student_name'], 'role' => 'student', 'mode' => $_SESSION['sso_mode']];
    $_SESSION['remember_me'] = $rememberMe;
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    $_SESSION['_last_activity'] = time();
    // The session was just regenerated above; record the rotation time so the
    // periodic 15-minute rotation in startAppSession() does not fire again on
    // the very next request (which would invalidate the login cookie).
    $_SESSION['_last_rotated'] = time();
    $_SESSION['_session_created'] = time();
}

// Auth guard enforcing an active student session matching the SSO cookie and DB account state.
// Restores PHP session from a valid cookie, handles inactivity timeout, and detects teacher promotion.
function requireStudent(): void
{
    startAppSession();
    $now = time();

    $rawSsoToken = readStudentSsoToken();
    $hadPriorSession = !empty($_SESSION['student_id']) || $rawSsoToken !== '';
    $claims = verifySsoToken($rawSsoToken);
    $identity = $claims && ($claims['role'] ?? '') === 'student' ? ssoStudentAccountState($claims) : null;

    // Hydrate an empty PHP session when a valid student SSO cookie is present.
    if (empty($_SESSION['student_id']) && $claims && ($claims['role'] ?? '') === 'student' && $identity) {
        $claimRemember = !empty($claims['remember_me']);
        createStudentSession($claims, $claimRemember);
    }

    $isRememberMe = !empty($_SESSION['remember_me']);
    $inactivityLimit = 1800; // 30 min idle timeout unless Remember Me is active.
    $absoluteLimit = $isRememberMe ? (30 * 86400) : 28800; // 8h normal max, 30d remember-me max.
    $isTimedOut = (!$isRememberMe && isset($_SESSION['_last_activity']) && ($now - (int) $_SESSION['_last_activity']) > $inactivityLimit)
        || (isset($_SESSION['_session_created']) && ($now - (int) $_SESSION['_session_created']) > $absoluteLimit);
    $promotedToTeacher = $identity === null && $claims && ($claims['role'] ?? '') === 'student'
        && ($claims['mode'] ?? '') !== 'teacher_student'
        && (int) ($claims['student_id'] ?? 0) > 0;
    if ($promotedToTeacher) {
        try {
            require_once __DIR__ . '/Database.php';
            $query = db()->prepare("SELECT 1 FROM student_accounts WHERE student_id=:id AND npk=:npk AND account_type='teacher_shadow' AND status='active' LIMIT 1");
            $query->execute(['id' => (int) $claims['student_id'], 'npk' => (string) $claims['sub']]);
            $promotedToTeacher = (bool) $query->fetchColumn();
        } catch (Throwable $error) {
            $promotedToTeacher = false;
        }
    }
    if (
        empty($_SESSION['student_id']) || ($_SESSION['role'] ?? '') !== 'student'
        || !$claims || ($claims['role'] ?? '') !== 'student'
        || (int) $claims['student_id'] !== (int) $_SESSION['student_id']
        || (string) ($claims['mode'] ?? '') !== (string) ($_SESSION['sso_mode'] ?? '')
        || !$identity || $isTimedOut
    ) {
        destroyStudentSessionAndCookies();
        $requestUri = (string) ($_SERVER['REQUEST_URI'] ?? '');
        if (str_starts_with($requestUri, '/api/') || (defined('APP_BASE_PATH') && APP_BASE_PATH !== '' && str_starts_with($requestUri, APP_BASE_PATH . '/api/'))) {
            jsonResponse(['error' => ['code' => 'UNAUTHENTICATED', 'message' => 'Silakan masuk kembali.']], 401);
        }
        if ($promotedToTeacher) {
            redirectTo(SSO_FRONTEND_URL, 303);
        }
        if ($isTimedOut) {
            redirectTo(APP_BASE_PATH . '/?route=/login&error=timeout', 303);
        }
        if ($hadPriorSession) {
            redirectTo(APP_BASE_PATH . '/?route=/login&error=unauthorized', 303);
        }
        redirectTo(APP_BASE_PATH . '/?route=/login', 303);
    }
    // Periodically rotate session ID every 15 minutes to limit session-fixation window.
    if (!isset($_SESSION['_last_rotated']) || ($now - (int) $_SESSION['_last_rotated']) > 900) {
        session_regenerate_id(true);
        $_SESSION['_last_rotated'] = $now;
    }
    $_SESSION['_last_activity'] = $now;
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
}

// Returns (or lazily generates) the 32-byte hex CSRF token stored in the active session.
function csrfToken(): string
{
    startAppSession();
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

// Verifies the CSRF token from X-CSRF-Token header or _csrf POST field in constant time.
function verifyCsrf(): bool
{
    startAppSession();
    $candidate = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? $_POST['_csrf'] ?? '';
    return is_string($candidate) && isset($_SESSION['csrf_token']) && hash_equals($_SESSION['csrf_token'], $candidate);
}

// Thrown only in embedded test harnesses to intercept jsonResponse() without exiting the PHP process.
final class DlsTestJsonExitException extends RuntimeException
{
    public function __construct(public readonly int $status, public readonly array $payload)
    {
        parent::__construct('JSON response ' . $status);
    }
}

// Sends a Location redirect header cleanly and exits (or traps cleanly inside PHPUnit harnesses).
function redirectTo(string $target, int $status = 302): never
{
    header('Location: ' . $target, true, $status);
    if (defined('DLS_TEST_THROW_JSON_RESPONSE') && DLS_TEST_THROW_JSON_RESPONSE === true) {
        throw new DlsTestJsonExitException($status, ['redirect' => $target]);
    }
    exit;
}

// Redirects to an internal query-string route (prefixing ?route= automatically when omitted).
function redirectRoute(string $routeAndQuery, int $status = 303): never
{
    $prefix = str_starts_with($routeAndQuery, '?route=') ? '' : '?route=';
    redirectTo($prefix . $routeAndQuery, $status);
}

// Emits a no-store JSON response with defensive headers and terminates execution.
function jsonResponse(array $payload, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: same-origin');
    header('Cache-Control: no-store');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    if (defined('DLS_TEST_THROW_JSON_RESPONSE') && DLS_TEST_THROW_JSON_RESPONSE === true) {
        throw new DlsTestJsonExitException($status, $payload);
    }
    exit;
}
