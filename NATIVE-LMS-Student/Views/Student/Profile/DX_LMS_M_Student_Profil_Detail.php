<?php

/**
 * Tampilan Detail Profil Karyawan — desain bersih, konsisten, dan mudah dipindai.
 */

// Formats a date string into Indonesian DD Bulan YYYY format, falling back to '-'.
function dlsProfilDetailFormatDateId(?string $dateStr): string
{
    if (!$dateStr) {
        return '-';
    }
    $months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    $ts = strtotime($dateStr);
    if ($ts === false) {
        return '-';
    }
    return date('d', $ts) . ' ' . $months[(int) date('n', $ts) - 1] . ' ' . date('Y', $ts);
}

// Formats a combined grade/rank string cleanly without dangling separators.
function dlsProfilDetailFormatGolongan(array $p): string
{
    $code = trim((string) ($p['golongan'] ?? ''));
    $label = trim((string) ($p['golongan_label'] ?? ''));
    if ($code !== '' && $label !== '') {
        return $code . ' - ' . $label;
    }
    return $code !== '' ? $code : ($label !== '' ? $label : '-');
}

// Renders the clean flat profile summary header card with instant avatar upload trigger.
function dlsRenderProfilDetailHero(array $p): void
{
    $name = trim((string) ($p['fullname'] ?? ($p['name'] ?? 'Siswa DENSO')));
    $photo = trim((string) ($p['photo_url'] ?? ''));
    $initials = strtoupper(substr($name !== '' ? $name : 'S', 0, 1));
    $dept = trim((string) ($p['department'] ?? ''));
    $pos = trim((string) ($p['position'] ?? ''));
    $metaLine = trim(implode(' · ', array_filter([$dept, $pos], static fn (string $v): bool => $v !== '')));
    ?>
    <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 sm:p-6">
        <div class="flex flex-col sm:flex-row sm:items-center gap-4">
            <div class="relative shrink-0 self-start">
                <div class="size-20 rounded-full overflow-hidden border-2 border-[#e2dfda] dark:border-[#333] bg-[#fef2f2] dark:bg-red-950/40 flex items-center justify-center">
                    <img id="studentAvatarPreviewImg" alt="<?= e($name) ?>" width="80" height="80" class="w-full h-full object-cover <?= $photo !== '' ? '' : 'hidden' ?>" src="<?= e($photo) ?>">
                    <span id="studentAvatarPreviewFallback" class="text-2xl font-bold text-[#d71920] dark:text-red-300 <?= $photo !== '' ? 'hidden' : '' ?>"><?= e($initials) ?></span>
                </div>
                <button type="button" data-dls-action-ignore="true" id="btnTriggerAvatarUpload" class="absolute -bottom-0.5 -right-0.5 size-7 bg-[#d71920] hover:bg-[#b9141b] text-white rounded-full flex items-center justify-center shadow-sm border-2 border-white dark:border-[#1a1a1a] transition-colors cursor-pointer" title="Ubah foto profil" aria-label="Ubah foto profil">
                    <span class="material-symbols-outlined text-[15px]" aria-hidden="true">photo_camera</span>
                </button>
            </div>
            <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                    <h2 class="text-lg sm:text-xl font-bold text-[#25292e] dark:text-white tracking-tight truncate"><?= e($name) ?></h2>
                    <span class="inline-flex items-center gap-1 rounded-full bg-[#fef2f2] dark:bg-red-950/40 border border-red-200/70 dark:border-red-900/50 px-2.5 py-0.5 text-[11px] font-semibold text-[#d71920] dark:text-red-300">
                        <?= e((string) ($p['role'] ?? 'Student')) ?>
                    </span>
                    <span class="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-900/50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <span class="size-1.5 rounded-full bg-emerald-500" aria-hidden="true"></span>
                        <?= e((string) ($p['status'] ?? 'Aktif')) ?>
                    </span>
                </div>
                <p class="mt-1 text-xs sm:text-sm text-[#666d75] dark:text-slate-400">NPK <?= e((string) ($p['npk'] ?? '-')) ?></p>
                <?php if ($metaLine !== '') : ?>
                <p class="mt-0.5 text-xs text-[#666d75] dark:text-slate-400 truncate"><?= e($metaLine) ?></p>
                <?php endif; ?>
            </div>
        </div>
    </section>
    <?php
}

// Renders the editable account form card with live photo preview and department-filtered positions.
function dlsRenderProfilDetailEditForm(array $p, array $orgDepartments, array $orgPositions): void
{
    $inputCls = 'h-10 w-full rounded-lg border border-[#e2dfda] dark:border-[#333] bg-[#f8f7f5] dark:bg-[#121212] px-3 text-sm text-[#25292e] dark:text-white placeholder:text-[#94a3b8] outline-none transition-colors focus:border-[#d71920] focus:bg-white dark:focus:bg-[#1a1a1a]';
    $labelCls = 'block text-xs font-semibold text-[#25292e] dark:text-slate-200 mb-1.5';
    $currentDept = trim((string) ($p['department'] ?? ''));
    $currentPos = trim((string) ($p['position'] ?? ''));
    $deptNames = array_column($orgDepartments, 'name');
    $posNames = array_column($orgPositions, 'name');
    ?>
    <section class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] overflow-hidden">
        <div class="px-5 py-4 border-b border-[#e2dfda] dark:border-[#2e2e2e] flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
                <span class="material-symbols-outlined text-[#d71920] text-[20px]" aria-hidden="true">edit_square</span>
                <h3 class="text-[15px] font-bold text-[#25292e] dark:text-white">Ubah Data &amp; Foto Profil</h3>
            </div>
            <span class="text-[11px] text-[#666d75] dark:text-slate-400"><span class="text-[#d71920]">*</span> Wajib diisi</span>
        </div>
        <form method="POST" action="?route=/student/profil/detail" enctype="multipart/form-data" data-no-persist="true" class="p-5 grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="_csrf" value="<?= e(csrfToken()) ?>">

            <div class="sm:col-span-2 rounded-lg border border-dashed border-[#d6d2cb] dark:border-[#3a3a3a] bg-[#f8f7f5] dark:bg-[#121212] p-3.5">
                <label for="studentAvatarInput" class="block text-xs font-semibold text-[#25292e] dark:text-slate-200 mb-2">Foto Profil (Opsional)</label>
                <input id="studentAvatarInput" type="file" name="avatar" accept="image/jpeg,image/png,image/gif,image/webp" class="block w-full text-xs text-[#666d75] dark:text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-[#fef2f2] dark:file:bg-red-950/50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#d71920] dark:file:text-red-300 hover:file:bg-red-100 dark:hover:file:bg-red-950 file:cursor-pointer">
                <p id="studentAvatarError" class="hidden mt-1.5 text-xs font-medium text-[#d71920] dark:text-red-400"></p>
                <p class="mt-1.5 text-[11px] text-[#666d75] dark:text-slate-400">Rasio 1:1 (persegi) · JPG, PNG, GIF, atau WebP · Maks. 5 MB.</p>
            </div>

            <div>
                <label for="studentFullnameInput" class="<?= $labelCls ?>">Nama Lengkap <span class="text-[#d71920]">*</span></label>
                <input id="studentFullnameInput" type="text" name="fullname" required maxlength="150" autocomplete="name" value="<?= e((string) ($p['fullname'] ?? ($p['name'] ?? ''))) ?>" placeholder="Masukkan nama lengkap" class="<?= $inputCls ?>">
            </div>

            <div>
                <label for="studentEmailInput" class="<?= $labelCls ?>">Email <span class="text-[#d71920]">*</span></label>
                <input id="studentEmailInput" type="email" name="email" required maxlength="254" autocomplete="email" value="<?= e((string) ($p['email'] ?? '')) ?>" placeholder="nama@denso.co.id" class="<?= $inputCls ?>">
            </div>

            <div>
                <label for="studentDepartmentSelect" class="<?= $labelCls ?>">Departemen <span class="text-[#d71920]">*</span></label>
                <select id="studentDepartmentSelect" name="department" required class="<?= $inputCls ?>">
                    <option value="">Pilih departemen...</option>
                    <?php if ($currentDept !== '' && !in_array($currentDept, $deptNames, true)) : ?>
                    <option value="<?= e($currentDept) ?>" selected><?= e($currentDept) ?></option>
                    <?php endif; ?>
                    <?php foreach ($orgDepartments as $deptRow) : ?>
                    <option value="<?= e((string) $deptRow['name']) ?>" <?= $currentDept === (string) $deptRow['name'] ? 'selected' : '' ?>><?= e((string) $deptRow['name']) ?></option>
                    <?php endforeach; ?>
                </select>
            </div>

            <div>
                <label for="studentPositionSelect" class="<?= $labelCls ?>">Jabatan / Posisi <span class="text-[#d71920]">*</span></label>
                <select id="studentPositionSelect" name="position" required class="<?= $inputCls ?>">
                    <option value="">Pilih jabatan / posisi...</option>
                    <?php if ($currentPos !== '' && !in_array($currentPos, $posNames, true)) : ?>
                    <option value="<?= e($currentPos) ?>" selected><?= e($currentPos) ?></option>
                    <?php endif; ?>
                    <?php foreach ($orgPositions as $posRow) : ?>
                    <option value="<?= e((string) $posRow['name']) ?>" data-dept="<?= e((string) ($posRow['department_name'] ?? '')) ?>" <?= $currentPos === (string) $posRow['name'] ? 'selected' : '' ?>><?= e((string) $posRow['name']) ?></option>
                    <?php endforeach; ?>
                </select>
            </div>

            <div class="sm:col-span-2">
                <label for="studentPhoneInput" class="<?= $labelCls ?>">Nomor Telepon / WhatsApp</label>
                <input id="studentPhoneInput" type="tel" name="phone_number" maxlength="30" value="<?= e((string) ($p['phone'] ?? '')) ?>" placeholder="Contoh: +62 812-8400-0001" class="<?= $inputCls ?>">
                <p class="mt-1 text-[11px] text-[#666d75] dark:text-slate-400">Opsional — digunakan untuk koordinasi pelatihan bila diperlukan.</p>
            </div>

            <div class="sm:col-span-2 pt-2 border-t border-[#e2dfda] dark:border-[#2e2e2e] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                <a href="?route=/student/profil" class="inline-flex h-10 items-center justify-center rounded-lg border border-[#e2dfda] dark:border-[#333] bg-white dark:bg-[#242424] px-4 text-sm font-semibold text-[#25292e] dark:text-slate-200 hover:bg-[#f8f7f5] dark:hover:bg-[#2e2e2e] transition-colors">Kembali</a>
                <button type="submit" class="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#d71920] hover:bg-[#b9141b] px-5 text-sm font-semibold text-white transition-colors">
                    <span class="material-symbols-outlined text-[18px]" aria-hidden="true">save</span>
                    <span>Simpan Perubahan</span>
                </button>
            </div>
        </form>
    </section>
    <?php
}

// Renders non-duplicated read-only employment data, learning summary, and account shortcuts.
function dlsRenderProfilDetailSideCards(array $p, array $ls): void
{
    $cardCls = 'rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] overflow-hidden';
    $hdrCls = 'px-5 py-3.5 border-b border-[#e2dfda] dark:border-[#2e2e2e] flex items-center justify-between gap-2';
    $hrFields = [
        ['label' => 'NPK', 'value' => trim((string) ($p['npk'] ?? '')) ?: '-', 'icon' => 'tag'],
        ['label' => 'Tanggal Bergabung', 'value' => dlsProfilDetailFormatDateId($p['join_date'] ?? null), 'icon' => 'calendar_month'],
        ['label' => 'Golongan', 'value' => dlsProfilDetailFormatGolongan($p), 'icon' => 'military_tech'],
        ['label' => 'Atasan Langsung', 'value' => trim((string) ($p['direct_supervisor'] ?? '')) ?: '-', 'icon' => 'supervisor_account'],
        ['label' => 'Lokasi Kerja', 'value' => trim((string) ($p['work_location'] ?? '')) ?: '-', 'icon' => 'location_on'],
    ];
    $learnItems = [
        ['label' => 'Aktif', 'value' => (int) ($ls['active_count'] ?? 0), 'color' => 'text-[#d71920] dark:text-red-400'],
        ['label' => 'Selesai', 'value' => (int) ($ls['completed_count'] ?? 0), 'color' => 'text-emerald-600 dark:text-emerald-400'],
        ['label' => 'Rata-rata', 'value' => (int) ($ls['avg_score'] ?? 0) . '%', 'color' => 'text-blue-600 dark:text-blue-400'],
    ];
    ?>
    <div class="flex flex-col gap-5">
        <section class="<?= $cardCls ?>">
            <div class="<?= $hdrCls ?>">
                <div class="flex items-center gap-2">
                    <span class="material-symbols-outlined text-[#666d75] dark:text-slate-400 text-[18px]" aria-hidden="true">badge</span>
                    <h3 class="text-[14px] font-bold text-[#25292e] dark:text-white">Data Kepegawaian</h3>
                </div>
                <span class="inline-flex items-center gap-1 rounded-md bg-[#f8f7f5] dark:bg-[#242424] px-2 py-0.5 text-[10.5px] font-medium text-[#666d75] dark:text-slate-400">
                    <span class="material-symbols-outlined text-[12px]" aria-hidden="true">lock</span>
                    Data Master
                </span>
            </div>
            <dl class="divide-y divide-[#f0eee9] dark:divide-[#262626]">
                <?php foreach ($hrFields as $f) : ?>
                <div class="px-5 py-3 flex items-center justify-between gap-3">
                    <dt class="flex items-center gap-2 text-xs text-[#666d75] dark:text-slate-400 shrink-0">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true"><?= $f['icon'] ?></span>
                        <span><?= $f['label'] ?></span>
                    </dt>
                    <dd class="text-xs sm:text-[13px] font-semibold text-[#25292e] dark:text-slate-100 text-right truncate"><?= e($f['value']) ?></dd>
                </div>
                <?php endforeach; ?>
            </dl>
            <div class="px-5 py-3 bg-[#f8f7f5] dark:bg-[#141414] border-t border-[#e2dfda] dark:border-[#2e2e2e] text-[11.5px] text-[#666d75] dark:text-slate-400 leading-relaxed">
                Data di atas dikelola Admin. Jika ada ketidaksesuaian, ajukan koreksi melalui tombol <strong>Chat dengan Admin</strong> di bawah.
            </div>
        </section>

        <section class="<?= $cardCls ?>">
            <div class="<?= $hdrCls ?>">
                <div class="flex items-center gap-2">
                    <span class="material-symbols-outlined text-[#666d75] dark:text-slate-400 text-[18px]" aria-hidden="true">school</span>
                    <h3 class="text-[14px] font-bold text-[#25292e] dark:text-white">Ringkasan Belajar</h3>
                </div>
                <a href="?route=/student/riwayat" class="text-xs font-semibold text-[#d71920] dark:text-red-400 hover:underline inline-flex items-center gap-0.5">Riwayat <span class="material-symbols-outlined text-[15px]" aria-hidden="true">chevron_right</span></a>
            </div>
            <div class="p-4 flex flex-col gap-3">
                <div class="grid grid-cols-3 gap-2.5">
                    <?php foreach ($learnItems as $li) : ?>
                    <div class="rounded-lg bg-[#f8f7f5] dark:bg-[#121212] border border-[#e2dfda]/70 dark:border-[#2a2a2a] p-3 text-center">
                        <p class="text-lg font-bold tabular-nums <?= $li['color'] ?>"><?= e((string) $li['value']) ?></p>
                        <p class="mt-0.5 text-[11px] font-medium text-[#666d75] dark:text-slate-400"><?= $li['label'] ?></p>
                    </div>
                    <?php endforeach; ?>
                </div>
                <?php if ((int) ($ls['mandatory_incomplete'] ?? 0) > 0) : ?>
                <div class="flex items-center gap-2.5 rounded-lg border border-red-200 dark:border-red-900/50 bg-[#fef2f2] dark:bg-red-950/30 p-3">
                    <span class="material-symbols-outlined text-[#d71920] dark:text-red-400 text-[18px] shrink-0" aria-hidden="true">warning</span>
                    <p class="flex-1 text-xs text-[#25292e] dark:text-slate-200"><strong><?= (int) $ls['mandatory_incomplete'] ?> kursus wajib</strong> belum selesai.</p>
                    <a href="?route=/student/courses" class="shrink-0 text-xs font-bold text-[#d71920] dark:text-red-400 hover:underline">Lihat</a>
                </div>
                <?php endif; ?>
                <p class="flex items-center gap-1.5 text-xs text-[#666d75] dark:text-slate-400">
                    <span class="material-symbols-outlined text-[16px]" aria-hidden="true">schedule</span>
                    <span>Total jam belajar: <strong class="text-[#25292e] dark:text-white"><?= e((string) ($ls['total_study_hours'] ?? 0)) ?> jam</strong></span>
                </p>
            </div>
        </section>

        <section class="<?= $cardCls ?>">
            <div class="<?= $hdrCls ?>">
                <div class="flex items-center gap-2">
                    <span class="material-symbols-outlined text-[#666d75] dark:text-slate-400 text-[18px]" aria-hidden="true">shield</span>
                    <h3 class="text-[14px] font-bold text-[#25292e] dark:text-white">Keamanan &amp; Bantuan</h3>
                </div>
            </div>
            <div class="p-3 flex flex-col gap-1.5">
                <a href="?route=/student/profil/pengaturan" class="flex items-center justify-between gap-3 rounded-lg p-2.5 hover:bg-[#f8f7f5] dark:hover:bg-[#242424] transition-colors group">
                    <div class="flex items-center gap-3 min-w-0">
                        <span class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-slate-400 group-hover:text-[#d71920] shrink-0" aria-hidden="true">security</span>
                        <div class="min-w-0">
                            <p class="text-[13px] font-semibold text-[#25292e] dark:text-white truncate">Pengaturan &amp; Verifikasi 2FA</p>
                            <p class="text-[11px] text-[#666d75] dark:text-slate-400 truncate">Kelola Email OTP, tema gelap, dan notifikasi</p>
                        </div>
                    </div>
                    <span class="material-symbols-outlined text-[#94a3b8] group-hover:text-[#d71920] shrink-0" aria-hidden="true">chevron_right</span>
                </a>
                <button type="button" data-dls-action-ignore="true" id="btnProfilHubungiAdmin" class="flex items-center justify-between gap-3 w-full rounded-lg p-2.5 text-left hover:bg-[#f8f7f5] dark:hover:bg-[#242424] transition-colors cursor-pointer group">
                    <div class="flex items-center gap-3 min-w-0">
                        <span class="material-symbols-outlined text-[20px] text-[#d71920] shrink-0" aria-hidden="true">chat</span>
                        <div class="min-w-0">
                            <p class="text-[13px] font-semibold text-[#25292e] dark:text-white truncate">Chat dengan Admin</p>
                            <p class="text-[11px] text-[#666d75] dark:text-slate-400 truncate">Ajukan koreksi data master atau ganti password</p>
                        </div>
                    </div>
                    <span class="material-symbols-outlined text-[#94a3b8] group-hover:text-[#d71920] shrink-0" aria-hidden="true">chevron_right</span>
                </button>
            </div>
        </section>
    </div>
    <?php
}

// Renders client-side scripts for avatar live preview, cascading selects, chat shortcut, and alert auto-hide.
function dlsRenderProfilDetailScripts(): void
{
    ?>
    <script <?= dlsCspNonceAttr() ?>>
        (function () {
            var deptSel = document.getElementById('studentDepartmentSelect');
            var posSel = document.getElementById('studentPositionSelect');
            if (deptSel && posSel) {
                var filterPositions = function () {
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
                };
                deptSel.addEventListener('change', filterPositions);
                filterPositions();
            }

            var avatarInput = document.getElementById('studentAvatarInput');
            var avatarBtn = document.getElementById('btnTriggerAvatarUpload');
            var previewImg = document.getElementById('studentAvatarPreviewImg');
            var previewFallback = document.getElementById('studentAvatarPreviewFallback');
            var avatarErr = document.getElementById('studentAvatarError');
            if (avatarBtn && avatarInput) {
                avatarBtn.addEventListener('click', function () { avatarInput.click(); });
            }
            if (avatarInput) {
                avatarInput.addEventListener('change', function () {
                    var file = avatarInput.files && avatarInput.files[0];
                    if (!file) return;
                    if (!/^image\/(jpeg|png|gif|webp)$/i.test(file.type)) {
                        avatarInput.value = '';
                        if (avatarErr) {
                            avatarErr.textContent = 'Format foto profil harus JPG, PNG, GIF, atau WebP.';
                            avatarErr.classList.remove('hidden');
                        }
                        return;
                    }
                    if (file.size > 5 * 1024 * 1024) {
                        avatarInput.value = '';
                        if (avatarErr) {
                            avatarErr.textContent = 'Ukuran foto profil maksimal 5 MB.';
                            avatarErr.classList.remove('hidden');
                        }
                        return;
                    }
                    if (avatarErr) avatarErr.classList.add('hidden');
                    var reader = new FileReader();
                    reader.onload = function (ev) {
                        if (previewImg && ev.target && ev.target.result) {
                            previewImg.src = ev.target.result;
                            previewImg.classList.remove('hidden');
                            if (previewFallback) previewFallback.classList.add('hidden');
                        }
                    };
                    reader.readAsDataURL(file);
                });
            }

            document.getElementById('btnProfilHubungiAdmin')?.addEventListener('click', function () {
                if (typeof window.openStudentSupportChat === 'function') {
                    window.openStudentSupportChat();
                    return;
                }
                window.location.assign('?route=/student/profil/bantuan');
            });

            var savedAlert = document.getElementById('dlsProfilSavedAlert');
            if (savedAlert) {
                setTimeout(function () { savedAlert.style.display = 'none'; }, 5000);
            }
        })();
    </script>
    <?php
}

// Renders the full Profile Detail page.
function dlsRenderViewDxLmsMStudentProfilDetail(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $p = is_array($profile ?? null) ? $profile : [];
    $ls = is_array($learningStats ?? null) ? $learningStats : [];
    $statsArr = is_array($stats ?? null) ? $stats : [];
    $depts = is_array($orgDepartments ?? null) ? $orgDepartments : [];
    $positions = is_array($orgPositions ?? null) ? $orgPositions : [];
    $pageTitle = 'Detail Profil - Learning Management System';
    ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['page_title' => $pageTitle, 'skip_head_title' => true]); ?>
    <style>
        .pb-safe{padding-bottom:env(safe-area-inset-bottom,20px)}.pt-safe{padding-top:env(safe-area-inset-top,44px)}
    </style>
</head>
<body class="dls-app-shell bg-background text-on-background min-h-screen flex flex-col font-body-md antialiased pt-safe">
    <?php dlsRenderComponent('DX_LMS_M_Header', ['header_title' => 'Detail Profil', 'show_back' => true, 'back_url' => '?route=/student/profil', 'notif_count' => (int) ($statsArr['unread_notifs'] ?? 0)]); ?>
    <main class="dls-main flex-1 px-container-margin py-5 flex flex-col gap-5 pb-32 mt-14 lg:ml-[240px] lg:w-[calc(100%-240px)]">
        <div class="w-full max-w-none flex flex-col gap-5">
            <?php if (($_GET['complete_profile'] ?? '') === '1') : ?>
            <div class="rounded-xl border border-amber-300 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm font-medium text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                <span class="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">info</span>
                <div><strong>Lengkapi Profil Wajib:</strong> Data profil Anda (Nama, Email, Departemen, atau Jabatan) masih ada yang kosong. Silakan lengkapi di bawah ini sebelum melanjutkan.</div>
            </div>
            <?php endif; ?>
            <?php if (!empty($profileError)) : ?>
            <div class="rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-4 text-sm font-medium text-red-800 dark:text-red-200 flex items-start gap-2.5">
                <span class="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">error</span>
                <span><?= e((string) $profileError) ?></span>
            </div>
            <?php endif; ?>
            <?php if (!empty($profileSaved)) : ?>
            <div id="dlsProfilSavedAlert" class="rounded-xl border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 p-4 text-sm font-medium text-emerald-800 dark:text-emerald-200 flex items-start gap-2.5">
                <span class="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">check_circle</span>
                <span>Profil dan foto profil berhasil diperbarui.</span>
            </div>
            <?php endif; ?>
            <?php dlsRenderProfilDetailHero($p); ?>
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div class="lg:col-span-7">
                    <?php dlsRenderProfilDetailEditForm($p, $depts, $positions); ?>
                </div>
                <div class="lg:col-span-5">
                    <?php dlsRenderProfilDetailSideCards($p, $ls); ?>
                </div>
            </div>
        </div>
    </main>
    <?php dlsRenderComponent('DX_LMS_M_Student_Bottom_Nav', ['active_tab' => 'profil']); ?>
    <?php dlsRenderProfilDetailScripts(); ?>
</body>
</html>
    <?php
}
