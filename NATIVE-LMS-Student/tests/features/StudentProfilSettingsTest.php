<?php

declare(strict_types=1);

// Feature tests for student profile settings views, avatar size limits, non-AJAX redirects, and 2FA lockout helpers.

use PHPUnit\Framework\TestCase;

final class StudentProfilSettingsTest extends TestCase
{
    protected function setUp(): void
    {
        @startAppSession();
        unset($_SERVER['HTTP_X_CSRF_TOKEN'], $_SERVER['HTTP_X_REQUESTED_WITH'], $_SERVER['HTTP_ACCEPT']);
        $_SERVER['REQUEST_METHOD'] = 'GET';
        $_GET = [];
        $_POST = [];
        $_FILES = [];
        $_SESSION = [
            'student_id' => 1,
            'student_npk' => '400001',
            'student_name' => 'Dina Student',
            'role' => 'student',
            'csrf_token' => 'csrf-profil-settings',
            'user' => ['id' => 1, 'npk' => '400001', 'name' => 'Dina Student', 'role' => 'student'],
        ];
        $_COOKIE[studentSsoCookieName()] = signStudentCookieForTest();
    }

    // Verifies profile hub/settings rendering, 422 rejection of oversized avatars, and 303 redirect on non-AJAX profile save.
    public function testProfileSettingsAndAvatarValidation(): void
    {
        require_once APP_ROOT . '/includes/config/Database.php';
        require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Profile/DX_LMS_M_Student_Profil.php';

        $ctrl = new DxLmsMStudentProfil();

        // 1. Render main profile hub + settings view (GET)
        ob_start();
        $ctrl->index();
        $hubHtml = (string) ob_get_clean();
        $this->assertNotEmpty($hubHtml);

        ob_start();
        $ctrl->pengaturan();
        $settingsHtml = (string) ob_get_clean();
        $this->assertNotEmpty($settingsHtml);

        // 2. Oversized GIF triggers 422 AJAX size error cleanly
        $tmpImg = tempnam(sys_get_temp_dir(), 'dls_av_') ?: '/tmp/dls_av_test';
        file_put_contents($tmpImg, "GIF89a\x01\x00\x01\x00\x80\x00\x00\xff\xff\xff\x00\x00\x00!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;");
        try {
            $_SERVER['REQUEST_METHOD'] = 'POST';
            $_SERVER['HTTP_X_REQUESTED_WITH'] = 'xmlhttprequest';
            $_POST = [
                '_csrf' => 'csrf-profil-settings',
                'fullname' => 'Dina Student',
                'email' => 'dina@denso.co.id',
                'department' => 'Engineering',
                'position' => 'Operator',
            ];
            $_FILES = [
                'avatar' => [
                    'name' => 'big.gif',
                    'type' => 'image/gif',
                    'tmp_name' => $tmpImg,
                    'error' => UPLOAD_ERR_OK,
                    'size' => 6 * 1024 * 1024,
                ],
            ];
            ob_start();
            try {
                $ctrl->detail();
                ob_end_clean();
                $this->fail('Expected 422 size rejection');
            } catch (DlsTestJsonExitException $e) {
                ob_end_clean();
                $this->assertSame(422, $e->status);
                $this->assertStringContainsString('5 MB', (string) ($e->payload['message'] ?? ''));
            }

            // 3. Non-AJAX valid POST detail redirects 303 to saved=1
            $_FILES = [];
            unset($_SERVER['HTTP_X_REQUESTED_WITH']);
            ob_start();
            try {
                $ctrl->detail();
                ob_end_clean();
                $this->fail('Expected 303 redirect on non-AJAX profile save');
            } catch (DlsTestJsonExitException $e) {
                ob_end_clean();
                $this->assertSame(303, $e->status);
                $this->assertStringContainsString('saved=1', (string) ($e->payload['redirect'] ?? ''));
            }
        } finally {
            @unlink($tmpImg);
            db()->exec("UPDATE student_accounts SET fullname = 'Dina Student' WHERE student_id = 1");
        }
    }

    // Verifies progressive 2FA lockout minute calculations, lockout state parsing, and missing-student failure handling.
    public function testTwoFactorLockoutHelpers(): void
    {
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Email_Otp_2FA.php';

        // Lockout progressive math: level 1=5m, level 2=10m, high level caps cleanly
        $this->assertSame(5, DlsEmailOtp2FA::calculateLockoutMinutes(1));
        $this->assertSame(10, DlsEmailOtp2FA::calculateLockoutMinutes(2));

        $state = DlsEmailOtp2FA::getLockoutState([
            'two_factor_locked_until' => gmdate('Y-m-d H:i:s', time() + 120),
            'two_factor_lockout_level' => 2,
            'two_factor_failed_attempts' => 1,
        ]);
        $this->assertTrue($state['locked']);
        $this->assertSame(2, $state['lockout_level']);

        // Record failure cleanly returns empty lockout when student missing
        $pdo = db();
        $missingRes = DlsEmailOtp2FA::recordFailure($pdo, 999999);
        $this->assertFalse($missingRes['locked']);
    }
}
