<?php

/**
 * Footer Resmi Student Portal — Menyamai struktur Footer Admin DENSO
 * (PT DENSO MANUFACTURING INDONESIA + Navigasi + Bantuan + Live Chat).
 */

// Renders the DENSO corporate identity and helpdesk contact column.
function dlsRenderFooterBrandCol(string $footerBasePath): void
{
    $helpdeskBadgeCls = 'inline-flex items-center gap-1.5 rounded-lg border border-white/15 '
        . 'bg-white/5 px-2.5 py-1 text-[11.5px] font-medium text-slate-200';
    ?>
        <div class="space-y-3 sm:col-span-2 lg:col-span-1">
            <div class="flex items-center gap-2.5">
                <img src="<?= htmlspecialchars($footerBasePath . 'assets/img/icon/denso-vector-logo-dark.png', ENT_QUOTES, 'UTF-8') ?>"
                     alt="Logo DENSO" width="32" height="32" class="size-8 shrink-0 object-contain">
                <div>
                    <span class="block text-[14px] font-bold leading-tight text-white">DENSO Learning Management</span>
                    <span class="block text-[10px] font-bold uppercase tracking-wider text-[#F87171]">PT DENSO MANUFACTURING INDONESIA</span>
                </div>
            </div>

            <p class="max-w-sm text-[12px] leading-relaxed text-slate-300">
                Platform pembelajaran dan pelatihan digital mandiri karyawan untuk mendukung keunggulan operasional, keselamatan kerja (K3), dan inovasi berkelanjutan.
            </p>

            <div class="space-y-2 pt-0.5">
                <div class="<?= $helpdeskBadgeCls ?>">
                    <span class="material-symbols-outlined text-[15px] text-[#F87171]" aria-hidden="true">support_agent</span>
                    <span>Helpdesk: 07:30 – 16:30 WIB</span>
                </div>
                <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-slate-400">
                    <span class="inline-flex items-center gap-1">
                        <span class="material-symbols-outlined text-[14px]" aria-hidden="true">call</span>
                        <span>(021) 651-2279</span>
                    </span>
                    <a href="mailto:lms-support@denso.co.id" class="inline-flex items-center gap-1 text-slate-300 hover:text-[#F87171]">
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
    $liveChatClick = 'if(window.openStudentSupportChat){window.openStudentSupportChat();}'
        . "else{var b=document.getElementById('dlsSupportToggleBtn');if(b)b.click();}";
    ?>
        <div>
            <h2 class="mb-3 text-[11px] font-bold uppercase tracking-[0.06em] text-white">Navigasi</h2>
            <ul class="m-0 flex list-none flex-col gap-2 p-0 text-[12.5px] text-slate-300">
                <li>
                    <a href="?route=/student" class="inline-flex items-center gap-2 transition hover:text-[#F87171]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">home</span>
                        <span>Home</span>
                    </a>
                </li>
                <li>
                    <a href="?route=/student/courses" class="inline-flex items-center gap-2 transition hover:text-[#F87171]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">menu_book</span>
                        <span>My Courses</span>
                    </a>
                </li>
                <li>
                    <a href="?route=/student/catalog" class="inline-flex items-center gap-2 transition hover:text-[#F87171]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">explore</span>
                        <span>Katalog Course</span>
                    </a>
                </li>
                <li>
                    <a href="?route=/student/nilai" class="inline-flex items-center gap-2 transition hover:text-[#F87171]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">workspace_premium</span>
                        <span>Nilai Saya</span>
                    </a>
                </li>
            </ul>
        </div>

        <div>
            <h2 class="mb-3 text-[11px] font-bold uppercase tracking-[0.06em] text-white">Bantuan</h2>
            <ul class="m-0 flex list-none flex-col gap-2 p-0 text-[12.5px] text-slate-300">
                <li>
                    <a href="?route=/student/profil/bantuan" class="inline-flex items-center gap-2 transition hover:text-[#F87171]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">help</span>
                        <span>Panduan Pengguna</span>
                    </a>
                </li>
                <li>
                    <button type="button"
                            data-open-support-chat="true"
                            onclick="<?= htmlspecialchars($liveChatClick, ENT_QUOTES, 'UTF-8') ?>"
                            class="inline-flex cursor-pointer items-center gap-2 bg-transparent p-0 text-left text-[12.5px] text-slate-300 transition hover:text-[#F87171]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">chat</span>
                        <span>Live Chat Help</span>
                    </button>
                </li>
                <li>
                    <a href="?route=/student/riwayat" class="inline-flex items-center gap-2 transition hover:text-[#F87171]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">history</span>
                        <span>Riwayat &amp; Sertifikat</span>
                    </a>
                </li>
                <li>
                    <a href="?route=/student/profil" class="inline-flex items-center gap-2 transition hover:text-[#F87171]">
                        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">person</span>
                        <span>Profil &amp; Akun</span>
                    </a>
                </li>
            </ul>
        </div>
    <?php
}

// Renders the complete Student Portal footer component.
function dlsRenderComponentDxLmsMStudentFooter(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $footerBasePath = (string) ($base_path ?? '');
    $currentYear = date('Y');
    $helpChatClick = 'if(window.openStudentSupportChat){window.openStudentSupportChat();}'
        . "else{var b=document.getElementById('dlsSupportToggleBtn');if(b)b.click();}";
    ?>
<footer id="dlsStudentFooter"
        class="mt-24 sm:mt-32 lg:mt-40 w-full rounded-none border-x-0 border-b-0 border-t border-[#24262D] bg-black text-white px-4 py-6 sm:px-6 sm:py-8 lg:px-8 transition-colors"
        style="margin-top: clamp(5rem, 10vw, 9rem);"
        role="contentinfo">
    <div class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr] items-start">
        <?php dlsRenderFooterBrandCol($footerBasePath); ?>
        <?php dlsRenderFooterLinksCols(); ?>
    </div>

    <div class="mt-5 flex flex-col gap-2 border-t border-white/10 pt-4 text-[11.5px] text-slate-400 sm:flex-row sm:items-center sm:justify-between">
        <p class="m-0">&copy; <?= $currentYear ?> <strong class="font-semibold text-white">PT DENSO Manufacturing Indonesia</strong>. Hak Cipta Dilindungi.</p>
        <div class="flex flex-wrap items-center gap-2">
            <a href="?route=/student/profil/bantuan" class="text-slate-300 hover:text-white">Panduan Penggunaan</a>
            <span aria-hidden="true">&middot;</span>
            <button type="button"
                    data-open-support-chat="true"
                    onclick="<?= htmlspecialchars($helpChatClick, ENT_QUOTES, 'UTF-8') ?>"
                    class="cursor-pointer bg-transparent p-0 text-[11.5px] text-slate-300 hover:text-white">Layanan Bantuan</button>
        </div>
    </div>
</footer>
    <?php
}
