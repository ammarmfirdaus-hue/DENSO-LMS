import PropTypes from 'prop-types';
import { CheckCircle2, Send } from 'lucide-react';
import showAlert from '../../../utils/alert';
import { hasPermission } from '../../../utils/access-control';
import Button from '../../../components/Button';

function resolveQuickPublishHint({ isAdmin, courseReviewStatus }) {
  if (isAdmin) {
    return 'Sebagai Admin, Anda dapat mengirim ke Reviewer terlebih dahulu atau langsung mempublikasikan ke Student.';
  }
  if (courseReviewStatus === 'approved') {
    return 'Course sudah disetujui Reviewer dan siap dipublikasikan ke Student.';
  }
  return 'Kirim ke Reviewer untuk mendapatkan persetujuan sebelum dipublikasikan ke Student.';
}

// Quick action banner below the session list to send the course for review or publish directly.
export default function SessionQuickPublishBar({
  course,
  sessions,
  isCoursePublished,
  isAdmin,
  user,
  busy,
  canSendToReviewer,
  canPublishMaterial,
  courseReviewStatus,
  setActiveTab,
  publishEntireCourse
}) {
  if (
    isCoursePublished ||
    !(isAdmin || canSendToReviewer || canPublishMaterial || hasPermission(user, 'courses.create'))
  ) {
    return null;
  }

  const activeSessionCount = sessions.filter((s) => s.status !== 'draft').length;
  const draftSessionCount = sessions.length - activeSessionCount;
  const canDirectPublishHere =
    isAdmin || (canPublishMaterial && courseReviewStatus === 'approved');
  const canSendReviewHere =
    (canSendToReviewer || hasPermission(user, 'courses.create')) &&
    !['published', 'approved'].includes(courseReviewStatus);

  return (
    <div className="dls-card-surface flex flex-col gap-3 rounded-xl border border-outline/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#3f3f3f]/80">
      <div className="min-w-0">
        <p className="text-sm font-bold text-on-surface">
          Siap Ajukan ke Reviewer atau Publikasikan Course?
        </p>
        <p className="mt-1 text-xs text-muted">
          {activeSessionCount} sesi aktif siap ditinjau
          {draftSessionCount > 0
            ? ` · ${draftSessionCount} sesi Draft (disembunyikan dari Reviewer & Student)`
            : ''}
          .{' '}
          {resolveQuickPublishHint({ isAdmin, courseReviewStatus })}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {canSendReviewHere && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={busy}
            icon={<Send className="size-3.5" />}
            onClick={() => {
              setActiveTab('review');
              setTimeout(() => {
                document.getElementById('course-review-bar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 80);
            }}
          >
            {courseReviewStatus === 'pending_review'
              ? 'Cek / Kirim Ulang ke Reviewer'
              : 'Kirim ke Reviewer'}
          </Button>
        )}
        {canDirectPublishHere && (
          <Button
            type="button"
            size="sm"
            variant="success"
            disabled={busy}
            loading={busy}
            icon={<CheckCircle2 className="size-3.5" />}
            onClick={async () => {
              const ok = await showAlert.confirm({
                title: isAdmin && courseReviewStatus !== 'approved'
                  ? 'Langsung Publikasikan Course?'
                  : 'Terbitkan Course ke Student?',
                text: isAdmin && courseReviewStatus !== 'approved'
                  ? `Course "${course.title}" akan langsung dipublikasikan ke portal Student tanpa menunggu Reviewer (${activeSessionCount} sesi aktif).`
                  : `Course "${course.title}" akan dipublikasikan ke portal Student (${activeSessionCount} sesi aktif).`,
                confirmText: 'Ya, Publikasikan Sekarang',
                cancelText: 'Batal',
                icon: 'question'
              });
              if (ok) await publishEntireCourse();
            }}
          >
            {isAdmin && courseReviewStatus !== 'approved'
              ? 'Langsung Publikasi (Admin)'
              : 'Terbitkan ke Student'}
          </Button>
        )}
      </div>
    </div>
  );
}

SessionQuickPublishBar.propTypes = {
  course: PropTypes.object.isRequired,
  sessions: PropTypes.array.isRequired,
  isCoursePublished: PropTypes.bool,
  isAdmin: PropTypes.bool,
  user: PropTypes.object,
  busy: PropTypes.bool,
  canSendToReviewer: PropTypes.bool,
  canPublishMaterial: PropTypes.bool,
  courseReviewStatus: PropTypes.string.isRequired,
  setActiveTab: PropTypes.func.isRequired,
  publishEntireCourse: PropTypes.func.isRequired,
};

