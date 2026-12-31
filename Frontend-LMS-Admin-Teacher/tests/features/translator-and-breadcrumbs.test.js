import { lookupDict, translateRaw } from '../../src/utils/i18n/translator';
import { buildHeaderBreadcrumbs } from '../../src/layouts/utils/breadcrumbs';

describe('i18n translator', () => {
  test('lookupDict handles exact, case-insensitive, uppercase, punctuation, and misses', () => {
    expect(lookupDict('Simpan')).toBeTruthy();
    expect(lookupDict('SIMPAN')).toBe(lookupDict('Simpan').toUpperCase());
    expect(lookupDict('simpan')).toBeTruthy();
    expect(lookupDict('Simpan!')).toBe(`${lookupDict('Simpan')}!`);
    expect(lookupDict('ZZZ_NONEXISTENT_KEY_12345')).toBeNull();
  });

  test('translateRaw handles empty, oversized, dictionary, and dynamic pattern rules', () => {
    expect(translateRaw('')).toBeNull();
    expect(translateRaw('   ')).toBeNull();
    expect(translateRaw('a'.repeat(501))).toBeNull();

    const samples = [
      ['Halo, Budi', 'Hello, Budi'],
      ['Menampilkan 10 dari 25 pengguna', 'Showing 10 of 25 users'],
      ['Total 12 course terdaftar', '12 total courses registered'],
      ['3 pesan belum dibaca', '3 unread messages'],
      ['Menampilkan sampai 50 notifikasi terakhir.', 'Showing up to 50 latest notifications.'],
      ['Departemen (5)', 'Departments (5)'],
      ['Jabatan / Posisi (4)', 'Positions (4)'],
      ['Penempatan Plant (2)', 'Plant Placements (2)'],
      ['Selesai / 10 Peserta', 'Completed / 10 Learners'],
      ['5 soal Post Test', '5 Post Test questions'],
      ['8 konten materi', '8 material items'],
      ['4 topik diskusi', '4 discussion topics'],
      ['7 balasan', '7 replies'],
      ['2 sesi aktif', '2 active sessions'],
      ['9 materi terbit', '9 published materials'],
      ['15 peserta aktif', '15 active learners'],
      ['UBAH TEACHER', 'CHANGE INSTRUCTOR'],
      ['Semua (20)', 'All (20)'],
      ['4 menunggu', '4 pending'],
      ['2 ujian dipilih', '2 exams selected'],
      ['3/5 dipilih', '3/5 selected'],
      ['Publikasikan (3)', 'Release (3)'],
      ['Kelola Post Test (10 soal)', 'Manage Post Test (10 questions)'],
      ['Target: Semua Student', 'Target: All Students'],
      ['Teacher: Budi', 'Instructor: Budi'],
      ['Dari HRD', 'From HRD'],
      ['Halaman 2 dari 5', 'Page 2 of 5'],
      ['25 / hal', '25 / page'],
      ['Sesi 3', 'Session 3'],
      ['Menunggu Reviewer: Citra', 'Awaiting Reviewer: Citra'],
      ['Draft · Belum diajukan ke Reviewer', 'Draft — Not submitted to Reviewer yet'],
      ['3 hari yang lalu', '3 days ago'],
      ['2 jam yang lalu', '2 hours ago'],
      ['15 menit yang lalu', '15 minutes ago'],
      ['Daftar Course (6)', 'Course List (6)'],
      ['Ujian (4)', 'Exams (4)'],
      ['Total 6 course', '6 total courses'],
      ['6 Course', '6 Courses'],
      ['Sesi 1 · Pengantar', 'Session 1 · Pengantar'],
      ['ISO 9001 (2 berjalan)', 'ISO 9001 (2 in progress)'],
      ['3 Wajib · 2 Pilihan', '3 Mandatory · 2 Optional'],
      ['10 materi terpublikasi', '10 published materials'],
      ['Nilai 85.5', 'Score 85.5'],
      ['3 selesai dari 5 Aktivitas', '3 completed of 5 Activities'],
      ['12 kejadian', '12 events'],
      ['2 course menunggu persetujuan reviewer', '2 courses awaiting reviewer approval'],
      ['3 permintaan akses course →', '3 course access requests →'],
      ['5 permintaan', '5 requests'],
      ['1 hari lalu', '1 day ago'],
      ['2 hari lalu', '2 days ago'],
      ['1 jam lalu', '1 hour ago'],
      ['1 menit lalu', '1 minute ago'],
      ['2 selesai dari 4', '2 completed of 4'],
      ['12 Des 2026, 09:00', '12 Dec 2026, 09:00'],
      ['3 Terbit', '3 Issued'],
      ['4 dinilai', '4 graded'],
      ['8/10 benar', '8/10 correct'],
      ['Antrean #abc-1 · 50%', 'Queue #abc-1 · 50%'],
      ['Antrean #abc-1', 'Queue #abc-1'],
      ['Tampilkan antrean abc-1, progres 75%', 'Show queue #abc-1, progress 75%'],
      ['2 dari 5 diproses', '2 of 5 processed'],
      ['Seluruh 5 item berhasil selesai.', 'All 5 item(s) completed successfully.'],
      ['Selesai (1 kendala, 4 berhasil).', 'Completed (1 failed, 4 succeeded).'],
      ['4 berhasil · 1 gagal', '4 succeeded · 1 failed'],
      ['Otomatis hilang 5d', 'Auto-hides in 5s'],
      ['Sedang diproses: Impor user', 'Processing: Impor user'],
      ['Daftar Antrean (2)', 'Active Queues (2)'],
      ['Riwayat Selesai (8)', 'Completed History (8)'],
      ['Menu "XYZ" tidak ditemukan', 'Menu "XYZ" not found'],
      ['Bagian Halaman 2', 'Page Section 2'],
      ['5 pilihan tersedia', '5 options available'],
      ['Cari pengguna...', 'Search users...'],
      ['Cari arsip lama...', 'Search arsip lama...'],
      ['Semua Course (10)', 'All Courses (10)'],
      ['Lulus 100% (4)', '100% Passed (4)'],
      ['Terkirim (6)', 'Sent (6)'],
      ['3 Dokumen Terbit', '3 Issued Documents'],
      ['Pratinjau gambar: logo.png', 'Image preview: logo.png'],
      ['7 hari terakhir', 'Last 7 Days'],
      ['13 hari', '13 days'],
      ['Log Antrean & Job (4)', 'Queue & Job Logs (4)'],
      ['Kendala / Gagal (1)', 'Issues / Failed (1)'],
      ['Berhasil (9)', 'Succeeded (9)'],
      ['Diekspor pada 30 Des 2026', 'Exported on 30 Des 2026'],
      ['Admin Online (2)', 'Admins Online (2)'],
      ['Pilih Semua (10)', 'Select All (10)'],
      ['Hapus Terpilih (3)', 'Delete Selected (3)'],
      ['Hapus 2 Akun Permanen?', 'Delete 2 Account(s) Permanently?'],
      ['Hapus 3 Course Terpilih', 'Delete 3 Course Selected'],
      ['Citra (2 tugas aktif)', 'Citra (2 active tasks)'],
      ['4 aktif', '4 active'],
      ['Daftar Sesi Materi (3 Sesi)', 'Lesson Sessions (3 Sessions)'],
      ['Dikirim oleh Budi', 'Submitted by Budi'],
      ['Auto-Submit (3 Pelanggaran)', 'Auto-Submit (3 Violations)'],
      ['Benar (+10)', 'Correct (+10)'],
      ['Edit Soal #2', 'Edit Question #2'],
      ['Ketik jawaban opsi A...', 'Type option A answer...'],
      ['Tandai opsi 1 sebagai jawaban benar', 'Mark option 1 as correct answer'],
      ['Hapus opsi 2', 'Remove option 2'],
      ['Daftar Pertanyaan (5)', 'Questions (5)'],
      ['Kelola Soal Pretest (4)', 'Manage Pretest (4) Questions'],
      ['Unduh Semua Data (7)', 'Download All Data (7)'],
      ['2 role belum disimpan', '2 role(s) with unsaved changes'],
      ['Setujui Semua (3)', 'Approve All (3)'],
      ['Status: Aktif (Siap Review)', 'Status: Active (Ready for Review)'],
      ['Status: Draft (disembunyikan dari Reviewer & Student)', 'Status: Draft (hidden from Reviewer & Student)'],
      ['Tiap 30 detik', 'Every 30 seconds'],
      ['5 student aktif', '5 active students'],
      ['Anda tidak dapat menghapus akun sendiri.', 'You cannot delete your own account.'],
      ['Anda tidak dapat menonaktifkan akun sendiri.', 'You cannot deactivate your own account.'],
      ['5 soal berhasil diimpor (Total Skor 100).', '5 question(s) successfully imported (Total Score 100).'],
      [
        '5 soal berhasil ditambahkan ke daftar (Total Skor 100).',
        '5 question(s) successfully added (Total Score 100).',
      ],
      ['5 soal berhasil dimuat (Total Skor 100).', '5 question(s) successfully loaded (Total Score 100).'],
      ['Backup gagal (HTTP 500).', 'Backup failed (HTTP 500).'],
      ['Backend memberi HTTP 503.', 'Backend returned HTTP 503.'],
      ['4 menit baca', '4 min read'],
      ['4 menit tonton', '4 min watch'],
      ['Pretest aktif dengan 5 soal (KKM 75).', 'Pre-Test active with 5 questions (Pass 75).'],
      ['3 Sesi · 9 Materi', '3 Sessions · 9 Materials'],
      ['2/4 syarat', '2 / 4 requirements'],
      ['Wajib · 3 Sesi Diskusi', 'Mandatory · 3 Discussion Sessions'],
      ['+5 lagi', '+5 more'],
      ['Notifikasi baru · 3', 'New notifications · 3'],
      ['Aktivitas baru · 2', 'New activities · 2'],
      [
        'DENSO Learning Management System · Kode Status HTTP 404',
        'DENSO Learning Management System · HTTP Status Code 404',
      ],
      ['Agu 2026', 'Aug 2026'],
      ['Aktifkan Simpan untuk Admin', 'Enable Save for Admin'],
      ['Nonaktifkan Simpan untuk Teacher', 'Disable Save for Instructor'],
      ['Simpan untuk Reviewer', 'Save for Reviewer'],
    ];

    expect(samples.map(([input]) => [input, translateRaw(input)])).toEqual(samples);

    // Action verb fallback & translateForTargetPhrase fallback.
    expect(translateRaw('Buka Laporan')).toBe('Open Laporan');
    expect(translateRaw('Unduh Berkas')).toBe('Download Berkas');
    expect(translateRaw('Hapus Item')).toBe('Delete Item');
    expect(translateRaw('Aktifkan Fitur Khusus untuk Tim')).toBe('Enable Fitur Khusus for Tim');
    expect(translateRaw('Simpan untuk Tim')).toBe(`${lookupDict('Simpan')} for Tim`);
    expect(translateRaw('foobarbaz tanpa pola')).toBeNull();

    // Cover remaining dynamic rules (queues, workflows, alerts, courses, certs, notifications).
    const extraCases = [
      ['UBAH TEACHER', 'CHANGE INSTRUCTOR'],
      ['Total 9 course', '9 total courses'],
      ['Menu Pengaturan', 'Pengaturan Menu'],
      ['Pratinjau Dokumen', 'Preview Dokumen'],
      ['2 course dipilih untuk dihapus lewat antrean.', '2 course(s) selected for queue deletion.'],
      ['3 akun dipilih untuk diproses dalam antrean hapus.', '3 account(s) selected for queue deletion.'],
      ['4 reviewer dipilih untuk diproses dalam antrean hapus.', '4 reviewer(s) selected for queue deletion.'],
      ['Edit reviewer', 'Edit reviewer'],
      ['· Oleh Budi', '· By Budi'],
      ['Semua Ujian (5)', 'All Exams (5)'],
      ['Kirim Ulang (2)', 'Resend (2)'],
      ['3 ujian terpilih (sudah rilis)', '3 exams selected (already released)'],
      ['4 belum dikoreksi', '4 ungraded'],
      ['· 4 belum dikoreksi', '· 4 ungraded'],
      ['2 soal Essay / File belum dikoreksi', '2 Essay / File questions ungraded'],
      ['2 soal belum dikoreksi', '2 questions ungraded'],
      ['3 menunggu publikasi', '3 pending release'],
      ['Sudah dipublikasi (7)', 'Already released (7)'],
      ['Pilih Student (4 dipilih)', 'Select Students (4 selected)'],
      ['2 ujian belum dikoreksi / menunggu publikasi', '2 exam(s) ungraded / pending release'],
      ['2 ujian belum dinilai', '2 exam(s) not graded'],
      ['Tercatat 3 Peringatan Pelanggaran Fokus', '3 Focus Violation Warnings Recorded'],
      ['Gambar soal 4', 'Question image 4'],
      ['3 permintaan sedang menunggu tinjauan Admin.', '3 request(s) awaiting Admin review.'],
      ['Disetujui Reviewer · Ok', 'Reviewer Approved · Ok'],
      ['Menunggu Reviewer · Budi', 'Awaiting Reviewer · Budi'],
      ['Target: All Student Aktif', 'Target: All Active Students'],
      ['Modul 2', 'Module 2'],
      ['Langkah 3', 'Step 3'],
      ['Backend terhubung dengan baik di http://api.local', 'Backend connected successfully at http://api.local'],
      [
        'Antrean #j1 memproses penghapusan 3 course secara bertahap dan real-time.',
        'Queue #j1 is deleting 3 course(s) incrementally in real time.',
      ],
      [
        'Antrean #j2 memproses 4 akun secara bertahap dan real-time.',
        'Queue #j2 is processing 4 account(s) incrementally in real time.',
      ],
      [
        'Antrean #j3 berjalan untuk 5 akun secara real-time (1 baris dilewati karena tidak valid)',
        'Queue #j3 running for 5 account(s) in real time (1 rows skipped as invalid)',
      ],
      [
        'Antrean #j4 untuk 6 pendaftaran course sedang diproses secara realtime.',
        'Queue #j4 for 6 course enrollment(s) is processing in real time.',
      ],
      [
        '2 permintaan pending akan diproses di latar belakang secara realtime.',
        '2 pending request(s) will be processed in the background in real time.',
      ],
      [
        'Penugasan teacher untuk course "ISO 9001" telah diperbarui.',
        'Instructor assignment for course "ISO 9001" has been updated.',
      ],
      ['Course "ISO 9001" (DX-1) berhasil dihapus.', 'Course "ISO 9001" (DX-1) deleted successfully.'],
      [
        'Course "ISO 9001" (DX-1) telah dihapus permanen dari sistem.',
        'Course "ISO 9001" (DX-1) was permanently deleted from the system.',
      ],
      ['Dina akan mendapatkan akses ke ISO 9001.', 'Dina will be granted access to ISO 9001.'],
      [
        'Akun Dina akan dibuat dan kredensial dikirim ke dina@d.id.',
        'Account Dina will be created and credentials sent to dina@d.id.',
      ],
      ['Akun untuk Dina berhasil dibuat.', 'Account for Dina created successfully.'],
      ['Akun Dina berhasil ditambahkan.', 'Account Dina added successfully.'],
      ['Foto profil Dina berhasil diperbarui.', 'Profile photo for Dina updated.'],
      ['Foto profil Dina telah dihapus.', 'Profile photo for Dina removed.'],
      ['Data akun Dina berhasil diperbarui.', 'Account data for Dina updated.'],
      ['Akun Dina sedang diproses untuk dinonaktifkan.', 'Account Dina is being deactivated.'],
      ['Penghapusan akun Dina sedang diproses.', 'Deletion of account Dina is being processed.'],
      ['Akses masuk untuk Dina berhasil dipulihkan.', 'Sign-in access for Dina restored successfully.'],
      [
        'Seluruh antrean review aktif dari Citra dialihkan ke reviewer pengganti.',
        'All active review queues from Citra were transferred to the replacement reviewer.',
      ],
      [
        'Kredensial akun untuk Dina akan dikirim ke dina@d.id.',
        'Account credentials for Dina will be sent to dina@d.id.',
      ],
      ['4 akun dijadwalkan untuk dihapus secara berurutan.', '4 account(s) queued for sequential deletion.'],
      ['Penghapusan reviewer Citra diproses melalui antrean.', 'Deletion of reviewer Citra is queued.'],
      [
        '3 reviewer akan diproses satu per satu. X',
        '3 reviewer(s) will be processed sequentially. Progress is saved if you reload.',
      ],
      [
        '2 quiz akan diproses satu per satu. X',
        '2 quiz(zes) will be processed sequentially. Progress is saved if you reload.',
      ],
      ['Quiz untuk "Sesi 1" berhasil disimpan.', 'Quiz for "Sesi 1" saved successfully.'],
      ['Quiz untuk Sesi 1 akan dihapus.', 'Quiz for Sesi 1 will be deleted.'],
      ['Departemen "QC" akan dihapus dari daftar pilihan.', 'Department "QC" will be removed from options.'],
      ['Jabatan "Staff" akan dihapus dari daftar pilihan.', 'Position "Staff" will be removed from options.'],
      ['Penempatan plant "P1" akan dihapus dari daftar pilihan.', 'Plant "P1" will be removed from options.'],
      ['Riwayat chat Dina berhasil dihapus.', 'Chat history for Dina deleted successfully.'],
      [
        'Seluruh riwayat chat dengan Dina (NPK 400001) akan dihapus permanen.',
        'All chat history with Dina (NPK 400001) will be permanently deleted.',
      ],
      ['Diskusi berhasil diubah ke status "Terbuka".', 'Discussion status updated to "Open".'],
      ['Notifikasi terkirim ke 5 penerima. Email masuk antrean.', 'Notification sent to 5 recipient(s). Email queued.'],
      ['Hak akses untuk Admin berhasil disimpan.', 'Permissions for Admin saved successfully.'],
      ['Layanan LMS bermasalah (HTTP 502). Coba kembali.', 'LMS service error (HTTP 502). Please try again.'],
      ['Apakah Anda yakin ingin menghapus konten "Video 1"?', 'Are you sure you want to delete "Video 1"?'],
      ['"Video 1" telah dihapus dari sesi.', '"Video 1" has been removed from the session.'],
      [
        'Pengaturan disimpan dan 4 student langsung terdaftar.',
        'Settings saved and 4 student(s) enrolled immediately.',
      ],
      ['Total skor soal wajib tepat 100 pada: Post Test', 'Question score weights must total 100 for: Post Test'],
      ['Validasi Import Gagal (3 Kesalahan)', 'Import Validation Failed (3 Errors)'],
      ['Impor 10 Soal (100 Poin)', 'Import 10 Questions (100 Points)'],
      ['Ganti Daftar Soal dengan 10 Soal Baru?', 'Replace Question List with 10 New Questions?'],
      [
        '3 jenis data pilihan Anda akan diunduh ke file JSON.',
        '3 selected dataset(s) will be downloaded as a JSON file.',
      ],
      ['Target: Specific (5 student)', 'Target: Specific (5 student)'],
      ['PERCAKAPAN (4)', 'CONVERSATIONS (4)'],
      ['3 Sesi Diskusi', '3 Discussion Sessions'],
      ['LANGKAH 2', 'Step 2'],
      ['Notifikasi baru', 'New notification'],
      ['Aktivitas baru', 'New activity'],
      ['Sinkronisasi terakhir gagal: timeout', 'Last sync failed: timeout'],
      ['Edit sesi Modul 1', 'Edit session Modul 1'],
      ['Tampilkan konten Modul 1', 'Show content for Modul 1'],
      ['Sembunyikan konten Modul 1', 'Hide content for Modul 1'],
    ];
    expect(extraCases.map(([input]) => [input, translateRaw(input)])).toEqual(extraCases);
  });
});

describe('buildHeaderBreadcrumbs', () => {
  test('resolves root, courses, activity, static routes, query crumbs, and 404', () => {
    expect(buildHeaderBreadcrumbs('/')).toEqual([{ label: 'Dashboard' }]);
    expect(buildHeaderBreadcrumbs('/courses/new')).toEqual([
      { label: 'Dashboard', to: '/' },
      { label: 'Manajemen Course', to: '/courses' },
      { label: 'Buat Course Baru' },
    ]);
    expect(buildHeaderBreadcrumbs('/courses/42', '', { includeDashboard: false })).toEqual([
      { label: 'Manajemen Course', to: '/courses' },
      { label: 'Detail Course' },
    ]);
    expect(buildHeaderBreadcrumbs('/courses', '?category=Wajib')).toEqual([
      { label: 'Dashboard', to: '/' },
      { label: 'Manajemen Course', to: '/courses' },
      { label: 'Mandatory' },
    ]);
    expect(buildHeaderBreadcrumbs('/courses')).toEqual([
      { label: 'Dashboard', to: '/' },
      { label: 'Manajemen Course' },
    ]);
    expect(buildHeaderBreadcrumbs('/activity', '?view=users')).toEqual([
      { label: 'Dashboard', to: '/' },
      { label: 'Log Aktivitas', to: '/activity' },
      { label: 'Aktivitas User' },
    ]);
    expect(buildHeaderBreadcrumbs('/activity', '?tab=failed')).toEqual([
      { label: 'Dashboard', to: '/' },
      { label: 'Log Aktivitas', to: '/activity' },
      { label: 'Kendala / Gagal' },
    ]);

    const staticCases = [
      ['/grades', '?status=completed', 'Course Selesai'],
      ['/certificates', '', 'Sertifikat & Penghargaan'],
      ['/users', '?role=reviewer', 'Reviewer (HRD)'],
      ['/roles', '', 'Role & Hak Akses'],
      ['/forum', '', 'Forum Diskusi'],
      ['/support-chat', '', 'Live Chat Bantuan'],
      ['/notifications', '?filter=unread', 'Belum Dibaca'],
      ['/settings/api', '', 'Integrasi API'],
      ['/settings/backup', '', 'Backup & Pemulihan Data'],
      ['/settings/backup/restore', '', 'Pemulihan Data'],
      ['/enrollments', '', 'Persetujuan Course'],
      ['/reviewers', '', 'Manajemen Reviewer'],
      ['/quizzes', '', 'Manajemen Quiz'],
      ['/help', '', 'Pusat Panduan LMS'],
      ['/unknown-path', '', 'Halaman Tidak Ditemukan'],
    ];

    for (const [pathname, search, lastLabel] of staticCases) {
      const crumbs = buildHeaderBreadcrumbs(pathname, search);
      expect(crumbs.at(-1).label).toBe(lastLabel);
    }
  });
});
