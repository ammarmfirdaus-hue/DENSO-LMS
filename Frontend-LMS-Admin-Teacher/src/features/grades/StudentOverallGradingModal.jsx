import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Eye,
  Search,
  Send
} from 'lucide-react';
import { api } from '../../api/client';
import Modal from '../../components/Modal';
import Button from '../../components/Button';
import StatusBadge from '../../components/StatusBadge';
import showAlert from '../../utils/alert';

function examBadgeTone(label) {
  if (label === 'Pretest') {
    return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60';
  }
  if (label === 'Quiz Modul') {
    return 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800/60';
  }
  return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60';
}

function examSortOrder(a) {
  if (a.exam_label === 'Pretest') return 0;
  if (a.exam_label === 'Quiz Modul') return 1;
  return 2;
}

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

export default function StudentOverallGradingModal({
  studentRow,
  canEditGrades,
  refreshNonce = 0,
  onClose,
  onOpenQuizAnswers,
  onPublished
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [activeCourseCode, setActiveCourseCode] = useState('__ALL__');
  const [courseSearch, setCourseSearch] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [releaseFilter, setReleaseFilter] = useState('all');
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  async function loadAttempts(preserveSelection = false) {
    if (!studentRow?.student_npk) return;
    setLoading(true);
    setError('');
    try {
      const res = await api(
        `/grades/${encodeURIComponent(studentRow.student_npk)}/all-quiz-attempts`
      );
      const list = Array.isArray(res.attempts) ? res.attempts : [];
      setAttempts(list);
      if (!preserveSelection) {
        const defaultIds = list
          .filter((a) => !a.score_released && !a.invalid_weight && a.ungraded_manual_count === 0)
          .map((a) => a.attempt_id);
        setSelectedIds(
          defaultIds.length
            ? defaultIds
            : list.filter((a) => !a.score_released).map((a) => a.attempt_id)
        );
        setActiveCourseCode(list[0]?.course_code || '__ALL__');
      } else {
        const validSet = new Set(list.map((a) => a.attempt_id));
        setSelectedIds((prev) => prev.filter((id) => validSet.has(id)));
      }
    } catch (e) {
      setError(e.message || 'Gagal memuat daftar ujian student.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (studentRow?.student_npk) {
      setCourseSearch('');
      setSearch('');
      setTypeFilter('all');
      setReleaseFilter('all');
      setFeedback('');
      setSubmitAttempted(false);
      loadAttempts(false);
    }
  }, [studentRow?.student_npk]);

  useEffect(() => {
    if (studentRow?.student_npk && refreshNonce > 0) {
      loadAttempts(true);
    }
  }, [refreshNonce]);

  const validSelectedIds = useMemo(() => {
    const existing = new Set(attempts.map((a) => a.attempt_id));
    return selectedIds.filter((id) => existing.has(id));
  }, [attempts, selectedIds]);

  const validSelectedSet = useMemo(() => new Set(validSelectedIds), [validSelectedIds]);

  const courseList = useMemo(() => {
    const map = new Map();
    for (const c of studentRow?.courses || []) {
      if (!c.course_code) continue;
      map.set(c.course_code, {
        course_code: c.course_code,
        course_title: c.course_title || c.course_code,
        category: c.category || 'Wajib',
        course_progress: Number(c.progress || 0),
        attempts: []
      });
    }
    for (const a of attempts) {
      if (!map.has(a.course_code)) {
        map.set(a.course_code, {
          course_code: a.course_code,
          course_title: a.course_title || a.course_code,
          category: a.category || 'Wajib',
          course_progress: Number(a.course_progress || 0),
          attempts: []
        });
      }
      const entry = map.get(a.course_code);
      entry.course_progress = Math.max(entry.course_progress, Number(a.course_progress || 0));
      entry.attempts.push(a);
    }

    const q = courseSearch.trim().toLowerCase();
    return Array.from(map.values())
      .map((entry) => {
        const sortedAttempts = [...entry.attempts].sort(
          (a, b) => examSortOrder(a) - examSortOrder(b) || a.attempt_id - b.attempt_id
        );
        const totalExams = sortedAttempts.length;
        const selectedExams = sortedAttempts.filter((a) => validSelectedSet.has(a.attempt_id)).length;
        const pendingCount = sortedAttempts.filter((a) => !a.score_released).length;
        const ungradedCount = sortedAttempts.reduce(
          (sum, a) => sum + Number(a.ungraded_manual_count || 0),
          0
        );
        return {
          ...entry,
          attempts: sortedAttempts,
          totalExams,
          selectedExams,
          allChecked: totalExams > 0 && selectedExams === totalExams,
          indeterminate: selectedExams > 0 && selectedExams < totalExams,
          pendingCount,
          ungradedCount
        };
      })
      .filter(
        (c) =>
          !q ||
          `${c.course_code} ${c.course_title} ${c.category}`.toLowerCase().includes(q)
      )
      .sort(
        (a, b) =>
          (b.totalExams > 0 ? 1 : 0) - (a.totalExams > 0 ? 1 : 0) ||
          b.pendingCount - a.pendingCount ||
          b.totalExams - a.totalExams ||
          a.course_title.localeCompare(b.course_title)
      );
  }, [studentRow?.courses, attempts, validSelectedSet, courseSearch]);

  const activeCourseObj = useMemo(
    () => courseList.find((c) => c.course_code === activeCourseCode) || null,
    [courseList, activeCourseCode]
  );

  const scopedAttempts = useMemo(() => {
    const base =
      activeCourseCode === '__ALL__'
        ? attempts
        : attempts.filter((a) => a.course_code === activeCourseCode);
    return [...base].sort((a, b) => {
      if (a.course_code !== b.course_code) return a.course_code.localeCompare(b.course_code);
      return examSortOrder(a) - examSortOrder(b) || a.attempt_id - b.attempt_id;
    });
  }, [attempts, activeCourseCode]);

  const filteredAttempts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedAttempts.filter((a) => {
      const typeOk =
        typeFilter === 'all' ||
        (typeFilter === 'pretest' && a.exam_label === 'Pretest') ||
        (typeFilter === 'modul' && a.exam_label === 'Quiz Modul') ||
        (typeFilter === 'posttest' && a.exam_label === 'Post Test');
      const relOk =
        releaseFilter === 'all' ||
        (releaseFilter === 'pending' && !a.score_released) ||
        (releaseFilter === 'released' && a.score_released);
      const qOk =
        !q ||
        `${a.course_code} ${a.course_title} ${a.quiz_title} ${a.exam_label}`
          .toLowerCase()
          .includes(q);
      return typeOk && relOk && qOk;
    });
  }, [scopedAttempts, search, typeFilter, releaseFilter]);

  const selectedAttempts = useMemo(
    () => attempts.filter((a) => validSelectedSet.has(a.attempt_id)),
    [attempts, validSelectedSet]
  );

  const validation = useMemo(() => {
    const hasSelection = selectedAttempts.length > 0;
    const invalidWeightList = selectedAttempts.filter((a) => a.invalid_weight);
    const ungradedList = selectedAttempts.filter((a) => Number(a.ungraded_manual_count || 0) > 0);
    const totalUngraded = ungradedList.reduce(
      (sum, a) => sum + Number(a.ungraded_manual_count || 0),
      0
    );
    const pendingSelected = selectedAttempts.filter((a) => !a.score_released);
    const allAlreadyReleased = hasSelection && pendingSelected.length === 0;

    let blockingError = '';
    if (!attempts.length) {
      blockingError = 'Belum ada ujian yang dikerjakan student ini.';
    } else if (!hasSelection) {
      blockingError = 'Centang minimal 1 ujian terlebih dahulu.';
    } else if (invalidWeightList.length > 0) {
      blockingError = `Bobot soal belum 100 poin: ${invalidWeightList
        .slice(0, 2)
        .map((a) => `${a.course_code} · ${a.exam_label}`)
        .join(', ')}.`;
    } else if (ungradedList.length > 0) {
      blockingError = `${totalUngraded} soal Essay/Upload belum dikoreksi (${ungradedList
        .slice(0, 2)
        .map((a) => `${a.course_code} · ${a.exam_label}`)
        .join(', ')}${ungradedList.length > 2 ? ` +${ungradedList.length - 2}` : ''}).`;
    }

    return {
      hasSelection,
      ungradedList,
      totalUngraded,
      pendingSelected,
      allAlreadyReleased,
      blockingError
    };
  }, [attempts.length, selectedAttempts]);

  function toggleAttempt(attemptId, checked) {
    setSelectedIds((prev) =>
      checked
        ? Array.from(new Set([...prev, attemptId]))
        : prev.filter((id) => id !== attemptId)
    );
  }

  function toggleCourseAttempts(courseEntry, checked) {
    const ids = courseEntry.attempts.map((a) => a.attempt_id);
    if (!ids.length) return;
    setSelectedIds((prev) => {
      if (checked) return Array.from(new Set([...prev, ...ids]));
      const removeSet = new Set(ids);
      return prev.filter((id) => !removeSet.has(id));
    });
  }

  async function executeBulkRelease(forceResend = false) {
    setSubmitting(true);
    try {
      const res = await api(
        `/grades/${encodeURIComponent(studentRow.student_npk)}/bulk-release`,
        {
          method: 'POST',
          body: JSON.stringify({
            attemptIds: validSelectedIds,
            feedback,
            forceResend
          })
        }
      );
      showAlert.success(
        'Nilai Berhasil Dipublikasikan',
        `${res.releasedAttempts || selectedAttempts.length} ujian (${res.releasedCourses || 1} course) dipublikasikan ke ${studentRow.student_name || studentRow.student_npk}.`
      );
      setSubmitAttempted(false);
      await loadAttempts(true);
      onPublished?.();
    } catch (e) {
      showAlert.error('Gagal Mempublikasikan Nilai', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitAttempted(true);
    if (!canEditGrades) return;
    if (validation.blockingError) {
      showAlert.warning('Validasi Penilaian', validation.blockingError);
      return;
    }
    if (validation.allAlreadyReleased) {
      const ok = await showAlert.confirm(
        'Kirim Ulang Publikasi?',
        `${selectedAttempts.length} ujian terpilih sudah berstatus terpublikasi. Kirim ulang notifikasi ke student?`,
        'Ya, Kirim Ulang',
        'Batal'
      );
      if (!ok) return;
      await executeBulkRelease(true);
      return;
    }
    await executeBulkRelease(false);
  }

  function openDetail(attempt) {
    onOpenQuizAnswers?.(
      {
        student_npk: studentRow.student_npk,
        student_name: studentRow.student_name,
        course_code: attempt.course_code,
        course_title: attempt.course_title,
        grade_feedback: attempt.grader_feedback || ''
      },
      attempt.attempt_id
    );
  }

  const readyCount = attempts.filter(
    (a) => !a.invalid_weight && Number(a.ungraded_manual_count || 0) === 0
  ).length;
  const pendingCount = attempts.filter((a) => !a.score_released).length;
  const coursesWithAttemptsCount = courseList.filter((c) => c.totalExams > 0).length;

  return (
    <Modal
      isOpen={Boolean(studentRow)}
      onClose={onClose}
      icon={<ClipboardCheck className="size-4.5" />}
      title="Nilai Keseluruhan"
      subtitle={
        studentRow
          ? `${studentRow.student_name || studentRow.student_npk} (${studentRow.student_npk})${
              studentRow.department ? ` · ${studentRow.department}` : ''
            }`
          : ''
      }
      maxWidth="5xl"
    >
      {studentRow && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Strip Ringkasan Kompak */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
            <div className="rounded-xl border border-outline/60 bg-surface-low/50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
              <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                Course
              </span>
              <span className="text-base font-extrabold text-on-surface tabular-nums">
                {coursesWithAttemptsCount}
                <span className="text-xs font-semibold text-muted"> / {courseList.length}</span>
              </span>
            </div>
            <div className="rounded-xl border border-outline/60 bg-surface-low/50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
              <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                Total Ujian
              </span>
              <span className="text-base font-extrabold text-on-surface tabular-nums">
                {attempts.length}
              </span>
            </div>
            <div className="rounded-xl border border-outline/60 bg-surface-low/50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
              <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                Belum Rilis
              </span>
              <span
                className={`text-base font-extrabold tabular-nums ${
                  pendingCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-on-surface'
                }`}
              >
                {pendingCount}
              </span>
            </div>
            <div className="rounded-xl border border-outline/60 bg-surface-low/50 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
              <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                Dipilih
              </span>
              <span className="text-base font-extrabold text-primary tabular-nums">
                {selectedAttempts.length}
              </span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {/* 1. DAFTAR COURSE */}
          <section className="space-y-2.5 rounded-xl border border-outline/70 bg-surface-low/40 p-3 dark:border-slate-800 dark:bg-slate-800/30 sm:p-3.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-[11px] font-bold text-white">
                  1
                </span>
                <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface">
                  Daftar Course ({courseList.length})
                </h4>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-48 sm:flex-none">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
                  <input
                    type="search"
                    value={courseSearch}
                    onChange={(e) => setCourseSearch(e.target.value)}
                    placeholder="Cari course..."
                    className="h-8 w-full rounded-lg border border-outline bg-surface-lowest pl-8 pr-2.5 text-xs text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  onClick={() => setActiveCourseCode('__ALL__')}
                  className={`shrink-0 cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition ${
                    activeCourseCode === '__ALL__'
                      ? 'bg-primary text-white shadow-sm'
                      : 'border border-outline bg-surface-lowest text-on-surface hover:border-primary/40 dark:border-slate-700 dark:bg-slate-900'
                  }`}
                >
                  Semua ({attempts.length})
                </button>
              </div>
            </div>

            <div className="max-h-52 divide-y divide-outline/40 overflow-y-auto rounded-lg border border-outline/60 bg-surface-lowest dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900">
              {loading && !courseList.length ? (
                <div className="p-4 text-center text-xs text-muted">Memuat course...</div>
              ) : courseList.length ? (
                courseList.map((c) => {
                  const isActive = activeCourseCode === c.course_code;
                  const hasExams = c.totalExams > 0;
                  return (
                    <div
                      key={c.course_code}
                      role="button"
                      tabIndex={0}
                      onClick={() => setActiveCourseCode(c.course_code)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveCourseCode(c.course_code);
                        }
                      }}
                      className={`flex cursor-pointer items-start gap-2.5 px-3 py-2.5 text-xs transition ${
                        isActive
                          ? 'bg-primary/[0.06] ring-1 ring-inset ring-primary/30 dark:bg-red-950/25'
                          : 'hover:bg-surface-low/60 dark:hover:bg-slate-800/40'
                      } ${!hasExams ? 'opacity-65' : ''}`}
                    >
                      <div className="pt-0.5">
                        <IndeterminateCheckbox
                          checked={c.allChecked}
                          indeterminate={c.indeterminate}
                          disabled={!canEditGrades || !hasExams}
                          ariaLabel={`Pilih semua ujian ${c.course_title}`}
                          onChange={(e) => toggleCourseAttempts(c, e.target.checked)}
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold text-primary whitespace-nowrap">
                              {c.course_code}
                            </span>
                            <StatusBadge
                              status={c.category === 'Wajib' ? 'wajib' : 'pilihan'}
                              label={c.category === 'Wajib' ? 'Wajib' : 'Opsional'}
                            />
                            <span className="rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-semibold text-muted whitespace-nowrap dark:bg-slate-800">
                              {Math.round(c.course_progress)}%
                            </span>
                          </div>
                          <ChevronRight
                            className={`size-4 shrink-0 transition ${
                              isActive ? 'text-primary' : 'text-muted'
                            }`}
                          />
                        </div>

                        <p className="font-bold leading-snug text-on-surface line-clamp-2 sm:truncate">
                          {c.course_title}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {hasExams ? (
                            <>
                              <span className="rounded-full bg-surface-low px-2 py-0.5 text-[10.5px] font-semibold text-on-surface whitespace-nowrap dark:bg-slate-800">
                                {c.selectedExams}/{c.totalExams} dipilih
                              </span>
                              {c.ungradedCount > 0 && (
                                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10.5px] font-bold text-red-700 whitespace-nowrap">
                                  {c.ungradedCount} belum koreksi
                                </span>
                              )}
                              {c.pendingCount > 0 ? (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 whitespace-nowrap">
                                  {c.pendingCount} menunggu
                                </span>
                              ) : (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-bold text-emerald-800 whitespace-nowrap">
                                  Terpublikasi
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-[11px] text-muted">Belum ada ujian</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-4 text-center text-xs text-muted">
                  Course tidak ditemukan.
                </div>
              )}
            </div>
          </section>

          {/* 2. DAFTAR UJIAN */}
          <section className="space-y-2.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-2">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-[11px] font-bold text-white">
                  2
                </span>
                <h4 className="truncate text-xs font-bold uppercase tracking-wider text-on-surface">
                  {activeCourseCode === '__ALL__'
                    ? `Daftar Ujian (${filteredAttempts.length})`
                    : `${activeCourseObj?.course_code || activeCourseCode} · Ujian (${filteredAttempts.length})`}
                </h4>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={!filteredAttempts.length}
                  onClick={() =>
                    setSelectedIds((prev) =>
                      Array.from(new Set([...prev, ...filteredAttempts.map((a) => a.attempt_id)]))
                    )
                  }
                  className="cursor-pointer rounded-md border border-outline/60 bg-surface-lowest px-2 py-1 font-semibold text-primary hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900"
                >
                  Pilih Semua
                </button>
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={!scopedAttempts.some((a) => !a.score_released)}
                  onClick={() =>
                    setSelectedIds((prev) =>
                      Array.from(
                        new Set([
                          ...prev,
                          ...scopedAttempts.filter((a) => !a.score_released).map((a) => a.attempt_id)
                        ])
                      )
                    )
                  }
                  className="cursor-pointer rounded-md border border-outline/60 bg-surface-lowest px-2 py-1 font-semibold text-amber-700 hover:border-amber-300 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-amber-400"
                >
                  Belum Rilis
                </button>
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={!readyCount}
                  onClick={() =>
                    setSelectedIds(
                      attempts
                        .filter((a) => !a.invalid_weight && Number(a.ungraded_manual_count || 0) === 0)
                        .map((a) => a.attempt_id)
                    )
                  }
                  className="cursor-pointer rounded-md border border-outline/60 bg-surface-lowest px-2 py-1 font-semibold text-emerald-700 hover:border-emerald-300 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-400"
                >
                  Siap
                </button>
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={!validSelectedIds.length}
                  onClick={() => setSelectedIds([])}
                  className="cursor-pointer rounded-md border border-outline/60 bg-surface-lowest px-2 py-1 font-semibold text-muted hover:text-on-surface disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900"
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Filter Ujian */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <div className="relative sm:col-span-6">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari judul ujian..."
                  className="h-9 w-full rounded-lg border border-outline bg-surface-lowest pl-8 pr-3 text-xs text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="Filter tipe ujian"
                className="h-9 rounded-lg border border-outline bg-surface-lowest px-2.5 text-xs font-medium text-on-surface outline-none focus:border-primary sm:col-span-3 dark:border-slate-700 dark:bg-slate-900"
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
                className="h-9 rounded-lg border border-outline bg-surface-lowest px-2.5 text-xs font-medium text-on-surface outline-none focus:border-primary sm:col-span-3 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="all">Semua Status</option>
                <option value="pending">Menunggu</option>
                <option value="released">Terpublikasi</option>
              </select>
            </div>

            {/* Kontainer Daftar Ujian (Mobile Cards + Desktop Table) */}
            <div
              className={`max-h-[40vh] overflow-y-auto rounded-xl border bg-surface-lowest dark:bg-slate-900 ${
                submitAttempted && !validation.hasSelection
                  ? 'border-red-400 ring-2 ring-red-200 dark:border-red-700 dark:ring-red-900/40'
                  : 'border-outline/70 dark:border-slate-700'
              }`}
            >
              {loading ? (
                <div className="grid min-h-32 place-items-center text-xs text-muted">
                  Memuat daftar ujian...
                </div>
              ) : !filteredAttempts.length ? (
                <div className="grid min-h-32 place-items-center p-5 text-center text-xs text-muted">
                  {activeCourseObj && activeCourseObj.totalExams === 0
                    ? `Belum ada ujian pada ${activeCourseObj.course_code}.`
                    : 'Tidak ada ujian yang sesuai filter.'}
                </div>
              ) : (
                <>
                  {/* Tampilan Mobile (< md): Kartu Rapi Tanpa Scroll Horizontal */}
                  <div className="divide-y divide-outline/40 md:hidden dark:divide-slate-800">
                    {filteredAttempts.map((a) => {
                      const checked = validSelectedSet.has(a.attempt_id);
                      const passed = Number(a.score ?? 0) >= Number(a.passing_score ?? 75);
                      return (
                        <div
                          key={a.attempt_id}
                          className={`space-y-2 p-3 text-xs transition ${
                            checked ? 'bg-primary/[0.03] dark:bg-red-950/15' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!canEditGrades}
                                onChange={(e) => toggleAttempt(a.attempt_id, e.target.checked)}
                                aria-label={`Pilih ${a.quiz_title}`}
                                className="mt-0.5 size-4 shrink-0 cursor-pointer rounded accent-primary disabled:cursor-not-allowed"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${examBadgeTone(
                                      a.exam_label
                                    )}`}
                                  >
                                    {a.exam_label}
                                  </span>
                                  {activeCourseCode === '__ALL__' && (
                                    <span className="font-mono text-[10.5px] font-bold text-primary">
                                      {a.course_code}
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 font-bold leading-snug text-on-surface">
                                  {a.quiz_title}
                                </p>
                              </div>
                            </label>

                            <div className="shrink-0 text-right">
                              <span
                                className={`block text-base font-extrabold tabular-nums ${
                                  passed
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {Number(a.score ?? 0).toLocaleString('id-ID')}
                              </span>
                              <span className="text-[10px] text-muted">
                                {a.correct_count}/{a.total_questions} · KKM {a.passing_score}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pl-6">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {a.is_auto_submit ? (
                                <StatusBadge
                                  status="rejected"
                                  label={`Auto-Submit (${a.violation_count}×)`}
                                  dot
                                />
                              ) : (
                                <StatusBadge status="completed" label="Normal" dot />
                              )}
                              {a.score_released ? (
                                <StatusBadge status="completed" label="Terpublikasi" dot />
                              ) : (
                                <StatusBadge status="pending_review" label="Menunggu" dot />
                              )}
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

                            <Button
                              type="button"
                              size="xs"
                              variant={a.ungraded_manual_count > 0 ? 'primary' : 'outline'}
                              icon={<Eye className="size-3.5" />}
                              onClick={() => openDetail(a)}
                            >
                              {a.ungraded_manual_count > 0 ? 'Koreksi' : 'Lihat'}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Tampilan Desktop (md+): Tabel Rapi */}
                  <table className="hidden w-full border-collapse text-left text-xs md:table">
                    <thead className="sticky top-0 z-10 border-b border-outline/60 bg-surface-low text-[11px] font-bold uppercase tracking-wider text-muted dark:border-slate-800 dark:bg-slate-800/90">
                      <tr>
                        <th className="w-10 px-3 py-2.5 text-center">Pilih</th>
                        <th className="px-3 py-2.5">Ujian</th>
                        <th className="px-3 py-2.5 text-center whitespace-nowrap">Skor</th>
                        <th className="px-3 py-2.5 text-center whitespace-nowrap">Penyerahan</th>
                        <th className="px-3 py-2.5 text-center whitespace-nowrap">Status</th>
                        <th className="px-3 py-2.5 text-right whitespace-nowrap">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline/40 dark:divide-slate-800">
                      {filteredAttempts.map((a) => {
                        const checked = validSelectedSet.has(a.attempt_id);
                        const passed = Number(a.score ?? 0) >= Number(a.passing_score ?? 75);
                        return (
                          <tr
                            key={a.attempt_id}
                            className={`transition ${
                              checked
                                ? 'bg-primary/[0.03] dark:bg-red-950/15'
                                : 'hover:bg-surface-low/50 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="px-3 py-2.5 text-center align-middle">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!canEditGrades}
                                onChange={(e) => toggleAttempt(a.attempt_id, e.target.checked)}
                                aria-label={`Pilih ${a.quiz_title}`}
                                className="size-4 cursor-pointer rounded accent-primary disabled:cursor-not-allowed"
                              />
                            </td>
                            <td className="px-3 py-2.5 align-middle">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${examBadgeTone(
                                    a.exam_label
                                  )}`}
                                >
                                  {a.exam_label}
                                </span>
                                {activeCourseCode === '__ALL__' && (
                                  <span className="font-mono text-[11px] font-bold text-primary">
                                    {a.course_code}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 font-semibold text-on-surface">{a.quiz_title}</p>
                            </td>
                            <td className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                              <span
                                className={`text-sm font-extrabold tabular-nums ${
                                  passed
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {Number(a.score ?? 0).toLocaleString('id-ID')}
                              </span>
                              <span className="block text-[10px] text-muted">
                                {a.correct_count}/{a.total_questions} · KKM {a.passing_score}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                              <div className="inline-flex flex-col items-center gap-0.5">
                                {a.is_auto_submit ? (
                                  <StatusBadge
                                    status="rejected"
                                    label={`Auto-Submit (${a.violation_count}×)`}
                                    dot
                                  />
                                ) : (
                                  <StatusBadge status="completed" label="Normal" dot />
                                )}
                                {a.submitted_at && (
                                  <span className="text-[10px] text-muted">
                                    {new Date(a.submitted_at).toLocaleString('id-ID', {
                                      day: '2-digit',
                                      month: 'short',
                                      hour: '2-digit',
                                      minute: '2-digit'
                                    })}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-center align-middle whitespace-nowrap">
                              <div className="inline-flex flex-col items-center gap-1">
                                {a.score_released ? (
                                  <StatusBadge status="completed" label="Terpublikasi" dot />
                                ) : (
                                  <StatusBadge status="pending_review" label="Menunggu" dot />
                                )}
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
                            <td className="px-3 py-2.5 text-right align-middle whitespace-nowrap">
                              <Button
                                type="button"
                                size="xs"
                                variant={a.ungraded_manual_count > 0 ? 'primary' : 'outline'}
                                icon={<Eye className="size-3.5" />}
                                onClick={() => openDetail(a)}
                              >
                                {a.ungraded_manual_count > 0 ? 'Koreksi' : 'Lihat Jawaban'}
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          </section>

          {/* Catatan & Status Validasi Kompak */}
          {canEditGrades && (
            <div className="grid gap-3 sm:grid-cols-12">
              <label className="block text-xs font-semibold text-on-surface-variant sm:col-span-6">
                Catatan (Opsional)
                <textarea
                  rows={2}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  maxLength={1000}
                  placeholder="Catatan singkat untuk ujian terpilih..."
                  className="mt-1 w-full rounded-xl border border-outline bg-surface-lowest p-2.5 text-xs text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <div className="flex flex-col justify-center space-y-1.5 rounded-xl border border-outline/60 bg-surface-low/50 p-3 text-xs sm:col-span-6 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      validation.hasSelection
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {validation.hasSelection ? (
                      <CheckCircle2 className="size-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="size-3.5 shrink-0" />
                    )}
                    {validation.hasSelection
                      ? `${selectedAttempts.length} ujian dipilih`
                      : 'Pilih minimal 1 ujian'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      validation.ungradedList.length === 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {validation.ungradedList.length === 0 ? (
                      <CheckCircle2 className="size-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="size-3.5 shrink-0" />
                    )}
                    {validation.ungradedList.length === 0
                      ? 'Koreksi lengkap'
                      : `${validation.totalUngraded} belum koreksi`}
                  </span>
                </div>

                {validation.blockingError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                    {validation.blockingError}
                  </p>
                )}
                {!validation.blockingError && validation.allAlreadyReleased && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                    Semua ujian terpilih sudah terpublikasi. Klik tombol untuk kirim ulang.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-outline/40 pt-3 sm:flex-row sm:items-center sm:justify-end dark:border-slate-800">
            <Button type="button" variant="outline" onClick={onClose} className="w-full sm:w-auto">
              Tutup
            </Button>
            {canEditGrades && (
              <Button
                type="submit"
                variant="primary"
                disabled={submitting || !attempts.length}
                loading={submitting}
                icon={<Send className="size-4" />}
                className="w-full sm:w-auto"
              >
                {validation.allAlreadyReleased && !validation.blockingError
                  ? `Kirim Ulang (${selectedAttempts.length})`
                  : `Publikasikan (${selectedAttempts.length})`}
              </Button>
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}
