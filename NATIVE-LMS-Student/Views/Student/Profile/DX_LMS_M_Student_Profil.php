<?php

/**
 * Student profile page view.
 */

// Builds avatar initials, birth details string, and profile KPI metrics.
function dlsBuildStudentProfilViewState(array $profile, array $learningStats): array
{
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
    $roleRaw = (string) ($profile['role'] ?? 'Student');
    $profDone = (int) ($learningStats['completed_courses'] ?? $learningStats['completed_count'] ?? 0);
    $profAvg = (float) ($learningStats['avg_score'] ?? 0);

    return [
        'photoUrl' => (string) ($profile['photo_url'] ?? ''),
        'profileName' => $profileName,
        'initials' => $initials,
        'roleLabel' => $roleRaw === 'Student' ? 'Peserta' : $roleRaw,
        'ttlDisplay' => ($bp === '' && $bdFmt === '') ? 'Belum diisi' : $ttl,
        'hasTtl' => ($bp !== '' || $bdFmt !== ''),
        'plantDisplay' => !empty($profile['plant']) ? (string) $profile['plant'] : 'Belum diisi',
        'hasPlant' => !empty($profile['plant']),
        'activeCourses' => (int) ($learningStats['active_courses'] ?? $learningStats['active_count'] ?? 0),
        'completedCourses' => $profDone,
        'avgScoreText' => ($profDone > 0 || $profAvg > 0) ? (round($profAvg) . '%') : '—',
        'certCount' => (int) ($learningStats['certificates'] ?? $learningStats['total_certificates'] ?? 0),
    ];
}

// Renders employee identity data and learning summary / account menu columns.
function dlsRenderStudentProfilColumns(array $profile, array $state): void
{
    $dtCls = 'text-[11px] font-semibold uppercase tracking-wider text-[#666d75] dark:text-slate-400';
    $ddCls = 'mt-1 font-semibold text-[#25292e] dark:text-slate-100';
    $emptyCls = 'mt-1 text-[#52525b] dark:text-[#a1a1aa] font-normal';
    $statBoxCls = 'rounded-lg border border-[#f3f1ee] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#121212] p-3';
    $statLblCls = 'text-[11px] font-medium text-[#666d75] dark:text-slate-400';
    $menuRowCls = 'flex min-h-[56px] items-center justify-between gap-3 px-4 py-3 transition hover:bg-[#f8f7f5] dark:hover:bg-[#242424]';
    ?>
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section class="lg:col-span-7 rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 sm:p-6">
            <div class="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-[#f3f1ee] dark:border-[#2e2e2e]">
                <h2 class="text-[15px] font-bold text-[#25292e] dark:text-white">Data Karyawan</h2>
                <button type="button" data-dls-action-ignore="true" onclick="window.dlsOpenEditProfileModal && window.dlsOpenEditProfileModal('profile')" class="text-xs font-semibold text-[#d71920] hover:underline cursor-pointer">Lengkapi Detail</button>
            </div>
            <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm m-0">
                <div><dt class="<?= $dtCls ?>">Nama Lengkap</dt><dd class="<?= $ddCls ?>"><?= e($state['profileName']) ?></dd></div>
                <div><dt class="<?= $dtCls ?>">NPK</dt><dd class="<?= $ddCls ?> tabular-nums"><?= e((string) ($profile['npk'] ?? '-')) ?></dd></div>
                <div><dt class="<?= $dtCls ?>">Departemen</dt><dd class="<?= $ddCls ?>"><?= e((string) ($profile['department'] ?? '-')) ?></dd></div>
                <div><dt class="<?= $dtCls ?>">Jabatan / Posisi</dt><dd class="<?= $ddCls ?>"><?= e((string) ($profile['position'] ?? '-')) ?></dd></div>
                <div><dt class="<?= $dtCls ?>">Tempat &amp; Tanggal Lahir</dt><dd class="<?= $state['hasTtl'] ? $ddCls : $emptyCls ?>"><?= e($state['ttlDisplay']) ?></dd></div>
                <div><dt class="<?= $dtCls ?>">Penempatan Plant</dt><dd class="<?= $state['hasPlant'] ? $ddCls : $emptyCls ?>"><?= e($state['plantDisplay']) ?></dd></div>
            </dl>
        </section>
        <div class="lg:col-span-5 space-y-5">
            <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5">
                <h2 class="mb-3 text-[15px] font-bold text-[#25292e] dark:text-white">Ringkasan Belajar</h2>
                <div class="grid grid-cols-2 gap-3">
                    <div class="<?= $statBoxCls ?>"><p class="<?= $statLblCls ?>">Kursus Aktif</p><p class="mt-0.5 text-xl font-bold tabular-nums text-[#25292e] dark:text-white"><?= $state['activeCourses'] ?></p></div>
                    <div class="<?= $statBoxCls ?>"><p class="<?= $statLblCls ?>">Selesai</p><p class="mt-0.5 text-xl font-bold tabular-nums <?= $state['completedCourses'] > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#25292e] dark:text-white' ?>"><?= $state['completedCourses'] ?></p></div>
                    <div class="<?= $statBoxCls ?>"><p class="<?= $statLblCls ?>">Rata-Rata Nilai</p><p class="mt-0.5 text-xl font-bold tabular-nums text-[#25292e] dark:text-white"><?= $state['avgScoreText'] ?></p></div>
                    <div class="<?= $statBoxCls ?>"><p class="<?= $statLblCls ?>">Sertifikat</p><p class="mt-0.5 text-xl font-bold tabular-nums text-[#25292e] dark:text-white"><?= $state['certCount'] ?></p></div>
                </div>
            </section>
            <section class="overflow-hidden rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] divide-y divide-[#f3f1ee] dark:divide-[#2e2e2e]">
                <a href="?route=/student/profil/pengaturan" class="<?= $menuRowCls ?>">
                    <div class="flex items-center gap-3 min-w-0">
                        <span class="material-symbols-outlined shrink-0 text-[20px] text-[#666d75] dark:text-slate-400" aria-hidden="true">settings</span>
                        <div class="min-w-0"><p class="text-sm font-semibold text-[#25292e] dark:text-slate-100">Pengaturan Akun</p><p class="truncate text-xs text-[#666d75] dark:text-slate-400">Notifikasi &amp; keamanan</p></div>
                    </div>
                    <span class="material-symbols-outlined text-[18px] text-[#94a3b8]">chevron_right</span>
                </a>
                <a href="?route=/student/profil/bantuan" class="<?= $menuRowCls ?>">
                    <div class="flex items-center gap-3 min-w-0">
                        <span class="material-symbols-outlined shrink-0 text-[20px] text-[#666d75] dark:text-slate-400" aria-hidden="true">help</span>
                        <div class="min-w-0"><p class="text-sm font-semibold text-[#25292e] dark:text-slate-100">Pusat Bantuan</p><p class="truncate text-xs text-[#666d75] dark:text-slate-400">FAQ &amp; panduan penggunaan</p></div>
                    </div>
                    <span class="material-symbols-outlined text-[18px] text-[#94a3b8]">chevron_right</span>
                </a>
                <button type="button" id="btn-keluar" data-dls-action-ignore="true" class="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-[#fff1f2] dark:hover:bg-red-950/30">
                    <div class="flex items-center gap-3 min-w-0">
                        <span class="material-symbols-outlined shrink-0 text-[20px] text-[#d71920]" aria-hidden="true">logout</span>
                        <div class="min-w-0"><p class="text-sm font-semibold text-[#d71920]">Keluar</p><p class="truncate text-xs text-[#666d75] dark:text-slate-400">Akhiri sesi di perangkat ini</p></div>
                    </div>
                    <span class="material-symbols-outlined text-[18px] text-[#d71920]">chevron_right</span>
                </button>
            </section>
        </div>
    </div>
    <?php
}

// Renders the complete Student Profile overview page.
function dlsRenderViewDxLmsMStudentProfil(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $profileArr = is_array($profile ?? null) ? $profile : [];
    $statsArr = is_array($stats ?? null) ? $stats : [];
    $learningArr = is_array($learningStats ?? null) ? $learningStats : [];
    $state = dlsBuildStudentProfilViewState($profileArr, $learningArr);
    $pageTitle = 'Profil Saya | DENSO Learning';
    ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['page_title' => $pageTitle, 'skip_head_title' => true]); ?>
</head>
<body class="dls-app-shell antialiased min-h-screen">
    <?php dlsRenderComponent('DX_LMS_M_Header', ['header_title' => 'Profil Saya', 'notif_count' => (int) ($statsArr['unread_notifs'] ?? 0)]); ?>
    <main class="dls-main">
        <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 sm:p-6">
            <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div class="flex items-center gap-4 min-w-0">
                    <div class="flex size-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#fecdd3] dark:border-red-900/60 bg-[#fff1f2] dark:bg-red-950/40 text-xl sm:text-2xl font-bold text-[#d71920] dark:text-red-300">
                        <?php if ($state['photoUrl'] !== '') : ?>
                            <img alt="<?= e($state['profileName']) ?>" src="<?= e($state['photoUrl']) ?>" class="h-full w-full object-cover" data-img-fallback="hide-show-next" data-fallback-display="inline">
                            <span style="display:none;"><?= e($state['initials']) ?></span>
                        <?php else : ?>
                            <span><?= e($state['initials']) ?></span>
                        <?php endif; ?>
                    </div>
                    <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-2">
                            <h2 class="truncate text-lg sm:text-xl font-bold text-[#25292e] dark:text-white"><?= e($state['profileName']) ?></h2>
                            <span class="rounded-md bg-[#fff1f2] dark:bg-red-950/40 px-2 py-0.5 text-[11px] font-semibold text-[#d71920] dark:text-red-300"><?= e($state['roleLabel']) ?></span>
                        </div>
                        <p class="mt-0.5 truncate text-xs sm:text-sm text-[#666d75] dark:text-slate-400">NPK <?= e((string) ($profileArr['npk'] ?? '-')) ?></p>
                        <p class="mt-0.5 truncate text-xs text-[#666d75] dark:text-slate-400"><?= e((string) ($profileArr['department'] ?? '-')) ?> &middot; <?= e((string) ($profileArr['position'] ?? '-')) ?></p>
                    </div>
                </div>
                <div class="flex flex-wrap items-center gap-2 shrink-0">
                    <button type="button" data-dls-action-ignore="true" onclick="window.dlsOpenEditProfileModal && window.dlsOpenEditProfileModal('profile')" class="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#d71920] px-4 text-sm font-semibold text-white transition hover:bg-[#b9141b]">
                        <span class="material-symbols-outlined text-[18px]">edit</span>
                        <span>Edit Profil</span>
                    </button>
                </div>
            </div>
        </section>
        <?php dlsRenderStudentProfilColumns($profileArr, $state); ?>
    </main>
    <?php dlsRenderComponent('DX_LMS_M_Student_Bottom_Nav', ['active_tab' => 'profil']); ?>
    <?php dlsRenderComponent('DX_LMS_M_Edit_Profile_Modal'); ?>
    <form id="logoutForm" class="hidden" method="POST" action="?route=/auth/logout"><input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>"></form>
    <script <?= dlsCspNonceAttr() ?>>
        document.getElementById('btn-keluar')?.addEventListener('click', function() {
            if (typeof window.confirmStudentLogout === 'function') { window.confirmStudentLogout(); return; }
            document.getElementById('logoutForm')?.requestSubmit();
        });
        if (new URLSearchParams(window.location.search).get('open_edit') === '1' && typeof window.dlsOpenEditProfileModal === 'function') {
            window.dlsOpenEditProfileModal('profile');
        }
    </script>
</body>
</html>
    <?php
}
