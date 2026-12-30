import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { Award, CheckCircle2, Download, RotateCcw, Send, TrendingUp, Users } from 'lucide-react';
import { api } from '../../api/client';
import Button from '../../components/Button';
import Card from '../../components/Card';
import useAutoClear from '../../hooks/useAutoClear';
import DataTable from '../../components/DataTable';
import ListFilterBar from '../../components/ListFilterBar';
import PageHeader from '../../components/PageHeader';
import Pagination, { usePagination } from '../../components/Pagination';
import SearchableSelect from '../../components/SearchableSelect';
import StatCard from '../../components/StatCard';
import showAlert from '../../utils/alert';
import { hasPermission } from '../../utils/access-control';
import { useOrgUnits } from '../../utils/org-units';
import { useQueryParamState } from '../../hooks/useQueryParamState';
import { useQueueRefresh } from '../../hooks/useQueueRefresh';
import GradesReleaseModal from './components/grades-page/GradesReleaseModal';
import GradesStudentDetailModal from './components/grades-page/GradesStudentDetailModal';
import GradesStudentRow from './components/grades-page/GradesStudentRow';
import { CourseMaterialDetailModal, GradesNotifyModal } from './components/grades-page/GradesMaterialAndNotifyModals';
import { useReleaseGradesState } from './hooks/useReleaseGradesState';
import { aggregateStudentSummary, exportGrades } from './utils/gradesUtils';
import StudentOverallGradingModal from './components/StudentOverallGradingModal';
import StudentQuizAnswersModal from './components/StudentQuizAnswersModal';

const SELECT_FILTER_CLASS =
  'mt-1.5 h-10 w-full cursor-pointer rounded-xl border border-outline bg-white px-3 text-xs font-medium text-on-surface outline-none transition focus:border-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';

// Grades management page: aggregates student progress across courses, supports XLSX export, manual answer review, and validated grade release.
export default function GradesPage() {
  const user = useOutletContext();
  const [, setSearchParams] = useSearchParams();
  const isAdmin = user?.role === 'admin';
  const canEditGrades = hasPermission(user, 'grades.edit');
  const canSendNotification = hasPermission(user, 'notifications.send');
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useAutoClear(notice, setNotice);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [status, setStatus] = useQueryParamState('status', 'all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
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

  const { departments, getPositionsForDepartment } = useOrgUnits();
  const [categoryFilter, setCategoryFilter] = useQueryParamState('category', 'all');
  const [courseFilter, setCourseFilter] = useQueryParamState('course', 'all');
  const [teacherFilter, setTeacherFilter] = useQueryParamState('teacher', 'all');
  const [passFilter, setPassFilter] = useQueryParamState('pass', 'all');
  const [departmentFilter, setDepartmentFilter] = useQueryParamState('department', 'all');
  const [positionFilter, setPositionFilter] = useQueryParamState('position', 'all');

  const loadSeqRef = useRef(0);

  const load = useCallback(async ({ silent = false } = {}) => {
    const seq = ++loadSeqRef.current;
    if (!silent) setLoading(true);
    try {
      const res = await api('/grades');
      if (seq !== loadSeqRef.current) return;
      setRows(res.grades || []);
      setError('');
    } catch (e) {
      if (seq !== loadSeqRef.current) return;
      if (!silent) {
        setError(e.message);
        void showAlert.error('Gagal Memuat Data Nilai', e.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const seq = ++loadSeqRef.current;
    void (async () => {
      try {
        const res = await api('/grades');
        if (!active || seq !== loadSeqRef.current) return;
        setRows(res.grades || []);
        setError('');
      } catch (e) {
        if (!active || seq !== loadSeqRef.current) return;
        setError(e.message);
        void showAlert.error('Gagal Memuat Data Nilai', e.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useQueueRefresh(
    useCallback(() => load({ silent: true }), [load]),
    { includeItemSettled: true }
  );

  const releaseState = useReleaseGradesState({ rows, courseFilter, onReleased: load });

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

  const courseOptions = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      if (r.course_code && !map.has(r.course_code)) map.set(r.course_code, r.course_title || r.course_code);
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
      if (npk && !map.has(npk)) map.set(npk, name && name !== npk ? `${name} (${npk})` : npk);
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
      departments.forEach((d) => getPositionsForDepartment(d.name).forEach((p) => p.name && set.add(p.name)));
    }
    rows.forEach((r) => {
      if (r.position && (departmentFilter === 'all' || r.department === departmentFilter)) set.add(r.position);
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
          (departmentFilter === '__empty__' ? !row.department : row.department === departmentFilter);
        const posMatch =
          positionFilter === 'all' ||
          (positionFilter === '__empty__' ? !row.position : row.position === positionFilter);
        const searchMatch =
          `${row.student_npk} ${row.student_name || ''} ${row.department || ''} ${row.position || ''} ${row.course_title || ''} ${row.course_code || ''} ${row.teacher_name || ''} ${row.teacher_npk || ''} ${row.category || ''} ${row.enrollment_status}`
            .toLowerCase()
            .includes(deferredSearch.trim().toLowerCase());
        return catMatch && courseMatch && teacherMatch && passMatch && deptMatch && posMatch && searchMatch;
      }),
    [rows, deferredSearch, categoryFilter, courseFilter, teacherFilter, passFilter, departmentFilter, positionFilter]
  );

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
          account_deleted: Boolean(row.account_deleted),
          department: row.department || '',
          position: row.position || '',
          courses: [],
        });
      }
      map.get(npk).courses.push(row);
    }
    return Array.from(map.values())
      .map((student) => ({ ...student, ...aggregateStudentSummary(student.courses) }))
      .sort((a, b) => {
        const timeA = a.lastUpdated ? new Date(a.lastUpdated).getTime() : 0;
        const timeB = b.lastUpdated ? new Date(b.lastUpdated).getTime() : 0;
        if (timeB !== timeA) return timeB - timeA;
        return (a.student_name || a.student_npk).localeCompare(b.student_name || b.student_npk);
      });
  }, [filteredCourseRows]);

  const visibleStudents = useMemo(
    () => (status === 'all' ? groupedAllStudents : groupedAllStudents.filter((s) => s.overallStatus === status)),
    [groupedAllStudents, status]
  );
  const visibleCourseRows = useMemo(() => visibleStudents.flatMap((s) => s.courses), [visibleStudents]);

  const viewingStudent = useMemo(() => {
    if (!viewingStudentNpk) return null;
    const allForStudent = rows.filter((r) => String(r.student_npk) === String(viewingStudentNpk));
    if (!allForStudent.length) return null;
    const first = allForStudent[0];
    return {
      student_npk: first.student_npk,
      student_name: first.student_name || first.student_npk,
      student_avatar: first.student_avatar || null,
      department: first.department || '',
      position: first.position || '',
      ...aggregateStudentSummary(allForStudent),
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
      ? Math.round((quizRows.reduce((sum, r) => sum + Number(r.quiz_score || 0), 0) / quizRows.length) * 10) / 10
      : null;
    return {
      totalStudents: uniqueStudents,
      totalEnrollments: rows.length,
      avgProgress,
      avgQuiz,
      completed: rows.filter((r) => r.enrollment_status === 'completed').length,
      allStudentsCount: groupedAllStudents.length,
      activeStudents: groupedAllStudents.filter((s) => s.overallStatus === 'active').length,
      completedStudents: groupedAllStudents.filter((s) => s.overallStatus === 'completed').length,
    };
  }, [rows, groupedAllStudents]);

  async function deleteGrade(row) {
    const confirmed = await showAlert.confirm({
      title: 'Hapus Nilai?',
      text: `Nilai ${row.student_npk} untuk ${row.course_title || row.course_code} akan dihapus. Progres course tetap disimpan.`,
      confirmText: 'Ya, Hapus Nilai',
      cancelText: 'Batal',
      danger: true,
    });
    if (!confirmed) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(`/grades/${encodeURIComponent(row.student_npk)}/${encodeURIComponent(row.course_code)}`, {
        method: 'DELETE',
      });
      setNotice('Nilai dihapus; data progres tetap tersimpan.');
      void showAlert.success('Nilai Dihapus', 'Nilai peserta dihapus; data progres pembelajaran tetap tersimpan.');
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menghapus Nilai', e.message);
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
          body: JSON.stringify({ title: form.get('title'), message: form.get('message'), sendEmail }),
        }
      );
      const targetNpk = notifying.student_npk;
      setNotifying(null);
      setSendEmail(false);
      const msg = `Notifikasi terkirim ke ${targetNpk}.${result.emailQueued ? ' Email masuk antrean.' : ''}`;
      setNotice(msg);
      void showAlert.success('Notifikasi Terkirim', msg);
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Mengirim Notifikasi', e.message);
    } finally {
      setBusy(false);
    }
  }

  const tableColumns = [
    { key: 'student', label: 'Student', align: 'center', className: '!px-2.5' },
    {
      key: 'department',
      label: 'Departemen & Jabatan',
      align: 'center',
      className: '!px-2 !whitespace-normal leading-tight max-w-[140px]',
    },
    {
      key: 'courses',
      label: 'Course Diikuti',
      align: 'center',
      className: '!px-2 text-center !whitespace-normal leading-tight max-w-[100px]',
    },
    {
      key: 'post_test',
      label: 'Rata-rata Post Test',
      align: 'center',
      className: '!px-2 text-center !whitespace-normal leading-tight max-w-[100px]',
    },
    {
      key: 'quiz_score',
      label: 'Rata-rata Nilai Quiz',
      align: 'center',
      className: '!px-2 text-center !whitespace-normal leading-tight max-w-[105px]',
    },
    { key: 'progress', label: 'Progres', align: 'center', className: '!px-2 whitespace-nowrap' },
    { key: 'actions', label: 'Aksi', align: 'center', className: '!px-2.5 text-center whitespace-nowrap' },
  ];

  return (
    <div className="min-w-0 max-w-full overflow-x-clip space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Penilaian & Progres"
        title="Penilaian & Evaluasi"
        description="Rekap nilai evaluasi & progres belajar per student."
        onRefresh={load}
        refreshing={loading}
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
        <output className="block rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          {notice}
        </output>
      )}

      <Card
        id="grades-list"
        className="scroll-mt-20 min-h-[420px]"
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
                onClick={releaseState.openReleaseModal}
              >
                Publikasikan Nilai
              </Button>
            )}
            <span className="inline-flex items-center rounded-full border border-outline/40 bg-surface-low px-3 py-1 text-xs font-semibold tabular-nums text-secondary dark:border-[#3f3f3f] dark:bg-[#242424]/70 dark:text-[#b8b8b8]">
              {visibleStudents.length} dari {summary.totalStudents} student
            </span>
          </div>
        }
        footer={
          <div className="px-2">
            <Pagination {...page} onPageChange={page.setPage} onPageSizeChange={page.setPageSize} />
          </div>
        }
      >
        <div className="space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline/30 pb-3 dark:border-[#2e2e2e]">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'all', label: 'Semua Student', count: summary.allStudentsCount },
                { id: 'active', label: 'Sedang Berjalan', count: summary.activeStudents },
                { id: 'completed', label: 'Selesai Semua', count: summary.completedStudents },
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
                        : 'border border-outline/40 bg-transparent text-on-surface hover:border-outline dark:border-[#3f3f3f] dark:text-[#b8b8b8] dark:hover:border-slate-600'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${active ? 'bg-black/25 text-white' : 'bg-transparent text-muted dark:text-[#8f8f8f]'}`}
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
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-outline/60 bg-surface-lowest px-2.5 py-1.5 text-xs font-semibold text-muted transition hover:border-red-400 hover:text-red-600 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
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
              ...courseOptions.map((c) => ({ value: c.code, label: `${c.title} (${c.code})` })),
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
                  ...teacherOptions.map((t) => ({ value: t.npk, label: t.label })),
                ]}
                className={SELECT_FILTER_CLASS}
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
                className={SELECT_FILTER_CLASS}
                options={[
                  { value: 'all', label: 'Semua Departemen / Divisi' },
                  ...departmentOptions.map((dept) => ({ value: dept, label: dept })),
                  { value: '__empty__', label: 'Belum Ada Departemen' },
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
                className={SELECT_FILTER_CLASS}
                options={[
                  { value: 'all', label: 'Semua Jabatan' },
                  ...positionOptions.map((pos) => ({ value: pos, label: pos })),
                  { value: '__empty__', label: 'Belum Ada Jabatan' },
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
                className={SELECT_FILTER_CLASS}
                options={[
                  { value: 'all', label: 'Semua Kategori' },
                  { value: 'Wajib', label: 'Mandatory (Wajib)' },
                  { value: 'Pilihan', label: 'Opsional (Catalog)' },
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
                className={SELECT_FILTER_CLASS}
                options={[
                  { value: 'all', label: 'Semua Hasil Post Test' },
                  { value: 'passed', label: 'Lulus Post Test' },
                  { value: 'failed', label: 'Belum Lulus' },
                  { value: 'not_taken', label: 'Belum Mengerjakan' },
                ]}
              />
            </label>
          </div>
        </div>

        <Pagination position="top" {...page} onPageChange={page.setPage} onPageSizeChange={page.setPageSize} />

        <DataTable
          columns={tableColumns}
          loading={loading || page.listLoading}
          empty={!visibleStudents.length}
          emptyMessage={
            rows.length
              ? 'Tidak ada data student yang cocok dengan kriteria filter.'
              : 'Belum ada data progres tersinkron. Pastikan sinkronisasi Student aktif.'
          }
          ariaLabel="Tabel nilai per student"
          className="min-h-[520px]"
        >
          {page.pagedItems.map((student) => (
            <GradesStudentRow
              key={student.student_npk}
              student={student}
              onOpenOverallGrading={setOverallGradingStudent}
              onOpenStudentDetail={openStudentDetail}
            />
          ))}
        </DataTable>
      </Card>

      <GradesNotifyModal
        notifying={notifying}
        sendEmail={sendEmail}
        setSendEmail={setSendEmail}
        busy={busy}
        onClose={() => setNotifying(null)}
        onSubmit={sendNotification}
      />

      <GradesStudentDetailModal
        viewingStudent={viewingStudent}
        modalCourseSearch={modalCourseSearch}
        setModalCourseSearch={setModalCourseSearch}
        modalCourseStatus={modalCourseStatus}
        setModalCourseStatus={setModalCourseStatus}
        modalCourseCategory={modalCourseCategory}
        setModalCourseCategory={setModalCourseCategory}
        canSendNotification={canSendNotification}
        isAdmin={isAdmin}
        busy={busy}
        onClose={() => setViewingStudentNpk(null)}
        onOpenMaterials={openCourseMaterialDetail}
        onOpenQuizAnswers={setAnswerModalCourse}
        onOpenNotify={(courseRow) => {
          setNotifying(courseRow);
          setSendEmail(false);
        }}
        onDeleteGrade={deleteGrade}
      />

      <CourseMaterialDetailModal
        materialDetailCourse={materialDetailCourse}
        materialDetailLoading={materialDetailLoading}
        materialDetailError={materialDetailError}
        materialDetailData={materialDetailData}
        onClose={() => {
          setMaterialDetailCourse(null);
          setMaterialDetailData(null);
          setMaterialDetailError('');
        }}
      />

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

      <GradesReleaseModal state={releaseState} />
    </div>
  );
}
