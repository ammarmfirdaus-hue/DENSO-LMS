<?php

declare(strict_types=1);

/**
 * Fetches certificates/awards issued to the currently signed-in student from the backend API.
 * Optionally filters by course_code for the History Detail Achievements tab.
 */
function studentFetchCertificates(?string $courseCode = null): array
{
    $token = readStudentSsoToken();
    $ch = $token !== '' ? curl_init(buildStudentCertificatesApiUrl($courseCode)) : false;
    if ($ch === false) {
        return [];
    }

    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 2,
        CURLOPT_CONNECTTIMEOUT => 1,
        CURLOPT_HTTPHEADER => [
            'Accept: application/json',
            'Authorization: Bearer ' . $token,
        ],
    ]);

    $body = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $ch = null;

    if (!is_string($body) || $status < 200 || $status >= 300) {
        return [];
    }

    $decoded = json_decode($body, true);
    $items = [];
    if (is_array($decoded['items'] ?? null)) {
        $items = $decoded['items'];
    } elseif (is_array($decoded['data'] ?? null)) {
        $items = $decoded['data'];
    }

    return array_values(array_filter($items, 'is_array'));
}

// Builds the backend API endpoint URL for querying student certificates.
function buildStudentCertificatesApiUrl(?string $courseCode = null): string
{
    $base = rtrim((string) (defined('SSO_INTERNAL_API_URL') ? SSO_INTERNAL_API_URL : SSO_API_URL), '/');
    $url = $base . '/certificates';
    if ($courseCode !== null && trim($courseCode) !== '') {
        $url .= '?course_code=' . rawurlencode(trim($courseCode));
    }
    return $url;
}

/**
 * Returns true when the certificate attachment is an image suitable for inline thumbnail preview.
 */
function studentCertificateIsImage(array $cert): bool
{
    $mime = strtolower((string) ($cert['mime_type'] ?? ''));
    $name = strtolower((string) ($cert['original_filename'] ?? ''));
    return str_starts_with($mime, 'image/') || (bool) preg_match('/\.(png|jpe?g|webp|gif)$/', $name);
}

/**
 * Formats byte sizes into concise human-readable units.
 */
function studentCertificateFormatSize(int|float|string|null $bytes): string
{
    $num = (float) ($bytes ?? 0);
    if ($num <= 0) {
        return '-';
    }
    if ($num < 1024) {
        return (int) round($num) . ' B';
    }
    return $num < 1024 * 1024
        ? number_format($num / 1024, 1, ',', '.') . ' KB'
        : number_format($num / (1024 * 1024), 2, ',', '.') . ' MB';
}

/**
 * Formats an ISO/SQL timestamp string into Indonesian short date format.
 */
function studentCertificateFormatDate(?string $value): string
{
    $ts = $value ? strtotime($value) : false;
    if ($ts === false) {
        return '—';
    }
    $isEn = class_exists('Lang') && Lang::locale() === 'en';
    $months = $isEn
        ? [1 => 'Jan', 2 => 'Feb', 3 => 'Mar', 4 => 'Apr', 5 => 'May', 6 => 'Jun', 7 => 'Jul', 8 => 'Aug', 9 => 'Sep', 10 => 'Oct', 11 => 'Nov', 12 => 'Dec']
        : [1 => 'Jan', 2 => 'Feb', 3 => 'Mar', 4 => 'Apr', 5 => 'Mei', 6 => 'Jun', 7 => 'Jul', 8 => 'Agu', 9 => 'Sep', 10 => 'Okt', 11 => 'Nov', 12 => 'Des'];
    return date('d', $ts) . ' ' . ($months[(int) date('n', $ts)] ?? date('M', $ts)) . ' ' . date('Y', $ts);
}
