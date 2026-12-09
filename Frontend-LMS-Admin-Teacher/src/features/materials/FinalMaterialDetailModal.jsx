import {
  File,
  FileBadge,
  FileText,
  Headphones,
  Image,
  Link2,
  Lock,
  PlayCircle,
  Trash2,
  X
} from 'lucide-react';
import Button from '../../components/Button';
import StatusBadge from '../../components/StatusBadge';
import MaterialContentPreview from './MaterialContentPreview';

const TYPE_CONFIG = {
  text: { label: 'Materi Teks', Icon: FileText },
  video: { label: 'Video YouTube / File', Icon: PlayCircle },
  pdf: { label: 'Dokumen PDF', Icon: FileBadge },
  image: { label: 'Gambar / Infografis', Icon: Image },
  document: { label: 'Dokumen Office / ODF', Icon: File },
  audio: { label: 'Audio', Icon: Headphones },
  link: { label: 'Tautan HTTPS', Icon: Link2 }
};

/**
 * Modal View-Only untuk melihat detail materi yang telah berstatus Final (Terbit ke Student).
 */
export default function FinalMaterialDetailModal({ material, onClose, onDelete, canDelete }) {
  if (!material) return null;

  const typeMeta = TYPE_CONFIG[material.material_type] || {
    label: material.material_type,
    Icon: FileText
  };
  const TypeIcon = typeMeta.Icon;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="dls-card-surface relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-outline/40 bg-surface-low/60 px-6 py-4 dark:border-slate-800 dark:bg-slate-800/60">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary dark:bg-red-950/60 dark:text-red-300">
              <TypeIcon className="size-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-surface-lowest px-2 py-0.5 text-[11px] font-semibold text-on-surface-variant ring-1 ring-outline/40 dark:bg-slate-900 dark:text-slate-300">
                  {typeMeta.label}
                </span>
                <StatusBadge status="published" label="Konten Course" dot />
              </div>
              <p className="mt-1.5 text-xs font-medium text-muted">
                <span>Course: <strong className="text-on-surface">{material.course_title || material.course_code || '-'}</strong></span>
                {' › '}
                <span>Sesi {material.session_number || ''}: <strong className="text-on-surface">{material.session_title || '-'}</strong></span>
                {' › '}
                <span>Materi {material.material_number || ''}: <strong className="text-primary">{material.title}</strong></span>
              </p>
              <h2 className="mt-1 text-lg font-bold text-on-surface sm:text-xl">
                {material.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onClose}
            aria-label="Tutup modal"
            className="grid size-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-surface-container hover:text-on-surface dark:hover:bg-slate-700"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Metadata Info Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-outline/40 bg-surface-low/30 px-6 py-3 text-xs sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900/40">
          <div>
            <p className="text-muted">Course</p>
            <p className="truncate font-semibold text-on-surface">
              {material.course_title || material.course_code || '-'}
            </p>
          </div>
          <div>
            <p className="text-muted">Sesi</p>
            <p className="truncate font-semibold text-on-surface">{material.session_title || '-'}</p>
          </div>
          <div>
            <p className="text-muted">Pengajar / Pembuat</p>
            <p className="truncate font-semibold text-on-surface">
              {material.submitter_name || material.submitted_by || 'Trainer LMS'}
            </p>
          </div>
          <div>
            <p className="text-muted">Tanggal Rilis</p>
            <p className="font-semibold text-on-surface">
              {material.created_at
                ? new Date(material.created_at).toLocaleDateString('id-ID', { dateStyle: 'medium' })
                : '-'}
            </p>
          </div>
        </div>

        {/* Content Body (View-Only) */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <MaterialContentPreview material={material} />

          {/* Note View Only */}
          <div className="mt-6 flex items-center gap-2 rounded-lg border border-outline/40 bg-surface-low/50 px-3.5 py-2.5 text-xs text-muted dark:border-slate-800 dark:bg-slate-900/40">
            <Lock className="size-4 shrink-0 text-secondary dark:text-slate-300" />
            <span>
              Materi ini telah berstatus <strong>Final</strong> dan aktif di database student. Mode{' '}
              <strong>View-Only</strong> aktif (tidak dapat diedit).
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-outline/40 bg-surface-low/40 px-6 py-4 dark:border-slate-800 dark:bg-slate-800/40">
          <div>
            {canDelete && onDelete && (
              <Button
                type="button"
                variant="danger"
                size="sm"
                icon={<Trash2 className="size-3.5" />}
                onClick={() => onDelete(material)}
              >
                Hapus Materi Final
              </Button>
            )}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </div>
  );
}
