import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  History,
  LogIn,
  PauseCircle,
  User,
  XCircle,
} from 'lucide-react';
import { downloadStyledXlsx, formatNpkAndName } from '../../../utils/xlsx-export';

const ACTIVITY_TYPE_LABELS = {
  course_created: 'Course Dibuat',
  course_updated: 'Course Diperbarui',
  course_published: 'Course Dipublikasi',
  course_unpublished: 'Publikasi Ditarik',
  course_approved: 'Course Disetujui',
  course_rejected: 'Revisi Course',
  course_submitted: 'Diajukan Review',
  course_deleted: 'Course Dihapus',
  material_submitted: 'Materi Diajukan',
  material_approved: 'Materi Disetujui',
  material_rejected: 'Materi Ditolak',
  quiz_submitted: 'Quiz Dikerjakan',
  grade_published: 'Nilai Dipublikasi',
  user_created: 'Pengguna Dibuat',
  user_updated: 'Pengguna Diperbarui',
  seed_system: 'Inisialisasi Sistem',
  backup_created: 'Backup Dibuat',
  restore_completed: 'Pemulihan Selesai',
  login: 'Login Portal',
};

// Maps activity type/source/status to the most specific row icon.
export function getActivityIcon(type = '', source = '', status = '') {
  const value = String(type).toLowerCase();
  if (source === 'job' || value.includes('job') || value.includes('antrean')) {
    if (status === 'failed' || value.includes('failed') || value.includes('gagal')) return XCircle;
    if (status === 'stopped' || value.includes('stopped') || value.includes('henti')) return PauseCircle;
    return CheckCircle2;
  }
  if (value.includes('login')) return LogIn;
  if (value.includes('course')) return BookOpen;
  if (value.includes('material')) return FileText;
  if (value.includes('user') || value.includes('account')) return User;
  if (value.includes('quiz') || value.includes('grade')) return ClipboardCheck;
  return History;
}

// Maps known activity codes to display labels, falling back to title-cased words.
export function formatActivityTypeLabel(type = '') {
  const raw = String(type || '').trim();
  if (!raw) return 'Umum';
  const normalized = raw.toLowerCase();
  if (ACTIVITY_TYPE_LABELS[normalized]) return ACTIVITY_TYPE_LABELS[normalized];
  return normalized
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function formatActivityDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Waktu tidak tersedia'
    : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

// Exports filtered activity and background-job rows into a styled XLSX workbook.
export function exportActivityExcel(filtered) {
  const exportedAt = new Date();
  const exportTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(exportedAt);
  const failedCount = filtered.filter(
    (it) => String(it.item_status || it.status || '').toLowerCase() === 'failed'
  ).length;
  const completedCount = filtered.filter(
    (it) => String(it.item_status || it.status || '').toLowerCase() === 'completed'
  ).length;

  downloadStyledXlsx(`log-aktivitas-denso-lms-${exportedAt.toISOString().slice(0, 10)}.xlsx`, {
    sheetName: 'Log Aktivitas',
    tableName: 'LogAktivitas',
    title: 'LOG AKTIVITAS & ANTREAN — DENSO LMS',
    subtitle: `Diekspor pada ${exportTime}`,
    summary: `RINGKASAN:  TOTAL LOG: ${filtered.length}   |   SELESAI: ${completedCount}   |   GAGAL / KENDALA: ${failedCount}`,
    columns: [
      { header: 'NO', width: 7, type: 'int', align: 'center' },
      { header: 'WAKTU', width: 22, align: 'center' },
      { header: 'JENIS AKTIVITAS', width: 24, align: 'center' },
      { header: 'PELAKU (NPK / NAMA)', width: 30, align: 'left' },
      { header: 'STATUS', width: 14, align: 'center' },
      { header: 'SUMBER', width: 14, align: 'center' },
      { header: 'DESKRIPSI / PESAN', width: 52, align: 'left' },
    ],
    rows: filtered.map((item, idx) => [
      idx + 1,
      formatActivityDate(item.created_at),
      formatActivityTypeLabel(item.activity_type),
      formatNpkAndName(item.actor_npk || item.employee_npk, item.actor_name),
      String(item.item_status || item.status || 'INFO').toUpperCase(),
      String(item.activity_source || item.source || 'ACTIVITY').toUpperCase(),
      item.description || item.message || item.item_label || '-',
    ]),
    exportedAt,
  });
}
