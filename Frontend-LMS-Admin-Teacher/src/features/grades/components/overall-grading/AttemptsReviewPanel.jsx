import PropTypes from 'prop-types';
import { Eye } from 'lucide-react';
import Button from '../../../../components/Button';
import SearchInput from '../../../../components/SearchInput';
import StatusBadge from '../../../../components/StatusBadge';

export function examBadgeTone(label) {
  if (label === 'Pretest') {
    return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60';
  }
  if (label === 'Quiz Modul') {
    return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60';
  }
  return 'bg-red-50 text-primary border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/60';
}

function QuickPill({ disabled, onClick, className = '', children }) {
  return (
    <button
      type="button"
      data-dls-action-ignore="true"
      disabled={disabled}
      onClick={onClick}
      className={`cursor-pointer rounded-md border border-outline/70 bg-surface-lowest px-2.5 py-1 font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] ${className}`}
    >
      {children}
    </button>
  );
}

QuickPill.propTypes = {
  disabled: PropTypes.bool,
  onClick: PropTypes.func.isRequired,
  className: PropTypes.string,
  children: PropTypes.node.isRequired,
};

function renderAttemptsListContent({
  loading,
  filteredAttempts,
  activeCourseObj,
  activeCourseCode,
  validSelectedSet,
  canEditGrades,
  onToggleAttempt,
  onOpenDetail,
}) {
  if (loading) {
    return <div className="grid min-h-36 place-items-center text-xs text-muted">Memuat daftar ujian...</div>;
  }
  if (!filteredAttempts.length) {
    return (
      <div className="grid min-h-36 place-items-center p-6 text-center text-xs text-muted">
        {activeCourseObj?.totalExams === 0
          ? `Belum ada ujian yang dikerjakan pada ${activeCourseObj.course_code}.`
          : 'Tidak ada ujian yang cocok dengan filter.'}
      </div>
    );
  }
  return (
    <>
      <div className="divide-y divide-outline/40 md:hidden dark:divide-[#2e2e2e]">
        {filteredAttempts.map((a) => {
          const checked = validSelectedSet.has(a.attempt_id);
          const isPostTest =
            a.exam_label === 'Post Test' ||
            (a.exam_label !== 'Pretest' && a.exam_label !== 'Quiz Modul' && a.quiz_type !== 'module_quiz');
          const passed = Number(a.score ?? 0) >= Number(a.passing_score ?? 75);
          const passCls = passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400';
          const scoreCls = isPostTest ? passCls : 'text-on-surface';
          return (
            <div
              key={a.attempt_id}
              className={`space-y-2.5 p-3.5 text-xs ${checked ? 'bg-primary/[0.03] dark:bg-red-950/15' : ''}`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <input
                    id={`attempt-chk-${a.attempt_id}`}
                    type="checkbox"
                    checked={checked}
                    disabled={!canEditGrades}
                    onChange={(e) => onToggleAttempt(a.attempt_id, e.target.checked)}
                    className="mt-0.5 size-4 shrink-0 cursor-pointer rounded accent-primary"
                  />
                  <label htmlFor={`attempt-chk-${a.attempt_id}`} className="min-w-0 cursor-pointer">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${examBadgeTone(a.exam_label)}`}
                      >
                        {a.exam_label}
                      </span>
                      {activeCourseCode === '__ALL__' && (
                        <span className="font-mono text-[10.5px] font-bold text-primary">{a.course_code}</span>
                      )}
                    </div>
                    <p className="mt-1 font-semibold leading-snug text-on-surface">{a.quiz_title}</p>
                  </label>
                </div>
                <div className="shrink-0 text-right">
                  <span className={`block text-base font-extrabold tabular-nums ${scoreCls}`}>
                    {Number(a.score ?? 0).toLocaleString('id-ID')}
                  </span>
                  <span className="text-[10px] text-muted">
                    {a.correct_count}/{a.total_questions}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pl-6">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge
                    status={a.is_auto_submit ? 'rejected' : 'completed'}
                    label={a.is_auto_submit ? `Auto (${a.violation_count}×)` : 'Normal'}
                  />
                  <StatusBadge
                    status={a.score_released ? 'completed' : 'pending_review'}
                    label={a.score_released ? 'Terpublikasi' : 'Menunggu'}
                  />
                </div>
                <Button
                  type="button"
                  size="xs"
                  variant={a.ungraded_manual_count > 0 ? 'primary' : 'outline'}
                  icon={<Eye className="size-3.5" />}
                  onClick={() => onOpenDetail(a)}
                >
                  {a.ungraded_manual_count > 0 ? 'Koreksi' : 'Lihat'}
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <table className="hidden w-full border-collapse text-xs md:table">
        <thead className="border-b border-outline/60 bg-[#f3f1ee] text-[11px] font-bold uppercase tracking-wider text-[#25292e] dark:border-[#333333] dark:bg-[#222222] dark:text-[#ededed]">
          <tr>
            <th className="w-12 px-3 py-2.5 text-center">Pilih</th>
            <th className="px-3 py-2.5 text-center">Ujian</th>
            <th className="w-24 px-3 py-2.5 text-center">Skor</th>
            <th className="w-32 px-3 py-2.5 text-center">Penyerahan</th>
            <th className="w-32 px-3 py-2.5 text-center">Status</th>
            <th className="w-28 px-3 py-2.5 text-center">Aksi</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-outline/40 dark:divide-[#2e2e2e]">
          {filteredAttempts.map((a) => {
            const checked = validSelectedSet.has(a.attempt_id);
            const isPostTest =
              a.exam_label === 'Post Test' ||
              (a.exam_label !== 'Pretest' && a.exam_label !== 'Quiz Modul' && a.quiz_type !== 'module_quiz');
            const passed = Number(a.score ?? 0) >= Number(a.passing_score ?? 75);
            const passCls = passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400';
            const scoreCls = isPostTest ? passCls : 'text-on-surface';
            return (
              <tr
                key={a.attempt_id}
                className={`transition ${checked ? 'bg-primary/[0.03] dark:bg-red-950/15' : 'hover:bg-surface-low/50 dark:hover:bg-[#242424]/40'}`}
              >
                <td className="px-3 py-3 text-center align-middle">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!canEditGrades}
                    onChange={(e) => onToggleAttempt(a.attempt_id, e.target.checked)}
                    aria-label={`Pilih ${a.quiz_title}`}
                    className="size-4 cursor-pointer rounded accent-primary disabled:cursor-not-allowed"
                  />
                </td>
                <td className="px-3 py-3 text-left align-middle">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${examBadgeTone(a.exam_label)}`}
                    >
                      {a.exam_label}
                    </span>
                    {activeCourseCode === '__ALL__' && (
                      <span className="font-mono text-[11px] font-bold text-primary">{a.course_code}</span>
                    )}
                  </div>
                  <p className="mt-1 font-semibold leading-snug text-on-surface">{a.quiz_title}</p>
                </td>
                <td className="px-3 py-3 text-center align-middle whitespace-nowrap">
                  <span className={`text-sm font-extrabold tabular-nums ${scoreCls}`}>
                    {Number(a.score ?? 0).toLocaleString('id-ID')}
                  </span>
                  <span className="block text-[10px] text-muted">
                    {a.correct_count}/{a.total_questions}
                    {isPostTest ? ` · KKM ${a.passing_score}` : ''}
                  </span>
                </td>
                <td className="px-3 py-3 text-center align-middle whitespace-nowrap">
                  <div className="inline-flex flex-col items-center gap-0.5">
                    <StatusBadge
                      status={a.is_auto_submit ? 'rejected' : 'completed'}
                      label={a.is_auto_submit ? `Auto-Submit (${a.violation_count}×)` : 'Normal'}
                    />
                    {a.submitted_at && (
                      <span className="text-[10px] text-muted">
                        {new Date(a.submitted_at).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-3 text-center align-middle whitespace-nowrap">
                  <div className="inline-flex flex-col items-center gap-1">
                    <StatusBadge
                      status={a.score_released ? 'completed' : 'pending_review'}
                      label={a.score_released ? 'Terpublikasi' : 'Menunggu'}
                    />
                    {a.invalid_weight && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                        Bobot ≠ 100
                      </span>
                    )}
                    {Number(a.ungraded_manual_count || 0) > 0 && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                        {a.ungraded_manual_count} belum koreksi
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-3 text-center align-middle whitespace-nowrap">
                  <Button
                    type="button"
                    size="xs"
                    variant={a.ungraded_manual_count > 0 ? 'primary' : 'outline'}
                    icon={<Eye className="size-3.5" />}
                    onClick={() => onOpenDetail(a)}
                  >
                    {a.ungraded_manual_count > 0 ? 'Koreksi' : 'Lihat'}
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

// Right-hand exam selection list, filters, mobile cards, desktop table, and publish feedback textarea.
export default function AttemptsReviewPanel({
  activeCourseCode,
  activeCourseObj,
  attempts,
  scopedAttempts,
  filteredAttempts,
  validSelectedIds,
  validSelectedSet,
  setSelectedIds,
  readyCount,
  search,
  setSearch,
  typeFilter,
  setTypeFilter,
  releaseFilter,
  setReleaseFilter,
  loading,
  submitAttempted,
  hasSelection,
  canEditGrades,
  feedback,
  setFeedback,
  onToggleAttempt,
  onOpenDetail,
}) {
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h4 className="truncate text-xs font-bold uppercase tracking-wider text-on-surface">
          {activeCourseCode === '__ALL__'
            ? `Semua Ujian (${filteredAttempts.length})`
            : `${activeCourseObj?.course_code || activeCourseCode} · Ujian (${filteredAttempts.length})`}
        </h4>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <QuickPill
            disabled={!filteredAttempts.length}
            onClick={() =>
              setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredAttempts.map((a) => a.attempt_id)])))
            }
            className="text-primary hover:border-primary/40"
          >
            Pilih Semua
          </QuickPill>
          <QuickPill
            disabled={!scopedAttempts.some((a) => !a.score_released)}
            onClick={() =>
              setSelectedIds((prev) =>
                Array.from(
                  new Set([...prev, ...scopedAttempts.filter((a) => !a.score_released).map((a) => a.attempt_id)])
                )
              )
            }
            className="text-amber-700 hover:border-amber-300 dark:text-amber-400"
          >
            Belum Rilis
          </QuickPill>
          <QuickPill
            disabled={!readyCount}
            onClick={() =>
              setSelectedIds(
                attempts
                  .filter((a) => !a.invalid_weight && Number(a.ungraded_manual_count || 0) === 0)
                  .map((a) => a.attempt_id)
              )
            }
            className="text-emerald-700 hover:border-emerald-300 dark:text-emerald-400"
          >
            Siap
          </QuickPill>
          <QuickPill
            disabled={!validSelectedIds.length}
            onClick={() => setSelectedIds([])}
            className="text-muted hover:text-on-surface"
          >
            Reset
          </QuickPill>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
        <SearchInput
          wrapperClassName="sm:col-span-6"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onClear={() => setSearch('')}
          placeholder="Cari judul ujian..."
          iconClassName="left-3 size-3.5 text-muted"
          className="h-9 w-full rounded-lg border border-outline bg-surface-lowest pl-8 text-xs text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
        />
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Filter tipe ujian"
          className="h-9 rounded-lg border border-outline bg-surface-lowest px-2.5 text-xs font-medium text-on-surface outline-none focus:border-primary sm:col-span-3 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
        >
          <option value="all">Semua Tipe</option>
          <option value="pretest">Pretest</option>
          <option value="modul">Quiz Modul</option>
          <option value="posttest">Post Test</option>
        </select>
        <select
          value={releaseFilter}
          onChange={(e) => setReleaseFilter(e.target.value)}
          aria-label="Filter status publikasi"
          className="h-9 rounded-lg border border-outline bg-surface-lowest px-2.5 text-xs font-medium text-on-surface outline-none focus:border-primary sm:col-span-3 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
        >
          <option value="all">Semua Status</option>
          <option value="pending">Menunggu</option>
          <option value="released">Terpublikasi</option>
        </select>
      </div>

      <div
        className={`overflow-x-auto rounded-xl border bg-surface-lowest dark:bg-[#1a1a1a] ${
          submitAttempted && !hasSelection
            ? 'border-red-400 ring-2 ring-red-200 dark:border-red-700 dark:ring-red-900/40'
            : 'border-outline/70 dark:border-[#3f3f3f]'
        }`}
      >
        {renderAttemptsListContent({
          loading,
          filteredAttempts,
          activeCourseObj,
          activeCourseCode,
          validSelectedSet,
          canEditGrades,
          onToggleAttempt,
          onOpenDetail,
        })}
      </div>

      {canEditGrades && (
        <label className="block text-xs font-semibold text-on-surface-variant">
          <span>Catatan Publikasi (Opsional)</span>
          <textarea
            rows={2}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            maxLength={1000}
            placeholder="Catatan singkat untuk ujian yang dipilih..."
            className="mt-1.5 w-full rounded-xl border border-outline bg-surface-lowest p-3 text-xs text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
          />
        </label>
      )}
    </div>
  );
}

AttemptsReviewPanel.propTypes = {
  activeCourseCode: PropTypes.string.isRequired,
  activeCourseObj: PropTypes.shape({
    course_code: PropTypes.string,
    totalExams: PropTypes.number,
  }),
  attempts: PropTypes.array.isRequired,
  scopedAttempts: PropTypes.array.isRequired,
  filteredAttempts: PropTypes.array.isRequired,
  validSelectedIds: PropTypes.array.isRequired,
  validSelectedSet: PropTypes.instanceOf(Set).isRequired,
  setSelectedIds: PropTypes.func.isRequired,
  readyCount: PropTypes.number.isRequired,
  search: PropTypes.string.isRequired,
  setSearch: PropTypes.func.isRequired,
  typeFilter: PropTypes.string.isRequired,
  setTypeFilter: PropTypes.func.isRequired,
  releaseFilter: PropTypes.string.isRequired,
  setReleaseFilter: PropTypes.func.isRequired,
  loading: PropTypes.bool,
  submitAttempted: PropTypes.bool,
  hasSelection: PropTypes.bool,
  canEditGrades: PropTypes.bool,
  feedback: PropTypes.string.isRequired,
  setFeedback: PropTypes.func.isRequired,
  onToggleAttempt: PropTypes.func.isRequired,
  onOpenDetail: PropTypes.func.isRequired,
};
