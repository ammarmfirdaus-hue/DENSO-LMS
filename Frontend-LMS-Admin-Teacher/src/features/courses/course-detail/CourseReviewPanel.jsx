import { CheckCircle2, Lock, Send } from 'lucide-react';
import { hasPermission } from '../../../utils/access-control';
import { getCourseReviewBadgeStatus } from '../../../utils/course-status';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import SearchableSelect from '../../../components/SearchableSelect';
import StatusBadge from '../../../components/StatusBadge';
import { formatDateTimeId, INPUT_CLASS } from './utils';

// Course-level review & publish panel including completeness checklist, SMTP proof, and reviewer assignment form.
export default function CourseReviewPanel({
  course,
  detail,
  user,
  isAdmin,
  busy,
  courseReviewStatus,
  courseReviewLabel,
  isCoursePublished,
  isCoursePendingReview,
  canUnpublishCourse,
  unpublishCourseForEdit,
  activeLearnersCount,
  targetStudentNpks,
  contentCompleteness,
  canSendToReviewer,
  canPublishMaterial,
  publishEntireCourse,
  sendCourseToReviewer,
  reviewers,
  selectedReviewerEmail,
  setSelectedReviewerEmail,
  adminReviewComment,
  setAdminReviewComment,
  verifyingEmail,
  verifySelectedReviewerEmail,
  emailCheckReport,
  setEmailCheckReport
}) {
  return (
    <Card
      id="course-review-bar"
      title="Review & Publikasi Course"
      subtitle="Review dilakukan pada level Course (info, seluruh sesi, konten materi, dan Post Test)."
      actions={
        <StatusBadge
          status={getCourseReviewBadgeStatus(course)}
          label={courseReviewLabel}
        />
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-outline/50 bg-surface-low/50 px-3.5 py-2.5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">Status Review</span>
            <span className="mt-1 block text-sm font-bold text-on-surface">{courseReviewLabel}</span>
          </div>
          <div className="rounded-lg border border-outline/50 bg-surface-low/50 px-3.5 py-2.5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">Reviewer Ditugaskan</span>
            <span className="mt-1 block truncate text-sm font-bold text-on-surface">
              {course.reviewer_name
                ? `${course.reviewer_name}${course.reviewer_npk ? ` (${course.reviewer_npk})` : ''}`
                : 'Belum ditugaskan'}
            </span>
          </div>
          <div className="rounded-lg border border-outline/50 bg-surface-low/50 px-3.5 py-2.5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">Target Peserta</span>
            <span className="mt-1 block text-sm font-bold text-on-surface">
              {course.enrollment_scope === 'specific'
                ? `Specific (${targetStudentNpks.length} student)`
                : 'All Student Aktif'}
            </span>
          </div>
          <div className="rounded-lg border border-outline/50 bg-surface-low/50 px-3.5 py-2.5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">
              {courseReviewStatus === 'published' ? 'Dipublikasikan' : 'Terakhir Direview'}
            </span>
            <span className="mt-1 block text-sm font-bold text-on-surface">
              {courseReviewStatus === 'published' && course.published_at
                ? formatDateTimeId(course.published_at)
                : course.reviewed_at
                  ? formatDateTimeId(course.reviewed_at)
                  : 'Belum ada keputusan'}
            </span>
          </div>
        </div>

        {course.reviewer_comment && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-100">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              Catatan Reviewer
            </p>
            <p className="mt-1.5 whitespace-pre-wrap text-base font-semibold leading-relaxed">
              {course.reviewer_comment}
            </p>
          </div>
        )}
        {course.admin_comment && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-5 py-4 text-blue-950 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-100">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300">
              Catatan Pengaju ({course.submitted_by_role === 'teacher' ? 'Teacher' : 'Admin'}{course.submitted_by_name ? ` · ${course.submitted_by_name}` : ''})
            </p>
            <p className="mt-1.5 whitespace-pre-wrap text-sm font-medium leading-relaxed">
              {course.admin_comment}
            </p>
          </div>
        )}

        {(course.review_status || 'draft') !== 'published' && (
          <div className="rounded-lg border border-outline/60 bg-surface-low/50 px-3.5 py-2.5 text-xs text-muted dark:border-[#3f3f3f] dark:bg-[#242424]/50 dark:text-[#b8b8b8]">
            {course.review_status === 'approved'
              ? 'Course sudah disetujui Reviewer dan siap dipublikasikan ke Student.'
              : course.review_status === 'pending_review'
                ? 'Course sedang ditinjau oleh Reviewer (materi, soal, quiz, dan post test). Publikasi terbuka setelah Reviewer menyetujui.'
                : 'Lengkapi materi, soal, quiz, dan post test terlebih dahulu, lalu kirim ke Reviewer untuk mendapatkan izin publikasi.'}
          </div>
        )}

        {(isCoursePublished || isCoursePendingReview) && canUnpublishCourse && (
          <div className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs ${isCoursePendingReview ? 'border-blue-200 bg-blue-50/70 text-blue-950 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-100' : 'border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100'}`}>
            <span>
              {isCoursePendingReview
                ? 'Course sedang berada di antrean Reviewer. Tarik kembali ke Draft jika perlu mengubah konten atau soal.'
                : `Course ini sedang aktif di portal Student (${activeLearnersCount} student aktif). Tarik dari publikasi jika ingin melakukan revisi konten/soal.`}
            </span>
            <Button
              type="button"
              variant="warning"
              size="sm"
              disabled={busy}
              icon={<Lock className="size-3.5" />}
              onClick={unpublishCourseForEdit}
            >
              {isCoursePendingReview ? 'Tarik dari Reviewer untuk Edit' : 'Tarik dari Publikasi untuk Edit'}
            </Button>
          </div>
        )}

        {/* Checklist Kelengkapan Wajib: Pretest, Modul/Materi, Post Test */}
        {!isCoursePublished && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs ${
              contentCompleteness.isComplete
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                : 'border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200'
            }`}
          >
            <p className="font-bold">
              {contentCompleteness.isComplete
                ? 'Kelengkapan Konten Wajib Terpenuhi (Siap Review / Publikasi)'
                : 'Syarat Wajib Sebelum Kirim ke Reviewer / Publikasi:'}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {[
                { label: 'Teacher Pengampu', ok: contentCompleteness.hasTeacher },
                { label: 'Pretest (Sesi + Soal)', ok: contentCompleteness.hasPretest },
                { label: 'Modul / Materi', ok: contentCompleteness.hasModuleMaterial },
                { label: 'Post Test (Soal)', ok: contentCompleteness.hasPostTest },
                { label: 'Total Skor Soal = 100', ok: contentCompleteness.scoresExact100 }
              ].map((item) => (
                <span
                  key={item.label}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                    item.ok
                      ? 'border-emerald-300 bg-white text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-amber-300 bg-white text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                  }`}
                >
                  <span>{item.ok ? '✓' : '✕'}</span>
                  <span>{item.label}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {((isAdmin && !isCoursePublished) || (canPublishMaterial && (course.review_status || 'draft') === 'approved')) && (
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="success"
              size="sm"
              disabled={busy}
              icon={<CheckCircle2 className="size-3.5" />}
              onClick={publishEntireCourse}
            >
              {isAdmin && (course.review_status || 'draft') !== 'approved'
                ? 'Langsung Publish ke Student (Admin)'
                : 'Terbitkan Course ke Student'}
            </Button>
          </div>
        )}

        {detail.emailDelivery && (() => {
          const ed = detail.emailDelivery;
          const isOpened = ed.status === 'opened' || Boolean(ed.usedAt);
          const isAccepted = ed.status === 'accepted';
          const isFailed = !isOpened && !isAccepted && ed.status !== 'unknown' && ed.status !== 'sending';
          return (
            <div
              className={`rounded-xl border px-4 py-3 text-xs ${
                isOpened
                  ? 'border-emerald-300 bg-emerald-50/80 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/35 dark:text-emerald-100'
                  : isAccepted
                    ? 'border-sky-300 bg-sky-50/80 text-sky-950 dark:border-sky-800/70 dark:bg-sky-950/35 dark:text-sky-100'
                    : isFailed
                      ? 'border-red-300 bg-red-50/80 text-red-950 dark:border-red-800/70 dark:bg-red-950/35 dark:text-red-100'
                      : 'border-outline/60 bg-surface-low/50 text-on-surface dark:border-[#3f3f3f] dark:bg-[#242424]/40'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">
                  Bukti Pengiriman Email Reviewer ({ed.recipientEmail || '—'})
                </span>
                <StatusBadge
                  status={isOpened || isAccepted ? 'completed' : isFailed ? 'rejected' : 'pending_review'}
                  label={
                    isOpened
                      ? 'Dibuka Reviewer (Terbukti Masuk Inbox)'
                      : isAccepted
                        ? 'Diterima Server SMTP (250 OK)'
                        : ed.status === 'mx_invalid'
                          ? 'Domain Email Tidak Valid (No MX)'
                          : isFailed
                            ? 'Gagal Terkirim ke Email'
                            : 'Menunggu Pengiriman'
                  }
                />
              </div>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {ed.sentAt && (
                  <p>
                    <span className="opacity-75">Waktu Kirim:</span>{' '}
                    <strong>{formatDateTimeId(ed.sentAt)}</strong>
                  </p>
                )}
                {ed.usedAt && (
                  <p>
                    <span className="opacity-75">Link Email Dibuka:</span>{' '}
                    <strong>{formatDateTimeId(ed.usedAt)}</strong>
                  </p>
                )}
                {ed.mxHosts?.length > 0 && (
                  <p className="truncate">
                    <span className="opacity-75">DNS MX Server:</span>{' '}
                    <code className="font-mono text-[11px]">{ed.mxHosts.slice(0, 2).join(', ')}</code>
                  </p>
                )}
                {ed.messageId && (
                  <p className="truncate">
                    <span className="opacity-75">Message-ID:</span>{' '}
                    <code className="font-mono text-[11px]">{ed.messageId}</code>
                  </p>
                )}
              </div>
              {ed.smtpResponse && (
                <p className="mt-1 truncate opacity-85">
                  <span className="opacity-75">Respons SMTP:</span>{' '}
                  <code className="font-mono text-[11px]">{ed.smtpResponse}</code>
                </p>
              )}
              {ed.error && (
                <p className="mt-1.5 font-semibold text-red-700 dark:text-red-300">
                  Penyebab Gagal: {ed.error}
                </p>
              )}
            </div>
          );
        })()}

        {(canSendToReviewer || hasPermission(user, 'courses.create')) && !['published', 'approved'].includes(course.review_status || 'draft') && (
          <form onSubmit={sendCourseToReviewer} className="space-y-3 border-t border-outline/40 pt-3 dark:border-[#2e2e2e]">
            <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto_auto]">
              <SearchableSelect
                title="Pilih Reviewer Course"
                value={selectedReviewerEmail}
                onChange={(e) => {
                  setSelectedReviewerEmail(e.target.value);
                  setEmailCheckReport(null);
                }}
                placeholder="Pilih Reviewer aktif..."
                options={reviewers.map((r) => ({ value: r.email, label: `${r.fullname} (${r.email})` }))}
                className={INPUT_CLASS}
              />
              <input
                type="text"
                value={adminReviewComment}
                onChange={(e) => setAdminReviewComment(e.target.value)}
                placeholder="Catatan untuk reviewer (opsional)"
                className={INPUT_CLASS}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || verifyingEmail || !selectedReviewerEmail}
                loading={verifyingEmail}
                onClick={verifySelectedReviewerEmail}
              >
                Cek Email (MX/SMTP)
              </Button>
              <Button type="submit" variant="indigo" size="sm" disabled={busy || !selectedReviewerEmail} icon={<Send className="size-3.5" />}>
                Minta Persetujuan Reviewer
              </Button>
            </div>
            {emailCheckReport && (
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                  emailCheckReport.deliverable
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-200'
                    : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200'
                }`}
              >
                {emailCheckReport.deliverable ? (
                  <>
                    <strong>Email Valid &amp; Siap Menerima:</strong> {emailCheckReport.recipient} · MX aktif:{' '}
                    <code className="font-mono">{(emailCheckReport.checks?.mxHosts || []).slice(0, 2).join(', ')}</code> · Handshake SMTP terverifikasi.
                  </>
                ) : (
                  <>
                    <strong>Email Tidak Valid / Tidak Dapat Diterima:</strong> {emailCheckReport.error}
                  </>
                )}
              </div>
            )}
          </form>
        )}
      </div>
    </Card>
  );
}
