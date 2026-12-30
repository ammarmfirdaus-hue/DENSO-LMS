import {
  Award,
  BookOpen,
  ClipboardCheck,
  Cog,
  FileText,
  History,
  Layers,
  LogIn,
  MessageCircle,
  MessageSquare,
  Bell,
} from 'lucide-react';
import { downloadStyledXlsx, formatNpkAndName } from '../../../utils/xlsx-export';
import { formatActivityDate } from './activityUtils';

export const ACTIVITY_CATEGORY_META = {
  all: {
    label: 'Semua Aktivitas',
    icon: History,
    tone: 'bg-slate-100 text-slate-700 dark:bg-[#242424] dark:text-[#d4d4d4]',
  },
  exam: {
    label: 'Ujian & Quiz',
    icon: ClipboardCheck,
    tone: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/60',
  },
  course: {
    label: 'Course & Enrollment',
    icon: BookOpen,
    tone: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-200 dark:border-blue-800/60',
  },
  material: {
    label: 'Materi & Belajar',
    icon: FileText,
    tone: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-800/60',
  },
  certificate: {
    label: 'Sertifikat',
    icon: Award,
    tone: 'bg-red-50 text-primary border-red-200 dark:bg-red-950/50 dark:text-red-200 dark:border-red-800/60',
  },
  forum: {
    label: 'Forum Diskusi',
    icon: MessageSquare,
    tone: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-200 dark:border-purple-800/60',
  },
  scorm: {
    label: 'SCORM & xAPI',
    icon: Layers,
    tone: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-200 dark:border-teal-800/60',
  },
  auth: {
    label: 'Login & Sesi',
    icon: LogIn,
    tone: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800/60',
  },
  job: {
    label: 'Antrean Job',
    icon: Cog,
    tone: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-[#242424] dark:text-[#d4d4d4] dark:border-[#3f3f3f]',
  },
  notification: {
    label: 'Notifikasi',
    icon: Bell,
    tone: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800/60',
  },
  chat: {
    label: 'Live Chat',
    icon: MessageCircle,
    tone: 'bg-pink-50 text-pink-700 border-pink-200 dark:bg-pink-950/50 dark:text-pink-200 dark:border-pink-800/60',
  },
  system: {
    label: 'Sistem & Audit',
    icon: History,
    tone: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-[#242424] dark:text-[#d4d4d4] dark:border-[#3f3f3f]',
  },
};

export function getCategoryMeta(category = 'system') {
  return ACTIVITY_CATEGORY_META[category] || ACTIVITY_CATEGORY_META.system;
}

export function formatReadingDuration(totalSeconds) {
  const sec = Math.max(0, Math.round(Number(totalSeconds) || 0));
  if (sec <= 0) return '0 dtk';
  if (sec < 60) return `${sec} dtk`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins < 60) return rem > 0 ? `${mins}m ${rem}d` : `${mins} mnt`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours}j ${remMins}m` : `${hours} jam`;
}

export function formatRelativeTime(value) {
  if (!value) return 'Belum ada aktivitas';
  const ts = new Date(value).getTime();
  if (!Number.isFinite(ts)) return 'Waktu tidak tersedia';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay} hari lalu`;
  return formatActivityDate(value);
}

export function getRoleDisplayLabel(role = '') {
  const normalized = String(role || '').toLowerCase();
  if (normalized === 'admin') return 'Admin';
  if (normalized === 'reviewer') return 'Reviewer';
  if (normalized === 'teacher') return 'Teacher';
  return 'Student';
}

export function normalizeViolationEntries(logs) {
  if (!Array.isArray(logs)) return [];
  return logs.map((entry, idx) => {
    if (typeof entry === 'string') {
      return { id: `v-${idx}`, label: entry, time: null, reason: '' };
    }
    const reason = entry?.reason || entry?.type || entry?.message || entry?.event || 'Keluar tab / jendela ujian';
    const time = entry?.timestamp || entry?.at || entry?.occurred_at || entry?.time || null;
    return { id: `v-${idx}`, label: reason, time, reason };
  });
}

// Exports the user activity directory table into a styled DENSO LMS XLSX report.
export function exportUserDirectoryExcel(users = []) {
  const exportedAt = new Date();
  const exportTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(exportedAt);
  const studentsCount = users.filter((u) => u.role === 'student').length;
  const staffCount = users.length - studentsCount;
  const totalViolations = users.reduce((sum, u) => sum + Number(u.metrics?.violations_count || 0), 0);

  downloadStyledXlsx(`aktivitas-pengguna-denso-lms-${exportedAt.toISOString().slice(0, 10)}.xlsx`, {
    sheetName: 'Aktivitas User',
    tableName: 'AktivitasPengguna',
    title: 'RINGKASAN AKTIVITAS PENGGUNA — DENSO LMS',
    subtitle: `Diekspor pada ${exportTime}`,
    summary: `RINGKASAN:  TOTAL USER: ${users.length}   |   STUDENT: ${studentsCount}   |   TEACHER/STAFF: ${staffCount}   |   PELANGGARAN UJIAN: ${totalViolations}`,
    columns: [
      { header: 'NO', width: 7, type: 'int', align: 'center' },
      { header: 'NPK', width: 15, align: 'center' },
      { header: 'NAMA LENGKAP', width: 28, align: 'left' },
      { header: 'PERAN', width: 13, align: 'center' },
      { header: 'DEPARTEMEN', width: 22, align: 'left' },
      { header: 'JABATAN', width: 22, align: 'left' },
      { header: 'STATUS', width: 12, align: 'center' },
      { header: 'TOTAL LOG', width: 12, type: 'int', align: 'center' },
      { header: 'COURSE', width: 10, type: 'int', align: 'center' },
      { header: 'UJIAN', width: 10, type: 'int', align: 'center' },
      { header: 'PELANGGARAN', width: 14, type: 'int', align: 'center' },
      { header: 'AKTIVITAS TERAKHIR', width: 24, align: 'center' },
    ],
    rows: users.map((u, idx) => [
      idx + 1,
      u.npk,
      u.fullname,
      getRoleDisplayLabel(u.role).toUpperCase(),
      u.department || '-',
      u.position || '-',
      String(u.status || 'active').toUpperCase(),
      Number(u.metrics?.total_activities || 0),
      Number(u.metrics?.courses_count || 0),
      Number(u.metrics?.exam_attempts || 0),
      Number(u.metrics?.violations_count || 0),
      u.last_activity_at ? formatActivityDate(u.last_activity_at) : '-',
    ]),
    exportedAt,
  });
}

// Exports a single user's filtered timeline into a styled DENSO LMS XLSX audit report.
export function exportUserActivityDetailExcel(detail, timelineItems = []) {
  const user = detail?.user || {};
  const exportedAt = new Date();
  const exportTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(exportedAt);
  const safeNpk = String(user.npk || 'user').replace(/[^a-zA-Z0-9_-]/g, '');

  downloadStyledXlsx(`riwayat-aktivitas-${safeNpk}-${exportedAt.toISOString().slice(0, 10)}.xlsx`, {
    sheetName: 'Timeline Aktivitas',
    tableName: 'TimelineAktivitasUser',
    title: `RIWAYAT AKTIVITAS PENGGUNA — ${formatNpkAndName(user.npk, user.fullname)}`,
    subtitle: `Peran: ${getRoleDisplayLabel(user.role)}  |  Departemen: ${user.department || '-'}  |  Diekspor pada ${exportTime}`,
    summary: `RINGKASAN:  TOTAL EVENT: ${timelineItems.length}   |   STATUS AKUN: ${String(user.status || 'active').toUpperCase()}`,
    columns: [
      { header: 'NO', width: 7, type: 'int', align: 'center' },
      { header: 'WAKTU', width: 22, align: 'center' },
      { header: 'KATEGORI', width: 20, align: 'center' },
      { header: 'JUDUL AKTIVITAS', width: 32, align: 'left' },
      { header: 'STATUS', width: 14, align: 'center' },
      { header: 'SUMBER DATA', width: 22, align: 'center' },
      { header: 'DETAIL / DESKRIPSI', width: 54, align: 'left' },
    ],
    rows: timelineItems.map((ev, idx) => [
      idx + 1,
      ev.occurred_at ? formatActivityDate(ev.occurred_at) : '-',
      getCategoryMeta(ev.category).label,
      ev.title || '-',
      String(ev.status || 'INFO').toUpperCase(),
      ev.source || '-',
      ev.description || '-',
    ]),
    exportedAt,
  });
}
