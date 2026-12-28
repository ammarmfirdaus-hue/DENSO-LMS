import PropTypes from 'prop-types';
import { Eye, Lock, Send, Upload } from 'lucide-react';
import { sanitizeHtml } from '../../../utils/sanitizeHtml';
import Button from '../../../components/Button';
import StatusBadge from '../../../components/StatusBadge';
import { STATUS_LABEL } from './utils';

function resolveSubmissionPreviewText(item) {
  if (item.material_type === 'text') return item.content;
  if (item.material_type === 'video' || item.material_type === 'link') return item.content;
  return '';
}

// Legacy submission workflow row showing moderation status, reviewer comments, and approve/reject/publish actions.
export default function SubmissionRow({
  item,
  currentUser,
  isAdmin,
  canSendToReviewer,
  canPublishMaterial,
  busy,
  onFile,
  onSendReview,
  onPublish,
  onEdit,
  onReject
}) {
  const allowSendReview = canSendToReviewer ?? isAdmin;
  const allowPublish = canPublishMaterial ?? isAdmin;
  const previewText = resolveSubmissionPreviewText(item);
  const isSubmitter = item.submitted_by === currentUser?.npk;
  const canTeacherEdit = !allowSendReview && isSubmitter && item.status === 'rejected';
  const canAdminEdit = allowSendReview && (item.status === 'pending_admin' || item.status === 'rejected');
  const canEdit = canAdminEdit || canTeacherEdit;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-outline/50 bg-surface-lowest p-4 lg:flex-row lg:items-center lg:justify-between dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/70">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-on-surface">{item.title}</p>
          <StatusBadge status={item.status} label={STATUS_LABEL[item.status] || item.status} />
        </div>

        <p className="mt-1 text-xs text-muted">
          {item.material_type} · diajukan {item.submitter_name}
          {item.reviewer_name ? ` · reviewer ${item.reviewer_name}` : ''}
        </p>

        {previewText &&
          (item.material_type === 'text' ? (
            <div
              className="mt-2 line-clamp-3 text-sm text-muted [&_*]:inline"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(previewText) }}
            />
          ) : (
            <p className="mt-2 line-clamp-3 text-sm text-muted">{previewText}</p>
          ))}

        {item.admin_comment && (
          <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <span className="font-bold">Catatan Admin: </span>
            {item.admin_comment}
          </div>
        )}

        {item.reviewer_comment && (
          <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            <span className="font-bold">Catatan Reviewer: </span>
            {item.reviewer_comment}
          </div>
        )}

        {!allowSendReview && item.status === 'pending_admin' && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <Lock className="size-3.5" />
            Terkunci: Menunggu persetujuan Admin sebelum materi dapat diedit kembali.
          </p>
        )}

        {item.status === 'pending_review' && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
            <Lock className="size-3.5" />
            Terkunci: Sedang ditinjau oleh Reviewer.
          </p>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2" data-dls-action-layout-ignore="true">
          {item.original_file_name && (
            <Button
              size="sm"
              variant="info"
              icon={<Eye className="size-4" />}
              onClick={() => onFile(item.submission_id)}
            >
              Pratinjau
            </Button>
          )}

          {canEdit && (
            <Button
              size="sm"
              variant={item.status === 'rejected' ? 'warning' : 'secondary'}
              onClick={() => onEdit(item)}
            >
              {item.status === 'rejected' ? 'Perbaiki' : 'Edit Materi'}
            </Button>
          )}

          {allowSendReview && item.status === 'pending_admin' && (
            <Button
              size="sm"
              variant="danger"
              onClick={() => onReject(item)}
            >
              Tolak
            </Button>
          )}
        </div>

        {allowSendReview && item.status === 'pending_admin' && (
          <form
            onSubmit={(event) => onSendReview(event, item.submission_id)}
            className="flex min-w-0 flex-col gap-2 rounded-lg border border-outline/50 bg-surface-low/80 p-1.5 sm:flex-row dark:border-[#3f3f3f] dark:bg-[#242424]/70"
          >
            <input
              type="email"
              name="reviewerEmail"
              autoComplete="email"
              required
              maxLength="254"
              placeholder="Email reviewer"
              aria-label={`Email reviewer untuk ${item.title}`}
              className="h-8 min-w-0 rounded-md border border-outline bg-surface-lowest px-2.5 text-xs text-on-surface outline-none focus:border-primary sm:w-44 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
            />
            <Button
              type="submit"
              size="xs"
              variant="secondary"
              disabled={busy}
              icon={<Send className="size-3" />}
            >
              Kirim Review
            </Button>
          </form>
        )}

        {allowPublish && item.status === 'approved' && (
          <Button
            size="xs"
            variant="primary"
            disabled={busy}
            loading={busy}
            icon={<Upload className="size-3.5" />}
            onClick={() => onPublish(item.submission_id)}
          >
            Terbitkan ke Student
          </Button>
        )}
      </div>
    </div>
  );
}

SubmissionRow.propTypes = {
  item: PropTypes.object.isRequired,
  currentUser: PropTypes.object,
  isAdmin: PropTypes.bool,
  canSendToReviewer: PropTypes.bool,
  canPublishMaterial: PropTypes.bool,
  busy: PropTypes.bool,
  onFile: PropTypes.func,
  onSendReview: PropTypes.func.isRequired,
  onPublish: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onReject: PropTypes.func.isRequired,
};
