// Compact factory builder for granular RBAC permissions manageable in the Role & Access matrix UI.
const buildPerm = (key, category, categoryLabel, label, description, riskLevel, extra = {}) => ({
  key,
  category,
  categoryLabel,
  label,
  description,
  riskLevel,
  ...extra,
});

const CATEGORY_LABELS = {
  dashboard: 'Dashboard & Analitik',
  courses: 'Course & Sesi',
  materials: 'Materi & Alur Review',
  quizzes_grades: 'Quiz & Penilaian',
  users_enrollments: 'Pengguna & Enrollment',
  reviewers: 'Manajemen Reviewer',
  communication: 'Forum & Notifikasi',
  system: 'Sistem & Hak Akses',
};

// Modular permission catalog manageable by Admins from the Role & Access matrix UI.
const PERMISSION_CATALOG = [
  [
    'dashboard.view',
    'dashboard',
    'Lihat Dashboard & Statistik',
    'Membaca ringkasan KPI pelatihan, grafik analitik, dan jumlah course aktif.',
    'low',
  ],
  [
    'activity.view',
    'dashboard',
    'Lihat Log Aktivitas & Antrean Job',
    'Memantau aktivitas harian pengguna dan progres antrean latar belakang.',
    'low',
  ],
  [
    'courses.view',
    'courses',
    'Lihat Katalog & Detail Course',
    'Membuka daftar course, detail struktur sesi, dan pratinjau sampul.',
    'low',
  ],
  [
    'courses.create',
    'courses',
    'Buat Course Baru',
    'Menambahkan entri course baru ke katalog pembelajaran LMS.',
    'medium',
  ],
  [
    'courses.manage_cover',
    'courses',
    'Kelola Foto Sampul Course',
    'Mengunggah, mengganti, atau menghapus gambar sampul course.',
    'low',
  ],
  [
    'courses.assign_trainer',
    'courses',
    'Tugaskan Trainer Course',
    'Menunjuk atau mengganti pengajar penanggung jawab course.',
    'high',
  ],
  [
    'courses.manage_sessions',
    'courses',
    'Kelola Sesi Pertemuan',
    'Menambah dan mengatur urutan sesi pertemuan pada detail course.',
    'medium',
  ],
  [
    'materials.view',
    'materials',
    'Lihat Pengajuan & Materi Terbit',
    'Melihat daftar pengajuan materi dan katalog materi final yang sudah terbit.',
    'low',
  ],
  [
    'materials.submit',
    'materials',
    'Ajukan & Edit Materi',
    'Mengirim materi baru serta memperbarui pengajuan yang masih dapat diedit.',
    'medium',
  ],
  [
    'materials.send_to_reviewer',
    'materials',
    'Kirim ke Reviewer / Tolak Pra-Review',
    'Meneruskan pengajuan ke Reviewer atau mengembalikan materi pada tahap admin.',
    'high',
  ],
  [
    'materials.review',
    'materials',
    'Review & Putuskan Materi',
    'Meninjau berkas pengajuan materi dan memberikan keputusan Disetujui / Perlu Revisi.',
    'high',
  ],
  [
    'materials.publish',
    'materials',
    'Terbitkan Materi ke Student',
    'Mempublikasikan materi yang disetujui ke portal pembelajaran Student.',
    'high',
  ],
  [
    'materials.delete',
    'materials',
    'Hapus Pengajuan / Materi Terbit',
    'Menarik dan menghapus pengajuan atau materi terbit dari sistem.',
    'high',
  ],
  [
    'quizzes.view',
    'quizzes_grades',
    'Lihat Daftar Quiz & Soal',
    'Membaca daftar quiz dan konfigurasi soal per course.',
    'low',
  ],
  [
    'quizzes.manage',
    'quizzes_grades',
    'Buat, Edit & Terbitkan Quiz',
    'Mengelola soal pilihan ganda, skor kelulusan, dan status publikasi quiz.',
    'medium',
  ],
  [
    'grades.view',
    'quizzes_grades',
    'Lihat Rekap Nilai Peserta',
    'Mengakses daftar capaian nilai course dan nilai quiz peserta.',
    'low',
  ],
  [
    'grades.edit',
    'quizzes_grades',
    'Input & Ubah Nilai Peserta',
    'Memasukkan atau memperbarui nilai course serta umpan balik untuk Student.',
    'high',
  ],
  [
    'users.view',
    'users_enrollments',
    'Lihat Daftar Pengguna',
    'Membaca direktori akun pengguna Student maupun staf LMS.',
    'low',
  ],
  [
    'users.manage',
    'users_enrollments',
    'Kelola Akun Pengguna',
    'Membuat akun baru, mengubah status/role, mengirim kredensial, atau menghapus pengguna.',
    'critical',
  ],
  [
    'enrollments.view',
    'users_enrollments',
    'Lihat Permintaan Akses Course',
    'Melihat antrean pengajuan akses course Student dan riwayat keputusannya.',
    'low',
  ],
  [
    'enrollments.recommend',
    'users_enrollments',
    'Rekomendasikan Akses Student',
    'Mengirimkan rekomendasi agar Student tertentu mendapat akses ke suatu course.',
    'medium',
  ],
  [
    'enrollments.decide',
    'users_enrollments',
    'Setujui / Tolak Akses Course',
    'Memutuskan persetujuan enrollment Student ke course secara individual maupun massal.',
    'high',
  ],
  [
    'reviewers.view',
    'reviewers',
    'Lihat Daftar Reviewer',
    'Melihat daftar reviewer beserta beban review aktifnya.',
    'low',
  ],
  [
    'reviewers.manage',
    'reviewers',
    'Kelola Akun Reviewer',
    'Mendaftarkan reviewer baru, memperbarui profil, atau menonaktifkan reviewer.',
    'high',
  ],
  [
    'forum.view',
    'communication',
    'Lihat Diskusi Forum',
    'Membaca thread diskusi dan komentar pada forum sesi course.',
    'low',
  ],
  [
    'forum.participate',
    'communication',
    'Buat Thread, Balas & Suka di Forum',
    'Berpartisipasi aktif membuat thread baru, mengirim balasan, dan menyukai komentar.',
    'low',
  ],
  [
    'forum.moderate',
    'communication',
    'Moderasi Sesi & Thread Forum',
    'Mengunci, menyembunyikan, menyematkan, atau membuka kunci sesi diskusi forum.',
    'high',
  ],
  [
    'notifications.view',
    'communication',
    'Lihat & Tandai Notifikasi Dibaca',
    'Melihat pusat notifikasi, notifikasi belum dibaca, serta statistik baca.',
    'low',
  ],
  [
    'notifications.send',
    'communication',
    'Kirim Notifikasi & Broadcast',
    'Mengirim pengumuman penting, popup, dan notifikasi email kepada peran target.',
    'medium',
  ],
  [
    'settings.api',
    'system',
    'Konfigurasi Endpoint API Terpusat',
    'Mengubah URL Backend API yang dibaca oleh Portal React dan Portal Native Student.',
    'critical',
  ],
  [
    'roles.manage',
    'system',
    'Kelola Matriks Role & Hak Akses',
    'Mengatur izin granular setiap role serta melihat riwayat audit keamanannya.',
    'critical',
    { systemProtectedForAdmin: true },
  ],
].map(([key, category, label, description, riskLevel, extra]) =>
  buildPerm(key, category, CATEGORY_LABELS[category], label, description, riskLevel, extra)
);

const PERMISSION_KEYS = PERMISSION_CATALOG.map((item) => item.key);
const PERMISSION_KEY_SET = new Set(PERMISSION_KEYS);

const FORUM_VIEW_PERM = 'forum.view';
const NOTIFICATIONS_VIEW_PERM = 'notifications.view';

const ROLE_KEYS = ['admin', 'teacher', 'reviewer', 'student'];

// Default metadata for the four built-in system roles.
const DEFAULT_ROLE_DEFINITIONS = {
  admin: {
    role_key: 'admin',
    display_name: 'Administrator',
    description:
      'Pengendali penuh platform LMS, persetujuan materi, manajemen akun, pengaturan API, dan hak akses role.',
    portal_target: 'staff',
    can_access_staff_portal: true,
  },
  teacher: {
    role_key: 'teacher',
    display_name: 'Teacher / Pengajar',
    description:
      'Mengelola course yang ditugaskan, menyusun sesi, mengajukan materi, membuat quiz, menilai peserta, dan moderasi forum.',
    portal_target: 'staff',
    can_access_staff_portal: true,
  },
  reviewer: {
    role_key: 'reviewer',
    display_name: 'Reviewer Materi',
    description:
      'Peninjau independen yang hanya mengakses halaman review melalui tautan email sekali pakai tanpa masuk ke Portal Staff.',
    portal_target: 'reviewer',
    can_access_staff_portal: false,
  },
  student: {
    role_key: 'student',
    display_name: 'Student / Peserta',
    description:
      'Peserta pelatihan yang mengakses portal belajar native Student, mengerjakan materi/quiz, dan berdiskusi di forum.',
    portal_target: 'student',
    can_access_staff_portal: false,
  },
};

// Baseline permissions applied to each role before any Admin customization.
const DEFAULT_ROLE_PERMISSIONS = {
  admin: [...PERMISSION_KEYS],
  teacher: [
    'dashboard.view',
    'activity.view',
    'courses.view',
    'courses.create',
    'courses.manage_cover',
    'courses.manage_sessions',
    'materials.view',
    'materials.submit',
    'materials.delete',
    'quizzes.view',
    'quizzes.manage',
    'grades.view',
    'grades.edit',
    'users.view',
    'users.manage',
    'enrollments.view',
    'enrollments.recommend',
    FORUM_VIEW_PERM,
    'forum.participate',
    'forum.moderate',
    NOTIFICATIONS_VIEW_PERM,
    'notifications.send',
  ],
  reviewer: ['materials.review'],
  student: [FORUM_VIEW_PERM, 'forum.participate', NOTIFICATIONS_VIEW_PERM],
};

// One-click preset profiles Admins can apply to adjust a role's portal access and permissions.
const ROLE_PRESETS = {
  default: {
    key: 'default',
    label: 'Standar Bawaan Sistem',
    description: 'Mengembalikan konfigurasi role ke setelan standar bawaan DENSO LMS.',
    applicableRoles: ['admin', 'teacher', 'reviewer', 'student'],
    resolve: (roleKey) => ({
      canAccessStaffPortal: Boolean(DEFAULT_ROLE_DEFINITIONS[roleKey]?.can_access_staff_portal),
      permissions: [...(DEFAULT_ROLE_PERMISSIONS[roleKey] || [])],
    }),
  },
  reviewer_executive: {
    key: 'reviewer_executive',
    label: 'Reviewer Portal Penuh (Baca + Review)',
    description:
      'Reviewer dapat masuk Portal Staff, memantau Dashboard/Course/Materi/Nilai, berdiskusi di Forum, dan langsung menyetujui atau merevisi materi.',
    applicableRoles: ['reviewer'],
    resolve: () => ({
      canAccessStaffPortal: true,
      permissions: [
        'dashboard.view',
        'courses.view',
        'materials.view',
        'materials.review',
        'quizzes.view',
        'grades.view',
        FORUM_VIEW_PERM,
        'forum.participate',
        NOTIFICATIONS_VIEW_PERM,
      ],
    }),
  },
  reviewer_strict: {
    key: 'reviewer_strict',
    label: 'Reviewer Link Email Ketat',
    description:
      'Reviewer hanya meninjau materi melalui tautan aman sekali pakai di Portal Review tanpa masuk ke Portal Staff.',
    applicableRoles: ['reviewer'],
    resolve: () => ({
      canAccessStaffPortal: false,
      permissions: ['materials.review'],
    }),
  },
  teacher_coordinator: {
    key: 'teacher_coordinator',
    label: 'Teacher Koordinator Kurikulum',
    description:
      'Teacher memperoleh kewenangan tambahan untuk meneruskan materi ke reviewer, menerbitkan materi, dan memutuskan enrollment course.',
    applicableRoles: ['teacher'],
    resolve: () => ({
      canAccessStaffPortal: true,
      permissions: [
        ...DEFAULT_ROLE_PERMISSIONS.teacher,
        'courses.assign_trainer',
        'materials.send_to_reviewer',
        'materials.publish',
        'enrollments.decide',
        'reviewers.view',
      ],
    }),
  },
  read_only_auditor: {
    key: 'read_only_auditor',
    label: 'Mode Auditor (Baca Saja)',
    description:
      'Membatasi peran agar hanya dapat membaca data analitik, course, materi, nilai, dan notifikasi tanpa hak ubah/hapus.',
    applicableRoles: ['teacher', 'reviewer'],
    resolve: () => ({
      canAccessStaffPortal: true,
      permissions: [
        'dashboard.view',
        'activity.view',
        'courses.view',
        'materials.view',
        'quizzes.view',
        'grades.view',
        'users.view',
        'enrollments.view',
        'reviewers.view',
        FORUM_VIEW_PERM,
        NOTIFICATIONS_VIEW_PERM,
      ],
    }),
  },
};

module.exports = {
  PERMISSION_CATALOG,
  PERMISSION_KEYS,
  PERMISSION_KEY_SET,
  ROLE_KEYS,
  DEFAULT_ROLE_DEFINITIONS,
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_PRESETS,
};
