import PropTypes from 'prop-types';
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
  XCircle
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

const STATUS_LABEL = {
  pending_admin: 'Menunggu Persetujuan Admin',
  pending_review: 'Dalam Peninjauan Reviewer',
  approved: 'Disetujui Reviewer',
  rejected: 'Perlu Revisi / Ditolak',
  published: 'Telah Terbit ke Student'
};

// Full preview modal for workflow submissions with role-gated edit, review, and publish actions.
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

  const footerActions = (
    <div className="flex w-full flex-wrap items-center justify-between gap-3">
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
  );

  return (
    <Modal
      isOpen={Boolean(submission)}
      onClose={onClose}
      eyebrow={typeMeta.label}
      icon={<TypeIcon className="size-5" />}
      title={submission.title}
      subtitle="Pratinjau pengajuan materi sebelum diputuskan atau diterbitkan."
      maxWidth="3xl"
      bodyClassName="space-y-4"
      footer={footerActions}
    >
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge
          status={submission.status}
          label={STATUS_LABEL[submission.status] || submission.status}
        />
      </div>

      {/* Metadata Strip */}
      <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#EBECEF] bg-[#FAFBFD] px-4 py-3 text-xs sm:grid-cols-4 dark:border-[#2e2e2e] dark:bg-[#141414]">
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
        <div className="space-y-2 text-xs">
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

      {/* Content preview body */}
      <MaterialContentPreview
        material={{
          ...submission,
          fileUrl:
            submission.original_file_name || submission.file_path
              ? `/material-workflow/submissions/${submission.submission_id}/file`
              : null
        }}
      />
    </Modal>
  );
}

SubmissionPreviewModal.propTypes = {
  submission: PropTypes.shape({
    submission_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    material_type: PropTypes.string,
    status: PropTypes.string,
    title: PropTypes.string,
    course_title: PropTypes.string,
    session_title: PropTypes.string,
    submitter_name: PropTypes.string,
    submitted_by: PropTypes.string,
    reviewer_name: PropTypes.string,
    reviewer_email: PropTypes.string,
    admin_comment: PropTypes.string,
    reviewer_comment: PropTypes.string,
    original_file_name: PropTypes.string,
    file_path: PropTypes.string,
  }),
  onClose: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onOpenReject: PropTypes.func.isRequired,
  onReviewerApprove: PropTypes.func.isRequired,
  onReviewerReject: PropTypes.func.isRequired,
  onPublish: PropTypes.func.isRequired,
  canEdit: PropTypes.bool,
  isAdmin: PropTypes.bool,
  canSendToReviewer: PropTypes.bool,
  canReviewMaterial: PropTypes.bool,
  canPublishMaterial: PropTypes.bool,
  busy: PropTypes.bool,
};
