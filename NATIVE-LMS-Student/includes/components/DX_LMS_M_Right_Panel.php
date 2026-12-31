<?php

/**
 * Desktop right panel (profile, mini calendar, study schedule, reminders).
 * Shown automatically on wide viewports (xl+) across main portal pages.
 */

// Builds up to 2 initials from a student display name.
function dlsRightPanelInitials(string $name): string
{
    $initials = '';
    foreach (array_slice(explode(' ', $name), 0, 2) as $part) {
        if ($part !== '') {
            $initials .= strtoupper(substr($part, 0, 1));
        }
    }
    return $initials !== '' ? $initials : 'DS';
}

// Collects up to 2 unfinished courses for the mini learning schedule card.
function dlsRightPanelScheduleCourses(mixed $courses): array
{
    $fallback = class_exists('DxLmsMStudentData') ? DxLmsMStudentData::getCourses() : [];
    $source = (is_array($courses) && !empty($courses)) ? $courses : $fallback;
    $selected = [];
    foreach ($source as $item) {
        if (!empty($item['has_access']) && ($item['status'] ?? '') !== 'selesai') {
            $selected[] = $item;
        }
        if (count($selected) >= 2) {
            break;
        }
    }
    return $selected;
}

// Renders the right-panel profile, weekly calendar, and learning schedule widget.
function dlsRenderRightPanelAside(string $rpName, string $rpNpk, string $rpPhoto, string $rpInitials, array $rpCourses): void
{
    ?>
<aside id="dlsRightPanel" data-dls-spin-ignore="true" aria-label="Panel Profil dan Jadwal">
    <div class="flex items-center justify-between">
        <h2 class="text-[16px] font-bold text-[#181824] dark:text-white">Profil</h2>
        <button
            type="button"
            data-dls-action-ignore="true"
            onclick="window.dlsOpenEditProfileModal && window.dlsOpenEditProfileModal('profile')"
            class="inline-flex size-8 cursor-pointer items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 transition hover:border-red-200 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            title="Edit Profil"
            aria-label="Edit Profil">
            <span class="material-symbols-outlined text-[17px]">edit</span>
        </button>
    </div>

    <div class="flex flex-col items-center text-center">
        <a href="?route=/student/profil" class="group relative mb-3 block">
            <?php if ($rpPhoto !== '') : ?>
            <img src="<?= htmlspecialchars($rpPhoto, ENT_QUOTES, 'UTF-8') ?>"
                 alt="<?= htmlspecialchars($rpName, ENT_QUOTES, 'UTF-8') ?>"
                 width="80"
                 height="80"
                 decoding="async"
                 class="size-20 rounded-full object-cover ring-4 ring-[#fff1f2] transition group-hover:ring-red-200"
                 data-img-fallback="hide-show-next"
                 data-fallback-display="flex">
            <div class="hidden size-20 items-center justify-center rounded-full bg-linear-to-br from-[#EF4444] to-[#b9141b] text-xl font-bold text-white ring-4 ring-[#fff1f2]">
                <?= htmlspecialchars($rpInitials, ENT_QUOTES, 'UTF-8') ?>
            </div>
            <?php else : ?>
            <div class="flex size-20 items-center justify-center rounded-full bg-linear-to-br from-[#EF4444] to-[#b9141b] text-xl font-bold text-white ring-4 ring-[#fff1f2] shadow-sm transition group-hover:scale-[1.02]">
                <?= htmlspecialchars($rpInitials, ENT_QUOTES, 'UTF-8') ?>
            </div>
            <?php endif; ?>
            <span class="absolute bottom-0.5 right-0.5 size-3.5 rounded-full border-2 border-white bg-emerald-500" title="Aktif"></span>
        </a>
        <p class="text-[15px] font-bold text-[#181824] dark:text-white leading-snug"><?= htmlspecialchars($rpName, ENT_QUOTES, 'UTF-8') ?></p>
        <p class="mt-0.5 text-[12px] text-[#64748B]">NPK <?= htmlspecialchars($rpNpk, ENT_QUOTES, 'UTF-8') ?></p>
    </div>

    <div class="rounded-2xl border border-slate-100 bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-800/60" id="dlsMiniCalendar">
        <div class="mb-2.5 flex items-center justify-between">
            <button type="button" id="dlsCalPrev" class="inline-flex size-6 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-red-600 cursor-pointer" aria-label="Minggu sebelumnya">
                <span class="material-symbols-outlined text-[16px]">chevron_left</span>
            </button>
            <span id="dlsCalTitle" class="text-[12.5px] font-bold text-[#181824] dark:text-white"></span>
            <button type="button" id="dlsCalNext" class="inline-flex size-6 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-red-600 cursor-pointer" aria-label="Minggu berikutnya">
                <span class="material-symbols-outlined text-[16px]">chevron_right</span>
            </button>
        </div>
        <div id="dlsCalDays" class="dls-mini-cal-grid"></div>
    </div>

    <div class="space-y-2.5">
        <div class="flex items-center justify-between">
            <h3 class="text-[14.5px] font-bold text-[#181824] dark:text-white">Jadwal Belajar</h3>
            <a href="?route=/student/courses" class="text-[11.5px] font-semibold text-[#64748B] hover:text-[#d71920]">Lihat semua</a>
        </div>
        <?php if (!empty($rpCourses)) : ?>
            <?php foreach ($rpCourses as $idx => $rc) : ?>
                <?php $rcPublicId = function_exists('publicCourseId') ? publicCourseId((string) ($rc['id'] ?? '')) : (string) ($rc['id'] ?? ''); ?>
            <a href="?route=/student/course/detail&id=<?= htmlspecialchars(urlencode($rcPublicId), ENT_QUOTES, 'UTF-8') ?>"
               class="dls-schedule-card <?= $idx % 2 === 1 ? 'is-neutral' : '' ?>">
                <div class="shrink-0 text-center min-w-[44px]">
                    <p class="text-[13px] font-bold text-[#181824] dark:text-white"><?= (int) ($rc['progress'] ?? 0) ?>%</p>
                    <p class="text-[10px] font-medium text-[#64748B]">Progres</p>
                </div>
                <div class="h-8 w-[1.5px] shrink-0 rounded-full <?= $idx % 2 === 0 ? 'bg-red-200' : 'bg-slate-300' ?>"></div>
                <div class="min-w-0 flex-1">
                    <p class="truncate text-[12.5px] font-bold text-[#181824] dark:text-white"><?= htmlspecialchars((string) ($rc['title'] ?? 'Course'), ENT_QUOTES, 'UTF-8') ?></p>
                    <p class="truncate text-[11px] text-[#64748B]"><?= htmlspecialchars((string) ($rc['category'] ?? 'Pelatihan Wajib'), ENT_QUOTES, 'UTF-8') ?></p>
                </div>
            </a>
            <?php endforeach; ?>
        <?php else : ?>
            <a href="?route=/student/courses" class="dls-schedule-card">
                <div class="shrink-0 text-center min-w-[44px]">
                    <span class="material-symbols-outlined text-[20px] text-[#d71920]">menu_book</span>
                </div>
                <div class="h-8 w-[1.5px] shrink-0 rounded-full bg-red-200"></div>
                <div class="min-w-0 flex-1">
                    <p class="truncate text-[12.5px] font-bold text-[#181824] dark:text-white">Jelajahi Katalog</p>
                    <p class="truncate text-[11px] text-[#64748B]">Pilih materi pelatihan baru</p>
                </div>
            </a>
            <a href="?route=/student/riwayat" class="dls-schedule-card is-neutral">
                <div class="shrink-0 text-center min-w-[44px]">
                    <span class="material-symbols-outlined text-[20px] text-[#475569]">history</span>
                </div>
                <div class="h-8 w-[1.5px] shrink-0 rounded-full bg-slate-300"></div>
                <div class="min-w-0 flex-1">
                    <p class="truncate text-[12.5px] font-bold text-[#181824] dark:text-white">Riwayat &amp; Sertifikat</p>
                    <p class="truncate text-[11px] text-[#64748B]">Cek capaian pelatihan Anda</p>
                </div>
            </a>
        <?php endif; ?>
    </div>
</aside>

<script nonce="<?= function_exists('dlsCspNonce') ? htmlspecialchars(dlsCspNonce(), ENT_QUOTES, 'UTF-8') : '' ?>">
(function() {
    var titleEl = document.getElementById('dlsCalTitle');
    var daysEl = document.getElementById('dlsCalDays');
    var prevBtn = document.getElementById('dlsCalPrev');
    var nextBtn = document.getElementById('dlsCalNext');
    if (!titleEl || !daysEl) return;

    var months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
    var dayNames = ['MIN','SEN','SEL','RAB','KAM','JUM','SAB'];
    var today = new Date();
    var anchor = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    function renderWeek() {
        var start = new Date(anchor);
        start.setDate(anchor.getDate() - anchor.getDay());
        titleEl.textContent = months[anchor.getMonth()] + ' ' + anchor.getFullYear();
        var html = '';
        for (var i = 0; i < 7; i++) {
            var d = new Date(start);
            d.setDate(start.getDate() + i);
            var isToday = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate();
            html += '<div class="dls-mini-cal-day' + (isToday ? ' is-today' : '') + '">';
            html += '<span class="text-[9.5px] font-semibold uppercase tracking-wide opacity-75">' + dayNames[i] + '</span>';
            html += '<span class="mt-1 text-[12px] font-bold">' + d.getDate() + '</span>';
            html += '</div>';
        }
        daysEl.innerHTML = html;
    }

    if (prevBtn) prevBtn.addEventListener('click', function() { anchor.setDate(anchor.getDate() - 7); renderWeek(); });
    if (nextBtn) nextBtn.addEventListener('click', function() { anchor.setDate(anchor.getDate() + 7); renderWeek(); });
    renderWeek();
})();
</script>
    <?php
}

// Renders the desktop right panel component and ensures the edit profile modal is loaded.
function dlsRenderComponentDxLmsMRightPanel(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $rpUser = $_SESSION['user'] ?? [];
    $rpName = trim((string) ($rpUser['name'] ?? ($student_name ?? 'Siswa DENSO')));
    $rpNpk = trim((string) ($rpUser['npk'] ?? ($student_npk ?? '-')));
    $rpPhoto = trim((string) ($profile['photo_url'] ?? ($rpUser['photo_url'] ?? '')));
    $rpInitials = dlsRightPanelInitials($rpName);
    $rpCourses = dlsRightPanelScheduleCourses($courses ?? null);

    dlsRenderRightPanelAside($rpName, $rpNpk, $rpPhoto, $rpInitials, $rpCourses);
    dlsRenderComponent('DX_LMS_M_Edit_Profile_Modal', $dlsVars);
}
