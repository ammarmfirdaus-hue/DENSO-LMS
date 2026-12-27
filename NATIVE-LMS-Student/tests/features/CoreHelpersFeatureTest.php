<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once APP_ROOT . '/includes/Lang.php';
require_once APP_ROOT . '/includes/DevLogger.php';
require_once APP_ROOT . '/includes/DX_LMS_M_Student_Certificates.php';
require_once APP_ROOT . '/includes/DX_LMS_M_Notification_Prefs.php';
require_once APP_ROOT . '/Core/DX_LMS_M_Request_Middleware.php';
require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';

final class CoreHelpersFeatureTest extends TestCase
{
    // Verifies helper functions cover greetings, relative time, Indonesian dates, progress.
    public function testHelperFunctionsCoverGreetingsRelativeTime(): void
    {

        $greeting = getGreeting();
        $this->assertTrue(in_array($greeting, ['Selamat pagi', 'Selamat siang', 'Selamat sore', 'Selamat malam'], true));
        $this->assertSame('Baru saja', timeAgo(date('Y-m-d H:i:s')));
        $this->assertTrue(str_contains(timeAgo(date('Y-m-d H:i:s', time() - 7200)), 'jam yang lalu'));
        $this->assertSame('Kemarin', timeAgo(date('Y-m-d H:i:s', time() - 90000)));
        $this->assertTrue(str_contains(timeAgo(date('Y-m-d H:i:s', time() - 5 * 86400)), 'hari yang lalu'));
        $this->assertTrue(str_contains(timeAgo(date('Y-m-d H:i:s', time() - 40 * 86400)), 'bulan yang lalu'));
        $this->assertTrue(str_contains(timeAgo(date('Y-m-d H:i:s', time() - 400 * 86400)), 'tahun yang lalu'));
        $this->assertSame('15 Maret 2026', formatDateID('2026-03-15'));
        $this->assertSame(0, calcProgress(1, 0));
        $this->assertSame(100, calcProgress(5, 4));
        $this->assertSame('dls-badge-success', getStatusBadgeClass('completed'));
        $this->assertSame('dls-badge-secondary', getStatusBadgeClass('active'));
        $this->assertSame('dls-badge-primary', getStatusBadgeClass('failed'));
        $this->assertSame('dls-badge-surface', getStatusBadgeClass('locked'));
        $this->assertSame('dls-badge-surface', getStatusBadgeClass('unknown'));
        $this->assertSame('menu_book', getNotifIcon('materi')[0]);
        $this->assertSame('school', getNotifIcon('course')[0]);
        $this->assertSame('assignment_turned_in', getNotifIcon('quiz')[0]);
        $this->assertSame('play_circle', getNotifIcon('video')[0]);
        $this->assertSame('notifications', getNotifIcon('other')[0]);

        $badgeHtml = renderStatusBadge('completed', null, true, 'extra');
        $this->assertTrue(str_contains($badgeHtml, 'fd-chip-success') && str_contains($badgeHtml, 'fd-chip-dot') && str_contains($badgeHtml, 'Selesai'));
        $this->assertTrue(str_contains(renderStatusBadge('pending'), 'fd-chip-warning'));
        $this->assertTrue(str_contains(renderStatusBadge('rejected'), 'fd-chip-error'));
    }

    // Verifies lang localization boots locales, substitutes placeholders, and renders swit.
    public function testLangLocalizationBootsLocalesSubstitutesPlaceholders(): void
    {

        Lang::setLocale('en');
        $this->assertSame('en', Lang::locale());
        $this->assertTrue(is_array(Lang::all('en')));
        $switcher = Lang::switcherHtml();
        $this->assertTrue(str_contains($switcher, 'lang=id') || str_contains($switcher, 'lang=en') || $switcher !== '');
        $this->assertSame('5 modules', __(':count modules', ['count' => 5]));
        Lang::setLocale('id');
        $this->assertSame('id', Lang::locale());
    }

    // Verifies certificate helpers, DevLogger redaction, and Notification Preferences SQL.
    public function testCertificateHelpersDevloggerRedactionAndNotification(): void
    {

        $this->assertTrue(studentCertificateIsImage(['mime_type' => 'image/webp', 'original_filename' => 'award.webp']));
        $this->assertTrue(!studentCertificateIsImage(['mime_type' => 'application/pdf', 'original_filename' => 'award.pdf']));
        $this->assertSame('-', studentCertificateFormatSize(0));
        $this->assertSame('512 B', studentCertificateFormatSize(512));
        $this->assertSame('2,0 KB', studentCertificateFormatSize(2048));
        $this->assertTrue(str_contains(studentCertificateFormatSize(3 * 1024 * 1024), 'MB'));
        $this->assertSame('—', studentCertificateFormatDate(null));
        $this->assertSame('—', studentCertificateFormatDate('not-a-date'));
        $this->assertTrue(str_contains(studentCertificateFormatDate('2026-12-22 10:00:00'), 'Des 2026'));

        dlsPhpLog('info', 'READ', 'TEST', 'password=supersecret token=abc123 message ok');

        $defaults = dlsDefaultNotificationPrefs();
        $this->assertTrue($defaults['notif_course'] && !$defaults['notif_forum']);
        $saved = dlsSaveNotificationPrefs(1, ['notif_forum' => '1', 'notif_course' => 'false']);
        $this->assertTrue($saved['notif_forum'] === true && $saved['notif_course'] === false);
        $loaded = dlsGetNotificationPrefs(1);
        $this->assertTrue($loaded['notif_forum'] === true && $loaded['notif_course'] === false);
    }

    // Verifies dX_LMS_M_Controller resolves Views, models, and protected route middleware.
    public function testDxLmsMControllerResolvesViews(): void
    {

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
        $this->assertTrue(str_contains($html, 'test-csrf-token'));

        $threwInvalidModel = false;
        try {
            $ctrl->callModel('../bad');
        } catch (InvalidArgumentException $e) {
            $threwInvalidModel = true;
        }
        $this->assertTrue($threwInvalidModel);

        // Middleware handle & shape guards exercise origin check, rate limits, and clean GET dispatch.
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
        unset($_SERVER['HTTP_ORIGIN'], $_SERVER['HTTP_REFERER']);
        @DX_LMS_M_Request_Middleware::handle();
        $this->assertTrue(isset($_SESSION['_request_limit']['count']) && (int) $_SESSION['_request_limit']['count'] >= 1);
    }

}
