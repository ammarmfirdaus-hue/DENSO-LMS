<?php

/**
 * Modal Popup Edit Profil Siswa (Desain Minimalis Modern).
 * Menggunakan CSS terisolasi (self-contained) agar tampil presisi di mode terang & gelap.
 */

// Splits a stored phone number into [countryCode, localNumber].
function dlsParseEditProfilePhone(string $rawPhone, array $codes): array
{
    $parsed = ['+62', $rawPhone];
    if ($rawPhone === '') {
        return ['+62', ''];
    }
    foreach ($codes as $code) {
        if (strpos($rawPhone, $code) === 0) {
            return [$code, trim(substr($rawPhone, strlen($code)))];
        }
    }
    $digitsOnly = preg_replace('/[\s-]+/', '', $rawPhone);
    if (preg_match('/^62\d{7,}$/', (string) $digitsOnly)) {
        $parsed = ['+62', trim((string) preg_replace('/^62/', '', $rawPhone))];
    } elseif (strpos($rawPhone, '0') === 0) {
        $parsed = ['+62', trim(substr($rawPhone, 1))];
    }
    return $parsed;
}

// Reads cached org-unit lists from temp JSON or queries MySQL directly.
function dlsFetchOrgUnitsFromCacheOrDb(): ?array
{
    $cacheFile = sys_get_temp_dir() . '/dls_student_org_units_cache.json';
    if (is_file($cacheFile) && (time() - (int) @filemtime($cacheFile)) < 60) {
        $decoded = json_decode((string) @file_get_contents($cacheFile), true);
        if (is_array($decoded) && isset($decoded['departments'], $decoded['positions'])) {
            return [$decoded['departments'], $decoded['positions']];
        }
    }
    try {
        $pdo = db();
        $departments = $pdo->query('SELECT department_id, name FROM departments WHERE is_active = 1 ORDER BY name ASC')->fetchAll() ?: [];
        $positions = $pdo->query('SELECT p.position_id, p.department_id, d.name AS department_name, p.name
            FROM positions p
            LEFT JOIN departments d ON d.department_id = p.department_id
            WHERE p.is_active = 1 AND (p.department_id IS NULL OR d.is_active = 1)
            ORDER BY p.name ASC')->fetchAll() ?: [];
        @file_put_contents($cacheFile, json_encode(['departments' => $departments, 'positions' => $positions]), LOCK_EX);
        return [$departments, $positions];
    } catch (Throwable) {
        return null;
    }
}

// Loads active departments and positions from vars, temp cache, or DB.
function dlsLoadEditProfileOrgUnits(mixed $orgDepartments, mixed $orgPositions): array
{
    if (is_array($orgDepartments) && !empty($orgDepartments)) {
        return [$orgDepartments, is_array($orgPositions) ? $orgPositions : []];
    }
    static $cachedOrg = null;
    if ($cachedOrg === null && function_exists('db')) {
        $cachedOrg = dlsFetchOrgUnitsFromCacheOrDb();
    }
    return $cachedOrg ?? [[], []];
}

// Renders the "Profil" tab panel inside the Edit Profile modal.
function dlsRenderEditProfilePersonalPanel(array $ep): void
{
    ?>
            <div data-ep-panel="profile">
                <h2 class="dls-ep-heading">Profil</h2>

                <div class="dls-ep-avatar-wrap">
                    <div class="dls-ep-avatar-ring">
                        <div class="dls-ep-avatar-circle">
                            <img id="dlsEpAvatarImg"
                                 src="<?= e($ep['photo']) ?>"
                                 alt="<?= e($ep['fullname']) ?>"
                                 class="<?= $ep['photo'] === '' ? 'dls-ep-hidden' : '' ?>"
                                 data-img-fallback="class-target"
                                 data-fallback-class="dls-ep-hidden"
                                 data-fallback-target="dlsEpAvatarFallback">
                            <span id="dlsEpAvatarFallback"
                                  class="dls-ep-avatar-initials <?= $ep['photo'] !== '' ? 'dls-ep-hidden' : '' ?>">
                                <?= e($ep['initials']) ?>
                            </span>
                        </div>
                        <label title="Ubah foto profil" class="dls-ep-pencil-orb">
                            <span class="material-symbols-outlined" style="font-size:15px;">edit</span>
                            <input id="dlsEpAvatarInput" type="file" name="avatar" accept="image/jpeg,image/png,image/gif,image/webp" class="sr-only">
                        </label>
                    </div>
                    <p style="margin:8px 0 0;font-size:11px;color:#8c939f;text-align:center;">Rasio 1:1 (persegi) · JPG, PNG, GIF, atau WebP · Maks. 5 MB</p>
                </div>

                <div class="dls-ep-stack">
                    <div class="dls-ep-grid-2">
                        <div>
                            <label for="dlsEpFirstName" class="dls-ep-label">Nama Depan</label>
                            <input id="dlsEpFirstName" type="text" required maxlength="75" value="<?= e($ep['first_name']) ?>" placeholder="Nama depan" class="dls-ep-input">
                        </div>
                        <div>
                            <label for="dlsEpLastName" class="dls-ep-label">Nama Belakang</label>
                            <input id="dlsEpLastName" type="text" maxlength="75" value="<?= e($ep['last_name']) ?>" placeholder="Nama belakang" class="dls-ep-input">
                        </div>
                    </div>

                    <div>
                        <label for="dlsEpEmail" class="dls-ep-label">Email</label>
                        <input id="dlsEpEmail" type="email" name="email" required maxlength="254" value="<?= e($ep['email']) ?>" placeholder="nama@denso.co.id" class="dls-ep-input">
                    </div>

                    <div>
                        <label for="dlsEpPhoneLocal" class="dls-ep-label">Nomor Telepon</label>
                        <div class="dls-ep-phone-box">
                            <div class="dls-ep-phone-prefix">
                                <select id="dlsEpPhoneCode" aria-label="Kode negara" class="dls-ep-phone-code">
                                    <?php foreach ($ep['codes'] as $code) : ?>
                                    <option value="<?= e($code) ?>" <?= $ep['phone_code'] === $code ? 'selected' : '' ?>><?= e($code) ?></option>
                                    <?php endforeach; ?>
                                </select>
                                <span class="material-symbols-outlined" style="position:absolute;right:6px;pointer-events:none;font-size:16px;color:#8C939F;">expand_more</span>
                            </div>
                            <input id="dlsEpPhoneLocal" type="tel" maxlength="24" value="<?= e($ep['phone_local']) ?>" placeholder="812-3456-7890" class="dls-ep-phone-input">
                        </div>
                    </div>

                    <div>
                        <span class="dls-ep-label">Status</span>
                        <div class="dls-ep-status-row">
                            <span style="display:inline-flex;align-items:center;font-weight:600;color:#15803d;">Aktif</span>
                            <span style="font-size:12px;color:#8C939F;"><?= e($ep['role']) ?> · NPK <?= e($ep['npk']) ?></span>
                        </div>
                    </div>
                </div>
            </div>
    <?php
}

// Renders the "Pekerjaan" tab panel inside the Edit Profile modal.
function dlsRenderEditProfileWorkPanel(array $ep): void
{
    $epDept = $ep['dept'];
    $epPos = $ep['pos'];
    $epProfile = $ep['profile'];
    ?>
            <div data-ep-panel="work" class="dls-ep-hidden">
                <h2 class="dls-ep-heading" style="margin-bottom:20px;">Pekerjaan</h2>
                <div class="dls-ep-stack">
                    <div class="dls-ep-grid-2">
                        <div>
                            <label for="dlsEpNpkInput" class="dls-ep-label">NPK Karyawan</label>
                            <input id="dlsEpNpkInput" type="text" value="<?= e($ep['npk']) ?>" disabled class="dls-ep-input dls-ep-readonly" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">
                        </div>
                        <div>
                            <label for="dlsEpRoleInput" class="dls-ep-label">Peran Akun</label>
                            <input id="dlsEpRoleInput" type="text" value="<?= e($ep['role']) ?>" disabled class="dls-ep-input dls-ep-readonly">
                        </div>
                    </div>

                    <div>
                        <label for="dlsEpDepartment" class="dls-ep-label">Departemen</label>
                        <div class="dls-ep-select-wrap">
                            <select id="dlsEpDepartment" name="department" required class="dls-ep-select">
                                <option value="">— Pilih Departemen —</option>
                                <?php if ($epDept !== '' && !in_array($epDept, $ep['dept_names'], true)) : ?>
                                <option value="<?= e($epDept) ?>" selected><?= e($epDept) ?></option>
                                <?php endif; ?>
                                <?php foreach ($ep['departments'] as $deptRow) : ?>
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
                                <?php if ($epPos !== '' && !in_array($epPos, $ep['pos_names'], true)) : ?>
                                <option value="<?= e($epPos) ?>" selected><?= e($epPos) ?></option>
                                <?php endif; ?>
                                <?php foreach ($ep['positions'] as $posRow) : ?>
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
    <?php
}

// Renders the Edit Profile modal dialog once per request.
function dlsRenderComponentDxLmsMEditProfileModal(array $dlsVars = []): void
{
    if (!empty($GLOBALS['__dls_edit_profile_modal_rendered'])) {
        return;
    }
    $GLOBALS['__dls_edit_profile_modal_rendered'] = true;

    extract($dlsVars, EXTR_SKIP);
    $epProfile = class_exists('DxLmsMStudentData') ? DxLmsMStudentData::getEmployeeProfile() : [];
    if (isset($profile) && is_array($profile) && !empty($profile)) {
        $epProfile = $profile;
    }

    $sessionStudentName = (string) ($_SESSION['student_name'] ?? '');
    $epFallbackFullname = trim((string) ($epProfile['name'] ?? $sessionStudentName));
    $epFullname = trim((string) ($epProfile['fullname'] ?? $epFallbackFullname));
    $epSpacePos = strpos($epFullname, ' ');
    $epCodes = ['+62', '+65', '+81', '+60', '+1'];
    $epPhoneNumber = (string) ($epProfile['phone_number'] ?? '');
    $epRawPhone = trim((string) ($epProfile['phone'] ?? $epPhoneNumber));
    [$epPhoneCode, $epPhoneLocal] = dlsParseEditProfilePhone($epRawPhone, $epCodes);

    $epInitials = '';
    foreach (array_slice(explode(' ', $epFullname !== '' ? $epFullname : 'S'), 0, 2) as $part) {
        if ($part !== '') {
            $epInitials .= strtoupper(substr($part, 0, 1));
        }
    }

    [$epDepartments, $epPositions] = dlsLoadEditProfileOrgUnits($orgDepartments ?? null, $orgPositions ?? null);
    $epAssetPrefix = isset($base_path) ? (string) $base_path : '';
    $epCssHref = $epAssetPrefix . 'assets/css/components/DX_LMS_M_Edit_Profile_Modal.css?v=' . (int) @filemtime(APP_ROOT . '/public/assets/css/components/DX_LMS_M_Edit_Profile_Modal.css');
    $epJsHref = $epAssetPrefix . 'assets/js/components/DX_LMS_M_Edit_Profile_Modal.js?v=' . (int) @filemtime(APP_ROOT . '/public/assets/js/components/DX_LMS_M_Edit_Profile_Modal.js');

    $ep = [
        'profile' => $epProfile,
        'fullname' => $epFullname,
        'first_name' => $epSpacePos === false ? $epFullname : trim(substr($epFullname, 0, $epSpacePos)),
        'last_name' => $epSpacePos === false ? '' : trim(substr($epFullname, $epSpacePos + 1)),
        'email' => trim((string) ($epProfile['email'] ?? '')),
        'npk' => trim((string) ($epProfile['npk'] ?? ($_SESSION['user']['npk'] ?? '-'))),
        'role' => trim((string) ($epProfile['role'] ?? 'Student')),
        'photo' => trim((string) ($epProfile['photo_url'] ?? ($_SESSION['user']['photo_url'] ?? ''))),
        'dept' => trim((string) ($epProfile['department'] ?? '')),
        'pos' => trim((string) ($epProfile['position'] ?? '')),
        'codes' => $epCodes,
        'phone_code' => $epPhoneCode,
        'phone_local' => $epPhoneLocal,
        'initials' => $epInitials !== '' ? $epInitials : 'S',
        'departments' => $epDepartments,
        'positions' => $epPositions,
        'dept_names' => array_column($epDepartments, 'name'),
        'pos_names' => array_column($epPositions, 'name'),
    ];
    ?>
<link rel="stylesheet" href="<?= htmlspecialchars($epCssHref, ENT_QUOTES, 'UTF-8') ?>">

<dialog id="dlsEditProfileModal" aria-modal="true" aria-label="Edit Profil Akun" data-open="false">
    <div class="dls-ep-card">
        <div class="dls-ep-header">
            <div class="dls-ep-tabs">
                <button type="button" data-dls-action-ignore="true" data-ep-tab="profile" data-active="true" class="dls-ep-tab">Profil</button>
                <button type="button" data-dls-action-ignore="true" data-ep-tab="work" data-active="false" class="dls-ep-tab">Pekerjaan</button>
            </div>
            <button type="button" data-dls-action-ignore="true" id="dlsEpCloseBtn" aria-label="Tutup modal" class="dls-ep-close">
                <span class="material-symbols-outlined" style="font-size:18px;">close</span>
            </button>
        </div>

        <form id="dlsEditProfileForm" data-no-persist="true" method="POST" action="?route=/student/profil/detail" enctype="multipart/form-data" class="dls-ep-body">
            <input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>">
            <input type="hidden" name="fullname" id="dlsEpFullnameHidden" value="<?= e($epFullname) ?>">
            <input type="hidden" name="phone_number" id="dlsEpPhoneHidden" value="<?= e($epRawPhone) ?>">
            <div id="dlsEpErrorBox" class="dls-ep-error dls-ep-hidden"></div>
            <?php dlsRenderEditProfilePersonalPanel($ep); ?>
            <?php dlsRenderEditProfileWorkPanel($ep); ?>
            <div class="dls-ep-footer">
                <button type="button" data-dls-action-ignore="true" id="dlsEpCancelBtn" class="dls-ep-btn-cancel">Batal</button>
                <button type="submit" data-dls-action-ignore="true" id="dlsEpSubmitBtn" class="dls-ep-btn-save">
                    <span id="dlsEpSubmitText">Simpan Perubahan</span>
                </button>
            </div>
        </form>
    </div>
</dialog>

<script src="<?= htmlspecialchars($epJsHref, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php
}
