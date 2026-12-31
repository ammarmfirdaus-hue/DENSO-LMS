import { downloadStyledXlsx, formatNpkAndName } from '../../../utils/xlsx-export';

const ACTIVITY_TYPE_LABELS = {
  course_completed: 'Kursus Selesai',
  course_enrolled: 'Terdaftar Course',
  material_completed: 'Materi Selesai',
  quiz_completed: 'Quiz Selesai',
  quiz_submitted: 'Quiz Dikirim',
  quiz_passed: 'Lulus Quiz',
  login: 'Masuk Portal',
  logout: 'Keluar Portal',
  profile_updated: 'Profil Diperbarui',
};

// Maps snake_case activity codes to human-readable Indonesian labels.
export function formatActivityType(type) {
  const raw = String(type || '').trim();
  if (!raw) return 'Aktivitas';
  const key = raw.toLowerCase();
  if (ACTIVITY_TYPE_LABELS[key]) return ACTIVITY_TYPE_LABELS[key];
  return raw.replaceAll('_', ' ').replaceAll(/\b\w/g, (ch) => ch.toUpperCase());
}

export const ROLE_COLOR_STYLES = {
  admin: {
    avatarBg:
      'bg-red-50 border border-red-200 text-red-700 dark:bg-red-950/45 dark:border-red-700/60 dark:text-red-300',
    border: 'border-red-200 dark:border-red-800/60',
  },
  reviewer: {
    avatarBg:
      'bg-purple-50 border border-purple-200 text-purple-700 dark:bg-purple-950/45 dark:border-purple-700/60 dark:text-purple-300',
    border: 'border-purple-200 dark:border-purple-800/60',
  },
  teacher: {
    avatarBg:
      'bg-emerald-50 border border-emerald-200 text-emerald-700 dark:bg-emerald-950/45 dark:border-emerald-700/60 dark:text-emerald-300',
    border: 'border-emerald-200 dark:border-emerald-800/60',
  },
  student: {
    avatarBg:
      'bg-slate-100 border border-outline/70 text-on-surface dark:bg-[#2a2a2a] dark:border-[#4a4a4a] dark:text-[#ededed]',
    border: 'border-slate-200 dark:border-[#3f3f3f]',
  },
};

// Exports filtered or selected user & reviewer accounts into a styled XLSX workbook.
export function exportUsersExcel(filteredUsers, { selectedOnly = false } = {}) {
  const list = Array.isArray(filteredUsers) ? filteredUsers : [];
  const exportedAt = new Date();
  const exportTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(exportedAt);
  const activeCount = list.filter((u) => u.status === 'active').length;
  const inactiveCount = list.length - activeCount;
  const roleCounts = list.reduce((acc, u) => {
    const r = String(u.role || 'lainnya').toUpperCase();
    acc[r] = (acc[r] || 0) + 1;
    return acc;
  }, {});
  const roleSummary = Object.entries(roleCounts)
    .map(([k, v]) => `${k}: ${v}`)
    .join('   |   ');
  const roleSuffix = roleSummary ? `   |   ${roleSummary}` : '';
  const filePrefix = selectedOnly ? 'pengguna-terpilih-denso-lms' : 'pengguna-denso-lms';

  downloadStyledXlsx(`${filePrefix}-${exportedAt.toISOString().slice(0, 10)}.xlsx`, {
    sheetName: 'Daftar Pengguna',
    tableName: 'DaftarPengguna',
    title: selectedOnly ? 'DAFTAR PENGGUNA TERPILIH — DENSO LMS' : 'DAFTAR PENGGUNA — DENSO LMS',
    subtitle: `Diekspor pada ${exportTime}`,
    summary: `RINGKASAN:  TOTAL: ${list.length}   |   AKTIF: ${activeCount}   |   NONAKTIF: ${inactiveCount}${roleSuffix}`,
    columns: [
      { header: 'NO', width: 7, type: 'int', align: 'center' },
      { header: 'NPK / NAMA', width: 32, align: 'left' },
      { header: 'EMAIL', width: 32, align: 'left' },
      { header: 'ROLE', width: 14, align: 'center' },
      { header: 'STATUS', width: 13, align: 'center' },
      { header: 'DEPARTEMEN', width: 22, align: 'left' },
      { header: 'JABATAN', width: 22, align: 'left' },
      { header: 'PLANT', width: 14, align: 'center' },
      { header: 'TELEPON', width: 18, align: 'center' },
      { header: 'TEMPAT LAHIR', width: 16, align: 'center' },
      { header: 'TANGGAL LAHIR', width: 16, align: 'center' },
      { header: 'TUGAS REVIEW AKTIF', width: 20, type: 'int', align: 'center' },
    ],
    rows: list.map((u, idx) => [
      idx + 1,
      formatNpkAndName(u.employee_npk, u.fullname),
      u.email || '-',
      String(u.role || '-').toUpperCase(),
      u.status === 'active' ? 'AKTIF' : 'NONAKTIF',
      u.department || '-',
      u.position || '-',
      u.plant || '-',
      u.phone_number || '-',
      u.birth_place || '-',
      u.birth_date ? String(u.birth_date).slice(0, 10) : '-',
      u.role === 'reviewer' ? Number(u.active_reviews || 0) : { value: '-', type: 'text', align: 'center' },
    ]),
    exportedAt,
  });
}
