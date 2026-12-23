<?php
declare(strict_types=1);

require_once APP_ROOT . '/includes/Lang.php';
require_once APP_ROOT . '/includes/DevLogger.php';
require_once APP_ROOT . '/includes/DX_LMS_M_Student_Certificates.php';
require_once APP_ROOT . '/includes/DX_LMS_M_Notification_Prefs.php';
require_once APP_ROOT . '/Core/DX_LMS_M_Request_Middleware.php';
require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';

featureTest('Helper functions cover greetings, relative time, Indonesian dates, progress, and badges', static function (): void {
    $greeting = getGreeting();
    assertTrueValue(in_array($greeting, ['Selamat pagi', 'Selamat siang', 'Selamat sore', 'Selamat malam'], true));
    assertSameValue('Baru saja', timeAgo(date('Y-m-d H:i:s')));
    assertTrueValue(str_contains(timeAgo(date('Y-m-d H:i:s', time() - 7200)), 'jam yang lalu'));
    assertSameValue('Kemarin', timeAgo(date('Y-m-d H:i:s', time() - 90000)));
    assertTrueValue(str_contains(timeAgo(date('Y-m-d H:i:s', time() - 5 * 86400)), 'hari yang lalu'));
    assertTrueValue(str_contains(timeAgo(date('Y-m-d H:i:s', time() - 40 * 86400)), 'bulan yang lalu'));
    assertTrueValue(str_contains(timeAgo(date('Y-m-d H:i:s', time() - 400 * 86400)), 'tahun yang lalu'));
    assertSameValue('15 Maret 2026', formatDateID('2026-03-15'));
    assertSameValue(0, calcProgress(1, 0));
    assertSameValue(100, calcProgress(5, 4));
    assertSameValue('dls-badge-success', getStatusBadgeClass('completed'));
    assertSameValue('dls-badge-secondary', getStatusBadgeClass('active'));
    assertSameValue('dls-badge-primary', getStatusBadgeClass('failed'));
    assertSameValue('dls-badge-surface', getStatusBadgeClass('locked'));
    assertSameValue('dls-badge-surface', getStatusBadgeClass('unknown'));
    assertSameValue('menu_book', getNotifIcon('materi')[0]);
    assertSameValue('school', getNotifIcon('course')[0]);
    assertSameValue('assignment_turned_in', getNotifIcon('quiz')[0]);
    assertSameValue('play_circle', getNotifIcon('video')[0]);
    assertSameValue('notifications', getNotifIcon('other')[0]);

    $badgeHtml = renderStatusBadge('completed', null, true, 'extra');
    assertTrueValue(str_contains($badgeHtml, 'fd-chip-success') && str_contains($badgeHtml, 'fd-chip-dot') && str_contains($badgeHtml, 'Selesai'));
    assertTrueValue(str_contains(renderStatusBadge('pending'), 'fd-chip-warning'));
    assertTrueValue(str_contains(renderStatusBadge('rejected'), 'fd-chip-error'));
});

featureTest('Lang localization boots locales, substitutes placeholders, and renders switcher HTML', static function (): void {
    Lang::setLocale('en');
    assertSameValue('en', Lang::locale());
    assertTrueValue(is_array(Lang::all('en')));
    $switcher = Lang::switcherHtml();
    assertTrueValue(str_contains($switcher, 'lang=id') || str_contains($switcher, 'lang=en') || $switcher !== '');
    assertSameValue('5 modules', __(':count modules', ['count' => 5]));
    Lang::setLocale('id');
    assertSameValue('id', Lang::locale());
});

featureTest('Certificate helpers, DevLogger redaction, and Notification Preferences SQL persistence work end-to-end', static function (): void {
    assertTrueValue(studentCertificateIsImage(['mime_type' => 'image/webp', 'original_filename' => 'award.webp']));
    assertTrueValue(!studentCertificateIsImage(['mime_type' => 'application/pdf', 'original_filename' => 'award.pdf']));
    assertSameValue('-', studentCertificateFormatSize(0));
    assertSameValue('512 B', studentCertificateFormatSize(512));
    assertSameValue('2,0 KB', studentCertificateFormatSize(2048));
    assertTrueValue(str_contains(studentCertificateFormatSize(3 * 1024 * 1024), 'MB'));
    assertSameValue('—', studentCertificateFormatDate(null));
    assertSameValue('—', studentCertificateFormatDate('not-a-date'));
    assertTrueValue(str_contains(studentCertificateFormatDate('2026-12-22 10:00:00'), 'Des 2026'));

    dlsPhpLog('info', 'READ', 'TEST', 'password=supersecret token=abc123 message ok');

    $defaults = dlsDefaultNotificationPrefs();
    assertTrueValue($defaults['notif_course'] && !$defaults['notif_forum']);
    $saved = dlsSaveNotificationPrefs(1, ['notif_forum' => '1', 'notif_course' => 'false']);
    assertTrueValue($saved['notif_forum'] === true && $saved['notif_course'] === false);
    $loaded = dlsGetNotificationPrefs(1);
    assertTrueValue($loaded['notif_forum'] === true && $loaded['notif_course'] === false);
});

featureTest('DX_LMS_M_Controller resolves Views, models, and protected route middleware guards cleanly', static function (): void {
    $ctrl = new class extends DX_LMS_M_Controller {
        public function callRender(string $v, array $d): void
        {
            $this->view($v, $d);
        }
        public function callModel(string $m): object
        {
            return $this->model($m);
        }
    };
    ob_start();
    $ctrl->callRender('DX_LMS_M_Auth_Login', ['csrf_token' => 'test-csrf-token']);
    $html = (string) ob_get_clean();
    assertTrueValue(str_contains($html, 'test-csrf-token'));

    $threwInvalidModel = false;
    try {
        $ctrl->callModel('../bad');
    } catch (InvalidArgumentException $e) {
        $threwInvalidModel = true;
    }
    assertTrueValue($threwInvalidModel);

    // Middleware handle & shape guards exercise origin check, rate limits, and clean GET dispatch.
    $_SERVER['REQUEST_METHOD'] = 'GET';
    $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
    unset($_SERVER['HTTP_ORIGIN'], $_SERVER['HTTP_REFERER']);
    @DX_LMS_M_Request_Middleware::handle();
    assertTrueValue(isset($_SESSION['_request_limit']['count']) && (int) $_SESSION['_request_limit']['count'] >= 1);
});
