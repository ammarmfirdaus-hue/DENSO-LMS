import PropTypes from 'prop-types';
import { ClipboardCheck, Download, Eye } from 'lucide-react';
import Button from '../../../../components/Button';
import UserAvatar from '../../../../components/UserAvatar';
import { exportGrades } from '../../utils/gradesUtils';

// Summary row per student displaying aggregate course completion, average scores, and action controls.
export default function GradesStudentRow({ student, onOpenOverallGrading, onOpenStudentDetail }) {
  return (
    <tr
      onClick={(e) => {
        if (!e.target.closest('input, button, a, select')) onOpenStudentDetail(student.student_npk);
      }}
      className="group cursor-pointer transition hover:bg-surface-low/50 dark:hover:bg-[#242424]/50"
      title="Klik untuk melihat rincian daftar nilai seluruh kursus student ini"
    >
      <td className="max-w-[190px] !px-2.5 py-3 text-left align-middle">
        <div className="flex items-center gap-2.5">
          <UserAvatar
            name={student.student_name || student.student_npk}
            avatarPath={student.student_avatar}
            fallbackClass="bg-slate-100 text-slate-700 dark:bg-[#242424] dark:text-[#dedede]"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-xs font-bold text-on-surface transition group-hover:text-primary">
                {student.student_name || student.student_npk}
              </p>
              {student.account_deleted && (
                <span className="shrink-0 rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-[#333333] dark:text-[#b8b8b8]">
                  Arsip
                </span>
              )}
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-muted">{student.student_npk}</p>
          </div>
        </div>
      </td>
      <td className="max-w-[140px] !px-2 py-3 text-left align-middle">
        <div className="space-y-0.5 text-xs">
          <p className="truncate font-semibold text-on-surface" title={student.department || ''}>
            {student.department || '—'}
          </p>
          {student.position && (
            <p className="truncate text-[11px] text-muted" title={student.position}>
              {student.position}
            </p>
          )}
        </div>
      </td>
      <td className="whitespace-nowrap !px-2 py-3 text-center align-middle">
        <div className="inline-flex flex-col items-center gap-1">
          <span className="text-xs font-bold tabular-nums text-on-surface">
            {student.completedCourses} / {student.totalCourses} Selesai
          </span>
          <span className="text-[10px] text-muted">
            {student.mandatoryCount} Wajib · {student.optionalCount} Opsional
          </span>
        </div>
      </td>
      <td className="whitespace-nowrap !px-2 py-3 text-center align-middle">
        {student.avgPostTest == null ? (
          <span className="text-xs text-muted">—</span>
        ) : (
          <div className="inline-flex flex-col items-center">
            <span className="font-bold tabular-nums text-primary">{student.avgPostTest.toLocaleString('id-ID')}</span>
            <span className="text-[10px] text-muted">
              Lulus {student.postTestPassed}/{student.postTestAttempted}
            </span>
          </div>
        )}
      </td>
      <td className="whitespace-nowrap !px-2 py-3 text-center align-middle">
        {student.avgQuizScore == null ? (
          <span className="text-xs text-muted">—</span>
        ) : (
          <div className="inline-flex flex-col items-center">
            <span className="font-bold tabular-nums text-on-surface">
              {student.avgQuizScore.toLocaleString('id-ID')}
            </span>
            <span className="text-[10px] text-muted">{student.quizGradedCount} dinilai</span>
          </div>
        )}
      </td>
      <td className="whitespace-nowrap !px-2 py-3 text-center align-middle">
        <div className="inline-flex items-center justify-center gap-1.5">
          <div className="h-1.5 w-10 overflow-hidden rounded-full bg-surface-container dark:bg-slate-700">
            <div
              className={`h-full rounded-full ${student.avgProgress >= 100 ? 'bg-emerald-500' : 'bg-secondary dark:bg-sky-400'}`}
              style={{ width: `${Math.min(100, Math.max(0, student.avgProgress))}%` }}
            />
          </div>
          <span className="text-xs font-semibold tabular-nums text-on-surface">{student.avgProgress}%</span>
        </div>
      </td>
      <td className="whitespace-nowrap !px-2.5 py-3 text-center align-middle">
        <div className="inline-flex items-center justify-center gap-1.5" data-dls-action-layout-ignore="true">
          <div className="relative mr-1 inline-flex">
            <Button
              type="button"
              size="xs"
              variant="secondary"
              icon={<ClipboardCheck className="size-3.5" />}
              onClick={() => onOpenOverallGrading(student)}
              className="sm:!px-2"
            >
              Nilai Total
            </Button>
            {student.pendingOverallCount > 0 && (
              <span
                title={`${student.pendingOverallCount} ujian belum dikoreksi / menunggu publikasi`}
                aria-label={`${student.pendingOverallCount} ujian belum dinilai`}
                className="pointer-events-none absolute -right-2 -top-2 z-10 grid size-5 place-items-center rounded-full bg-red-600 text-[10px] font-extrabold leading-none text-white tabular-nums shadow-sm ring-2 ring-white dark:ring-[#1a1a1a]"
              >
                {student.pendingOverallCount > 99 ? '99+' : student.pendingOverallCount}
              </span>
            )}
          </div>
          <Button
            type="button"
            size="xs"
            variant="outline"
            title="Lihat detail nilai & progres student"
            aria-label={`Detail nilai ${student.student_name}`}
            icon={<Eye className="size-3.5" />}
            onClick={() => onOpenStudentDetail(student.student_npk)}
            className="sm:!px-2"
          />
          <Button
            type="button"
            size="xs"
            variant="outline"
            title="Ekspor Excel nilai student ini"
            aria-label={`Ekspor nilai ${student.student_name}`}
            icon={<Download className="size-3.5" />}
            onClick={() => exportGrades(student.courses)}
            className="sm:!px-2"
          />
        </div>
      </td>
    </tr>
  );
}

GradesStudentRow.propTypes = {
  student: PropTypes.shape({
    student_npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    student_name: PropTypes.string,
    student_avatar: PropTypes.string,
    account_deleted: PropTypes.bool,
    department: PropTypes.string,
    position: PropTypes.string,
    completedCourses: PropTypes.number,
    totalCourses: PropTypes.number,
    mandatoryCount: PropTypes.number,
    optionalCount: PropTypes.number,
    avgPostTest: PropTypes.number,
    postTestPassed: PropTypes.number,
    postTestAttempted: PropTypes.number,
    avgQuizScore: PropTypes.number,
    quizGradedCount: PropTypes.number,
    avgProgress: PropTypes.number,
    pendingOverallCount: PropTypes.number,
    courses: PropTypes.array,
  }).isRequired,
  onOpenOverallGrading: PropTypes.func.isRequired,
  onOpenStudentDetail: PropTypes.func.isRequired,
};
