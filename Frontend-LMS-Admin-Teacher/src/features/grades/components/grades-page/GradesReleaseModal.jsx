import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { AlertTriangle, BookOpen, CheckCircle2, ClipboardList, Send, Users } from 'lucide-react';
import Button from '../../../../components/Button';
import Modal from '../../../../components/Modal';
import SearchInput from '../../../../components/SearchInput';

const RELEASE_LIST_BATCH = 60;

function ReleaseCoursePickerSection({
  releaseSubmitAttempted,
  hasCourseSelection,
  validSelectedCourses,
  eligibleReleaseCourses,
  allEligibleReleaseCourses,
  releaseCourseSearch,
  setReleaseCourseSearch,
  setReleaseSelectedCourses,
}) {
  const [courseWindow, setCourseWindow] = useState({ search: releaseCourseSearch, limit: RELEASE_LIST_BATCH });
  const visibleLimit = courseWindow.search === releaseCourseSearch ? courseWindow.limit : RELEASE_LIST_BATCH;
  const selectedCourseSet = useMemo(() => new Set(validSelectedCourses), [validSelectedCourses]);
  const visibleCourses = useMemo(
    () => eligibleReleaseCourses.slice(0, visibleLimit),
    [eligibleReleaseCourses, visibleLimit]
  );
  const remainingCourses = Math.max(0, eligibleReleaseCourses.length - visibleCourses.length);
  const loadMoreCourses = () =>
    setCourseWindow((prev) => ({
      search: releaseCourseSearch,
      limit: (prev.search === releaseCourseSearch ? prev.limit : RELEASE_LIST_BATCH) + RELEASE_LIST_BATCH,
    }));
  const handleCoursesScroll = (event) => {
    if (remainingCourses <= 0) return;
    const el = event.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) loadMoreCourses();
  };

  const emptyText = allEligibleReleaseCourses.length
    ? 'Tidak ada course siap publikasi yang cocok dengan pencarian.'
    : 'Belum ada course yang memiliki student mencapai progres 100% dan menyelesaikan seluruh evaluasi.';
  const boxTone =
    releaseSubmitAttempted && !hasCourseSelection
      ? 'border-red-400 bg-red-50/40 ring-2 ring-red-200 dark:border-red-700 dark:bg-red-950/20 dark:ring-red-900/40'
      : 'border-outline/60 bg-surface-low/40 dark:border-[#2e2e2e]';

  return (
    <div className={`space-y-2 rounded-xl border p-3.5 transition dark:bg-[#242424]/30 ${boxTone}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-on-surface">
          Pilih Course Siap Publikasi — Progres 100% &amp; Semua Test Selesai ({validSelectedCourses.length} dipilih)
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-dls-action-ignore="true"
            disabled={!eligibleReleaseCourses.length}
            onClick={() =>
              setReleaseSelectedCourses((prev) =>
                Array.from(new Set([...prev, ...eligibleReleaseCourses.map((c) => c.code)]))
              )
            }
            className="cursor-pointer text-xs font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-40"
          >
            Pilih Semua
          </button>
          <span className="text-xs text-muted">·</span>
          <button
            type="button"
            data-dls-action-ignore="true"
            disabled={!validSelectedCourses.length}
            onClick={() => setReleaseSelectedCourses([])}
            className="cursor-pointer text-xs font-semibold text-muted hover:underline disabled:cursor-not-allowed disabled:opacity-40"
          >
            Kosongkan
          </button>
        </div>
      </div>
      <SearchInput
        value={releaseCourseSearch}
        onChange={(e) => setReleaseCourseSearch(e.target.value)}
        onClear={() => setReleaseCourseSearch('')}
        placeholder="Cari judul atau kode course..."
        iconClassName="left-2.5 size-3.5 text-muted"
        className="h-9 w-full rounded-lg border border-outline bg-surface-lowest pl-8 text-xs text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
      />
      <div
        data-dls-action-ignore-subtree="true"
        onScroll={handleCoursesScroll}
        className="max-h-48 divide-y divide-outline/40 overflow-y-auto rounded-lg border border-outline/50 bg-surface-lowest dark:divide-[#2e2e2e] dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
      >
        {visibleCourses.length ? (
          <>
            {visibleCourses.map((c) => {
              const checked = selectedCourseSet.has(c.code);
              return (
                <label
                  key={c.code}
                  className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-surface-low/60 dark:hover:bg-[#242424]/50"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setReleaseSelectedCourses((prev) =>
                          e.target.checked ? Array.from(new Set([...prev, c.code])) : prev.filter((x) => x !== c.code)
                        )
                      }
                      className="size-4 rounded accent-primary"
                    />
                    <span className="min-w-0">
                      <strong className="block truncate text-on-surface">{c.title}</strong>
                      <span className="font-mono text-[11px] text-muted">{c.code}</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700">
                      {c.readyStudents} student siap (100% + semua test)
                    </span>
                    {c.invalidWeightQuizCount > 0 && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10.5px] font-bold text-red-700">
                        Bobot soal ≠ 100
                      </span>
                    )}
                    {c.ungradedManualQuestions > 0 && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10.5px] font-bold text-red-700">
                        {c.ungradedManualQuestions} Essay/File belum dikoreksi
                      </span>
                    )}
                    {c.pendingStudents > 0 ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-800">
                        {c.pendingStudents} menunggu
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-bold text-slate-700 dark:bg-[#242424] dark:text-[#b8b8b8]">
                        Sudah dipublikasi
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
            {remainingCourses > 0 && (
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={loadMoreCourses}
                className="w-full py-2 text-center text-xs font-semibold text-primary hover:bg-primary/5 transition cursor-pointer"
              >
                Tampilkan {Math.min(RELEASE_LIST_BATCH, remainingCourses)} course lagi ({remainingCourses} tersisa)
              </button>
            )}
          </>
        ) : (
          <p className="p-4 text-center text-xs text-muted">{emptyText}</p>
        )}
      </div>
    </div>
  );
}

ReleaseCoursePickerSection.propTypes = {
  releaseSubmitAttempted: PropTypes.bool,
  hasCourseSelection: PropTypes.bool,
  validSelectedCourses: PropTypes.array.isRequired,
  eligibleReleaseCourses: PropTypes.array.isRequired,
  allEligibleReleaseCourses: PropTypes.array.isRequired,
  releaseCourseSearch: PropTypes.string.isRequired,
  setReleaseCourseSearch: PropTypes.func.isRequired,
  setReleaseSelectedCourses: PropTypes.func.isRequired,
};

function ReleaseStudentsListBody({
  activeReleaseCourseCodes,
  releaseCourseStudents,
  allReleaseCourseStudents,
  validSelectedNpks,
  setReleaseSelectedNpks,
  visibleLimit = RELEASE_LIST_BATCH,
  onLoadMore,
}) {
  const selectedNpkSet = useMemo(() => new Set(validSelectedNpks), [validSelectedNpks]);
  const visibleStudents = useMemo(
    () => releaseCourseStudents.slice(0, visibleLimit),
    [releaseCourseStudents, visibleLimit]
  );
  const remainingStudents = Math.max(0, releaseCourseStudents.length - visibleStudents.length);

  if (!activeReleaseCourseCodes.length) {
    return (
      <p className="p-4 text-center text-xs text-muted">
        Pilih minimal 1 course pada langkah 1 untuk menampilkan daftar student siap publikasi.
      </p>
    );
  }
  if (!visibleStudents.length) {
    const msg = allReleaseCourseStudents.length
      ? 'Tidak ada student yang cocok dengan pencarian.'
      : 'Tidak ada student yang memenuhi syarat (progres 100% + semua test selesai) pada course pilihan.';
    return <p className="p-4 text-center text-xs text-muted">{msg}</p>;
  }
  return (
    <>
      {visibleStudents.map((s) => {
        const checked = selectedNpkSet.has(s.student_npk);
        const deptSuffix = s.department ? ` · ${s.department}` : '';
        return (
          <label
            key={s.student_npk}
            className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-surface-low/60 dark:hover:bg-[#242424]/50"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) =>
                  setReleaseSelectedNpks((prev) =>
                    e.target.checked
                      ? Array.from(new Set([...prev, s.student_npk]))
                      : prev.filter((id) => id !== s.student_npk)
                  )
                }
                className="size-4 rounded accent-primary"
              />
              <span className="min-w-0">
                <strong className="block truncate text-on-surface">{s.student_name}</strong>
                <span className="block truncate text-[11px] text-muted">
                  {s.student_npk}
                  {deptSuffix} · Progres 100% &amp; Semua Test Selesai
                </span>
              </span>
            </span>
            <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
              {s.ungraded_manual_count > 0 && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10.5px] font-bold text-red-700">
                  {s.ungraded_manual_count} soal belum dikoreksi
                </span>
              )}
              {s.pending_release_attempts > 0 ? (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-800">
                  {s.pending_release_attempts} menunggu publikasi
                </span>
              ) : (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-bold text-emerald-800">
                  Sudah dipublikasi ({s.total_attempts})
                </span>
              )}
            </span>
          </label>
        );
      })}
      {remainingStudents > 0 && onLoadMore && (
        <button
          type="button"
          data-dls-action-ignore="true"
          onClick={onLoadMore}
          className="w-full py-2 text-center text-xs font-semibold text-primary hover:bg-primary/5 transition cursor-pointer"
        >
          Tampilkan {Math.min(RELEASE_LIST_BATCH, remainingStudents)} student lagi ({remainingStudents} tersisa)
        </button>
      )}
    </>
  );
}

ReleaseStudentsListBody.propTypes = {
  activeReleaseCourseCodes: PropTypes.array.isRequired,
  releaseCourseStudents: PropTypes.array.isRequired,
  allReleaseCourseStudents: PropTypes.array.isRequired,
  validSelectedNpks: PropTypes.array.isRequired,
  setReleaseSelectedNpks: PropTypes.func.isRequired,
  visibleLimit: PropTypes.number,
  onLoadMore: PropTypes.func,
};

function ValidationCheckRow({ ok, okLabel, failLabel }) {
  return (
    <div
      className={`flex items-center gap-2 font-medium ${ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}
    >
      {ok ? <CheckCircle2 className="size-3.5 shrink-0" /> : <AlertTriangle className="size-3.5 shrink-0" />}
      <span>{ok ? okLabel : failLabel}</span>
    </div>
  );
}

ValidationCheckRow.propTypes = {
  ok: PropTypes.bool,
  okLabel: PropTypes.string.isRequired,
  failLabel: PropTypes.string.isRequired,
};

function ReleaseValidationSummary({ releaseValidation, activeReleaseCourseCodes }) {
  return (
    <div className="space-y-2 rounded-xl border border-outline/60 bg-surface-low/50 p-3.5 text-xs dark:border-[#2e2e2e] dark:bg-[#242424]/40">
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Validasi Kelayakan Publikasi</p>
      <div className="grid gap-1.5 sm:grid-cols-2">
        <ValidationCheckRow
          ok={releaseValidation.hasCourseSelection}
          okLabel={`${activeReleaseCourseCodes.length} course siap dipilih`}
          failLabel="Minimal 1 course siap dipilih"
        />
        <ValidationCheckRow
          ok={releaseValidation.hasStudentSelection}
          okLabel={`${releaseValidation.uniqueTargetStudents} student memenuhi 100% + semua test`}
          failLabel="Minimal 1 student siap dipilih"
        />
        <ValidationCheckRow
          ok={releaseValidation.invalidWeightRows.length === 0}
          okLabel="Total bobot soal setiap evaluasi = 100 poin"
          failLabel="Ada evaluasi dengan bobot soal ≠ 100 poin"
        />
        <ValidationCheckRow
          ok={releaseValidation.ungradedManualRows.length === 0}
          okLabel="Semua soal Essay / Upload File telah dikoreksi"
          failLabel={`${releaseValidation.totalUngradedManual} soal Essay / File belum dikoreksi`}
        />
      </div>

      {releaseValidation.blockingError && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>{releaseValidation.blockingError}</span>
        </div>
      )}

      {!releaseValidation.blockingError && releaseValidation.allAlreadyReleased && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            Seluruh {releaseValidation.totalAttemptCount} evaluasi pada pilihan ini sudah dipublikasikan sebelumnya.
            Klik Publikasikan Nilai jika ingin mengirim ulang notifikasi real-time.
          </span>
        </div>
      )}
    </div>
  );
}

ReleaseValidationSummary.propTypes = {
  releaseValidation: PropTypes.object.isRequired,
  activeReleaseCourseCodes: PropTypes.array.isRequired,
};

// Modal for selecting eligible courses & students and validating 100-pt / manual grading before releasing grades.
export default function GradesReleaseModal({ state }) {
  const {
    releaseModalOpen,
    setReleaseModalOpen,
    releaseCourseScope,
    setReleaseCourseScope,
    setReleaseSelectedCourses,
    releaseCourseSearch,
    setReleaseCourseSearch,
    releaseMode,
    setReleaseMode,
    setReleaseSelectedNpks,
    releaseSearch,
    setReleaseSearch,
    releaseBusy,
    releaseSubmitAttempted,
    allEligibleReleaseCourses,
    eligibleReleaseCourses,
    validSelectedCourses,
    activeReleaseCourseCodes,
    allReleaseCourseStudents,
    releaseCourseStudents,
    validSelectedNpks,
    releaseValidation,
    submitReleaseGrades,
  } = state;

  const [studentWindow, setStudentWindow] = useState({ search: releaseSearch, limit: RELEASE_LIST_BATCH });
  const visibleStudentLimit = studentWindow.search === releaseSearch ? studentWindow.limit : RELEASE_LIST_BATCH;
  const loadMoreStudents = () =>
    setStudentWindow((prev) => ({
      search: releaseSearch,
      limit: (prev.search === releaseSearch ? prev.limit : RELEASE_LIST_BATCH) + RELEASE_LIST_BATCH,
    }));
  const handleStudentsScroll = (event) => {
    if (visibleStudentLimit >= releaseCourseStudents.length) return;
    const el = event.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) loadMoreStudents();
  };

  return (
    <Modal
      isOpen={releaseModalOpen}
      onClose={() => setReleaseModalOpen(false)}
      title="Publikasikan Nilai Course"
      subtitle="Pilih course & student dengan progres 100% dan seluruh evaluasi selesai."
      maxWidth="4xl"
    >
      <form onSubmit={submitReleaseGrades} data-persist-form="true" className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
              1. Cakupan Course <span className="text-red-600">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'selected_courses', label: 'Beberapa Course', sub: 'Pilih course tertentu', Icon: BookOpen },
                {
                  id: 'all_courses',
                  label: `Semua Course (${allEligibleReleaseCourses.length})`,
                  sub: 'Seluruh course siap',
                  Icon: ClipboardList,
                },
              ].map((opt) => {
                const active = releaseCourseScope === opt.id;
                const Icon = opt.Icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => setReleaseCourseScope(opt.id)}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-primary bg-primary/[0.06] ring-2 ring-primary/20 dark:bg-red-950/30'
                        : 'border-outline/70 bg-surface-lowest hover:border-primary/40 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]'
                    }`}
                  >
                    <span
                      className={`grid size-8 shrink-0 place-items-center rounded-lg ${active ? 'bg-primary text-white' : 'bg-surface-low text-muted dark:bg-[#242424]'}`}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-bold text-on-surface">{opt.label}</span>
                      <span className="block truncate text-[11px] text-muted">{opt.sub}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
              2. Target Student <span className="text-red-600">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'all', label: 'Semua Student', sub: 'Seluruh student siap', Icon: Users },
                { id: 'selected', label: 'Student Pilihan', sub: 'Pilih student tertentu', Icon: CheckCircle2 },
              ].map((opt) => {
                const active = releaseMode === opt.id;
                const Icon = opt.Icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => setReleaseMode(opt.id)}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-primary bg-primary/[0.06] ring-2 ring-primary/20 dark:bg-red-950/30'
                        : 'border-outline/70 bg-surface-lowest hover:border-primary/40 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]'
                    }`}
                  >
                    <span
                      className={`grid size-8 shrink-0 place-items-center rounded-lg ${active ? 'bg-primary text-white' : 'bg-surface-low text-muted dark:bg-[#242424]'}`}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-bold text-on-surface">{opt.label}</span>
                      <span className="block truncate text-[11px] text-muted">{opt.sub}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {releaseCourseScope === 'selected_courses' && (
          <ReleaseCoursePickerSection
            releaseSubmitAttempted={releaseSubmitAttempted}
            hasCourseSelection={releaseValidation.hasCourseSelection}
            validSelectedCourses={validSelectedCourses}
            eligibleReleaseCourses={eligibleReleaseCourses}
            allEligibleReleaseCourses={allEligibleReleaseCourses}
            releaseCourseSearch={releaseCourseSearch}
            setReleaseCourseSearch={setReleaseCourseSearch}
            setReleaseSelectedCourses={setReleaseSelectedCourses}
          />
        )}

        {releaseMode === 'selected' ? (
          <div
            className={`space-y-2 rounded-xl border p-3.5 transition dark:bg-[#242424]/30 ${
              releaseSubmitAttempted && !releaseValidation.hasStudentSelection
                ? 'border-red-400 bg-red-50/40 ring-2 ring-red-200 dark:border-red-700 dark:bg-red-950/20 dark:ring-red-900/40'
                : 'border-outline/60 bg-surface-low/40 dark:border-[#2e2e2e]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-on-surface">
                Pilih Student ({validSelectedNpks.length} dipilih)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={!releaseCourseStudents.length}
                  onClick={() =>
                    setReleaseSelectedNpks((prev) =>
                      Array.from(new Set([...prev, ...releaseCourseStudents.map((s) => s.student_npk)]))
                    )
                  }
                  className="cursor-pointer text-xs font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Pilih Semua
                </button>
                <span className="text-xs text-muted">·</span>
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={!validSelectedNpks.length}
                  onClick={() => setReleaseSelectedNpks([])}
                  className="cursor-pointer text-xs font-semibold text-muted hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Kosongkan
                </button>
              </div>
            </div>
            <SearchInput
              value={releaseSearch}
              onChange={(e) => setReleaseSearch(e.target.value)}
              onClear={() => setReleaseSearch('')}
              placeholder="Cari NPK, nama student, atau departemen..."
              disabled={!activeReleaseCourseCodes.length}
              iconClassName="left-2.5 size-3.5 text-muted"
              className="h-9 w-full rounded-lg border border-outline bg-surface-lowest pl-8 text-xs text-on-surface outline-none focus:border-primary disabled:opacity-50 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
            />
            <div
              data-dls-action-ignore-subtree="true"
              onScroll={handleStudentsScroll}
              className="max-h-52 divide-y divide-outline/40 overflow-y-auto rounded-lg border border-outline/50 bg-surface-lowest dark:divide-[#2e2e2e] dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
            >
              <ReleaseStudentsListBody
                activeReleaseCourseCodes={activeReleaseCourseCodes}
                releaseCourseStudents={releaseCourseStudents}
                allReleaseCourseStudents={allReleaseCourseStudents}
                validSelectedNpks={validSelectedNpks}
                setReleaseSelectedNpks={setReleaseSelectedNpks}
                visibleLimit={visibleStudentLimit}
                onLoadMore={loadMoreStudents}
              />
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            Nilai evaluasi (Pretest, Quiz Modul, dan Post Test) akan dipublikasikan untuk{' '}
            <strong>
              {releaseValidation.uniqueTargetStudents} student yang sudah mencapai progres 100% dan menyelesaikan
              seluruh test
            </strong>{' '}
            pada{' '}
            <strong>
              {releaseCourseScope === 'all_courses'
                ? `seluruh ${allEligibleReleaseCourses.length} course siap publikasi`
                : `${validSelectedCourses.length} course terpilih`}
            </strong>
            <span>, disertai modal &amp; notifikasi real-time.</span>
          </div>
        )}

        <ReleaseValidationSummary
          releaseValidation={releaseValidation}
          activeReleaseCourseCodes={activeReleaseCourseCodes}
        />

        <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-[#2e2e2e]">
          <Button type="button" variant="outline" onClick={() => setReleaseModalOpen(false)}>
            Batal
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={releaseBusy}
            loading={releaseBusy}
            icon={<Send className="size-4" />}
          >
            {releaseValidation.allAlreadyReleased && !releaseValidation.blockingError
              ? 'Kirim Ulang Publikasi'
              : 'Publikasikan Nilai'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

GradesReleaseModal.propTypes = {
  state: PropTypes.object.isRequired,
};
