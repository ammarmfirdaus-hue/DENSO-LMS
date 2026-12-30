<?php

// Student employee profile, career timeline, job grade mappings, and demo login history helpers.
/** @mixin DxLmsMStudentData */
trait StudentProfileDataTrait
{
    // Normalizes raw stored avatar_path to an absolute URL or uploads path.
    private static function resolveStudentAvatarUrl(string $rawAvatar): string
    {
        if ($rawAvatar === '') {
            return '';
        }
        if (str_starts_with($rawAvatar, 'http://') || str_starts_with($rawAvatar, 'https://') || str_starts_with($rawAvatar, '/uploads/')) {
            return $rawAvatar;
        }
        $envBase = getenv('ADMIN_API_BASE_URL');
        $fallbackBase = function_exists('dlsBrowserApiBase') ? dlsBrowserApiBase() : '';
        if ($fallbackBase === '' && defined('SSO_API_URL')) {
            $fallbackBase = (string) SSO_API_URL;
        }
        $apiBase = rtrim((string) ($envBase ?: $fallbackBase), '/');
        return $apiBase . (str_starts_with($rawAvatar, '/') ? $rawAvatar : '/' . $rawAvatar);
    }

    // Returns standardized grade label string (e.g. "Gol 2") without repeating literal labels.
    private static function demoGradeLabel(int $level): string
    {
        return 'Gol ' . $level;
    }

    // Returns the active student's profile row from student_accounts (resolving avatar URL) or a demo profile.
    public static function getEmployeeProfile(): array
    {
        $studentId = (int) ($_SESSION['student_id'] ?? 0);
        if ($studentId > 0) {
            require_once APP_ROOT . '/includes/config/Database.php';
            $statement = db()->prepare('SELECT npk,fullname,email,department,position_name,phone_number,avatar_path,status FROM student_accounts WHERE student_id=:student_id LIMIT 1');
            $statement->execute(['student_id' => $studentId]);
            $account = $statement->fetch();
            if ($account) {
                $rawAvatar = trim((string) ($account['avatar_path'] ?? ''));
                $photoUrl = self::resolveStudentAvatarUrl($rawAvatar);
                return [
                    'npk' => $account['npk'], 'name' => $account['fullname'], 'fullname' => $account['fullname'], 'email' => $account['email'],
                    'phone' => (string) ($account['phone_number'] ?? ''), 'phone_number' => (string) ($account['phone_number'] ?? ''),
                    'photo_url' => $photoUrl, 'avatar_path' => $rawAvatar, 'role' => 'Student',
                    'position' => $account['position_name'] ?? '', 'golongan' => '', 'golongan_label' => '',
                    'department' => trim((string) ($account['department'] ?? '')),
                    'status' => $account['status'] === 'active' ? 'Aktif' : 'Nonaktif',
                    'join_date' => '', 'direct_supervisor' => '', 'work_location' => '',
                ];
            }
        }
        return [
            'npk' => '123456',
            'fullname' => 'Budi Santoso',
            'email' => 'budi.santoso@perusahaan.co.id',
            'phone' => '0812-3456-7890',
            'photo_url' => 'https://lh3.googleusercontent.com/aida-public/'
                . 'AB6AXuC9cdk8ogJL3w5_NK_GyqBiVTRDCvukSi1wBuUwvyCk4aYPtCY0cq1TqwcHgbQL_oM8zIGtY6Qc9HxNMF6ntprsZAO'
                . 'rebYyekTQ08a6liWME8Mbb84YFlne--pGRw1PuxTtapDDG5vwnrRa4WjzAkxEeFhSj0RlYKQUO04cC-0mb29AzlccPjtNlf'
                . '0v6vY07qlVED0ce0prmKp_lgKoHDzZjYAQHAOLj8-8tsUeW6lwWTIKJ8KztRWlr5aUBvQcaQkNW-1XTqgHgUA',
            'role' => 'Student',
            'position' => 'Leader',
            'golongan' => self::demoGradeLabel(2),
            'golongan_label' => 'Leader Middle',
            'department' => 'Produksi',
            'division' => 'Manufacturing',
            'section' => DxLmsMStudentData::DEMO_SECTION_ASSEMBLY,
            'status' => 'Aktif',
            'join_date' => '2019-03-15',
            'direct_supervisor' => 'Ahmad Hidayat, SPV',
            'work_location' => DxLmsMStudentData::DEMO_LOCATION_PLANT1,
        ];
    }

    // Returns demo career timeline records when running outside a live student session.
    public static function getCareerHistory(): array
    {
        if (!empty($_SESSION['student_id'])) {
            return [];
        }
        return [
            [
                'position' => 'Leader', 'golongan' => self::demoGradeLabel(2), 'department' => 'Produksi',
                'division' => 'Manufacturing', 'section' => DxLmsMStudentData::DEMO_SECTION_ASSEMBLY,
                'start_date' => '2024-01-10', 'end_date' => null, 'type' => 'promosi',
                'description' => 'Promosi dari Leader Gol 1 ke Leader Gol 2 atas pencapaian target produksi.',
            ],
            [
                'position' => 'Leader', 'golongan' => self::demoGradeLabel(1), 'department' => 'Produksi',
                'division' => 'Manufacturing', 'section' => DxLmsMStudentData::DEMO_SECTION_ASSEMBLY,
                'start_date' => '2022-06-01', 'end_date' => '2024-01-09', 'type' => 'promosi',
                'description' => 'Promosi dari Operator Gol 3 ke Leader berdasarkan evaluasi kinerja tahunan.',
            ],
            [
                'position' => 'Operator', 'golongan' => self::demoGradeLabel(3), 'department' => 'Produksi',
                'division' => 'Manufacturing', 'section' => 'Machining Line B',
                'start_date' => '2021-02-15', 'end_date' => '2022-05-31', 'type' => 'mutasi',
                'description' => 'Mutasi dari Assembly Line A ke Machining Line B untuk pengembangan kompetensi.',
            ],
            [
                'position' => 'Operator', 'golongan' => self::demoGradeLabel(2), 'department' => 'Produksi',
                'division' => 'Manufacturing', 'section' => DxLmsMStudentData::DEMO_SECTION_ASSEMBLY,
                'start_date' => '2020-03-01', 'end_date' => '2021-02-14', 'type' => 'promosi',
                'description' => 'Kenaikan golongan reguler setelah evaluasi 1 tahun.',
            ],
            [
                'position' => 'Operator', 'golongan' => self::demoGradeLabel(1), 'department' => 'Produksi',
                'division' => 'Manufacturing', 'section' => DxLmsMStudentData::DEMO_SECTION_ASSEMBLY,
                'start_date' => '2019-03-15', 'end_date' => '2020-02-29', 'type' => 'penempatan_awal',
                'description' => 'Penempatan awal setelah masa orientasi karyawan baru.',
            ],
        ];
    }

    // Maps job roles to grade levels (Gol 1 = Junior, Gol 2 = Middle, Gol 3 = Senior).
    public static function getGolonganMap(): array
    {
        $levels = [
            'gol_1' => [self::demoGradeLabel(1), 'Junior'],
            'gol_2' => [self::demoGradeLabel(2), 'Middle'],
            'gol_3' => [self::demoGradeLabel(3), 'Senior'],
        ];
        $map = [];
        foreach (['Operator' => 'Operator', 'Staff' => 'Staff', 'Leader' => 'Leader', 'SPV' => 'Supervisor'] as $role => $title) {
            $map[$role] = array_map(
                static fn (string $id, array $lvl): array => ['id' => $id, 'label' => $lvl[0], 'name' => "$title {$lvl[1]}"],
                array_keys($levels),
                $levels
            );
        }
        return $map;
    }

    // Extends summary stats with profile-specific learning metrics.
    public static function getLearningStats(): array
    {
        return array_merge(DxLmsMStudentData::getStats(), [
            'mandatory_incomplete' => 0,
            'total_study_hours' => 0,
        ]);
    }

    // Returns demo login history entries when no live student session is active.
    public static function getLoginHistory(): array
    {
        if (!empty($_SESSION['student_id'])) {
            return [];
        }
        return [
            ['device' => 'Chrome — Windows 11', 'ip' => 'internal-device', 'time' => '2026-06-26 07:32', 'location' => DxLmsMStudentData::DEMO_LOCATION_PLANT1, 'current' => true],
            ['device' => 'Safari — iPhone 14', 'ip' => 'mobile-network', 'time' => '2026-06-25 18:15', 'location' => 'Mobile Network', 'current' => false],
            ['device' => 'Chrome — Windows 11', 'ip' => 'internal-device', 'time' => '2026-06-25 07:45', 'location' => DxLmsMStudentData::DEMO_LOCATION_PLANT1, 'current' => false],
            ['device' => 'Edge — Windows 11', 'ip' => 'internal-device', 'time' => '2026-06-24 08:10', 'location' => DxLmsMStudentData::DEMO_LOCATION_PLANT1, 'current' => false],
            ['device' => 'Chrome — Android 14', 'ip' => 'mobile-network', 'time' => '2026-06-23 19:30', 'location' => 'Mobile Network', 'current' => false],
        ];
    }
}
