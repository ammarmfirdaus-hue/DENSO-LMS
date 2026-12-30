import { useMemo, useState } from 'react';
import { api } from '../../../api/client';
import showAlert from '../../../utils/alert';

// Manages grade release modal state, course/student eligibility filtering, and exact-100/manual grading checks.
export function useReleaseGradesState({ rows, courseFilter, onReleased }) {
  const [releaseModalOpen, setReleaseModalOpen] = useState(false);
  const [releaseCourseScope, setReleaseCourseScope] = useState('selected_courses');
  const [releaseSelectedCourses, setReleaseSelectedCourses] = useState([]);
  const [releaseCourseSearch, setReleaseCourseSearch] = useState('');
  const [releaseMode, setReleaseMode] = useState('all');
  const [releaseSelectedNpks, setReleaseSelectedNpks] = useState([]);
  const [releaseSearch, setReleaseSearch] = useState('');
  const [releaseBusy, setReleaseBusy] = useState(false);
  const [releaseSubmitAttempted, setReleaseSubmitAttempted] = useState(false);

  const allEligibleReleaseCourses = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      if (!r.course_code || !r.ready_for_release) continue;
      if (!map.has(r.course_code)) {
        map.set(r.course_code, {
          code: r.course_code,
          title: r.course_title || r.course_code,
          readyStudents: 0,
          pendingStudents: 0,
          ungradedManualStudents: 0,
          ungradedManualQuestions: 0,
          invalidWeightQuizCount: 0,
        });
      }
      const item = map.get(r.course_code);
      item.readyStudents += 1;
      if (Number(r.pending_release_attempts || 0) > 0) item.pendingStudents += 1;
      if (Number(r.ungraded_manual_count || 0) > 0) {
        item.ungradedManualStudents += 1;
        item.ungradedManualQuestions += Number(r.ungraded_manual_count || 0);
      }
      item.invalidWeightQuizCount = Math.max(item.invalidWeightQuizCount, Number(r.invalid_weight_quiz_count || 0));
    }
    return Array.from(map.values()).sort(
      (a, b) => b.pendingStudents - a.pendingStudents || b.readyStudents - a.readyStudents
    );
  }, [rows]);

  const eligibleReleaseCourses = useMemo(() => {
    const q = releaseCourseSearch.trim().toLowerCase();
    return allEligibleReleaseCourses.filter(
      (c) => !q || c.title.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    );
  }, [allEligibleReleaseCourses, releaseCourseSearch]);

  const validSelectedCourses = useMemo(() => {
    const allowed = new Set(allEligibleReleaseCourses.map((c) => c.code));
    return releaseSelectedCourses.filter((code) => allowed.has(code));
  }, [allEligibleReleaseCourses, releaseSelectedCourses]);

  const activeReleaseCourseCodes = useMemo(
    () => (releaseCourseScope === 'all_courses' ? allEligibleReleaseCourses.map((c) => c.code) : validSelectedCourses),
    [releaseCourseScope, allEligibleReleaseCourses, validSelectedCourses]
  );

  const allReleaseCourseStudents = useMemo(() => {
    if (!activeReleaseCourseCodes.length) return [];
    const codeSet = new Set(activeReleaseCourseCodes);
    const stuMap = new Map();
    for (const r of rows) {
      if (!codeSet.has(r.course_code) || !r.ready_for_release) continue;
      const npk = String(r.student_npk || '');
      if (!stuMap.has(npk)) {
        stuMap.set(npk, {
          student_npk: npk,
          student_name: r.student_name || npk,
          department: r.department || '',
          pending_release_attempts: 0,
          total_attempts: 0,
          ungraded_manual_count: 0,
          invalid_weight_quiz_count: 0,
          ungradedCourses: [],
        });
      }
      const s = stuMap.get(npk);
      s.pending_release_attempts += Number(r.pending_release_attempts || 0);
      s.total_attempts += Number(r.total_attempts || 0);
      const ungradedCount = Number(r.ungraded_manual_count || 0);
      s.ungraded_manual_count += ungradedCount;
      s.invalid_weight_quiz_count += Number(r.invalid_weight_quiz_count || 0);
      if (ungradedCount > 0) s.ungradedCourses.push(`${r.course_code} (${ungradedCount})`);
    }
    return Array.from(stuMap.values()).sort(
      (a, b) =>
        b.ungraded_manual_count - a.ungraded_manual_count || b.pending_release_attempts - a.pending_release_attempts
    );
  }, [rows, activeReleaseCourseCodes]);

  const releaseCourseStudents = useMemo(() => {
    const q = releaseSearch.trim().toLowerCase();
    return allReleaseCourseStudents.filter(
      (s) =>
        !q ||
        s.student_npk.toLowerCase().includes(q) ||
        s.student_name.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
    );
  }, [allReleaseCourseStudents, releaseSearch]);

  const validSelectedNpks = useMemo(() => {
    const allowed = new Set(allReleaseCourseStudents.map((s) => s.student_npk));
    return releaseSelectedNpks.filter((npk) => allowed.has(npk));
  }, [allReleaseCourseStudents, releaseSelectedNpks]);

  const releaseValidation = useMemo(() => {
    const codeSet = new Set(activeReleaseCourseCodes);
    const npkSet = new Set(validSelectedNpks);
    const targetRows = rows.filter(
      (r) =>
        r.ready_for_release &&
        codeSet.has(r.course_code) &&
        (releaseMode === 'all' || npkSet.has(String(r.student_npk || '')))
    );

    const hasEligibleCourses = allEligibleReleaseCourses.length > 0;
    const hasCourseSelection = activeReleaseCourseCodes.length > 0;
    const hasStudentSelection =
      hasCourseSelection &&
      (releaseMode === 'all' ? allReleaseCourseStudents.length > 0 : validSelectedNpks.length > 0);
    const invalidWeightRows = targetRows.filter((r) => Number(r.invalid_weight_quiz_count || 0) > 0);
    const ungradedManualRows = targetRows.filter((r) => Number(r.ungraded_manual_count || 0) > 0);
    const totalUngradedManual = ungradedManualRows.reduce((sum, r) => sum + Number(r.ungraded_manual_count || 0), 0);
    const pendingAttemptTotal = targetRows.reduce((sum, r) => sum + Number(r.pending_release_attempts || 0), 0);
    const totalAttemptCount = targetRows.reduce((sum, r) => sum + Number(r.total_attempts || 0), 0);
    const uniqueTargetStudents = new Set(targetRows.map((r) => String(r.student_npk || ''))).size;
    const allAlreadyReleased = targetRows.length > 0 && pendingAttemptTotal === 0 && totalAttemptCount > 0;

    let blockingError = '';
    if (!hasEligibleCourses) {
      blockingError =
        'Belum ada course yang memenuhi syarat (minimal 1 student mencapai progres 100% dan menyelesaikan seluruh Pretest, Quiz Modul, dan Post Test).';
    } else if (!hasCourseSelection) {
      blockingError = 'Pilih minimal 1 course siap publikasi atau pilih mode Semua Course.';
    } else if (!hasStudentSelection) {
      blockingError = 'Pilih minimal 1 student yang akan menerima publikasi nilai.';
    } else if (invalidWeightRows.length > 0) {
      const badCodes = Array.from(new Set(invalidWeightRows.map((r) => r.course_code))).join(', ');
      blockingError = `Total bobot soal evaluasi pada course ${badCodes} belum tepat 100 poin. Perbaiki bobot soal di menu Kelola Course sebelum mempublikasikan nilai.`;
    } else if (ungradedManualRows.length > 0) {
      const sample = ungradedManualRows
        .slice(0, 2)
        .map((r) => `${r.student_name || r.student_npk} · ${r.course_code}`)
        .join(', ');
      const rest = ungradedManualRows.length > 2 ? ` (+${ungradedManualRows.length - 2} lainnya)` : '';
      blockingError = `Masih ada ${totalUngradedManual} soal Essay / Upload File yang belum dikoreksi (Benar/Salah) pada ${sample}${rest}. Selesaikan koreksi lewat menu Detail → Kelola Jawaban.`;
    }

    return {
      hasEligibleCourses,
      hasCourseSelection,
      hasStudentSelection,
      targetRows,
      uniqueTargetStudents,
      invalidWeightRows,
      ungradedManualRows,
      totalUngradedManual,
      pendingAttemptTotal,
      totalAttemptCount,
      allAlreadyReleased,
      blockingError,
    };
  }, [
    rows,
    allEligibleReleaseCourses.length,
    activeReleaseCourseCodes,
    allReleaseCourseStudents.length,
    releaseMode,
    validSelectedNpks,
  ]);

  function openReleaseModal() {
    const eligibleCodeSet = new Set(allEligibleReleaseCourses.map((c) => c.code));
    setReleaseCourseScope('selected_courses');
    setReleaseSelectedCourses(courseFilter !== 'all' && eligibleCodeSet.has(courseFilter) ? [courseFilter] : []);
    setReleaseCourseSearch('');
    setReleaseMode('all');
    setReleaseSelectedNpks([]);
    setReleaseSearch('');
    setReleaseSubmitAttempted(false);
    setReleaseModalOpen(true);
  }

  async function executeReleaseRequest(forceResend = false) {
    setReleaseBusy(true);
    try {
      const res = await api('/grades/release', {
        method: 'POST',
        body: JSON.stringify({
          courseScope: releaseCourseScope,
          courseCodes: releaseCourseScope === 'selected_courses' ? validSelectedCourses : [],
          mode: releaseMode,
          studentNpks: releaseMode === 'selected' ? validSelectedNpks : [],
          forceResend,
        }),
      });
      void showAlert.success(
        'Nilai Berhasil Dipublikasikan',
        `${res.releasedAttempts || 0} evaluasi pada ${res.releasedCourses || 0} course untuk ${res.releasedStudents || 0} student telah dipublikasikan beserta modal & notifikasi real-time.`
      );
      setReleaseModalOpen(false);
      setReleaseSubmitAttempted(false);
      await onReleased();
    } catch (err) {
      void showAlert.error('Gagal Mempublikasikan Nilai', err.message);
    } finally {
      setReleaseBusy(false);
    }
  }

  async function submitReleaseGrades(e) {
    e.preventDefault();
    setReleaseSubmitAttempted(true);
    if (releaseValidation.blockingError) {
      void showAlert.warning('Validasi Publikasi Nilai', releaseValidation.blockingError);
      return;
    }
    if (releaseValidation.allAlreadyReleased) {
      const confirmed = await showAlert.confirm(
        'Nilai Sudah Dipublikasikan',
        `Seluruh ${releaseValidation.totalAttemptCount} evaluasi pada ${activeReleaseCourseCodes.length} course dan ${releaseValidation.uniqueTargetStudents} student terpilih sudah pernah dipublikasikan sebelumnya. Tetap kirim ulang modal & notifikasi real-time?`,
        'Ya, Kirim Ulang',
        'Batal'
      );
      if (!confirmed) return;
      await executeReleaseRequest(true);
      return;
    }
    await executeReleaseRequest(false);
  }

  return {
    releaseModalOpen,
    setReleaseModalOpen,
    releaseCourseScope,
    setReleaseCourseScope,
    releaseSelectedCourses,
    setReleaseSelectedCourses,
    releaseCourseSearch,
    setReleaseCourseSearch,
    releaseMode,
    setReleaseMode,
    releaseSelectedNpks,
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
    openReleaseModal,
    submitReleaseGrades,
  };
}
