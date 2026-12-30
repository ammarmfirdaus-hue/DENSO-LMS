import PropTypes from 'prop-types';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Send } from 'lucide-react';
import Button from '../../../components/Button';
import Modal from '../../../components/Modal';
import AttemptsReviewPanel from './overall-grading/AttemptsReviewPanel';
import CourseDirectorySidebar from './overall-grading/CourseDirectorySidebar';
import { useOverallGradingState } from '../hooks/useOverallGradingState';

const FORM_ID = 'student-overall-grading-form';

const SUMMARY_TONE_CLASSES = {
  primary: 'text-primary dark:text-red-400',
  amber: 'text-amber-600 dark:text-amber-400',
  neutral: 'text-on-surface',
};

function resolveValidationBadgeProps(validation, selectedCount) {
  if (validation.blockingError) {
    return {
      className: 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300',
      isError: true,
      label: validation.blockingError,
    };
  }
  if (validation.allAlreadyReleased) {
    return {
      className:
        'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300',
      isError: false,
      label: `${selectedCount} ujian terpilih (sudah rilis)`,
    };
  }
  return {
    className:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300',
    isError: false,
    label: `${selectedCount} ujian siap dipublikasikan`,
  };
}

function SummaryTile({ label, value, tone = 'neutral' }) {
  const valueClass = SUMMARY_TONE_CLASSES[tone] || SUMMARY_TONE_CLASSES.neutral;
  return (
    <div className="rounded-xl border border-outline/60 bg-surface-low/50 px-3.5 py-2.5 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
      <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">{label}</span>
      <span className={`mt-0.5 block font-mono text-base font-extrabold tabular-nums ${valueClass}`}>{value}</span>
    </div>
  );
}

SummaryTile.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  tone: PropTypes.string,
};

// Master-detail cross-course grading modal with sticky footer validation and bulk score release.
function formatOverallStudentSubtitle(studentRow) {
  if (!studentRow) return '';
  const name = studentRow.student_name || studentRow.student_npk;
  const dept = studentRow.department ? ` · ${studentRow.department}` : '';
  return `${name} (${studentRow.student_npk})${dept}`;
}

export default function StudentOverallGradingModal({
  studentRow,
  canEditGrades,
  refreshNonce = 0,
  onClose,
  onOpenQuizAnswers,
  onPublished,
}) {
  const s = useOverallGradingState({ studentRow, canEditGrades, refreshNonce, onOpenQuizAnswers, onPublished });
  const badgeMeta = resolveValidationBadgeProps(s.validation, s.selectedAttempts.length);
  const subtitle = formatOverallStudentSubtitle(studentRow);

  return (
    <Modal
      isOpen={Boolean(studentRow)}
      onClose={onClose}
      icon={<ClipboardCheck className="size-4.5" />}
      eyebrow="Penilaian & Publikasi"
      title="Nilai Keseluruhan"
      subtitle={subtitle}
      maxWidth="6xl"
      footer={
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
            {canEditGrades && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold ${badgeMeta.className}`}
              >
                {badgeMeta.isError ? (
                  <AlertTriangle className="size-3.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="size-3.5 shrink-0" />
                )}
                <span className="truncate">{badgeMeta.label}</span>
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Tutup
            </Button>
            {canEditGrades && (
              <Button
                type="submit"
                form={FORM_ID}
                variant="primary"
                disabled={s.submitting || !s.attempts.length}
                loading={s.submitting}
                icon={<Send className="size-4" />}
              >
                {s.validation.allAlreadyReleased && !s.validation.blockingError
                  ? `Kirim Ulang (${s.selectedAttempts.length})`
                  : `Publikasikan (${s.selectedAttempts.length})`}
              </Button>
            )}
          </div>
        </div>
      }
    >
      {studentRow && (
        <form id={FORM_ID} onSubmit={s.handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
            <SummaryTile label="Course Ada Ujian" value={`${s.coursesWithAttemptsCount} / ${s.courseList.length}`} />
            <SummaryTile label="Total Ujian" value={s.attempts.length} />
            <SummaryTile label="Belum Rilis" value={s.pendingCount} tone={s.pendingCount > 0 ? 'amber' : 'neutral'} />
            <SummaryTile label="Dipilih" value={s.selectedAttempts.length} tone="primary" />
          </div>

          {s.error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {s.error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[310px_minmax(0,1fr)] lg:items-start">
            <CourseDirectorySidebar
              courseList={s.courseList}
              attemptsLength={s.attempts.length}
              activeCourseCode={s.activeCourseCode}
              setActiveCourseCode={s.setActiveCourseCode}
              courseSearch={s.courseSearch}
              setCourseSearch={s.setCourseSearch}
              loading={s.loading}
              canEditGrades={canEditGrades}
              onToggleCourseAttempts={s.toggleCourseAttempts}
            />
            <AttemptsReviewPanel
              activeCourseCode={s.activeCourseCode}
              activeCourseObj={s.activeCourseObj}
              attempts={s.attempts}
              scopedAttempts={s.scopedAttempts}
              filteredAttempts={s.filteredAttempts}
              validSelectedIds={s.validSelectedIds}
              validSelectedSet={s.validSelectedSet}
              setSelectedIds={s.setSelectedIds}
              readyCount={s.readyCount}
              search={s.search}
              setSearch={s.setSearch}
              typeFilter={s.typeFilter}
              setTypeFilter={s.setTypeFilter}
              releaseFilter={s.releaseFilter}
              setReleaseFilter={s.setReleaseFilter}
              loading={s.loading}
              submitAttempted={s.submitAttempted}
              hasSelection={s.validation.hasSelection}
              canEditGrades={canEditGrades}
              feedback={s.feedback}
              setFeedback={s.setFeedback}
              onToggleAttempt={s.toggleAttempt}
              onOpenDetail={s.openDetail}
            />
          </div>
        </form>
      )}
    </Modal>
  );
}

StudentOverallGradingModal.propTypes = {
  studentRow: PropTypes.shape({
    student_name: PropTypes.string,
    student_npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    department: PropTypes.string,
  }),
  canEditGrades: PropTypes.bool,
  refreshNonce: PropTypes.number,
  onClose: PropTypes.func.isRequired,
  onOpenQuizAnswers: PropTypes.func,
  onPublished: PropTypes.func,
};
