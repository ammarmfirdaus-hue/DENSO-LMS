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
  const punctMatch = trimmed.match(/^([^:.?!…]{1,200}(?:[:.?!…]+[^:.?!…]{1,200}){0,3})([:.?!…]{1,5})$/);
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
  data: 'entries', sesi: 'sessions', course: 'courses', kursus: 'courses',
  pengguna: 'users', notifikasi: 'notifications', utas: 'threads',
  topik: 'topics', siswa: 'students', peserta: 'learners',
  materi: 'materials', soal: 'questions',
};

const PATTERN_RULES = [
  [/^Halo,\s{0,4}([^\n]{1,120})$/, (m) => `Hello, ${m[1]}`],
  [/^Menampilkan\s+(\S{1,40})\s+dari\s+(\d{1,12})\s+(data|sesi|course|pengguna|notifikasi|utas|kursus|topik|siswa|peserta)$/i, (m) => `Showing ${m[1]} of ${m[2]} ${STATIC_UNIT_MAP[m[3].toLowerCase()] || m[3]}`],
  [/^Total\s+(\d+)\s+(course|kursus|pengguna|peserta|materi|sesi|data|utas|topik|soal)\s*(terdaftar)?$/i, (m) => `${m[1]} total ${STATIC_UNIT_MAP[m[2].toLowerCase()] || m[2]}${m[3] ? ' registered' : ''}`],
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
  [/^Total\s+(\d+)\s+course$/i, (m) => `${m[1]} total courses`],
  [/^(\d+)\s+Course$/i, (m) => `${m[1]} Courses`],
  [/^Sesi\s+(\d{1,6})\s+·\s+([^\n]{1,160})$/i, (m) => `Session ${m[1]} · ${m[2]}`],
  [/^([^()\n]{1,160})\s{0,4}\((\d{1,8})\s+berjalan\)$/i, (m) => `${m[1]} (${m[2]} in progress)`],
  [/^(\d+)\s+Wajib\s*·\s*(\d+)\s+(Pilihan|Optional)$/i, (m) => `${m[1]} Mandatory · ${m[2]} Optional`],
  [/^(\d+)\s+materi\s+terpublikasi$/i, (m) => `${m[1]} published materials`],
  [/^Nilai\s+([0-9.,]+)$/i, (m) => `Score ${m[1]}`],
  [/^(\d+)\s+selesai\s+dari\s+(\d+)\s+Aktivitas$/i, (m) => `${m[1]} completed of ${m[2]} Activities`],
  [/^(\d+)\s+kejadian$/i, (m) => `${m[1]} events`],
  [/^(\d+)\s+course\s+menunggu\s+persetujuan\s+reviewer$/i, (m) => `${m[1]} courses awaiting reviewer approval`],
  [/^(\d+)\s+permintaan\s+akses\s+course\s*→$/i, (m) => `${m[1]} course access requests →`],
  [/^(\d+)\s+permintaan$/i, (m) => `${m[1]} requests`],
  [/^(\d+)\s+hari\s+lalu$/i, (m) => { const n = Number(m[1]); return `${n} ${n === 1 ? 'day' : 'days'} ago`; }],
  [/^(\d+)\s+jam\s+lalu$/i, (m) => { const n = Number(m[1]); return `${n} ${n === 1 ? 'hour' : 'hours'} ago`; }],
  [/^(\d+)\s+menit\s+lalu$/i, (m) => { const n = Number(m[1]); return `${n} ${n === 1 ? 'minute' : 'minutes'} ago`; }],
  [/^(\d+)\s+selesai\s+dari\s+(\d+)$/i, (m) => `${m[1]} completed of ${m[2]}`],
  [/^(\d{1,2})\s+(Mei|Agu|Okt|Des)\s+(\d{4})(.*)$/i, (m) => { const mon = { mei: 'May', agu: 'Aug', okt: 'Oct', des: 'Dec' }; return `${m[1]} ${mon[m[2].toLowerCase()] || m[2]} ${m[3]}${m[4]}`; }],
  [/^(\d+)\s+Terbit$/i, (m) => `${m[1]} Issued`],
  [/^(\d+)\s+dinilai$/i, (m) => `${m[1]} graded`],
  [/^(\d+)\/(\d+)\s+benar$/i, (m) => `${m[1]}/${m[2]} correct`],
  [/^(\d+)\s+menit\s+baca$/i, (m) => `${m[1]} min read`],
  [/^(\d+)\s+soal\s+Pretest$/i, (m) => `${m[1]} Pre-Test questions`],
  [/^Kelola\s+Soal\s+Pretest\s*\((\d+)\)$/i, (m) => `Manage Pre-Test (${m[1]})`],
  [/^Pretest\s+aktif\s+dengan\s+(\d+)\s+soal\s*\(KKM\s*(\d+)\)\.?$/i, (m) => `Pre-Test active with ${m[1]} questions (Pass ${m[2]}).`],
  [/^(\d+)\s+konten\s+materi\s*·\s*(\d+)\s+soal\s+Quiz\s+Modul$/i, (m) => `${m[1]} materials · ${m[2]} Module Quiz questions`],
  [/^Quiz\s+Modul\s*\((\d+)\s+soal\)$/i, (m) => `Module Quiz (${m[1]} questions)`],
  [/^Sesi\s*&\s*Materi\s*\((\d+)\s+sesi\)$/i, (m) => `Sessions & Materials (${m[1]} sessions)`],
  [/^Student\s+Mengerjakan\s*\((\d+)\s+aktif\s*·\s*(\d+)\s+peserta\)$/i, (m) => `Active Learners (${m[1]} active · ${m[2]} enrolled)`],
  [/^Post\s+Test\s*\((\d+)\s+soal\)$/i, (m) => `Post Test (${m[1]} questions)`],
  [/^Target\s+Peserta\s*\((.+)\)$/i, (m) => `Target Learners (${m[1]})`],
  [/^Review\s*&\s*Publikasi\s*\((.+)\)$/i, (m) => `Review & Publish (${m[1].replace(/Dipublikasikan/i, 'Published')})`],
  [/^(\d+)\s+selesai\s*·\s*(\d+)\s+belum\s+mulai\s*·\s*(\d+)\s+terdaftar$/i, (m) => `${m[1]} completed · ${m[2]} not started · ${m[3]} enrolled`],
  [/^Aktif\s+di\s+portal\s+Student\s{0,4}·\s{0,4}([^·\n]{1,120})\s{0,4}·\s{0,4}(\d{1,8})\s+student\s+aktif$/i, (m) => `Active on Student portal · ${m[1]} · ${m[2]} active students`],
  [/^Target:\s*Specific\s*\((\d+)\s+student\)$/i, (m) => `Target: Specific (${m[1]} students)`],
  [/^(\d+)\s+ujian\s+siap\s+dipublikasikan$/i, (m) => `${m[1]} exam(s) ready to release`],
  [/^([A-Z0-9-]+)\s*·\s*UJIAN\s*\((\d+)\)$/i, (m) => `${m[1]} · EXAMS (${m[2]})`],
  [/^Student\s+Selesai\s+100%\s*\((\d+)\)$/i, (m) => `100% Completed Students (${m[1]})`],
  [/^Semua\s+Dokumen\s+Terkirim\s*\((\d+)\)$/i, (m) => `All Sent Documents (${m[1]})`],
  [/^([^—\n]{1,120})\s{0,4}—\s{0,4}(\d{1,8})\s+course\s+selesai$/i, (m) => `${m[1]} — ${m[2]} courses completed`],
  [/^Semua\s+Modul\s*\((\d+)\)$/i, (m) => `All Modules (${m[1]})`],
  [/^Menampilkan\s+(\d+)\s+dari\s+(\d+)\s+izin\s+sistem\.?$/i, (m) => `Showing ${m[1]} of ${m[2]} system permissions.`],
  [/^PERCAKAPAN\s+SISWA\s*\((\d+)\)$/i, (m) => `STUDENT CONVERSATIONS (${m[1]})`],
  [/^Semua\s+Catatan\s*\((\d+)\)$/i, (m) => `All Records (${m[1]})`],
  [/^Menampilkan\s+(\d+)\s+dari\s+(\d+)\s+catatan\s+aktivitas\s+terbaru\.?$/i, (m) => `Showing ${m[1]} of ${m[2]} latest activity logs.`],
  [/^Unduh\s+Data\s+Pilihan\s*\((\d+)\)$/i, (m) => `Download Selected Data (${m[1]})`],
  [/^(\d+)\s+dari\s+(\d+)\s+jenis\s+data\s+dipilih\s+secara\s+manual\.?$/i, (m) => `${m[1]} of ${m[2]} datasets selected manually.`],
  [/^Daftar\s+Sesi\s*\((\d+)\)$/i, (m) => `Session List (${m[1]})`],
  [/^Perbarui\s+foto\s+profil,\s+identitas,\s+peran,\s+organisasi,\s+dan\s+kredensial\s+([^\n]{1,160})$/i, (m) => `Update profile photo, identity, role, organization, and credentials for ${m[1]}`],
  [/^Kelola\s+diskusi\s+peserta\s+untuk\s+([^\n]{1,160})$/i, (m) => `Manage learner discussions for ${m[1]}`],
  [/^Halaman\s+(\d+)$/i, (m) => `Page ${m[1]}`],
  [/^Ketik\s+nomor\s+halaman\s*\((.+)\)\s+lalu\s+tekan\s+Enter$/i, (m) => `Type page number (${m[1]}) and press Enter`],
  [/^Sampul\s+([^\n]{1,160})$/i, (m) => `Cover for ${m[1]}`],
  [/^Hapus\s+(course|akun)\s+([^\n]{1,160})$/i, (m) => `Delete ${m[1].toLowerCase() === 'course' ? 'course' : 'account'} ${m[2]}`],
  [/^Nonaktifkan\s+([^\n]{1,160})$/i, (m) => `Disable ${m[1]}`],
  [/^Pilih\s+akun\s+([^\n]{1,160})$/i, (m) => `Select account ${m[1]}`],
  [/^Kirim\s+sertifikat\s+untuk\s+([^\n]{1,160})$/i, (m) => `Send certificate for ${m[1]}`],
  [/^Ekspor\s+nilai\s+([^\n]{1,160})$/i, (m) => `Export grades for ${m[1]}`],
  [/^Masuk\s+forum\s+([^\n]{1,160})$/i, (m) => `Enter forum ${m[1]}`],
  [/^Showing\s+(\d+)\s+of\s+(\d+)\s+course\s+yang\s+tersedia\.?$/i, (m) => `Showing ${m[1]} of ${m[2]} available courses.`],
  [/^(\d+)\s+of\s+(\d+)\s+akun$/i, (m) => `${m[1]} of ${m[2]} accounts`],
  [/^course\s+yang\s+tersedia\.?$/i, () => 'available courses.'],
  [/^akun$/i, () => 'accounts'],
  [/^Status:\s*Dipublikasikan$/i, () => 'Status: Published'],
  [/^([^\n]{1,120})\s+untuk\s+(Admin|Administrator|Teacher|Reviewer|Student)$/i, (m) => `${m[1]} for ${m[2]}`],
];

// Translates a raw UI string into English via dictionary lookup and dynamic pattern rules.
export function translateRaw(raw) {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 260) return null;

  const direct = lookupDict(trimmed);
  if (direct !== null) return raw.replace(trimmed, direct);

  let m;
  if ((m = trimmed.match(/^(Buka|Unduh|Hapus)\s+([^\n]{1,160})$/i)) && !/^Hapus\s+(Akun|Course|Nilai|Quiz|Riwayat|Departemen|Jabatan|Penempatan|Sertifikat|Reviewer)/i.test(trimmed)) {
    const verb = { buka: 'Open', unduh: 'Download', hapus: 'Delete' };
    return raw.replace(trimmed, `${verb[m[1].toLowerCase()]} ${m[2]}`);
  }

  for (const [regex, formatter] of PATTERN_RULES) {
    m = trimmed.match(regex);
    if (m) return raw.replace(trimmed, formatter(m));
  }

  const lowerTrimmed = trimmed.toLowerCase();
  const splitIdx = lowerTrimmed.indexOf(' untuk ') !== -1 ? lowerTrimmed.indexOf(' untuk ') : lowerTrimmed.indexOf(' for ');
  if (splitIdx > 0) {
    const sepLen = lowerTrimmed.slice(splitIdx).startsWith(' untuk ') ? 7 : 5;
    let left = trimmed.slice(0, splitIdx).trim();
    const right = trimmed.slice(splitIdx + sepLen).trim();
    if (left && right && right.length <= 120) {
      let prefix = '';
      const lm = left.match(/^(Aktifkan|Nonaktifkan|Disable|Enable)\s+/i);
      if (lm) {
        prefix = /^(?:nonaktif|disable)/i.test(lm[1]) ? 'Disable ' : 'Enable ';
        left = left.slice(lm[0].length).trim();
      }
      return raw.replace(trimmed, `${prefix}${lookupDict(left) || left} for ${lookupDict(right) || right}`);
    }
  }

  return null;
}

