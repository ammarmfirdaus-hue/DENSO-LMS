import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import SearchInput from '../../../../components/SearchInput';
import StatusBadge from '../../../../components/StatusBadge';

// Checkbox supporting native indeterminate state for partial course-level selection.
function IndeterminateCheckbox({ checked, indeterminate, disabled, onChange, ariaLabel }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = Boolean(indeterminate && !checked);
  }, [indeterminate, checked]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      onClick={(e) => e.stopPropagation()}
      aria-label={ariaLabel}
      className="size-4 shrink-0 cursor-pointer rounded accent-primary disabled:cursor-not-allowed disabled:opacity-40"
    />
  );
}

IndeterminateCheckbox.propTypes = {
  checked: PropTypes.bool,
  indeterminate: PropTypes.bool,
  disabled: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
  ariaLabel: PropTypes.string.isRequired,
};

function renderCourseExamStatusBadge(hasExams, pendingCount) {
  if (!hasExams) {
    return <span className="text-[10.5px] text-muted">Belum ada ujian</span>;
  }
  if (pendingCount > 0) {
    return (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
        {pendingCount} menunggu
      </span>
    );
  }
  return (
    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
      Terpublikasi
    </span>
  );
}

function renderDirectorySidebarRows({
  loading,
  courseList,
  activeCourseCode,
  setActiveCourseCode,
  canEditGrades,
  onToggleCourseAttempts,
}) {
  if (loading && !courseList.length) {
    return <p className="p-4 text-center text-xs text-muted">Memuat course...</p>;
  }
  if (!courseList.length) {
    return <p className="p-4 text-center text-xs text-muted">Course tidak ditemukan.</p>;
  }
  return courseList.map((c) => {
    const isActive = activeCourseCode === c.course_code;
    const hasExams = c.totalExams > 0;
    return (
      <div
        key={c.course_code}
        className={`flex items-start gap-2.5 border-l-2 px-3 py-2.5 text-xs transition ${
          isActive
            ? 'border-l-primary bg-primary/[0.06] dark:bg-red-950/25'
            : 'border-l-transparent hover:bg-surface-low/60 dark:hover:bg-[#242424]/50'
        } ${!hasExams ? 'opacity-65' : ''}`}
      >
        <div className="pt-0.5">
          <IndeterminateCheckbox
            checked={c.allChecked}
            indeterminate={c.indeterminate}
            disabled={!canEditGrades || !hasExams}
            ariaLabel={`Pilih semua ujian ${c.course_title}`}
            onChange={(e) => onToggleCourseAttempts(c, e.target.checked)}
          />
        </div>

        <button
          type="button"
          onClick={() => setActiveCourseCode(c.course_code)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setActiveCourseCode(c.course_code);
            }
          }}
          className="min-w-0 flex-1 cursor-pointer space-y-1 text-left"
        >
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="font-mono text-[11px] font-bold text-primary">{c.course_code}</span>
            <span className="text-[10.5px] font-semibold tabular-nums text-muted">
              {Math.round(c.course_progress)}%
            </span>
          </div>
          <p className="line-clamp-2 font-semibold leading-snug text-on-surface">{c.course_title}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge
              status={c.category === 'Wajib' ? 'wajib' : 'pilihan'}
              label={c.category === 'Wajib' ? 'Wajib' : 'Opsional'}
            />
            {renderCourseExamStatusBadge(hasExams, c.pendingCount)}
          </div>
        </button>
      </div>
    );
  });
}

// Left course directory sidebar inside the overall grading modal with indeterminate bulk-selection controls.
export default function CourseDirectorySidebar({
  courseList,
  attemptsLength,
  activeCourseCode,
  setActiveCourseCode,
  courseSearch,
  setCourseSearch,
  loading,
  canEditGrades,
  onToggleCourseAttempts,
}) {
  return (
    <aside
      data-dls-spin-ignore="true"
      className="flex flex-col overflow-hidden rounded-xl border border-outline/70 bg-surface-low/35 dark:border-[#333333] dark:bg-[#1f1f1f]/60"
    >
      <div className="space-y-2.5 border-b border-outline/60 p-3 dark:border-[#2e2e2e]">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface">
            Daftar Course ({courseList.length})
          </h4>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => setActiveCourseCode('__ALL__')}
            className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-bold transition ${
              activeCourseCode === '__ALL__'
                ? 'bg-primary text-white'
                : 'border border-outline/70 bg-surface-lowest text-on-surface-variant hover:border-primary/50 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]'
            }`}
          >
            Semua ({attemptsLength})
          </button>
        </div>
        <SearchInput
          value={courseSearch}
          onChange={(e) => setCourseSearch(e.target.value)}
          onClear={() => setCourseSearch('')}
          placeholder="Cari kode / nama course..."
          iconClassName="left-2.5 size-3.5 text-muted"
          className="h-8.5 w-full rounded-lg border border-outline bg-surface-lowest pl-8 text-xs text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
        />
      </div>

      <div className="max-h-60 divide-y divide-outline/40 overflow-y-auto bg-surface-lowest lg:max-h-[420px] dark:divide-[#2e2e2e] dark:bg-[#1a1a1a]">
        {renderDirectorySidebarRows({
          loading,
          courseList,
          activeCourseCode,
          setActiveCourseCode,
          canEditGrades,
          onToggleCourseAttempts,
        })}
      </div>
    </aside>
  );
}

CourseDirectorySidebar.propTypes = {
  courseList: PropTypes.array.isRequired,
  attemptsLength: PropTypes.number.isRequired,
  activeCourseCode: PropTypes.string.isRequired,
  setActiveCourseCode: PropTypes.func.isRequired,
  courseSearch: PropTypes.string.isRequired,
  setCourseSearch: PropTypes.func.isRequired,
  loading: PropTypes.bool,
  canEditGrades: PropTypes.bool,
  onToggleCourseAttempts: PropTypes.func.isRequired,
};
