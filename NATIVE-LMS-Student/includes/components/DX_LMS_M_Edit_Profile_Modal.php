<?php
/**
 * Modal Popup Edit Profil Siswa (Desain Minimalis Modern).
 * Menggunakan CSS terisolasi (self-contained) agar tampil presisi di mode terang & gelap
 * tanpa bergantung pada rebuild DX_LMS_M_Tailwind_Output.css.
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
    try {
        $epPdo = db();
        $epDepartments = $epPdo->query("SELECT department_id, name FROM departments WHERE is_active = 1 ORDER BY name ASC")->fetchAll() ?: [];
        $epPositions = $epPdo->query("SELECT p.position_id, p.department_id, d.name AS department_name, p.name
            FROM positions p
            LEFT JOIN departments d ON d.department_id = p.department_id
            WHERE p.is_active = 1 AND (p.department_id IS NULL OR d.is_active = 1)
            ORDER BY p.name ASC")->fetchAll() ?: [];
    } catch (Throwable $e) {
        // Fallback aman jika tabel org units tidak tersedia
    }
}
$epDeptNames = array_column($epDepartments, 'name');
$epPosNames = array_column($epPositions, 'name');
?>

<style>
    #dlsEditProfileModal {
        position: fixed;
        inset: 0;
        z-index: 10100;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 16px;
        background: rgba(15, 23, 42, 0.35);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
        font-family: 'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif;
    }
    #dlsEditProfileModal[data-open="true"] {
        display: flex;
        animation: dls-ep-fade 150ms ease-out both;
    }
    #dlsEditProfileModal[data-open="true"] .dls-ep-card {
        animation: dls-ep-enter 170ms cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    @keyframes dls-ep-fade {
        from { opacity: 0; }
        to { opacity: 1; }
    }
    @keyframes dls-ep-enter {
        from { opacity: 0; transform: translateY(8px) scale(0.985); }
        to { opacity: 1; transform: translateY(0) scale(1); }
    }
    #dlsEditProfileModal .dls-ep-card {
        position: relative;
        display: flex;
        flex-direction: column;
        width: 100%;
        max-width: 460px;
        max-height: 92dvh;
        overflow: hidden;
        border-radius: 12px;
        background: #FFFFFF;
        color: #22262A;
        box-shadow: 0 24px 60px -12px rgba(15, 23, 42, 0.22), 0 4px 20px rgba(15, 23, 42, 0.08);
        border: 1px solid rgba(230, 232, 236, 0.85);
    }
    #dlsEditProfileModal .dls-ep-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 0 28px;
        border-bottom: 1px solid #EBECEF;
        background: #FFFFFF;
    }
    #dlsEditProfileModal .dls-ep-tabs {
        display: flex;
        align-items: center;
        gap: 24px;
        overflow-x: auto;
        overflow-y: hidden;
        scrollbar-width: none;
    }
    #dlsEditProfileModal .dls-ep-tabs::-webkit-scrollbar {
        display: none;
    }
    #dlsEditProfileModal .dls-ep-tab {
        position: relative;
        flex-shrink: 0;
        padding: 15px 0;
        border: 0;
        background: transparent;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: #33373D;
        cursor: pointer;
        transition: color 0.15s ease;
    }
    #dlsEditProfileModal .dls-ep-tab:hover {
        color: #d71920;
    }
    #dlsEditProfileModal .dls-ep-tab[data-active="true"] {
        color: #d71920;
    }
    #dlsEditProfileModal .dls-ep-tab[data-active="true"]::after {
        content: "";
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 2px;
        background: #d71920;
    }
    #dlsEditProfileModal .dls-ep-close {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        margin-right: -6px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: #6B7280;
        cursor: pointer;
        transition: background 0.15s ease, color 0.15s ease;
    }
    #dlsEditProfileModal .dls-ep-close:hover {
        background: #F1F5F9;
        color: #111827;
    }
    #dlsEditProfileModal .dls-ep-body {
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        overflow-y: auto;
        padding: 20px 28px 24px;
    }
    #dlsEditProfileModal .dls-ep-heading {
        margin: 0;
        font-size: 21px;
        font-weight: 600;
        letter-spacing: -0.015em;
        color: #22262A;
    }
    #dlsEditProfileModal .dls-ep-avatar-wrap {
        display: flex;
        flex-direction: column;
        align-items: center;
        margin: 20px 0;
    }
    #dlsEditProfileModal .dls-ep-avatar-ring {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 6px;
        border-radius: 9999px;
        border: 1px dashed #C8CDD5;
    }
    #dlsEditProfileModal .dls-ep-avatar-circle {
        width: 104px;
        height: 104px;
        border-radius: 9999px;
        overflow: hidden;
        background: #FFF1F2;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    #dlsEditProfileModal .dls-ep-avatar-circle img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
    }
    #dlsEditProfileModal .dls-ep-avatar-circle img.dls-ep-hidden,
    #dlsEditProfileModal .dls-ep-hidden {
        display: none !important;
    }
    #dlsEditProfileModal .dls-ep-avatar-initials {
        font-size: 30px;
        font-weight: 600;
        color: #d71920;
        line-height: 1;
    }
    #dlsEditProfileModal .dls-ep-pencil-orb {
        position: absolute;
        top: 4px;
        right: 2px;
        z-index: 2;
        width: 32px;
        height: 32px;
        border-radius: 9999px;
        border: 1px solid #E6E8EC;
        background: #FFFFFF;
        color: #4B5563;
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.12);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: border-color 0.15s ease, color 0.15s ease;
    }
    #dlsEditProfileModal .dls-ep-pencil-orb:hover {
        border-color: rgba(215, 25, 32, 0.45);
        color: #d71920;
    }
    #dlsEditProfileModal .dls-ep-stack {
        display: flex;
        flex-direction: column;
        gap: 14px;
    }
    #dlsEditProfileModal .dls-ep-grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px;
    }
    @media (max-width: 520px) {
        #dlsEditProfileModal .dls-ep-header { padding: 0 20px; }
        #dlsEditProfileModal .dls-ep-body { padding: 18px 20px 22px; }
        #dlsEditProfileModal .dls-ep-grid-2 { grid-template-columns: 1fr; }
    }
    #dlsEditProfileModal .dls-ep-label {
        display: block;
        margin-bottom: 6px;
        font-size: 12px;
        font-weight: 500;
        color: #8C939F;
    }
    #dlsEditProfileModal .dls-ep-input,
    #dlsEditProfileModal .dls-ep-select {
        width: 100%;
        height: 42px;
        border-radius: 7px;
        border: 1px solid #E6E8EC;
        background: #FFFFFF;
        padding: 0 14px;
        font-size: 13.5px;
        font-weight: 500;
        color: #2B2F36;
        outline: none;
        box-sizing: border-box;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    #dlsEditProfileModal .dls-ep-select {
        appearance: none;
        -webkit-appearance: none;
        -moz-appearance: none;
        padding-right: 36px;
        cursor: pointer;
    }
    #dlsEditProfileModal .dls-ep-input::placeholder {
        font-weight: 400;
        color: #A0A7B4;
    }
    #dlsEditProfileModal .dls-ep-input:focus,
    #dlsEditProfileModal .dls-ep-select:focus {
        border-color: #d71920;
        box-shadow: 0 0 0 3px rgba(215, 25, 32, 0.10);
    }
    #dlsEditProfileModal .dls-ep-readonly {
        background: #F8F9FB;
        color: #6B7280;
        cursor: not-allowed;
    }
    #dlsEditProfileModal .dls-ep-select-wrap {
        position: relative;
    }
    #dlsEditProfileModal .dls-ep-chevron {
        position: absolute;
        right: 11px;
        top: 50%;
        transform: translateY(-50%);
        pointer-events: none;
        color: #8C939F;
        font-size: 18px;
    }
    #dlsEditProfileModal .dls-ep-phone-box {
        display: flex;
        align-items: center;
        width: 100%;
        height: 42px;
        border-radius: 7px;
        border: 1px solid #E6E8EC;
        background: #FFFFFF;
        overflow: hidden;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    #dlsEditProfileModal .dls-ep-phone-box:focus-within {
        border-color: #d71920;
        box-shadow: 0 0 0 3px rgba(215, 25, 32, 0.10);
    }
    #dlsEditProfileModal .dls-ep-phone-prefix {
        position: relative;
        display: flex;
        align-items: center;
        height: 100%;
        flex-shrink: 0;
        border-right: 1px solid #E6E8EC;
    }
    #dlsEditProfileModal .dls-ep-phone-code {
        height: 100%;
        border: 0;
        background: transparent;
        padding: 0 26px 0 12px;
        font-size: 13px;
        font-weight: 500;
        color: #2B2F36;
        outline: none;
        cursor: pointer;
        appearance: none;
        -webkit-appearance: none;
        -moz-appearance: none;
    }
    #dlsEditProfileModal .dls-ep-phone-input {
        flex: 1 1 auto;
        min-width: 0;
        height: 100%;
        border: 0;
        background: transparent;
        padding: 0 14px;
        font-size: 13.5px;
        font-weight: 500;
        color: #2B2F36;
        outline: none;
    }
    #dlsEditProfileModal .dls-ep-status-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 42px;
        border-radius: 7px;
        border: 1px solid #E6E8EC;
        background: #FFFFFF;
        padding: 0 14px;
        font-size: 13.5px;
        font-weight: 500;
        color: #2B2F36;
    }
    #dlsEditProfileModal .dls-ep-status-dot {
        display: inline-block;
        width: 8px;
        height: 8px;
        border-radius: 9999px;
        background: #10B981;
        margin-right: 8px;
    }
    #dlsEditProfileModal .dls-ep-card-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        border-radius: 8px;
        border: 1px solid #E6E8EC;
        background: #FFFFFF;
        padding: 14px 16px;
    }
    #dlsEditProfileModal .dls-ep-switch {
        position: relative;
        display: inline-flex;
        align-items: center;
        width: 44px;
        height: 24px;
        padding: 2px;
        border: 0;
        border-radius: 9999px;
        background: #CBD5E1;
        cursor: pointer;
        transition: background 0.18s ease;
        flex-shrink: 0;
    }
    #dlsEditProfileModal .dls-ep-switch[aria-checked="true"] {
        background: #059669;
    }
    #dlsEditProfileModal .dls-ep-switch-knob {
        display: block;
        width: 20px;
        height: 20px;
        border-radius: 9999px;
        background: #FFFFFF;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
        transform: translateX(0);
        transition: transform 0.18s ease;
    }
    #dlsEditProfileModal .dls-ep-switch[aria-checked="true"] .dls-ep-switch-knob {
        transform: translateX(20px);
    }
    #dlsEditProfileModal .dls-ep-link-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        border-radius: 8px;
        border: 1px solid #E6E8EC;
        background: #FAFBFD;
        padding: 12px 16px;
        font-size: 13px;
        font-weight: 500;
        color: #2B2F36;
        text-decoration: none;
        transition: border-color 0.15s ease, color 0.15s ease;
    }
    #dlsEditProfileModal .dls-ep-link-row:hover {
        border-color: rgba(215, 25, 32, 0.45);
        color: #d71920;
    }
    #dlsEditProfileModal .dls-ep-error {
        margin-bottom: 14px;
        border-radius: 8px;
        border: 1px solid #FECACA;
        background: #FEF2F2;
        padding: 10px 14px;
        font-size: 12px;
        font-weight: 500;
        color: #B91C1C;
    }
    #dlsEditProfileModal .dls-ep-footer {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 10px;
        margin-top: 24px;
    }
    #dlsEditProfileModal .dls-ep-btn-cancel {
        height: 40px;
        padding: 0 14px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        font-size: 13px;
        font-weight: 500;
        color: #6B7280;
        cursor: pointer;
        transition: background 0.15s ease, color 0.15s ease;
    }
    #dlsEditProfileModal .dls-ep-btn-cancel:hover {
        background: #F1F5F9;
        color: #22262A;
    }
    #dlsEditProfileModal .dls-ep-btn-save {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 40px;
        padding: 0 20px;
        border: 0;
        border-radius: 6px;
        background: #d71920;
        font-size: 13px;
        font-weight: 600;
        color: #FFFFFF;
        box-shadow: 0 2px 8px rgba(215, 25, 32, 0.24);
        cursor: pointer;
        transition: background 0.15s ease, opacity 0.15s ease;
    }
    #dlsEditProfileModal .dls-ep-btn-save:hover {
        background: #b9141b;
    }
    #dlsEditProfileModal .dls-ep-btn-save:disabled {
        opacity: 0.55;
        cursor: not-allowed;
    }

    /* Dark Mode Overrides */
    html.dark #dlsEditProfileModal .dls-ep-card,
    html.dark #dlsEditProfileModal .dls-ep-header {
        background: #0F172A;
        color: #F1F5F9;
        border-color: #1E293B;
    }
    html.dark #dlsEditProfileModal .dls-ep-heading { color: #F8FAFC; }
    html.dark #dlsEditProfileModal .dls-ep-tab { color: #94A3B8; }
    html.dark #dlsEditProfileModal .dls-ep-tab[data-active="true"] { color: #F87171; }
    html.dark #dlsEditProfileModal .dls-ep-tab[data-active="true"]::after { background: #EF4444; }
    html.dark #dlsEditProfileModal .dls-ep-close { color: #94A3B8; }
    html.dark #dlsEditProfileModal .dls-ep-close:hover { background: #1E293B; color: #FFFFFF; }
    html.dark #dlsEditProfileModal .dls-ep-avatar-ring { border-color: #475569; }
    html.dark #dlsEditProfileModal .dls-ep-avatar-circle { background: rgba(127, 29, 29, 0.35); }
    html.dark #dlsEditProfileModal .dls-ep-avatar-initials { color: #FCA5A5; }
    html.dark #dlsEditProfileModal .dls-ep-pencil-orb { background: #1E293B; border-color: #475569; color: #E2E8F0; }
    html.dark #dlsEditProfileModal .dls-ep-label { color: #94A3B8; }
    html.dark #dlsEditProfileModal .dls-ep-input,
    html.dark #dlsEditProfileModal .dls-ep-select,
    html.dark #dlsEditProfileModal .dls-ep-phone-box,
    html.dark #dlsEditProfileModal .dls-ep-status-row,
    html.dark #dlsEditProfileModal .dls-ep-card-row {
        background: #0F172A;
        border-color: #334155;
        color: #F1F5F9;
    }
    html.dark #dlsEditProfileModal .dls-ep-phone-prefix { border-right-color: #334155; }
    html.dark #dlsEditProfileModal .dls-ep-phone-code,
    html.dark #dlsEditProfileModal .dls-ep-phone-input { color: #F1F5F9; }
    html.dark #dlsEditProfileModal .dls-ep-readonly { background: #1E293B; color: #94A3B8; }
    html.dark #dlsEditProfileModal .dls-ep-link-row { background: #1E293B; border-color: #334155; color: #E2E8F0; }
    html.dark #dlsEditProfileModal .dls-ep-btn-cancel { color: #94A3B8; }
    html.dark #dlsEditProfileModal .dls-ep-btn-cancel:hover { background: #1E293B; color: #FFFFFF; }
</style>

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
                <button type="button" data-dls-action-ignore="true" data-ep-tab="display" data-active="false" class="dls-ep-tab">Tampilan</button>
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
                                    <?php foreach ($epCodes as $code): ?>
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
                        <label class="dls-ep-label">Status</label>
                        <div class="dls-ep-status-row">
                            <span style="display:inline-flex;align-items:center;">
                                <span class="dls-ep-status-dot"></span>
                                <span>Aktif</span>
                            </span>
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
                            <label class="dls-ep-label">NPK Karyawan</label>
                            <input type="text" value="<?= e($epNpk) ?>" disabled class="dls-ep-input dls-ep-readonly" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">
                        </div>
                        <div>
                            <label class="dls-ep-label">Peran Akun</label>
                            <input type="text" value="<?= e($epRole) ?>" disabled class="dls-ep-input dls-ep-readonly">
                        </div>
                    </div>

                    <div>
                        <label for="dlsEpDepartment" class="dls-ep-label">Departemen</label>
                        <div class="dls-ep-select-wrap">
                            <select id="dlsEpDepartment" name="department" required class="dls-ep-select">
                                <option value="">— Pilih Departemen —</option>
                                <?php if ($epDept !== '' && !in_array($epDept, $epDeptNames, true)): ?>
                                <option value="<?= e($epDept) ?>" selected><?= e($epDept) ?></option>
                                <?php endif; ?>
                                <?php foreach ($epDepartments as $deptRow): ?>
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
                                <?php if ($epPos !== '' && !in_array($epPos, $epPosNames, true)): ?>
                                <option value="<?= e($epPos) ?>" selected><?= e($epPos) ?></option>
                                <?php endif; ?>
                                <?php foreach ($epPositions as $posRow): ?>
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
                        <input type="text" id="dlsEpBirthPlace" name="birth_place" maxlength="120" value="<?= e((string) ($epUser['birth_place'] ?? '')) ?>" placeholder="Contoh: Bekasi" class="dls-ep-input">
                    </div>
                    <div class="dls-ep-field">
                        <label for="dlsEpBirthDate" class="dls-ep-label">Tanggal Lahir</label>
                        <input type="date" id="dlsEpBirthDate" name="birth_date" value="<?= e(!empty($epUser['birth_date']) ? substr((string) $epUser['birth_date'], 0, 10) : '') ?>" class="dls-ep-input">
                    </div>
                    <div class="dls-ep-field">
                        <label for="dlsEpPlant" class="dls-ep-label">Penempatan Plant</label>
                        <div class="dls-ep-select-wrap">
                            <select id="dlsEpPlant" name="plant" class="dls-ep-select">
                                <option value="">— Pilih Plant —</option>
                                <?php foreach (['Bekasi', 'Fajar', 'Sunter'] as $plOpt): ?>
                                <option value="<?= e($plOpt) ?>" <?= ((string) ($epUser['plant'] ?? '')) === $plOpt ? 'selected' : '' ?>><?= e($plOpt) ?></option>
                                <?php endforeach; ?>
                            </select>
                            <span class="material-symbols-outlined dls-ep-chevron">expand_more</span>
                        </div>
                    </div>
                </div>
            </div>

            <!-- PANEL 3: TAMPILAN -->
            <div data-ep-panel="display" class="dls-ep-hidden">
                <h2 class="dls-ep-heading" style="margin-bottom:20px;">Tampilan</h2>
                <div class="dls-ep-stack">
                    <div class="dls-ep-card-row">
                        <div style="display:flex;align-items:center;gap:12px;">
                            <span style="display:grid;place-items:center;width:36px;height:36px;border-radius:9999px;background:#F5F6F8;color:#d71920;flex-shrink:0;" id="dlsEpThemeIconWrap">
                                <span id="dlsEpThemeIcon" class="material-symbols-outlined" style="font-size:18px;">light_mode</span>
                            </span>
                            <div>
                                <p style="margin:0;font-size:13.5px;font-weight:600;">Mode Gelap</p>
                                <p id="dlsEpThemeDesc" style="margin:2px 0 0;font-size:12px;color:#8C939F;">Mode terang aktif (Default)</p>
                            </div>
                        </div>
                        <button type="button" data-dls-action-ignore="true" id="dlsEpThemeToggle" role="switch" aria-checked="false" aria-label="Ganti mode gelap" class="dls-ep-switch">
                            <span class="dls-ep-switch-knob"></span>
                        </button>
                    </div>

                    <a href="?route=/student/profil/detail" class="dls-ep-link-row">
                        <span>Buka Halaman Detail Profil Lengkap</span>
                        <span class="material-symbols-outlined" style="font-size:18px;">arrow_forward</span>
                    </a>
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

<script>
(function () {
    var modal = document.getElementById('dlsEditProfileModal');
    if (!modal || modal.dataset.bound === '1') return;
    modal.dataset.bound = '1';

    var form = document.getElementById('dlsEditProfileForm');
    var errorBox = document.getElementById('dlsEpErrorBox');
    var submitBtn = document.getElementById('dlsEpSubmitBtn');
    var submitText = document.getElementById('dlsEpSubmitText');
    var tabs = modal.querySelectorAll('[data-ep-tab]');
    var panels = modal.querySelectorAll('[data-ep-panel]');
    var avatarInput = document.getElementById('dlsEpAvatarInput');
    var avatarImg = document.getElementById('dlsEpAvatarImg');
    var avatarFallback = document.getElementById('dlsEpAvatarFallback');
    var deptSel = document.getElementById('dlsEpDepartment');
    var posSel = document.getElementById('dlsEpPosition');

    function setTab(tabId) {
        tabs.forEach(function (t) {
            t.setAttribute('data-active', t.getAttribute('data-ep-tab') === tabId ? 'true' : 'false');
        });
        panels.forEach(function (p) {
            p.classList.toggle('dls-ep-hidden', p.getAttribute('data-ep-panel') !== tabId);
        });
    }

    function syncThemeUi() {
        var isDark = document.documentElement.classList.contains('dark');
        var toggle = document.getElementById('dlsEpThemeToggle');
        var icon = document.getElementById('dlsEpThemeIcon');
        var iconWrap = document.getElementById('dlsEpThemeIconWrap');
        var desc = document.getElementById('dlsEpThemeDesc');
        if (toggle) {
            toggle.setAttribute('aria-checked', isDark ? 'true' : 'false');
        }
        if (icon) icon.textContent = isDark ? 'dark_mode' : 'light_mode';
        if (iconWrap) {
            iconWrap.style.background = isDark ? '#1E293B' : '#F5F6F8';
            iconWrap.style.color = isDark ? '#FBBF24' : '#d71920';
        }
        if (desc) desc.textContent = isDark ? 'Tampilan gelap aktif untuk kenyamanan malam' : 'Mode terang aktif (Default)';
    }

    function filterPositions() {
        if (!deptSel || !posSel) return;
        var chosenDept = deptSel.value;
        var seen = {};
        Array.prototype.forEach.call(posSel.options, function (opt, idx) {
            if (idx === 0) return;
            var optDept = opt.getAttribute('data-dept') || '';
            var isSelected = opt.value === posSel.value;
            var allowed = !chosenDept || optDept === '' || optDept === chosenDept || isSelected;
            if (allowed && seen[opt.value]) allowed = false;
            if (allowed) seen[opt.value] = true;
            opt.hidden = !allowed;
            opt.disabled = !allowed;
        });
    }

    function openModal(initialTab) {
        setTab(initialTab || 'profile');
        syncThemeUi();
        filterPositions();
        if (errorBox) {
            errorBox.textContent = '';
            errorBox.classList.add('dls-ep-hidden');
        }
        modal.setAttribute('data-open', 'true');
        document.body.style.overflow = 'hidden';
    }

    function closeModal() {
        modal.setAttribute('data-open', 'false');
        document.body.style.overflow = '';
    }

    window.dlsOpenEditProfileModal = openModal;
    window.dlsCloseEditProfileModal = closeModal;

    tabs.forEach(function (t) {
        t.addEventListener('click', function () {
            setTab(t.getAttribute('data-ep-tab'));
        });
    });

    document.getElementById('dlsEpCloseBtn')?.addEventListener('click', closeModal);
    document.getElementById('dlsEpCancelBtn')?.addEventListener('click', closeModal);
    modal.addEventListener('click', function (e) {
        if (e.target === modal) closeModal();
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && modal.getAttribute('data-open') === 'true') closeModal();
    });

    if (deptSel) {
        deptSel.addEventListener('change', filterPositions);
        filterPositions();
    }

    document.getElementById('dlsEpThemeToggle')?.addEventListener('click', function () {
        if (typeof window.dlsToggleTheme === 'function') {
            window.dlsToggleTheme();
        } else {
            var nextDark = !document.documentElement.classList.contains('dark');
            document.documentElement.classList.toggle('dark', nextDark);
            document.documentElement.setAttribute('data-theme', nextDark ? 'dark' : 'light');
            try { localStorage.setItem('dls_theme', nextDark ? 'dark' : 'light'); } catch (e) {}
        }
        syncThemeUi();
    });

    if (avatarInput) {
        avatarInput.addEventListener('change', function () {
            var file = avatarInput.files && avatarInput.files[0];
            if (!file) return;
            var reader = new FileReader();
            reader.onload = function (ev) {
                if (avatarImg && ev.target && ev.target.result) {
                    avatarImg.src = ev.target.result;
                    avatarImg.classList.remove('dls-ep-hidden');
                    if (avatarFallback) avatarFallback.classList.add('dls-ep-hidden');
                }
            };
            reader.readAsDataURL(file);
        });
    }

    if (form) {
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var fn = (document.getElementById('dlsEpFirstName')?.value || '').trim();
            var ln = (document.getElementById('dlsEpLastName')?.value || '').trim();
            var email = (document.getElementById('dlsEpEmail')?.value || '').trim();
            var code = (document.getElementById('dlsEpPhoneCode')?.value || '+62').trim();
            var phoneLocal = (document.getElementById('dlsEpPhoneLocal')?.value || '').trim().replace(/^0+/, '');
            var dept = deptSel ? deptSel.value.trim() : '';
            var pos = posSel ? posSel.value.trim() : '';

            var fullname = [fn, ln].filter(Boolean).join(' ');
            var composedPhone = phoneLocal ? (code + ' ' + phoneLocal).slice(0, 30) : '';

            function showErr(msg, targetTab) {
                if (targetTab) setTab(targetTab);
                if (errorBox) {
                    errorBox.textContent = msg;
                    errorBox.classList.remove('dls-ep-hidden');
                }
            }

            if (!fullname || !email) {
                showErr('Nama depan dan alamat email wajib diisi.', 'profile');
                return;
            }
            if (!dept || !pos) {
                showErr('Pilih Departemen dan Jabatan / Posisi terlebih dahulu.', 'work');
                return;
            }

            if (errorBox) errorBox.classList.add('dls-ep-hidden');
            document.getElementById('dlsEpFullnameHidden').value = fullname;
            document.getElementById('dlsEpPhoneHidden').value = composedPhone;

            if (submitBtn) submitBtn.disabled = true;
            if (submitText) submitText.textContent = 'Menyimpan...';

            var fd = new FormData(form);
            fetch('?route=/student/profil/detail', {
                method: 'POST',
                headers: {
                    'X-Requested-With': 'XMLHttpRequest',
                    'Accept': 'application/json'
                },
                body: fd
            })
            .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
            .then(function (res) {
                if (!res.data || !res.data.ok) {
                    showErr((res.data && res.data.message) || 'Gagal menyimpan perubahan profil.');
                    return;
                }
                closeModal();
                if (typeof Swal !== 'undefined') {
                    Swal.fire({
                        icon: 'success',
                        title: 'Profil Diperbarui',
                        text: res.data.message || 'Perubahan profil Anda telah disimpan.',
                        timer: 1400,
                        showConfirmButton: false
                    }).then(function () { window.location.reload(); });
                } else {
                    window.location.reload();
                }
            })
            .catch(function () {
                showErr('Terjadi gangguan koneksi saat menyimpan profil. Coba kembali.');
            })
            .finally(function () {
                if (submitBtn) submitBtn.disabled = false;
                if (submitText) submitText.textContent = 'Simpan Perubahan';
            });
        });
    }
})();
</script>
