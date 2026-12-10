<?php
require_once __DIR__ . '/../../includes/Database.php';
require_once __DIR__ . '/../../includes/Security.php';

class DX_LMS_M_Auth extends DX_LMS_M_Controller
{
    public function login(): void
    {
        startAppSession();
        if (!empty($_SESSION['student_id'])) {
            header('Location: ' . APP_BASE_PATH . '/?route=/student', true, 303);
            exit;
        }
        $claims = verifySsoToken(readStudentSsoToken());
        if ($claims && ($claims['role'] ?? '') === 'student' && isSsoStudentIdentityActive($claims)) {
            createStudentSession($claims, true);
            header('Location: ' . APP_BASE_PATH . '/?route=/student', true, 303);
            exit;
        }
        // Admin/Teacher sessions on port 5173 share the 127.0.0.1 host cookie in dev;
        // never redirect /?route=/login away from the Student login page for those roles.
        if (!empty($_COOKIE[studentSsoCookieName()]) && !$claims) clearSsoBrowserCookie();
        $this->view('DX_LMS_M_Auth_Login', ['csrf_token' => csrfToken()]);
    }

    public function processLogin(): void
    {
        startAppSession();
        if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !verifyCsrf()) {
            http_response_code(403);
            exit('Permintaan tidak valid. Muat ulang halaman lalu coba kembali.');
        }
        $npkInput = $_POST['npk'] ?? '';
        $passwordInput = $_POST['password'] ?? '';
        if (!is_string($npkInput) || !is_string($passwordInput)) {
            header('Location: ' . APP_BASE_PATH . '/?route=/login&error=invalid', true, 303);
            exit;
        }
        $npk = trim($npkInput);
        $password = $passwordInput;
        $rememberMe = (($_POST['remember_me'] ?? '') === '1');
        // Bcrypt rejects NUL bytes; reject them before either password_hash() or
        // password_verify() can receive attacker-controlled input.
        if ($npk === '' || strlen($npk) > 254 || $password === '' || strlen($password) > 200 || str_contains($password, "\0")) {
            header('Location: ' . APP_BASE_PATH . '/?route=/login&error=invalid', true, 303);
            exit;
        }
        $pdo = db();
        $ipAndAccount = (string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown') . "\0" . strtolower($npk);
        $ipHash = hash_hmac('sha256', $ipAndAccount, DB_NAME . DB_PASSWORD);
        $pdo->beginTransaction();
        $pdo->prepare('INSERT IGNORE INTO login_rate_limits(ip_hash) VALUES(:ip)')->execute(['ip' => $ipHash]);
        $rate = $pdo->prepare('SELECT attempts,window_started_at,locked_until FROM login_rate_limits WHERE ip_hash=:ip FOR UPDATE');
        $rate->execute(['ip' => $ipHash]);
        $rateState = $rate->fetch();
        if ($rateState && $rateState['locked_until'] && strtotime($rateState['locked_until'] . ' UTC') > time()) {
            $pdo->commit();
            header('Location: ' . APP_BASE_PATH . '/?route=/login&error=rate', true, 303);
            exit;
        }
        $pdo->commit();
        $requestBody = json_encode(['npk' => $npk, 'password' => $password, 'rememberMe' => $rememberMe], JSON_THROW_ON_ERROR);
        $context = stream_context_create(['http' => [
            'method' => 'POST',
            'header' => "Content-Type: application/json\r\nAccept: application/json\r\nConnection: close\r\n",
            'content' => $requestBody,
            'timeout' => 10,
            'ignore_errors' => true
        ], 'ssl' => ['verify_peer' => true, 'verify_peer_name' => true]]);
        $responseBody = @file_get_contents(SSO_INTERNAL_API_URL . '/auth/login', false, $context);
        $response = is_string($responseBody) ? json_decode($responseBody, true) : null;
        $ssoToken = '';
        foreach (($http_response_header ?? []) as $responseHeader) {
            if (preg_match('/^HTTP\/\S+\s+(\d{3})/', $responseHeader, $statusMatches)) {
                $upstreamStatus = (int) $statusMatches[1];
            }
            if (preg_match('/^Set-Cookie:\s*' . preg_quote(SSO_COOKIE_NAME, '/') . '=([^;]*)/i', $responseHeader, $matches)) {
                $ssoToken = rawurldecode($matches[1]);
                break;
            }
        }
        // An unavailable API is a service error, not a bad password. Do not
        // consume the student's login attempts while the backend is offline.
        if (!is_string($responseBody) || !is_array($response) || ($upstreamStatus ?? 0) === 0 || ($upstreamStatus ?? 0) >= 500) {
            header('Location: ' . APP_BASE_PATH . '/?route=/login&error=sso', true, 303);
            exit;
        }
        $claims = $ssoToken !== '' ? verifySsoToken($ssoToken) : null;
        if (!$claims || ($claims['role'] ?? '') !== 'student' || (int) ($claims['student_id'] ?? 0) < 1
            || !isSsoStudentIdentityActive($claims)) {
            if (($response['error']['code'] ?? '') === 'INVALID_CREDENTIALS') {
                $pdo->prepare("UPDATE login_rate_limits SET attempts=IF(window_started_at < UTC_TIMESTAMP() - INTERVAL 15 MINUTE,1,attempts+1),window_started_at=IF(window_started_at < UTC_TIMESTAMP() - INTERVAL 15 MINUTE,UTC_TIMESTAMP(),window_started_at),locked_until=IF(attempts+1>=8,UTC_TIMESTAMP() + INTERVAL 15 MINUTE,NULL) WHERE ip_hash=:ip")
                    ->execute(['ip' => $ipHash]);
                header('Location: ' . APP_BASE_PATH . '/?route=/login&error=1', true, 303);
                exit;
            }
            header('Location: ' . APP_BASE_PATH . '/?route=/login&error=sso', true, 303);
            exit;
        }
        $pdo->prepare('UPDATE login_rate_limits SET attempts=0,locked_until=NULL,window_started_at=UTC_TIMESTAMP() WHERE ip_hash=:ip')->execute(['ip' => $ipHash]);
        setSsoBrowserCookie($ssoToken, $rememberMe);
        createStudentSession($claims, $rememberMe);
        if ($rememberMe && session_id() !== '') {
            setcookie(session_name(), session_id(), [
                'expires' => time() + (30 * 86400),
                'path' => '/',
                'secure' => APP_ENV === 'production',
                'httponly' => true,
                'samesite' => 'Lax',
            ]);
        }
        header('Location: ' . APP_BASE_PATH . '/?route=/student', true, 303);
        exit;
    }

    public function teacherMode(): void
    {
        startAppSession();
        if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !verifyCsrf()
            || ($_SESSION['sso_mode'] ?? '') !== 'teacher_student') {
            http_response_code(403);
            exit('Permintaan untuk kembali ke portal Teacher tidak valid.');
        }
        $claims = verifySsoToken((string) ($_COOKIE[SSO_COOKIE_NAME] ?? ''));
        if (!$claims || ($claims['mode'] ?? '') !== 'teacher_student' || ($claims['source_role'] ?? '') !== 'teacher') {
            http_response_code(401);
            exit('Sesi belajar Teacher sudah berakhir. Masuk kembali melalui portal Teacher.');
        }

        $appParts = parse_url(APP_URL);
        $origin = isset($appParts['scheme'], $appParts['host'])
            ? $appParts['scheme'] . '://' . $appParts['host'] . (isset($appParts['port']) ? ':' . $appParts['port'] : '')
            : '';
        if ($origin === '') {
            http_response_code(500);
            exit('Konfigurasi portal Student belum lengkap.');
        }
        $context = stream_context_create(['http' => [
            'method' => 'POST',
            'header' => "Content-Type: application/json\r\nAccept: application/json\r\nOrigin: {$origin}\r\nCookie: " . SSO_COOKIE_NAME . '=' . rawurlencode((string) ($_COOKIE[SSO_COOKIE_NAME] ?? '')) . "\r\nConnection: close\r\n",
            'content' => '{}',
            'timeout' => 10,
            'ignore_errors' => true,
        ], 'ssl' => ['verify_peer' => true, 'verify_peer_name' => true]]);
        $responseBody = @file_get_contents(SSO_INTERNAL_API_URL . '/auth/teacher-mode', false, $context);
        $upstreamStatus = 0;
        $ssoToken = '';
        foreach (($http_response_header ?? []) as $responseHeader) {
            if (preg_match('/^HTTP\/\S+\s+(\d{3})/', $responseHeader, $statusMatches)) $upstreamStatus = (int) $statusMatches[1];
            if (preg_match('/^Set-Cookie:\s*' . preg_quote(SSO_COOKIE_NAME, '/') . '=([^;]*)/i', $responseHeader, $matches)) {
                $ssoToken = rawurldecode($matches[1]);
            }
        }
        $teacherClaims = $ssoToken !== '' ? verifySsoToken($ssoToken) : null;
        if (!is_string($responseBody) || $upstreamStatus !== 200 || !$teacherClaims
            || ($teacherClaims['role'] ?? '') !== 'teacher' || ($teacherClaims['sub'] ?? '') !== ($claims['sub'] ?? '')) {
            http_response_code($upstreamStatus >= 400 && $upstreamStatus < 600 ? $upstreamStatus : 502);
            exit('Portal Teacher belum dapat dibuka. Pastikan backend aktif dan akun Teacher masih aktif.');
        }

        clearSsoBrowserCookie();
        $staffCookieOptions = [
            'expires' => time() + 28800,
            'path' => '/',
            'secure' => APP_ENV === 'production',
            'httponly' => true,
            'samesite' => 'Lax'
        ];
        if (SSO_COOKIE_DOMAIN !== '') $staffCookieOptions['domain'] = SSO_COOKIE_DOMAIN;
        setcookie(SSO_COOKIE_NAME, $ssoToken, $staffCookieOptions);
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
        }
        session_destroy();
        header('Location: ' . SSO_FRONTEND_URL, true, 303);
        exit;
    }

    public function logout(): void
    {
        startAppSession();
        if ($_SERVER['REQUEST_METHOD'] === 'GET') {
            // Opening the logout URL directly should offer a CSRF-protected
            // confirmation form; a GET request must never end the session.
            $this->view('DX_LMS_M_Auth_Logout_Confirm', ['csrf_token' => csrfToken()]);
            return;
        }
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            header('Allow: GET, POST');
            http_response_code(405);
            exit('Metode permintaan tidak didukung.');
        }
        if (!verifyCsrf()) {
            http_response_code(403);
            exit('Sesi formulir tidak valid atau kedaluwarsa. Muat ulang halaman lalu coba kembali.');
        }
        $_SESSION = [];
        $ssoClaims = verifySsoToken((string) ($_COOKIE[SSO_COOKIE_NAME] ?? ''));
        if (!$ssoClaims || ($ssoClaims['role'] ?? '') === 'student') {
            clearSsoBrowserCookie();
        }
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
        }
        session_destroy();
        header('Location: ' . APP_BASE_PATH . '/?route=/login&logged_out=1', true, 303);
        exit;
    }
}
