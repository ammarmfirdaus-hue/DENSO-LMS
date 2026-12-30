<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/exceptions/DlsExceptions.php';

/**
 * Encrypts an internal route identifier (e.g. course_code) into an opaque
 * AES-256-GCM URL token so raw IDs are never exposed in new URLs.
 */
function publicRouteId(string $type, string $value): string
{
    $key = hash('sha256', SSO_JWT_SECRET . '|dls-student-public-route', true);
    $iv = random_bytes(12);
    $cipher = openssl_encrypt($type . ':' . $value, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag, '', 16);
    if ($cipher === false) {
        throw new DlsSecurityException('Token URL tidak dapat dibuat.');
    }
    return rtrim(strtr(base64_encode($iv), '+/', '-_'), '=') . '.'
        . rtrim(strtr(base64_encode($cipher), '+/', '-_'), '=') . '.'
        . rtrim(strtr(base64_encode($tag), '+/', '-_'), '=');
}

// Decrypts and validates an AES-256-GCM route token matching the expected type prefix.
function resolvePublicRouteId(string $type, mixed $token): ?string
{
    if (
        !is_string($token) || strlen($token) < 20 || strlen($token) > 240
        || !preg_match('/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/D', $token)
    ) {
        return null;
    }
    [$encodedIv, $encodedCipher, $encodedTag] = explode('.', $token, 3);
    $decode = static fn (string $part): string|false => base64_decode(
        strtr($part, '-_', '+/') . str_repeat('=', (4 - strlen($part) % 4) % 4),
        true
    );
    $iv = $decode($encodedIv);
    $cipher = $decode($encodedCipher);
    $tag = $decode($encodedTag);
    $resolved = null;
    if ($iv !== false && $cipher !== false && $tag !== false && strlen($iv) === 12 && strlen($tag) === 16) {
        $key = hash('sha256', SSO_JWT_SECRET . '|dls-student-public-route', true);
        $plain = openssl_decrypt($cipher, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag, '');
        $prefix = $type . ':';
        if (is_string($plain) && str_starts_with($plain, $prefix)) {
            $value = substr($plain, strlen($prefix));
            $resolved = ($value !== '' && strlen($value) <= 120) ? $value : null;
        }
    }
    return $resolved;
}

// Resolves either an encrypted route token or a legacy alphanumeric identifier.
function resolveLegacyOrRouteId(string $type, mixed $token): ?string
{
    $resolved = resolvePublicRouteId($type, $token);
    if ($resolved !== null) {
        return $resolved;
    }
    if (is_string($token) && preg_match('/^[A-Za-z0-9_-]{1,80}$/D', $token)) {
        return $token;
    }
    return null;
}

function publicCourseId(mixed $courseId): string
{
    return publicRouteId('course', (string) $courseId);
}

// Resolves either an opaque course token or legacy alphanumeric course code.
function resolveCourseId(mixed $token): ?string
{
    return resolveLegacyOrRouteId('course', $token);
}

function publicSessionId(mixed $sessionId): string
{
    return publicRouteId('session', (string) $sessionId);
}

// Resolves either an opaque session token or legacy alphanumeric session ID.
function resolveSessionId(mixed $token): ?string
{
    return resolveLegacyOrRouteId('session', $token);
}

function publicThreadId(mixed $threadId): string
{
    return publicRouteId('thread', (string) $threadId);
}

// Resolves either an opaque thread token or legacy positive integer thread ID.
function resolveThreadId(mixed $token): ?string
{
    $resolved = resolvePublicRouteId('thread', $token);
    if ($resolved !== null) {
        return $resolved;
    }
    if (is_string($token) && ctype_digit($token) && (int) $token > 0) {
        return $token;
    }
    return null;
}
