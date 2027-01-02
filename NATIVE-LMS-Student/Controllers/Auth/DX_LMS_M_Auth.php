<?php

require_once __DIR__ . '/../../includes/config/Database.php';
require_once __DIR__ . '/../../includes/security/Security.php';

// Handles student login, SSO cookie hydration, teacher-mode return, and CSRF-protected logout.
class DxLmsMAuth extends DxLmsMController
{
    private const ROUTE_STUDENT_HOME = '/?route=/student';
    private const ROUTE_LOGIN = '/?route=/login';

    // Renders the student login page, redirecting active student sessions straight to the dashboard.
    public function login(): void
    {
        startAppSession();
        // After an explicit logout redirect, never auto-rehydrate from any lingering cookie.
        if (($_GET['logged_out'] ?? '') === '1') {
            destroyStudentSessionAndCookies();
            $this->view('DX_LMS_M_Auth_Login', ['csrf_token' => csrfToken()]);
            return;
        }
        if (!empty($_SESSION['student_id'])) {
            $claims = verifySsoToken(readStudentSsoToken());
            if ($claims && ($claims['role'] ?? '') === 'student' && isSsoStudentIdentityActive($claims)) {
                redirectTo(APP_BASE_PATH . self::ROUTE_STUDENT_HOME, 303);
            }
            destroyStudentSessionAndCookies();
        }
        $claims = verifySsoToken(readStudentSsoToken());
        if ($claims && ($claims['role'] ?? '') === 'student' && isSsoStudentIdentityActive($claims)) {
            createStudentSession($claims, !empty($claims['remember_me']));
            redirectTo(APP_BASE_PATH . self::ROUTE_STUDENT_HOME, 303);
        }
        // Admin/Teacher sessions on port 5173 share the 127.0.0.1 host cookie in dev;
        // never redirect /?route=/login away from the Student login page for those roles.
        if (!empty($_COOKIE[studentSsoCookieName()]) && !$claims) {
            clearSsoBrowserCookie();
        }
        $this->view('DX_LMS_M_Auth_Login', ['csrf_token' => csrfToken()]);
    }

    // Checks DB lockout state for the IP + NPK bucket inside a row lock.
    private function assertLoginRateLimitUnlocked(PDO $pdo, string $ipHash): void
    {
        $pdo->beginTransaction();
        $pdo->prepare('INSERT IGNORE INTO login_rate_limits(ip_hash) VALUES(:ip)')->execute(['ip' => $ipHash]);
        $rate = $pdo->prepare('SELECT attempts,window_started_at,locked_until FROM login_rate_limits WHERE ip_hash=:ip FOR UPDATE');
        $rate->execute(['ip' => $ipHash]);
        $rateState = $rate->fetch();
        $pdo->commit();
        if ($rateState && $rateState['locked_until'] && strtotime($rateState['locked_until'] . ' UTC') > time()) {
            redirectTo(APP_BASE_PATH . self::ROUTE_LOGIN . '&error=rate', 303);
        }
    }

    // Sends login credentials to backend SSO API and extracts HTTP status, JSON payload, and SSO cookie.
    private function requestBackendSsoLogin(string $npk, string $password, bool $rememberMe): array
    {
        $requestBody = json_encode(['npk' => $npk, 'password' => $password, 'rememberMe' => $rememberMe], JSON_THROW_ON_ERROR);
        $context = stream_context_create(['http' => [
            'method' => 'POST',
            'header' => "Content-Type: application/json\r\nAccept: application/json\r\nConnection: close\r\n",
            'content' => $requestBody,
            'timeout' => 60,
            'ignore_errors' => true
        ], 'ssl' => ['verify_peer' => true, 'verify_peer_name' => true]]);
        $responseBody = @file_get_contents(SSO_INTERNAL_API_URL . '/auth/login', false, $context);
        $response = is_string($responseBody) ? json_decode($responseBody, true) : null;
        $ssoToken = '';
        $upstreamStatus = 0;
        foreach (($http_response_header ?? []) as $responseHeader) {
            if (preg_match('/^HTTP\/\S+\s+(\d{3})/', $responseHeader, $statusMatches)) {
                $upstreamStatus = (int) $statusMatches[1];
            }
            if (preg_match('/^Set-Cookie:\s*' . preg_quote(SSO_COOKIE_NAME, '/') . '=([^;]*)/i', $responseHeader, $matches)) {
                $ssoToken = rawurldecode($matches[1]);
                break;
            }
        }
        return [$responseBody, $response, $upstreamStatus, $ssoToken];
    }

    // Evaluates active 2FA requirements (email_otp) and dispatches initial email OTP if due.
    private function resolveActiveTwoFactorChallenge(PDO $pdo, int $studentId): array
    {
        $twoFaMethod = 'none';
        $otpError = '';
        try {
            $tfStmt = $pdo->prepare(
                'SELECT sa.student_id, sa.npk, sa.fullname, sa.email, sa.two_factor_enabled, sa.two_factor_method,
                        sa.two_factor_failed_attempts, sa.two_factor_lockout_level, sa.two_factor_locked_until
                 FROM student_accounts sa WHERE sa.student_id = :id LIMIT 1'
            );
            $tfStmt->execute(['id' => $studentId]);
            $tfRow = $tfStmt->fetch();
            if ($tfRow && !empty($tfRow['two_factor_enabled'])) {
                $configured = (string) ($tfRow['two_factor_method'] ?? 'none');
                if ($configured === 'email_otp' && filter_var((string) ($tfRow['email'] ?? ''), FILTER_VALIDATE_EMAIL)) {
                    $twoFaMethod = 'email_otp';
                    $otpError = $this->dispatchInitialLoginOtp($pdo, $tfRow);
                }
            }
        } catch (Throwable) {
            $twoFaMethod = 'none';
        }
        return [$twoFaMethod, $otpError];
    }

    private function dispatchInitialLoginOtp(PDO $pdo, array $tfRow): string
    {
        require_once __DIR__ . '/../../includes/services/DX_LMS_M_Email_Otp_2FA.php';
        $lock = DlsEmailOtp2FA::getLockoutState($tfRow);
        if ($lock['locked'] || DlsEmailOtp2FA::resendRemainingSeconds($pdo, (int) $tfRow['student_id'], 'login') !== 0) {
            return '';
        }
        try {
            DlsEmailOtp2FA::issueAndSend($pdo, $tfRow, 'login');
            return '';
        } catch (Throwable $mailErr) {
            return $mailErr->getMessage();
        }
    }

    private function handleInvalidSsoCredentials(PDO $pdo, array $response, string $ipHash): never
    {
        if (($response['error']['code'] ?? '') === 'INVALID_CREDENTIALS') {
            $rateLimitSql = 'UPDATE login_rate_limits SET '
                . 'attempts=IF(window_started_at < UTC_TIMESTAMP() - INTERVAL 15 MINUTE,1,attempts+1),'
                . 'window_started_at=IF(window_started_at < UTC_TIMESTAMP() - INTERVAL 15 MINUTE,'
                . 'UTC_TIMESTAMP(),window_started_at),'
                . 'locked_until=IF(attempts+1>=8,UTC_TIMESTAMP() + INTERVAL 15 MINUTE,NULL) '
                . 'WHERE ip_hash=:ip';
            $pdo->prepare($rateLimitSql)->execute(['ip' => $ipHash]);
            redirectTo(APP_BASE_PATH . self::ROUTE_LOGIN . '&error=1', 303);
        }
        redirectTo(APP_BASE_PATH . self::ROUTE_LOGIN . '&error=sso', 303);
    }

    // Authenticates credentials against the backend SSO API with per-IP+account DB rate limiting.
    public function processLogin(): void
    {
        startAppSession();
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            header('Allow: POST');
            renderStudentErrorPage(
                405,
                'Akses Tidak Didukung',
                'Halaman ini hanya digunakan untuk memproses pengiriman formulir login. Silakan masuk melalui halaman login.'
            );
        }
        if (!verifyCsrf()) {
            renderStudentErrorPage(
                403,
                'Permintaan Tidak Valid',
                'Token keamanan formulir telah kedaluwarsa atau tidak valid. Muat ulang halaman lalu coba kembali.'
            );
        }
        $npkInput = $_POST['npk'] ?? '';
        $passwordInput = $_POST['password'] ?? '';
        if (!is_string($npkInput) || !is_string($passwordInput)) {
            redirectTo(APP_BASE_PATH . self::ROUTE_LOGIN . '&error=invalid', 303);
        }
        $npk = trim($npkInput);
        $password = $passwordInput;
        $rememberMe = (($_POST['remember_me'] ?? '') === '1');
        if ($npk === '' || strlen($npk) > 254 || $password === '' || strlen($password) > 200 || str_contains($password, "\0")) {
            redirectTo(APP_BASE_PATH . self::ROUTE_LOGIN . '&error=invalid', 303);
        }
        $pdo = db();
        $ipAndAccount = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown') . "\0" . strtolower($npk);
        $ipHash = hash_hmac('sha256', $ipAndAccount, DB_NAME . DB_PASSWORD);
        $this->assertLoginRateLimitUnlocked($pdo, $ipHash);

        [$responseBody, $response, $upstreamStatus, $ssoToken] = $this->requestBackendSsoLogin($npk, $password, $rememberMe);
        if (!is_string($responseBody) || !is_array($response) || $upstreamStatus === 0 || $upstreamStatus >= 500) {
            redirectTo(APP_BASE_PATH . self::ROUTE_LOGIN . '&error=sso', 303);
        }
        $claims = $ssoToken !== '' ? verifySsoToken($ssoToken) : null;
        if (
            !$claims || ($claims['role'] ?? '') !== 'student' || (int) ($claims['student_id'] ?? 0) < 1
            || !isSsoStudentIdentityActive($claims)
        ) {
            $this->handleInvalidSsoCredentials($pdo, $response, $ipHash);
        }
        $pdo->prepare('UPDATE login_rate_limits SET attempts=0,locked_until=NULL,window_started_at=UTC_TIMESTAMP() WHERE ip_hash=:ip')->execute(['ip' => $ipHash]);

        [$twoFaMethod, $otpError] = $this->resolveActiveTwoFactorChallenge($pdo, (int) $claims['student_id']);
        if ($twoFaMethod !== 'none') {
            session_regenerate_id(true);
            $_SESSION['pending_2fa'] = [
                'claims' => $claims,
                'sso_token' => $ssoToken,
                'remember_me' => $rememberMe,
                'method' => $twoFaMethod,
                'otp_error' => $otpError,
                'created_at' => time(),
            ];
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
            redirectTo(APP_BASE_PATH . '/?route=/auth/2fa', 303);
        }

        setSsoBrowserCookie($ssoToken, $rememberMe);
        createStudentSession($claims, $rememberMe);
        if ($rememberMe && session_id() !== '') {
            setcookie(session_name(), session_id(), [
                'expires' => time() + (30 * 86400),
                'path' => '/',
                'secure' => isHttpsStudentRequest(),
                'httponly' => true,
                'samesite' => 'Lax',
            ]);
        }
        redirectTo(APP_BASE_PATH . self::ROUTE_STUDENT_HOME, 303);
    }

    // Calls backend /auth/teacher-mode endpoint to exchange a student preview cookie back for a teacher cookie.
    private function requestTeacherModeExchange(string $origin): array
    {
        $cookieVal = rawurlencode((string) ($_COOKIE[SSO_COOKIE_NAME] ?? ''));
        $requestHeaders = "Content-Type: application/json\r\nAccept: application/json\r\nOrigin: {$origin}\r\n"
            . 'Cookie: ' . SSO_COOKIE_NAME . '=' . $cookieVal . "\r\nConnection: close\r\n";
        $context = stream_context_create(['http' => [
            'method' => 'POST',
            'header' => $requestHeaders,
            'content' => '{}',
            'timeout' => 60,
            'ignore_errors' => true,
        ], 'ssl' => ['verify_peer' => true, 'verify_peer_name' => true]]);
        $responseBody = @file_get_contents(SSO_INTERNAL_API_URL . '/auth/teacher-mode', false, $context);
        $upstreamStatus = 0;
        $ssoToken = '';
        foreach (($http_response_header ?? []) as $responseHeader) {
            if (preg_match('/^HTTP\/\S+\s+(\d{3})/', $responseHeader, $statusMatches)) {
                $upstreamStatus = (int) $statusMatches[1];
            }
            if (preg_match('/^Set-Cookie:\s*' . preg_quote(SSO_COOKIE_NAME, '/') . '=([^;]*)/i', $responseHeader, $matches)) {
                $ssoToken = rawurldecode($matches[1]);
            }
        }
        return [$responseBody, $upstreamStatus, $ssoToken];
    }

    // Resolves the origin header and frontend return URL for Teacher Study Mode cross-portal exchange.
    private function resolveTeacherModeOriginAndReturn(): array
    {
        $hostHeader = (string) ($_SERVER['HTTP_HOST'] ?? '');
        [$rawHost, $rawPort] = array_pad(explode(':', $hostHeader, 2), 2, '');
        $reqHost = strtolower(trim($rawHost));
        if (in_array($reqHost, ['127.0.0.1', 'localhost'], true)) {
            $scheme = isHttpsStudentRequest() ? 'https' : 'http';
            $reqPort = $rawPort !== '' ? $rawPort : '8082';
            return [$scheme . '://' . $reqHost . ':' . $reqPort, $scheme . '://' . $reqHost . ':5173'];
        }
        $appParts = parse_url(APP_URL);
        $portSuffix = isset($appParts['port']) ? ':' . $appParts['port'] : '';
        $origin = isset($appParts['scheme'], $appParts['host'])
            ? $appParts['scheme'] . '://' . $appParts['host'] . $portSuffix
            : '';
        return [$origin, SSO_FRONTEND_URL];
    }

    // Exchanges a teacher-preview student cookie back for a teacher SSO cookie and redirects to the Teacher portal.
    public function teacherMode(): void
    {
        startAppSession();
        if (
            $_SERVER['REQUEST_METHOD'] !== 'POST' || !verifyCsrf()
            || ($_SESSION['sso_mode'] ?? '') !== 'teacher_student'
        ) {
            http_response_code(403);
            exit('Permintaan untuk kembali ke portal Teacher tidak valid.');
        }
        $claims = verifySsoToken((string) ($_COOKIE[SSO_COOKIE_NAME] ?? ''));
        if (!$claims || ($claims['mode'] ?? '') !== 'teacher_student' || ($claims['source_role'] ?? '') !== 'teacher') {
            http_response_code(401);
            exit('Sesi belajar Teacher sudah berakhir. Masuk kembali melalui portal Teacher.');
        }

        [$origin, $returnFrontendUrl] = $this->resolveTeacherModeOriginAndReturn();
        if ($origin === '') {
            http_response_code(500);
            exit('Konfigurasi portal Student belum lengkap.');
        }
        [$responseBody, $upstreamStatus, $ssoToken] = $this->requestTeacherModeExchange($origin);
        $teacherClaims = $ssoToken !== '' ? verifySsoToken($ssoToken) : null;
        if (
            !is_string($responseBody) || $upstreamStatus !== 200 || !$teacherClaims
            || ($teacherClaims['role'] ?? '') !== 'teacher' || ($teacherClaims['sub'] ?? '') !== ($claims['sub'] ?? '')
        ) {
            http_response_code($upstreamStatus >= 400 && $upstreamStatus < 600 ? $upstreamStatus : 502);
            exit('Portal Teacher belum dapat dibuka. Pastikan backend aktif dan akun Teacher masih aktif.');
        }

        clearSsoBrowserCookie();
        $staffCookieOptions = [
            'expires' => time() + 28800,
            'path' => '/',
            'secure' => isHttpsStudentRequest(),
            'httponly' => true,
            'samesite' => 'Lax'
        ];
        $cookieDomain = resolveStudentCookieDomain();
        if ($cookieDomain !== '') {
            $staffCookieOptions['domain'] = $cookieDomain;
        }
        setcookie(SSO_COOKIE_NAME, $ssoToken, $staffCookieOptions);
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
        }
        session_destroy();
        $jsonResp = json_decode($responseBody, true);
        $targetUrl = (is_array($jsonResp) && !empty($jsonResp['redirectUrl'])) ? (string) $jsonResp['redirectUrl'] : $returnFrontendUrl;
        redirectTo($targetUrl, 303);
    }

    // Shows a confirmation form on GET and clears the student session + cookie on verified POST.
    public function logout(): void
    {
        startAppSession();
        if ($_SERVER['REQUEST_METHOD'] === 'GET') {
            // If already logged out, send straight to login instead of showing a stale confirm screen.
            if (empty($_SESSION['student_id']) && readStudentSsoToken() === '') {
                destroyStudentSessionAndCookies();
                redirectTo(APP_BASE_PATH . '/?route=/login&logged_out=1', 303);
            }
            // Opening the logout URL directly offers a CSRF-protected confirmation form;
            // a GET request must never end an active session.
            $this->view('DX_LMS_M_Auth_Logout_Confirm', ['csrf_token' => csrfToken()]);
            return;
        }
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            header('Allow: GET, POST');
            renderStudentErrorPage(
                405,
                'Metode Tidak Didukung',
                'Metode permintaan tidak didukung untuk tindakan ini.'
            );
        }
        // Idempotent logout: if the PHP session has already expired, clean cookies and return to login
        // instead of stranding the user on a 403 CSRF error page.
        if (!empty($_SESSION['student_id']) && !verifyCsrf()) {
            renderStudentErrorPage(
                403,
                'Sesi Formulir Kedaluwarsa',
                'Sesi formulir tidak valid atau telah kedaluwarsa. Muat ulang halaman lalu coba kembali.'
            );
        }
        // Always revoke the student-scoped SSO cookie (even when Admin/Teacher shares 127.0.0.1).
        destroyStudentSessionAndCookies();
        redirectTo(APP_BASE_PATH . '/?route=/login&logged_out=1', 303);
    }

    // Renders public QR certificate verification page by calling the Backend public verification endpoint.
    public function verifyCertificate(): void
    {
        $code = trim((string) ($_GET['code'] ?? ''));
        $lookup = $code !== '' ? $this->fetchCertificateVerifyResult($code) : ['result' => null, 'error' => ''];
        $this->view('DX_LMS_M_Verify_Certificate', [
            'code' => $code,
            'result' => $lookup['result'],
            'error' => $lookup['error'],
        ]);
    }

    private function fetchCertificateVerifyResult(string $code): array
    {
        $fallbackApi = (string) (getenv('SSO_INTERNAL_API_URL') ?: 'http://127.0.0.1:3001/api/v1');
        $internalApi = defined('SSO_INTERNAL_API_URL') ? (string) SSO_INTERNAL_API_URL : $fallbackApi;
        $backendBase = rtrim($internalApi, '/');
        if ($backendBase === '') {
            return ['result' => null, 'error' => 'Konfigurasi server verifikasi belum tersedia.'];
        }
        $prefix = str_ends_with($backendBase, '/api/v1') ? $backendBase : $backendBase . '/api/v1';
        $url = $prefix . '/public/certificates/verify/' . rawurlencode($code);
        $ctx = stream_context_create([
            'http' => [
                'timeout' => 8,
                'ignore_errors' => true,
                'header' => "Connection: close\r\n",
            ],
        ]);
        $raw = @file_get_contents($url, false, $ctx);
        $decoded = is_string($raw) ? json_decode($raw, true) : null;
        if (is_array($decoded)) {
            return ['result' => $decoded, 'error' => ''];
        }
        return ['result' => null, 'error' => 'Gagal memeriksa kode verifikasi pada server.'];
    }
}
