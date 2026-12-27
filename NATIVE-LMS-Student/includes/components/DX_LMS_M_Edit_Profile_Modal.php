<?php
/**
 * Modal Popup Edit Profil Siswa (Desain Minimalis Modern).
 * Menggunakan CSS terisolasi (self-contained) agar tampil presisi di mode terang & gelap
 * tanpa bergantung pada rebuild DX_LMS_M_Tailwind_Output.css.

 * @var mixed $profile
 * @var mixed $orgDepartments
 * @var mixed $orgPositions
 * @var string $base_path
 */
if (defined('DLS_EDIT_PROFILE_MODAL_RENDERED')) {
    return;
}
define('DLS_EDIT_PROFILE_MODAL_RENDERED', true);

$epProfile = (isset($profile) && is_array($profile) && !empty($profile))
    ? $profile
    : (class_exists('DX_LMS_M_Student_Data') ? DX_LMS_M_Student_Data::getEmployeeProfile() : []);

$epFullname = trim((string) ($epProfile['fullname'] ?? ($epProfile['name'] ?? ($_SESSION['student_name'] ?? ''))));
$epSpacePos = strpos($epFullname, ' ');
$epFirstName = $epSpacePos === false ? $epFullname : trim(substr($epFullname, 0, $epSpacePos));
$epLastName = $epSpacePos === false ? '' : trim(substr($epFullname, $epSpacePos + 1));

$epEmail = trim((string) ($epProfile['email'] ?? ''));
$epNpk = trim((string) ($epProfile['npk'] ?? ($_SESSION['user']['npk'] ?? '-')));
$epRole = trim((string) ($epProfile['role'] ?? 'Student'));
$epPhoto = trim((string) ($epProfile['photo_url'] ?? ($_SESSION['user']['photo_url'] ?? '')));
$epDept = trim((string) ($epProfile['department'] ?? ''));
$epPos = trim((string) ($epProfile['position'] ?? ''));

$epRawPhone = trim((string) ($epProfile['phone'] ?? ($epProfile['phone_number'] ?? '')));
$epCodes = ['+62', '+65', '+81', '+60', '+1'];
$epPhoneCode = '+62';
$epPhoneLocal = $epRawPhone;
if ($epRawPhone !== '') {
    $matchedCode = false;
    foreach ($epCodes as $code) {
        if (strpos($epRawPhone, $code) === 0) {
            $epPhoneCode = $code;
            $epPhoneLocal = trim(substr($epRawPhone, strlen($code)));
            $matchedCode = true;
            break;
        }
    }
    if (!$matchedCode) {
        $digitsOnly = preg_replace('/[\s-]+/', '', $epRawPhone);
        if (preg_match('/^62\d{7,}$/', (string) $digitsOnly)) {
            $epPhoneCode = '+62';
            $epPhoneLocal = trim(preg_replace('/^62/', '', $epRawPhone));
        } elseif (strpos($epRawPhone, '0') === 0) {
            $epPhoneCode = '+62';
            $epPhoneLocal = trim(substr($epRawPhone, 1));
        }
    }
}

$epInitials = '';
foreach (array_slice(explode(' ', $epFullname !== '' ? $epFullname : 'S'), 0, 2) as $part) {
    if ($part !== '') {
        $epInitials .= strtoupper(substr($part, 0, 1));
    }
}
if ($epInitials === '') {
    $epInitials = 'S';
}

$epDepartments = isset($orgDepartments) && is_array($orgDepartments) ? $orgDepartments : [];
$epPositions = isset($orgPositions) && is_array($orgPositions) ? $orgPositions : [];
if (empty($epDepartments) && function_exists('db')) {
    static $cachedOrgDepartments = null;
    static $cachedOrgPositions = null;
    $orgCacheFile = sys_get_temp_dir() . '/dls_student_org_units_cache.json';
    if ($cachedOrgDepartments === null && is_file($orgCacheFile) && (time() - (int) @filemtime($orgCacheFile)) < 60) {
        $decodedOrg = json_decode((string) @file_get_contents($orgCacheFile), true);
        if (is_array($decodedOrg) && isset($decodedOrg['departments'], $decodedOrg['positions'])) {
            $cachedOrgDepartments = $decodedOrg['departments'];
            $cachedOrgPositions = $decodedOrg['positions'];
        }
    }
    if ($cachedOrgDepartments !== null && $cachedOrgPositions !== null) {
        $epDepartments = $cachedOrgDepartments;
        $epPositions = $cachedOrgPositions;
    } else {
        try {
            $epPdo = db();
            $epDepartments = $epPdo->query('SELECT department_id, name FROM departments WHERE is_active = 1 ORDER BY name ASC')->fetchAll() ?: [];
            $epPositions = $epPdo->query('SELECT p.position_id, p.department_id, d.name AS department_name, p.name
                FROM positions p
                LEFT JOIN departments d ON d.department_id = p.department_id
                WHERE p.is_active = 1 AND (p.department_id IS NULL OR d.is_active = 1)
                ORDER BY p.name ASC')->fetchAll() ?: [];
            $cachedOrgDepartments = $epDepartments;
            $cachedOrgPositions = $epPositions;
            @file_put_contents($orgCacheFile, json_encode(['departments' => $epDepartments, 'positions' => $epPositions]), LOCK_EX);
        } catch (Throwable $e) {
            $epDepartments = [];
            $epPositions = [];
        }
    }
}
$epDeptNames = array_column($epDepartments, 'name');
$epPosNames = array_column($epPositions, 'name');
$epAssetPrefix = isset($base_path) ? (string) $base_path : '';
?>

<link rel="stylesheet" href="<?= htmlspecialchars($epAssetPrefix . 'assets/css/DX_LMS_M_Edit_Profile_Modal.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/DX_LMS_M_Edit_Profile_Modal.css'), ENT_QUOTES, 'UTF-8') ?>">

<div id="dlsEditProfileModal"
     role="dialog"
     aria-modal="true"
     aria-label="Edit Profil Akun"
     data-open="false">
    <div class="dls-ep-card">
        <!-- Top Tab Navigation Bar + Close Button -->
        <div class="dls-ep-header">
            <div class="dls-ep-tabs">
                <button type="button" data-dls-action-ignore="true" data-ep-tab="profile" data-active="true" class="dls-ep-tab">Profil</button>
                <button type="button" data-dls-action-ignore="true" data-ep-tab="work" data-active="false" class="dls-ep-tab">Pekerjaan</button>
            </div>
            <button type="button" data-dls-action-ignore="true" id="dlsEpCloseBtn" aria-label="Tutup modal" class="dls-ep-close">
                <span class="material-symbols-outlined" style="font-size:18px;">close</span>
            </button>
        </div>

        <!-- Modal Form Body -->
        <form id="dlsEditProfileForm" data-no-persist="true" method="POST" action="?route=/student/profil/detail" enctype="multipart/form-data" class="dls-ep-body">
            <input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>">
            <input type="hidden" name="fullname" id="dlsEpFullnameHidden" value="<?= e($epFullname) ?>">
            <input type="hidden" name="phone_number" id="dlsEpPhoneHidden" value="<?= e($epRawPhone) ?>">

            <div id="dlsEpErrorBox" class="dls-ep-error dls-ep-hidden"></div>

            <!-- PANEL 1: PROFIL -->
            <div data-ep-panel="profile">
                <h2 class="dls-ep-heading">Profil</h2>

                <!-- Centered Circular Avatar with Dashed Ring & Floating Pencil Orb -->
                <div class="dls-ep-avatar-wrap">
                    <div class="dls-ep-avatar-ring">
                        <div class="dls-ep-avatar-circle">
                            <img id="dlsEpAvatarImg"
                                 src="<?= e($epPhoto) ?>"
                                 alt="<?= e($epFullname) ?>"
                                 class="<?= $epPhoto === '' ? 'dls-ep-hidden' : '' ?>"
                                 onerror="this.classList.add('dls-ep-hidden');document.getElementById('dlsEpAvatarFallback').classList.remove('dls-ep-hidden');">
                            <span id="dlsEpAvatarFallback"
                                  class="dls-ep-avatar-initials <?= $epPhoto !== '' ? 'dls-ep-hidden' : '' ?>">
                                <?= e($epInitials) ?>
                            </span>
                        </div>
                        <label title="Ubah foto profil" class="dls-ep-pencil-orb">
                            <span class="material-symbols-outlined" style="font-size:15px;">edit</span>
                            <input id="dlsEpAvatarInput" type="file" name="avatar" accept="image/jpeg,image/png,image/gif,image/webp" class="sr-only">
                        </label>
                    </div>
                </div>

                <!-- Vertical Label-on-Top Form Rows -->
                <div class="dls-ep-stack">
                    <div class="dls-ep-grid-2">
                        <div>
                            <label for="dlsEpFirstName" class="dls-ep-label">Nama Depan</label>
                            <input id="dlsEpFirstName" type="text" required maxlength="75" value="<?= e($epFirstName) ?>" placeholder="Nama depan" class="dls-ep-input">
                        </div>
                        <div>
                            <label for="dlsEpLastName" class="dls-ep-label">Nama Belakang</label>
                            <input id="dlsEpLastName" type="text" maxlength="75" value="<?= e($epLastName) ?>" placeholder="Nama belakang" class="dls-ep-input">
                        </div>
                    </div>

                    <div>
                        <label for="dlsEpEmail" class="dls-ep-label">Email</label>
                        <input id="dlsEpEmail" type="email" name="email" required maxlength="254" value="<?= e($epEmail) ?>" placeholder="nama@denso.co.id" class="dls-ep-input">
                    </div>

                    <!-- Segmented Phone Input (+62 v | number) -->
                    <div>
                        <label for="dlsEpPhoneLocal" class="dls-ep-label">Nomor Telepon</label>
                        <div class="dls-ep-phone-box">
                            <div class="dls-ep-phone-prefix">
                                <select id="dlsEpPhoneCode" aria-label="Kode negara" class="dls-ep-phone-code">
                                    <?php foreach ($epCodes as $code) : ?>
                                    <option value="<?= e($code) ?>" <?= $epPhoneCode === $code ? 'selected' : '' ?>><?= e($code) ?></option>
                                    <?php endforeach; ?>
                                </select>
                                <span class="material-symbols-outlined" style="position:absolute;right:6px;pointer-events:none;font-size:16px;color:#8C939F;">expand_more</span>
                            </div>
                            <input id="dlsEpPhoneLocal" type="tel" maxlength="24" value="<?= e($epPhoneLocal) ?>" placeholder="812-3456-7890" class="dls-ep-phone-input">
                        </div>
                    </div>

                    <!-- Status Row -->
                    <div>
                        <span class="dls-ep-label">Status</span>
                        <div class="dls-ep-status-row">
                            <span style="display:inline-flex;align-items:center;font-weight:600;color:#15803d;">Aktif</span>
                            <span style="font-size:12px;color:#8C939F;"><?= e($epRole) ?> · NPK <?= e($epNpk) ?></span>
                        </div>
                    </div>
                </div>
            </div>

            <!-- PANEL 2: PEKERJAAN -->
            <div data-ep-panel="work" class="dls-ep-hidden">
                <h2 class="dls-ep-heading" style="margin-bottom:20px;">Pekerjaan</h2>
                <div class="dls-ep-stack">
                    <div class="dls-ep-grid-2">
                        <div>
                            <label for="dlsEpNpkInput" class="dls-ep-label">NPK Karyawan</label>
                            <input id="dlsEpNpkInput" type="text" value="<?= e($epNpk) ?>" disabled class="dls-ep-input dls-ep-readonly" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">
                        </div>
                        <div>
                            <label for="dlsEpRoleInput" class="dls-ep-label">Peran Akun</label>
                            <input id="dlsEpRoleInput" type="text" value="<?= e($epRole) ?>" disabled class="dls-ep-input dls-ep-readonly">
                        </div>
                    </div>

                    <div>
                        <label for="dlsEpDepartment" class="dls-ep-label">Departemen</label>
                        <div class="dls-ep-select-wrap">
                            <select id="dlsEpDepartment" name="department" required class="dls-ep-select">
                                <option value="">— Pilih Departemen —</option>
                                <?php if ($epDept !== '' && !in_array($epDept, $epDeptNames, true)) : ?>
                                <option value="<?= e($epDept) ?>" selected><?= e($epDept) ?></option>
                                <?php endif; ?>
                                <?php foreach ($epDepartments as $deptRow) : ?>
                                <option value="<?= e((string) $deptRow['name']) ?>" <?= $epDept === (string) $deptRow['name'] ? 'selected' : '' ?>>
                                    <?= e((string) $deptRow['name']) ?>
                                </option>
                                <?php endforeach; ?>
                            </select>
                            <span class="material-symbols-outlined dls-ep-chevron">expand_more</span>
                        </div>
                    </div>

                    <div>
                        <label for="dlsEpPosition" class="dls-ep-label">Jabatan / Posisi</label>
                        <div class="dls-ep-select-wrap">
                            <select id="dlsEpPosition" name="position" required class="dls-ep-select">
                                <option value="">— Pilih Jabatan / Posisi —</option>
                                <?php if ($epPos !== '' && !in_array($epPos, $epPosNames, true)) : ?>
                                <option value="<?= e($epPos) ?>" selected><?= e($epPos) ?></option>
                                <?php endif; ?>
                                <?php foreach ($epPositions as $posRow) : ?>
                                <option value="<?= e((string) $posRow['name']) ?>"
                                        data-dept="<?= e((string) ($posRow['department_name'] ?? '')) ?>"
                                        <?= $epPos === (string) $posRow['name'] ? 'selected' : '' ?>>
                                    <?= e((string) $posRow['name']) ?>
                                </option>
                                <?php endforeach; ?>
                            </select>
                            <span class="material-symbols-outlined dls-ep-chevron">expand_more</span>
                        </div>
                    </div>
                    <div class="dls-ep-field">
                        <label for="dlsEpBirthPlace" class="dls-ep-label">Tempat Lahir</label>
                        <input type="text" id="dlsEpBirthPlace" name="birth_place" maxlength="120" value="<?= e((string) ($epProfile['birth_place'] ?? '')) ?>" placeholder="Contoh: Bekasi" class="dls-ep-input">
                    </div>
                    <div class="dls-ep-field">
                        <label for="dlsEpBirthDate" class="dls-ep-label">Tanggal Lahir</label>
                        <input type="date" id="dlsEpBirthDate" name="birth_date" value="<?= e(!empty($epProfile['birth_date']) ? substr((string) $epProfile['birth_date'], 0, 10) : '') ?>" class="dls-ep-input">
                    </div>
                    <div class="dls-ep-field">
                        <label for="dlsEpPlant" class="dls-ep-label">Penempatan Plant</label>
                        <div class="dls-ep-select-wrap">
                            <select id="dlsEpPlant" name="plant" class="dls-ep-select">
                                <option value="">— Pilih Plant —</option>
                                <?php foreach (['Bekasi', 'Fajar', 'Sunter'] as $plOpt) : ?>
                                <option value="<?= e($plOpt) ?>" <?= ((string) ($epProfile['plant'] ?? '')) === $plOpt ? 'selected' : '' ?>><?= e($plOpt) ?></option>
                                <?php endforeach; ?>
                            </select>
                            <span class="material-symbols-outlined dls-ep-chevron">expand_more</span>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Bottom Action Row -->
            <div class="dls-ep-footer">
                <button type="button" data-dls-action-ignore="true" id="dlsEpCancelBtn" class="dls-ep-btn-cancel">
                    Batal
                </button>
                <button type="submit" data-dls-action-ignore="true" id="dlsEpSubmitBtn" class="dls-ep-btn-save">
                    <span id="dlsEpSubmitText">Simpan Perubahan</span>
                </button>
            </div>
        </form>
    </div>
</div>

<script src="<?= htmlspecialchars($epAssetPrefix . 'assets/js/DX_LMS_M_Edit_Profile_Modal.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/DX_LMS_M_Edit_Profile_Modal.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
