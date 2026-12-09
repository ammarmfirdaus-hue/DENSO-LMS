import {
  CheckCircle2,
  Clock,
  File,
  FileBadge,
  FileText,
  Headphones,
  Image,
  Link2,
  Pencil,
  PlayCircle,
  Upload,
  X,
  XCircle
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

const STATUS_LABEL = {
  pending_admin: 'Menunggu Persetujuan Admin',
  pending_review: 'Dalam Peninjauan Reviewer',
  approved: 'Disetujui Reviewer',
  rejected: 'Perlu Revisi / Ditolak',
  published: 'Telah Terbit ke Student'
};

/**
 * Modal pratinjau lengkap untuk antrean pengajuan materi.
 */
export default function SubmissionPreviewModal({
  submission,
  onClose,
  onEdit,
  onOpenReject,
  onReviewerApprove,
  onReviewerReject,
  onPublish,
  canEdit,
  isAdmin,
  canSendToReviewer,
  canReviewMaterial,
  canPublishMaterial,
  busy
}) {
  if (!submission) return null;

  const typeMeta = TYPE_CONFIG[submission.material_type] || {
    label: submission.material_type,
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
            <TypeIcon className="size-6 shrink-0 text-primary dark:text-red-400" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-surface-lowest px-2 py-0.5 text-[11px] font-semibold text-on-surface-variant ring-1 ring-outline/40 dark:bg-slate-900 dark:text-slate-300">
                  {typeMeta.label}
                </span>
                <StatusBadge
                  status={submission.status}
                  label={STATUS_LABEL[submission.status] || submission.status}
                  dot
                />
              </div>
              <h2 className="mt-1.5 text-lg font-bold text-on-surface sm:text-xl">
                {submission.title}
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

        {/* Metadata Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-outline/40 bg-surface-low/30 px-6 py-3 text-xs sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900/40">
          <div>
            <p className="text-muted">Course</p>
            <p className="truncate font-semibold text-on-surface">{submission.course_title || '-'}</p>
          </div>
          <div>
            <p className="text-muted">Sesi</p>
            <p className="truncate font-semibold text-on-surface">
              {submission.session_title || '-'}
            </p>
          </div>
          <div>
            <p className="text-muted">Diajukan Oleh</p>
            <p className="truncate font-semibold text-on-surface">
              {submission.submitter_name || submission.submitted_by || '-'}
            </p>
          </div>
          <div>
            <p className="text-muted">Reviewer</p>
            <p className="truncate font-semibold text-on-surface">
              {submission.reviewer_name || 'Belum ditugaskan'}
            </p>
          </div>
        </div>

        {/* Feedback Comments */}
        {(submission.admin_comment || submission.reviewer_comment) && (
          <div className="space-y-2 border-b border-outline/40 px-6 py-3 text-xs dark:border-slate-800">
            {submission.admin_comment && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                <span className="font-bold">Catatan Admin: </span>
                {submission.admin_comment}
              </div>
            )}
            {submission.reviewer_comment && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
                <span className="font-bold">Catatan Reviewer: </span>
                {submission.reviewer_comment}
              </div>
            )}
          </div>
        )}

        {/* Body Pratinjau Konten */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <MaterialContentPreview
            material={{
              ...submission,
              fileUrl:
                submission.original_file_name || submission.file_path
                  ? `/material-workflow/submissions/${submission.submission_id}/file`
                  : null
            }}
          />
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline/40 bg-surface-low/40 px-6 py-4 dark:border-slate-800 dark:bg-slate-800/40">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Tutup
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={<Pencil className="size-3.5" />}
                onClick={() => {
                  onClose();
                  onEdit?.(submission);
                }}
              >
                {submission.status === 'rejected' ? 'Perbaiki Materi' : 'Edit Materi'}
              </Button>
            )}

            {(canSendToReviewer ?? isAdmin) && submission.status === 'pending_admin' && (
              <Button
                type="button"
                variant="danger"
                size="sm"
                icon={<XCircle className="size-3.5" />}
                onClick={() => {
                  onClose();
                  onOpenReject?.(submission);
                }}
              >
                Tolak / Minta Revisi
              </Button>
            )}

            {canReviewMaterial && submission.status === 'pending_review' && (
              <>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  disabled={busy}
                  icon={<XCircle className="size-3.5" />}
                  onClick={() => {
                    onClose();
                    onReviewerReject?.(submission);
                  }}
                >
                  Revisi Reviewer
                </Button>
                <Button
                  type="button"
                  variant="success"
                  size="sm"
                  disabled={busy}
                  icon={<CheckCircle2 className="size-3.5" />}
                  onClick={() => {
                    onClose();
                    onReviewerApprove?.(submission);
                  }}
                >
                  Setujui Review
                </Button>
              </>
            )}

            {!canReviewMaterial && submission.status === 'pending_review' && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300">
                <Clock className="size-3.5" />
                Menunggu keputusan reviewer ({submission.reviewer_name || submission.reviewer_email || 'Reviewer'})
              </span>
            )}

            {(canPublishMaterial ?? isAdmin) && submission.status === 'approved' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={busy}
                loading={busy}
                icon={<Upload className="size-3.5" />}
                onClick={() => {
                  onClose();
                  onPublish?.(submission.submission_id);
                }}
              >
                Terbitkan ke Database Student
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
