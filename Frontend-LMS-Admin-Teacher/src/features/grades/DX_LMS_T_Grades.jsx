import { useEffect, useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Download,
  Eye,
  Mail,
  Pencil,
  RotateCcw,
  Search,
  Send,
  Trash2,
  TrendingUp,
  Users
} from 'lucide-react';
import { api } from '../../api/client';
import ListFilterBar from '../../components/ListFilterBar';
import Pagination, { usePagination } from '../../components/Pagination';
import PageHeader from '../../components/PageHeader';
import StatCard from '../../components/StatCard';
import Card from '../../components/Card';
import Button from '../../components/Button';
import StatusBadge from '../../components/StatusBadge';
import UserAvatar from '../../components/UserAvatar';
import DataTable from '../../components/DataTable';
import Modal from '../../components/Modal';
import SearchableSelect from '../../components/SearchableSelect';
import showAlert from '../../utils/alert';
import { useQueryParamState } from '../../utils/useQueryParamState';
import { useOrgUnits } from '../../utils/org-units';
import { buildGradesXlsx } from './grade-export';
import StudentQuizAnswersModal from './StudentQuizAnswersModal';
import StudentOverallGradingModal from './StudentOverallGradingModal';
import { hasPermission } from '../../utils/access-control';

const FIELD_CLASS =
  'mt-1.5 h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

function formatDateTimeId(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatReadingSeconds(seconds) {
  const s = Math.max(0, Number(seconds || 0));
  if (!s) return '0 dtk';
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m} mnt ${rem > 0 ? `${rem} dtk` : ''}`.trim() : `${rem} dtk`;
}

function exportGrades(rows) {
  const workbook = buildGradesXlsx(rows);
  const url = URL.createObjectURL(
    new Blob([workbook], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    })
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `rekap-nilai-student-${new Date().toISOString().slice(0, 10)}.xlsx`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Halaman Kelola Nilai untuk memantau nilai quiz, nilai course, progres belajar,
 * pengiriman notifikasi, dan ekspor laporan XLSX.
 */
export default function GradesPage() {
  const user = useOutletContext();
  const [, setSearchParams] = useSearchParams();
  const isAdmin = user?.role === 'admin';
  const canEditGrades = hasPermission(user, 'grades.edit');
  const canSendNotification = hasPermission(user, 'notifications.send');
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useQueryParamState('status', 'all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [notifying, setNotifying] = useState(null);
  const [viewingStudentNpk, setViewingStudentNpk] = useState(null);
  const [modalCourseSearch, setModalCourseSearch] = useState('');
  const [modalCourseStatus, setModalCourseStatus] = useState('all');
  const [modalCourseCategory, setModalCourseCategory] = useState('all');
  const [materialDetailCourse, setMaterialDetailCourse] = useState(null);
  const [materialDetailData, setMaterialDetailData] = useState(null);
  const [materialDetailLoading, setMaterialDetailLoading] = useState(false);
  const [materialDetailError, setMaterialDetailError] = useState('');
  const [answerModalCourse, setAnswerModalCourse] = useState(null);
  const [answerModalAttemptId, setAnswerModalAttemptId] = useState(null);
  const [overallGradingStudent, setOverallGradingStudent] = useState(null);
  const [overallRefreshNonce, setOverallRefreshNonce] = useState(0);
  const [sendEmail, setSendEmail] = useState(false);
  const [releaseModalOpen, setReleaseModalOpen] = useState(false);
  const [releaseCourseScope, setReleaseCourseScope] = useState('selected_courses');
  const [releaseSelectedCourses, setReleaseSelectedCourses] = useState([]);
  const [releaseCourseSearch, setReleaseCourseSearch] = useState('');
  const [releaseMode, setReleaseMode] = useState('all');
  const [releaseSelectedNpks, setReleaseSelectedNpks] = useState([]);
  const [releaseSearch, setReleaseSearch] = useState('');
  const [releaseBusy, setReleaseBusy] = useState(false);
  const [releaseSubmitAttempted, setReleaseSubmitAttempted] = useState(false);

  // Wajib: hanya course dengan student berprogres 100% DAN seluruh test aktif sudah dikerjakan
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
          invalidWeightQuizCount: 0
        });
      }
      const item = map.get(r.course_code);
      item.readyStudents += 1;
      if (Number(r.pending_release_attempts || 0) > 0) item.pendingStudents += 1;
      if (Number(r.ungraded_manual_count || 0) > 0) {
        item.ungradedManualStudents += 1;
        item.ungradedManualQuestions += Number(r.ungraded_manual_count || 0);
      }
      item.invalidWeightQuizCount = Math.max(
        item.invalidWeightQuizCount,
        Number(r.invalid_weight_quiz_count || 0)
      );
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
    () =>
      releaseCourseScope === 'all_courses'
        ? allEligibleReleaseCourses.map((c) => c.code)
        : validSelectedCourses,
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
          ungradedCourses: []
        });
      }
      const s = stuMap.get(npk);
      s.pending_release_attempts += Number(r.pending_release_attempts || 0);
      s.total_attempts += Number(r.total_attempts || 0);
      const ungradedCount = Number(r.ungraded_manual_count || 0);
      s.ungraded_manual_count += ungradedCount;
      s.invalid_weight_quiz_count += Number(r.invalid_weight_quiz_count || 0);
      if (ungradedCount > 0) {
        s.ungradedCourses.push(`${r.course_code} (${ungradedCount})`);
      }
    }
    return Array.from(stuMap.values()).sort(
      (a, b) =>
        b.ungraded_manual_count - a.ungraded_manual_count ||
        b.pending_release_attempts - a.pending_release_attempts
    );
  }, [rows, activeReleaseCourseCodes]);

  const releaseCourseStudents = useMemo(() => {
    const q = releaseSearch.trim().toLowerCase();
    return allReleaseCourseStudents.filter((s) => {
      if (!q) return true;
      return (
        s.student_npk.toLowerCase().includes(q) ||
        s.student_name.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
      );
    });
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
    const invalidWeightRows = targetRows.filter(
      (r) => Number(r.invalid_weight_quiz_count || 0) > 0
    );
    const ungradedManualRows = targetRows.filter(
      (r) => Number(r.ungraded_manual_count || 0) > 0
    );
    const totalUngradedManual = ungradedManualRows.reduce(
      (sum, r) => sum + Number(r.ungraded_manual_count || 0),
      0
    );
    const pendingAttemptTotal = targetRows.reduce(
      (sum, r) => sum + Number(r.pending_release_attempts || 0),
      0
    );
    const totalAttemptCount = targetRows.reduce(
      (sum, r) => sum + Number(r.total_attempts || 0),
      0
    );
    const uniqueTargetStudents = new Set(targetRows.map((r) => String(r.student_npk || ''))).size;
    const allAlreadyReleased =
      targetRows.length > 0 && pendingAttemptTotal === 0 && totalAttemptCount > 0;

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
      blockingError
    };
  }, [
    rows,
    allEligibleReleaseCourses.length,
    activeReleaseCourseCodes,
    allReleaseCourseStudents.length,
    releaseMode,
    validSelectedNpks
  ]);

  function openReleaseModal() {
    const eligibleCodeSet = new Set(allEligibleReleaseCourses.map((c) => c.code));
    setReleaseCourseScope('selected_courses');
    setReleaseSelectedCourses(
      courseFilter !== 'all' && eligibleCodeSet.has(courseFilter) ? [courseFilter] : []
    );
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
          forceResend
        })
      });
      showAlert.success(
        'Nilai Berhasil Dipublikasikan',
        `${res.releasedAttempts || 0} evaluasi pada ${res.releasedCourses || 0} course untuk ${res.releasedStudents || 0} student telah dipublikasikan beserta modal & notifikasi real-time.`
      );
      setReleaseModalOpen(false);
      setReleaseSubmitAttempted(false);
      await load();
    } catch (err) {
      showAlert.error('Gagal Mempublikasikan Nilai', err.message);
    } finally {
      setReleaseBusy(false);
    }
  }

  async function submitReleaseGrades(e) {
    e.preventDefault();
    setReleaseSubmitAttempted(true);
    if (releaseValidation.blockingError) {
      showAlert.warning('Validasi Publikasi Nilai', releaseValidation.blockingError);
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

  async function openCourseMaterialDetail(courseRow) {
    setMaterialDetailCourse(courseRow);
    setMaterialDetailData(null);
    setMaterialDetailError('');
    setMaterialDetailLoading(true);
    try {
      const res = await api(
        `/grades/${encodeURIComponent(courseRow.student_npk)}/${encodeURIComponent(courseRow.course_code)}/materials`
      );
      setMaterialDetailData(res);
    } catch (e) {
      setMaterialDetailError(e.message || 'Gagal memuat detail materi course.');
    } finally {
      setMaterialDetailLoading(false);
    }
  }

  async function load() {
    setLoading(true);
    try {
      setRows((await api('/grades')).grades || []);
      setError('');
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Memuat Data Nilai', e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    window.addEventListener('dls_job_settled', load);
    return () => window.removeEventListener('dls_job_settled', load);
  }, []);

  const { departments, getPositionsForDepartment } = useOrgUnits();
  const [categoryFilter, setCategoryFilter] = useQueryParamState('category', 'all');
  const [courseFilter, setCourseFilter] = useQueryParamState('course', 'all');
  const [teacherFilter, setTeacherFilter] = useQueryParamState('teacher', 'all');
  const [passFilter, setPassFilter] = useQueryParamState('pass', 'all');
  const [departmentFilter, setDepartmentFilter] = useQueryParamState('department', 'all');
  const [positionFilter, setPositionFilter] = useQueryParamState('position', 'all');

  const courseOptions = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      if (r.course_code && !map.has(r.course_code)) {
        map.set(r.course_code, r.course_title || r.course_code);
      }
    }
    return Array.from(map.entries())
      .map(([code, title]) => ({ code, title }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [rows]);

  const teacherOptions = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      const npk = String(r.teacher_npk || '').trim();
      const name = String(r.teacher_name || '').trim();
      if (npk && !map.has(npk)) {
        map.set(npk, name && name !== npk ? `${name} (${npk})` : npk);
      }
    }
    return Array.from(map.entries())
      .map(([npk, label]) => ({ npk, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [rows]);

  const departmentOptions = useMemo(() => {
    const set = new Set();
    departments.forEach((d) => d.name && set.add(d.name));
    rows.forEach((r) => r.department && set.add(r.department));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [departments, rows]);

  const positionOptions = useMemo(() => {
    const set = new Set();
    if (departmentFilter !== 'all' && departmentFilter !== '__empty__') {
      getPositionsForDepartment(departmentFilter).forEach((p) => p.name && set.add(p.name));
    } else {
      departments.forEach((d) => {
        getPositionsForDepartment(d.name).forEach((p) => p.name && set.add(p.name));
      });
    }
    rows.forEach((r) => {
      if (!r.position) return;
      if (departmentFilter === 'all' || r.department === departmentFilter) {
        set.add(r.position);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [departmentFilter, departments, getPositionsForDepartment, rows]);

  const filteredCourseRows = useMemo(
    () =>
      rows.filter((row) => {
        const catMatch =
          categoryFilter === 'all' ||
          row.category === categoryFilter ||
          (categoryFilter === 'Opsional' && row.category === 'Pilihan');
        const courseMatch = courseFilter === 'all' || row.course_code === courseFilter;
        const teacherMatch = teacherFilter === 'all' || String(row.teacher_npk || '') === teacherFilter;
        const passMatch = passFilter === 'all' || row.pass_status === passFilter;
        const deptMatch =
          departmentFilter === 'all' ||
          (departmentFilter === '__empty__'
            ? !row.department
            : row.department === departmentFilter);
        const posMatch =
          positionFilter === 'all' ||
          (positionFilter === '__empty__' ? !row.position : row.position === positionFilter);
        const searchMatch = `${row.student_npk} ${row.student_name || ''} ${row.department || ''} ${row.position || ''} ${row.course_title || ''} ${row.course_code || ''} ${row.teacher_name || ''} ${row.teacher_npk || ''} ${row.category || ''} ${row.enrollment_status}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
        return catMatch && courseMatch && teacherMatch && passMatch && deptMatch && posMatch && searchMatch;
      }),
    [rows, search, categoryFilter, courseFilter, teacherFilter, passFilter, departmentFilter, positionFilter]
  );

  // Kelompokkan 1 baris = 1 student unik (tidak double per course)
  const groupedAllStudents = useMemo(() => {
    const map = new Map();
    for (const row of filteredCourseRows) {
      const npk = String(row.student_npk || '').trim();
      if (!npk) continue;
      if (!map.has(npk)) {
        map.set(npk, {
          student_npk: npk,
          student_name: row.student_name || npk,
          student_avatar: row.student_avatar || null,
          department: row.department || '',
          position: row.position || '',
          courses: []
        });
      }
      map.get(npk).courses.push(row);
    }

    return Array.from(map.values())
      .map((student) => {
        const list = [...student.courses].sort((a, b) => {
          const ta = a.latest_activity_at ? new Date(a.latest_activity_at).getTime() : 0;
          const tb = b.latest_activity_at ? new Date(b.latest_activity_at).getTime() : 0;
          return tb - ta;
        });
        student.courses = list;
        const totalCourses = list.length;
        const completedCourses = list.filter((c) => c.enrollment_status === 'completed').length;
        const activeCourses = totalCourses - completedCourses;
        const mandatoryCount = list.filter((c) => (c.category || 'Wajib') !== 'Pilihan').length;
        const optionalCount = totalCourses - mandatoryCount;

        const avgProgress = totalCourses
          ? Math.round(list.reduce((sum, c) => sum + Number(c.progress || 0), 0) / totalCourses)
          : 0;

        const postTestRows = list.filter((c) => c.quiz_score !== null && c.quiz_score !== undefined);
        const avgPostTest = postTestRows.length
          ? Math.round(
              (postTestRows.reduce((sum, c) => sum + Number(c.quiz_score || 0), 0) / postTestRows.length) * 10
            ) / 10
          : null;
        const postTestPassed = list.filter((c) => c.pass_status === 'passed').length;
        const pendingOverallCount = list.reduce(
          (sum, c) =>
            sum +
            Number(
              c.pending_overall_count !== undefined
                ? c.pending_overall_count
                : Math.max(
                    Number(c.pending_release_attempts || 0),
                    Number(c.ungraded_manual_count || 0) > 0 ? 1 : 0
                  )
            ),
          0
        );

        const quizRows = list.filter((c) => c.score !== null && c.score !== undefined);
        const avgQuizScore = quizRows.length
          ? Math.round(
              (quizRows.reduce((sum, c) => sum + Number(c.score || 0), 0) / quizRows.length) * 10
            ) / 10
          : null;

        const overallStatus = totalCourses > 0 && completedCourses === totalCourses ? 'completed' : 'active';
        const lastUpdated = list.reduce((latest, c) => {
          const ts = c.latest_activity_at || c.latest_submitted_at || c.latest_material_progress_at || c.graded_at || c.source_updated_at || null;
          if (!ts) return latest;
          if (!latest || new Date(ts) > new Date(latest)) return ts;
          return latest;
        }, null);

        return {
          ...student,
          totalCourses,
          completedCourses,
          activeCourses,
          mandatoryCount,
          optionalCount,
          avgProgress,
          avgPostTest,
          postTestAttempted: postTestRows.length,
          postTestPassed,
          pendingOverallCount,
          avgQuizScore,
          quizGradedCount: quizRows.length,
          overallStatus,
          lastUpdated
        };
      })
      .sort((a, b) => {
        const timeA = a.lastUpdated ? new Date(a.lastUpdated).getTime() : 0;
        const timeB = b.lastUpdated ? new Date(b.lastUpdated).getTime() : 0;
        if (timeB !== timeA) return timeB - timeA;
        return (a.student_name || a.student_npk).localeCompare(b.student_name || b.student_npk);
      });
  }, [filteredCourseRows]);

  const visibleStudents = useMemo(() => {
    if (status === 'all') return groupedAllStudents;
    return groupedAllStudents.filter((s) => s.overallStatus === status);
  }, [groupedAllStudents, status]);

  const visibleCourseRows = useMemo(
    () => visibleStudents.flatMap((s) => s.courses),
    [visibleStudents]
  );

  // Lookup student lengkap untuk modal detail (live-reactive saat nilai diubah/dihapus)
  const viewingStudent = useMemo(() => {
    if (!viewingStudentNpk) return null;
    const allForStudent = rows.filter((r) => String(r.student_npk) === String(viewingStudentNpk));
    if (!allForStudent.length) return null;
    const first = allForStudent[0];
    const totalCourses = allForStudent.length;
    const completedCourses = allForStudent.filter((c) => c.enrollment_status === 'completed').length;
    const avgProgress = totalCourses
      ? Math.round(allForStudent.reduce((sum, c) => sum + Number(c.progress || 0), 0) / totalCourses)
      : 0;
    const postTestRows = allForStudent.filter((c) => c.quiz_score !== null && c.quiz_score !== undefined);
    const avgPostTest = postTestRows.length
      ? Math.round(
          (postTestRows.reduce((sum, c) => sum + Number(c.quiz_score || 0), 0) / postTestRows.length) * 10
        ) / 10
      : null;
    const postTestPassed = allForStudent.filter((c) => c.pass_status === 'passed').length;
    const quizRows = allForStudent.filter((c) => c.score !== null && c.score !== undefined);
    const avgQuizScore = quizRows.length
      ? Math.round(
          (quizRows.reduce((sum, c) => sum + Number(c.score || 0), 0) / quizRows.length) * 10
        ) / 10
      : null;
    return {
      student_npk: first.student_npk,
      student_name: first.student_name || first.student_npk,
      student_avatar: first.student_avatar || null,
      department: first.department || '',
      position: first.position || '',
      courses: allForStudent,
      totalCourses,
      completedCourses,
      activeCourses: totalCourses - completedCourses,
      avgProgress,
      avgPostTest,
      postTestAttempted: postTestRows.length,
      postTestPassed,
      avgQuizScore,
      quizGradedCount: quizRows.length,
      overallStatus: totalCourses > 0 && completedCourses === totalCourses ? 'completed' : 'active'
    };
  }, [rows, viewingStudentNpk]);

  const hasActiveFilters =
    search.trim() !== '' ||
    status !== 'all' ||
    categoryFilter !== 'all' ||
    courseFilter !== 'all' ||
    teacherFilter !== 'all' ||
    passFilter !== 'all' ||
    departmentFilter !== 'all' ||
    positionFilter !== 'all';

  function resetAllFilters() {
    setSearch('');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        ['status', 'category', 'course', 'teacher', 'pass', 'department', 'position'].forEach((k) => next.delete(k));
        return next;
      },
      { replace: true }
    );
  }

  function openStudentDetail(studentNpk) {
    setModalCourseSearch('');
    setModalCourseStatus('all');
    setModalCourseCategory('all');
    setViewingStudentNpk(studentNpk);
  }

  const page = usePagination(visibleStudents);

  const summary = useMemo(() => {
    const uniqueStudents = new Set(rows.map((r) => r.student_npk).filter(Boolean)).size;
    const avgProgress = rows.length
      ? Math.round(rows.reduce((sum, r) => sum + Number(r.progress || 0), 0) / rows.length)
      : 0;
    const quizRows = rows.filter((r) => r.quiz_score != null);
    const avgQuiz = quizRows.length
      ? Math.round(
          (quizRows.reduce((sum, r) => sum + Number(r.quiz_score || 0), 0) / quizRows.length) * 10
        ) / 10
      : null;
    const completed = rows.filter((r) => r.enrollment_status === 'completed').length;
    const activeStudents = groupedAllStudents.filter((s) => s.overallStatus === 'active').length;
    const completedStudents = groupedAllStudents.filter((s) => s.overallStatus === 'completed').length;
    return {
      totalStudents: uniqueStudents,
      totalEnrollments: rows.length,
      avgProgress,
      avgQuiz,
      completed,
      allStudentsCount: groupedAllStudents.length,
      activeStudents,
      completedStudents
    };
  }, [rows, groupedAllStudents]);

  async function saveGrade(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(
        `/grades/${encodeURIComponent(editing.student_npk)}/${encodeURIComponent(editing.course_code)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ score: Number(editing.score), feedback: editing.feedback || '' })
        }
      );
      setEditing(null);
      setNotice('Nilai berhasil diperbarui.');
      showAlert.success('Nilai Diperbarui', 'Nilai peserta telah berhasil diperbarui.');
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Memperbarui Nilai', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteGrade(row) {
    const confirmed = await showAlert.confirm({
      title: 'Hapus Nilai?',
      text: `Nilai ${row.student_npk} untuk ${row.course_title || row.course_code} akan dihapus. Progres course tetap disimpan.`,
      confirmText: 'Ya, Hapus Nilai',
      cancelText: 'Batal',
      danger: true
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(
        `/grades/${encodeURIComponent(row.student_npk)}/${encodeURIComponent(row.course_code)}`,
        { method: 'DELETE' }
      );
      setNotice('Nilai dihapus; data progres tetap tersimpan.');
      showAlert.success('Nilai Dihapus', 'Nilai peserta dihapus; data progres pembelajaran tetap tersimpan.');
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menghapus Nilai', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendNotification(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    const form = new FormData(event.currentTarget);
    try {
      const result = await api(
        `/grades/${encodeURIComponent(notifying.student_npk)}/${encodeURIComponent(notifying.course_code)}/notify`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: form.get('title'),
            message: form.get('message'),
            sendEmail
          })
        }
      );
      const targetNpk = notifying.student_npk;
      setNotifying(null);
      setSendEmail(false);
      const msg = `Notifikasi terkirim ke ${targetNpk}.${result.emailQueued ? ' Email masuk antrean.' : ''}`;
      setNotice(msg);
      showAlert.success('Notifikasi Terkirim', msg);
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Mengirim Notifikasi', e.message);
    } finally {
      setBusy(false);
    }
  }

  const tableColumns = [
    { key: 'student', label: 'Student' },
    { key: 'department', label: 'Departemen & Jabatan' },
    { key: 'courses', label: 'Course Diikuti', className: 'text-center whitespace-nowrap' },
    { key: 'post_test', label: 'Rata-rata Post Test', className: 'text-center whitespace-nowrap' },
    { key: 'quiz_score', label: 'Rata-rata Nilai Quiz', className: 'text-center whitespace-nowrap' },
    { key: 'progress', label: 'Rata-rata Progres', className: 'whitespace-nowrap' },
    { key: 'actions', label: 'Aksi', className: 'text-right whitespace-nowrap' }
  ];

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Penilaian & Progres"
        title="Kelola Nilai"
        description="Rekap nilai evaluasi & progres belajar per student."
        actions={
          <Button
            type="button"
            variant="primary"
            icon={<Download className="size-4" />}
            disabled={!visibleCourseRows.length}
            onClick={() => exportGrades(visibleCourseRows)}
          >
            Ekspor Excel
          </Button>
        }
      />

      {/* Ringkasan Statistik */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Total Student"
          to="/grades#grades-list"
          value={summary.totalStudents}
          icon={<Users className="size-5" />}
          tone="secondary"
          subtext={`${summary.totalEnrollments} total enrollment course`}
          loading={loading}
        />
        <StatCard
          label="Rata-rata Progres"
          to="/grades#grades-list"
          value={`${summary.avgProgress}%`}
          icon={<TrendingUp className="size-5" />}
          tone="info"
          subtext="Penyelesaian materi course"
          loading={loading}
        />
        <StatCard
          label="Rata-rata Nilai Quiz"
          to="/grades#grades-list"
          value={summary.avgQuiz == null ? '—' : summary.avgQuiz.toLocaleString('id-ID')}
          icon={<Award className="size-5" />}
          tone="tertiary"
          subtext="Dari percobaan quiz student"
          loading={loading}
        />
        <StatCard
          label="Status Selesai"
          to="/grades?status=completed#grades-list"
          value={summary.completed}
          icon={<CheckCircle2 className="size-5" />}
          tone="primary"
          subtext="Peserta menyelesaikan course"
          loading={loading}
        />
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          {notice}
        </div>
      )}

      <Card
        id="grades-list"
        className="scroll-mt-20"
        title="Daftar Nilai & Progres Student"
        noPadding
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canEditGrades && courseOptions.length > 0 && (
              <Button
                type="button"
                size="xs"
                variant="primary"
                icon={<Send className="size-3.5" />}
                onClick={openReleaseModal}
              >
                Publikasikan Nilai
              </Button>
            )}
            <span className="inline-flex items-center rounded-full border border-outline/40 bg-surface-low px-3 py-1 text-xs font-semibold tabular-nums text-secondary dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
              {visibleStudents.length} dari {summary.totalStudents} student
            </span>
          </div>
        }
        footer={
          <div className="px-2">
            <Pagination
              {...page}
              onPageChange={page.setPage}
              onPageSizeChange={page.setPageSize}
            />
          </div>
        }
      >
        <div className="space-y-4 p-4 sm:p-6">
          {/* Quick Status Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline/30 pb-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'all', label: 'Semua Student', count: summary.allStudentsCount },
                { id: 'active', label: 'Sedang Berjalan', count: summary.activeStudents },
                { id: 'completed', label: 'Selesai Semua', count: summary.completedStudents }
              ].map((tab) => {
                const active = status === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => setStatus(tab.id)}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-primary text-white shadow-sm'
                        : 'border border-outline/40 bg-transparent text-on-surface hover:border-outline dark:border-slate-700 dark:text-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-transparent text-muted dark:text-slate-400'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={resetAllFilters}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-outline/60 bg-surface-lowest px-2.5 py-1.5 text-xs font-semibold text-muted transition hover:border-red-400 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900"
              >
                <RotateCcw className="size-3.5" />
                Reset Filter
              </button>
            )}
          </div>

          <ListFilterBar
            search={search}
            onSearch={setSearch}
            placeholder="Cari NPK, nama student, departemen, atau course..."
            filter={courseFilter}
            onFilter={setCourseFilter}
            label="Filter Course"
            options={[
              { value: 'all', label: 'Semua Course' },
              ...courseOptions.map((c) => ({
                value: c.code,
                label: `${c.title} (${c.code})`
              }))
            ]}
          />

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-5">
            <label className="block text-xs font-semibold text-on-surface-variant">
              Teacher Pengampu
              <SearchableSelect
                value={teacherFilter}
                onChange={(e) => setTeacherFilter(e.target.value)}
                title="Filter Teacher"
                placeholder="Semua Teacher"
                options={[
                  { value: 'all', label: 'Semua Teacher' },
                  ...teacherOptions.map((t) => ({ value: t.npk, label: t.label }))
                ]}
                className={FIELD_CLASS}
              />
            </label>

            <label className="block text-xs font-semibold text-on-surface-variant">
              Departemen / Divisi
              <SearchableSelect
                value={departmentFilter}
                onChange={(e) => {
                  setDepartmentFilter(e.target.value);
                  setPositionFilter('all');
                }}
                title="Filter Departemen / Divisi"
                placeholder="Semua Departemen / Divisi"
                clearable={false}
                className="mt-1 h-10 w-full cursor-pointer rounded-xl border border-outline bg-white px-3 text-xs font-medium text-on-surface outline-none transition focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                options={[
                  { value: 'all', label: 'Semua Departemen / Divisi' },
                  ...departmentOptions.map((dept) => ({ value: dept, label: dept })),
                  { value: '__empty__', label: 'Belum Ada Departemen' }
                ]}
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant">
              Jabatan / Posisi
              <SearchableSelect
                value={positionFilter}
                onChange={(e) => setPositionFilter(e.target.value)}
                title="Filter Jabatan / Posisi"
                placeholder="Semua Jabatan"
                clearable={false}
                className="mt-1 h-10 w-full cursor-pointer rounded-xl border border-outline bg-white px-3 text-xs font-medium text-on-surface outline-none transition focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                options={[
                  { value: 'all', label: 'Semua Jabatan' },
                  ...positionOptions.map((pos) => ({ value: pos, label: pos })),
                  { value: '__empty__', label: 'Belum Ada Jabatan' }
                ]}
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant">
              Kategori Course
              <SearchableSelect
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                title="Filter Kategori Course"
                placeholder="Semua Kategori"
                clearable={false}
                className="mt-1 h-10 w-full cursor-pointer rounded-xl border border-outline bg-white px-3 text-xs font-medium text-on-surface outline-none transition focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                options={[
                  { value: 'all', label: 'Semua Kategori' },
                  { value: 'Wajib', label: 'Mandatory (Wajib)' },
                  { value: 'Pilihan', label: 'Opsional (Catalog)' }
                ]}
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant">
              Status Post Test
              <SearchableSelect
                value={passFilter}
                onChange={(e) => setPassFilter(e.target.value)}
                title="Filter Status Post Test"
                placeholder="Semua Hasil Post Test"
                clearable={false}
                className="mt-1 h-10 w-full cursor-pointer rounded-xl border border-outline bg-white px-3 text-xs font-medium text-on-surface outline-none transition focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                options={[
                  { value: 'all', label: 'Semua Hasil Post Test' },
                  { value: 'passed', label: 'Lulus Post Test' },
                  { value: 'failed', label: 'Belum Lulus' },
                  { value: 'not_taken', label: 'Belum Mengerjakan' }
                ]}
              />
            </label>
          </div>

        </div>

        <DataTable
          columns={tableColumns}
          loading={loading}
          empty={!visibleStudents.length}
          emptyMessage={
            rows.length
              ? 'Tidak ada data student yang cocok dengan kriteria filter.'
              : 'Belum ada data progres tersinkron. Pastikan sinkronisasi Student aktif.'
          }
          ariaLabel="Tabel nilai per student"
        >
          {page.pagedItems.map((student) => (
            <tr
              key={student.student_npk}
              onClick={(e) => {
                if (e.target.closest('input, button, a, select')) return;
                openStudentDetail(student.student_npk);
              }}
              className="group cursor-pointer transition hover:bg-surface-low/50 dark:hover:bg-slate-800/50"
              title="Klik untuk melihat rincian daftar nilai seluruh course student ini"
            >
              <td className="px-4 py-3.5 align-middle">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    name={student.student_name || student.student_npk}
                    avatarPath={student.student_avatar}
                    fallbackClass="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-on-surface group-hover:text-primary transition">
                      {student.student_name || student.student_npk}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-muted">{student.student_npk}</p>
                  </div>
                </div>
              </td>
              <td className="max-w-[180px] px-3 py-3.5 align-middle">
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
              <td className="px-3 py-3.5 align-middle text-center whitespace-nowrap">
                <div className="inline-flex flex-col items-center gap-1">
                  <span className="text-xs font-bold text-on-surface tabular-nums">
                    {student.completedCourses} / {student.totalCourses} Selesai
                  </span>
                  <span className="text-[10px] text-muted">
                    {student.mandatoryCount} Wajib · {student.optionalCount} Opsional
                  </span>
                </div>
              </td>
              <td className="px-3 py-3.5 align-middle text-center whitespace-nowrap">
                {student.avgPostTest == null ? (
                  <span className="text-xs text-muted">—</span>
                ) : (
                  <div className="inline-flex flex-col items-center">
                    <span className="font-bold text-primary tabular-nums">
                      {student.avgPostTest.toLocaleString('id-ID')}
                    </span>
                    <span className="text-[10px] text-muted">
                      Lulus {student.postTestPassed}/{student.postTestAttempted}
                    </span>
                  </div>
                )}
              </td>
              <td className="px-3 py-3.5 align-middle text-center whitespace-nowrap">
                {student.avgQuizScore == null ? (
                  <span className="text-xs text-muted">—</span>
                ) : (
                  <div className="inline-flex flex-col items-center">
                    <span className="font-bold text-on-surface tabular-nums">
                      {student.avgQuizScore.toLocaleString('id-ID')}
                    </span>
                    <span className="text-[10px] text-muted">
                      {student.quizGradedCount} course dinilai
                    </span>
                  </div>
                )}
              </td>
              <td className="px-3 py-3.5 align-middle whitespace-nowrap">
                <div className="flex items-center gap-2">
                  <div className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-container dark:bg-slate-700">
                    <div
                      className={`h-full rounded-full ${student.avgProgress >= 100 ? 'bg-emerald-500' : 'bg-secondary dark:bg-sky-400'}`}
                      style={{ width: `${Math.min(100, Math.max(0, student.avgProgress))}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-on-surface">
                    {student.avgProgress}%
                  </span>
                </div>
              </td>
              <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                <div className="inline-flex items-center justify-end gap-2">
                  <div className="relative inline-flex">
                    <Button
                      type="button"
                      size="xs"
                      variant="secondary"
                      icon={<ClipboardCheck className="size-3.5" />}
                      onClick={() => setOverallGradingStudent(student)}
                    >
                      Nilai Keseluruhan
                    </Button>
                    {student.pendingOverallCount > 0 && (
                      <span
                        title={`${student.pendingOverallCount} ujian belum dikoreksi / menunggu publikasi`}
                        aria-label={`${student.pendingOverallCount} ujian belum dinilai`}
                        className="pointer-events-none absolute -right-1.5 -top-1.5 z-10 grid size-5 place-items-center rounded-full bg-red-600 text-[10px] font-extrabold leading-none text-white ring-2 ring-white shadow-sm dark:ring-slate-900 tabular-nums"
                      >
                        {student.pendingOverallCount > 99 ? '99+' : student.pendingOverallCount}
                      </span>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    icon={<Eye className="size-3.5" />}
                    onClick={() => openStudentDetail(student.student_npk)}
                  >
                    Detail ({student.totalCourses})
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    title="Ekspor Excel nilai student ini"
                    aria-label={`Ekspor nilai ${student.student_name}`}
                    icon={<Download className="size-3.5" />}
                    onClick={() => exportGrades(student.courses)}
                  />
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
      </Card>

      {/* Modal Edit Nilai */}
      <Modal
        isOpen={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Edit Nilai Quiz"
        subtitle={
          editing ? `${editing.student_name || editing.student_npk} (${editing.student_npk}) · ${editing.course_title || editing.course_code}` : ''
        }
        maxWidth="xl"
      >
        {editing && (
          <form onSubmit={saveGrade} className="space-y-4">
            <label className="block text-xs font-bold text-on-surface-variant">
              Nilai (0–100) *
              <input
                autoFocus
                required
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={editing.score}
                onChange={(event) => setEditing({ ...editing, score: event.target.value })}
                className={FIELD_CLASS}
              />
            </label>

            <label className="block text-xs font-bold text-on-surface-variant">
              Umpan Balik
              <textarea
                maxLength="1000"
                value={editing.feedback}
                onChange={(event) => setEditing({ ...editing, feedback: event.target.value })}
                rows="3"
                className="mt-1.5 w-full rounded-md border border-outline bg-surface-lowest p-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>

            <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                Batal
              </Button>
              <Button type="submit" variant="primary" disabled={busy} loading={busy}>
                Simpan Nilai
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Kirim Pesan */}
      <Modal
        isOpen={Boolean(notifying)}
        onClose={() => setNotifying(null)}
        title="Kirim Pesan ke Student"
        subtitle={
          notifying
            ? `Penerima: ${notifying.student_name || notifying.student_npk} (${notifying.student_npk}) · ${notifying.course_title || notifying.course_code}`
            : ''
        }
        maxWidth="xl"
      >
        {notifying && (
          <form onSubmit={sendNotification} className="space-y-4">
            <label className="block text-xs font-bold text-on-surface-variant">
              Judul *
              <input
                name="title"
                required
                minLength="3"
                maxLength="180"
                defaultValue={
                  notifying.score == null
                    ? `Pengingat course ${notifying.course_title || notifying.course_code}`
                    : `Nilai course ${notifying.course_title || notifying.course_code}`
                }
                className={FIELD_CLASS}
              />
            </label>

            <label className="block text-xs font-bold text-on-surface-variant">
              Pesan *
              <textarea
                name="message"
                required
                maxLength="2000"
                rows="4"
                defaultValue={
                  notifying.score == null
                    ? `Mohon selesaikan tugas pada course ${notifying.course_title || notifying.course_code}.`
                    : `Nilai Anda untuk course ${notifying.course_title || notifying.course_code} adalah ${notifying.score}. ${notifying.grade_feedback || ''}`
                }
                className="mt-1.5 w-full rounded-md border border-outline bg-surface-lowest p-3 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-outline/50 bg-surface-low/50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40">
              <input
                type="checkbox"
                checked={sendEmail}
                onChange={(event) => setSendEmail(event.target.checked)}
                className="mt-0.5 size-4 rounded accent-primary"
              />
              <span>
                <strong className="text-on-surface">Kirim juga melalui email</strong>
                <span className="mt-0.5 block text-muted">
                  Email masuk antrean jika SMTP aktif dan Student memiliki alamat email.
                </span>
              </span>
            </label>

            <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-slate-800">
              <Button type="button" variant="outline" onClick={() => setNotifying(null)}>
                Batal
              </Button>
              <Button type="submit" variant="primary" disabled={busy} loading={busy}>
                Kirim Pesan
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Detail Nilai & Daftar Course per Student */}
      <Modal
        isOpen={Boolean(viewingStudent)}
        onClose={() => setViewingStudentNpk(null)}
        title="Detail Nilai & Progres Student"
        subtitle={
          viewingStudent
            ? `${viewingStudent.student_name || viewingStudent.student_npk} (${viewingStudent.student_npk})`
            : ''
        }
        maxWidth="5xl"
      >
        {viewingStudent && (() => {
          const modalFilteredCourses = viewingStudent.courses.filter((c) => {
            const stMatch = modalCourseStatus === 'all' || c.enrollment_status === modalCourseStatus;
            const catMatch =
              modalCourseCategory === 'all' ||
              (modalCourseCategory === 'Pilihan' ? c.category === 'Pilihan' : (c.category || 'Wajib') !== 'Pilihan');
            const q = modalCourseSearch.trim().toLowerCase();
            const qMatch =
              !q ||
              `${c.course_code || ''} ${c.course_title || ''} ${c.grade_feedback || ''}`
                .toLowerCase()
                .includes(q);
            return stMatch && catMatch && qMatch;
          });

          return (
            <div className="space-y-5">
              {/* Header Profil Student */}
              <div className="flex flex-col gap-3 rounded-2xl border border-outline/60 bg-surface-low/50 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-5 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex min-w-0 items-center gap-4">
                  <UserAvatar
                    name={viewingStudent.student_name || viewingStudent.student_npk}
                    avatarPath={viewingStudent.student_avatar}
                    sizeClass="size-14"
                    roundedClass="rounded-xl"
                    textClass="text-lg font-bold"
                    fallbackClass="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-base font-bold text-on-surface sm:text-lg">
                        {viewingStudent.student_name || viewingStudent.student_npk}
                      </h3>
                      <StatusBadge
                        status={viewingStudent.overallStatus}
                        label={viewingStudent.overallStatus === 'completed' ? 'Selesai Semua' : 'Sedang Berjalan'}
                        dot
                      />
                    </div>
                    <p className="mt-1 font-mono text-xs text-muted">
                      NPK: {viewingStudent.student_npk}
                      {viewingStudent.department ? ` · ${viewingStudent.department}` : ''}
                      {viewingStudent.position ? ` (${viewingStudent.position})` : ''}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  icon={<Download className="size-3.5" />}
                  onClick={() => exportGrades(viewingStudent.courses)}
                  className="shrink-0"
                >
                  Ekspor Excel Student
                </Button>
              </div>

              {/* 4 Kartu Metrik Ringkas */}
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                <div className="rounded-xl border border-outline/50 bg-surface-lowest p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900">
                  <span className="block text-[11px] font-semibold text-muted sm:text-xs">Course Diikuti</span>
                  <span className="mt-1 block text-xl font-bold text-on-surface tabular-nums sm:text-2xl">
                    {viewingStudent.completedCourses} / {viewingStudent.totalCourses}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-muted">
                    {viewingStudent.activeCourses} berjalan
                  </span>
                </div>
                <div className="rounded-xl border border-outline/50 bg-surface-lowest p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900">
                  <span className="block text-[11px] font-semibold text-muted sm:text-xs">Rata-rata Post Test</span>
                  <span className="mt-1 block text-xl font-bold text-primary tabular-nums sm:text-2xl">
                    {viewingStudent.avgPostTest != null
                      ? viewingStudent.avgPostTest.toLocaleString('id-ID')
                      : '—'}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-muted">
                    Lulus {viewingStudent.postTestPassed}/{viewingStudent.postTestAttempted}
                  </span>
                </div>
                <div className="rounded-xl border border-outline/50 bg-surface-lowest p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900">
                  <span className="block text-[11px] font-semibold text-muted sm:text-xs">Rata-rata Quiz</span>
                  <span className="mt-1 block text-xl font-bold text-on-surface tabular-nums sm:text-2xl">
                    {viewingStudent.avgQuizScore != null
                      ? viewingStudent.avgQuizScore.toLocaleString('id-ID')
                      : '—'}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-muted">
                    {viewingStudent.quizGradedCount} dinilai
                  </span>
                </div>
                <div className="rounded-xl border border-outline/50 bg-surface-lowest p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between text-[11px] font-semibold sm:text-xs">
                    <span className="text-muted">Progres</span>
                    <span className="text-sm font-bold text-on-surface tabular-nums sm:text-base">
                      {viewingStudent.avgProgress}%
                    </span>
                  </div>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-low dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${viewingStudent.avgProgress >= 100 ? 'bg-emerald-500' : 'bg-primary'}`}
                      style={{ width: `${viewingStudent.avgProgress}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Filter & Pencarian Daftar Course Student */}
              <div className="grid gap-3 sm:grid-cols-[1fr_180px_180px]">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <input
                    type="text"
                    value={modalCourseSearch}
                    onChange={(e) => setModalCourseSearch(e.target.value)}
                    placeholder="Cari kode atau nama course student ini..."
                    className="h-10 w-full rounded-xl border border-outline bg-surface-lowest pl-9 pr-3 text-xs text-on-surface outline-none transition focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <SearchableSelect
                  value={modalCourseStatus}
                  onChange={(e) => setModalCourseStatus(e.target.value)}
                  title="Filter Status Course"
                  placeholder="Semua Status"
                  clearable={false}
                  className="h-10 w-full rounded-xl border border-outline bg-white px-3 text-xs font-medium text-on-surface dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  options={[
                    { value: 'all', label: 'Semua Status' },
                    { value: 'active', label: 'Belum Selesai' },
                    { value: 'completed', label: 'Selesai' }
                  ]}
                />
                <SearchableSelect
                  value={modalCourseCategory}
                  onChange={(e) => setModalCourseCategory(e.target.value)}
                  title="Filter Kategori Course"
                  placeholder="Semua Kategori"
                  clearable={false}
                  className="h-10 w-full rounded-xl border border-outline bg-white px-3 text-xs font-medium text-on-surface dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  options={[
                    { value: 'all', label: 'Semua Kategori' },
                    { value: 'Wajib', label: 'Mandatory (Wajib)' },
                    { value: 'Pilihan', label: 'Opsional (Catalog)' }
                  ]}
                />
              </div>

              {/* Tabel Rincian Nilai Per Course */}
              <div className="overflow-x-auto rounded-xl border border-outline/60 dark:border-slate-800">
                <table className="w-full min-w-[1040px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-outline/60 bg-slate-900 text-[11px] font-bold uppercase tracking-wider text-slate-100 dark:bg-slate-950">
                      <th className="px-3.5 py-3">Kode</th>
                      <th className="px-3.5 py-3">Nama Course</th>
                      <th className="px-3 py-3 text-center">Kategori</th>
                      <th className="px-3 py-3">Waktu Dibuka</th>
                      <th className="px-3 py-3 text-center">Post Test</th>
                      <th className="px-3 py-3 text-center">Nilai Quiz</th>
                      <th className="px-3 py-3">Progres</th>
                      <th className="px-3 py-3 text-center">Pengiriman</th>
                      <th className="px-3 py-3 text-center">Status</th>
                      <th className="px-3.5 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline/40 bg-surface-lowest dark:divide-slate-800 dark:bg-slate-900">
                    {modalFilteredCourses.map((courseRow) => {
                      const pVal = Math.min(100, Math.max(0, Number(courseRow.progress ?? 0)));
                      const kkm = Number(courseRow.passing_score ?? 75);
                      const isCompleted = courseRow.enrollment_status === 'completed' || pVal >= 100;
                      const openedLabel = formatDateTimeId(courseRow.course_opened_at);
                      const completedLabel = formatDateTimeId(courseRow.completed_at);
                      const totalAttempts = Number(courseRow.total_attempts || 0);
                      const autoSubmitCount = Number(courseRow.auto_submit_count || 0);
                      const maxViolCount = Number(courseRow.max_violation_count || 0);
                      const totalCorrectAns = Number(courseRow.total_correct_answers || 0);
                      const totalAttemptQs = Number(courseRow.total_attempt_questions || 0);
                      const effectiveQuizVal = courseRow.score ?? courseRow.avg_released_score ?? null;
                      return (
                        <tr key={`${courseRow.student_npk}-${courseRow.course_code}`} className="transition hover:bg-surface-low/50 dark:hover:bg-slate-800/40">
                          <td className="px-3.5 py-3 font-mono font-semibold text-muted whitespace-nowrap">
                            {courseRow.course_code}
                          </td>
                          <td className="max-w-[230px] px-3.5 py-3">
                            <button
                              type="button"
                              data-dls-action-ignore="true"
                              onClick={() => openCourseMaterialDetail(courseRow)}
                              className="cursor-pointer text-left font-semibold leading-snug text-on-surface transition hover:text-primary"
                            >
                              {courseRow.course_title || courseRow.course_code}
                            </button>
                            <span className="mt-0.5 block text-[10.5px] font-medium text-primary/80">
                              Klik untuk detail
                            </span>
                            {courseRow.grade_feedback && (
                              <p className="mt-0.5 line-clamp-1 text-[11px] text-muted" title={courseRow.grade_feedback}>
                                Catatan: {courseRow.grade_feedback}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            <StatusBadge
                              status={courseRow.category || 'Wajib'}
                              label={courseRow.category === 'Pilihan' ? 'Opsional' : 'Mandatory'}
                            />
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {openedLabel ? (
                              <div className="space-y-0.5">
                                <span className="block font-medium text-on-surface tabular-nums">
                                  {openedLabel}
                                </span>
                                {completedLabel && (
                                  <span className="block text-[10.5px] text-emerald-600 dark:text-emerald-400">
                                    Selesai: {completedLabel}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-muted">Belum dibuka</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            {courseRow.quiz_score == null ? (
                              totalAttempts > 0 ? (
                                <button
                                  type="button"
                                  data-dls-action-ignore="true"
                                  onClick={() => setAnswerModalCourse(courseRow)}
                                  className="inline-flex cursor-pointer flex-col items-center text-[11px] font-semibold text-amber-700 hover:underline dark:text-amber-300"
                                >
                                  <span>Menunggu Rilis</span>
                                  {courseRow.avg_raw_score != null && (
                                    <span className="text-[10px] font-normal text-muted">
                                      Sementara: {Number(courseRow.avg_raw_score).toLocaleString('id-ID')}
                                    </span>
                                  )}
                                </button>
                              ) : (
                                <span className="text-muted">Belum</span>
                              )
                            ) : (
                              <button
                                type="button"
                                data-dls-action-ignore="true"
                                onClick={() => setAnswerModalCourse(courseRow)}
                                title="Klik untuk melihat rincian jawaban & pelanggaran"
                                className="inline-flex cursor-pointer flex-col items-center hover:opacity-80"
                              >
                                <span className={`font-bold tabular-nums ${courseRow.pass_status === 'passed' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                                  {Number(courseRow.quiz_score).toLocaleString('id-ID')}
                                </span>
                                <span className="text-[10px] text-muted">KKM {kkm}</span>
                                {totalAttemptQs > 0 && (
                                  <span className="text-[10px] text-muted">
                                    {totalCorrectAns}/{totalAttemptQs} benar
                                  </span>
                                )}
                              </button>
                            )}
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            {effectiveQuizVal != null ? (
                              <span className="font-bold text-on-surface tabular-nums">
                                {Number(effectiveQuizVal).toLocaleString('id-ID')}
                              </span>
                            ) : totalAttempts > 0 && courseRow.avg_raw_score != null ? (
                              <div className="inline-flex flex-col items-center">
                                <span className="font-semibold text-amber-700 tabular-nums dark:text-amber-300">
                                  {Number(courseRow.avg_raw_score).toLocaleString('id-ID')}
                                </span>
                                <span className="text-[10px] text-muted">Belum rilis</span>
                              </div>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-14 overflow-hidden rounded-full bg-surface-container dark:bg-slate-700">
                                <div
                                  className={`h-full rounded-full ${pVal >= 100 ? 'bg-emerald-500' : 'bg-primary'}`}
                                  style={{ width: `${pVal}%` }}
                                />
                              </div>
                              <span className="font-semibold tabular-nums text-on-surface">{pVal}%</span>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            {totalAttempts === 0 ? (
                              <span className="text-muted">—</span>
                            ) : autoSubmitCount > 0 ? (
                              <button
                                type="button"
                                data-dls-action-ignore="true"
                                onClick={() => setAnswerModalCourse(courseRow)}
                                title="Klik untuk melihat log pelanggaran & jawaban student"
                                className="inline-flex cursor-pointer flex-col items-center gap-0.5 hover:opacity-85"
                              >
                                <StatusBadge
                                  status="rejected"
                                  label={`Auto-Submit${autoSubmitCount > 1 ? ` (${autoSubmitCount}×)` : ''}`}
                                  dot
                                />
                                <span className="text-[10px] font-medium text-red-600 dark:text-red-400">
                                  Pelanggaran {maxViolCount}×
                                </span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                data-dls-action-ignore="true"
                                onClick={() => setAnswerModalCourse(courseRow)}
                                className="inline-flex cursor-pointer flex-col items-center hover:opacity-85"
                              >
                                <StatusBadge status="completed" label="Submit Normal" dot />
                              </button>
                            )}
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            <StatusBadge
                              status={isCompleted ? 'completed' : 'pending_review'}
                              label={isCompleted ? 'Selesai' : 'Belum Selesai'}
                              dot
                            />
                          </td>
                          <td className="px-3.5 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                title="Lihat detail waktu buka & selesai materi"
                                icon={<BookOpen className="size-3.5" />}
                                onClick={() => openCourseMaterialDetail(courseRow)}
                              />
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                title="Lihat & nilai jawaban ujian / quiz student"
                                icon={<ClipboardList className="size-3.5" />}
                                onClick={() => setAnswerModalCourse(courseRow)}
                              />
                              {canEditGrades && (
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="outline"
                                  disabled={busy}
                                  title="Edit nilai quiz"
                                  icon={<Pencil className="size-3.5" />}
                                  onClick={() =>
                                    setEditing({
                                      ...courseRow,
                                      score: courseRow.score ?? '',
                                      feedback: courseRow.grade_feedback || ''
                                    })
                                  }
                                />
                              )}
                              {canSendNotification && (
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="outline"
                                  disabled={busy}
                                  title="Kirim pesan ke student"
                                  icon={<Mail className="size-3.5" />}
                                  onClick={() => {
                                    setNotifying(courseRow);
                                    setSendEmail(false);
                                  }}
                                />
                              )}
                              {isAdmin && (
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="danger"
                                  disabled={busy}
                                  title="Hapus nilai"
                                  icon={<Trash2 className="size-3.5" />}
                                  onClick={() => deleteGrade(courseRow)}
                                />
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {!modalFilteredCourses.length && (
                      <tr>
                        <td colSpan={9} className="px-4 py-8 text-center text-muted">
                          Tidak ada course yang cocok dengan filter pencarian.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between border-t border-outline/40 pt-4 dark:border-slate-800">
                <span className="text-xs text-muted">
                  Menampilkan {modalFilteredCourses.length} dari {viewingStudent.totalCourses} course
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setViewingStudentNpk(null)}
                >
                  Tutup
                </Button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal Detail Materi & Waktu Pengerjaan per Course */}
      <Modal
        isOpen={Boolean(materialDetailCourse)}
        onClose={() => {
          setMaterialDetailCourse(null);
          setMaterialDetailData(null);
          setMaterialDetailError('');
        }}
        title="Detail Materi & Waktu Pengerjaan Course"
        subtitle={
          materialDetailCourse
            ? `${materialDetailCourse.student_name || materialDetailCourse.student_npk} (${materialDetailCourse.student_npk}) · ${materialDetailCourse.course_title || materialDetailCourse.course_code} (${materialDetailCourse.course_code})`
            : ''
        }
        maxWidth="4xl"
      >
        {materialDetailLoading ? (
          <div className="grid min-h-48 place-items-center text-sm text-muted">
            Memuat rincian waktu buka dan penyelesaian materi...
          </div>
        ) : materialDetailError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {materialDetailError}
          </div>
        ) : materialDetailData ? (() => {
          const enroll = materialDetailData.enrollment || {};
          const mats = materialDetailData.materials || [];
          const sum = materialDetailData.summary || {};
          const pVal = Math.min(100, Math.max(0, Number(enroll.progress ?? materialDetailCourse?.progress ?? 0)));
          const isCompleted = enroll.enrollment_status === 'completed' || pVal >= 100;
          const courseOpenedLabel = formatDateTimeId(enroll.course_opened_at || materialDetailCourse?.course_opened_at);
          const courseCompletedLabel = formatDateTimeId(enroll.completed_at || materialDetailCourse?.completed_at);

          return (
            <div className="space-y-5">
              {/* Ringkasan Course */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-outline/50 bg-surface-low/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">Status &amp; Progres</span>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="text-lg font-bold tabular-nums text-on-surface">{pVal}%</span>
                    <StatusBadge
                      status={isCompleted ? 'completed' : 'pending_review'}
                      label={isCompleted ? 'Selesai' : 'Belum Selesai'}
                      dot
                    />
                  </div>
                </div>
                <div className="rounded-xl border border-outline/50 bg-surface-low/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">Course Dibuka</span>
                  <span className="mt-1.5 block text-xs font-bold text-on-surface">
                    {courseOpenedLabel || 'Belum dibuka'}
                  </span>
                  {courseCompletedLabel && (
                    <span className="mt-0.5 block text-[11px] text-emerald-600 dark:text-emerald-400">
                      Selesai: {courseCompletedLabel}
                    </span>
                  )}
                </div>
                <div className="rounded-xl border border-outline/50 bg-surface-low/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">Materi Selesai</span>
                  <span className="mt-1.5 block text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {sum.completedMaterials ?? 0} / {sum.totalMaterials ?? mats.length}
                  </span>
                </div>
                <div className="rounded-xl border border-outline/50 bg-surface-low/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">Sedang / Belum Dibuka</span>
                  <span className="mt-1.5 block text-xs font-semibold text-on-surface">
                    {sum.inProgressMaterials ?? 0} sedang dibaca · {sum.notStartedMaterials ?? 0} belum dibuka
                  </span>
                </div>
              </div>

              {/* Tabel Detail Per Materi */}
              <div className="overflow-x-auto rounded-xl border border-outline/60 dark:border-slate-800">
                <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-outline/60 bg-slate-900 text-[11px] font-bold uppercase tracking-wider text-slate-100 dark:bg-slate-950">
                      <th className="px-3.5 py-3">Sesi / Modul &amp; Materi</th>
                      <th className="px-3 py-3 text-center">Status</th>
                      <th className="px-3 py-3">Waktu Materi Dibuka</th>
                      <th className="px-3 py-3">Waktu Disubmit / Selesai</th>
                      <th className="px-3 py-3 text-right">Durasi Baca</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline/40 bg-surface-lowest dark:divide-slate-800 dark:bg-slate-900">
                    {mats.map((m) => {
                      const isMatDone = m.progress_status === 'completed';
                      const isMatReading = m.progress_status === 'in_progress';
                      const matOpened = formatDateTimeId(m.opened_at);
                      const matCompleted = formatDateTimeId(m.completed_at);
                      return (
                        <tr key={m.material_id} className="transition hover:bg-surface-low/50 dark:hover:bg-slate-800/40">
                          <td className="px-3.5 py-3">
                            <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                              {m.session_title}
                            </span>
                            <span className="mt-0.5 block font-semibold text-on-surface">
                              {m.material_title}
                            </span>
                            <span className="mt-0.5 block text-[10.5px] text-muted">
                              Tipe: {String(m.material_type || 'text').toUpperCase()} · Min. baca {m.min_read_minutes ?? 1} mnt
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            <StatusBadge
                              status={isMatDone ? 'completed' : isMatReading ? 'pending_review' : 'inactive'}
                              label={isMatDone ? 'Selesai' : isMatReading ? 'Belum Selesai' : 'Belum Dibuka'}
                              dot
                            />
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {matOpened ? (
                              <span className="inline-flex items-center gap-1.5 font-medium text-on-surface tabular-nums">
                                <Clock className="size-3.5 text-muted" />
                                {matOpened}
                              </span>
                            ) : (
                              <span className="text-muted">Belum dibuka</span>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {matCompleted ? (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                                <CheckCircle2 className="size-3.5" />
                                {matCompleted}
                              </span>
                            ) : (
                              <span className="text-muted">Belum selesai</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-muted whitespace-nowrap">
                            {formatReadingSeconds(m.reading_seconds)}
                          </td>
                        </tr>
                      );
                    })}
                    {!mats.length && (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-muted">
                          Belum ada materi aktif pada course ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end border-t border-outline/40 pt-3 dark:border-slate-800">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setMaterialDetailCourse(null);
                    setMaterialDetailData(null);
                  }}
                >
                  Tutup
                </Button>
              </div>
            </div>
          );
        })() : null}
      </Modal>

      {/* Modal Nilai Keseluruhan Student (Checklist per Ujian) */}
      <StudentOverallGradingModal
        studentRow={overallGradingStudent}
        canEditGrades={canEditGrades}
        refreshNonce={overallRefreshNonce}
        onClose={() => setOverallGradingStudent(null)}
        onOpenQuizAnswers={(courseRow, attemptId) => {
          setAnswerModalAttemptId(attemptId || null);
          setAnswerModalCourse(courseRow);
        }}
        onPublished={load}
      />

      {/* Modal Kelola & Pratinjau Jawaban Ujian / Quiz Student (PG, Essay, File Canvas) */}
      <StudentQuizAnswersModal
        courseRow={answerModalCourse}
        canEditGrades={canEditGrades}
        initialAttemptId={answerModalAttemptId}
        onClose={() => {
          setAnswerModalCourse(null);
          setAnswerModalAttemptId(null);
        }}
        onScoreSaved={async () => {
          setOverallRefreshNonce((n) => n + 1);
          await load();
        }}
      />

      {/* Modal Publikasikan Nilai (Semua Course / Beberapa Course yang Sudah Dikerjakan atau 100%) */}
      <Modal
        isOpen={releaseModalOpen}
        onClose={() => setReleaseModalOpen(false)}
        title="Publikasikan Nilai Course"
        subtitle="Pilih course & student dengan progres 100% dan seluruh evaluasi selesai."
        maxWidth="4xl"
      >
        <form onSubmit={submitReleaseGrades} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
                1. Cakupan Course *
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  {
                    id: 'selected_courses',
                    label: 'Beberapa Course',
                    sub: 'Pilih course tertentu',
                    Icon: BookOpen
                  },
                  {
                    id: 'all_courses',
                    label: `Semua Course (${allEligibleReleaseCourses.length})`,
                    sub: 'Seluruh course siap',
                    Icon: ClipboardList
                  }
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
                          : 'border-outline/70 bg-surface-lowest hover:border-primary/40 dark:border-slate-700 dark:bg-slate-900'
                      }`}
                    >
                      <span
                        className={`grid size-8 shrink-0 place-items-center rounded-lg ${
                          active ? 'bg-primary text-white' : 'bg-surface-low text-muted dark:bg-slate-800'
                        }`}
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
                2. Target Student *
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  {
                    id: 'all',
                    label: 'Semua Student',
                    sub: 'Seluruh student siap',
                    Icon: Users
                  },
                  {
                    id: 'selected',
                    label: 'Student Pilihan',
                    sub: 'Pilih student tertentu',
                    Icon: CheckCircle2
                  }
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
                          : 'border-outline/70 bg-surface-lowest hover:border-primary/40 dark:border-slate-700 dark:bg-slate-900'
                      }`}
                    >
                      <span
                        className={`grid size-8 shrink-0 place-items-center rounded-lg ${
                          active ? 'bg-primary text-white' : 'bg-surface-low text-muted dark:bg-slate-800'
                        }`}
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
            <div
              className={`space-y-2 rounded-xl border p-3.5 transition dark:bg-slate-800/30 ${
                releaseSubmitAttempted && !releaseValidation.hasCourseSelection
                  ? 'border-red-400 bg-red-50/40 ring-2 ring-red-200 dark:border-red-700 dark:bg-red-950/20 dark:ring-red-900/40'
                  : 'border-outline/60 bg-surface-low/40 dark:border-slate-800'
              }`}
            >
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
              <input
                type="search"
                value={releaseCourseSearch}
                onChange={(e) => setReleaseCourseSearch(e.target.value)}
                placeholder="Cari judul atau kode course..."
                className="h-9 w-full rounded-lg border border-outline bg-surface-lowest px-3 text-xs text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900"
              />
              <div className="max-h-48 divide-y divide-outline/40 overflow-y-auto rounded-lg border border-outline/50 bg-surface-lowest dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900">
                {eligibleReleaseCourses.length ? (
                  eligibleReleaseCourses.map((c) => {
                    const checked = validSelectedCourses.includes(c.code);
                    return (
                      <label
                        key={c.code}
                        className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-surface-low/60 dark:hover:bg-slate-800/50"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setReleaseSelectedCourses((prev) =>
                                e.target.checked
                                  ? Array.from(new Set([...prev, c.code]))
                                  : prev.filter((x) => x !== c.code)
                              );
                            }}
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
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              Sudah dipublikasi
                            </span>
                          )}
                        </span>
                      </label>
                    );
                  })
                ) : (
                  <p className="p-4 text-center text-xs text-muted">
                    {allEligibleReleaseCourses.length
                      ? 'Tidak ada course siap publikasi yang cocok dengan pencarian.'
                      : 'Belum ada course yang memiliki student mencapai progres 100% dan menyelesaikan seluruh evaluasi.'}
                  </p>
                )}
              </div>
            </div>
          )}

          {releaseMode === 'selected' ? (
            <div
              className={`space-y-2 rounded-xl border p-3.5 transition dark:bg-slate-800/30 ${
                releaseSubmitAttempted && !releaseValidation.hasStudentSelection
                  ? 'border-red-400 bg-red-50/40 ring-2 ring-red-200 dark:border-red-700 dark:bg-red-950/20 dark:ring-red-900/40'
                  : 'border-outline/60 bg-surface-low/40 dark:border-slate-800'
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
              <input
                type="search"
                value={releaseSearch}
                onChange={(e) => setReleaseSearch(e.target.value)}
                placeholder="Cari NPK, nama student, atau departemen..."
                disabled={!activeReleaseCourseCodes.length}
                className="h-9 w-full rounded-lg border border-outline bg-surface-lowest px-3 text-xs text-on-surface outline-none focus:border-primary disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900"
              />
              <div className="max-h-52 divide-y divide-outline/40 overflow-y-auto rounded-lg border border-outline/50 bg-surface-lowest dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900">
                {!activeReleaseCourseCodes.length ? (
                  <p className="p-4 text-center text-xs text-muted">
                    Pilih minimal 1 course pada langkah 1 untuk menampilkan daftar student siap publikasi.
                  </p>
                ) : releaseCourseStudents.length ? (
                  releaseCourseStudents.map((s) => {
                    const checked = validSelectedNpks.includes(s.student_npk);
                    return (
                      <label
                        key={s.student_npk}
                        className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-surface-low/60 dark:hover:bg-slate-800/50"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setReleaseSelectedNpks((prev) =>
                                e.target.checked
                                  ? Array.from(new Set([...prev, s.student_npk]))
                                  : prev.filter((id) => id !== s.student_npk)
                              );
                            }}
                            className="size-4 rounded accent-primary"
                          />
                          <span className="min-w-0">
                            <strong className="block truncate text-on-surface">{s.student_name}</strong>
                            <span className="block truncate text-[11px] text-muted">
                              {s.student_npk} {s.department ? `· ${s.department}` : ''} · Progres 100% &amp; Semua Test Selesai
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
                  })
                ) : (
                  <p className="p-4 text-center text-xs text-muted">
                    {allReleaseCourseStudents.length
                      ? 'Tidak ada student yang cocok dengan pencarian.'
                      : 'Tidak ada student yang memenuhi syarat (progres 100% + semua test selesai) pada course pilihan.'}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              Nilai evaluasi (Pretest, Quiz Modul, dan Post Test) akan dipublikasikan untuk{' '}
              <strong>
                {releaseValidation.uniqueTargetStudents} student yang sudah mencapai progres 100% dan menyelesaikan seluruh test
              </strong>{' '}
              pada{' '}
              <strong>
                {releaseCourseScope === 'all_courses'
                  ? `seluruh ${allEligibleReleaseCourses.length} course siap publikasi`
                  : `${validSelectedCourses.length} course terpilih`}
              </strong>
              , disertai modal &amp; notifikasi real-time.
            </div>
          )}

          {/* Checklist Validasi Kelayakan Publikasi */}
          <div className="space-y-2 rounded-xl border border-outline/60 bg-surface-low/50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
            <p className="font-bold uppercase tracking-wider text-[11px] text-muted">
              Validasi Kelayakan Publikasi
            </p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              <div className={`flex items-center gap-2 font-medium ${releaseValidation.hasCourseSelection ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                {releaseValidation.hasCourseSelection ? <CheckCircle2 className="size-3.5 shrink-0" /> : <AlertTriangle className="size-3.5 shrink-0" />}
                <span>
                  {releaseValidation.hasCourseSelection
                    ? `${activeReleaseCourseCodes.length} course siap dipilih`
                    : 'Minimal 1 course siap dipilih'}
                </span>
              </div>
              <div className={`flex items-center gap-2 font-medium ${releaseValidation.hasStudentSelection ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                {releaseValidation.hasStudentSelection ? <CheckCircle2 className="size-3.5 shrink-0" /> : <AlertTriangle className="size-3.5 shrink-0" />}
                <span>
                  {releaseValidation.hasStudentSelection
                    ? `${releaseValidation.uniqueTargetStudents} student memenuhi 100% + semua test`
                    : 'Minimal 1 student siap dipilih'}
                </span>
              </div>
              <div className={`flex items-center gap-2 font-medium ${releaseValidation.invalidWeightRows.length === 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                {releaseValidation.invalidWeightRows.length === 0 ? <CheckCircle2 className="size-3.5 shrink-0" /> : <AlertTriangle className="size-3.5 shrink-0" />}
                <span>
                  {releaseValidation.invalidWeightRows.length === 0
                    ? 'Total bobot soal setiap evaluasi = 100 poin'
                    : 'Ada evaluasi dengan bobot soal ≠ 100 poin'}
                </span>
              </div>
              <div className={`flex items-center gap-2 font-medium ${releaseValidation.ungradedManualRows.length === 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                {releaseValidation.ungradedManualRows.length === 0 ? <CheckCircle2 className="size-3.5 shrink-0" /> : <AlertTriangle className="size-3.5 shrink-0" />}
                <span>
                  {releaseValidation.ungradedManualRows.length === 0
                    ? 'Semua soal Essay / Upload File telah dikoreksi'
                    : `${releaseValidation.totalUngradedManual} soal Essay / File belum dikoreksi`}
                </span>
              </div>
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
                  Seluruh {releaseValidation.totalAttemptCount} evaluasi pada pilihan ini sudah dipublikasikan sebelumnya. Klik Publikasikan Nilai jika ingin mengirim ulang notifikasi real-time.
                </span>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-slate-800">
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
    </div>
  );
}
