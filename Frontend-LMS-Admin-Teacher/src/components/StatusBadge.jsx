import React from 'react';
import PropTypes from 'prop-types';
import { Eye, GraduationCap, ShieldCheck, UserCog } from 'lucide-react';

const ROLE_ICON_MAP = {
  admin: { Icon: ShieldCheck, title: 'Admin' },
  teacher: { Icon: UserCog, title: 'Teacher' },
  reviewer: { Icon: Eye, title: 'Reviewer' },
  student: { Icon: GraduationCap, title: 'Student' },
};

const GHOST_SLATE_CLS =
  'bg-white/70 text-slate-500 border-dashed border-slate-300 dark:bg-[#1a1a1a]/30 dark:text-[#8f8f8f] dark:border-slate-600';
const DRAFT_SKY_CLS =
  'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800/60';
const AMBER_CLS =
  'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/60';
const BLUE_CLS =
  'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-200 dark:border-blue-800/60';
const PURPLE_CLS =
  'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-200 dark:border-purple-800/60';
const EMERALD_CLS =
  'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800/60';
const RED_SOFT_CLS =
  'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-200 dark:border-red-800/60';
const RED_PRIMARY_CLS =
  'bg-red-50 text-primary border-red-200 dark:bg-red-950/50 dark:text-red-200 dark:border-red-800/60';
const SLATE_SOLID_CLS =
  'bg-slate-200/80 text-slate-800 border-slate-300 dark:bg-slate-700 dark:text-[#ededed] dark:border-slate-600';
const SLATE_MUTED_CLS =
  'bg-slate-100 text-slate-700 border-slate-200 dark:bg-[#242424] dark:text-[#b8b8b8] dark:border-[#3f3f3f]';

export const STATUS_STYLE_MAP = {
  // Ghost Dashed Slate (not created, not started, empty, unassigned)
  not_created: GHOST_SLATE_CLS,
  belum_dibuat: GHOST_SLATE_CLS,
  belum_ada: GHOST_SLATE_CLS,
  not_started: GHOST_SLATE_CLS,
  belum_mulai: GHOST_SLATE_CLS,
  unassigned: GHOST_SLATE_CLS,
  empty: GHOST_SLATE_CLS,
  none: GHOST_SLATE_CLS,

  // Sky / Indigo (Draft)
  draft: DRAFT_SKY_CLS,
  draf: DRAFT_SKY_CLS,

  // Amber / Yellow (pending, waiting, queue, retry, warning, optional, scheduled)
  pending: AMBER_CLS,
  pending_admin: AMBER_CLS,
  waiting: AMBER_CLS,
  menunggu: AMBER_CLS,
  retry: AMBER_CLS,
  warning: AMBER_CLS,
  pilihan: AMBER_CLS,
  scheduled: AMBER_CLS,
  terjadwal: AMBER_CLS,
  under_review: AMBER_CLS,
  award: AMBER_CLS,

  // Blue (In Review, In Progress, Running, Info, Teacher, Dokumen)
  pending_review: BLUE_CLS,
  in_review: BLUE_CLS,
  in_progress: BLUE_CLS,
  processing: BLUE_CLS,
  running: BLUE_CLS,
  berjalan: BLUE_CLS,
  syncing: BLUE_CLS,
  info: BLUE_CLS,
  teacher: BLUE_CLS,
  document: BLUE_CLS,

  // Purple / Lavender (Approved, Reviewer, Integrated)
  approved: PURPLE_CLS,
  reviewer: PURPLE_CLS,
  integrated: PURPLE_CLS,

  // Emerald Green (Active, Open, Published, Completed, Sent, Success, Visible, Lulus)
  active: EMERALD_CLS,
  aktif: EMERALD_CLS,
  open: EMERALD_CLS,
  terbuka: EMERALD_CLS,
  published: EMERALD_CLS,
  terbit: EMERALD_CLS,
  completed: EMERALD_CLS,
  selesai: EMERALD_CLS,
  sent: EMERALD_CLS,
  terkirim: EMERALD_CLS,
  success: EMERALD_CLS,
  berhasil: EMERALD_CLS,
  visible: EMERALD_CLS,
  tampil: EMERALD_CLS,
  lulus: EMERALD_CLS,
  passed: EMERALD_CLS,

  // Soft Red (rejected, failed, remedial, locked, important, mandatory, admin, certificate)
  rejected: RED_SOFT_CLS,
  ditolak: RED_SOFT_CLS,
  failed: RED_SOFT_CLS,
  gagal: RED_SOFT_CLS,
  remedial: RED_SOFT_CLS,
  admin: RED_PRIMARY_CLS,
  wajib: RED_PRIMARY_CLS,
  important: RED_SOFT_CLS,
  penting: RED_SOFT_CLS,
  locked: RED_SOFT_CLS,
  terkunci: RED_SOFT_CLS,
  error: RED_SOFT_CLS,
  danger: RED_SOFT_CLS,
  revoked: RED_SOFT_CLS,
  suspended: RED_SOFT_CLS,
  certificate: RED_SOFT_CLS,

  // Solid Cool Slate (Inactive/Nonaktif, Closed, Stopped, Hidden, Dropped, Archived, Student)
  inactive: SLATE_SOLID_CLS,
  nonaktif: SLATE_SOLID_CLS,
  non_aktif: SLATE_SOLID_CLS,
  disabled: SLATE_SOLID_CLS,
  off: SLATE_SOLID_CLS,
  closed: SLATE_SOLID_CLS,
  ditutup: SLATE_SOLID_CLS,
  stopped: SLATE_SOLID_CLS,
  dihentikan: SLATE_SOLID_CLS,
  hidden: SLATE_SOLID_CLS,
  disembunyikan: SLATE_SOLID_CLS,
  dropped: SLATE_SOLID_CLS,
  archived: SLATE_SOLID_CLS,
  diarsipkan: SLATE_SOLID_CLS,
  student: SLATE_MUTED_CLS,
  neutral: SLATE_MUTED_CLS,
  default: SLATE_MUTED_CLS,
};

export const LABEL_MAP = {
  not_created: 'Belum dibuat',
  belum_dibuat: 'Belum dibuat',
  belum_ada: 'Belum ada',
  not_started: 'Belum dimulai',
  belum_mulai: 'Belum dimulai',
  unassigned: 'Belum ditugaskan',
  pending_admin: 'Antrean Admin',
  pending_review: 'Dalam Tinjauan',
  in_review: 'Dalam Tinjauan',
  under_review: 'Dalam Tinjauan',
  in_progress: 'Berlangsung',
  processing: 'Diproses',
  running: 'Berjalan',
  approved: 'Disetujui Reviewer',
  published: 'Dipublikasi',
  rejected: 'Perlu Revisi',
  pending: 'Menunggu',
  waiting: 'Menunggu',
  scheduled: 'Terjadwal',
  active: 'Aktif',
  aktif: 'Aktif',
  open: 'Terbuka',
  inactive: 'Nonaktif',
  nonaktif: 'Nonaktif',
  non_aktif: 'Nonaktif',
  disabled: 'Nonaktif',
  closed: 'Ditutup',
  completed: 'Selesai',
  dropped: 'Dihentikan',
  stopped: 'Dihentikan',
  archived: 'Diarsipkan',
  draft: 'Draf',
  visible: 'Tampil',
  hidden: 'Disembunyikan',
  locked: 'Terkunci',
  sent: 'Terkirim',
  retry: 'Coba Ulang',
  failed: 'Gagal',
  remedial: 'Remedial',
  lulus: 'Lulus',
  passed: 'Lulus',
  certificate: 'Sertifikat',
  award: 'Penghargaan',
  document: 'Dokumen',
};

// Maps normalized status/role keys to soft semantic pill styles; roles render as icon badges by default.
export default function StatusBadge({ status = 'neutral', label, showRoleLabel = false, className = '' }) {
  const key = String(status || 'neutral')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  const styleClass = STATUS_STYLE_MAP[key] || STATUS_STYLE_MAP.default;
  const roleMeta = ROLE_ICON_MAP[key];
  const displayLabel = label ?? LABEL_MAP[key] ?? status;

  if (roleMeta && !showRoleLabel) {
    const { Icon, title } = roleMeta;
    const tooltip = label ? String(label) : title;
    return (
      <span
        role="img"
        title={tooltip}
        aria-label={tooltip}
        className={`inline-flex size-7 items-center justify-center rounded-lg border ${styleClass} ${className}`}
      >
        <Icon className="size-3.5" aria-hidden="true" />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-tight whitespace-nowrap ${styleClass} ${className}`}
    >
      <span>{displayLabel}</span>
    </span>
  );
}

StatusBadge.propTypes = {
  status: PropTypes.string,
  label: PropTypes.string,
  showRoleLabel: PropTypes.bool,
  className: PropTypes.string,
};
