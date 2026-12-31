import enDict from '../../lang/en.json';

function buildEnLookup() {
  const exact = new Map();
  const lower = new Map();
  for (const [k, v] of Object.entries(enDict)) {
    const key = k.trim();
    if (key && v && v !== key) {
      exact.set(key, v);
      const lk = key.toLowerCase();
      if (!lower.has(lk)) lower.set(lk, v);
    }
  }
  return { exact, lower };
}

const { exact: EN_EXACT, lower: EN_LOWER } = buildEnLookup();

function matchCase(source, translated) {
  if (source.length >= 3 && source === source.toUpperCase() && /[A-Z]/.test(source)) {
    return translated.toUpperCase();
  }
  return translated;
}

export function lookupDict(trimmed) {
  if (EN_EXACT.has(trimmed)) return EN_EXACT.get(trimmed);
  const lk = trimmed.toLowerCase();
  if (EN_LOWER.has(lk)) return matchCase(trimmed, EN_LOWER.get(lk));
  const punctMatch = trimmed.match(/^([^:.?!…]{1,420}(?:[:.?!…]+[^:.?!…]{1,420}){0,3})([:.?!…]{1,5})$/);
  if (punctMatch) {
    const base = punctMatch[1].trim();
    const punct = punctMatch[2];
    if (EN_EXACT.has(base)) return EN_EXACT.get(base) + punct;
    const baseLower = base.toLowerCase();
    if (EN_LOWER.has(baseLower)) return matchCase(base, EN_LOWER.get(baseLower)) + punct;
  }
  return null;
}

const STATIC_UNIT_MAP = {
  data: 'entries',
  sesi: 'sessions',
  course: 'courses',
  kursus: 'courses',
  pengguna: 'users',
  notifikasi: 'notifications',
  utas: 'threads',
  topik: 'topics',
  siswa: 'students',
  peserta: 'learners',
  materi: 'materials',
  soal: 'questions',
};

const PATTERN_RULES = [
  [/^Halo,\s{0,4}([^\n]{1,120})$/, (m) => `Hello, ${m[1]}`],
  [
    /^Menampilkan\s+(\S{1,40})\s+dari\s+(\d{1,12})\s+(data|sesi|course|pengguna|notifikasi|utas|kursus|topik|siswa|peserta)$/i,
    (m) => `Showing ${m[1]} of ${m[2]} ${STATIC_UNIT_MAP[m[3].toLowerCase()] || m[3]}`,
  ],
  [
    /^Total\s+(\d+)\s+(course|kursus|pengguna|peserta|materi|sesi|data|utas|topik|soal)\s*(terdaftar)?$/i,
    (m) => `${m[1]} total ${STATIC_UNIT_MAP[m[2].toLowerCase()] || m[2]}${m[3] ? ' registered' : ''}`,
  ],
  [/^(\d+)\s+pesan\s+belum\s+dibaca$/i, (m) => `${m[1]} unread messages`],
  [/^Menampilkan\s+sampai\s+(\d+)\s+notifikasi\s+terakhir\.?$/i, (m) => `Showing up to ${m[1]} latest notifications.`],
  [/^Departemen\s*\((\d+)\)$/i, (m) => `Departments (${m[1]})`],
  [/^Jabatan\s*\/\s*Posisi\s*\((\d+)\)$/i, (m) => `Positions (${m[1]})`],
  [/^Penempatan\s+Plant\s*\((\d+)\)$/i, (m) => `Plant Placements (${m[1]})`],
  [/^Selesai\s*\/\s*(\d+)\s+Peserta$/i, (m) => `Completed / ${m[1]} Learners`],
  [/^(\d+)\s+soal(\s+Post\s*Test)?$/i, (m) => `${m[1]}${m[2] ? ' Post Test' : ''} questions`],
  [/^(\d+)\s+konten\s+materi$/i, (m) => `${m[1]} material items`],
  [/^(\d+)\s+topik(\s+diskusi)?$/i, (m) => `${m[1]}${m[2] ? ' discussion' : ''} topics`],
  [/^(\d+)\s+balasan$/i, (m) => `${m[1]} replies`],
  [/^(\d+)\s+sesi(\s+aktif)?$/i, (m) => `${m[1]}${m[2] ? ' active' : ''} sessions`],
  [/^(\d+)\s+materi(\s+terbit)?$/i, (m) => `${m[1]}${m[2] ? ' published' : ''} materials`],
  [/^(\d+)\s+peserta(\s+aktif)?$/i, (m) => `${m[1]}${m[2] ? ' active' : ''} learners`],
  [/^UBAH\s+TEACHER$/, () => 'CHANGE INSTRUCTOR'],
  [/^Semua\s*\((\d+)\)$/i, (m) => `All (${m[1]})`],
  [/^(\d+)\s+menunggu$/i, (m) => `${m[1]} pending`],
  [/^(\d+)\s+ujian\s+dipilih$/i, (m) => `${m[1]} exams selected`],
  [/^(\d+)\/(\d+)\s+dipilih$/i, (m) => `${m[1]}/${m[2]} selected`],
  [/^Publikasikan\s*\((\d+)\)$/i, (m) => `Release (${m[1]})`],
  [/^Kelola\s+Post\s+Test\s*\((\d+)\s+soal\)$/i, (m) => `Manage Post Test (${m[1]} questions)`],
  [/^Target:\s{0,4}([^\n]{1,160})$/, (m) => `Target: ${m[1].replace(/Semua Student/i, 'All Students')}`],
  [/^Teacher:\s{0,4}([^\n]{1,160})$/, (m) => `Instructor: ${m[1]}`],
  [/^Dari\s+([^\n]{1,160})$/, (m) => `From ${m[1]}`],
  [/^Halaman\s+(\d+)\s+dari\s+(\d+)$/i, (m) => `Page ${m[1]} of ${m[2]}`],
  [/^(\d+)\s*\/\s*hal$/i, (m) => `${m[1]} / page`],
  [/^Sesi\s+(\d+)$/i, (m) => `Session ${m[1]}`],
  [/^Menunggu\s+Reviewer:\s{0,4}([^\n]{1,160})$/i, (m) => `Awaiting Reviewer: ${m[1]}`],
  [/^Draft\s*·\s*Belum\s+diajukan\s+ke\s+Reviewer$/i, () => 'Draft — Not submitted to Reviewer yet'],
  [/^(\d+)\s+hari\s+yang\s+lalu$/i, (m) => `${m[1]} days ago`],
  [/^(\d+)\s+jam\s+yang\s+lalu$/i, (m) => `${m[1]} hours ago`],
  [/^(\d+)\s+menit\s+yang\s+lalu$/i, (m) => `${m[1]} minutes ago`],
  [/^Daftar\s+Course\s*\((\d+)\)$/i, (m) => `Course List (${m[1]})`],
  [/^Ujian\s*\((\d+)\)$/i, (m) => `Exams (${m[1]})`],
  [/^Total\s+(\d+)\s+(?:course|kursus)$/i, (m) => `${m[1]} total courses`],
  [/^(\d+)\s+Course$/i, (m) => `${m[1]} Courses`],
  [/^Sesi\s+(\d{1,6})\s+·\s+([^\n]{1,160})$/i, (m) => `Session ${m[1]} · ${m[2]}`],
  [/^([^()\n]{1,160})\s{0,4}\((\d{1,8})\s+berjalan\)$/i, (m) => `${m[1].trim()} (${m[2]} in progress)`],
  [/^(\d+)\s+Wajib\s*·\s*(\d+)\s+(Pilihan|Optional)$/i, (m) => `${m[1]} Mandatory · ${m[2]} Optional`],
  [/^(\d+)\s+materi\s+terpublikasi$/i, (m) => `${m[1]} published materials`],
  [/^Nilai\s+([0-9.,]+)$/i, (m) => `Score ${m[1]}`],
  [/^(\d+)\s+selesai\s+dari\s+(\d+)\s+Aktivitas$/i, (m) => `${m[1]} completed of ${m[2]} Activities`],
  [/^(\d+)\s+kejadian$/i, (m) => `${m[1]} events`],
  [
    /^(\d+)\s+(?:course|kursus)\s+menunggu\s+persetujuan\s+reviewer$/i,
    (m) => `${m[1]} courses awaiting reviewer approval`,
  ],
  [/^(\d+)\s+permintaan\s+akses\s+(?:course|kursus)\s*→$/i, (m) => `${m[1]} course access requests →`],
  [/^(\d+)\s+permintaan$/i, (m) => `${m[1]} requests`],
  [
    /^(\d+)\s+hari\s+lalu$/i,
    (m) => {
      const n = Number(m[1]);
      return `${n} ${n === 1 ? 'day' : 'days'} ago`;
    },
  ],
  [
    /^(\d+)\s+jam\s+lalu$/i,
    (m) => {
      const n = Number(m[1]);
      return `${n} ${n === 1 ? 'hour' : 'hours'} ago`;
    },
  ],
  [
    /^(\d+)\s+menit\s+lalu$/i,
    (m) => {
      const n = Number(m[1]);
      return `${n} ${n === 1 ? 'minute' : 'minutes'} ago`;
    },
  ],
  [/^(\d+)\s+selesai\s+dari\s+(\d+)$/i, (m) => `${m[1]} completed of ${m[2]}`],
  [
    /^(\d{1,2})\s+(Mei|Agu|Okt|Des)\s+(\d{4})(.*)$/i,
    (m) => {
      const mon = { mei: 'May', agu: 'Aug', okt: 'Oct', des: 'Dec' };
      return `${m[1]} ${mon[m[2].toLowerCase()] || m[2]} ${m[3]}${m[4]}`;
    },
  ],
  [/^(\d+)\s+Terbit$/i, (m) => `${m[1]} Issued`],
  [/^(\d+)\s+dinilai$/i, (m) => `${m[1]} graded`],
  [/^(\d+)\/(\d+)\s+benar$/i, (m) => `${m[1]}/${m[2]} correct`],
  // JobsCenter & queue patterns
  [/^Antrean\s*#([a-z0-9-]+)\s*·\s*(\d+)%$/i, (m) => `Queue #${m[1]} · ${m[2]}%`],
  [/^Antrean\s*#([a-z0-9-]+)$/i, (m) => `Queue #${m[1]}`],
  [/^Tampilkan\s+antrean\s+([a-z0-9-]+),\s*progres\s+(\d+)%$/i, (m) => `Show queue #${m[1]}, progress ${m[2]}%`],
  [/^(\d+)\s+dari\s+(\d+)\s+diproses$/i, (m) => `${m[1]} of ${m[2]} processed`],
  [/^Seluruh\s+(\d+)\s+item\s+berhasil\s+selesai\.?$/i, (m) => `All ${m[1]} item(s) completed successfully.`],
  [/^Selesai\s*\((\d+)\s+kendala,\s*(\d+)\s+berhasil\)\.?$/i, (m) => `Completed (${m[1]} failed, ${m[2]} succeeded).`],
  [/^(\d+)\s+berhasil\s*·\s*(\d+)\s+gagal$/i, (m) => `${m[1]} succeeded · ${m[2]} failed`],
  [/^Otomatis\s+hilang\s+(\d+)d$/i, (m) => `Auto-hides in ${m[1]}s`],
  [/^Sedang\s+diproses:\s?([^\n]{1,200})$/i, (m) => `Processing: ${m[1].trim()}`],
  [/^Daftar\s+Antrean\s*\((\d+)\)$/i, (m) => `Active Queues (${m[1]})`],
  [/^Riwayat\s+Selesai\s*\((\d+)\)$/i, (m) => `Completed History (${m[1]})`],
  // Pagination, sidebar search, general UI counts
  [/^Menu\s+"(.+)"\s+tidak\s+ditemukan$/i, (m) => `Menu "${m[1]}" not found`],
  [/^Menu\s([^\n]{1,120})$/i, (m) => `${m[1]} Menu`],
  [/^Bagian\s+Halaman\s+(\d+)$/i, (m) => `Page Section ${m[1]}`],
  [/^(\d+)\s+pilihan\s+tersedia$/i, (m) => `${m[1]} options available`],
  [/^Cari\s+([^.\n]{1,80})\.\.\.$/i, (m) => `Search ${m[1]}...`],
  [/^Cari\s+([^.\n]{1,80})$/i, (m) => `Search ${m[1]}`],
  [/^Semua\s+Course\s*\((\d+)\)$/i, (m) => `All Courses (${m[1]})`],
  [/^Lulus\s+100%\s*\((\d+)\)$/i, (m) => `100% Passed (${m[1]})`],
  [/^Terkirim\s*\((\d+)\)$/i, (m) => `Sent (${m[1]})`],
  [/^(\d+)\s+Dokumen\s+Terbit$/i, (m) => `${m[1]} Issued Documents`],
  [/^Detail\s+([^\n]{1,120})$/i, (m) => `${m[1]} Details`],
  [/^Pratinjau\s+gambar:\s?([^\n]{1,160})$/i, (m) => `Image preview: ${m[1].trim()}`],
  [/^Pratinjau\s([^\n]{1,160})$/i, (m) => `Preview ${m[1]}`],
  // Dashboard, Activity, Analytics
  [/^(\d+)\s+hari(\s+terakhir)?$/i, (m) => `${m[1]} ${m[2] ? 'last days' : 'days'}`],
  [/^Log\s+Antrean\s*&\s*Job\s*\((\d+)\)$/i, (m) => `Queue & Job Logs (${m[1]})`],
  [/^Kendala\s*\/\s*Gagal\s*\((\d+)\)$/i, (m) => `Issues / Failed (${m[1]})`],
  [/^Berhasil\s*\((\d+)\)$/i, (m) => `Succeeded (${m[1]})`],
  [/^Diekspor\s+pada\s([^\n]{1,120})$/i, (m) => `Exported on ${m[1]}`],
  [/^Admin\s+Online\s*\((\d+)\)$/i, (m) => `Admins Online (${m[1]})`],
  [/^Pilih\s+Semua\s*\((\d+)\)$/i, (m) => `Select All (${m[1]})`],
  [/^Hapus\s+Terpilih\s*\((\d+)\)$/i, (m) => `Delete Selected (${m[1]})`],
  [
    /^(\d+)\s+(?:course|kursus)\s+dipilih\s+untuk\s+dihapus\s+lewat\s+antrean\.?$/i,
    (m) => `${m[1]} course(s) selected for queue deletion.`,
  ],
  [
    /^(\d+)\s+akun\s+dipilih\s+untuk\s+diproses\s+dalam\s+antrean\s+hapus\.?$/i,
    (m) => `${m[1]} account(s) selected for queue deletion.`,
  ],
  [
    /^(\d+)\s+reviewer\s+dipilih\s+untuk\s+diproses\s+dalam\s+antrean\s+hapus\.?$/i,
    (m) => `${m[1]} reviewer(s) selected for queue deletion.`,
  ],
  [
    /^Hapus\s+(\d+)\s+(Course|Akun|reviewer|quiz)\s*(Permanen|Terpilih)?\??$/i,
    (m) => {
      const targetLabel = m[2].toLowerCase() === 'akun' ? 'Account(s)' : m[2];
      let modeLabel = '';
      if (m[3]) {
        modeLabel = m[3].toLowerCase() === 'permanen' ? ' Permanently' : ' Selected';
      }
      const suffix = m[0].endsWith('?') ? '?' : '';
      return `Delete ${m[1]} ${targetLabel}${modeLabel}${suffix}`;
    },
  ],
  // Reviewer & User workflow & Bulk jobs
  [/^([^()\n]{1,120})\((\d+)\s+tugas\s+aktif\)$/i, (m) => `${m[1].trim()} (${m[2]} active tasks)`],
  [/^(\d+)\s+aktif$/i, (m) => `${m[1]} active`],
  [/^Edit\s+reviewer$/i, () => 'Edit reviewer'],
  [/^Daftar\s+Sesi\s+Materi\s*\((\d+)\s+Sesi\)$/i, (m) => `Lesson Sessions (${m[1]} Sessions)`],
  [/^Dikirim\s+oleh(?:\s([^\n]{1,120}))?$/i, (m) => `Submitted by${m[1] ? ' ' + m[1].trim() : ''}`],
  [/^·\s?Oleh\s([^\n]{1,120})$/i, (m) => `· By ${m[1]}`],
  [/^Semua\s+Ujian\s*\((\d+)\)$/i, (m) => `All Exams (${m[1]})`],
  [/^Kirim\s+Ulang\s*\((\d+)\)$/i, (m) => `Resend (${m[1]})`],
  [/^(\d+)\s+ujian\s+terpilih\s*\(sudah\s+rilis\)$/i, (m) => `${m[1]} exams selected (already released)`],
  [/^(\d+)\s+belum\s+dikoreksi$/i, (m) => `${m[1]} ungraded`],
  [/^·\s*(\d+)\s+belum\s+dikoreksi$/i, (m) => `· ${m[1]} ungraded`],
  [/^(\d+)\s+soal\s+Essay\s*\/\s*File\s+belum\s+dikoreksi$/i, (m) => `${m[1]} Essay / File questions ungraded`],
  [/^(\d+)\s+soal\s+belum\s+dikoreksi$/i, (m) => `${m[1]} questions ungraded`],
  [/^(\d+)\s+menunggu\s+publikasi$/i, (m) => `${m[1]} pending release`],
  [/^Sudah\s+dipublikasi\s*\((\d+)\)$/i, (m) => `Already released (${m[1]})`],
  [/^Pilih\s+Student\s*\((\d+)\s+dipilih\)$/i, (m) => `Select Students (${m[1]} selected)`],
  [
    /^(\d+)\s+ujian\s+belum\s+dikoreksi\s*\/\s*menunggu\s+publikasi$/i,
    (m) => `${m[1]} exam(s) ungraded / pending release`,
  ],
  [/^(\d+)\s+ujian\s+belum\s+dinilai$/i, (m) => `${m[1]} exam(s) not graded`],
  [/^Auto-Submit\s*\((\d+)\s+Pelanggaran\)$/i, (m) => `Auto-Submit (${m[1]} Violations)`],
  [/^Tercatat\s+(\d+)\s+Peringatan\s+Pelanggaran\s+Fokus$/i, (m) => `${m[1]} Focus Violation Warnings Recorded`],
  [/^Benar\s*\(\+(\d+)\)$/i, (m) => `Correct (+${m[1]})`],
  [/^Gambar\s+soal\s+(\d+)$/i, (m) => `Question image ${m[1]}`],
  [/^Edit\s+Soal\s*#(\d+)$/i, (m) => `Edit Question #${m[1]}`],
  [/^Ketik\s+jawaban\s+opsi\s+([A-Z])\.\.\.$/i, (m) => `Type option ${m[1]} answer...`],
  [/^Tandai\s+opsi\s+(\d+)\s+sebagai\s+jawaban\s+benar$/i, (m) => `Mark option ${m[1]} as correct answer`],
  [/^Hapus\s+opsi\s+(\d+)$/i, (m) => `Remove option ${m[1]}`],
  [/^Daftar\s+Pertanyaan\s*\((\d+)\)$/i, (m) => `Questions (${m[1]})`],
  [/^Kelola\s+Soal\s([^\n]{1,120})$/i, (m) => `Manage ${m[1]} Questions`],
  [/^Unduh\s+Semua\s+Data\s*\((\d+)\)$/i, (m) => `Download All Data (${m[1]})`],
  [/^(\d+)\s+role\s+belum\s+disimpan$/i, (m) => `${m[1]} role(s) with unsaved changes`],
  [
    /^(\d+)\s+permintaan\s+sedang\s+menunggu\s+tinjauan\s+Admin\.?$/i,
    (m) => `${m[1]} request(s) awaiting Admin review.`,
  ],
  [/^Setujui\s+Semua\s*\((\d+)\)$/i, (m) => `Approve All (${m[1]})`],
  [/^Disetujui\s+Reviewer(.*)$/i, (m) => `Reviewer Approved${m[1]}`],
  [/^Menunggu\s+Reviewer(.*)$/i, (m) => `Awaiting Reviewer${m[1]}`],
  [/^Status:\s*Aktif\s*\(Siap\s+Review\)$/i, () => 'Status: Active (Ready for Review)'],
  [
    /^Status:\s*Draft\s*\(disembunyikan\s+dari\s+Reviewer\s*&\s*Student\)$/i,
    () => 'Status: Draft (hidden from Reviewer & Student)',
  ],
  [/^Target:\s*All\s+Student\s+Aktif$/i, () => 'Target: All Active Students'],
  [/^Modul\s+(\d+)$/i, (m) => `Module ${m[1]}`],
  [/^Langkah\s+(\d+)$/i, (m) => `Step ${m[1]}`],
  [/^Tiap\s+(\d+)\s+detik$/i, (m) => `Every ${m[1]} seconds`],
  [/^Backend\s+terhubung\s+dengan\s+baik\s+di\s([^\n]{1,160})$/i, (m) => `Backend connected successfully at ${m[1]}`],
  [/^(\d+)\s+student\s+aktif$/i, (m) => `${m[1]} active students`],
  // Dynamic alerts, confirms, and queue notifications
  [
    /^Antrean\s+#([a-z0-9-]+)\s+memproses\s+penghapusan\s+(\d+)\s+(?:course|kursus)\s+secara\s+bertahap\s+dan\s+real-time\.?$/i,
    (m) => `Queue #${m[1]} is deleting ${m[2]} course(s) incrementally in real time.`,
  ],
  [
    /^Antrean\s+#([a-z0-9-]+)\s+memproses\s+(\d+)\s+akun\s+secara\s+bertahap\s+dan\s+real-time\.?$/i,
    (m) => `Queue #${m[1]} is processing ${m[2]} account(s) incrementally in real time.`,
  ],
  [
    /^Antrean\s+#([a-z0-9-]+)\s+berjalan\s+untuk\s+(\d+)\s+akun\s+secara\s+real-time(.*)$/i,
    (m) =>
      `Queue #${m[1]} running for ${m[2]} account(s) in real time${m[3].replace(/baris dilewati karena tidak valid/i, 'rows skipped as invalid')}`,
  ],
  [
    /^Antrean\s+#([a-z0-9-]+)\s+untuk\s+(\d+)\s+pendaftaran\s+(?:course|kursus)\s+sedang\s+diproses\s+secara\s+realtime\.?$/i,
    (m) => `Queue #${m[1]} for ${m[2]} course enrollment(s) is processing in real time.`,
  ],
  [
    /^(\d+)\s+permintaan\s+pending\s+akan\s+diproses\s+di\s+latar\s+belakang\s+secara\s+realtime\.?$/i,
    (m) => `${m[1]} pending request(s) will be processed in the background in real time.`,
  ],
  [
    /^Penugasan\s+teacher\s+untuk\s+(?:course|kursus)\s+"(.+)"\s+telah\s+diperbarui\.?$/i,
    (m) => `Instructor assignment for course "${m[1]}" has been updated.`,
  ],
  [
    /^Course\s+"(.+)"\s+\(([^)]+)\)\s+berhasil\s+dihapus\.?$/i,
    (m) => `Course "${m[1]}" (${m[2]}) deleted successfully.`,
  ],
  [
    /^Course\s+"(.+)"\s+\(([^)]+)\)\s+telah\s+dihapus\s+permanen\s+dari\s+sistem\.?$/i,
    (m) => `Course "${m[1]}" (${m[2]}) was permanently deleted from the system.`,
  ],
  [
    /^([^\n]{1,120}) akan mendapatkan akses ke ([^\n]{1,120})\.?$/i,
    (m) => `${m[1].trim()} will be granted access to ${m[2].replace(/\.$/, '').trim()}.`,
  ],
  [
    /^Akun ([^\n]{1,120}) akan dibuat dan kredensial dikirim ke ([^\n]{1,120})\.?$/i,
    (m) => `Account ${m[1].trim()} will be created and credentials sent to ${m[2].replace(/\.$/, '').trim()}.`,
  ],
  [/^Akun untuk ([^\n]{1,120}) berhasil dibuat\.?$/i, (m) => `Account for ${m[1].trim()} created successfully.`],
  [/^Akun ([^\n]{1,120}) berhasil ditambahkan\.?$/i, (m) => `Account ${m[1].trim()} added successfully.`],
  [/^Foto profil ([^\n]{1,120}) berhasil diperbarui\.?$/i, (m) => `Profile photo for ${m[1].trim()} updated.`],
  [/^Foto profil ([^\n]{1,120}) telah dihapus\.?$/i, (m) => `Profile photo for ${m[1].trim()} removed.`],
  [
    /^Data akun ([^\n]{1,120}) berhasil diperbarui([^\n]{0,120})$/i,
    (m) => {
      let suffix = m[2];
      while (suffix.endsWith('.')) suffix = suffix.slice(0, -1);
      return `Account data for ${m[1].trim()} updated${suffix}.`;
    },
  ],
  [
    /^Anda\s+tidak\s+dapat\s+(menonaktifkan|menghapus)\s+akun\s+sendiri\.?$/i,
    (m) => `You cannot ${m[1].toLowerCase() === 'menghapus' ? 'delete' : 'deactivate'} your own account.`,
  ],
  [
    /^Akun ([^\n]{1,120}) sedang diproses untuk dinonaktifkan\.?$/i,
    (m) => `Account ${m[1].trim()} is being deactivated.`,
  ],
  [
    /^Penghapusan akun ([^\n]{1,120}) sedang diproses\.?$/i,
    (m) => `Deletion of account ${m[1].trim()} is being processed.`,
  ],
  [
    /^Akses masuk untuk ([^\n]{1,120}) berhasil dipulihkan\.?$/i,
    (m) => `Sign-in access for ${m[1].trim()} restored successfully.`,
  ],
  [
    /^Seluruh antrean review aktif dari ([^\n]{1,120}) dialihkan ke reviewer pengganti\.?$/i,
    (m) => `All active review queues from ${m[1].trim()} were transferred to the replacement reviewer.`,
  ],
  [
    /^Kredensial akun untuk ([^\n]{1,120}) akan dikirim ke ([^\n]{1,120})\.?$/i,
    (m) => `Account credentials for ${m[1].trim()} will be sent to ${m[2].replace(/\.$/, '').trim()}.`,
  ],
  [
    /^(\d+)\s+akun\s+dijadwalkan\s+untuk\s+dihapus\s+secara\s+berurutan\.?$/i,
    (m) => `${m[1]} account(s) queued for sequential deletion.`,
  ],
  [
    /^Penghapusan reviewer ([^\n]{1,120}) diproses melalui antrean\.?$/i,
    (m) => `Deletion of reviewer ${m[1].trim()} is queued.`,
  ],
  [
    /^(\d+)\s+reviewer\s+akan\s+diproses\s+satu\s+per\s+satu\.(.*)$/i,
    (m) => `${m[1]} reviewer(s) will be processed sequentially. Progress is saved if you reload.`,
  ],
  [
    /^(\d+)\s+quiz\s+akan\s+diproses\s+satu\s+per\s+satu\.(.*)$/i,
    (m) => `${m[1]} quiz(zes) will be processed sequentially. Progress is saved if you reload.`,
  ],
  [/^Quiz\s+untuk\s+"(.+)"\s+berhasil\s+disimpan\.?$/i, (m) => `Quiz for "${m[1]}" saved successfully.`],
  [/^Quiz untuk ([^\n]{1,120}) akan dihapus\.?$/i, (m) => `Quiz for ${m[1].trim()} will be deleted.`],
  [
    /^Departemen\s+"(.+)"\s+akan\s+dihapus\s+dari\s+daftar\s+pilihan\.?$/i,
    (m) => `Department "${m[1]}" will be removed from options.`,
  ],
  [
    /^Jabatan\s+"(.+)"\s+akan\s+dihapus\s+dari\s+daftar\s+pilihan\.?$/i,
    (m) => `Position "${m[1]}" will be removed from options.`,
  ],
  [
    /^Penempatan\s+plant\s+"(.+)"\s+akan\s+dihapus\s+dari\s+daftar\s+pilihan\.?$/i,
    (m) => `Plant "${m[1]}" will be removed from options.`,
  ],
  [
    /^Riwayat chat ([^\n]{1,120}) berhasil dihapus\.?$/i,
    (m) => `Chat history for ${m[1].trim()} deleted successfully.`,
  ],
  [
    /^Seluruh riwayat chat dengan ([^\n]{1,120}) \(NPK ([^)\n]{1,40})\) akan dihapus permanen\.?$/i,
    (m) => `All chat history with ${m[1].trim()} (NPK ${m[2].trim()}) will be permanently deleted.`,
  ],
  [
    /^Diskusi\s+berhasil\s+diubah\s+ke\s+status\s+"(.+)"\.?$/i,
    (m) => `Discussion status updated to "${lookupDict(m[1]) || m[1]}".`,
  ],
  [
    /^Notifikasi terkirim ke ([^\n]{1,160})$/i,
    (m) =>
      `Notification sent to ${m[1].replace(/penerima/i, 'recipient(s)').replace(/Email masuk antrean\./i, 'Email queued.')}`,
  ],
  [
    /^Hak akses untuk ([^\n]{1,120}) berhasil disimpan\.?$/i,
    (m) => `Permissions for ${m[1].trim()} saved successfully.`,
  ],
  [
    /^Layanan\s+LMS\s+bermasalah\s+\(HTTP\s+(\d+)\)\.\s*Coba\s+kembali\.?$/i,
    (m) => `LMS service error (HTTP ${m[1]}). Please try again.`,
  ],
  [
    /^Apakah\s+Anda\s+yakin\s+ingin\s+menghapus\s+konten\s+"(.+)"\??$/i,
    (m) => `Are you sure you want to delete "${m[1]}"?`,
  ],
  [/^"(.+)"\s+telah\s+dihapus\s+dari\s+sesi\.?$/i, (m) => `"${m[1]}" has been removed from the session.`],
  [
    /^Pengaturan\s+disimpan\s+dan\s+(\d+)\s+student\s+langsung\s+terdaftar\.?$/i,
    (m) => `Settings saved and ${m[1]} student(s) enrolled immediately.`,
  ],
  [
    /^(\d+)\s+soal\s+berhasil\s+(dimuat|diimpor|ditambahkan\s+ke\s+daftar)\s*\((.+)\)\.?$/i,
    (m) => {
      let verb = 'loaded';
      if (m[2].includes('diimpor')) verb = 'imported';
      else if (m[2].includes('ditambahkan')) verb = 'added';
      return `${m[1]} question(s) successfully ${verb} (${m[3].replace(/Total\s+Skor/i, 'Total Score')}).`;
    },
  ],
  [
    /^Total\s+skor\s+soal\s+wajib\s+tepat\s+100\s+pada:\s?([^\n]{1,160})$/i,
    (m) => `Question score weights must total 100 for: ${m[1].trim()}`,
  ],
  [/^Validasi\s+Import\s+Gagal\s*\((\d+)\s+Kesalahan\)$/i, (m) => `Import Validation Failed (${m[1]} Errors)`],
  [/^Impor\s+(\d+)\s+Soal\s*\((\d+)\s+Poin\)$/i, (m) => `Import ${m[1]} Questions (${m[2]} Points)`],
  [
    /^Ganti\s+Daftar\s+Soal\s+dengan\s+(\d+)\s+Soal\s+Baru\?$/i,
    (m) => `Replace Question List with ${m[1]} New Questions?`,
  ],
  [
    /^(\d+)\s+jenis\s+data\s+pilihan\s+Anda\s+akan\s+diunduh\s+ke\s+file\s+JSON\.?$/i,
    (m) => `${m[1]} selected dataset(s) will be downloaded as a JSON file.`,
  ],
  [/^(Backup|Restore)\s+gagal\s*\(HTTP\s+(\d+)\)\.?$/i, (m) => `${m[1]} failed (HTTP ${m[2]}).`],
  [/^Backend\s+memberi\s+HTTP\s+(\d+)\.?$/i, (m) => `Backend returned HTTP ${m[1]}.`],
  [/^(\d+)\s+menit\s+baca$/i, (m) => `${m[1]} min read`],
  [/^(\d+)\s+menit\s+tonton$/i, (m) => `${m[1]} min watch`],
  [/^(\d+)\s+soal\s+Pretest$/i, (m) => `${m[1]} Pre-Test questions`],
  [/^Kelola\s+Soal\s+Pretest\s*\((\d+)\)$/i, (m) => `Manage Pre-Test (${m[1]})`],
  [
    /^Pretest\s+aktif\s+dengan\s+(\d+)\s+soal\s*\(KKM\s*(\d+)\)\.?$/i,
    (m) => `Pre-Test active with ${m[1]} questions (Pass ${m[2]}).`,
  ],
  [
    /^(\d+)\s+konten\s+materi\s*·\s*(\d+)\s+soal\s+Quiz\s+Modul$/i,
    (m) => `${m[1]} materials · ${m[2]} Module Quiz questions`,
  ],
  [/^Quiz\s+Modul\s*\((\d+)\s+soal\)$/i, (m) => `Module Quiz (${m[1]} questions)`],
  [/^Sesi\s*&\s*Materi\s*\((\d+)\s+sesi\)$/i, (m) => `Sessions & Materials (${m[1]} sessions)`],
  [
    /^Student\s+Mengerjakan\s*\((\d+)\s+aktif\s*·\s*(\d+)\s+peserta\)$/i,
    (m) => `Active Learners (${m[1]} active · ${m[2]} enrolled)`,
  ],
  [/^Post\s+Test\s*\((\d+)\s+soal\)$/i, (m) => `Post Test (${m[1]} questions)`],
  [/^Target\s+Peserta\s*\((.+)\)$/i, (m) => `Target Learners (${m[1]})`],
  [/^Review\s*&\s*Publikasi\s*\((.+)\)$/i, (m) => `Review & Publish (${m[1].replace(/Dipublikasikan/i, 'Published')})`],
  [
    /^(\d+)\s+selesai\s*·\s*(\d+)\s+belum\s+mulai\s*·\s*(\d+)\s+terdaftar$/i,
    (m) => `${m[1]} completed · ${m[2]} not started · ${m[3]} enrolled`,
  ],
  [
    /^Aktif\s+di\s+portal\s+Student\s{0,4}·\s{0,4}([^·\n]{1,120})\s{0,4}·\s{0,4}(\d{1,8})\s+student\s+aktif$/i,
    (m) => `Active on Student portal · ${m[1]} · ${m[2]} active students`,
  ],
  [/^Target:\s*Specific\s*\((\d+)\s+student\)$/i, (m) => `Target: Specific (${m[1]} students)`],
  [/^(\d+)\s+ujian\s+siap\s+dipublikasikan$/i, (m) => `${m[1]} exam(s) ready to release`],
  [/^([A-Z0-9-]+)\s*·\s*UJIAN\s*\((\d+)\)$/i, (m) => `${m[1]} · EXAMS (${m[2]})`],
  [/^Student\s+Selesai\s+100%\s*\((\d+)\)$/i, (m) => `100% Completed Students (${m[1]})`],
  [/^Semua\s+Dokumen\s+Terkirim\s*\((\d+)\)$/i, (m) => `All Sent Documents (${m[1]})`],
  [
    /^([^—\n]{1,120})\s{0,4}—\s{0,4}(\d{1,8})\s+(?:course|kursus)\s+selesai$/i,
    (m) => `${m[1]} — ${m[2]} courses completed`,
  ],
  [/^Semua\s+Modul\s*\((\d+)\)$/i, (m) => `All Modules (${m[1]})`],
  [/^Menampilkan\s+(\d+)\s+dari\s+(\d+)\s+izin\s+sistem\.?$/i, (m) => `Showing ${m[1]} of ${m[2]} system permissions.`],
  [/^PERCAKAPAN\s+SISWA\s*\((\d+)\)$/i, (m) => `STUDENT CONVERSATIONS (${m[1]})`],
  [/^Semua\s+Catatan\s*\((\d+)\)$/i, (m) => `All Records (${m[1]})`],
  [
    /^Menampilkan\s+(\d+)\s+dari\s+(\d+)\s+catatan\s+aktivitas\s+terbaru\.?$/i,
    (m) => `Showing ${m[1]} of ${m[2]} latest activity logs.`,
  ],
  [/^Unduh\s+Data\s+Pilihan\s*\((\d+)\)$/i, (m) => `Download Selected Data (${m[1]})`],
  [
    /^(\d+)\s+dari\s+(\d+)\s+jenis\s+data\s+dipilih\s+secara\s+manual\.?$/i,
    (m) => `${m[1]} of ${m[2]} datasets selected manually.`,
  ],
  [/^Daftar\s+Sesi\s*\((\d+)\)$/i, (m) => `Session List (${m[1]})`],
  [
    /^Perbarui\s+foto\s+profil,\s+identitas,\s+peran,\s+organisasi,\s+dan\s+kredensial\s+([^\n]{1,160})$/i,
    (m) => `Update profile photo, identity, role, organization, and credentials for ${m[1]}`,
  ],
  [/^Kelola\s+diskusi\s+peserta\s+untuk\s+([^\n]{1,160})$/i, (m) => `Manage learner discussions for ${m[1]}`],
  [/^Halaman\s+(\d+)$/i, (m) => `Page ${m[1]}`],
  [/^Ketik\s+nomor\s+halaman\s*\((.+)\)\s+lalu\s+tekan\s+Enter$/i, (m) => `Type page number (${m[1]}) and press Enter`],
  [/^Sampul\s+([^\n]{1,160})$/i, (m) => `Cover for ${m[1]}`],
  [
    /^Hapus\s+(course|kursus|akun)\s+([^\n]{1,160})$/i,
    (m) => `Delete ${['course', 'kursus'].includes(m[1].toLowerCase()) ? 'course' : 'account'} ${m[2]}`,
  ],
  [/^Pilih\s+akun\s+([^\n]{1,160})$/i, (m) => `Select account ${m[1]}`],
  [/^Kirim\s+sertifikat\s+untuk\s+([^\n]{1,160})$/i, (m) => `Send certificate for ${m[1]}`],
  [/^Ekspor\s+nilai\s+([^\n]{1,160})$/i, (m) => `Export grades for ${m[1]}`],
  [/^Masuk\s+forum\s+([^\n]{1,160})$/i, (m) => `Enter forum ${m[1]}`],
  [
    /^Showing\s+(\d+)\s+of\s+(\d+)\s+(?:course|kursus)\s+yang\s+tersedia\.?$/i,
    (m) => `Showing ${m[1]} of ${m[2]} available courses.`,
  ],
  [/^(\d+)\s+of\s+(\d+)\s+akun$/i, (m) => `${m[1]} of ${m[2]} accounts`],
  [/^(?:course|kursus)\s+yang\s+tersedia\.?$/i, () => 'available courses.'],
  [/^akun$/i, () => 'accounts'],
  [/^Status:\s*Dipublikasikan$/i, () => 'Status: Published'],
  [/^(\d+)\s+Sesi\s*·\s*(\d+)\s+(Materi|Materials)$/i, (m) => `${m[1]} Sessions · ${m[2]} Materials`],
  [/^(\d+)\s*\/\s*(\d+)\s+syarat$/i, (m) => `${m[1]} / ${m[2]} requirements`],
  [
    /^(Mandatory|Optional|Wajib|Pilihan|Opsional)\s*·\s*(\d+)\s+Sesi\s+Diskusi$/i,
    (m) => `${/^wajib|mandatory$/i.test(m[1]) ? 'Mandatory' : 'Optional'} · ${m[2]} Discussion Sessions`,
  ],
  [/^(\d+)\s+Wajib\s*·\s*(\d+)\s+(Pilihan|Opsional|Optional)$/i, (m) => `${m[1]} Mandatory · ${m[2]} Optional`],
  [/^PERCAKAPAN\s*\((\d+)\)$/i, (m) => `CONVERSATIONS (${m[1]})`],
  [/^(\d+)\s+Sesi\s+Diskusi$/i, (m) => `${m[1]} Discussion Sessions`],
  [/^LANGKAH\s+(\d+)$/i, (m) => `STEP ${m[1]}`],
  [/^(\+\d+)\s+lagi$/i, (m) => `${m[1]} more`],
  [/^Notifikasi\s+baru\s*·\s*(\d+)$/i, (m) => `New notifications · ${m[1]}`],
  [/^Aktivitas\s+baru\s*·\s*(\d+)$/i, (m) => `New activities · ${m[1]}`],
  [/^Notifikasi\s+baru$/i, () => 'New notification'],
  [/^Aktivitas\s+baru$/i, () => 'New activity'],
  [/^Antrean\s*#([a-z0-9-]+)$/i, (m) => `Queue #${m[1]}`],
  [/^Sinkronisasi terakhir gagal: ([^\n]{1,200})$/i, (m) => `Last sync failed: ${m[1]}`],
  [
    /^DENSO\s+Learning\s+Management\s+System\s*·\s*Kode\s+Status\s+HTTP\s+(\d+)$/i,
    (m) => `DENSO Learning Management System · HTTP Status Code ${m[1]}`,
  ],
  [
    /^(\d{1,2})\s+(Mei|Agu|Okt|Des)\s+(\d{4})(.*)$/i,
    (m) => {
      const mon = { mei: 'May', agu: 'Aug', okt: 'Oct', des: 'Dec' };
      return `${m[1]} ${mon[m[2].toLowerCase()] || m[2]} ${m[3]}${m[4]}`;
    },
  ],
  [
    /^(Mei|Agu|Okt|Des)\s+(\d{4})$/i,
    (m) => {
      const mon = { mei: 'May', agu: 'Aug', okt: 'Oct', des: 'Dec' };
      return `${mon[m[1].toLowerCase()] || m[1]} ${m[2]}`;
    },
  ],
  [
    /^(Aktifkan|Nonaktifkan|Enable|Disable) ([^\n]{1,120}) (untuk|for) (Admin|Administrator|Teacher|Reviewer|Student|Teacher \/ Pengajar|Admin \/ Pengelola|Student \/ Peserta)$/i,
    (m) => {
      const prefix = /^(?:nonaktif|disable)/i.test(m[1]) ? 'Disable' : 'Enable';
      const perm = lookupDict(m[2].trim()) || m[2].trim();
      const role = lookupDict(m[4].trim()) || m[4].trim();
      return `${prefix} ${perm} for ${role}`;
    },
  ],
  [
    /^([^\n]{1,120})\s+(untuk|for)\s+(Admin|Administrator|Teacher|Reviewer|Student|Teacher \/ Pengajar|Admin \/ Pengelola|Student \/ Peserta)$/i,
    (m) => {
      const left = lookupDict(m[1].trim()) || m[1].trim();
      const right = lookupDict(m[3].trim()) || m[3].trim();
      return `${left} for ${right}`;
    },
  ],
  [/^Edit\s+sesi\s+([^\n]{1,160})$/i, (m) => `Edit session ${m[1]}`],
  [/^Tampilkan\s+konten\s+([^\n]{1,160})$/i, (m) => `Show content for ${m[1]}`],
  [/^Sembunyikan\s+konten\s+([^\n]{1,160})$/i, (m) => `Hide content for ${m[1]}`],
  [/^Nonaktifkan\s+([^\n]{1,160})$/i, (m) => `Disable ${m[1]}`],
  [/^Edit\s+([^\n]{1,120})$/i, (m) => `Edit ${m[1]}`],
  [/^Pilih\s+([^\n]{1,120})$/i, (m) => `Select ${m[1]}`],
];

function translateForTargetPhrase(trimmed, raw) {
  const lowerTrimmed = trimmed.toLowerCase();
  let sepIdx = lowerTrimmed.indexOf(' untuk ');
  let sepLen = 7;
  if (sepIdx <= 0) {
    sepIdx = lowerTrimmed.indexOf(' for ');
    sepLen = 5;
  }
  if (sepIdx <= 0) return null;

  let left = trimmed.slice(0, sepIdx).trim();
  const right = trimmed.slice(sepIdx + sepLen).trim();
  if (!left || !right || right.length > 120) return null;

  let prefix = '';
  const lm = left.match(/^(Aktifkan|Nonaktifkan|Disable|Enable)\s+/i);
  if (lm) {
    prefix = /^(?:nonaktif|disable)/i.test(lm[1]) ? 'Disable ' : 'Enable ';
    left = left.slice(lm[0].length).trim();
  }
  const mappedLeft = lookupDict(left);
  const mappedRight = lookupDict(right);
  if (!prefix && !mappedLeft && !mappedRight) return null;
  return raw.replace(trimmed, `${prefix}${mappedLeft || left} for ${mappedRight || right}`);
}

// Translates a raw UI string into English via dictionary lookup and dynamic pattern rules.
export function translateRaw(raw) {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;

  const direct = lookupDict(trimmed);
  if (direct !== null) return raw.replace(trimmed, direct);

  for (const [regex, formatter] of PATTERN_RULES) {
    const match = trimmed.match(regex);
    if (match) return raw.replace(trimmed, formatter(match));
  }

  const actionMatch = trimmed.match(/^(Buka|Unduh|Hapus)\s+([^\n]{1,160})$/i);
  if (
    actionMatch &&
    !/^Hapus\s+(Akun|Course|Nilai|Quiz|Riwayat|Departemen|Jabatan|Penempatan|Sertifikat|Reviewer)/i.test(trimmed)
  ) {
    const verb = { buka: 'Open', unduh: 'Download', hapus: 'Delete' };
    return raw.replace(trimmed, `${verb[actionMatch[1].toLowerCase()]} ${actionMatch[2]}`);
  }

  return translateForTargetPhrase(trimmed, raw);
}
