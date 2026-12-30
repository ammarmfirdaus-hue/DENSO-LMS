import { useState } from 'react';
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Trash2, UserCheck } from 'lucide-react';
import { resolveCourseThumbnailUrl } from '../../../../api/client';
import Button from '../../../../components/Button';
import ProgressiveImage from '../../../../components/ProgressiveImage';
import SearchableSelect from '../../../../components/SearchableSelect';
import StatusBadge from '../../../../components/StatusBadge';
import {
  getCourseCategoryLabel,
  getCourseReviewBadgeStatus,
  getCourseReviewLabel,
} from '../../../../utils/course-status';

function MiniStat({ label, value }) {
  return (
    <div className="rounded-lg border border-outline/40 bg-surface-low/60 px-3 py-2 dark:border-[#3f3f3f]/60 dark:bg-[#242424]/50">
      <p className="text-base font-bold leading-tight text-on-surface tabular-nums">{value || 0}</p>
      <p className="mt-0.5 text-[11px] font-medium text-muted">{label}</p>
    </div>
  );
}

MiniStat.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
};

function CourseCoverThumbnail({ course }) {
  const [failedSrc, setFailedSrc] = useState('');
  const src = resolveCourseThumbnailUrl(course.thumbnail_path);
  const failed = Boolean(src) && failedSrc === src;

  return (
    <Link
      to={`/courses/view/${course.public_id || course.course_id}`}
      aria-label={`Buka detail course ${course.title}`}
      className="relative block aspect-video w-full overflow-hidden bg-slate-900"
    >
      {src && !failed ? (
        <ProgressiveImage
          src={src}
          alt={`Sampul ${course.title}`}
          width={640}
          height={360}
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          skeletonClassName="bg-slate-800"
        />
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center ${course.category === 'Wajib' ? 'bg-[#2a1215]' : 'bg-[#173e67]'}`}
        >
          <span className="grid size-14 place-items-center rounded-2xl border border-white/15 bg-white/10 text-white/90 shadow-inner">
            <BookOpen className="size-7" />
          </span>
        </div>
      )}
      <div
        className={`absolute inset-x-0 top-0 h-1 ${course.category === 'Wajib' ? 'bg-primary' : 'bg-[#2c5282] dark:bg-[#5b8fd9]'}`}
      />
    </Link>
  );
}

CourseCoverThumbnail.propTypes = {
  course: PropTypes.object.isRequired,
};

function resolveCatalogReviewMeta(reviewSt, reviewerName) {
  if (reviewSt === 'published') {
    return { cls: 'text-transparent select-none', text: '-' };
  }
  if (reviewSt === 'pending_review' || reviewSt === 'pending_admin') {
    const suffix = reviewerName ? `: ${reviewerName}` : '';
    return { cls: 'text-amber-700 dark:text-amber-300', text: `Menunggu Reviewer${suffix}` };
  }
  if (reviewSt === 'approved') {
    const suffix = reviewerName ? ` (${reviewerName})` : '';
    return { cls: 'text-emerald-700 dark:text-emerald-300', text: `Disetujui Reviewer${suffix} · Siap Publish` };
  }
  if (reviewSt === 'revision_requested') {
    return { cls: 'text-red-600 dark:text-red-400', text: 'Perlu Revisi · Lihat catatan reviewer' };
  }
  return { cls: 'text-slate-500 dark:text-[#8f8f8f]', text: 'Draft · Belum diajukan ke Reviewer' };
}

// Catalog card displaying course thumbnail, status badges, engagement counters, trainer assignment, and actions.
export default function CourseCatalogCard({
  course,
  trainers,
  assignments,
  setAssignments,
  canAssignTrainer,
  isAdmin,
  busy,
  selected = false,
  onToggleSelect,
  onAssignTrainer,
  onDeleteCourse,
}) {
  const reviewSt = course.review_status || 'draft';
  const { cls: reviewNoteClass, text: reviewNoteText } = resolveCatalogReviewMeta(reviewSt, course.reviewer_name);

  return (
    <article
      className={`dls-card-surface dls-card-interactive group flex flex-col overflow-hidden rounded-xl ${selected ? 'ring-2 ring-primary/70 border-primary/60' : ''}`}
    >
      <CourseCoverThumbnail course={course} />

      <div className="flex flex-1 flex-col p-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {isAdmin && onToggleSelect && (
                <input
                  type="checkbox"
                  checked={selected}
                  disabled={busy}
                  onChange={() => onToggleSelect(course.course_id)}
                  aria-label={`Pilih course ${course.title}`}
                  className="size-4 cursor-pointer rounded border-outline accent-[#DC2626]"
                />
              )}
              <span className="shrink-0 rounded-md border border-outline/40 bg-surface-low px-2.5 py-0.5 font-mono text-xs font-bold text-on-surface-variant dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#b8b8b8]">
                {course.course_code}
              </span>
            </div>
            <StatusBadge status={course.category} label={getCourseCategoryLabel(course.category)} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={getCourseReviewBadgeStatus(course)} label={getCourseReviewLabel(course)} />
            <span className="text-[11px] font-medium text-muted">
              Target:{' '}
              {course.enrollment_scope === 'specific'
                ? `Specific (${course.target_student_count || 0})`
                : 'All Student'}
            </span>
          </div>
          <p
            className={`min-h-[1rem] truncate text-[11px] font-semibold ${reviewNoteClass}`}
            aria-hidden={reviewSt === 'published'}
          >
            {reviewNoteText}
          </p>
        </div>

        <h3 className="mt-2.5 line-clamp-2 min-h-[2.75rem] text-base font-bold leading-snug text-on-surface">
          <Link
            to={`/courses/view/${course.public_id || course.course_id}`}
            className="outline-none transition hover:text-primary focus-visible:text-primary"
          >
            {course.title}
          </Link>
        </h3>

        <p className="mt-1.5 line-clamp-2 min-h-[2.5rem] text-sm leading-relaxed text-muted">
          {course.description || 'Belum ada deskripsi ringkas untuk course ini.'}
        </p>

        <div className="mt-auto pt-4">
          <div className="grid grid-cols-2 gap-2.5">
            <MiniStat label="Sesi Pertemuan" value={course.session_count} />
            <MiniStat label="Materi Terbit" value={course.material_count} />
            <MiniStat label="Sedang Mengerjakan" value={course.in_progress_students ?? 0} />
            <MiniStat
              label={`Selesai / ${course.enrolled_students ?? 0} Peserta`}
              value={course.completed_students ?? 0}
            />
          </div>

          <div className="mt-3.5 flex items-center gap-2 rounded-lg bg-surface-low/80 px-3 py-2 text-xs text-muted dark:bg-[#242424]/60">
            <UserCheck className="size-3.5 shrink-0 text-secondary dark:text-[#b8b8b8]" />
            <span className="truncate">
              Teacher:{' '}
              <strong className="font-semibold text-on-surface">
                {course.assigned_trainer_name || 'Belum ditugaskan'}
              </strong>
            </span>
          </div>

          {canAssignTrainer && (
            <div className="mt-3 border-t border-outline/40 pt-3 dark:border-[#2e2e2e]">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Ubah Teacher</span>
              <div className="mt-1.5 flex items-center gap-2">
                <SearchableSelect
                  aria-label={`Teacher ${course.title}`}
                  title={`Pilih Teacher untuk ${course.title}`}
                  value={assignments[course.course_id] ?? course.assigned_trainer_npk ?? ''}
                  onChange={(event) =>
                    setAssignments((current) => ({ ...current, [course.course_id]: event.target.value }))
                  }
                  options={trainers.map((t) => ({ value: t.employee_npk, label: `${t.fullname} (${t.employee_npk})` }))}
                  placeholder="Cari teacher..."
                  className="h-9 min-w-0 flex-1 rounded-md border border-outline bg-surface-lowest px-2.5 text-xs text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => onAssignTrainer(course)}
                  className="h-9 shrink-0"
                >
                  Simpan
                </Button>
              </div>
            </div>
          )}

          <div className="mt-4 flex items-center gap-2">
            <Link
              to={`/courses/view/${course.public_id || course.course_id}`}
              data-dls-action-ignore="true"
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-transparent bg-[#25292e] px-4 text-sm font-semibold text-white transition hover:bg-[#d71920] dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#ededed] dark:hover:border-[#d71920] dark:hover:bg-[#d71920] dark:hover:text-white"
            >
              <span className="truncate">Buka Detail Course</span>
              <ArrowRight className="size-4 shrink-0" />
            </Link>
            {isAdmin && (
              <button
                type="button"
                data-dls-action-ignore="true"
                disabled={busy}
                onClick={() => onDeleteCourse(course)}
                title={`Hapus course ${course.course_code}`}
                aria-label={`Hapus course ${course.title}`}
                className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-red-50/80 text-red-600 transition hover:border-red-300 hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-400 dark:hover:bg-red-600 dark:hover:text-white"
              >
                <Trash2 className="size-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

CourseCatalogCard.propTypes = {
  course: PropTypes.object.isRequired,
  trainers: PropTypes.array.isRequired,
  assignments: PropTypes.object.isRequired,
  setAssignments: PropTypes.func.isRequired,
  canAssignTrainer: PropTypes.bool,
  isAdmin: PropTypes.bool,
  busy: PropTypes.bool,
  selected: PropTypes.bool,
  onToggleSelect: PropTypes.func,
  onAssignTrainer: PropTypes.func.isRequired,
  onDeleteCourse: PropTypes.func.isRequired,
};
