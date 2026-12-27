<?php
/**
 * Halaman Profil Siswa — Clean Flat Tailwind Redesign.
 * Menghapus duplikasi (menu tema ganda & tautan profil duplikat) agar ringkas & mudah dipahami.

 * @var mixed $profile
 * @var mixed $stats
 * @var mixed $learningStats
 */
$active_tab = 'profil';
$photoUrl = (string) ($profile['photo_url'] ?? '');
$profileName = (string) ($profile['name'] ?? 'Siswa DENSO');
$initials = '';
foreach (array_slice(explode(' ', trim($profileName)), 0, 2) as $part) {
    if ($part !== '') {
        $initials .= strtoupper(mb_substr($part, 0, 1));
    }
}
if ($initials === '') {
    $initials = 'ST';
}
$bp = trim((string) ($profile['birth_place'] ?? ''));
$bdRaw = trim((string) ($profile['birth_date'] ?? ''));
$bdFmt = $bdRaw !== '' && strtotime($bdRaw) ? date('d-m-Y', strtotime($bdRaw)) : '';
$ttl = ($bp !== '' ? $bp : '-') . ($bdFmt !== '' ? ', ' . $bdFmt : '');
?>
<!DOCTYPE html>
<html lang="id">

<head>
    <?php
    $page_title = 'Profil Saya | DENSO Learning';
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php';
    ?>
</head>

<body class="dls-app-shell antialiased min-h-screen">
    <?php
    $header_title = 'Profil Saya';
    $notif_count = (int) ($stats['unread_notifs'] ?? 0);
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php';
    ?>

    <main class="dls-main">
        <!-- Top Identity Header Card -->
        <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 sm:p-6">
            <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div class="flex items-center gap-4 min-w-0">
                    <div class="flex size-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#fecdd3] bg-[#fff1f2] text-xl sm:text-2xl font-bold text-[#d71920]">
                        <?php if ($photoUrl !== '') : ?>
                            <img alt="<?= e($profileName) ?>" src="<?= e($photoUrl) ?>" class="h-full w-full object-cover" onerror="this.style.display='none';this.nextElementSibling.style.display='inline';">
                            <span style="display:none;"><?= e($initials) ?></span>
                        <?php else : ?>
                            <span><?= e($initials) ?></span>
                        <?php endif; ?>
                    </div>
                    <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-2">
                            <h2 class="truncate text-lg sm:text-xl font-bold text-[#25292e] dark:text-white"><?= e($profileName) ?></h2>
                            <span class="rounded-md bg-[#fff1f2] dark:bg-red-950/40 px-2 py-0.5 text-[11px] font-semibold text-[#d71920]"><?= ($profile['role'] ?? 'Student') === 'Student' ? 'Peserta' : e((string) $profile['role']) ?></span>
                        </div>
                        <p class="mt-0.5 truncate text-xs sm:text-sm text-[#666d75] dark:text-slate-400">NPK <?= e((string) ($profile['npk'] ?? '-')) ?></p>
                        <p class="mt-0.5 truncate text-xs text-[#666d75] dark:text-slate-400"><?= e((string) ($profile['department'] ?? '-')) ?> &middot; <?= e((string) ($profile['position'] ?? '-')) ?></p>
                    </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 shrink-0">
                    <button type="button"
                            data-dls-action-ignore="true"
                            onclick="window.dlsOpenEditProfileModal && window.dlsOpenEditProfileModal('profile')"
                            class="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#d71920] px-4 text-sm font-semibold text-white transition hover:bg-[#b9141b]">
                        <span class="material-symbols-outlined text-[18px]">edit</span>
                        <span>Edit Profil</span>
                    </button>
                </div>
            </div>
        </section>

        <!-- Clean 2-Column Body -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

            <!-- Left: Informasi Pribadi & Pekerjaan (7 cols) -->
            <section class="lg:col-span-7 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 sm:p-6">
                <div class="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-[#f3f1ee] dark:border-[#2e2e2e]">
                    <h2 class="text-[15px] font-bold text-[#25292e] dark:text-white">Data Karyawan</h2>
                    <a href="?route=/student/profil/detail" class="text-xs font-semibold text-[#d71920] hover:underline">Lengkapi Detail</a>
                </div>

                <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm m-0">
                    <div>
                        <dt class="text-[11px] font-semibold uppercase tracking-wider text-[#666d75] dark:text-slate-400">Nama Lengkap</dt>
                        <dd class="mt-1 font-semibold text-[#25292e] dark:text-slate-100"><?= e($profileName) ?></dd>
                    </div>
                    <div>
                        <dt class="text-[11px] font-semibold uppercase tracking-wider text-[#666d75] dark:text-slate-400">NPK</dt>
                        <dd class="mt-1 font-semibold tabular-nums text-[#25292e] dark:text-slate-100"><?= e((string) ($profile['npk'] ?? '-')) ?></dd>
                    </div>
                    <div>
                        <dt class="text-[11px] font-semibold uppercase tracking-wider text-[#666d75] dark:text-slate-400">Departemen</dt>
                        <dd class="mt-1 font-semibold text-[#25292e] dark:text-slate-100"><?= e((string) ($profile['department'] ?? '-')) ?></dd>
                    </div>
                    <div>
                        <dt class="text-[11px] font-semibold uppercase tracking-wider text-[#666d75] dark:text-slate-400">Jabatan / Posisi</dt>
                        <dd class="mt-1 font-semibold text-[#25292e] dark:text-slate-100"><?= e((string) ($profile['position'] ?? '-')) ?></dd>
                    </div>
                    <div>
                        <dt class="text-[11px] font-semibold uppercase tracking-wider text-[#666d75] dark:text-slate-400">Tempat &amp; Tanggal Lahir</dt>
                        <dd class="mt-1 font-semibold <?= ($bp === '' && $bdFmt === '') ? 'text-[#52525b] dark:text-[#a1a1aa] font-normal' : 'text-[#25292e] dark:text-slate-100' ?>"><?= ($bp === '' && $bdFmt === '') ? 'Belum diisi' : e($ttl) ?></dd>
                    </div>
                    <div>
                        <dt class="text-[11px] font-semibold uppercase tracking-wider text-[#666d75] dark:text-slate-400">Penempatan Plant</dt>
                        <dd class="mt-1 font-semibold <?= empty($profile['plant']) ? 'text-[#52525b] dark:text-[#a1a1aa] font-normal' : 'text-[#25292e] dark:text-slate-100' ?>"><?= e(!empty($profile['plant']) ? (string) $profile['plant'] : 'Belum diisi') ?></dd>
                    </div>
                </dl>
            </section>

            <!-- Right: Ringkasan Belajar + Aksi Akun (5 cols) -->
            <div class="lg:col-span-5 space-y-5">
                <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5">
                    <h2 class="mb-3 text-[15px] font-bold text-[#25292e] dark:text-white">Ringkasan Belajar</h2>
                    <div class="grid grid-cols-2 gap-3">
                        <div class="rounded-lg border border-[#f3f1ee] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#121212] p-3">
                            <p class="text-[11px] font-medium text-[#666d75] dark:text-slate-400">Course Aktif</p>
                            <p class="mt-0.5 text-xl font-bold tabular-nums text-[#25292e] dark:text-white"><?= (int) ($learningStats['active_courses'] ?? $learningStats['active_count'] ?? 0) ?></p>
                        </div>
                        <div class="rounded-lg border border-[#f3f1ee] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#121212] p-3">
                            <p class="text-[11px] font-medium text-[#666d75] dark:text-slate-400">Selesai</p>
                            <?php $profDone = (int) ($learningStats['completed_courses'] ?? $learningStats['completed_count'] ?? 0); ?>
                            <p class="mt-0.5 text-xl font-bold tabular-nums <?= $profDone > 0 ? 'text-emerald-600' : 'text-[#25292e] dark:text-white' ?>"><?= $profDone ?></p>
                        </div>
                        <div class="rounded-lg border border-[#f3f1ee] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#121212] p-3">
                            <p class="text-[11px] font-medium text-[#666d75] dark:text-slate-400">Rata-Rata Nilai</p>
                            <?php $profAvg = (float) ($learningStats['avg_score'] ?? 0); ?>
                            <p class="mt-0.5 text-xl font-bold tabular-nums text-[#25292e] dark:text-white"><?= ($profDone > 0 || $profAvg > 0) ? (round($profAvg) . '%') : '—' ?></p>
                        </div>
                        <div class="rounded-lg border border-[#f3f1ee] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#121212] p-3">
                            <p class="text-[11px] font-medium text-[#666d75] dark:text-slate-400">Sertifikat</p>
                            <p class="mt-0.5 text-xl font-bold tabular-nums text-[#25292e] dark:text-white"><?= (int) ($learningStats['certificates'] ?? $learningStats['total_certificates'] ?? 0) ?></p>
                        </div>
                    </div>
                </section>

                <!-- Streamlined Menu (Only 3 essential items, bare monochrome icons) -->
                <section class="overflow-hidden rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e]">
                    <a href="?route=/student/profil/pengaturan" class="flex min-h-[56px] items-center justify-between gap-3 px-4 py-3 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                        <div class="flex items-center gap-3 min-w-0">
                            <span class="material-symbols-outlined shrink-0 text-[20px] text-[#666d75] dark:text-slate-400" aria-hidden="true">settings</span>
                            <div class="min-w-0">
                                <p class="text-sm font-semibold text-[#25292e] dark:text-slate-100">Pengaturan Akun</p>
                                <p class="truncate text-xs text-[#666d75] dark:text-slate-400">Notifikasi &amp; keamanan</p>
                            </div>
                        </div>
                        <span class="material-symbols-outlined text-[18px] text-[#94a3b8]">chevron_right</span>
                    </a>

                    <a href="?route=/student/profil/bantuan" class="flex min-h-[56px] items-center justify-between gap-3 px-4 py-3 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]">
                        <div class="flex items-center gap-3 min-w-0">
                            <span class="material-symbols-outlined shrink-0 text-[20px] text-[#666d75] dark:text-slate-400" aria-hidden="true">help</span>
                            <div class="min-w-0">
                                <p class="text-sm font-semibold text-[#25292e] dark:text-slate-100">Pusat Bantuan</p>
                                <p class="truncate text-xs text-[#666d75] dark:text-slate-400">FAQ &amp; panduan penggunaan</p>
                            </div>
                        </div>
                        <span class="material-symbols-outlined text-[18px] text-[#94a3b8]">chevron_right</span>
                    </a>

                    <button type="button" id="btn-keluar" class="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-[#fff1f2] dark:hover:bg-red-950/30">
                        <div class="flex items-center gap-3 min-w-0">
                            <span class="material-symbols-outlined shrink-0 text-[20px] text-[#d71920]" aria-hidden="true">logout</span>
                            <div class="min-w-0">
                                <p class="text-sm font-semibold text-[#d71920]">Keluar</p>
                                <p class="truncate text-xs text-[#666d75] dark:text-slate-400">Akhiri sesi di perangkat ini</p>
                            </div>
                        </div>
                        <span class="material-symbols-outlined text-[18px] text-[#d71920]">chevron_right</span>
                    </button>
                </section>
            </div>
        </div>
    </main>

    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php'; ?>
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Edit_Profile_Modal.php'; ?>
    <form id="logoutForm" class="hidden" method="POST" action="?route=/auth/logout">
        <input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>">
    </form>

    <script>
        document.getElementById('btn-keluar')?.addEventListener('click', function() {
            if (typeof window.confirmStudentLogout === 'function') {
                window.confirmStudentLogout();
                return;
            }
            document.getElementById('logoutForm')?.requestSubmit();
        });
    </script>
</body>

</html>
