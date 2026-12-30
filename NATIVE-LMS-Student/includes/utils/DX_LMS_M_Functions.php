<?php

// Shared helper functions for formatting, escaping, badges, and error pages.

// Returns a time-of-day greeting in Indonesian.
function getGreeting(): string
{
    $hour = (int) date('H');
    $greeting = 'Selamat malam';
    if ($hour >= 5 && $hour < 12) {
        $greeting = 'Selamat pagi';
    } elseif ($hour >= 12 && $hour < 15) {
        $greeting = 'Selamat siang';
    } elseif ($hour >= 15 && $hour < 18) {
        $greeting = 'Selamat sore';
    }
    return $greeting;
}

// Formats a datetime string as a relative Indonesian time label.
function timeAgo(string $datetime): string
{
    $now = new DateTime();
    $past = new DateTime($datetime);
    $diff = $now->diff($past);
    return match (true) {
        $diff->y > 0 => $diff->y . ' tahun yang lalu',
        $diff->m > 0 => $diff->m . ' bulan yang lalu',
        $diff->d === 1 => 'Kemarin',
        $diff->d > 1 => $diff->d . ' hari yang lalu',
        $diff->h > 0 => $diff->h . ' jam yang lalu',
        $diff->i > 0 => $diff->i . ' menit yang lalu',
        default => 'Baru saja',
    };
}

// Formats a date string using Indonesian month names.
function formatDateID(string $date): string
{
    $months = [
        1 => 'Januari',
        2 => 'Februari',
        3 => 'Maret',
        4 => 'April',
        5 => 'Mei',
        6 => 'Juni',
        7 => 'Juli',
        8 => 'Agustus',
        9 => 'September',
        10 => 'Oktober',
        11 => 'November',
        12 => 'Desember',
    ];
    $dt = new DateTime($date);
    $day = $dt->format('j');
    $month = $months[(int) $dt->format('n')];
    $year = $dt->format('Y');
    return "$day $month $year";
}

// Escapes text for safe HTML output.
function e(string $str): string
{
    return htmlspecialchars($str, ENT_QUOTES, 'UTF-8');
}

// Returns the rounded completion percentage capped at 100.
function calcProgress(int $completed, int $total): int
{
    if ($total <= 0) {
        return 0;
    }
    return min(100, (int) round(($completed / $total) * 100));
}

// Maps a status string to its badge CSS class.
function getStatusBadgeClass(string $status): string
{
    return match (strtolower($status)) {
        'selesai', 'completed' => 'dls-badge-success',
        'aktif', 'active', 'tersedia', 'available' => 'dls-badge-secondary',
        'terkunci', 'locked' => 'dls-badge-surface',
        'gagal', 'failed' => 'dls-badge-primary',
        default => 'dls-badge-surface',
    };
}

// Returns [icon, bgClass, textClass] for a notification type.
function getNotifIcon(string $type): array
{
    return match ($type) {
        'materi' => ['menu_book', 'bg-secondary-container-light', 'text-secondary'],
        'course' => ['school', 'bg-tertiary-container-light', 'text-tertiary'],
        'quiz' => ['assignment_turned_in', 'bg-primary-container-light', 'text-primary'],
        'video' => ['play_circle', 'bg-secondary-container-light', 'text-secondary'],
        default => ['notifications', 'bg-surface-container', 'text-on-surface-variant'],
    };
}

// Renders a consistent status badge pill across the Student portal.
function renderStatusBadge(string $status, ?string $label = null, bool $dot = false, string $extraClass = ''): string
{
    $key = strtolower(preg_replace('/[\s-]+/', '_', trim($status)) ?? 'neutral');
    $chipClass = match ($key) {
        'not_created', 'belum_dibuat', 'belum_ada', 'not_started', 'belum_mulai', 'unassigned', 'empty', 'none' => 'fd-chip-not-created',
        'active', 'aktif', 'open', 'terbuka', 'published', 'terbit', 'completed', 'selesai', 'lulus', 'passed', 'success', 'berhasil', 'sent', 'terkirim', 'visible' => 'fd-chip-success',
        'pending', 'pending_admin', 'waiting', 'menunggu', 'warning', 'under_review', 'retry', 'scheduled', 'terjadwal' => 'fd-chip-warning',
        'in_review', 'pending_review', 'in_progress', 'processing', 'running', 'berjalan', 'info', 'teacher', 'document' => 'fd-chip-info',
        'approved', 'disetujui', 'reviewer', 'integrated' => 'fd-chip-purple',
        'rejected', 'ditolak', 'failed', 'gagal', 'remedial', 'locked', 'terkunci', 'error', 'danger', 'important', 'penting', 'wajib' => 'fd-chip-error',
        default => 'fd-chip-neutral',
    };
    $defaultLabels = [
        'not_created' => 'Belum dibuat',
        'belum_dibuat' => 'Belum dibuat',
        'not_started' => 'Belum dimulai',
        'active' => 'Aktif',
        'aktif' => 'Aktif',
        'inactive' => 'Nonaktif',
        'nonaktif' => 'Nonaktif',
        'pending' => 'Menunggu',
        'in_progress' => 'Berlangsung',
        'completed' => 'Selesai',
        'lulus' => 'Lulus',
        'passed' => 'Lulus',
        'remedial' => 'Remedial',
        'rejected' => 'Ditolak',
        'locked' => 'Terkunci',
        'draft' => 'Draf',
    ];
    $text = $label ?? ($defaultLabels[$key] ?? $status);
    $dotHtml = $dot ? '<span class="fd-chip-dot" aria-hidden="true"></span>' : '';
    $classes = trim('fd-chip ' . $chipClass . ' ' . $extraClass);
    return '<span class="' . e($classes) . '">' . $dotHtml . '<span>' . e($text) . '</span></span>';
}

// Generates the camelCase render function name for a template file.
function dlsTemplateRenderFunctionName(string $prefix, string $name): string
{
    $camel = str_replace(' ', '', ucwords(str_replace(['_', '-'], ' ', strtolower($name))));
    return $prefix . $camel;
}

// Loads a template via require_once and invokes its render function with extracted vars.
function dlsRenderTemplate(string $file, string $renderFn, array $vars = []): void
{
    unset($vars['dlsVars']);
    require_once $file;
    if (function_exists($renderFn)) {
        $renderFn($vars);
    }
}

// Renders a shared component from includes/components/ via require_once.
function dlsRenderComponent(string $name, array $vars = []): void
{
    $file = APP_ROOT . '/includes/components/' . $name . '.php';
    dlsRenderTemplate($file, dlsTemplateRenderFunctionName('dlsRenderComponent', $name), $vars);
}

// Renders a view partial under Views/ via require_once.
function dlsRenderPartial(string $relativePath, array $vars = []): void
{
    $base = pathinfo($relativePath, PATHINFO_FILENAME);
    $file = APP_ROOT . '/Views/' . ltrim($relativePath, '/') . '.php';
    dlsRenderTemplate($file, dlsTemplateRenderFunctionName('dlsRenderPartial', $base), $vars);
}

// Renders a full view file by path and view identifier via require_once.
function dlsRenderViewFile(string $file, string $viewName, array $vars = []): void
{
    dlsRenderTemplate($file, dlsTemplateRenderFunctionName('dlsRenderView', $viewName), $vars);
}

// Renders the standard error page (401, 403, 404, 419, 429, 500, 503).
function renderStudentErrorPage(int $statusCode = 404, string $title = '', string $message = ''): void
{
    http_response_code($statusCode);
    $viewFile = APP_ROOT . '/Views/Errors/DX_LMS_M_Error_Page.php';
    if (file_exists($viewFile)) {
        dlsRenderViewFile($viewFile, 'DX_LMS_M_Error_Page', [
            'error_code' => $statusCode,
            'error_title' => $title,
            'error_message' => $message,
        ]);
    } else {
        echo htmlspecialchars((string) $statusCode, ENT_QUOTES, 'UTF-8') . ' — Terjadi Kesalahan';
    }
    exit;
}
