// Covers dynamic English translation rules in DX_LMS_M_I18n.js.
import { describe, test, expect, afterEach } from '@jest/globals';

const { JSDOM } = require('jsdom');

describe('dls-i18n dynamic rules', () => {
  afterEach(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.Node;
    delete globalThis.NodeFilter;
    delete globalThis.MutationObserver;
    delete globalThis.requestAnimationFrame;
  });

  test('translates student portal dynamic patterns via window.__()', () => {
    const dom = new JSDOM('<!doctype html><html lang="en"><head></head><body><p>Hello</p></body></html>', {
      url: 'https://student.test/?route=/student',
    });
    const win = dom.window;
    win.DLS_I18N = {
      locale: 'en',
      dict: { 'Course Wajib': 'Mandatory Courses' },
    };
    Object.defineProperty(win.document, 'readyState', { value: 'complete', configurable: true });
    win.requestAnimationFrame = (cb) => setTimeout(cb, 0);

    globalThis.window = win;
    globalThis.document = win.document;
    globalThis.Node = win.Node;
    globalThis.NodeFilter = win.NodeFilter;
    globalThis.MutationObserver = win.MutationObserver;
    globalThis.requestAnimationFrame = win.requestAnimationFrame;

    jest.resetModules();
    require('../../public/assets/js/utils/DX_LMS_M_I18n.js');

    const cases = [
      ['Halo, Dina', 'Hello, Dina'],
      ['25 / hal', '25 / page'],
      ['1 Dokumen', '1 Document'],
      ['3 Dokumen', '3 Documents'],
      ['2/5 modul selesai', '2/5 modules completed'],
      ['2/5 modul · 40%', '2/5 modules · 40%'],
      ['Hari Ini: 3 Course Aktif · 2/5 modul selesai.', 'Today: 3 Active Courses · 2/5 modules completed.'],
      ['Wajib · 2/5 modul selesai', 'Mandatory · 2/5 modules completed'],
      ['Pilihan · 1/3 modul selesai', 'Optional · 1/3 modules completed'],
      ['DX-ISO · Wajib', 'DX-ISO · Mandatory'],
      ['KKM 75', 'Pass 75'],
      ['12 Des 2026', '12 Dec 2026'],
      ['Agu 2026', 'Aug 2026'],
      ['KKM: 75 · Dikirim: 12 Mei 2026 · Dipublikasi: 13 Okt 2026', 'Pass: 75 · Submitted: 12 May 2026 · Released: 13 Oct 2026'],
      ['KKM: 80', 'Pass: 80'],
      ['Menampilkan 5 dari 10 data', 'Showing 5 of 10 entries'],
      ['Menampilkan 4 course tersedia', 'Showing 4 available courses'],
      ['Menampilkan 3 course yang Anda ikuti', 'Showing 3 courses you are enrolled in'],
      ['Pilih course tambahan untuk memperluas keterampilanmu (4 tersedia).', 'Choose elective courses to expand your skills (4 available).'],
      ['Fokus selesai kan', 'Fokus selesai kan'],
      ['Fokus selesaikan course wajib dan pilihan yang sedang berjalan (2 aktif).', 'Focus on completing your ongoing mandatory and elective courses (2 active).'],
      ['2 dari 5 modul selesai', '2 of 5 modules completed'],
      ['2 dari 5 materi selesai', '2 of 5 lessons completed'],
      ['3 Course Aktif', '3 Active Courses'],
      ['5 modul tersedia', '5 modules available'],
      ['4 Modul', '4 Modules'],
      ['1 Course', '1 Course'],
      ['3 Course', '3 Courses'],
      ['2 course yang Anda ikuti', '2 courses you are enrolled in'],
      ['+4 course lainnya', '+4 more courses'],
      ['2/5 modul', '2/5 modules'],
      ['2/5 materi', '2/5 lessons'],
      ['Materi (2/5)', 'Lessons (2/5)'],
      ['3 sesi', '3 sessions'],
      ['Sesi 2', 'Session 2'],
      ['Sesi 2 · SOP', 'Session 2 · SOP'],
      ['10 Soal · KKM 75', '10 Questions · Pass 75'],
      ['· 2/5 modul selesai.', '· 2/5 modules completed.'],
      ['10 Soal · KKM 75 Menunggu Penilaian', '10 Questions · Pass 75 Pending Grading'],
      ['10 Soal pilihan ganda', '10 Questions pilihan ganda'],
      ['2 baru', '2 new'],
      ['3 tersedia', '3 available'],
      ['4 aktif', '4 active'],
      ['2 percobaan tersisa', '2 attempts left'],
      ['Percobaan 3', 'Attempt 3'],
      ['Terlalu banyak percobaan gagal (Level 2). Coba lagi dalam', 'Too many failed attempts (Level 2). Try again in'],
      ['Post Test: Terkunci', 'Post Test: Locked'],
      ['Progres saat ini: 50%', 'Current progress: 50%'],
      ['Progres tercapai: 80%', 'Achieved progress: 80%'],
      ['Progres saat ini 40% · 3 Modul', 'Current progress 40% · 3 Modules'],
      ['Lulus Post Test (Min. Nilai 75)', 'Pass Post Test (Min. Score 75)'],
      ['Evaluasi Course (Min. Skor 80)', 'Course Evaluation (Min. Score 80)'],
      ['· Menunggu Penilaian', '· Pending Grading'],
      ['· Nilai: 90', '· Score: 90'],
      ['Nilai: 95', 'Score: 95'],
      ['Skor Anda: 88', 'Your Score: 88'],
      ['ISO · Akses Course', 'ISO · Course Access'],
      ['Buka course ISO', 'Open course ISO'],
      ['Jadwal pada Besok', 'Schedule on Besok'],
      ['Detail progres: ISO', 'Progress detail: ISO'],
      ['2 Diskusi', '2 Discussions'],
      ['1 Balasan', '1 Reply'],
      ['Balasan (3)', 'Replies (3)'],
      ['2 Suka', '2 Likes'],
      ['Tulis Balasan sebagai Dina', 'Write a Reply as Dina'],
      ['Notifikasi baru · 4', 'New notifications · 4'],
      ['Notifikasi, 3 belum dibaca', 'Notifications, 3 unread'],
      ['1 notifikasi', '1 notification'],
      ['Dari Admin · Info', 'From Admin · Info'],
      ['Hapus notifikasi Info', 'Delete notification Info'],
      ['Course Wajib · 2 disembunyikan oleh Preferensi', 'Mandatory Courses · 2 hidden by Preferences'],
      ['Menampilkan 3 sesi', 'Showing 3 sessions'],
      ['Tampilkan Semua (5 lainnya)', 'Show All (5 more)'],
      ['Tampilkan Semua (5)', 'Show All (5)'],
      ['Halaman 1 dari 3', 'Page 1 of 3'],
      ['Soal 2 dari 10', 'Question 2 of 10'],
      ['Pertanyaan 4', 'Question 4'],
      ['Gambar soal 2', 'Question image 2'],
      ['Jawaban essay soal 3', 'Essay answer for question 3'],
      ['60% selesai', '60% completed'],
      ['5 menit baca', '5 min read'],
      ['5 menit tonton', '5 min watch'],
      ['10 mnt', '10 min'],
      ['Keluar dari Portal', 'Sign out of Portal'],
      ['Kirim Ulang (30s)', 'Resend (30s)'],
      ['Dikunci (00:30)', 'Locked (00:30)'],
      ['ISO · Dikirim 12 Mei · KKM 75', 'ISO · Submitted 12 May · Pass 75'],
      ['Masih ada 2 soal yang belum dijawab (nomor: 3, 5). Sistem mengarahkan Anda ke Soal #3.', 'There are still 2 unanswered questions (numbers: 3, 5). Redirecting you to Question #3.'],
      ['Gagal mengirim pesan (500).', 'Failed to send message (500).'],
      ['DENSO Learning Management System · Kode Status HTTP 404', 'DENSO Learning Management System · HTTP Status Code 404'],
    ];

    expect(cases.map(([k]) => [k, win.__(k)])).toEqual(cases);
  });
});
