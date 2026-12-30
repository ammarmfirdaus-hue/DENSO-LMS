import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../../api/client';
import showAlert from '../../../utils/alert';

function examSortOrder(a) {
  if (a.exam_label === 'Pretest') return 0;
  if (a.exam_label === 'Quiz Modul') return 1;
  return 2;
}

// Manages cross-course student quiz attempts loading, course/exam filtering, validation, and bulk release.
export function useOverallGradingState({ studentRow, canEditGrades, refreshNonce, onOpenQuizAnswers, onPublished }) {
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

  const studentNpk = studentRow?.student_npk || '';
  const [prevStudentNpk, setPrevStudentNpk] = useState(studentNpk);

  if (studentNpk !== prevStudentNpk) {
    setPrevStudentNpk(studentNpk);
    if (studentNpk) {
      setCourseSearch('');
      setSearch('');
      setTypeFilter('all');
      setReleaseFilter('all');
      setFeedback('');
      setSubmitAttempted(false);
      setLoading(true);
      setError('');
    }
  }

  const applyLoadedAttempts = useCallback((list, preserveSelection) => {
    setAttempts(list);
    if (!preserveSelection) {
      const defaultIds = list
        .filter((a) => !a.score_released && !a.invalid_weight && a.ungraded_manual_count === 0)
        .map((a) => a.attempt_id);
      setSelectedIds(defaultIds.length ? defaultIds : list.filter((a) => !a.score_released).map((a) => a.attempt_id));
      setActiveCourseCode(list[0]?.course_code || '__ALL__');
    } else {
      const validSet = new Set(list.map((a) => a.attempt_id));
      setSelectedIds((prev) => prev.filter((id) => validSet.has(id)));
    }
  }, []);

  const loadAttempts = useCallback(
    async (preserveSelection = false) => {
      if (!studentNpk) return;
      setLoading(true);
      setError('');
      try {
        const res = await api(`/grades/${encodeURIComponent(studentNpk)}/all-quiz-attempts`);
        applyLoadedAttempts(Array.isArray(res.attempts) ? res.attempts : [], preserveSelection);
      } catch (e) {
        setError(e.message || 'Gagal memuat daftar ujian student.');
      } finally {
        setLoading(false);
      }
    },
    [studentNpk, applyLoadedAttempts]
  );

  useEffect(() => {
    if (!studentNpk) return undefined;
    let active = true;
    const preserveSelection = refreshNonce > 0;
    void (async () => {
      try {
        const res = await api(`/grades/${encodeURIComponent(studentNpk)}/all-quiz-attempts`);
        if (!active) return;
        applyLoadedAttempts(Array.isArray(res.attempts) ? res.attempts : [], preserveSelection);
        setError('');
      } catch (e) {
        if (active) setError(e.message || 'Gagal memuat daftar ujian student.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [studentNpk, refreshNonce, applyLoadedAttempts]);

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
        attempts: [],
      });
    }
    for (const a of attempts) {
      if (!map.has(a.course_code)) {
        map.set(a.course_code, {
          course_code: a.course_code,
          course_title: a.course_title || a.course_code,
          category: a.category || 'Wajib',
          course_progress: Number(a.course_progress || 0),
          attempts: [],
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
        return {
          ...entry,
          attempts: sortedAttempts,
          totalExams,
          selectedExams,
          allChecked: totalExams > 0 && selectedExams === totalExams,
          indeterminate: selectedExams > 0 && selectedExams < totalExams,
          pendingCount: sortedAttempts.filter((a) => !a.score_released).length,
          ungradedCount: sortedAttempts.reduce((sum, a) => sum + Number(a.ungraded_manual_count || 0), 0),
        };
      })
      .filter((c) => !q || `${c.course_code} ${c.course_title} ${c.category}`.toLowerCase().includes(q))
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
    const base = activeCourseCode === '__ALL__' ? attempts : attempts.filter((a) => a.course_code === activeCourseCode);
    return [...base].sort((a, b) =>
      a.course_code !== b.course_code
        ? a.course_code.localeCompare(b.course_code)
        : examSortOrder(a) - examSortOrder(b) || a.attempt_id - b.attempt_id
    );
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
      const qOk = !q || `${a.course_code} ${a.course_title} ${a.quiz_title} ${a.exam_label}`.toLowerCase().includes(q);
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
    const totalUngraded = ungradedList.reduce((sum, a) => sum + Number(a.ungraded_manual_count || 0), 0);
    const allAlreadyReleased = hasSelection && selectedAttempts.every((a) => a.score_released);
    let blockingError = '';
    if (!attempts.length) blockingError = 'Belum ada ujian yang dikerjakan student ini.';
    else if (!hasSelection) blockingError = 'Centang minimal 1 ujian untuk dipublikasikan.';
    else if (invalidWeightList.length > 0) {
      const detailLabels = invalidWeightList
        .slice(0, 2)
        .map((a) => `${a.course_code} · ${a.exam_label}`)
        .join(', ');
      blockingError = `Bobot soal belum 100 poin: ${detailLabels}.`;
    } else if (ungradedList.length > 0) blockingError = `${totalUngraded} soal Essay/Upload belum dikoreksi.`;
    return { hasSelection, ungradedList, totalUngraded, allAlreadyReleased, blockingError };
  }, [attempts.length, selectedAttempts]);

  const toggleAttempt = (attemptId, checked) =>
    setSelectedIds((prev) =>
      checked ? Array.from(new Set([...prev, attemptId])) : prev.filter((id) => id !== attemptId)
    );

  const toggleCourseAttempts = (courseEntry, checked) => {
    const ids = courseEntry.attempts.map((a) => a.attempt_id);
    if (!ids.length) return;
    setSelectedIds((prev) => {
      if (checked) return Array.from(new Set([...prev, ...ids]));
      const removeSet = new Set(ids);
      return prev.filter((id) => !removeSet.has(id));
    });
  };

  async function executeBulkRelease(forceResend = false) {
    setSubmitting(true);
    try {
      const res = await api(`/grades/${encodeURIComponent(studentRow.student_npk)}/bulk-release`, {
        method: 'POST',
        body: JSON.stringify({ attemptIds: validSelectedIds, feedback, forceResend }),
      });
      void showAlert.success(
        'Nilai Berhasil Dipublikasikan',
        `${res.releasedAttempts || selectedAttempts.length} ujian (${res.releasedCourses || 1} course) dipublikasikan ke ${studentRow.student_name || studentRow.student_npk}.`
      );
      setSubmitAttempted(false);
      await loadAttempts(true);
      onPublished?.();
    } catch (e) {
      void showAlert.error('Gagal Mempublikasikan Nilai', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitAttempted(true);
    if (!canEditGrades) return;
    if (validation.blockingError) {
      void showAlert.warning('Validasi Penilaian', validation.blockingError);
      return;
    }
    if (validation.allAlreadyReleased) {
      const ok = await showAlert.confirm(
        'Kirim Ulang Publikasi?',
        `${selectedAttempts.length} ujian terpilih sudah terpublikasi. Kirim ulang notifikasi ke student?`,
        'Ya, Kirim Ulang',
        'Batal'
      );
      if (!ok) return;
      await executeBulkRelease(true);
      return;
    }
    await executeBulkRelease(false);
  }

  const openDetail = (attempt) =>
    onOpenQuizAnswers?.(
      {
        student_npk: studentRow.student_npk,
        student_name: studentRow.student_name,
        course_code: attempt.course_code,
        course_title: attempt.course_title,
        grade_feedback: attempt.grader_feedback || '',
      },
      attempt.attempt_id
    );

  return {
    loading,
    error,
    attempts,
    validSelectedIds,
    validSelectedSet,
    setSelectedIds,
    activeCourseCode,
    setActiveCourseCode,
    activeCourseObj,
    courseList,
    courseSearch,
    setCourseSearch,
    search,
    setSearch,
    typeFilter,
    setTypeFilter,
    releaseFilter,
    setReleaseFilter,
    feedback,
    setFeedback,
    submitting,
    submitAttempted,
    scopedAttempts,
    filteredAttempts,
    selectedAttempts,
    validation,
    readyCount: attempts.filter((a) => !a.invalid_weight && Number(a.ungraded_manual_count || 0) === 0).length,
    pendingCount: attempts.filter((a) => !a.score_released).length,
    coursesWithAttemptsCount: courseList.filter((c) => c.totalExams > 0).length,
    toggleAttempt,
    toggleCourseAttempts,
    handleSubmit,
    openDetail,
  };
}
