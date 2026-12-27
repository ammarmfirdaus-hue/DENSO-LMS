<?php

// Manages the student profile hub, editable employee detail form, notification settings, and help center.
class DX_LMS_M_Student_Profil extends DX_LMS_M_Controller
{
    // Renders the main profile hub with summary learning stats and grade mappings.
    public function index()
    {
        startAppSession();
        $stats = DX_LMS_M_Student_Data::getStats();
        $profile = DX_LMS_M_Student_Data::getEmployeeProfile();
        $learningStats = DX_LMS_M_Student_Data::getLearningStats();
        $golonganMap = DX_LMS_M_Student_Data::getGolonganMap();
        $data = [
            'stats' => $stats,
            'profile' => $profile,
            'learningStats' => $learningStats,
            'golonganMap' => $golonganMap,
        ];
        $this->view('DX_LMS_M_Student_Profil', $data);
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

            if (!verifyCsrf()) {
                if ($isAjax) {
                    header('Content-Type: application/json; charset=utf-8');
                    http_response_code(403);
                    echo json_encode(['ok' => false, 'message' => 'Sesi formulir tidak valid. Muat ulang halaman lalu coba kembali.']);
                    exit();
                }
                http_response_code(403);
                exit('Sesi formulir tidak valid. Muat ulang halaman lalu coba kembali.');
            }
            $studentId = (int) $_SESSION['student_id'];
            $fullname = trim((string) ($_POST['fullname'] ?? ''));
            $email = trim((string) ($_POST['email'] ?? ''));
            $department = trim((string) ($_POST['department'] ?? ''));
            $position = trim((string) ($_POST['position'] ?? ''));
            $phoneNumber = substr(trim((string) ($_POST['phone_number'] ?? '')), 0, 30);
            $birthDate = trim((string) ($_POST['birth_date'] ?? ''));
            $birthDate = preg_match('/^\d{4}-\d{2}-\d{2}$/', $birthDate) ? $birthDate : '';
            $birthPlace = substr(trim((string) ($_POST['birth_place'] ?? '')), 0, 120);
            $plant = substr(trim((string) ($_POST['plant'] ?? '')), 0, 80);

            if ($fullname === '' || $email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || $department === '' || $position === '') {
                $profileError = 'Nama lengkap, email valid, departemen, dan jabatan wajib diisi.';
            } else {
                require_once APP_ROOT . '/includes/Database.php';
                $avatarSql = '';
                $params = [
                    'fullname' => $fullname,
                    'email' => $email,
                    'department' => $department,
                    'position_name' => $position,
                    'phone_number' => $phoneNumber !== '' ? $phoneNumber : null,
                    'birth_date' => $birthDate !== '' ? $birthDate : null,
                    'birth_place' => $birthPlace !== '' ? $birthPlace : null,
                    'plant' => $plant !== '' ? $plant : null,
                    'student_id' => $studentId,
                ];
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
                            $avatarSql = ', avatar_path=:avatar_path';
                            $params['avatar_path'] = '/uploads/avatars/' . $filename;
                        }
                    }
                }
                if ($profileError === '') {
                    $stmt = db()->prepare("UPDATE student_accounts SET fullname=:fullname, email=:email, department=:department, position_name=:position_name, phone_number=:phone_number, birth_date=:birth_date, birth_place=:birth_place, plant=:plant{$avatarSql} WHERE student_id=:student_id");
                    $stmt->execute($params);
                    $_SESSION['student_name'] = $fullname;
                    if (isset($_SESSION['user']) && is_array($_SESSION['user'])) {
                        $_SESSION['user']['name'] = $fullname;
                        if (!empty($params['avatar_path'])) {
                            $_SESSION['user']['photo_url'] = $params['avatar_path'];
                        }
                    }
                    if ($isAjax) {
                        jsonResponse([
                            'ok' => true,
                            'message' => 'Profil berhasil diperbarui.',
                            'profile' => [
                                'fullname' => $fullname,
                                'email' => $email,
                                'department' => $department,
                                'position' => $position,
                                'phone_number' => $phoneNumber,
                                'birth_date' => $birthDate,
                                'birth_place' => $birthPlace,
                                'plant' => $plant,
                                'photo_url' => $params['avatar_path'] ?? ($_SESSION['user']['photo_url'] ?? ''),
                            ],
                        ], 200);
                    }
                    redirectTo('?route=/student/profil/detail&saved=1', 303);
                }
            }
            if ($isAjax && $profileError !== '') {
                jsonResponse(['ok' => false, 'message' => $profileError], 422);
            }
        }

        $stats = DX_LMS_M_Student_Data::getStats();
        $profile = DX_LMS_M_Student_Data::getEmployeeProfile();
        $careerHistory = DX_LMS_M_Student_Data::getCareerHistory();
        $golonganMap = DX_LMS_M_Student_Data::getGolonganMap();
        $learningStats = DX_LMS_M_Student_Data::getLearningStats();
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

        $data = [
            'stats' => $stats,
            'profile' => $profile,
            'careerHistory' => $careerHistory,
            'golonganMap' => $golonganMap,
            'learningStats' => $learningStats,
            'profileError' => $profileError,
            'profileSaved' => $profileSaved,
            'orgDepartments' => $orgDepartments,
            'orgPositions' => $orgPositions,
        ];
        $this->view('DX_LMS_M_Student_Profil_Detail', $data);
    }

    // Renders account settings and login history; persists notification preferences via CSRF-protected JSON POST.
    public function pengaturan()
    {
        startAppSession();
        require_once APP_ROOT . '/includes/DX_LMS_M_Notification_Prefs.php';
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
            } catch (Throwable $e) {
                http_response_code(500);
                echo json_encode(['ok' => false, 'message' => 'Gagal menyimpan preferensi notifikasi.']);
            }
            exit();
        }

        $stats = DX_LMS_M_Student_Data::getStats();
        $profile = DX_LMS_M_Student_Data::getEmployeeProfile();
        $loginHistory = DX_LMS_M_Student_Data::getLoginHistory();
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
        $stats = DX_LMS_M_Student_Data::getStats();
        $data = [
            'stats' => $stats,
        ];
        $this->view('DX_LMS_M_Student_Profil_Bantuan', $data);
    }
}
