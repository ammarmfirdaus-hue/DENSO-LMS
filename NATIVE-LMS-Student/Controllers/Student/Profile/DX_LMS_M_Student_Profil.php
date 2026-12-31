<?php

// Manages the student profile hub, editable employee detail form, notification settings, and help center.
class DxLmsMStudentProfil extends DxLmsMController
{
    // Renders the main profile hub with summary learning stats and grade mappings.
    public function index()
    {
        startAppSession();
        $stats = DxLmsMStudentData::getStats();
        $profile = DxLmsMStudentData::getEmployeeProfile();
        $learningStats = DxLmsMStudentData::getLearningStats();
        $golonganMap = DxLmsMStudentData::getGolonganMap();
        $data = [
            'stats' => $stats,
            'profile' => $profile,
            'learningStats' => $learningStats,
            'golonganMap' => $golonganMap,
        ];
        $this->view('DX_LMS_M_Student_Profil', $data);
    }

    private function processProfileAvatarUpload(string &$profileError): array
    {
        $uploadResult = ['', null];
        if (!empty($_FILES['avatar']['tmp_name']) && ($_FILES['avatar']['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_OK) {
            $mime = mime_content_type($_FILES['avatar']['tmp_name']) ?: '';
            $extMap = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/gif' => 'gif', 'image/webp' => 'webp'];
            if (!isset($extMap[$mime])) {
                $profileError = 'Format foto profil harus JPG, PNG, GIF, atau WebP.';
            } elseif ((int) ($_FILES['avatar']['size'] ?? 0) > 5 * 1024 * 1024) {
                $profileError = 'Ukuran foto profil maksimal 5 MB.';
            } else {
                $uploadDir = APP_ROOT . '/public/uploads/avatars';
                if (!is_dir($uploadDir)) {
                    mkdir($uploadDir, 0775, true);
                }
                $filename = bin2hex(random_bytes(16)) . '.' . $extMap[$mime];
                $dest = $uploadDir . '/' . $filename;
                if (move_uploaded_file($_FILES['avatar']['tmp_name'], $dest)) {
                    $uploadResult = [', avatar_path=:avatar_path', '/uploads/avatars/' . $filename];
                }
            }
        }
        return $uploadResult;
    }

    private function extractValidatedProfileInput(): array
    {
        $fullname = trim((string) ($_POST['fullname'] ?? ''));
        $email = trim((string) ($_POST['email'] ?? ''));
        $department = trim((string) ($_POST['department'] ?? ''));
        $position = trim((string) ($_POST['position'] ?? ''));
        $phoneNumber = substr(trim((string) ($_POST['phone_number'] ?? '')), 0, 30);
        $rawBirthDate = trim((string) ($_POST['birth_date'] ?? ''));
        $birthDate = preg_match('/^\d{4}-\d{2}-\d{2}$/', $rawBirthDate) ? $rawBirthDate : '';
        $birthPlace = substr(trim((string) ($_POST['birth_place'] ?? '')), 0, 120);
        $plant = substr(trim((string) ($_POST['plant'] ?? '')), 0, 80);

        $isValid = $fullname !== '' && $email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL)
            && $department !== '' && $position !== '';
        return [
            'valid' => $isValid,
            'fields' => [
                'fullname' => $fullname,
                'email' => $email,
                'department' => $department,
                'position_name' => $position,
                'phone_number' => $phoneNumber !== '' ? $phoneNumber : null,
                'birth_date' => $birthDate !== '' ? $birthDate : null,
                'birth_place' => $birthPlace !== '' ? $birthPlace : null,
                'plant' => $plant !== '' ? $plant : null,
            ],
        ];
    }

    private function handleProfileDetailPost(bool $isAjax): string
    {
        if (!verifyCsrf()) {
            if ($isAjax) {
                jsonResponse(['ok' => false, 'message' => 'Sesi formulir tidak valid. Muat ulang halaman lalu coba kembali.'], 403);
            }
            renderStudentErrorPage(
                403,
                'Sesi Formulir Kedaluwarsa',
                'Sesi formulir tidak valid atau telah kedaluwarsa. Muat ulang halaman lalu coba kembali.'
            );
        }
        $input = $this->extractValidatedProfileInput();
        if (!$input['valid']) {
            return 'Nama lengkap, email valid, departemen, dan jabatan wajib diisi.';
        }

        $studentId = (int) $_SESSION['student_id'];
        require_once APP_ROOT . '/includes/config/Database.php';
        $profileError = '';
        [$avatarSql, $avatarPath] = $this->processProfileAvatarUpload($profileError);
        if ($profileError !== '') {
            return $profileError;
        }

        $fields = $input['fields'];
        $params = array_merge($fields, ['student_id' => $studentId]);
        if ($avatarPath !== null) {
            $params['avatar_path'] = $avatarPath;
        }
        $updateSql = 'UPDATE student_accounts SET fullname=:fullname, email=:email, '
            . 'department=:department, position_name=:position_name, phone_number=:phone_number, '
            . "birth_date=:birth_date, birth_place=:birth_place, plant=:plant{$avatarSql} "
            . 'WHERE student_id=:student_id';
        db()->prepare($updateSql)->execute($params);

        $_SESSION['student_name'] = $fields['fullname'];
        if (isset($_SESSION['user']) && is_array($_SESSION['user'])) {
            $_SESSION['user']['name'] = $fields['fullname'];
            if ($avatarPath !== null) {
                $_SESSION['user']['photo_url'] = $avatarPath;
            }
        }
        if ($isAjax) {
            jsonResponse([
                'ok' => true,
                'message' => 'Profil berhasil diperbarui.',
                'profile' => [
                    'fullname' => $fields['fullname'],
                    'email' => $fields['email'],
                    'department' => $fields['department'],
                    'position' => $fields['position_name'],
                    'phone_number' => (string) ($fields['phone_number'] ?? ''),
                    'birth_date' => (string) ($fields['birth_date'] ?? ''),
                    'birth_place' => (string) ($fields['birth_place'] ?? ''),
                    'plant' => (string) ($fields['plant'] ?? ''),
                    'photo_url' => $avatarPath ?? ($_SESSION['user']['photo_url'] ?? ''),
                ],
            ], 200);
        }
        redirectTo('?route=/student/profil/detail&saved=1', 303);
    }

    private function loadProfileOrgUnits(): array
    {
        $orgDepartments = [];
        $orgPositions = [];
        try {
            $pdo = db();
            $orgDepartments = $pdo->query('SELECT department_id, name FROM departments WHERE is_active = 1 ORDER BY name ASC')->fetchAll() ?: [];
            $orgPositions = $pdo->query('SELECT p.position_id, p.department_id, d.name AS department_name, p.name
                FROM positions p
                LEFT JOIN departments d ON d.department_id = p.department_id
                WHERE p.is_active = 1 AND (p.department_id IS NULL OR d.is_active = 1)
                ORDER BY p.name ASC')->fetchAll() ?: [];
        } catch (Throwable $e) {
            error_log('Org units query failed: ' . $e->getMessage());
        }
        return [$orgDepartments, $orgPositions];
    }

    // Displays and saves the student profile form (supports both standard POST and AJAX JSON responses + avatar upload).
    public function detail()
    {
        startAppSession();
        $profileError = '';
        $profileSaved = ($_GET['saved'] ?? '') === '1';

        if ($_SERVER['REQUEST_METHOD'] === 'POST' && !empty($_SESSION['student_id'])) {
            $isAjax = strtolower((string) ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '')) === 'xmlhttprequest'
                || stripos((string) ($_SERVER['HTTP_ACCEPT'] ?? ''), 'application/json') !== false;
            $profileError = $this->handleProfileDetailPost($isAjax);
            if ($isAjax && $profileError !== '') {
                jsonResponse(['ok' => false, 'message' => $profileError], 422);
            }
        }

        [$orgDepartments, $orgPositions] = $this->loadProfileOrgUnits();
        $this->view('DX_LMS_M_Student_Profil_Detail', [
            'stats' => DxLmsMStudentData::getStats(),
            'profile' => DxLmsMStudentData::getEmployeeProfile(),
            'careerHistory' => DxLmsMStudentData::getCareerHistory(),
            'golonganMap' => DxLmsMStudentData::getGolonganMap(),
            'learningStats' => DxLmsMStudentData::getLearningStats(),
            'profileError' => $profileError,
            'profileSaved' => $profileSaved,
            'orgDepartments' => $orgDepartments,
            'orgPositions' => $orgPositions,
        ]);
    }

    // Renders account settings and login history; persists notification preferences via CSRF-protected JSON POST.
    public function pengaturan()
    {
        startAppSession();
        require_once APP_ROOT . '/includes/services/DX_LMS_M_Notification_Prefs.php';
        $studentId = (int) ($_SESSION['student_id'] ?? 0);

        if ($_SERVER['REQUEST_METHOD'] === 'POST') {
            header('Content-Type: application/json; charset=utf-8');
            if ($studentId <= 0) {
                http_response_code(401);
                echo json_encode(['ok' => false, 'message' => 'Sesi login tidak aktif.']);
                exit();
            }
            if (!verifyCsrf()) {
                http_response_code(403);
                echo json_encode(['ok' => false, 'message' => 'Token keamanan tidak valid. Muat ulang halaman lalu coba kembali.']);
                exit();
            }
            $rawBody = file_get_contents('php://input');
            $jsonBody = is_string($rawBody) && $rawBody !== '' ? json_decode($rawBody, true) : null;
            $input = is_array($jsonBody) ? $jsonBody : $_POST;
            try {
                $saved = dlsSaveNotificationPrefs($studentId, $input);
                echo json_encode(['ok' => true, 'preferences' => $saved]);
            } catch (Throwable) {
                http_response_code(500);
                echo json_encode(['ok' => false, 'message' => 'Gagal menyimpan preferensi notifikasi.']);
            }
            exit();
        }

        $stats = DxLmsMStudentData::getStats();
        $profile = DxLmsMStudentData::getEmployeeProfile();
        $loginHistory = DxLmsMStudentData::getLoginHistory();
        $notificationPrefs = dlsGetNotificationPrefs($studentId);
        $data = [
            'stats' => $stats,
            'profile' => $profile,
            'loginHistory' => $loginHistory,
            'notificationPrefs' => $notificationPrefs,
        ];
        $this->view('DX_LMS_M_Student_Profil_Pengaturan', $data);
    }

    // Renders the student help center and support guide page.
    public function bantuan()
    {
        startAppSession();
        $stats = DxLmsMStudentData::getStats();
        $data = [
            'stats' => $stats,
        ];
        $this->view('DX_LMS_M_Student_Profil_Bantuan', $data);
    }
}
