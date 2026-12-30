import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { ArrowLeft, BookOpen, CalendarDays, CheckCircle2, Clock, ImagePlus, Lock, Trash2, Users } from 'lucide-react';
import { resolveCourseThumbnailUrl } from '../../../../api/client';
import { getCourseCategoryLabel } from '../../../../utils/course-status';
import Button from '../../../../components/Button';
import ProgressiveImage from '../../../../components/ProgressiveImage';
import StatCard from '../../../../components/StatCard';
import { formatDateId } from '../../utils/courseDetailUtils';

const REVIEW_TONE_BY_STATUS = {
  published: 'tertiary',
  approved: 'info',
  revision_requested: 'primary',
  draft: 'neutral',
};

function formatReviewerNameLabel(course) {
  if (!course.reviewer_name) return 'Belum ditugaskan';
  const npkSuffix = course.reviewer_npk ? ` (${course.reviewer_npk})` : '';
  return `${course.reviewer_name}${npkSuffix}`;
}

function formatCourseReviewSubDetail(course, courseReviewStatus, activeLearnersCount) {
  if (courseReviewStatus === 'published') {
    const pubDateSuffix = course.published_at ? ` · ${formatDateId(course.published_at)}` : '';
    const learnerSuffix = activeLearnersCount > 0 ? ` · ${activeLearnersCount} student aktif` : '';
    return `Aktif di portal Student${pubDateSuffix}${learnerSuffix}`;
  }
  if (courseReviewStatus === 'approved') {
    const revDateSuffix = course.reviewed_at ? ` · ${formatDateId(course.reviewed_at)}` : '';
    return `Disetujui Reviewer${revDateSuffix} · Siap dipublikasikan`;
  }
  if (courseReviewStatus === 'pending_review' || courseReviewStatus === 'pending_admin') {
    return 'Sedang menunggu pemeriksaan & persetujuan Reviewer';
  }
  if (courseReviewStatus === 'revision_requested') {
    return course.reviewer_comment ? `Catatan: ${course.reviewer_comment}` : 'Perlu perbaikan sebelum diajukan ulang';
  }
  return 'Belum diajukan ke Reviewer (mode Draft)';
}

function CourseStatusStatCard({
  course,
  courseReviewStatus,
  courseReviewLabel,
  targetStudentNpks,
  activeLearnersCount,
  onOpenReview,
}) {
  const isOk = courseReviewStatus === 'published' || courseReviewStatus === 'approved';
  const tone = REVIEW_TONE_BY_STATUS[courseReviewStatus] || 'warning';
  const targetSubtext =
    course.enrollment_scope === 'specific'
      ? `Target: Specific (${targetStudentNpks.length} student)`
      : 'Target: All Student Aktif';

  return (
    <StatCard
      label="Status Review Course"
      onClick={onOpenReview}
      value={courseReviewLabel}
      icon={isOk ? <CheckCircle2 className="size-5" /> : <Clock className="size-5" />}
      tone={tone}
      subtext={targetSubtext}
      deltaLabel="Detail Review →"
    >
      <p className="truncate">
        Reviewer: <strong className="font-semibold text-on-surface">{formatReviewerNameLabel(course)}</strong>
      </p>
      <p className="line-clamp-1 text-[11px]">
        {formatCourseReviewSubDetail(course, courseReviewStatus, activeLearnersCount)}
      </p>
    </StatCard>
  );
}

CourseStatusStatCard.propTypes = {
  course: PropTypes.object.isRequired,
  courseReviewStatus: PropTypes.string.isRequired,
  courseReviewLabel: PropTypes.string.isRequired,
  targetStudentNpks: PropTypes.array.isRequired,
  activeLearnersCount: PropTypes.number.isRequired,
  onOpenReview: PropTypes.func.isRequired,
};

function CourseCoverBox({
  course,
  coverImgFailed,
  setCoverImgFailed,
  coverInputRef,
  canManageCover,
  isCourseEditLocked,
  uploadingCover,
  busy,
  editLockTitle,
  uploadCover,
  removeCover,
}) {
  const thumbUrl = course.thumbnail_path && !coverImgFailed ? resolveCourseThumbnailUrl(course.thumbnail_path) : '';
  return (
    <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-72">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/15 bg-slate-900/90 shadow-inner">
        {thumbUrl ? (
          <ProgressiveImage
            src={thumbUrl}
            alt={`Sampul ${course.title}`}
            width={640}
            height={360}
            priority
            onError={() => setCoverImgFailed(true)}
            className="h-full w-full object-cover"
            skeletonClassName="bg-slate-800"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-400">
            <BookOpen className="size-8 opacity-60" />
            <span className="text-[11px] font-medium">Belum ada foto sampul</span>
          </div>
        )}
      </div>

      {canManageCover && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="course-cover-file-input"
              ref={coverInputRef}
              type="file"
              aria-label="Unggah foto sampul course"
              accept="image/jpeg,image/png,image/gif,image/webp"
              onChange={uploadCover}
              className="sr-only"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isCourseEditLocked || uploadingCover || busy}
              loading={uploadingCover}
              title={isCourseEditLocked ? editLockTitle : undefined}
              icon={<ImagePlus className="size-3.5" />}
              onClick={() => coverInputRef.current?.click()}
              className="flex-1 border-white/25 bg-white/10 text-white hover:bg-white/20"
            >
              {course.thumbnail_path ? 'Ganti Sampul' : 'Unggah Sampul'}
            </Button>
            {course.thumbnail_path && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isCourseEditLocked || uploadingCover || busy}
                title={isCourseEditLocked ? editLockTitle : undefined}
                icon={<Trash2 className="size-3.5" />}
                onClick={removeCover}
                className="border-red-400/40 bg-red-500/15 text-red-200 hover:bg-red-500/30"
              >
                Hapus
              </Button>
            )}
          </div>
          <p className="text-center text-[10.5px] text-slate-300/85">
            Rasio 16:9 (maks. 1920 px) · JPG, PNG, GIF, WebP · Maks. 5 MB
          </p>
        </div>
      )}
    </div>
  );
}

CourseCoverBox.propTypes = {
  course: PropTypes.object.isRequired,
  coverImgFailed: PropTypes.bool,
  setCoverImgFailed: PropTypes.func.isRequired,
  coverInputRef: PropTypes.object,
  canManageCover: PropTypes.bool,
  isCourseEditLocked: PropTypes.bool,
  uploadingCover: PropTypes.bool,
  busy: PropTypes.bool,
  editLockTitle: PropTypes.string,
  uploadCover: PropTypes.func.isRequired,
  removeCover: PropTypes.func.isRequired,
};

// Top breadcrumb, alerts, frosted course banner with cover upload, edit-lock warnings, and KPI cards.
export default function CourseHeaderCard({
  course,
  sessions,
  busy,
  error,
  notice,
  coverImgFailed,
  setCoverImgFailed,
  coverInputRef,
  canManageCover,
  uploadingCover,
  uploadCover,
  removeCover,
  isCourseEditLocked,
  isCoursePendingReview,
  isCoursePublished,
  editLockTitle,
  canUnpublishCourse,
  unpublishCourseForEdit,
  activeLearnersCount,
  publishedCount,
  participantsSummary,
  courseReviewStatus,
  courseReviewLabel,
  targetStudentNpks,
  setActiveTab,
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/courses"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted transition hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          Semua Course
        </Link>
        <span className="text-xs font-semibold text-muted">Kelola Course / Detail Course</span>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {notice && (
        <output className="block rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          {notice}
        </output>
      )}

      {/* Banner Course */}
      <section className="dls-shell-chrome rounded-xl border border-slate-800/80 bg-[#10141a]/95 p-6 text-white shadow-sm backdrop-blur-md md:p-7">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wider text-slate-300">
              <span className="rounded-md bg-primary/25 px-2.5 py-0.5 font-bold text-red-200">Detail Course</span>
              <span className="text-slate-500">/</span>
              <span className="font-mono text-slate-200">{course.course_code}</span>
            </div>

            <h1 className="mt-3 max-w-5xl text-2xl font-bold leading-tight text-white md:text-3xl">{course.title}</h1>
            <p className="mt-2 max-w-5xl text-sm leading-relaxed text-slate-300">
              {course.description || 'Belum ada deskripsi ringkas untuk course ini.'}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                  course.category === 'Pilihan'
                    ? 'border-sky-400/30 bg-sky-500/15 text-sky-100'
                    : 'border-red-400/35 bg-red-500/20 text-red-100'
                }`}
              >
                Kategori: {getCourseCategoryLabel(course.category, { detailed: true })}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-slate-100">
                Teacher: {course.assigned_trainer_name || 'Belum ditugaskan'}
              </span>
            </div>
          </div>

          <CourseCoverBox
            course={course}
            coverImgFailed={coverImgFailed}
            setCoverImgFailed={setCoverImgFailed}
            coverInputRef={coverInputRef}
            canManageCover={canManageCover}
            isCourseEditLocked={isCourseEditLocked}
            uploadingCover={uploadingCover}
            busy={busy}
            editLockTitle={editLockTitle}
            uploadCover={uploadCover}
            removeCover={removeCover}
          />
        </div>
      </section>

      {/* Edit-lock banner while course is pending review */}
      {isCoursePendingReview && (
        <div className="flex flex-col gap-3 rounded-xl border border-blue-300/80 bg-blue-50/90 px-5 py-4 text-blue-950 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-blue-800/70 dark:bg-blue-950/35 dark:text-blue-100">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-blue-500/20 text-blue-700 dark:text-blue-300">
              <Lock className="size-4.5" />
            </span>
            <div>
              <p className="text-sm font-bold">Course Sedang Menunggu Review — Penyuntingan Dikunci</p>
              <p className="mt-0.5 text-xs leading-relaxed text-blue-900/90 dark:text-blue-200/90">
                Course sedang diperiksa oleh Reviewer{course.reviewer_name ? ` (${course.reviewer_name})` : ''}. Seluruh
                perubahan sampul, sesi, status sesi, materi, target peserta, dan Pretest/Quiz/Post Test dikunci
                sementara hingga Reviewer memberikan keputusan.
              </p>
            </div>
          </div>
          {canUnpublishCourse && (
            <Button
              type="button"
              size="sm"
              variant="warning"
              disabled={busy}
              icon={<Lock className="size-3.5" />}
              onClick={unpublishCourseForEdit}
              className="shrink-0"
            >
              Tarik dari Reviewer untuk Edit
            </Button>
          )}
        </div>
      )}

      {/* Edit-lock banner while course is published */}
      {isCoursePublished && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-300/80 bg-amber-50/90 px-5 py-4 text-amber-950 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-100">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300">
              <Lock className="size-4.5" />
            </span>
            <div>
              <p className="text-sm font-bold">Course Sedang Dipublikasikan — Penyuntingan Dikunci</p>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                Untuk mengubah sampul, sesi, materi, target peserta, atau Post Test/Quiz, tarik course dari publikasi
                terlebih dahulu.
                {activeLearnersCount > 0 ? (
                  <>
                    {' '}
                    Saat ini terdapat <strong>{activeLearnersCount} student aktif</strong> yang sedang mengikuti course
                    ini.
                  </>
                ) : (
                  <> Setelah selesai mengedit, ajukan kembali ke Reviewer sebelum mempublikasikan ulang.</>
                )}
              </p>
            </div>
          </div>
          {canUnpublishCourse && (
            <Button
              type="button"
              size="sm"
              variant="warning"
              disabled={busy}
              icon={<Lock className="size-3.5" />}
              onClick={unpublishCourseForEdit}
              className="shrink-0"
            >
              Tarik dari Publikasi untuk Edit
            </Button>
          )}
        </div>
      )}

      {/* KPI summary for sessions, materials, and active learners */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Sesi Pembelajaran"
          onClick={() => setActiveTab('sessions')}
          value={sessions.length}
          icon={<CalendarDays className="size-5" />}
          tone="secondary"
          subtext="Pertemuan aktif pada course"
        />
        <StatCard
          label="Total Konten Materi"
          onClick={() => setActiveTab('sessions')}
          value={publishedCount}
          icon={<BookOpen className="size-5" />}
          tone="tertiary"
          subtext="Urutan dapat diatur fleksibel"
        />
        <StatCard
          label="Student Mengerjakan"
          onClick={() => setActiveTab('participants')}
          value={participantsSummary.in_progress}
          icon={<Users className="size-5" />}
          tone="info"
          subtext={`${participantsSummary.completed} selesai · ${participantsSummary.not_started} belum mulai · ${participantsSummary.total} terdaftar`}
          deltaLabel="Lihat Daftar →"
        />
        <CourseStatusStatCard
          course={course}
          courseReviewStatus={courseReviewStatus}
          courseReviewLabel={courseReviewLabel}
          targetStudentNpks={targetStudentNpks}
          activeLearnersCount={activeLearnersCount}
          onOpenReview={() => setActiveTab('review')}
        />
      </section>
    </>
  );
}

CourseHeaderCard.propTypes = {
  course: PropTypes.object.isRequired,
  sessions: PropTypes.array.isRequired,
  busy: PropTypes.bool,
  error: PropTypes.string,
  notice: PropTypes.string,
  coverImgFailed: PropTypes.bool,
  setCoverImgFailed: PropTypes.func.isRequired,
  coverInputRef: PropTypes.object,
  canManageCover: PropTypes.bool,
  uploadingCover: PropTypes.bool,
  uploadCover: PropTypes.func.isRequired,
  removeCover: PropTypes.func.isRequired,
  isCourseEditLocked: PropTypes.bool,
  isCoursePendingReview: PropTypes.bool,
  isCoursePublished: PropTypes.bool,
  editLockTitle: PropTypes.string,
  canUnpublishCourse: PropTypes.bool,
  unpublishCourseForEdit: PropTypes.func.isRequired,
  activeLearnersCount: PropTypes.number.isRequired,
  publishedCount: PropTypes.number.isRequired,
  participantsSummary: PropTypes.object.isRequired,
  courseReviewStatus: PropTypes.string.isRequired,
  courseReviewLabel: PropTypes.string.isRequired,
  targetStudentNpks: PropTypes.array.isRequired,
  setActiveTab: PropTypes.func.isRequired,
};
