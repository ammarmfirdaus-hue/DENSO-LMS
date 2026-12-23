// Static guided-tour metadata and step definitions for the Student portal.
(function() {
    'use strict';

    function step(label, element, title, description, side, align) {
        return { label: label, element: element, popover: { title: title, description: description, side: side, align: align } };
    }
    function toSteps(rows) {
        return rows.map(function(r) { return step(r[0], r[1], r[2], r[3], r[4], r[5]); });
    }

    var PAGE_META = {
        'beranda': {
            title: 'Beranda Siswa',
            summary: 'Pantau ringkasan progres belajar Anda, cari kursus aktif, lalu tekan Lanjutkan Belajar untuk langsung masuk ke ruang materi.'
        },
        'courses': {
            title: 'Katalog Course',
            summary: 'Jelajahi seluruh pelatihan Wajib & Pilihan, saring kategori, buka materi belajar, atau ajukan permintaan akses (enrollment).'
        },
        'course-detail': {
            title: 'Ruang Belajar & Detail Course',
            summary: 'Pelajari materi tiap sesi secara berurutan hingga 100%, kerjakan evaluasi Quiz, berdiskusi di Forum, dan pantau Capaian Anda.'
        },
        'course-access': {
            title: 'Permintaan Akses Course',
            summary: 'Periksa status persetujuan akses kursus Anda dan kirim pengajuan enrollment ke Admin.'
        },
        'filters': {
            title: 'Pencarian & Filter Course',
            summary: 'Cari kursus berdasarkan kata kunci, reset filter, dan urutkan daftar pelatihan.'
        },
        'nilai': {
            title: 'Buku Nilai Saya',
            summary: 'Lihat rekapitulasi progres materi (%) dan nilai evaluasi Quiz pada seluruh kursus yang Anda ikuti.'
        },
        'riwayat': {
            title: 'Riwayat Belajar & Sertifikat',
            summary: 'Unduh berkas PDF Sertifikat & Penghargaan resmi serta tinjau ulang kursus yang telah Anda selesaikan.'
        },
        'riwayat-detail': {
            title: 'Detail Riwayat Pelatihan',
            summary: 'Tinjau kembali materi, aktivitas belajar, dan hasil evaluasi pada kursus yang sudah tuntas.'
        },
        'notifikasi': {
            title: 'Kotak Masuk Notifikasi',
            summary: 'Baca pengumuman resmi dari Admin/Pengajar, saring berdasarkan tanggal, dan tandai pesan sudah dibaca.'
        },
        'forum': {
            title: 'Forum Diskusi Sesi',
            summary: 'Buat topik pertanyaan baru, lampirkan gambar pendukung, beri tanda suka, dan ikuti balasan diskusi secara langsung.'
        },
        'profil': {
            title: 'Profil & Pengaturan Siswa',
            summary: 'Lihat identitas karyawan, ubah tema tampilan (Normal/Gelap), buka Pusat Bantuan FAQ & Live Chat, atau keluar akun.'
        },
        'profil-detail': {
            title: 'Detail Identitas Karyawan',
            summary: 'Periksa data NPK, nama, email, dan departemen Anda, atau hubungi Admin melalui Live Chat jika ada perubahan data.'
        },
        'profil-pengaturan': {
            title: 'Pengaturan Akun',
            summary: 'Kelola preferensi tampilan dan pengaturan akun Portal Siswa Anda.'
        },
        'profil-bantuan': {
            title: 'Pusat Bantuan FAQ & Live Chat',
            summary: 'Cari jawaban cepat pada daftar FAQ atau berkomunikasi langsung dengan Admin melalui Live Chat.'
        }
    };

    var STUDENT_GUIDES = {
        'beranda': toSteps([
            ['Navigasi Utama Siswa', '#bottomNavBar', '1. Menu Navigasi Portal Siswa', 'Gunakan menu ini untuk berpindah antara Dashboard, My Courses, Katalog, Nilai, Riwayat, Notifikasi, dan Profil.', 'responsive-nav', 'start'],
            ['Statistik & Grafik Progres Belajar', 'section[aria-label="Statistik Belajar"]', '2. Statistik Progres (Interaktif)', 'Pantau progres tiap course lewat grafik batang dan ringkasan status. Klik batang course untuk langsung membuka materi.', 'bottom', 'start'],
            ['Daftar Course Saya', '[data-api-course-list]', '3. Daftar Course & Progres', 'Pantau jumlah modul yang sudah selesai pada tiap course dan klik untuk mulai atau melanjutkan belajar.', 'top', 'center'],
            ['Progres & Jadwal Hari Ini', 'main aside', '4. Progres Keseluruhan & Pintasan', 'Pantau total persentase modul selesai, tanggal hari ini, dan akses cepat ke Katalog, Nilai, dan Riwayat.', 'left', 'start']
        ]),
        'courses': toSteps([
            ['Pencarian & Filter', '.dls-course-list-heading', '1. Pencarian & Filter Kategori Course', 'Cari judul kursus atau gunakan filter Semua, Pilihan, dan Wajib untuk menemukan pelatihan yang sesuai dengan kebutuhan Anda.', 'bottom', 'start'],
            ['Chip Kategori Cepat', '#chip-container', '2. Filter Cepat Status & Kategori', 'Pilih chip kategori untuk menyaring daftar katalog kursus secara instan tanpa memuat ulang halaman.', 'bottom', 'start'],
            ['Kartu Katalog Course', '#course-results', '3. Daftar Kartu Katalog Course', 'Setiap kartu menampilkan kategori, jumlah materi, dan status akses. Klik kursus untuk membuka ruang belajar atau mengajukan permintaan akses.', 'top', 'center']
        ]),
        'course-detail': toSteps([
            ['Banner & Identitas Course', '.dls-course-hero', '1. Banner & Identitas Course', 'Menampilkan foto sampul, judul pelatihan, kategori, serta nama trainer pengampu pada kursus ini.', 'bottom', 'start'],
            ['Progres Belajar (Gate 100%)', '.dls-course-summary', '2. Ringkasan Progres Belajar', 'Menampilkan persentase materi yang sudah Anda selesaikan. Pastikan mencapai 100% agar evaluasi Quiz dapat dibuka.', 'bottom', 'start'],
            ['Tab Materi, Quiz & Forum', '.dls-course-tabs', '3. Tab Materi, Quiz, Forum, Riwayat & Capaian', 'Coba klik tab untuk berpindah antara ruang baca/tonton Materi, pengerjaan Quiz, Forum diskusi sesi, Riwayat, dan Capaian Anda.', 'bottom', 'center']
        ]),
        'course-access': toSteps([
            ['Form Permintaan Akses', '.dls-access-layout', 'Formulir Permintaan Akses (Enrollment)', 'Lihat status persetujuan akses kursus Anda saat ini, tulis alasan pengajuan bila diperlukan, lalu kirim permintaan ke Admin.', 'top', 'start']
        ]),
        'filters': toSteps([
            ['Input Pencarian & Reset', '#courseSearch', '1. Pencarian & Reset Filter', 'Ketik kata kunci judul atau topik pelatihan untuk menyaring katalog, atau tekan Reset untuk mengembalikan semua filter.', 'bottom', 'start'],
            ['Urutkan Hasil', '#sort-select', '2. Urutkan Hasil Pencarian', 'Atur urutan tampilan kursus sesuai preferensi Anda sebelum memilih pelatihan.', 'bottom', 'end'],
            ['Daftar Hasil', '#course-results', '3. Daftar Hasil Pelatihan', 'Menampilkan seluruh kursus yang cocok dengan kriteria pencarian dan filter Anda.', 'top', 'start']
        ]),
        'nilai': toSteps([
            ['Pencarian Nilai', 'main section:first-of-type', '1. Pencarian & Ringkasan Nilai Saya', 'Gunakan kolom pencarian untuk mencari nama kursus tertentu dan melihat ringkasan nilai evaluasi Anda.', 'bottom', 'start'],
            ['Tabel Rekap Nilai', '.dls-grade-table-scroll', '2. Tabel Rekapitulasi Nilai Quiz & Progres', 'Menampilkan daftar kursus, persentase penyelesaian materi, skor evaluasi quiz, serta status kelulusan Anda.', 'top', 'center']
        ]),
        'riwayat': toSteps([
            ['Panel Sertifikat PDF', '#student-certificates-section', '1. Panel Sertifikat & Penghargaan Diterima', 'Seluruh sertifikat resmi yang dikirim oleh Pengajar atau Admin muncul di sini dan dapat langsung Anda lihat atau unduh dalam format PDF.', 'bottom', 'start'],
            ['Daftar Riwayat Selesai', '#course-results', '2. Daftar Riwayat Pelatihan Selesai', 'Menampilkan daftar kursus yang telah Anda selesaikan. Klik detail riwayat untuk melihat kembali materi, capaian, dan aktivitas belajar.', 'top', 'start']
        ]),
        'riwayat-detail': toSteps([
            ['Detail Kursus Selesai', '.dls-course-hero', '1. Detail Kursus Selesai', 'Menampilkan informasi utama kursus yang telah Anda tuntaskan.', 'bottom', 'start'],
            ['Tab Tinjauan Riwayat', '.dls-course-tabs', '2. Tab Tinjauan Materi, Aktivitas & Capaian', 'Gunakan tab ini untuk meninjau ulang materi, riwayat aktivitas belajar, maupun ringkasan hasil evaluasi pada kursus tersebut.', 'bottom', 'center']
        ]),
        'notifikasi': toSteps([
            ['Filter & Tandai Dibaca', '#notificationSearch', '1. Pencarian, Filter Tanggal & Tandai Dibaca', 'Cari pengumuman berdasarkan kata kunci atau tanggal, lalu gunakan tombol Tandai Semua Dibaca untuk membersihkan notifikasi yang belum dibaca.', 'bottom', 'start'],
            ['Daftar Pengumuman', '#studentNotifications', '2. Daftar Pengumuman & Pengingat Belajar', 'Menampilkan pesan resmi dari Admin dan Pengajar mengenai kelas baru, pengingat evaluasi, atau pembaruan sistem.', 'top', 'start']
        ]),
        'forum': toSteps([
            ['Buat Topik / Balasan', 'main form, #forum-title', '1. Buat Topik atau Kirim Balasan Diskusi', 'Ajukan pertanyaan terkait materi sesi kepada pengajar atau rekan peserta lainnya, lengkap dengan dukungan lampiran gambar.', 'bottom', 'start'],
            ['Daftar Utas Diskusi', '[data-forum-view], main section', '2. Daftar Topik & Utas Percakapan', 'Baca pembahasan yang sudah dibuat di sesi ini, berikan tanda suka (like), dan ikuti balasan secara langsung.', 'top', 'start']
        ]),
        'profil': toSteps([
            ['Kartu Identitas Akun', 'main section:first-of-type', '1. Kartu Identitas & Ringkasan Akun', 'Menampilkan nama, NPK karyawan, dan status akun Anda pada DENSO Learning Portal.', 'bottom', 'start'],
            ['Menu Detail & Bantuan', 'main section:nth-of-type(2)', '2. Menu Detail Profil, Pengaturan & Pusat Bantuan', 'Buka Detail Profil untuk melihat data lengkap karyawan, Pengaturan untuk preferensi akun, atau Pusat Bantuan & FAQ untuk menghubungi Admin.', 'top', 'start'],
            ['Tema & Keluar Akun', '#btn-toggle-tema-profil, #btn-keluar', '3. Pengaturan Tema Tampilan & Keluar Akun', 'Ubah tema tampilan antara mode Normal dan Gelap (Dark Mode), atau tekan Keluar untuk mengakhiri sesi login Anda dengan aman.', 'top', 'start']
        ]),
        'profil-detail': toSteps([
            ['Identitas Karyawan', 'main section:first-of-type', '1. Informasi Identitas Karyawan', 'Menampilkan data NPK, nama lengkap, email, departemen, dan jabatan Anda yang terdaftar di sistem.', 'bottom', 'start'],
            ['Tombol Hubungi Admin', '#btnProfilHubungiAdmin, main section:last-of-type', '2. Bantuan & Hubungi Admin', 'Apabila terdapat perbedaan data akun atau kendala akses pelatihan, gunakan tombol Hubungi Admin untuk membuka Live Chat bantuan.', 'top', 'start']
        ]),
        'profil-pengaturan': toSteps([
            ['Preferensi Akun', 'main section:first-of-type', 'Pengaturan Preferensi Akun Siswa', 'Atur preferensi tampilan dan konfigurasi akun Anda pada halaman pengaturan ini.', 'top', 'start']
        ]),
        'profil-bantuan': toSteps([
            ['Pencarian FAQ', '#faqSearch', '1. Pencarian Pertanyaan Umum (FAQ)', 'Ketik kata kunci kendala Anda (misalnya login, quiz, materi, atau sertifikat) untuk menemukan solusi cepat.', 'bottom', 'start'],
            ['Daftar Topik FAQ', 'main section:nth-of-type(2)', '2. Daftar Panduan & Jawaban FAQ', 'Klik setiap topik pertanyaan untuk membaca langkah penyelesaian masalah secara mandiri.', 'top', 'start'],
            ['Live Chat Admin', 'main section:last-of-type', '3. Pusat Bantuan & Live Chat Admin', 'Jika kendala belum terjawab di FAQ, gunakan layanan Live Chat Admin untuk berkomunikasi langsung dengan tim pengelola LMS.', 'top', 'start']
        ])
    };

    window.DLS_STUDENT_GUIDE_DATA = {
        PAGE_META: PAGE_META,
        STUDENT_GUIDES: STUDENT_GUIDES,
        step: step
    };
})();

