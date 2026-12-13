<?php
/**
 * Tampilan Detail Profil Karyawan - Employee Account Center
 *
 * Halaman lengkap yang menampilkan: informasi pribadi, informasi pekerjaan,
 * riwayat karir (timeline), learning summary, dan keamanan akun.
 * Field master (Nama, NPK, Jabatan, dll.) bersifat read-only.
 */
$active_tab = 'profil';
$p = $profile ?? [];
$ch = $careerHistory ?? [];
$gm = $golonganMap ?? [];
$ls = $learningStats ?? [];

/** Utilitas pembantu pelabelan tanggal, diamankan dari duplikasi deklarasi fungsi. */
if (!function_exists('formatDateId')) {
    function formatDateId($dateStr)
    {
        if (!$dateStr) {
            return 'Sekarang';
        }
        $months = [
            'Januari',
            'Februari',
            'Maret',
            'April',
            'Mei',
            'Juni',
            'Juli',
            'Agustus',
            'September',
            'Oktober',
            'November',
            'Desember',
        ];
        $ts = strtotime($dateStr);
        return date('d', $ts) . ' ' . $months[date('n', $ts) - 1] . ' ' . date('Y', $ts);
    }
}
if (!function_exists('formatMonthYear')) {
    function formatMonthYear($dateStr)
    {
        if (!$dateStr) {
            return 'Sekarang';
        }
        $months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        $ts = strtotime($dateStr);
        return $months[date('n', $ts) - 1] . ' ' . date('Y', $ts);
    }
}
?>
<!DOCTYPE html>
<html lang="id">

<head>
    <?php
    $page_title = 'Detail Profil - Learning Management System';
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php';
    ?>
    <style>
        .pb-safe {
            padding-bottom: env(safe-area-inset-bottom, 20px);
        }

        .pt-safe {
            padding-top: env(safe-area-inset-top, 44px);
        }

        .timeline-line {
            position: absolute;
            left: 19px;
            top: 40px;
            bottom: 0;
            width: 2px;
            background: linear-gradient(to bottom, var(--color-outline-variant, #e9bcb6) 0%, transparent 100%);
        }

        .read-only-field {
            position: relative;
        }

        .read-only-field::after {
            content: '';
            position: absolute;
            inset: 0;
            cursor: not-allowed;
        }
    </style>
</head>

<body class="dls-app-shell bg-background text-on-background min-h-screen flex flex-col font-body-md antialiased pt-safe">
    <!-- TopAppBar -->
    <?php
    $header_title = 'Detail Profil';
    $show_back = true;
    $back_url = '?route=/student/profil';
    $notif_count = isset($stats['unread_notifs']) ? $stats['unread_notifs'] : 0;
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php';
    ?>

    <!-- Main Content -->
    <main class="dls-main flex-1 px-container-margin py-5 flex flex-col gap-5 pb-32 mt-14 lg:ml-[240px] lg:w-[calc(100%-240px)]">

        <!-- Fluid full-width container across all screens -->
        <div class="w-full max-w-none flex flex-col gap-5">
            <?php if (($_GET['complete_profile'] ?? '') === '1'): ?>
            <div class="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-900">
                <strong>Lengkapi Profil Wajib:</strong> Data profil Anda (Nama, Email, Departemen, atau Jabatan) masih ada yang kosong. Silakan lengkapi di bawah ini sebelum melanjutkan.
            </div>
            <?php endif; ?>
            <?php if (!empty($profileError)): ?>
            <div class="rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-800">
                <?= e((string) $profileError) ?>
            </div>
            <?php endif; ?>
            <?php if (!empty($profileSaved)): ?>
            <div class="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
                Profil dan foto profil berhasil diperbarui.
            </div>
            <?php endif; ?>

            <!-- ===== SECTION 1: PROFILE HEADER & PHOTO UPLOAD ===== -->
            <section class="relative bg-surface-container-lowest rounded-2xl overflow-hidden shadow-[0_4px_24px_0_rgba(0,0,0,0.06)] border border-outline-variant/40">
                <div class="absolute inset-0 pointer-events-none">
                    <div class="absolute -right-20 -top-20 w-56 h-56 bg-primary/5 rounded-full blur-3xl"></div>
                    <div class="absolute -left-12 -bottom-12 w-40 h-40 bg-secondary/5 rounded-full blur-2xl"></div>
                </div>
                <div class="relative z-10 p-6 flex flex-col items-center text-center">
                    <?php $hasPhoto = trim((string) ($p['photo_url'] ?? '')) !== ''; ?>
                    <div class="relative mb-4">
                        <div class="w-24 h-24 rounded-full overflow-hidden border-[3px] border-surface-container-high shadow-lg bg-primary/10 flex items-center justify-center">
                            <?php if ($hasPhoto): ?>
                            <img alt="<?= e($p['name'] ?? '') ?>" class="w-full h-full object-cover" src="<?= e($p['photo_url']) ?>">
                            <?php else: ?>
                            <span class="text-2xl font-bold text-primary"><?= e(strtoupper(substr((string) ($p['name'] ?? 'S'), 0, 1))) ?></span>
                            <?php endif; ?>
                        </div>
                        <button type="button" onclick="document.getElementById('studentAvatarInput')?.click()" class="absolute bottom-0 right-0 w-8 h-8 bg-primary text-on-primary rounded-full flex items-center justify-center shadow-md hover:bg-primary/90 transition-colors active:scale-95 cursor-pointer" title="Ubah Foto Profil">
                            <span class="material-symbols-outlined text-[16px]">photo_camera</span>
                        </button>
                    </div>
                    <h1 class="font-headline-md text-on-surface font-bold tracking-tight"><?= e(
                        $p['name'] ?? '',
                    ) ?></h1>
                    <p class="font-body-md text-on-surface-variant mt-0.5">NPK: <?= e($p['npk'] ?? '') ?></p>
                    <div class="flex items-center gap-2 mt-3 flex-wrap justify-center">
                        <span class="inline-flex items-center gap-1 bg-secondary-container/20 text-secondary px-3 py-1 rounded-full font-label-sm font-semibold">
                            <span class="material-symbols-outlined text-[14px]" style="font-variation-settings:'FILL' 1;">badge</span>
                            <?= e($p['role'] ?? 'Student') ?>
                        </span>
                        <span class="inline-flex items-center gap-1 bg-tertiary/10 text-tertiary px-3 py-1 rounded-full font-label-sm font-semibold">
                            <span class="material-symbols-outlined text-[12px]" style="font-variation-settings:'FILL' 1;">verified</span>
                            <?= e($p['status'] ?? 'Aktif') ?>
                        </span>
                    </div>
                </div>
            </section>

            <!-- ===== FORM LENGKAPI / UBAH PROFIL & FOTO ===== -->
            <section class="bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/30 overflow-hidden">
                <div class="p-4 border-b border-outline-variant/20 flex items-center gap-2">
                    <span class="material-symbols-outlined text-primary text-[20px]" style="font-variation-settings:'FILL' 1;">edit_square</span>
                    <h2 class="font-headline-sm text-on-surface font-bold text-[15px]">Kelengkapan Data &amp; Foto Profil</h2>
                </div>
                <form method="POST" action="?route=/student/profil/detail" enctype="multipart/form-data" class="p-4 grid gap-4 sm:grid-cols-2">
                    <input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>">
                    <div class="sm:col-span-2">
                        <label for="studentAvatarInput" class="block text-xs font-semibold text-on-surface-variant mb-1">Foto Profil (Opsional · JPG/PNG/WebP maks. 5 MB)</label>
                        <input id="studentAvatarInput" type="file" name="avatar" accept="image/jpeg,image/png,image/gif,image/webp" class="block w-full text-xs text-on-surface file:mr-3 file:rounded-lg file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:font-semibold file:text-primary hover:file:bg-primary/20">
                    </div>
                    <div>
                        <label class="block text-xs font-semibold text-on-surface-variant mb-1">Nama Lengkap *</label>
                        <input type="text" name="fullname" required maxlength="150" value="<?= e((string) ($p['fullname'] ?? ($p['name'] ?? ''))) ?>" class="h-10 w-full rounded-lg border border-outline bg-surface px-3 text-sm text-on-surface outline-none focus:border-primary">
                    </div>
                    <div>
                        <label class="block text-xs font-semibold text-on-surface-variant mb-1">Email *</label>
                        <input type="email" name="email" required maxlength="254" value="<?= e((string) ($p['email'] ?? '')) ?>" class="h-10 w-full rounded-lg border border-outline bg-surface px-3 text-sm text-on-surface outline-none focus:border-primary">
                    </div>
                    <?php
                    $currentDept = (string) ($p['department'] ?? '');
                    $currentPos = (string) ($p['position'] ?? '');
                    $deptNames = array_column($orgDepartments ?? [], 'name');
                    $posItems = $orgPositions ?? [];
                    ?>
                    <div>
                        <label for="studentDepartmentSelect" class="block text-xs font-semibold text-on-surface-variant mb-1">Departemen *</label>
                        <select id="studentDepartmentSelect" name="department" required class="h-10 w-full rounded-lg border border-outline bg-surface px-3 text-sm text-on-surface outline-none focus:border-primary">
                            <option value="">— Pilih Departemen —</option>
                            <?php if ($currentDept !== '' && !in_array($currentDept, $deptNames, true)): ?>
                            <option value="<?= e($currentDept) ?>" selected><?= e($currentDept) ?></option>
                            <?php endif; ?>
                            <?php foreach ($orgDepartments ?? [] as $deptRow): ?>
                            <option value="<?= e((string) $deptRow['name']) ?>" <?= $currentDept === (string) $deptRow['name'] ? 'selected' : '' ?>>
                                <?= e((string) $deptRow['name']) ?>
                            </option>
                            <?php endforeach; ?>
                        </select>
                    </div>
                    <div>
                        <label for="studentPositionSelect" class="block text-xs font-semibold text-on-surface-variant mb-1">Jabatan / Posisi *</label>
                        <select id="studentPositionSelect" name="position" required class="h-10 w-full rounded-lg border border-outline bg-surface px-3 text-sm text-on-surface outline-none focus:border-primary">
                            <option value="">— Pilih Jabatan / Posisi —</option>
                            <?php
                            $posNames = array_column($posItems, 'name');
                            if ($currentPos !== '' && !in_array($currentPos, $posNames, true)):
                            ?>
                            <option value="<?= e($currentPos) ?>" selected><?= e($currentPos) ?></option>
                            <?php endif; ?>
                            <?php foreach ($posItems as $posRow): ?>
                            <option value="<?= e((string) $posRow['name']) ?>"
                                    data-dept="<?= e((string) ($posRow['department_name'] ?? '')) ?>"
                                    <?= $currentPos === (string) $posRow['name'] ? 'selected' : '' ?>>
                                <?= e((string) $posRow['name']) ?>
                            </option>
                            <?php endforeach; ?>
                        </select>
                    </div>
                    <div class="sm:col-span-2">
                        <label for="studentPhoneInput" class="block text-xs font-semibold text-on-surface-variant mb-1">Nomor Telepon / WhatsApp</label>
                        <input id="studentPhoneInput" type="text" name="phone_number" maxlength="30" value="<?= e((string) ($p['phone'] ?? '')) ?>" placeholder="Contoh: 0812-8400-0001" class="h-10 w-full rounded-lg border border-outline bg-surface px-3 text-sm text-on-surface outline-none focus:border-primary">
                    </div>
                    <script>
                        (function () {
                            var deptSel = document.getElementById('studentDepartmentSelect');
                            var posSel = document.getElementById('studentPositionSelect');
                            if (!deptSel || !posSel) return;
                            function filterPositions() {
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
                            deptSel.addEventListener('change', filterPositions);
                            filterPositions();
                        })();
                    </script>
                    <div class="sm:col-span-2 flex justify-end">
                        <button type="submit" class="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white hover:bg-primary/90">
                            <span class="material-symbols-outlined text-[18px]">save</span>
                            Simpan Profil
                        </button>
                    </div>
                </form>
            </section>

            <!-- ===== SECTION 2: INFORMASI PRIBADI ===== -->
            <section class="bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/30 overflow-hidden">
                <div class="p-4 border-b border-outline-variant/20 flex items-center gap-2">
                    <span class="material-symbols-outlined text-primary text-[20px]" style="font-variation-settings:'FILL' 1;">person</span>
                    <h2 class="font-headline-sm text-on-surface font-bold text-[15px]">Informasi Pribadi</h2>
                </div>
                <div class="p-4 flex flex-col gap-4">
                    <?php
                    $personalFields = [
                        ['label' => 'Nama Lengkap', 'value' => $p['name'] ?? '', 'icon' => 'id_card', 'locked' => true],
                        ['label' => 'NPK', 'value' => $p['npk'] ?? '', 'icon' => 'tag', 'locked' => true],
                        [
                            'label' => 'Email Perusahaan',
                            'value' => $p['email'] ?? '',
                            'icon' => 'mail',
                            'locked' => true,
                        ],
                        ['label' => 'No. Telepon', 'value' => $p['phone'] ?? '-', 'icon' => 'phone', 'locked' => false],
                        [
                            'label' => 'Tanggal Bergabung',
                            'value' => formatDateId($p['join_date'] ?? ''),
                            'icon' => 'calendar_month',
                            'locked' => true,
                        ],
                    ];
                    foreach ($personalFields as $f): ?>
                    <div class="flex items-start gap-3">
                        <div class="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center shrink-0 mt-0.5">
                            <span class="material-symbols-outlined text-[18px] text-on-surface-variant" style="font-variation-settings:'FILL' 0;"><?= $f[
                                'icon'
                            ] ?></span>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="text-[11px] text-on-surface-variant font-medium uppercase tracking-wider mb-0.5"><?= $f[
                                'label'
                            ] ?></p>
                            <div class="flex items-center gap-2">
                                <p class="text-on-surface font-semibold text-[14px] truncate"><?= e($f['value']) ?></p>
                                <?php if ($f['locked']): ?>
                                <span class="material-symbols-outlined text-[14px] text-on-surface-variant/40" title="Dikelola oleh Admin" style="font-variation-settings:'FILL' 1;">lock</span>
                                <?php endif; ?>
                            </div>
                        </div>
                    </div>
                    <?php endforeach;
                    ?>

                    <!-- Admin notice -->
                    <div class="flex items-start gap-2.5 bg-surface-container/50 rounded-xl p-3 mt-1">
                        <span class="material-symbols-outlined text-[18px] text-on-surface-variant/60 mt-0.5 shrink-0">info</span>
                        <p class="text-[12px] text-on-surface-variant leading-relaxed">
                            Data bertanda <span class="material-symbols-outlined text-[12px] align-middle">lock</span> dikelola oleh Admin HR.
                            Untuk perubahan data, silakan <a href="?route=/student/profil/bantuan" class="text-primary font-semibold hover:underline">hubungi Admin</a>
                            atau ajukan permintaan koreksi melalui menu Bantuan.
                        </p>
                    </div>
                </div>
            </section>

            <!-- ===== SECTION 3: INFORMASI PEKERJAAN ===== -->
            <section class="bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/30 overflow-hidden">
                <div class="p-4 border-b border-outline-variant/20 flex items-center gap-2">
                    <span class="material-symbols-outlined text-primary text-[20px]" style="font-variation-settings:'FILL' 1;">work</span>
                    <h2 class="font-headline-sm text-on-surface font-bold text-[15px]">Informasi Pekerjaan</h2>
                </div>
                <div class="p-4 flex flex-col gap-4">
                    <?php
                    $jobFields = [
                        ['label' => 'Jabatan', 'value' => $p['position'] ?? '', 'icon' => 'work'],
                        [
                            'label' => 'Golongan',
                            'value' => ($p['golongan'] ?? '') . ' - ' . ($p['golongan_label'] ?? ''),
                            'icon' => 'military_tech',
                        ],
                        ['label' => 'Departemen', 'value' => $p['department'] ?? '', 'icon' => 'apartment'],
                        ['label' => 'Divisi', 'value' => $p['division'] ?? '', 'icon' => 'domain'],
                        ['label' => 'Seksi', 'value' => $p['section'] ?? '', 'icon' => 'schema'],
                        [
                            'label' => 'Atasan Langsung',
                            'value' => $p['direct_supervisor'] ?? '',
                            'icon' => 'supervisor_account',
                        ],
                        ['label' => 'Lokasi Kerja', 'value' => $p['work_location'] ?? '', 'icon' => 'location_on'],
                    ];
                    foreach ($jobFields as $f): ?>
                    <div class="flex items-start gap-3">
                        <div class="w-9 h-9 rounded-lg bg-surface-container flex items-center justify-center shrink-0 mt-0.5">
                            <span class="material-symbols-outlined text-[18px] text-on-surface-variant" style="font-variation-settings:'FILL' 0;"><?= $f[
                                'icon'
                            ] ?></span>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="text-[11px] text-on-surface-variant font-medium uppercase tracking-wider mb-0.5"><?= $f[
                                'label'
                            ] ?></p>
                            <div class="flex items-center gap-2">
                                <p class="text-on-surface font-semibold text-[14px] truncate"><?= e($f['value']) ?></p>
                                <span class="material-symbols-outlined text-[14px] text-on-surface-variant/40" title="Dikelola oleh Admin" style="font-variation-settings:'FILL' 1;">lock</span>
                            </div>
                        </div>
                    </div>
                    <?php endforeach;
                    ?>
                </div>
            </section>

            <!-- ===== SECTION 5: LEARNING SUMMARY ===== -->
            <section class="bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/30 overflow-hidden">
                <div class="p-4 border-b border-outline-variant/20 flex items-center justify-between">
                    <div class="flex items-center gap-2">
                        <span class="material-symbols-outlined text-primary text-[20px]" style="font-variation-settings:'FILL' 1;">school</span>
                        <h2 class="font-headline-sm text-on-surface font-bold text-[15px]">Learning Summary</h2>
                    </div>
                    <a href="?route=/student/riwayat" class="font-label-sm text-primary font-semibold hover:underline flex items-center gap-1">
                        Riwayat <span class="material-symbols-outlined text-[16px]">arrow_forward</span>
                    </a>
                </div>
                <div class="p-4">
                    <div class="grid grid-cols-3 gap-3 mb-4">
                        <?php
                        $learnItems = [
                            [
                                'icon' => 'auto_stories',
                                'label' => 'Aktif',
                                'value' => $ls['active_count'] ?? 0,
                                'color' => 'text-primary',
                            ],
                            [
                                'icon' => 'task_alt',
                                'label' => 'Selesai',
                                'value' => $ls['completed_count'] ?? 0,
                                'color' => 'text-tertiary',
                            ],
                            [
                                'icon' => 'analytics',
                                'label' => 'Skor',
                                'value' => ($ls['avg_score'] ?? 0) . '%',
                                'color' => 'text-secondary',
                            ],
                        ];
                        foreach ($learnItems as $li): ?>
                        <div class="text-center p-3 bg-surface-container/40 rounded-xl">
                            <span class="material-symbols-outlined text-[24px] <?= $li[
                                'color'
                            ] ?> mb-1" style="font-variation-settings:'FILL' 1;"><?= $li['icon'] ?></span>
                            <p class="font-bold text-[18px] text-on-surface"><?= $li['value'] ?></p>
                            <p class="text-[11px] text-on-surface-variant"><?= $li['label'] ?></p>
                        </div>
                        <?php endforeach;
                        ?>
                    </div>

                    <?php if (($ls['mandatory_incomplete'] ?? 0) > 0): ?>
                    <div class="flex items-center gap-3 bg-error/[0.04] border border-error/15 rounded-xl p-3">
                        <span class="material-symbols-outlined text-error text-[20px]" style="font-variation-settings:'FILL' 1;">warning</span>
                        <div class="flex-1">
                            <p class="text-[13px] text-on-surface font-semibold"><?= $ls[
                                'mandatory_incomplete'
                            ] ?> Course Wajib Belum Selesai</p>
                            <p class="text-[11px] text-on-surface-variant">Segera selesaikan untuk memenuhi target pembelajaran Anda.</p>
                        </div>
                        <a href="?route=/student/courses" class="shrink-0 text-primary font-label-sm font-bold hover:underline">Lihat</a>
                    </div>
                    <?php endif; ?>

                    <div class="flex items-center gap-2 mt-3 text-[12px] text-on-surface-variant">
                        <span class="material-symbols-outlined text-[16px]">schedule</span>
                        Total Jam Belajar: <span class="font-semibold text-on-surface"><?= $ls['total_study_hours'] ??
                            0 ?> jam</span>
                    </div>
                </div>
            </section>

            <!-- ===== SECTION 6: KEAMANAN AKUN ===== -->
            <section class="bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/30 overflow-hidden">
                <div class="p-4 border-b border-outline-variant/20 flex items-center gap-2">
                    <span class="material-symbols-outlined text-primary text-[20px]" style="font-variation-settings:'FILL' 1;">shield</span>
                    <h2 class="font-headline-sm text-on-surface font-bold text-[15px]">Keamanan Akun</h2>
                </div>
                <div class="p-4 flex flex-col gap-3">
                    <a href="?route=/student/profil/pengaturan" class="flex items-center justify-between p-3 bg-surface-container/30 rounded-xl hover:bg-surface-container/50 transition-colors group">
                        <div class="flex items-center gap-3">
                            <span class="material-symbols-outlined text-[20px] text-secondary" style="font-variation-settings:'FILL' 0;">key</span>
                            <div>
                                <p class="text-[13px] text-on-surface font-semibold">Ubah Password</p>
                                <p class="text-[11px] text-on-surface-variant">Perbarui password akun Anda secara berkala</p>
                            </div>
                        </div>
                        <span class="material-symbols-outlined text-on-surface-variant/60 group-hover:text-primary transition-colors">chevron_right</span>
                    </a>

                    <button type="button" id="btnProfilHubungiAdmin" class="flex items-center justify-between w-full p-3 bg-surface-container/30 rounded-xl hover:bg-surface-container/50 transition-colors group text-left">
                        <div class="flex items-center gap-3">
                            <span class="material-symbols-outlined text-[20px] text-on-surface-variant" style="font-variation-settings:'FILL' 0;">contact_support</span>
                            <div>
                                <p class="text-[13px] text-on-surface font-semibold">Hubungi Admin</p>
                                <p class="text-[11px] text-on-surface-variant">Ajukan perubahan data atau koreksi informasi</p>
                            </div>
                        </div>
                        <span class="material-symbols-outlined text-on-surface-variant/60 group-hover:text-primary transition-colors">chevron_right</span>
                    </button>
                </div>
            </section>

        </div><!-- /max-w-3xl -->
    </main>

    <!-- Bottom Nav -->
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php'; ?>

    <script>
        document.getElementById('btnProfilHubungiAdmin')?.addEventListener('click', function() {
            var show = function(DLS) {
                DLS && DLS.info('Pusat Bantuan Admin LMS', 'Silakan hubungi tim Admin LMS atau HRD melalui kanal komunikasi internal DENSO untuk mengajukan koreksi data profil.');
            };
            if (window.DLS) show(window.DLS);
            else window.addEventListener('DLSReady', function() { show(window.DLS); }, { once: true });
        });
    </script>

    <!-- SweetAlert2 & DLS Helpers (loaded with defer for optimal performance) -->
    <script src="assets/js/DX_LMS_M_SweetAlert2.min.js" defer></script>
    <script src="assets/js/DX_LMS_M_Helpers.js" defer></script>

</body>

</html>
