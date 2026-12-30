'use strict';

const STUDENT_ROLE = 'student';
const RAKA_NAME = 'Raka Pratama';
const DINA_NAME = 'Dina Rahmawati';

function daysAgo(d, hour = 10) {
  const dt = new Date(Date.now() - d * 86400000);
  dt.setUTCHours(hour, (d * 13) % 50, 0, 0);
  return dt;
}

async function seedForumSessionStates(transaction, sql, sessionIdsByCourse) {
  // Close all sessions of DX-LEAN-003 (so the "Sesi Ditutup" hub tab shows real data)
  // and close Post-Test session of DX-FMEA-006 (mixed "3/4 Dibuka" state).
  const leanSessions = sessionIdsByCourse['DX-LEAN-003'] || [];
  for (const s of leanSessions) {
    await transaction
      .request()
      .input('code', sql.VarChar(30), 'DX-LEAN-003')
      .input('sess', sql.VarChar(50), String(s.sessionId))
      .input('by', sql.VarChar(50), '300003')
      .query(
        'INSERT INTO dbo.forum_session_settings(course_code, session_code, is_open, updated_by) VALUES(@code, @sess, 0, @by);'
      );
  }
  const fmeaPost = (sessionIdsByCourse['DX-FMEA-006'] || []).find((s) => s.category === 'posttest');
  if (fmeaPost) {
    await transaction
      .request()
      .input('code', sql.VarChar(30), 'DX-FMEA-006')
      .input('sess', sql.VarChar(50), String(fmeaPost.sessionId))
      .input('by', sql.VarChar(50), '300002')
      .query(
        'INSERT INTO dbo.forum_session_settings(course_code, session_code, is_open, updated_by) VALUES(@code, @sess, 0, @by);'
      );
  }
}

function buildThreadSeeds() {
  return [
    {
      code: 'DX-K3-001',
      cat: 'modul',
      idx: 0,
      npk: '400004',
      name: 'Rizky Ramadhan',
      role: STUDENT_ROLE,
      status: 'visible',
      days: 3,
      title: 'Verifikasi Zero Energy State pada valve pneumatik',
      body: 'Pak Raka, saat isolasi jalur udara bertekanan di mesin press line 2, apakah cukup menutup valve utama atau harus menunggu gauge turun sampai 0 bar?',
      replies: [
        {
          npk: '300001',
          name: RAKA_NAME,
          role: 'teacher',
          days: 2,
          body: 'Wajib menunggu tekanan pada gauge benar-benar 0 bar dan buang sisa udara melalui bleed valve. Setelah itu tetap lakukan uji tombol start.',
        },
        {
          npk: '400001',
          name: DINA_NAME,
          role: STUDENT_ROLE,
          days: 1,
          body: 'Terima kasih penjelasannya Pak, di checksheet shift pagi juga sudah kami tambahkan poin bleed valve.',
        },
      ],
      likes: ['300001', '400001', '400008', '400011'],
    },
    {
      code: 'DX-K3-001',
      cat: 'modul',
      idx: 1,
      npk: '400007',
      name: 'Putri Maharani',
      role: STUDENT_ROLE,
      status: 'visible',
      days: 1,
      title: 'Prosedur kunci cadangan gembok LOTO saat pemilik shift pulang',
      body: 'Jika operator lupa melepas gembok pribadi setelah jam kerja selesai, siapa saja yang wajib menandatangani izin pelepasan darurat?',
      replies: [],
      likes: ['400005'],
    },
    {
      code: 'DX-QA-002',
      cat: 'modul',
      idx: 0,
      npk: '300002',
      name: 'Maya Anggraini',
      role: 'teacher',
      status: 'visible',
      days: 6,
      title: 'Panduan Dokumentasi Red Tag Audit 5S Bulan Ini',
      body: 'Mohon seluruh perwakilan area melampirkan foto sebelum dan sesudah penempatan Red Tag di papan visual paling lambat hari Jumat pukul 15.00.',
      replies: [
        {
          npk: '400002',
          name: 'Bima Prasetyo',
          role: STUDENT_ROLE,
          days: 5,
          body: 'Siap Bu, area QC Incoming sudah selesai menempel 7 Red Tag dan 5 sudah tertindaklanjuti.',
        },
      ],
      likes: ['400002', '400001', '400007'],
    },
    {
      code: 'DX-QA-002',
      cat: 'modul',
      idx: 1,
      npk: '400009',
      name: 'Lina Marlina',
      role: STUDENT_ROLE,
      status: 'locked',
      days: 10,
      title: 'Arsip Jadwal Kalibrasi Shadow Board Periode Q4',
      body: 'Diskusi ini ditutup karena jadwal kalibrasi periode Q4 telah selesai dan digantikan dokumen terbaru di Modul 2.',
      replies: [],
      likes: ['300002'],
    },
    {
      code: 'DX-MNT-005',
      cat: 'modul',
      idx: 0,
      npk: '400010',
      name: 'Yoga Mahendra',
      role: STUDENT_ROLE,
      status: 'visible',
      days: 2,
      title: 'Batas suhu normal motor conveyor sebelum pasang Fuguai Tag merah',
      body: 'Apakah ada ambang temperatur spesifik menggunakan thermogun untuk menentukan kapan operator harus memasang kartu merah?',
      replies: [],
      likes: ['400008', '400012'],
    },
    {
      code: 'DX-PLC-004',
      cat: 'modul',
      idx: 0,
      npk: '400006',
      name: 'Ilham Saputra',
      role: STUDENT_ROLE,
      status: 'visible',
      days: 4,
      title: 'Perbedaan resolusi 14 mm vs 30 mm pada Light Curtain',
      body: 'Untuk area pemasangan konektor kecil yang dekat dengan jari operator, apakah wajib memakai resolusi 14 mm sesuai perhitungan ISO 13855?',
      replies: [
        {
          npk: '300003',
          name: 'Fajar Nugroho',
          role: 'teacher',
          days: 3,
          body: 'Betul. Resolusi 14 mm digunakan untuk proteksi jari (finger detection), sedangkan 30 mm untuk tangan. Pastikan jarak aman juga dihitung ulang.',
        },
      ],
      likes: ['400003', '400012', '400014'],
    },
    {
      code: 'DX-POKA-007',
      cat: 'modul',
      idx: 0,
      npk: '400004',
      name: 'Rizky Ramadhan',
      role: STUDENT_ROLE,
      status: 'visible',
      days: 1,
      title: 'Frekuensi uji Master NG (Red Rabbit) saat pergantian batch',
      body: 'Apakah uji Red Rabbit cukup dilakukan di awal shift atau wajib diulang setiap kali ganti tipe produk di lini yang sama?',
      replies: [],
      likes: ['400001'],
    },
    {
      code: 'DX-6SIG-009',
      cat: 'modul',
      idx: 0,
      npk: '400001',
      name: DINA_NAME,
      role: STUDENT_ROLE,
      status: 'visible',
      days: 8,
      title: 'Contoh template SIPOC untuk proyek penurunan rework',
      body: 'Apakah tersedia contoh SIPOC yang sudah terisi untuk referensi pengerjaan tugas fase Define di Yellow Belt?',
      replies: [
        {
          npk: '300002',
          name: 'Maya Anggraini',
          role: 'teacher',
          days: 7,
          body: 'Sudah ada contoh kasus rework di halaman 2 PDF Modul 1. Fokuskan 5-7 langkah utama proses agar SIPOC tetap ringkas.',
        },
      ],
      likes: ['400003', '400005', '400015'],
    },
    {
      code: 'DX-ISO9-010',
      cat: 'modul',
      idx: 0,
      npk: '200002',
      name: 'Agung Santoso',
      role: 'reviewer',
      status: 'visible',
      days: 5,
      title: 'Checklist Kesiapan Audit Internal IATF 16949 Semester Ini',
      body: 'Pastikan seluruh salinan instruksi kerja di stasiun memiliki stempel Controlled Copy dan tidak ada lembar catatan revisi lama yang tersisa di rak.',
      replies: [],
      likes: ['400013', '300001'],
    },
    {
      code: 'DX-SPC-008',
      cat: 'modul',
      idx: 1,
      npk: '400014',
      name: 'Dimas Setiawan',
      role: STUDENT_ROLE,
      status: 'hidden',
      days: 9,
      title: 'Lampiran draf chart duplikat (disembunyikan moderasi)',
      body: 'Pesan duplikat uji coba input grafik kontrol sebelum dipindahkan ke thread utama.',
      replies: [],
      likes: [],
    },
  ];
}

async function seedThreadsAndReplies(transaction, sql, sessionIdsByCourse) {
  const pickSession = (code, cat = 'modul', idx = 0) => {
    const matches = (sessionIdsByCourse[code] || []).filter((s) => s.category === cat);
    return matches[idx] || (sessionIdsByCourse[code] || [])[0] || null;
  };

  let threadCount = 0;
  let replyCount = 0;
  for (const t of buildThreadSeeds()) {
    const sess = pickSession(t.code, t.cat, t.idx);
    if (!sess) continue;
    const inserted = await transaction
      .request()
      .input('npk', sql.VarChar(50), t.npk)
      .input('name', sql.NVarChar(150), t.name)
      .input('role', sql.VarChar(20), t.role)
      .input('course', sql.VarChar(30), t.code)
      .input('session', sql.VarChar(50), String(sess.sessionId))
      .input('title', sql.NVarChar(200), t.title)
      .input('body', sql.NVarChar(sql.MAX), t.body)
      .input('status', sql.VarChar(20), t.status)
      .input('createdAt', sql.DateTime2, daysAgo(t.days, 10)).query(`
        INSERT INTO dbo.forum_threads(author_npk, author_name, author_role, course_code, session_code, title, body, status, created_at)
        OUTPUT INSERTED.thread_id
        VALUES(@npk, @name, @role, @course, @session, @title, @body, @status, @createdAt);
      `);
    const threadId = inserted.recordset[0].thread_id;
    threadCount += 1;

    for (const r of t.replies) {
      await transaction
        .request()
        .input('tid', sql.BigInt, threadId)
        .input('npk', sql.VarChar(50), r.npk)
        .input('name', sql.NVarChar(150), r.name)
        .input('role', sql.VarChar(20), r.role)
        .input('body', sql.NVarChar(2000), r.body)
        .input('createdAt', sql.DateTime2, daysAgo(r.days, 14)).query(`
          INSERT INTO dbo.forum_replies(thread_id, author_npk, author_name, author_role, body, status, created_at)
          VALUES(@tid, @npk, @name, @role, @body, 'active', @createdAt);
        `);
      replyCount += 1;
    }

    for (const likeNpk of t.likes) {
      await transaction
        .request()
        .input('tid', sql.BigInt, threadId)
        .input('npk', sql.VarChar(50), likeNpk)
        .query("INSERT INTO dbo.forum_likes(target_type, target_id, author_npk) VALUES('thread', @tid, @npk);");
    }
  }
  return { threadCount, replyCount };
}

async function seedNotificationsAndChat(transaction, sql, studentIdMap) {
  const notifications = [
    [
      STUDENT_ROLE,
      null,
      'Kurikulum Wajib Q4 Aktif',
      'Lima course wajib manufaktur (K3 LOTO, 5S, TPM, Poka-Yoke, ISO/IATF) siap dikerjakan. Target penyelesaian akhir bulan ini.',
      'course',
      'important',
      '100001',
      'admin',
      'Hendra Wijaya',
      12,
    ],
    [
      STUDENT_ROLE,
      null,
      'Pengumuman Sertifikat Digital',
      'Peserta yang telah menyelesaikan course 100% dapat mengunduh sertifikat & penghargaan langsung di menu Riwayat & Pencapaian.',
      'announcement',
      'normal',
      '100002',
      'admin',
      'Dewi Lestari',
      7,
    ],
    [
      'teacher',
      null,
      'Antrean Koreksi Post-Test',
      'Terdapat kiriman Post-Test dan laporan auto-submit yang menunggu koreksi dan publikasi nilai di menu Kelola Nilai.',
      'assessment',
      'important',
      '100001',
      'admin',
      'Hendra Wijaya',
      2,
    ],
    [
      STUDENT_ROLE,
      null,
      'Forum Diskusi Kursus Diperbarui',
      'Tampilan forum kini lebih rapi per kursus. Silakan ajukan pertanyaan teknis langsung kepada trainer di sesi terkait.',
      'forum',
      'normal',
      '300002',
      'teacher',
      'Maya Anggraini',
      4,
    ],
    [
      'admin',
      null,
      'Course Baru Menunggu Review',
      'Course DX-ERG-011 (Ergonomi Kerja) telah diajukan untuk peninjauan Reviewer Rini Kusumawardani.',
      'course',
      'normal',
      '300001',
      'teacher',
      RAKA_NAME,
      1,
    ],
    [
      STUDENT_ROLE,
      '400001',
      'Sertifikat Anda Telah Terbit',
      'Selamat Dina Rahmawati! Sertifikat K3 Manufaktur dan penghargaan Yellow Belt sudah tersedia untuk diunduh.',
      'announcement',
      'important',
      '300001',
      'teacher',
      RAKA_NAME,
      5,
    ],
  ];
  for (const [aud, target, title, msg, cat, prio, sNpk, sRole, sName, d] of notifications) {
    await transaction
      .request()
      .input('aud', sql.VarChar(20), aud)
      .input('target', sql.VarChar(50), target)
      .input('title', sql.NVarChar(180), title)
      .input('msg', sql.NVarChar(2000), msg)
      .input('cat', sql.VarChar(30), cat)
      .input('prio', sql.VarChar(20), prio)
      .input('sNpk', sql.VarChar(50), sNpk)
      .input('sRole', sql.VarChar(20), sRole)
      .input('sName', sql.NVarChar(150), sName)
      .input('createdAt', sql.DateTime2, daysAgo(d, 9)).query(`
        INSERT INTO dbo.lms_notifications(audience_role, recipient_npk, title, message, category, priority, sender_npk, sender_role, sender_name, email_requested, show_popup, created_at)
        VALUES(@aud, @target, @title, @msg, @cat, @prio, @sNpk, @sRole, @sName, 0, 0, @createdAt);
      `);
  }

  const chatPairs = [
    [
      '400001',
      DINA_NAME,
      STUDENT_ROLE,
      '400001',
      DINA_NAME,
      'Halo Admin, saya sudah menyelesaikan DX-6SIG-009, kapan sertifikatnya muncul?',
      1,
      8,
    ],
    [
      '400001',
      DINA_NAME,
      'admin',
      '100001',
      'Hendra Wijaya',
      'Halo Dina, sertifikat penghargaan Yellow Belt sudah kami terbitkan dan bisa diunduh di halaman Riwayat.',
      1,
      7,
    ],
    [
      '400004',
      'Rizky Ramadhan',
      STUDENT_ROLE,
      '400004',
      'Rizky Ramadhan',
      'Pak, tadi ujian DX-POKA-007 saya otomatis terkirim karena notifikasi pop-up sistem. Mohon bantuannya.',
      0,
      1,
    ],
    [
      '400008',
      'Arif Hidayat',
      STUDENT_ROLE,
      '400008',
      'Arif Hidayat',
      'Apakah rekan Line Leader lain bisa ikut mendaftar course opsional DX-PLC-004?',
      0,
      0,
    ],
  ];
  for (const [stuNpk, stuName, role, sNpk, sName, text, isRead, d] of chatPairs) {
    const sid = studentIdMap.get(stuNpk);
    if (!sid) continue;
    await transaction
      .request()
      .input('sid', sql.BigInt, sid)
      .input('stuNpk', sql.VarChar(50), stuNpk)
      .input('stuName', sql.NVarChar(120), stuName)
      .input('role', sql.VarChar(20), role)
      .input('sNpk', sql.VarChar(50), sNpk)
      .input('sName', sql.NVarChar(120), sName)
      .input('text', sql.NVarChar(1000), text)
      .input('isRead', sql.Bit, isRead)
      .input('createdAt', sql.DateTime2, daysAgo(d, 11)).query(`
        INSERT INTO dbo.support_chat_messages(student_id, student_npk, student_name, sender_role, sender_npk, sender_name, message_text, is_read, created_at)
        VALUES(@sid, @stuNpk, @stuName, @role, @sNpk, @sName, @text, @isRead, @createdAt);
      `);
  }
}

async function seedActivityLogsAndSnapshots(transaction, sql, stats) {
  const logs = [
    [
      '100001',
      'SEED_SYSTEM',
      'Inisialisasi ulang database dengan 12 course, 7 staf, dan 15 peserta berprogres variatif.',
      13,
    ],
    ['300001', 'COURSE_PUBLISHED', 'Mempublikasikan DX-K3-001 (K3 Manufaktur & LOTO) dan DX-ISO9-010.', 11],
    ['300002', 'COURSE_PUBLISHED', 'Mempublikasikan seri mutu: 5S, PFMEA, Poka-Yoke, SPC, dan Six Sigma.', 10],
    ['300003', 'COURSE_PUBLISHED', 'Mempublikasikan DX-LEAN-003, DX-PLC-004, dan DX-MNT-005.', 9],
    ['200001', 'COURSE_APPROVED', 'Menyetujui 5 silabus pelatihan standar pabrik Bekasi dan Sunter.', 8],
    ['200002', 'COURSE_APPROVED', 'Menyetujui materi teknis QA dan Otomasi Industri.', 7],
    ['300002', 'GRADE_RELEASED', 'Mempublikasikan nilai Post-Test angkatan pertama DX-QA-002 dan DX-6SIG-009.', 5],
    ['300001', 'FORUM_REPLIED', 'Menjawab diskusi teknis verifikasi Zero Energy State pada DX-K3-001.', 2],
    [
      '100001',
      'CERTIFICATE_ISSUED',
      'Menerbitkan sertifikat kelulusan dan penghargaan untuk peserta yang selesai 100%.',
      1,
    ],
    ['300001', 'COURSE_SUBMITTED_REVIEW', 'Mengajukan DX-ERG-011 (Ergonomi Kerja) untuk ditinjau Reviewer.', 1],
  ];
  for (const [npk, type, desc, d] of logs) {
    await transaction
      .request()
      .input('npk', sql.VarChar(50), npk)
      .input('type', sql.VarChar(50), type)
      .input('desc', sql.NVarChar(500), desc)
      .input('createdAt', sql.DateTime2, daysAgo(d, 10))
      .query(
        'INSERT INTO dbo.activity_logs(employee_npk, activity_type, description, created_at) VALUES(@npk, @type, @desc, @createdAt);'
      );
  }

  for (let i = 13; i >= 0; i -= 1) {
    const ratio = (14 - i) / 14;
    const snapDate = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    const completed = Math.max(0, Math.round(stats.completedEnrollments * ratio));
    const avgProg = Number((stats.avgProgress * ratio).toFixed(2));
    const avgQuiz = i > 11 ? null : Number((stats.avgQuizScore * (0.9 + 0.1 * ratio)).toFixed(2));
    const dailyAct = 4 + ((i * 5) % 11);

    await transaction
      .request()
      .input('date', sql.Date, snapDate)
      .input('courses', sql.Int, stats.publishedCourses)
      .input('employees', sql.Int, stats.staffCount)
      .input('students', sql.Int, stats.studentCount)
      .input('sessions', sql.Int, stats.sessionCount)
      .input('materials', sql.Int, stats.materialCount)
      .input('pending', sql.Int, i === 0 ? 1 : 2)
      .input('completed', sql.Int, completed)
      .input('dailyAct', sql.Int, dailyAct)
      .input('avgProg', sql.Decimal(5, 2), avgProg)
      .input('avgQuiz', sql.Decimal(5, 2), avgQuiz).query(`
        INSERT INTO dbo.dashboard_daily_snapshots(
          snapshot_date, scope_key, active_courses, active_employees, active_students,
          active_sessions, published_materials, pending_submissions, completed_enrollments,
          daily_activities, avg_progress, avg_quiz_score
        )
        VALUES(
          @date, 'global', @courses, @employees, @students,
          @sessions, @materials, @pending, @completed,
          @dailyAct, @avgProg, @avgQuiz
        );
      `);
  }
}

// Seeds realistic forum threads/replies/likes, notifications, support chat, activity logs, and 14-day snapshots.
async function seedEngagement(transaction, sql, { sessionIdsByCourse, studentIdMap, stats }) {
  await seedForumSessionStates(transaction, sql, sessionIdsByCourse);
  const { threadCount, replyCount } = await seedThreadsAndReplies(transaction, sql, sessionIdsByCourse);
  await seedNotificationsAndChat(transaction, sql, studentIdMap);
  await seedActivityLogsAndSnapshots(transaction, sql, stats);
  return { threadCount, replyCount };
}

module.exports = { seedEngagement };
