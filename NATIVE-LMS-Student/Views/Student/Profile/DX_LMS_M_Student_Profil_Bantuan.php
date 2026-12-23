<?php
/**
 * Tampilan Bantuan - Employee Account Center
 *
 * Halaman bantuan yang berisi: pencarian FAQ, kategori bantuan,
 * FAQ accordion, panduan penggunaan, dan kontak admin.
 
 * @var mixed $stats
 */
$active_tab = 'profil'; ?>
<!DOCTYPE html>
<html lang="id">

<head>
    <?php
    $page_title = 'Bantuan - Learning Management System';
    include APP_ROOT . '/includes/components/DX_LMS_M_Tailwind_Head.php';
    ?>
    <style>
        .pb-safe {
            padding-bottom: env(safe-area-inset-bottom, 20px);
        }

        .pt-safe {
            padding-top: env(safe-area-inset-top, 44px);
        }

        .faq-answer {
            max-height: 0;
            overflow: hidden;
            transition: max-height 0.3s ease-out;
        }

        .faq-answer.open {
            max-height: 500px;
        }

        .faq-chevron {
            transition: transform 0.3s ease;
        }

        .faq-chevron.open {
            transform: rotate(180deg);
        }
    </style>
</head>

<body class="dls-app-shell bg-background text-on-background min-h-screen flex flex-col font-body-md antialiased pt-safe">
    <!-- TopAppBar -->
    <?php
    $header_title = 'Bantuan';
    $show_back = true;
    $back_url = '?route=/student/profil';
    $notif_count = isset($stats['unread_notifs']) ? $stats['unread_notifs'] : 0;
    include APP_ROOT . '/includes/components/DX_LMS_M_Header.php';
    ?>

    <!-- Main Content -->
    <main class="dls-main flex-1 px-container-margin py-5 flex flex-col gap-5 pb-32 mt-14 lg:ml-[240px] lg:w-[calc(100%-240px)]">
        <div class="w-full max-w-none flex flex-col gap-5">

            <!-- ===== HEADER ===== -->
            <section class="bg-white dark:bg-[#1a1a1a] rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] p-5 sm:p-6">
                <div class="flex items-center gap-3 mb-3">
                    <span class="material-symbols-outlined text-[26px] text-[#666d75] dark:text-slate-400 shrink-0" aria-hidden="true">support_agent</span>
                    <div>
                        <h1 class="text-lg font-bold text-[#25292e] dark:text-white tracking-tight">Pusat Bantuan</h1>
                        <p class="text-sm text-[#666d75] dark:text-slate-400">Temukan jawaban dan panduan penggunaan LMS</p>
                    </div>
                </div>
                <!-- Search -->
                <div class="relative mt-3">
                    <span class="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[#666d75] text-[18px]">search</span>
                    <label for="faqSearch" class="sr-only">Cari bantuan atau FAQ</label>
                    <input type="text" id="faqSearch" aria-label="Cari bantuan atau FAQ" placeholder="Cari bantuan atau FAQ..." class="w-full bg-[#f8f7f5] dark:bg-[#121212] border border-[#e2dfda] dark:border-[#2e2e2e] pl-10 pr-4 py-2.5 rounded-lg text-sm text-[#25292e] dark:text-white outline-none focus:border-[#d71920] transition-colors">
                </div>
            </section>

            <!-- ===== SECTION 2: KATEGORI BANTUAN (QUICK LINKS) ===== -->
            <section>
                <h2 class="text-xs font-semibold uppercase tracking-wider text-[#666d75] dark:text-slate-400 mb-3 px-1">Kategori Bantuan</h2>
                <div class="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                    <?php
                    $categories = [
                        ['icon' => 'school', 'label' => 'Memulai Course'],
                        ['icon' => 'assignment', 'label' => 'Quiz & Assessment'],
                        ['icon' => 'workspace_premium', 'label' => 'Sertifikat'],
                        ['icon' => 'key', 'label' => 'Akun & Keamanan'],
                        ['icon' => 'forum', 'label' => 'Forum Diskusi'],
                        ['icon' => 'settings', 'label' => 'Pengaturan'],
                    ];
                    foreach ($categories as $cat): ?>
                    <button type="button" class="faq-category flex flex-col items-center gap-1.5 p-3 bg-white dark:bg-[#1a1a1a] rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] hover:border-[#d71920] transition-colors cursor-pointer" data-category="<?= strtolower(
                        str_replace(' ', '_', $cat['label']),
                    ) ?>">
                        <span class="material-symbols-outlined text-[22px] text-[#666d75] dark:text-slate-400" aria-hidden="true"><?= $cat['icon'] ?></span>
                        <span class="text-xs text-[#25292e] dark:text-slate-200 font-medium text-center leading-tight"><?= $cat['label'] ?></span>
                    </button>
                    <?php endforeach;
                    ?>
                </div>
            </section>

            <!-- ===== SECTION 3: FAQ (ACCORDION) ===== -->
            <section class="bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/30 overflow-hidden">
                <div class="p-4 border-b border-outline-variant/20 flex items-center gap-2">
                    <span class="material-symbols-outlined text-primary text-[14px]" style="font-variation-settings:'FILL' 1;">quiz</span>
                    <h2 class="font-headline-sm text-on-surface font-bold text-[14px]">Pertanyaan yang Sering Diajukan</h2>
                </div>
                <div class="faq-list">
                    <?php
                    $faqRows = [
                        ['Bagaimana cara memulai course baru?', 'Buka menu <strong>Course</strong>, pilih course yang tersedia, lalu buka sesi dan materi yang ingin dipelajari. Kemajuan course ditampilkan pada halaman Course.', 'memulai_course'],
                        ['Bagaimana cara mengubah password?', 'Akun peserta memakai login terpusat DENSO. Perubahan password dilakukan melalui portal identitas perusahaan atau dengan bantuan Admin LMS.', 'akun_&_keamanan'],
                        ['Bagaimana cara mengerjakan quiz?', 'Selesaikan seluruh materi course untuk membuka Quiz Course. Jawab setiap pertanyaan dengan saksama. Quiz hanya dapat dikirim satu kali dan hasilnya tersedia di halaman Nilai.', 'quiz_&_assessment'],
                        ['Apa itu Final Assessment?', 'Final Assessment adalah evaluasi akhir dari sebuah course. Berbeda dengan quiz sesi, assessment ini mencakup seluruh materi dari semua sesi. Anda harus menyelesaikan seluruh sesi terlebih dahulu sebelum dapat mengerjakan Final Assessment.', 'quiz_&_assessment'],
                        ['Bagaimana cara melihat sertifikat?', 'Setelah menyelesaikan course dan lulus Final Assessment, sertifikat akan tersedia di halaman <strong>Riwayat</strong>. Tekan tombol <strong>"Lihat Sertifikat"</strong> pada detail course yang telah selesai. Fitur sertifikat akan aktif sepenuhnya pada versi mendatang.', 'sertifikat'],
                        ['Bagaimana cara membuka forum diskusi?', 'Buka tab <strong>Forum</strong> pada detail course untuk melihat diskusi yang tersedia. Pengiriman topik dan balasan belum aktif pada portal peserta.', 'forum_diskusi'],
                        ['Bagaimana cara menghubungi Admin?', 'Hubungi Admin LMS melalui kanal komunikasi internal resmi perusahaan. Detail kontak dikelola oleh perusahaan.', 'akun_&_keamanan'],
                        ['Bagaimana cara melaporkan masalah teknis?', 'Catat halaman, waktu, dan langkah yang memicu masalah, lalu kirimkan informasinya melalui kanal bantuan internal perusahaan.', 'pengaturan'],
                        ['Apakah data Nama dan NPK bisa diubah sendiri?', 'Tidak. Data <strong>Nama</strong> dan <strong>NPK</strong> adalah data master yang dikelola oleh Admin HR. Jika terdapat kesalahan, silakan ajukan perubahan melalui menu Bantuan atau hubungi Admin secara langsung.', 'akun_&_keamanan'],
                        ['Bagaimana cara melihat riwayat belajar?', 'Tekan menu <strong>Riwayat</strong> di navigasi bawah. Di sana Anda dapat melihat semua course yang sudah selesai, termasuk skor, tanggal selesai, dan detail sesi yang telah dipelajari.', 'memulai_course'],
                    ];
                    foreach ($faqRows as [$faqQuestion, $faqAnswer, $faqCategory]): ?>
                    <div class="faq-item border-b border-outline-variant/15 last:border-b-0" data-category="<?= $faqCategory ?>">
                        <button type="button" class="faq-toggle w-full flex items-center justify-between p-4 text-left hover:bg-surface-container/20 transition-colors group" onclick="toggleFaq(this)">
                            <span class="text-[14px] text-on-surface font-semibold pr-4 group-hover:text-primary transition-colors"><?= $faqQuestion ?></span>
                            <span class="material-symbols-outlined text-on-surface-variant/60 faq-chevron shrink-0 text-[14px]">expand_more</span>
                        </button>
                        <div class="faq-answer">
                            <div class="px-4 pb-4 text-[14px] text-on-surface-variant leading-relaxed">
                                <?= $faqAnswer ?>
                            </div>
                        </div>
                    </div>
                    <?php endforeach;
                    ?>
                </div>
            </section>

            <!-- ===== SECTION 4: PANDUAN PENGGUNAAN ===== -->
            <section class="bg-surface-container-lowest rounded-2xl shadow-sm border border-outline-variant/30 overflow-hidden">
                <div class="p-4 border-b border-outline-variant/20 flex items-center gap-2">
                    <span class="material-symbols-outlined text-primary text-[14px]" style="font-variation-settings:'FILL' 1;">menu_book</span>
                    <h2 class="font-headline-sm text-on-surface font-bold text-[14px]">Panduan Penggunaan</h2>
                </div>
                <div class="p-4 flex flex-col gap-2.5">
                    <?php
                    $guides = [
                        [
                            'icon' => 'auto_stories',
                            'title' => 'Panduan Lengkap LMS',
                            'desc' =>
                                'Pelajari semua fitur dan alur penggunaan Learning Management System secara menyeluruh.',
                        ],
                        [
                            'icon' => 'play_circle',
                            'title' => 'Cara Memulai & Menyelesaikan Course',
                            'desc' => 'Langkah demi langkah mulai dari mendaftar course hingga mendapatkan sertifikat.',
                        ],
                        [
                            'icon' => 'assignment',
                            'title' => 'Cara Mengerjakan Quiz & Final Assessment',
                            'desc' => 'Pahami jenis soal, batas waktu, dan tips mengerjakan evaluasi dengan optimal.',
                        ],
                        [
                            'icon' => 'forum',
                            'title' => 'Cara Menggunakan Forum Diskusi',
                            'desc' => 'Berdiskusi, bertanya, dan berbagi pengetahuan dengan sesama peserta learning.',
                        ],
                    ];
                    foreach ($guides as $g): ?>
                    <div role="button" tabindex="0" data-guide-title="<?= e($g['title']) ?>" data-guide-desc="<?= e($g['desc']) ?>" class="guide-card-item flex items-start gap-3 p-3.5 bg-[#f8f7f5] dark:bg-[#121212] rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] hover:border-[#d71920] transition-colors cursor-pointer group">
                        <span class="material-symbols-outlined text-[20px] text-[#666d75] dark:text-slate-400 group-hover:text-[#d71920] shrink-0 mt-0.5" aria-hidden="true"><?= $g['icon'] ?></span>
                        <div class="flex-1 min-w-0">
                            <p class="text-sm text-[#25292e] dark:text-slate-100 font-semibold group-hover:text-[#d71920] transition-colors"><?= $g['title'] ?></p>
                            <p class="text-xs text-[#666d75] dark:text-slate-400 mt-0.5 leading-relaxed"><?= $g['desc'] ?></p>
                        </div>
                        <span class="material-symbols-outlined text-[#94a3b8] group-hover:text-[#d71920] transition-colors shrink-0 mt-0.5">chevron_right</span>
                    </div>
                    <?php endforeach;
                    ?>
                </div>
            </section>

            <!-- ===== SECTION 5: LIVE CHAT ADMIN ===== -->
            <section class="bg-white dark:bg-[#1a1a1a] rounded-xl border border-[#e2dfda] dark:border-[#2e2e2e] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div class="flex items-start gap-3">
                    <span class="material-symbols-outlined text-[24px] text-[#d71920] shrink-0 mt-0.5" aria-hidden="true">chat</span>
                    <div>
                        <h2 class="text-[15px] font-bold text-[#25292e] dark:text-white">Butuh Bantuan Langsung?</h2>
                        <p class="text-[13px] text-[#666d75] dark:text-slate-400 mt-0.5">Hubungi Admin LMS secara realtime melalui jendela Live Chat.</p>
                    </div>
                </div>
                <button
                    type="button"
                    data-open-support-chat="1"
                    onclick="if (typeof window.openStudentSupportChat === 'function') window.openStudentSupportChat();"
                    class="px-4 py-2.5 rounded-lg bg-[#d71920] hover:bg-[#b9141b] text-white text-[13px] font-semibold transition-colors shrink-0 cursor-pointer"
                >
                    Mulai Live Chat Admin
                </button>
            </section>

        </div><!-- /max-w-3xl -->
    </main>

    <!-- Bottom Nav -->
    <?php include APP_ROOT . '/includes/components/DX_LMS_M_Student_Bottom_Nav.php'; ?>

    <script>
        /** Komponen antarmuka tanya-jawab yang dapat diperluas. */
        function toggleFaq(btn) {
            const item = btn.closest('.faq-item');
            const answer = item.querySelector('.faq-answer');
            const chevron = btn.querySelector('.faq-chevron');

            /** Menutup jendela informasi lainnya yang sedang terbuka. */
            document.querySelectorAll('.faq-item').forEach(fi => {
                if (fi !== item) {
                    fi.querySelector('.faq-answer')?.classList.remove('open');
                    fi.querySelector('.faq-chevron')?.classList.remove('open');
                }
            });

            answer.classList.toggle('open');
            chevron.classList.toggle('open');
        }

        /** Fitur penelusuran spesifik untuk topik panduan (FAQ). */
        document.getElementById('faqSearch')?.addEventListener('input', function() {
            const query = this.value.toLowerCase().trim();
            document.querySelectorAll('.faq-item').forEach(item => {
                const text = item.textContent.toLowerCase();
                item.style.display = (!query || text.includes(query)) ? '' : 'none';
            });
        });

        /** Mekanisme untuk menyaring direktori berdasarkan pengelompokan kategori. */
        document.querySelectorAll('.faq-category').forEach(btn => {
            btn.addEventListener('click', function() {
                const cat = this.dataset.category;

                /** Merubah mode antarmuka elemen aktif. */
                document.querySelectorAll('.faq-category').forEach(b => b.classList.remove('ring-2', 'ring-primary'));
                this.classList.add('ring-2', 'ring-primary');

                document.querySelectorAll('.faq-item').forEach(item => {
                    item.style.display = (item.dataset.category === cat) ? '' : 'none';
                });

                /** Mengarahkan kursor halaman secara otomatis ke segmen informasi. */
                document.querySelector('.faq-list')?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'nearest'
                });
            });
        });

        document.querySelectorAll('.guide-card-item').forEach(function(card) {
            card.addEventListener('click', function() {
                var title = this.getAttribute('data-guide-title') || 'Panduan Penggunaan';
                var desc = this.getAttribute('data-guide-desc') || '';
                var openModal = function(DLS) {
                    DLS && DLS.info(title, desc);
                };
                if (window.DLS) openModal(window.DLS);
                else window.addEventListener('DLSReady', function() { openModal(window.DLS); }, { once: true });
            });
        });
    </script>

</body>

</html>
