const step = (label, element, title, description, side, align) => ({ label, element, popover: { title, description, side, align } });
const toSteps = (rows) => rows.map((r) => step(r[0], r[1], r[2], r[3], r[4], r[5]));

export function normalizeRole(role) {
  const r = String(role || '').toLowerCase();
  if (r.includes('admin')) return 'admin';
  if (r.includes('teacher') || r.includes('trainer')) return 'teacher';
  if (r.includes('reviewer')) return 'reviewer';
  return 'staff';
}

export function getRoleLabel(role) {
  const r = normalizeRole(role);
  if (r === 'admin') return 'Administrator (Admin)';
  if (r === 'teacher') return 'Pengajar / Trainer (Teacher)';
  if (r === 'reviewer') return 'Peninjau Materi (Reviewer)';
  return 'Pengguna Portal Staf';
}

export function buildPageConfig(currentPath, role) {
  const r = normalizeRole(role);
  const isTeacher = r === 'teacher';

  if (currentPath === '/') {
    return {
      pageName: 'Dashboard Operasional',
      roleSummary: isTeacher
        ? 'Menampilkan statistik khusus kursus ampuan Anda, pergerakan siswa, alur materi, dan pintasan cepat.'
        : 'Menampilkan ringkasan seluruh data ekosistem LMS secara real-time, tren aktivitas, persetujuan materi, dan aksi operasional.',
      steps: toSteps([
        ['Header & Rentang Waktu', 'main header, main > div > div:first-child', '1. Ringkasan Operasional & Filter Waktu', 'Pantau tanggal hari ini dan gunakan tombol filter rentang waktu (7 Hari / 14 Hari / 30 Hari) untuk menyesuaikan cakupan seluruh grafik analitik di halaman ini.', 'bottom', 'start'],
        ['4 Kartu KPI Utama', '#tour-overview', '2. Empat Indikator Kinerja Utama (KPI)', isTeacher ? 'Pantau total kursus yang Anda ampu, total pengajuan materi Anda, materi yang sedang direview, dan jumlah peserta aktif pada kelas Anda.' : 'Pantau empat metrik utama portal: Total Kursus Aktif, Pengajuan Materi Baru, Antrean Reviewer, dan Total Pengguna Terdaftar.', 'bottom', 'start'],
        ['Grafik Tren Aktivitas', '#tour-charts', '3. Grafik Tren Aktivitas & Keterlibatan', 'Grafik interaktif yang mencatat frekuensi login pengguna, aktivitas penyelesaian sesi, dan progres materi harian dalam kurun waktu yang dipilih.', 'top', 'center'],
        ['Alur Persetujuan Materi', 'main section:nth-of-type(2) > div:last-child, main section:has(canvas):first-of-type', '4. Distribusi Status Alur Persetujuan Materi', 'Memvisualisasikan materi pada tahap Menunggu Tindakan Admin, Sedang Ditinjau Reviewer, Perlu Revisi Trainer, dan Materi Final Terbit.', 'top', 'start'],
        ['Perbandingan Kursus Teraktif', 'main section:nth-of-type(3) > div:first-child', '5. Peringkat Kursus Paling Aktif', 'Menganalisis perbandingan jumlah peserta terdaftar, peserta yang telah tuntas, dan total materi yang tersedia pada modul-modul pelatihan teratas.', 'top', 'start'],
        ['Sebaran Progres & Format Konten', 'main section:nth-of-type(3) > div:last-child', '6. Sebaran Progres Belajar & Format Materi', 'Gunakan sakelar tab "Progres / Format" untuk beralih antara grafik capaian kelulusan peserta dan keragaman format konten (Video, PDF, Teks, Link).', 'top', 'start'],
        ['Ringkasan Kursus Terbaru', 'main section:nth-of-type(4) > div:first-child', '7. Daftar Modul Kursus Terkini', 'Tabel cepat untuk melihat kode kursus, kategori (Wajib/Opsional), trainer pengampu, jumlah sesi pertemuan, dan total materi yang diterbitkan.', 'top', 'start'],
        ['Feed Aktivitas Real-Time', '#tour-recent-activity', '8. Catatan Audit Aktivitas Langsung', 'Feed pencatatan realtime yang mendeteksi setiap proses sistem (antrean background job, login staf, pengajuan materi baru, dan keputusan review).', 'top', 'start'],
        ['Panel Langkah Cepat', '#quick-actions', '9. Akses Cepat Fitur Utama', 'Pintasan satu klik untuk langsung meninjau materi, mengajukan modul, menambah pengguna, menyetujui peserta, mengelola kuis, dan memeriksa nilai.', 'top', 'end'],
      ]),
    };
  }

  if (currentPath === '/courses') {
    return {
      pageName: 'Katalog & Manajemen Course',
      roleSummary: isTeacher
        ? 'Kelola kurikulum kursus ampuan Anda, perbarui silabus sesi, dan pantau ketersediaan materi.'
        : 'Admin mengelola seluruh katalog pelatihan DENSO, menugaskan Trainer, mengatur kategori Wajib/Opsional, dan memoderasi kursus.',
      steps: toSteps([
        ['Header & Buat Course Baru', 'main header', '1. Ringkasan & Tombol Tambah Kursus', 'Menampilkan judul manajemen kursus dan tombol "+ Buat Course Baru" untuk menyiapkan modul kurikulum pelatihan baru.', 'bottom', 'start'],
        ['3 Kartu KPI Kursus', 'main section:first-of-type', '2. Ringkasan Total & Kategori Kursus', 'Pantau total kursus terdaftar, kursus berkategori Wajib (kompetensi dasar industri), dan kursus Opsional (pengembangan keahlian mandiri).', 'bottom', 'start'],
        ['Filter Kategori & Pencarian', '#courses-list', '3. Filter Kategori & Pencarian Cepat', 'Gunakan tab kategori (Semua, Wajib, Opsional) serta kolom pencarian untuk menyaring kursus berdasarkan kode modul atau judul pelatihan.', 'bottom', 'start'],
        ['Grid Kartu Kursus', '#courses-list + div, main .grid:has(article), main article', '4. Kartu Kursus & Informasi Pengampu', 'Setiap kartu menampilkan foto sampul resmi, kode unik, kategori, trainer pengampu, jumlah sesi pertemuan, dan total materi aktif.', 'top', 'start'],
        ['Aksi Kursus & Sesi Pertemuan', 'main article a, main article button', '5. Kelola Sesi Pertemuan & Opsi Kursus', 'Klik judul kursus atau tombol "Kelola Sesi" untuk masuk ke silabus sesi pertemuan. Gunakan tombol Ubah / Hapus sesuai hak akses Anda.', 'top', 'start'],
        ['Pagination Kontrol', 'nav[aria-label="Navigasi halaman"], main [class*="Pagination"]', '6. Navigasi Halaman & Jumlah Tampilan', 'Atur jumlah kartu yang ditampilkan per halaman (8, 16, 32 kursus) dan navigasi antar halaman dengan mudah.', 'top', 'center'],
      ]),
    };
  }

  if (currentPath === '/courses/new') {
    return {
      pageName: 'Buat Course Baru',
      roleSummary: isTeacher
        ? 'Trainer dapat menyusun silabus kursus baru yang otomatis terhubung ke profil pengampu Anda.'
        : 'Admin dapat mendaftarkan modul kursus baru, menentukan kategori Wajib/Opsional, dan menugaskan Trainer pengampu.',
      steps: toSteps([
        ['Formulir Registrasi Kursus', 'main form', '1. Formulir Kurikulum Pelatihan Baru', 'Lengkapi seluruh data kurikulum baru: Kode Unik (contoh: DENSO-MFG-01), Judul Kursus, Deskripsi Silabus, Kategori (Wajib/Opsional), dan Penugasan Trainer.', 'top', 'start'],
        ['Unggah Sampul & Simpan', 'main form button[type="submit"]', '2. Simpan & Mulai Mengisi Sesi', 'Tekan tombol "Simpan Course" untuk mendaftarkan modul ke database. Setelah tersimpan, Anda akan langsung diarahkan ke halaman pengelolaan sesi pertemuan.', 'top', 'end'],
      ]),
    };
  }

  if (currentPath.startsWith('/courses/view/') || currentPath.startsWith('/courses/')) {
    return {
      pageName: 'Detail Kursus & Manajemen Sesi',
      roleSummary: isTeacher
        ? 'Kelola sesi pertemuan, unggah foto sampul, dan pantau kesiapan materi pembelajaran pada kelas binaan Anda.'
        : 'Admin dapat meninjau detail silabus, mengganti penugasan Trainer, mengedit sampul, dan mengelola seluruh sesi pertemuan.',
      steps: toSteps([
        ['Banner & Sampul Kursus', 'main section:first-of-type', '1. Informasi Kurikulum & Foto Sampul', 'Menampilkan kode unik kursus, kategori pelatihan, nama trainer pengampu, dan foto sampul resmi. Klik tombol "Edit Kursus" atau "Unggah Sampul" untuk memperbarui data.', 'bottom', 'start'],
        ['Manajemen Sesi Pertemuan', '#course-sessions', '2. Daftar Sesi & Urutan Pertemuan', 'Kelola sesi pertemuan (Sesi 1, Sesi 2, dst.). Anda dapat menambahkan sesi baru, menyusun urutan materi, dan mengubah judul fokus sesi.', 'top', 'start'],
        ['Accordion Materi Pembelajaran', '#course-sessions article, #course-sessions div:has(h3)', '3. Konten Materi per Sesi', 'Buka accordion setiap sesi untuk melihat materi yang terhubung (Video MP4, Dokumen PDF, Teks Pelatihan, atau Link Interaktif). Klik judul materi untuk melihat pratinjaunya.', 'top', 'start'],
      ]),
    };
  }

  if (currentPath === '/materials') {
    return {
      pageName: 'Kelola Materi & Alur Persetujuan',
      roleSummary: isTeacher
        ? 'Trainer mengajukan materi pelatihan baru (video <= 250 MB, PDF, teks), memantau status tinjauan, dan mengirimkan revisi perbaikan.'
        : 'Admin memeriksa pra-review materi, menugaskan Reviewer independen, mengalihkan reviewer, dan menerbitkan materi final ke portal siswa.',
      steps: toSteps([
        ['Header & Ajukan Materi Baru', 'main header', '1. Header Operasional & Pengajuan Materi', isTeacher ? 'Klik tombol "+ Ajukan Materi Baru" untuk mengunggah materi pembelajaran baru (Video, Dokumen PDF, Teks Pelatihan, atau Tautan Interaktif).' : 'Admin dapat memantau antrean persetujuan materi yang diajukan oleh trainer seluruh divisi.', 'bottom', 'start'],
        ['5 Kartu Alur Status Materi', 'main section:first-of-type', '2. Ringkasan Siklus Verifikasi 5 Tahap', 'Pantau materi pada setiap tahap: Menunggu Admin, Sedang Direview, Perlu Revisi, Materi Final Terbit, dan Total Seluruh Pengajuan.', 'bottom', 'start'],
        ['Tab Filter Status & Pencarian', '#materials-submissions', '3. Tab Filter Alur & Pencarian Cepat', 'Gunakan tab status untuk menyaring antrean berdasarkan statusnya, atau gunakan kolom pencarian untuk melacak judul materi atau nama trainer.', 'bottom', 'start'],
        ['Kartu Pengajuan Materi (Klik untuk Pratinjau)', '#materials-submissions article', '4. Kartu Materi Interaktif & Media Cover', 'Klik di mana saja pada kartu materi untuk membuka modal pratinjau lengkap (pemutar video, pembaca PDF, atau teks materi). Anda juga dapat membaca catatan evaluasi reviewer di sini.', 'top', 'start'],
        ['Katalog Materi Final Terbit', '#published-materials-section', '5. Katalog Materi Final Terbit', 'Kumpulan seluruh materi yang telah diverifikasi dan disetujui, siap diakses dan dipelajari langsung oleh seluruh peserta pelatihan di portal belajar.', 'top', 'start'],
        ['Kontrol Pagination Materi', 'main [class*="Pagination"]', '6. Navigasi Halaman Materi', 'Pindah halaman antrean pengajuan atau katalog materi terbit dengan navigasi pagination yang bersih dan responsif.', 'top', 'center'],
      ]),
    };
  }

  if (currentPath === '/quizzes') {
    return {
      pageName: 'Kelola Quiz & Evaluasi Akhir',
      roleSummary: isTeacher
        ? 'Trainer menyusun butir soal pilihan ganda, batas nilai kelulusan (passing score), dan memantau percobaan siswa.'
        : 'Admin dapat meninjau seluruh paket kuis kursus, menerbitkan kuis, atau menghapus evaluasi yang sudah usang.',
      steps: toSteps([
        ['Header & Ringkasan Quiz', 'main header', '1. Manajemen Evaluasi Akhir Kursus', 'Kelola kuis pilihan ganda yang wajib diselesaikan siswa sebagai syarat kelulusan dan penerbitan sertifikat.', 'bottom', 'start'],
        ['4 Kartu KPI Evaluasi', 'main section:first-of-type', '2. Metrik Kuis, Status & Percobaan Peserta', 'Pantau total kursus terdaftar, kuis yang berstatus Terbit, kuis Draft/Belum Dibuat, dan akumulasi total percobaan pengerjaan oleh siswa.', 'bottom', 'start'],
        ['Pencarian & Filter Status', '#quizzes-list', '3. Filter Status (Terbit / Draft) & Pencarian', 'Saring kursus yang kuisnya sudah siap diuji atau yang masih berstatus draft, serta cari berdasarkan judul atau kode kursus.', 'bottom', 'start'],
        ['Kartu Quiz per Course (Klik untuk Detail)', '#quizzes-list article', '4. Kartu Quiz Interaktif & Detail Butir Soal', 'Klik pada kartu untuk membuka Modal Detail Quiz: lihat judul kuis, passing score, jumlah soal, total peserta, dan rincian opsi pilihan ganda A-D beserta kunci jawaban yang benar.', 'top', 'start'],
        ['Tombol Buat / Edit Quiz', '#quizzes-list button:has(svg)', '5. Editor Pengaturan & Soal Pilihan Ganda', 'Klik tombol "Buat Quiz" atau "Edit Quiz" untuk membuka editor: atur passing score, tulis soal, lengkapi pilihan jawaban A-D, dan tentukan opsi jawaban yang benar.', 'top', 'start'],
      ]),
    };
  }

  if (currentPath === '/grades') {
    return {
      pageName: 'Kelola Nilai & Capaian Peserta',
      roleSummary: isTeacher
        ? 'Trainer memantau progres belajar siswa pada kelas ampuan, menginput Nilai Akhir (0–100), mengekspor Excel, dan mengirim sertifikat.'
        : 'Admin dapat meninjau rekapitulasi nilai seluruh peserta lintas kursus, menginput nilai, mengekspor laporan, dan memvalidasi kelulusan.',
      steps: toSteps([
        ['Header & Ekspor Laporan Excel/CSV', 'main header', '1. Header Rekapitulasi & Ekspor Laporan', 'Gunakan tombol "Ekspor Laporan" untuk mengunduh rekapitulasi nilai seluruh peserta ke format Microsoft Excel (.xlsx) atau CSV yang siap diarsipkan ke HRD.', 'bottom', 'start'],
        ['4 Kartu KPI Nilai & Progres', 'main section:first-of-type', '2. Statistik Capaian & Rata-rata Skor', 'Pantau total baris rekap nilai, jumlah peserta yang telah menuntaskan kursus, rata-rata persentase progres belajar, dan rata-rata skor kuis.', 'bottom', 'start'],
        ['Filter Kursus & Status Kelulusan', '#grades-list', '3. Filter Kursus, Status Kelulusan & Pencarian', 'Pilih kursus spesifik dari dropdown, saring status (Course Selesai vs Sedang Berjalan), dan cari nama siswa atau NPK tertentu.', 'bottom', 'start'],
        ['Tabel Rekap Nilai Peserta (Klik Baris untuk Detail)', '#grades-list table tbody tr', '4. Baris Data Interaktif & Modal Detail Nilai', 'Klik baris siswa mana saja untuk membuka Modal Detail Nilai: periksa capaian skor kuis, progres persentase belajar, catatan feedback instruktur, dan waktu pembaruan.', 'top', 'start'],
        ['Input Nilai Akhir Instruktur', '#grades-list input[type="number"], #grades-list td:has(input)', '5. Input Langsung Nilai Akhir (0–100)', 'Ketik nilai evaluasi akhir kursus langsung pada kolom input tabel, lalu tekan tombol centang simpan untuk memperbarui nilai siswa ke sistem.', 'top', 'start'],
      ]),
    };
  }

  if (currentPath === '/certificates') {
    return {
      pageName: 'Sertifikat & Dokumen Penghargaan',
      roleSummary: isTeacher
        ? 'Trainer dapat menerbitkan dan mengirim sertifikat pelatihan digital kepada siswa yang lulus pada kelas ampuan Anda.'
        : 'Admin dapat menerbitkan sertifikat/penghargaan, mempratinjau dokumen, mengunduh arsip PDF, dan memvalidasi keabsahan nomor sertifikat.',
      steps: toSteps([
        ['Header & Kirim Sertifikat Baru', 'main > div > div:first-child', '1. Formulir Penerbitan Sertifikat / Penghargaan', 'Klik tombol "+ Kirim Sertifikat / Penghargaan" untuk memilih siswa penerima, kursus terkait, mengunggah berkas PDF/gambar, dan memasukkan nomor seri unik sertifikat.', 'bottom', 'start'],
        ['3 Kartu KPI Sertifikat', 'main .grid-cols-1.sm\\:grid-cols-3', '2. Ringkasan Dokumen Terkirim', 'Pantau total dokumen yang telah diterbitkan, total sertifikat kelulusan kursus, serta piagam penghargaan dan dokumen resmi lainnya.', 'bottom', 'start'],
        ['Pencarian & Filter Jenis Dokumen', 'main input[placeholder*="nomor sertifikat"], main select', '3. Pencarian Berkas & Filter Kategori Dokumen', 'Cari berdasarkan nama siswa, NPK, nomor sertifikat, atau saring jenis penghargaan (Sertifikat Pelatihan, Penghargaan / Apresiasi, Dokumen Resmi).', 'bottom', 'start'],
        ['Tabel Sertifikat Terbit (Klik Baris untuk Detail)', 'main table tbody tr', '4. Baris Interaktif & Modal Detail Dokumen', 'Klik baris data untuk membuka Modal Detail Dokumen: lihat nomor seri, nama siswa penerima & NPK, kursus terkait, instruktur penerbit, tanggal terbit, dan deskripsi.', 'top', 'start'],
        ['Aksi Buka, Unduh & Hapus Dokumen', 'main table td:last-child', '5. Aksi Buka File, Download PDF, dan Hapus', 'Gunakan tombol "Lihat" untuk membuka dokumen pada tab peramban baru, tombol "Unduh" untuk menyimpan berkas PDF, atau tombol "Hapus" jika terjadi kekeliruan.', 'top', 'end'],
      ]),
    };
  }

  if (currentPath === '/users') {
    return {
      pageName: 'Manajemen Pengguna & Akun',
      roleSummary: 'Admin memiliki akses penuh untuk mendaftarkan akun baru, impor massal via CSV, ekspor data, mengedit profil, dan mengatur status aktif.',
      steps: toSteps([
        ['Header & Tambah Pengguna Baru', 'main header', '1. Direktori Pengguna & Pendaftaran Akun', 'Menampilkan judul kelola pengguna dan tombol "+ Tambah Pengguna" untuk mendaftarkan akun baru satuan ke sistem LMS.', 'bottom', 'start'],
        ['4 Kartu KPI Distribusi Akun', 'main section:first-of-type', '2. Statistik Pengguna per Peran Sistem', 'Pantau jumlah total akun terdaftar, akun Siswa (Student), Pengajar (Teacher), Peninjau (Reviewer), dan Administrator.', 'bottom', 'start'],
        ['Tab Filter Role & Pencarian', '#users-list', '3. Filter Tab Peran & Pencarian Cepat', 'Beralih antara tab role (Semua, Student, Teacher, Reviewer, Admin) dan ketik NPK, nama lengkap, atau departemen pada kolom pencarian.', 'bottom', 'start'],
        ['Impor Massal & Ekspor CSV', '#add-user, main .flex.flex-wrap:has(button)', '4. Impor Massal CSV & Ekspor Data Pengguna', 'Unduh template CSV resmi, lakukan impor data ratusan karyawan sekaligus yang diproses background worker aman, atau ekspor data ke format CSV.', 'bottom', 'start'],
        ['Tabel Direktori Pengguna (Klik Baris untuk Detail)', '#users-list table tbody tr', '5. Baris Interaktif & Modal Detail Profil Lengkap', 'Klik baris pengguna mana saja untuk membuka Modal Detail Profil: lihat inisial avatar, NPK, nama lengkap, role, email, nomor HP, departemen, tanggal dibuat, dan tombol ubah.', 'top', 'start'],
        ['Aksi Ubah & Nonaktifkan Akun', '#users-list td:last-child', '6. Menu Aksi Pengguna', 'Gunakan tombol di ujung kanan baris untuk mengubah data profil, mereset kata sandi, atau menonaktifkan status akses akun.', 'top', 'end'],
      ]),
    };
  }

  if (currentPath === '/enrollments') {
    return {
      pageName: 'Persetujuan Pendaftaran Course',
      roleSummary: isTeacher
        ? 'Trainer dapat mengajukan rekomendasi pendaftaran siswa binaan agar masuk ke antrean persetujuan Admin.'
        : 'Admin meninjau permintaan akses mandiri dari siswa maupun rekomendasi Trainer, lalu menyetujui atau menolak per baris atau sekaligus.',
      steps: toSteps([
        ['Header & Ringkasan Antrean', 'main header', '1. Manajemen Persetujuan Akses Pelatihan', 'Memoderasi pendaftaran kursus karyawan sebelum peserta dapat mengakses materi pembelajaran dan kuis.', 'bottom', 'start'],
        ['3 Kartu Status Permintaan', 'main section:first-of-type', '2. Indikator Status Permintaan Pendaftaran', 'Pantau jumlah pendaftaran yang Menunggu Keputusan (Pending), Disetujui (Approved), dan Ditolak (Rejected).', 'bottom', 'start'],
        ['Formulir Rekomendasi Siswa', '#recommend-student', '3. Formulir Rekomendasi Peserta oleh Trainer', 'Trainer dapat memilih siswa dan kursus tujuan, menambahkan catatan instruktur, lalu mengirim rekomendasi agar siswa langsung didaftarkan.', 'bottom', 'start'],
        ['Tabel Permintaan (Klik Baris untuk Detail)', '#enrollments-list table tbody tr', '4. Baris Interaktif & Modal Detail Permintaan', 'Klik baris permintaan untuk membuka Modal Detail Enrollment: periksa NPK siswa, judul kursus, jalur pendaftaran, catatan pengajuan siswa, dan catatan keputusan admin.', 'top', 'start'],
        ['Tombol Aksi Setujui / Tolak', '#enrollments-list td:last-child, #enrollments-list button', '5. Eksekusi Keputusan Satuan atau Sekaligus', 'Klik tombol centang hijau untuk menyetujui atau tombol silang merah untuk menolak, atau gunakan tombol "Setujui Semua Permintaan Pending" untuk memproses massal.', 'top', 'end'],
      ]),
    };
  }

  if (currentPath === '/reviewers') {
    return {
      pageName: 'Kelola Reviewer Materi',
      roleSummary: 'Admin mengelola akun peninjau materi independen, mengirim ulang kredensial akses via email, dan mengalihkan tugas review aktif.',
      steps: toSteps([
        ['Header & Tambah Reviewer Baru', 'main header', '1. Kelola Peninjau Materi Independen', 'Klik tombol "+ Tambah Reviewer Baru" untuk mendaftarkan peninjau materi dari divisi Quality Assurance atau manajemen mutu.', 'bottom', 'start'],
        ['3 Kartu KPI Reviewer', 'main section:first-of-type', '2. Beban Kerja & Status Reviewer', 'Pantau jumlah Reviewer Aktif, Reviewer Nonaktif, dan akumulasi total tugas peninjauan materi yang telah diselesaikan.', 'bottom', 'start'],
        ['Tabel Reviewer (Klik Baris untuk Detail)', '#reviewers-list table tbody tr', '3. Baris Interaktif & Modal Detail Reviewer', 'Klik baris reviewer untuk membuka Modal Detail Reviewer: lihat nama lengkap, jabatan, departemen, email, no HP, beban review aktif, dan total riwayat review.', 'top', 'start'],
        ['Aksi Alih Tugas & Kirim Email Kredensial', '#reviewers-list td:last-child', '4. Menu Aksi Reviewer', 'Ubah profil reviewer, kirim ulang detail login via email resmi, atau gunakan fitur "Alihkan Tugas" untuk memindahkan seluruh review yang sedang pending ke reviewer lain bila reviewer berhalangan.', 'top', 'end'],
      ]),
    };
  }

  if (currentPath === '/forum') {
    return {
      pageName: 'Forum Diskusi Sesi Pelatihan',
      roleSummary: isTeacher
        ? 'Trainer mengontrol sakelar buka/tutup diskusi sesi, membuat topik arahan, dan menjawab pertanyaan siswa secara real-time.'
        : 'Admin dapat memoderasi seluruh diskusi sesi pelatihan, mengunci utas, menyembunyikan konten tidak pantas, dan membalas pesan.',
      steps: toSteps([
        ['Pemilihan Kursus & Sesi Pertemuan', 'main select, #forum-course-select', '1. Pilih Ruang Diskusi Kursus & Sesi', 'Pilih kursus dan sesi pertemuan spesifik yang ingin Anda buka atau periksa diskusinya.', 'bottom', 'start'],
        ['Sakelar Buka / Tutup Forum', 'main label:has(input[type="checkbox"])', '2. Kontrol Akses Forum Sesi', 'Aktifkan atau nonaktifkan sakelar ini. Jika ditutup, siswa hanya dapat membaca arsip diskusi tanpa bisa mengirimkan pertanyaan baru.', 'bottom', 'start'],
        ['Mulai Topik Utas Baru (WebP Image)', '#new-thread', '3. Buat Utas Baru dengan Lampiran Gambar', 'Buat topik diskusi baru lengkap dengan lampiran gambar (diagram mesin, alur SOP). Sistem otomatis mengonversi gambar ke format WebP yang efisien.', 'bottom', 'start'],
        ['Daftar Utas & Balasan Real-Time (SSE)', '#forum-threads', '4. Aliran Diskusi & Balasan Langsung', 'Setiap pertanyaan dan balasan masuk secara instan tanpa perlu memuat ulang halaman berkat integrasi Server-Sent Events (SSE).', 'top', 'start'],
        ['Tombol Moderasi Utas', '#forum-threads button:has(svg)', '5. Moderasi: Kunci, Sembunyikan, atau Hapus', 'Gunakan tombol moderasi pada utas untuk mengunci diskusi (mencegah balasan baru), menyembunyikan sementara, atau menghapus utas.', 'top', 'end'],
      ]),
    };
  }

  if (currentPath === '/notifications') {
    return {
      pageName: 'Pusat Notifikasi & Siaran Pengumuman',
      roleSummary: isTeacher
        ? 'Trainer dapat mengirim pengingat belajar kepada peserta pada kursus binaan Anda.'
        : 'Admin dapat menyiarkan pengumuman broadcast ke seluruh peran atau checklist anggota spesifik beserta popup modal dan email outbox.',
      steps: toSteps([
        ['Header & Kirim Notifikasi Baru', 'main header', '1. Pusat Komunikasi & Pengumuman', 'Menampilkan penghitung notifikasi belum dibaca dan tombol "+ Kirim Notifikasi" untuk membuat siaran baru.', 'bottom', 'start'],
        ['Formulir Target Audiens & Checklist Anggota', 'main header button:has(svg)', '2. Kirim ke Peran atau Checklist Anggota Spesifik', 'Pilih target berdasarkan Peran (Siswa, Teacher, Admin) ATAU pilih anggota spesifik melalui checklist interaktif lengkap dengan peninjauan detail profil anggota.', 'bottom', 'start'],
        ['Opsi Lampiran WebP, Popup Modal & Email', 'main [role="dialog"]', '3. Lampiran Gambar WebP & Opsi Darurat', 'Sertakan foto pengumuman (otomatis dikonversi ke WebP). Anda dapat mencentang "Munculkan Popup Modal" agar pengumuman langsung tampil di layar siswa, atau "Kirim melalui Email".', 'top', 'start'],
        ['Filter Tab Kategori Notifikasi', 'main div:has(button[role="tab"])', '4. Tab Kategori Pemberitahuan', 'Saring notifikasi berdasarkan kategori: Semua, Belum Dibaca, Penting, Pengumuman, Course, Forum, atau Sistem.', 'bottom', 'start'],
        ['Daftar Notifikasi (Klik Kartu untuk Popup Detail)', '#notifications-list article', '5. Kartu Notifikasi & Modal Detail Lengkap', 'Klik kartu notifikasi mana saja untuk membuka Modal Detail Pengumuman lengkap dengan pratinjau gambar resolusi tinggi dan isi pesan resmi.', 'top', 'start'],
        ['Tandai Semua Dibaca & Hapus Riwayat', '#notifications-list header, main .flex:has(button[variant="outline"])', '6. Pemeliharaan Riwayat Pesan', 'Gunakan tombol "Tandai Semua Dibaca" untuk membersihkan tanda pesan baru, atau "Hapus Riwayat" untuk mengosongkan arsip notifikasi lama.', 'top', 'end'],
      ]),
    };
  }

  if (currentPath === '/activity') {
    return {
      pageName: 'Log Aktivitas & Antrean Job Real-Time',
      roleSummary: 'Pantau audit jejak operasi seluruh pengguna portal dan progres eksekusi background worker secara transparan dan realtime.',
      steps: toSteps([
        ['Header & Segarkan Log', 'main header', '1. Pemantauan Log Audit Sistem', 'Tekan tombol "Segarkan" untuk mengambil pembaruan log aktivitas terbaru dari server secara instan.', 'bottom', 'start'],
        ['4 Kartu KPI Log Aktivitas', 'main section:first-of-type', '2. Statistik Aktivitas & Keberhasilan Job', 'Pantau total catatan log, aktivitas hari ini, jumlah antrean background job yang berhasil, dan catatan kendala/kegagalan sistem.', 'bottom', 'start'],
        ['Tab Filter Status & Tipe Kejadian', '#activity-list', '3. Filter Status (Semua / Job / Gagal / Berhasil)', 'Gunakan tab filter untuk mengisolasi kendala sistem atau memeriksa nomor antrean job latar belakang, serta filter dropdown jenis aktivitas.', 'bottom', 'start'],
        ['Daftar Log Aktivitas (Klik Baris untuk Detail)', '#activity-list article', '4. Baris Interaktif & Modal Detail Log Sistem', 'Klik baris aktivitas mana saja untuk membuka Modal Detail Log: periksa ID log, nomor antrean job, nama operator & NPK, target item, timestamp, dan pesan error/log lengkap.', 'top', 'start'],
      ]),
    };
  }

  if (currentPath === '/roles') {
    return {
      pageName: 'Role & Hak Akses Modular (RBAC)',
      roleSummary: 'Eksklusif Admin: konfigurasikan 31 izin granular per modul, terapkan preset instan, bandingkan pada matriks, dan periksa jejak audit keamanan.',
      steps: toSteps([
        ['Pilihan Role & Sakelar Login Staf', '#roles-overview', '1. Pemilihan Peran & Sakelar Portal Staf', 'Pilih role yang ingin diatur (Student, Teacher, Reviewer, Admin), serta aktif/nonaktifkan izin masuk ke Portal Staf Pengelola bagi role tersebut.', 'bottom', 'start'],
        ['Editor 31 Izin Akses Granular', '#roles-editor-panel', '2. Panel 31 Izin Modular per Modul', 'Sesuaikan hak akses spesifik per modul: Dashboard, Kursus, Materi, Kuis, Nilai, Forum, Notifikasi, Pengguna, Reviewer, hingga Backup. Gunakan tombol preset cepat untuk konfigurasi standar.', 'top', 'start'],
        ['Matriks Perbandingan & Log Audit', 'button:has-text("Matriks"), [role="tab"]:last-child', '3. Matriks Perbandingan & Riwayat Perubahan', 'Buka tab Matriks Hak Akses untuk membandingkan izin seluruh role secara berdampingan, atau tinjau tab Riwayat Audit untuk melihat siapa admin yang mengubah hak akses.', 'top', 'center'],
      ]),
    };
  }

  if (currentPath === '/settings/api') {
    return {
      pageName: 'Pengaturan API & Sinkronisasi MySQL',
      roleSummary: 'Eksklusif Admin: kelola alamat endpoint API bersama, jalankan uji koneksi server, dan pantau sinkronisasi database MySQL Student.',
      steps: toSteps([
        ['Endpoint API Bersama & Tes Server', 'main section:first-of-type', '1. Konfigurasi Endpoint API & Uji Server', 'Tentukan URL dasar layanan backend bersama, simpan konfigurasi, lalu klik "Tes Koneksi" untuk memastikan server online dan merespons dengan cepat.', 'bottom', 'start'],
        ['Sinkronisasi Dua Arah MySQL Student', 'main section:last-of-type', '2. Status Sinkronisasi MySQL Student', 'Pantau status background worker yang menyelaraskan data kursus, modul, dan progres siswa antara SQL Server dan MySQL Student. Klik "Sinkronkan Sekarang" untuk memicu sinkronisasi manual.', 'top', 'start'],
      ]),
    };
  }

  if (currentPath === '/settings/backup') {
    return {
      pageName: 'Pencadangan Data Sistem (Backup)',
      roleSummary: 'Eksklusif Admin: unduh berkas cadangan JSON untuk 14 kelompok tabel resmi DENSO LMS dengan perlindungan integritas.',
      steps: toSteps([
        ['Pilihan 14 Dataset Tabel Resmi', 'main section:first-of-type', '1. Pilih Dataset yang Ingin Dicadangkan', 'Centang dataset tabel yang ingin dicadangkan (Pengguna, Kursus, Sesi, Materi, Kuis, Nilai, Enrollment, Log, Konfigurasi RBAC), lalu klik Unduh Backup JSON.', 'bottom', 'start'],
        ['Pintasan Pemulihan Data (Restore)', 'main section:last-of-type', '2. Menu Pemulihan Data Cadangan', 'Buka menu Pemulihan Data jika Anda perlu mengembalikan database dari berkas JSON cadangan yang telah dibuat sebelumnya.', 'top', 'start'],
      ]),
    };
  }

  if (currentPath === '/settings/backup/restore') {
    return {
      pageName: 'Pemulihan Data Cadangan (Restore)',
      roleSummary: 'Eksklusif Admin: unggah berkas JSON cadangan resmi untuk memulihkan data dengan validasi keamanan daftar putih tabel terenkripsi.',
      steps: toSteps([
        ['Unggah Berkas Backup JSON', 'main form, main label:has(input[type="file"])', '1. Unggah Berkas JSON Cadangan', 'Pilih berkas JSON hasil ekspor backup resmi DENSO LMS. Sistem secara ketat memeriksa integritas struktur data sebelum proses pemulihan dimulai.', 'bottom', 'start'],
        ['Validasi & Eksekusi Pemulihan', 'main button[type="submit"]', '2. Konfirmasi & Pulihkan Database', 'Tekan tombol "Pulihkan Data". Data yang dipulihkan akan diselaraskan secara aman tanpa merusak integritas foreign key sistem.', 'top', 'end'],
      ]),
    };
  }

  if (currentPath === '/support-chat') {
    return {
      pageName: 'Pusat Bantuan (Live Chat Help)',
      roleSummary: 'Admin memantau pertanyaan masuk dari widget Live Chat siswa dan memberikan solusi teknis secara real-time.',
      steps: toSteps([
        ['Antrean Percakapan Siswa', 'main aside', '1. Daftar Percakapan & Status Online', 'Pilih nama siswa di panel kiri untuk membuka riwayat pesan. Titik hijau menandakan siswa sedang aktif berada di portal belajar.', 'right', 'start'],
        ['Ruang Obrolan & Balas Pesan', 'main section', '2. Panel Balasan Real-Time & Riwayat Obrolan', 'Ketik pesan balasan dan tekan Kirim untuk menjawab pertanyaan siswa secara langsung, atau gunakan tombol bersihkan obrolan bila kendala telah selesai.', 'left', 'start'],
      ]),
    };
  }

  if (currentPath === '/help') {
    return {
      pageName: 'Pusat Panduan & Bantuan DENSO LMS',
      roleSummary: 'Dokumentasi operasional terpadu yang memandu seluruh prosedur pembelajaran, evaluasi, administrasi, dan tanya jawab (FAQ).',
      steps: toSteps([
        ['Header & Tur Interaktif', 'main header', '1. Pusat Dokumentasi Terpadu', 'Gunakan tombol "Mulai Tur Interaktif Halaman" untuk mendapatkan panduan visual langkah demi langkah pada setiap halaman portal.', 'bottom', 'start'],
        ['Pencarian Dokumentasi & Prosedur', 'main .border:has(input[type="text"]), main input[placeholder*="panduan"]', '2. Pencarian Instan Solusi Kendala', 'Ketik modul yang ingin dipelajari (misal: "Course", "Materi", "Quiz", "Nilai", "Sertifikat", "RBAC") untuk langsung menemukan panduannya.', 'bottom', 'start'],
        ['Filter Peran Pengguna', 'main .flex:has(button)', '3. Filter Panduan Berdasarkan Peran', 'Saring panduan khusus untuk Administrator, Teacher/Trainer, Reviewer Materi, atau Student/Siswa.', 'bottom', 'start'],
        ['Daftar Accordion Panduan Modul', '#overview', '4. Panduan Prosedur Langkah demi Langkah', 'Buka modul yang diinginkan untuk membaca uraian tahapan, alur kerja, dan tips operasional sistem secara gamblang.', 'top', 'start'],
        ['Tanya Jawab yang Sering Diajukan (FAQ)', '#faq', '5. Tanya Jawab Cepat (FAQ)', 'Kumpulan jawaban atas pertanyaan operasional yang paling sering ditanyakan mengenai batas file video, sertifikat, dan akun.', 'top', 'start'],
      ]),
    };
  }

  return { pageName: 'Halaman Portal LMS', roleSummary: `Anda masuk sebagai ${getRoleLabel(role)}.`, steps: [] };
}

