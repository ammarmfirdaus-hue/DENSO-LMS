<?php

declare(strict_types=1);

// Feature tests for student profile views (without fingerprint/WebAuthn 2FA UI) and Email OTP lockout helpers.

use PHPUnit\Framework\TestCase;

final class StudentProfilWebTest extends TestCase
{
    protected function setUp(): void
    {
        require_once APP_ROOT . '/includes/services/EmailOtp2FA.php';
        @startAppSession();
        $_SESSION = [];
        $_GET = [];
        $_POST = [];
        $_SERVER['HTTP_HOST'] = '127.0.0.1';
        unset($_SERVER['HTTPS']);
    }

    // Verifies profile detail/settings/help views exclude fingerprint 2FA UI and 2FA lockout helpers work.
    public function testProfileViewsAndTwoFactorLockout(): void
    {
        require_once APP_ROOT . '/Core/DX_LMS_M_Controller.php';
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Profile/DX_LMS_M_Student_Profil.php';

        $_SESSION['student_id'] = 1;
        $_SESSION['student_npk'] = '400001';
        $_SESSION['student_name'] = 'Tester Student';
        $_SESSION['user'] = ['id' => 1, 'npk' => '400001', 'name' => 'Tester Student', 'role' => 'student'];
        $_SESSION['csrf_token'] = bin2hex(random_bytes(16));
        $_SERVER['REQUEST_METHOD'] = 'GET';

        $ctrl = new DxLmsMStudentProfil();

        ob_start();
        $_GET['route'] = '/student/profil/detail';
        $ctrl->detail();
        $html1 = (string) ob_get_clean();

        ob_start();
        $_GET['route'] = '/student/profil/pengaturan';
        $ctrl->pengaturan();
        $html2 = (string) ob_get_clean();

        ob_start();
        $_GET['route'] = '/student/profil/bantuan';
        $ctrl->bantuan();
        $html3 = (string) ob_get_clean();

        $this->assertGreaterThan(100, strlen($html1));
        $this->assertGreaterThan(100, strlen($html2));
        $this->assertGreaterThan(100, strlen($html3));
        $this->assertStringContainsString('OTP Email', $html2);
        $this->assertStringNotContainsString('Sidik Jari', $html2);
        $this->assertStringNotContainsString('dls-webauthn', $html2);

        DlsEmailOtp2FA::resetLockout(db(), 1);
        $status = DlsEmailOtp2FA::getLockoutState([]);
        $this->assertFalse($status['locked']);
    }
}
