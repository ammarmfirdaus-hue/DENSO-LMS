<?php

/**
 * Help center view: FAQ search, category quick links, FAQ accordion,
 * usage guides, and the live-chat support entry point.
 */

// Returns help categories, up-to-date FAQ entries, and usage guides matching current LMS features.
function dlsGetStudentHelpContent(): array
{
    $accountCategory = 'akun_&_keamanan';
    $quizCategory = 'quiz_&_evaluasi';
    $categories = [
        ['icon' => 'school', 'label' => 'Memulai Kursus'],
        ['icon' => 'assignment', 'label' => 'Quiz & Evaluasi'],
        ['icon' => 'workspace_premium', 'label' => 'Sertifikat'],
        ['icon' => 'key', 'label' => 'Akun & Keamanan'],
        ['icon' => 'forum', 'label' => 'Forum Diskusi'],
        ['icon' => 'settings', 'label' => 'Pengaturan'],
    ];
    $faqRows = [
        ['Bagaimana cara memulai kursus baru?', 'Buka menu <strong>Kursus</strong> untuk melihat kursus wajib maupun pilihan yang aktif. Untuk menambah kursus pilihan lain, buka menu <strong>Menu &rarr; Katalog</strong> lalu daftar dengan 1 klik. Urutan belajar terdiri dari <strong>Pretest</strong>, materi modul (video, PDF, atau bacaan dengan timer minimal), hingga <strong>Post Test</strong>.', 'memulai_course'],
        ['Bagaimana cara menggunakan tombol Jadwal?', 'Di halaman <strong>Kursus Saya</strong>, tekan tombol <strong>Jadwal</strong> di kanan atas untuk melihat daftar kursus aktif beserta target dan tenggat penyelesaian Anda.', 'memulai_course'],
        ['Apa perbedaan Pretest, Quiz Modul, dan Post Test?', '<strong>Pretest</strong> dan <strong>Quiz Modul</strong> berfungsi untuk pemetaan awal serta latihan pemahaman sehingga <strong>tidak memakai batas KKM kelulusan akhir</strong>. Nilai kelulusan resmi (KKM) hanya dinilai pada <strong>Post Test</strong> di akhir kursus.', $quizCategory],
        ['Bagaimana cara mengerjakan Post Test?', 'Selesaikan seluruh materi modul terlebih dahulu untuk membuka <strong>Post Test</strong>. Tipe soal dapat berupa pilihan ganda, esai, atau unggah file. Perhatikan batas peringatan pindah tab selama evaluasi berlangsung. Hasil dan riwayat evaluasi (termasuk Pretest) tersedia di halaman <strong>Nilai</strong> dan <strong>Riwayat</strong>.', $quizCategory],
        ['Bagaimana cara melihat dan memverifikasi sertifikat?', 'Setelah menyelesaikan seluruh materi dan lulus <strong>Post Test</strong> sesuai KKM, sertifikat atau penghargaan yang diterbitkan Admin/Teacher dapat dilihat dan diunduh di halaman <strong>Riwayat</strong>. Setiap sertifikat memiliki <strong>kode &amp; QR verifikasi</strong> yang dapat dicek keasliannya melalui halaman <strong>Verifikasi Sertifikat</strong>.', 'sertifikat'],
        ['Bagaimana cara menggunakan forum diskusi?', 'Buka tab <strong>Forum</strong> pada detail kursus atau menu <strong>Forum Diskusi</strong> untuk memilih kategori kursus, membuat topik baru, membalas diskusi, memberi suka (like), serta melampirkan gambar.', 'forum_diskusi'],
        ['Bagaimana cara mengubah password?', 'Password akun peserta dikelola secara terpusat. Jika lupa atau perlu mengubah password, silakan hubungi Admin LMS melalui tombol <strong>Mulai Chat Dengan Admin</strong> di bawah halaman ini.', $accountCategory],
        ['Bagaimana cara mengaktifkan verifikasi 2 langkah (2FA)?', 'Buka menu <strong>Menu &rarr; Pengaturan</strong> lalu aktifkan opsi <strong>Verifikasi 2 Langkah (Email OTP)</strong>. Kode OTP akan dikirim ke email terdaftar Anda setiap kali login.', $accountCategory],
        ['Apakah data Nama dan NPK bisa diubah sendiri?', 'Tidak. <strong>Nama</strong> dan <strong>NPK</strong> adalah data master yang dikelola oleh Admin. Anda tetap dapat memperbarui foto profil dan informasi kontak pendukung di halaman <strong>Profil</strong>, atau mengajukan koreksi data melalui <strong>Mulai Chat Dengan Admin</strong>.', $accountCategory],
        ['Bagaimana cara menghubungi Admin atau melaporkan masalah teknis?', 'Tekan tombol <strong>Mulai Chat Dengan Admin</strong> di bagian bawah halaman ini (atau ikon chat melayang) untuk mengirim pesan realtime dan melampirkan screenshot kendala Anda.', 'pengaturan'],
        ['Bagaimana cara mengganti bahasa, tema gelap, dan notifikasi?', 'Gunakan tombol bendera <strong>ID / EN</strong> di header untuk mengganti bahasa. Pengaturan <strong>Mode Gelap/Terang</strong> dan preferensi notifikasi per kategori tersedia di menu <strong>Menu &rarr; Pengaturan</strong>.', 'pengaturan'],
        ['Bagaimana cara melihat riwayat belajar & memasang aplikasi di HP?', 'Buka <strong>Menu &rarr; Riwayat</strong> untuk melihat seluruh riwayat Pretest, Post Test, progres materi, dan sertifikat. DENSO LMS juga mendukung <strong>PWA</strong> sehingga dapat dipasang ke layar utama HP melalui menu browser <em>Tambahkan ke Layar Utama</em>.', 'memulai_course'],
    ];
    $guides = [
        ['icon' => 'auto_stories', 'title' => 'Panduan Lengkap LMS', 'desc' => 'Pelajari alur lengkap dari Beranda, Kursus Saya, Katalog, Nilai, Riwayat, Forum, hingga Verifikasi Sertifikat.'],
        ['icon' => 'play_circle', 'title' => 'Cara Memulai & Menyelesaikan Kursus', 'desc' => 'Ikuti urutan Pretest, materi video/PDF/bacaan (dengan timer baca minimal), hingga membuka Post Test.'],
        ['icon' => 'assignment', 'title' => 'Cara Mengerjakan Pretest, Quiz & Post Test', 'desc' => 'Pahami perbedaan latihan tanpa KKM vs Post Test ber-KKM, tipe soal PG/esai/upload, serta aturan pindah tab.'],
        ['icon' => 'forum', 'title' => 'Cara Menggunakan Forum Diskusi', 'desc' => 'Buat topik diskusi, kirim balasan, lampirkan gambar, dan berdiskusi per sesi bersama sesama peserta.'],
        ['icon' => 'workspace_premium', 'title' => 'Sertifikat & Verifikasi QR', 'desc' => 'Cara mengunduh sertifikat PDF setelah lulus Post Test dan memeriksa keasliannya lewat kode atau QR.'],
        ['icon' => 'security', 'title' => 'Keamanan Akun & Email OTP 2FA', 'desc' => 'Cara mengaktifkan verifikasi 2 langkah via email OTP, memperbarui profil, dan mengatur preferensi notifikasi.'],
    ];
    return [$categories, $faqRows, $guides];
}

// Renders FAQ categories, expandable FAQ rows, usage guides, and live-chat entry card.
function dlsRenderStudentHelpBody(array $categories, array $faqRows, array $guides): void
{
    $panelCls = 'bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/30 overflow-hidden';
    $panelHdrCls = 'p-4 border-b border-outline-variant/20 flex items-center gap-2';
    $hasLang = class_exists('Lang');
    ?>
    <section class="bg-white dark:bg-[#1a1a1a] rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] p-5 sm:p-6">
        <div class="flex items-center gap-3 mb-3">
            <span class="material-symbols-outlined text-[26px] text-[#666d75] dark:text-slate-400 shrink-0" aria-hidden="true">support_agent</span>
            <div><h1 class="text-lg font-bold text-[#25292e] dark:text-white tracking-tight">Pusat Bantuan</h1><p class="text-sm text-[#666d75] dark:text-slate-400">Temukan jawaban dan panduan penggunaan LMS</p></div>
        </div>
        <div class="relative mt-3">
            <span class="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[#666d75] text-[18px]">search</span>
            <label for="faqSearch" class="sr-only">Cari bantuan atau FAQ</label>
            <input type="text" id="faqSearch" aria-label="Cari bantuan atau FAQ" placeholder="Cari bantuan atau FAQ..." class="w-full bg-[#f8f7f5] dark:bg-[#121212] border border-[#e2dfda] dark:border-[#2e2e2e] pl-10 pr-4 py-2.5 rounded-lg text-sm text-[#25292e] dark:text-white outline-none focus:border-[#d71920] transition-colors">
        </div>
    </section>
    <section>
        <h2 class="text-xs font-semibold uppercase tracking-wider text-[#666d75] dark:text-slate-400 mb-3 px-1">Kategori Bantuan</h2>
        <div class="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            <?php foreach ($categories as $cat) : ?>
            <button type="button" class="faq-category flex flex-col items-center gap-1.5 p-3 bg-white dark:bg-[#1a1a1a] rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] hover:border-[#d71920] transition-colors cursor-pointer" data-category="<?= e(strtolower(str_replace(' ', '_', $cat['label']))) ?>">
                <span class="material-symbols-outlined text-[22px] text-[#666d75] dark:text-slate-400" aria-hidden="true"><?= e($cat['icon']) ?></span>
                <span class="text-xs text-[#25292e] dark:text-slate-200 font-medium text-center leading-tight"><?= e($cat['label']) ?></span>
            </button>
            <?php endforeach; ?>
        </div>
    </section>
    <section class="<?= $panelCls ?>">
        <div class="<?= $panelHdrCls ?>">
            <span class="material-symbols-outlined text-primary text-[14px]" style="font-variation-settings:'FILL' 1;">quiz</span>
            <h2 class="font-headline-sm text-on-surface font-bold text-[14px]">Pertanyaan yang Sering Diajukan</h2>
        </div>
        <div class="faq-list">
            <?php foreach ($faqRows as [$faqQuestion, $faqAnswer, $faqCategory]) : ?>
            <div class="faq-item border-b border-outline-variant/15 last:border-b-0" data-category="<?= e($faqCategory) ?>">
                <button type="button" class="faq-toggle w-full flex items-center justify-between p-4 text-left hover:bg-surface-container/20 transition-colors group" onclick="toggleFaq(this)">
                    <span class="text-[14px] text-on-surface font-semibold pr-4 group-hover:text-primary transition-colors"><?= e($hasLang ? Lang::get($faqQuestion) : $faqQuestion) ?></span>
                    <span class="material-symbols-outlined text-on-surface-variant/60 faq-chevron shrink-0 text-[14px]">expand_more</span>
                </button>
                <div class="faq-answer"><div class="px-4 pb-4 text-[14px] text-on-surface-variant leading-relaxed"><?= $hasLang ? Lang::get($faqAnswer) : $faqAnswer ?></div></div>
            </div>
            <?php endforeach; ?>
        </div>
    </section>
    <section class="<?= $panelCls ?>">
        <div class="<?= $panelHdrCls ?>">
            <span class="material-symbols-outlined text-primary text-[14px]" style="font-variation-settings:'FILL' 1;">menu_book</span>
            <h2 class="font-headline-sm text-on-surface font-bold text-[14px]">Panduan Penggunaan</h2>
        </div>
        <div class="p-4 flex flex-col gap-2.5">
            <?php foreach ($guides as $g) : ?>
            <button type="button" data-guide-title="<?= e($g['title']) ?>" data-guide-desc="<?= e($g['desc']) ?>" class="guide-card-item w-full text-left flex items-start gap-3 p-3.5 bg-[#f8f7f5] dark:bg-[#121212] rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] hover:border-[#d71920] transition-colors cursor-pointer group">
                <span class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-slate-400 group-hover:text-[#d71920] shrink-0 mt-0.5" aria-hidden="true"><?= e($g['icon']) ?></span>
                <div class="flex-1 min-w-0">
                    <p class="text-sm text-[#25292e] dark:text-slate-100 font-semibold group-hover:text-[#d71920] transition-colors"><?= e($g['title']) ?></p>
                    <p class="text-xs text-[#666d75] dark:text-slate-400 mt-0.5 leading-relaxed"><?= e($g['desc']) ?></p>
                </div>
                <span class="material-symbols-outlined text-[#94a3b8] group-hover:text-[#d71920] transition-colors shrink-0 mt-0.5">chevron_right</span>
            </button>
            <?php endforeach; ?>
        </div>
    </section>
    <section class="bg-white dark:bg-[#1a1a1a] rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div class="flex items-start gap-3">
            <span class="material-symbols-outlined text-[24px] text-[#d71920] shrink-0 mt-0.5" aria-hidden="true">chat</span>
            <div><h2 class="text-[15px] font-bold text-[#25292e] dark:text-white">Butuh Bantuan Langsung?</h2><p class="text-[13px] text-[#666d75] dark:text-slate-400 mt-0.5">Hubungi Admin LMS secara realtime melalui jendela Live Chat.</p></div>
        </div>
        <button type="button" data-open-support-chat="1" onclick="if (typeof window.openStudentSupportChat === 'function') window.openStudentSupportChat();" class="px-4 py-2.5 rounded-lg bg-[#d71920] hover:bg-[#b9141b] text-white text-[13px] font-semibold transition-colors shrink-0 cursor-pointer">Mulai Chat Dengan Admin</button>
    </section>
    <?php
}

// Renders client-side FAQ search, category filter, and guide modal triggers.
function dlsRenderStudentHelpScript(): void
{
    ?>
    <script <?= dlsCspNonceAttr() ?>>
        function toggleFaq(btn) {
            const item = btn.closest('.faq-item');
            const answer = item.querySelector('.faq-answer');
            const chevron = btn.querySelector('.faq-chevron');
            document.querySelectorAll('.faq-item').forEach(fi => {
                if (fi !== item) {
                    fi.querySelector('.faq-answer')?.classList.remove('open');
                    fi.querySelector('.faq-chevron')?.classList.remove('open');
                }
            });
            answer.classList.toggle('open');
            chevron.classList.toggle('open');
        }
        document.getElementById('faqSearch')?.addEventListener('input', function() {
            const query = this.value.toLowerCase().trim();
            document.querySelectorAll('.faq-item').forEach(item => {
                item.style.display = (!query || item.textContent.toLowerCase().includes(query)) ? '' : 'none';
            });
        });
        document.querySelectorAll('.faq-category').forEach(btn => {
            btn.addEventListener('click', function() {
                const cat = this.dataset.category;
                const isAlreadyActive = this.classList.contains('ring-2');
                document.querySelectorAll('.faq-category').forEach(b => b.classList.remove('ring-2', 'ring-primary'));
                if (isAlreadyActive) {
                    document.querySelectorAll('.faq-item').forEach(item => { item.style.display = ''; });
                    return;
                }
                this.classList.add('ring-2', 'ring-primary');
                document.querySelectorAll('.faq-item').forEach(item => { item.style.display = (item.dataset.category === cat) ? '' : 'none'; });
                document.querySelector('.faq-list')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            });
        });
        document.querySelectorAll('.guide-card-item').forEach(function(card) {
            card.addEventListener('click', function() {
                var title = this.getAttribute('data-guide-title') || 'Panduan Penggunaan';
                var desc = this.getAttribute('data-guide-desc') || '';
                var openModal = function(DLS) { DLS && DLS.info(title, desc); };
                if (window.DLS) openModal(window.DLS);
                else window.addEventListener('DLSReady', function() { openModal(window.DLS); }, { once: true });
            });
        });
    </script>
    <?php
}

// Renders the complete Student Help Center view.
function dlsRenderViewDxLmsMStudentProfilBantuan(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $statsArr = is_array($stats ?? null) ? $stats : [];
    [$categories, $faqRows, $guides] = dlsGetStudentHelpContent();
    $pageTitle = 'Bantuan - Learning Management System';
    ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <title><?= htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') ?></title>
    <?php dlsRenderComponent('DX_LMS_M_Tailwind_Head', ['page_title' => $pageTitle, 'skip_head_title' => true]); ?>
    <style data-dls-page-style="bantuan">
        .pb-safe{padding-bottom:env(safe-area-inset-bottom,20px)}.pt-safe{padding-top:env(safe-area-inset-top,44px)}
        .faq-answer{max-height:0;overflow:hidden;transition:max-height .3s ease-out}.faq-answer.open{max-height:500px}
        .faq-chevron{transition:transform .3s ease}.faq-chevron.open{transform:rotate(180deg)}
    </style>
</head>
<body class="dls-app-shell bg-background text-on-background min-h-screen flex flex-col font-body-md antialiased pt-safe">
    <?php dlsRenderComponent('DX_LMS_M_Header', ['header_title' => 'Bantuan', 'show_back' => true, 'back_url' => '?route=/student/profil', 'notif_count' => (int) ($statsArr['unread_notifs'] ?? 0)]); ?>
    <main class="dls-main flex-1 px-container-margin py-5 flex flex-col gap-5 pb-32 mt-14 lg:ml-[240px] lg:w-[calc(100%-240px)]">
        <div class="w-full max-w-none flex flex-col gap-5">
            <?php dlsRenderStudentHelpBody($categories, $faqRows, $guides); ?>
        </div>
    </main>
    <?php dlsRenderComponent('DX_LMS_M_Student_Bottom_Nav', ['active_tab' => 'profil']); ?>
    <?php dlsRenderStudentHelpScript(); ?>
</body>
</html>
    <?php
}
