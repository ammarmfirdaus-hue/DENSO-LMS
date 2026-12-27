<?php

declare(strict_types=1);

// Feature tests for the student profile detail controller endpoint.

use PHPUnit\Framework\TestCase;

final class StudentProfilDetailTest extends TestCase
{
    // Verifies AJAX profile detail POST rejects invalid fields and non-image avatars with 422 and saves valid updates with 200.
    public function testDetailPostValidationAvatarAndAjaxSave(): void
    {
        require_once APP_ROOT . '/Models/Student/DX_LMS_M_Student_Data.php';
        require_once APP_ROOT . '/Controllers/Student/Profile/DX_LMS_M_Student_Profil.php';

        startAppSession();
        $_SESSION['student_id'] = 1;
        $_SESSION['user'] = ['id' => 1, 'name' => 'Siswa Uji', 'npk' => '400001', 'role' => 'student'];
        $token = csrfToken();

        $controller = new DX_LMS_M_Student_Profil();
        $_SERVER['REQUEST_METHOD'] = 'POST';
        $_SERVER['HTTP_X_REQUESTED_WITH'] = 'XMLHttpRequest';

        // 1. Missing required fields returns 422 JSON error
        $_POST = [
            '_csrf' => $token,
            'fullname' => '',
            'email' => 'invalid-email',
            'department' => '',
            'position' => '',
        ];
        $_FILES = [];

        try {
            $controller->detail();
            $this->fail('Expected DlsTestJsonExitException for invalid profile input');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(422, $e->status);
            $this->assertStringContainsString('Nama lengkap, email valid', (string) ($e->payload['message'] ?? ''));
        }

        // 2. Invalid avatar mime rejected with 422 JSON error
        $tmpFile = tempnam(sys_get_temp_dir(), 'bad_avatar_');
        file_put_contents($tmpFile, 'plain-text-not-image');
        $_POST = [
            '_csrf' => $token,
            'fullname' => 'Siswa Uji',
            'email' => 'siswa@denso.test',
            'department' => 'IT',
            'position' => 'Staff',
        ];
        $_FILES = [
            'avatar' => [
                'name' => 'notes.txt',
                'type' => 'text/plain',
                'tmp_name' => $tmpFile,
                'error' => UPLOAD_ERR_OK,
                'size' => 20,
            ],
        ];

        try {
            $controller->detail();
            $this->fail('Expected DlsTestJsonExitException for bad avatar mime');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(422, $e->status);
            $this->assertStringContainsString('Format foto profil harus', (string) ($e->payload['message'] ?? ''));
        } finally {
            @unlink($tmpFile);
        }

        // 3. Valid AJAX profile update succeeds with 200 JSON
        $_FILES = [];
        try {
            $controller->detail();
            $this->fail('Expected DlsTestJsonExitException for successful AJAX save');
        } catch (DlsTestJsonExitException $e) {
            $this->assertSame(200, $e->status);
            $this->assertTrue((bool) ($e->payload['ok'] ?? false));
        }

        // Reset superglobals
        $_SERVER['REQUEST_METHOD'] = 'GET';
        unset($_SERVER['HTTP_X_REQUESTED_WITH']);
        $_POST = [];
        $_FILES = [];
    }
}
