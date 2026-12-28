<?php

/**
 * Footer Resmi Student Portal — Menyamai struktur Footer Admin DENSO
 * (PT DENSO MANUFACTURING INDONESIA + Navigasi + Bantuan + Live Chat + Peta Lokasi).
 */

// Renders the DENSO corporate identity and helpdesk contact column.
function dlsRenderFooterBrandCol(string $footerBasePath): void
{
    $helpdeskBadgeCls = 'inline-flex items-center gap-1.5 rounded-lg border border-[#e2dfda] '
        . 'dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#242424] px-2.5 py-1 text-[11.5px] '
        . 'font-medium text-[#25292e] dark:text-slate-200';
    ?>
        <div class="space-y-3">
            <div class="flex items-center gap-2.5">
                <img src="<?= htmlspecialchars($footerBasePath . 'assets/img/icon/denso-vector-logo.png', ENT_QUOTES, 'UTF-8') ?>"
                     alt="Logo DENSO" width="32" height="32" class="size-8 shrink-0 object-contain dark:hidden">
                <img src="<?= htmlspecialchars($footerBasePath . 'assets/img/icon/denso-vector-logo-dark.png', ENT_QUOTES, 'UTF-8') ?>"
                     alt="Logo DENSO" width="32" height="32" class="hidden size-8 shrink-0 object-contain dark:block">
                <div>
                    <span class="block text-[14px] font-bold leading-tight text-[#25292e] dark:text-white">DENSO Learning Management</span>
                    <span class="block text-[10px] font-bold uppercase tracking-wider text-[#d71920]">PT DENSO MANUFACTURING INDONESIA</span>
                </div>
            </div>

            <p class="max-w-sm text-[12px] leading-relaxed text-[#666d75] dark:text-slate-400">
                Platform pembelajaran dan pelatihan digital mandiri karyawan untuk mendukung keunggulan operasional, keselamatan kerja (K3), dan inovasi berkelanjutan.
            </p>

            <div class="space-y-2 pt-0.5">
                <div class="<?= $helpdeskBadgeCls ?>">
                    <span class="material-symbols-outlined text-[15px] text-[#d71920]" aria-hidden="true">support_agent</span>
                    <span>Helpdesk: 07:30 – 16:30 WIB</span>
                </div>
                <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-[#666d75] dark:text-slate-400">
                    <span class="inline-flex items-center gap-1">
                        <span class="material-symbols-outlined text-[14px]" aria-hidden="true">call</span>
                        <span>(021) 651-2279</span>
                    </span>
                    <a href="mailto:lms-support@denso.co.id" class="inline-flex items-center gap-1 hover:text-[#d71920]">
                        <span class="material-symbols-outlined text-[14px]" aria-hidden="true">mail</span>
                        <span>lms-support@denso.co.id</span>
                    </a>
                </div>
            </div>
        </div>
    <?php
}

// Renders the Navigation and Help link columns of the footer.
function dlsRenderFooterLinksCols(): void
{
    $liveChatClick = "if(window.openStudentSupportChat){window.openStudentSupportChat();}"
        . "else{var b=document.getElementById('dlsSupportToggleBtn');if(b)b.click();}";
    ?>
        <div>
            <h2 class="mb-3 text-[11px] font-bold uppercase tracking-[0.06em] text-[#25292e] dark:text-slate-100">Navigasi</h2>
            <ul class="m-0 flex list-none flex-col gap-2 p-0 text-[12.5px] text-[#666d75] dark:text-slate-400">
                <li>
                    <a href="?route=/student" class="inline-flex items-center gap-2 transition hover:text-[#d71920]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">home</span>
                        <span>Home</span>
                    </a>
                </li>
                <li>
                    <a href="?route=/student/courses" class="inline-flex items-center gap-2 transition hover:text-[#d71920]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">menu_book</span>
                        <span>My Courses</span>
                    </a>
                </li>
                <li>
                    <a href="?route=/student/catalog" class="inline-flex items-center gap-2 transition hover:text-[#d71920]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">explore</span>
                        <span>Katalog Course</span>
                    </a>
                </li>
                <li>
                    <a href="?route=/student/nilai" class="inline-flex items-center gap-2 transition hover:text-[#d71920]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">workspace_premium</span>
                        <span>Nilai Saya</span>
                    </a>
                </li>
            </ul>
        </div>

        <div>
            <h2 class="mb-3 text-[11px] font-bold uppercase tracking-[0.06em] text-[#25292e] dark:text-slate-100">Bantuan</h2>
            <ul class="m-0 flex list-none flex-col gap-2 p-0 text-[12.5px] text-[#666d75] dark:text-slate-400">
                <li>
                    <a href="?route=/student/profil/bantuan" class="inline-flex items-center gap-2 transition hover:text-[#d71920]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">help</span>
                        <span>Panduan Pengguna</span>
                    </a>
                </li>
                <li>
                    <button type="button"
                            data-open-support-chat="true"
                            onclick="<?= htmlspecialchars($liveChatClick, ENT_QUOTES, 'UTF-8') ?>"
                            class="inline-flex cursor-pointer items-center gap-2 bg-transparent p-0 text-left text-[12.5px] text-[#666d75] dark:text-slate-400 transition hover:text-[#d71920]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">chat</span>
                        <span>Live Chat Help</span>
                    </button>
                </li>
                <li>
                    <a href="?route=/student/riwayat" class="inline-flex items-center gap-2 transition hover:text-[#d71920]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">history</span>
                        <span>Riwayat &amp; Sertifikat</span>
                    </a>
                </li>
                <li>
                    <a href="?route=/student/profil" class="inline-flex items-center gap-2 transition hover:text-[#d71920]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">person</span>
                        <span>Profil &amp; Akun</span>
                    </a>
                </li>
            </ul>
        </div>
    <?php
}

// Renders the interactive geolocation map column and map controls script.
function dlsRenderFooterLocationCol(): void
{
    $mapWrapCls = 'relative overflow-hidden rounded-lg border border-[#e2dfda] '
        . 'dark:border-[#2e2e2e] bg-[#e8eef5] dark:bg-[#242424]';
    $mapPlaceholderCls = 'flex h-full w-full flex-col items-center justify-center gap-2 p-4 '
        . 'text-center bg-gradient-to-br from-[#eef3f8] to-[#dfe7f0] '
        . 'dark:from-[#1f242c] dark:to-[#171a20]';
    $mapZoomCls = 'inline-flex size-6 cursor-pointer items-center justify-center rounded-md border '
        . 'border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] text-[13px] font-bold '
        . 'text-[#25292e] dark:text-slate-200 hover:bg-[#fff1f2] hover:text-[#d71920]';
    ?>
        <div class="rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-[#f8f7f5] dark:bg-[#121212] p-3">
            <div class="mb-2 flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[#25292e] dark:text-slate-100">
                    <span class="material-symbols-outlined text-[16px] text-[#d71920]" aria-hidden="true">location_on</span>
                    <span>Lokasi Anda Saat Ini</span>
                </span>
                <button type="button"
                        id="dlsStudentLocateBtn"
                        onclick="window.dlsStudentDetectLocation && window.dlsStudentDetectLocation()"
                        class="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] px-2 py-0.5 text-[10.5px] font-semibold text-[#173e67] dark:text-blue-400 transition hover:border-[#d71920] hover:text-[#d71920]">
                    <span class="material-symbols-outlined text-[13px]" aria-hidden="true">my_location</span>
                    <span>Lacak Saya</span>
                </button>
            </div>

            <div id="dlsStudentMapWrap" class="<?= $mapWrapCls ?>" style="height:176px;">
                <div id="dlsStudentMapPlaceholder" class="<?= $mapPlaceholderCls ?>">
                    <span class="material-symbols-outlined text-[28px] text-[#d71920]" aria-hidden="true">location_on</span>
                    <p class="text-[11.5px] font-semibold text-[#25292e] dark:text-slate-100">Jakarta, Indonesia (-6.2088, 106.8456)</p>
                    <div class="flex flex-wrap items-center justify-center gap-2">
                        <button type="button"
                                onclick="window.dlsStudentLoadMap && window.dlsStudentLoadMap()"
                                class="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#d71920] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#b9141b]">
                            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">map</span>
                            <span>Muat Peta Interaktif</span>
                        </button>
                        <a href="https://www.google.com/maps/search/?api=1&amp;query=-6.2088,106.8456"
                           id="dlsStudentMapExternalLink"
                           target="_blank"
                           rel="noopener noreferrer"
                           class="inline-flex items-center gap-1 rounded-md border border-[#cfd5dc] dark:border-[#3f3f3f] bg-white dark:bg-[#1a1a1a] px-2.5 py-1 text-[11px] font-semibold text-[#25292e] dark:text-slate-200 hover:border-[#d71920] hover:text-[#d71920]">
                            <span>Buka Maps</span>
                        </a>
                    </div>
                </div>
            </div>

            <div class="mt-2 flex items-center justify-between gap-2">
                <span id="dlsStudentMapStatus" class="truncate text-[10.5px] text-[#666d75] dark:text-slate-400">Lokasi default (Jakarta). Klik Lacak Saya.</span>
                <div class="flex items-center gap-1 shrink-0">
                    <button type="button" onclick="window.dlsStudentZoomMap && window.dlsStudentZoomMap(1)" aria-label="Perbesar peta" class="<?= $mapZoomCls ?>">+</button>
                    <button type="button" onclick="window.dlsStudentZoomMap && window.dlsStudentZoomMap(-1)" aria-label="Perkecil peta" class="<?= $mapZoomCls ?>">−</button>
                </div>
            </div>
        </div>
    <?php
}

// Emits inline footer map script without external dependencies.
function dlsRenderFooterMapScript(): void
{
    ?>
<script>
(function() {
    var zoom = 14, lat = -6.2088, lng = 106.8456;
    function buildEmbedUrl() {
        return 'https://maps.google.com/maps?q=' + lat + ',' + lng + '&hl=id&z=' + zoom + '&ie=UTF8&iwloc=&output=embed';
    }
    function ensureIframe() {
        var wrap = document.getElementById('dlsStudentMapWrap');
        if (!wrap) return null;
        var iframe = document.getElementById('dlsStudentMapIframe');
        if (!iframe) {
            var ph = document.getElementById('dlsStudentMapPlaceholder');
            if (ph) ph.remove();
            iframe = document.createElement('iframe');
            iframe.id = 'dlsStudentMapIframe';
            iframe.title = 'Peta Lokasi Anda';
            iframe.loading = 'lazy';
            iframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
            iframe.className = 'h-full w-full border-0';
            wrap.appendChild(iframe);
        }
        return iframe;
    }
    function updateMap() {
        var ext = document.getElementById('dlsStudentMapExternalLink');
        if (ext) ext.href = 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lng;
        var iframe = ensureIframe();
        if (iframe) iframe.src = buildEmbedUrl();
    }
    window.dlsStudentLoadMap = function() {
        updateMap();
    };
    window.dlsStudentZoomMap = function(delta) {
        zoom = Math.min(19, Math.max(10, zoom + delta));
        updateMap();
    };
    window.dlsStudentDetectLocation = function() {
        var status = document.getElementById('dlsStudentMapStatus');
        if (!navigator.geolocation) {
            if (status) status.textContent = 'Geolokasi tidak didukung browser.';
            return;
        }
        if (status) status.textContent = 'Mendeteksi lokasi...';
        navigator.geolocation.getCurrentPosition(function(pos) {
            lat = Number(pos.coords.latitude.toFixed(6));
            lng = Number(pos.coords.longitude.toFixed(6));
            updateMap();
            if (status) status.textContent = 'Koordinat terdeteksi dari browser Anda.';
        }, function() {
            if (status) status.textContent = 'Izin lokasi ditolak. Menampilkan lokasi default.';
        }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
    };
})();
</script>
    <?php
}

// Renders the complete Student Portal footer component.
function dlsRenderComponentDxLmsMStudentFooter(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $footerBasePath = (string) ($base_path ?? '');
    $currentYear = date('Y');
    $helpChatClick = "if(window.openStudentSupportChat){window.openStudentSupportChat();}"
        . "else{var b=document.getElementById('dlsSupportToggleBtn');if(b)b.click();}";
    ?>
<footer id="dlsStudentFooter"
        class="mt-24 sm:mt-32 lg:mt-40 w-full rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] bg-white dark:bg-[#1a1a1a] p-5 sm:p-6 transition-colors"
        style="margin-top: clamp(5rem, 10vw, 9rem);"
        role="contentinfo">
    <div class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-[1.35fr_0.85fr_0.95fr_1.45fr] items-start">
        <?php dlsRenderFooterBrandCol($footerBasePath); ?>
        <?php dlsRenderFooterLinksCols(); ?>
        <?php dlsRenderFooterLocationCol(); ?>
    </div>

    <div class="mt-5 flex flex-col gap-2 border-t border-[#e2dfda] dark:border-[#2e2e2e] pt-4 text-[11.5px] text-[#666d75] dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between">
        <p class="m-0">&copy; <?= $currentYear ?> <strong class="font-semibold text-[#25292e] dark:text-slate-200">PT DENSO Manufacturing Indonesia</strong>. Hak Cipta Dilindungi.</p>
        <div class="flex flex-wrap items-center gap-2">
            <a href="?route=/student/profil/bantuan" class="hover:text-[#d71920]">Panduan Penggunaan</a>
            <span aria-hidden="true">&middot;</span>
            <button type="button"
                    data-open-support-chat="true"
                    onclick="<?= htmlspecialchars($helpChatClick, ENT_QUOTES, 'UTF-8') ?>"
                    class="cursor-pointer bg-transparent p-0 text-[11.5px] text-[#666d75] dark:text-slate-400 hover:text-[#d71920]">Layanan Bantuan</button>
        </div>
    </div>
</footer>
    <?php
    dlsRenderFooterMapScript();
}
