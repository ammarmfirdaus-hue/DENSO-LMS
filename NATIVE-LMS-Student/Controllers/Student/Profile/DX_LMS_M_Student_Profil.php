<?php
/**
 * Kelas Pengontrol Profil Pengguna (Student Profile Controller).
 *
 * Bertanggung jawab dalam mengelola antarmuka profil siswa, detail informasi diri,
 * pengaturan akun pengguna, riwayat masuk (login), serta halaman pusat bantuan.
 *
 * @package LMS
 * @subpackage Controllers\Student
 */
class DX_LMS_M_Student_Profil extends DX_LMS_M_Controller
{
    /**
     * Menampilkan Halaman Dasbor Profil Utama (Hub).
     *
     * Mengambil data statistik belajar, profil pengguna, dan memuat tampilan
     * utama untuk fitur profil yang mencakup gambaran umum akun siswa.
     *
     * @return void Merender antarmuka DX_LMS_M_Student_Profil.
     */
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

    /**
     * Menampilkan Halaman Detail Profil Karyawan.
     *
     * Mengambil data lengkap profil karyawan, termasuk riwayat karier,
     * status golongan, dan ringkasan pembelajaran, kemudian merendernya
     * ke dalam antarmuka detail profil.
     *
     * @return void Merender antarmuka DX_LMS_M_Student_Profil_Detail.
     */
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
                        header('Content-Type: application/json; charset=utf-8');
                        echo json_encode([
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
                        ]);
                        exit();
                    }
                    header('Location: ?route=/student/profil/detail&saved=1', true, 303);
                    exit();
                }
            }
            if ($isAjax && $profileError !== '') {
                header('Content-Type: application/json; charset=utf-8');
                http_response_code(422);
                echo json_encode(['ok' => false, 'message' => $profileError]);
                exit();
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
            $orgDepartments = $pdo->query("SELECT department_id, name FROM departments WHERE is_active = 1 ORDER BY name ASC")->fetchAll() ?: [];
            $orgPositions = $pdo->query("SELECT p.position_id, p.department_id, d.name AS department_name, p.name
                FROM positions p
                LEFT JOIN departments d ON d.department_id = p.department_id
                WHERE p.is_active = 1 AND (p.department_id IS NULL OR d.is_active = 1)
                ORDER BY p.name ASC")->fetchAll() ?: [];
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

    /**
     * Menampilkan Halaman Pengaturan Akun dan Keamanan.
     *
     * Mengambil riwayat akses (login history) pengguna serta pengaturan
     * preferensi akun lainnya, kemudian menampilkannya di halaman pengaturan.
     *
     * @return void Merender antarmuka DX_LMS_M_Student_Profil_Pengaturan.
     */
    public function pengaturan()
    {
        startAppSession();
        $stats = DX_LMS_M_Student_Data::getStats();
        $profile = DX_LMS_M_Student_Data::getEmployeeProfile();
        $loginHistory = DX_LMS_M_Student_Data::getLoginHistory();
        $data = [
            'stats' => $stats,
            'profile' => $profile,
            'loginHistory' => $loginHistory,
        ];
        $this->view('DX_LMS_M_Student_Profil_Pengaturan', $data);
    }

    /**
     * Menampilkan Halaman Pusat Bantuan (Help Center).
     *
     * Memuat panduan pengguna, kontak dukungan (support), dan
     * informasi teknis aplikasi untuk membantu kendala pengguna.
     *
     * @return void Merender antarmuka DX_LMS_M_Student_Profil_Bantuan.
     */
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
