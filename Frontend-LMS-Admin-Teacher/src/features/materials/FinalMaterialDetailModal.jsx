import PropTypes from 'prop-types';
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

// Read-only modal for inspecting published (final) course materials, with optional delete action.
export default function FinalMaterialDetailModal({ material, onClose, onDelete, canDelete }) {
  if (!material) return null;

  const typeMeta = TYPE_CONFIG[material.material_type] || {
    label: material.material_type,
    Icon: FileText
  };
  const TypeIcon = typeMeta.Icon;

  return (
    <div className="dls-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 md:p-10">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Area luar pratinjau materi final"
        data-dls-action-ignore="true"
        onClick={onClose}
        className="absolute inset-0 cursor-default border-0 bg-transparent"
      />
      <dialog
        open
        aria-modal="true"
        aria-label="Detail Materi Final"
        className="dls-modal-panel relative z-10 m-0 flex max-h-[88dvh] w-full max-w-5xl flex-col overflow-hidden border-0 p-0 text-inherit sm:max-h-[85dvh]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#EBECEF] px-6 py-4 sm:px-7 dark:border-[#2e2e2e]">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-red-50 text-primary dark:bg-red-950/50 dark:text-red-400">
              <TypeIcon className="size-5" />
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-[#E6E8EC] bg-[#FAFBFD] px-2 py-0.5 text-[11px] font-semibold text-[#4B5563] dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#b8b8b8]">
                {typeMeta.label}
              </span>
              <StatusBadge status="published" label="Konten Course" />
            </div>
          </div>

          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onClose}
            aria-label="Tutup modal"
            className="-mr-1 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#8C939F] transition hover:bg-[#F3F4F6] hover:text-[#111827] dark:text-[#8f8f8f] dark:hover:bg-[#242424] dark:hover:text-white"
          >
            <X className="size-[18px]" strokeWidth={1.75} />
          </button>
        </div>

        {/* Metadata Info Strip */}
        <div className="grid shrink-0 grid-cols-2 gap-3 border-b border-[#EBECEF] bg-[#FAFBFD] px-6 py-3 text-xs sm:grid-cols-4 sm:px-7 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/60">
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

        {/* Read-only content body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <MaterialContentPreview material={material} />

          {/* Note View Only */}
          <div className="mt-6 flex items-center gap-2 rounded-lg border border-outline/40 bg-surface-low/50 px-3.5 py-2.5 text-xs text-muted dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/40">
            <Lock className="size-4 shrink-0 text-secondary dark:text-[#b8b8b8]" />
            <span>
              Materi ini telah berstatus <strong>Final</strong> dan aktif di database student. Mode{' '}
              <strong>View-Only</strong> aktif (tidak dapat diedit).
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-[#EBECEF] bg-[#FAFBFD]/80 px-6 py-4 sm:px-7 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/80">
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
      </dialog>
    </div>
  );
}

FinalMaterialDetailModal.propTypes = {
  material: PropTypes.shape({
    material_type: PropTypes.string,
    course_title: PropTypes.string,
    course_code: PropTypes.string,
    session_title: PropTypes.string,
    submitter_name: PropTypes.string,
    submitted_by: PropTypes.string,
    created_at: PropTypes.string,
  }),
  onClose: PropTypes.func.isRequired,
  onDelete: PropTypes.func,
  canDelete: PropTypes.bool,
};
