import { useState } from 'react';
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Lock,
  Pencil,
  RotateCcw,
  Send,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import Button from '../../components/Button';
import SearchableSelect from '../../components/SearchableSelect';
import StatusBadge from '../../components/StatusBadge';
import MediaCover, { STATUS_LABEL, TYPE_ICON } from './submission-card/MediaCover';

// Workflow card for material submissions across Admin, Teacher, and Reviewer actions.
export default function SubmissionCard({
  item,
  currentUser,
  isAdmin,
  canSendToReviewer,
  canPublishMaterial,
  canReviewMaterial,
  canDeleteAll,
  reviewers,
  busy,
  onPreview,
  onEdit,
  onReject,
  onSendReview,
  onReviewerApprove,
  onReviewerReject,
  onPublish,
  onDelete,
}) {
  const [reviewerEmail, setReviewerEmail] = useState('');
  const allowSendReview = canSendToReviewer ?? isAdmin;
  const allowPublish = canPublishMaterial ?? isAdmin;
  const allowReview = Boolean(currentUser?.role === 'reviewer' && canReviewMaterial);
  const allowDeleteAll = canDeleteAll ?? isAdmin;
  const isSubmitter = item.submitted_by === currentUser?.npk;
  const canTeacherEdit = !allowSendReview && isSubmitter && item.status === 'rejected';
  const canAdminEdit = allowSendReview && (item.status === 'pending_admin' || item.status === 'rejected');
  const canEdit = canAdminEdit || canTeacherEdit;
  const canDeleteSubmission = allowDeleteAll || (isSubmitter && item.status !== 'pending_review');
  const plainText =
    item.material_type === 'text'
      ? (item.content || '')
          .replace(/<[^<>]{0,200}>/g, ' ')
          .replace(/\s{1,20}/g, ' ')
          .trim()
      : '';
  const chosenReviewer = reviewers.find((reviewer) => reviewer.email === reviewerEmail);
  const TypeIcon = TYPE_ICON[item.material_type] || FileText;

  return (
    <article
      title="Klik untuk melihat pratinjau detail materi"
      className="dls-card-surface dls-card-interactive relative flex h-full min-w-0 flex-col overflow-hidden rounded-xl"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label={`Pratinjau materi ${item.title}`}
        data-dls-action-ignore="true"
        onClick={onPreview}
        className="absolute inset-0 z-0 cursor-pointer border-0 bg-transparent"
      />
      <div className="relative z-10">
        <MediaCover item={item} onPreview={onPreview} />
      </div>

      <div className="pointer-events-none relative z-10 flex min-w-0 flex-1 flex-col p-4 [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_form]:pointer-events-auto [&_input]:pointer-events-auto [&_label]:pointer-events-auto [&_select]:pointer-events-auto">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-outline/40 bg-surface-low text-secondary dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#dedede]">
            <TypeIcon className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <Link
              to={`/courses/view/${item.course_public_id || item.course_id}`}
              className="block break-words text-sm font-bold leading-snug text-on-surface transition hover:text-primary"
              title={item.title}
            >
              {item.title}
            </Link>
            <div className="mt-1.5">
              <StatusBadge status={item.status} label={STATUS_LABEL[item.status] || item.status} />
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2 border-t border-outline/40 pt-3 dark:border-[#2e2e2e]">
          <div className="flex items-start gap-2 text-xs">
            <BookOpen className="mt-0.5 size-3.5 shrink-0 text-muted" />
            <p className="min-w-0 break-words font-semibold text-on-surface-variant">
              {item.course_title || 'Kursus'} <span className="px-1 text-muted">/</span> {item.session_title || 'Sesi'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-muted">
            <User className="size-3.5 shrink-0" />
            <span>Diajukan:</span>
            <span className="break-all font-semibold text-on-surface">{item.submitter_name || item.submitted_by}</span>
            {item.reviewer_name && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Reviewer: <strong className="text-on-surface">{item.reviewer_name}</strong>
                </span>
              </>
            )}
          </div>

          {plainText && (
            <p className="line-clamp-2 rounded-lg border border-outline/40 bg-surface-low/60 px-3 py-2 text-xs leading-relaxed text-muted dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/60">
              {plainText}
            </p>
          )}

          {item.original_file_name && !['video', 'text'].includes(item.material_type) && (
            <p className="flex min-w-0 items-center gap-2 rounded-lg border border-outline/40 bg-surface-low/60 px-3 py-2 text-xs text-on-surface-variant dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/60">
              <TypeIcon className="size-4 shrink-0 text-muted" />
              <span className="truncate">{item.original_file_name}</span>
            </p>
          )}
        </div>

        {item.reviewer_comment && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            <strong>Catatan Reviewer: </strong>
            {item.reviewer_comment}
          </div>
        )}

        {item.admin_comment && (
          <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <strong>Catatan Admin: </strong>
            {item.admin_comment}
          </div>
        )}

        {item.status === 'pending_admin' && !allowSendReview && (
          <p className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <Lock className="size-3.5 shrink-0" />
            Menunggu persetujuan Admin
          </p>
        )}

        {item.status === 'pending_review' && (
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium leading-5 text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
            <Lock className="mt-0.5 size-3.5 shrink-0" />
            <span>Materi terkunci selama ditinjau Reviewer{item.reviewer_name ? ` (${item.reviewer_name})` : ''}.</span>
          </p>
        )}

        {item.status === 'rejected' && (
          <p className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            <AlertCircle className="size-3.5 shrink-0" />
            Perlu diperbaiki sebelum diajukan kembali.
          </p>
        )}

        <div className="mt-auto space-y-3 border-t border-outline/40 pt-4 dark:border-[#2e2e2e]">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              size="sm"
              variant="info"
              icon={<Eye className="size-3.5" />}
              onClick={onPreview}
              className={`w-full min-w-0 ${canEdit ? '' : 'sm:col-span-2'}`}
            >
              Pratinjau
            </Button>
            {canEdit && (
              <Button
                size="sm"
                variant="indigo"
                icon={<Pencil className="size-3.5" />}
                onClick={onEdit}
                className="w-full min-w-0"
              >
                {item.status === 'rejected' ? 'Perbaiki' : 'Edit'}
              </Button>
            )}
          </div>

          {allowSendReview && item.status === 'pending_admin' && (
            <form
              onSubmit={onSendReview}
              className="rounded-lg border border-outline/50 bg-surface-low/60 p-3 dark:border-[#3f3f3f] dark:bg-[#242424]/50"
            >
              <label
                htmlFor={`reviewer-select-${item.submission_id}`}
                className="block text-xs font-semibold text-on-surface-variant"
              >
                Kirim ke Reviewer
              </label>
              <div className="mt-2 flex min-w-0 flex-col gap-2 sm:flex-row">
                {reviewers.length > 0 ? (
                  <SearchableSelect
                    id={`reviewer-select-${item.submission_id}`}
                    name="reviewerEmail"
                    title="Pilih Reviewer Materi"
                    required
                    value={reviewerEmail}
                    onChange={(event) => setReviewerEmail(event.target.value)}
                    options={reviewers.map((reviewer) => {
                      const posText = reviewer.position ? ` (${reviewer.position})` : '';
                      return { value: reviewer.email, label: `${reviewer.fullname}${posText} — ${reviewer.email}` };
                    })}
                    placeholder="Cari nama atau email reviewer..."
                    className="h-9 min-w-0 flex-1 rounded-md border border-outline bg-surface-lowest px-2.5 text-xs text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
                  />
                ) : (
                  <input
                    id={`reviewer-email-${item.submission_id}`}
                    name="reviewerEmail"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength="254"
                    placeholder="reviewer@denso.co.id"
                    value={reviewerEmail}
                    onChange={(event) => setReviewerEmail(event.target.value)}
                    className="h-9 min-w-0 flex-1 rounded-md border border-outline bg-surface-lowest px-2.5 text-xs text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
                  />
                )}
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  icon={<Send className="size-3.5" />}
                >
                  Kirim
                </Button>
              </div>
              {(chosenReviewer || (reviewers.length === 0 && reviewerEmail.trim())) && (
                <output className="mt-2 flex min-w-0 items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] leading-4 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" />
                  <span className="min-w-0 break-all">
                    <strong>{chosenReviewer ? 'Reviewer: ' : 'Email: '}</strong>
                    {chosenReviewer ? `${chosenReviewer.fullname} · ${chosenReviewer.email}` : reviewerEmail.trim()}
                  </span>
                </output>
              )}
            </form>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {allowSendReview && item.status === 'pending_admin' && (
              <Button
                size="xs"
                variant="warning"
                icon={<RotateCcw className="size-3.5" />}
                onClick={onReject}
                className="w-full justify-center sm:col-span-2"
              >
                Minta Revisi
              </Button>
            )}
            {allowReview && item.status === 'pending_review' && (
              <>
                <Button
                  size="xs"
                  variant="success"
                  disabled={busy}
                  icon={<CheckCircle2 className="size-3.5" />}
                  onClick={onReviewerApprove}
                  className="w-full justify-center"
                >
                  Setujui Review
                </Button>
                <Button
                  size="xs"
                  variant="danger"
                  disabled={busy}
                  icon={<RotateCcw className="size-3.5" />}
                  onClick={onReviewerReject}
                  className="w-full justify-center"
                >
                  Tolak Review
                </Button>
              </>
            )}
            {!allowReview && item.status === 'pending_review' && (
              <div className="col-span-2 flex items-center justify-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300">
                <Clock className="size-3.5" />
                <span>Menunggu keputusan reviewer</span>
              </div>
            )}
            {allowPublish && item.status === 'approved' && (
              <Button
                size="xs"
                variant="success"
                disabled={busy}
                icon={<Upload className="size-3.5" />}
                onClick={onPublish}
                className="w-full justify-center sm:col-span-2"
              >
                Terbitkan
              </Button>
            )}
            {item.status === 'published' && (
              <p className="col-span-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="size-3.5" />
                Telah terbit ke Student
              </p>
            )}
            {canDeleteSubmission && item.status !== 'published' && (
              <Button
                size="xs"
                variant="danger"
                onClick={onDelete}
                icon={<Trash2 className="size-3.5" />}
                className="w-full justify-center sm:col-span-2"
              >
                Hapus
              </Button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

SubmissionCard.propTypes = {
  item: PropTypes.shape({
    submission_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    submitted_by: PropTypes.string,
    submitter_name: PropTypes.string,
    status: PropTypes.string,
    material_type: PropTypes.string,
    content: PropTypes.string,
    title: PropTypes.string,
    course_public_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    course_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    course_title: PropTypes.string,
    session_title: PropTypes.string,
    reviewer_name: PropTypes.string,
    original_file_name: PropTypes.string,
    reviewer_comment: PropTypes.string,
    admin_comment: PropTypes.string,
  }).isRequired,
  currentUser: PropTypes.shape({
    role: PropTypes.string,
    npk: PropTypes.string,
  }),
  isAdmin: PropTypes.bool,
  canSendToReviewer: PropTypes.bool,
  canPublishMaterial: PropTypes.bool,
  canReviewMaterial: PropTypes.bool,
  canDeleteAll: PropTypes.bool,
  reviewers: PropTypes.array.isRequired,
  busy: PropTypes.bool,
  onPreview: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onReject: PropTypes.func.isRequired,
  onSendReview: PropTypes.func.isRequired,
  onReviewerApprove: PropTypes.func.isRequired,
  onReviewerReject: PropTypes.func.isRequired,
  onPublish: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
};
