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
  Trash2
} from 'lucide-react';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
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
    <Modal
      isOpen={Boolean(material)}
      onClose={onClose}
      eyebrow={typeMeta.label}
      icon={<TypeIcon className="size-5" />}
      title="Detail Materi Final"
      subtitle="Pratinjau konten pembelajaran final yang telah terbit ke portal Student."
      maxWidth="3xl"
      bodyClassName="space-y-5"
      footer={(
        <div className="flex w-full items-center justify-between gap-3">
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
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status="published" label="Konten Course" />
      </div>

      {/* Metadata Info Strip */}
      <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#EBECEF] bg-[#FAFBFD] px-4 py-3 text-xs sm:grid-cols-4 dark:border-[#2e2e2e] dark:bg-[#141414]">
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
      <div>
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
    </Modal>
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
