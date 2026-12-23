<?php
// Streams an authenticated student's certificate/award file from the backend API without exposing raw JWTs.
class DX_LMS_T_Student_Certificate_File extends DX_LMS_M_Controller
{
    private function abortPlain(int $status, string $message): void
    {
        http_response_code($status);
        echo $message;
        if (defined('DLS_TEST_THROW_JSON_RESPONSE') && DLS_TEST_THROW_JSON_RESPONSE === true) {
            throw new DlsTestJsonExitException($status, ['message' => $message]);
        }
        exit();
    }

    public function file()
    {
        requireStudent();
        $certId = (int) ($_GET['id'] ?? 0);
        if ($certId <= 0) {
            $this->abortPlain(404, 'Sertifikat tidak ditemukan.');
        }

        $token = readStudentSsoToken();
        if ($token === '') {
            $this->abortPlain(401, 'Sesi tidak valid. Silakan masuk kembali.');
        }

        $download = isset($_GET['download']) && (string) $_GET['download'] === '1';
        $base = rtrim((string) (defined('SSO_INTERNAL_API_URL') ? SSO_INTERNAL_API_URL : SSO_API_URL), '/');
        $url = $base . '/certificates/' . $certId . '/file' . ($download ? '?download=1' : '');

        $responseHeaders = [];
        $ch = curl_init($url);
        if ($ch === false) {
            $this->abortPlain(500, 'Gagal menyiapkan permintaan dokumen.');
        }

        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_HTTPHEADER => [
                'Authorization: Bearer ' . $token,
            ],
            CURLOPT_HEADERFUNCTION => static function ($curl, $header) use (&$responseHeaders) {
                $len = strlen($header);
                $parts = explode(':', $header, 2);
                if (count($parts) === 2) {
                    $responseHeaders[strtolower(trim($parts[0]))] = trim($parts[1]);
                }
                return $len;
            },
        ]);

        $body = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if (!is_string($body) || $status < 200 || $status >= 300) {
            header('Content-Type: text/plain; charset=utf-8');
            $this->abortPlain(
                $status >= 400 && $status < 600 ? $status : 502,
                $status === 403 ? 'Anda tidak berhak mengakses dokumen ini.' : 'Dokumen sertifikat tidak tersedia.'
            );
        }

        if (function_exists('header_remove')) {
            @header_remove('X-Powered-By');
        }
        $contentType = $responseHeaders['content-type'] ?? 'application/octet-stream';
        $disposition = $responseHeaders['content-disposition'] ?? ($download ? 'attachment' : 'inline');
        header('Content-Type: ' . $contentType);
        header('Content-Disposition: ' . $disposition);
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: private, max-age=3600');
        header('Content-Length: ' . strlen($body));
        echo $body;
        exit();
    }
}

