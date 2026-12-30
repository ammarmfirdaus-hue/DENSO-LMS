import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useOutletContext } from 'react-router-dom';
import { BookOpen, CheckCircle2, FileEdit, Trash2, Users } from 'lucide-react';
import { api } from '../../api/client';
import Button from '../../components/Button';
import useAutoClear from '../../hooks/useAutoClear';
import Card from '../../components/Card';
import ListSkeleton from '../../components/ListSkeleton';
import PageHeader from '../../components/PageHeader';
import Pagination, { usePagination } from '../../components/Pagination';
import SearchInput from '../../components/SearchInput';
import SearchableSelect from '../../components/SearchableSelect';
import StatCard from '../../components/StatCard';
import { hasPermission } from '../../utils/access-control';
import showAlert from '../../utils/alert';
import { useQueryParamState } from '../../hooks/useQueryParamState';
import { useQueueRefresh } from '../../hooks/useQueueRefresh';
import QuizCard from './components/quizzes-page/QuizCard';
import QuizDetailModal from './components/quizzes-page/QuizDetailModal';
import QuizEditorModal, { blankQuestion } from './components/quizzes-page/QuizEditorModal';

function QuizzesCatalogSection({
  loading,
  quizPage,
  filtered,
  courses,
  isAdmin,
  busy,
  filteredQuizzes,
  selectedFilteredQuizzes,
  selectedCourses,
  canManageQuiz,
  toggleAllFilteredQuizzes,
  toggleCourseSelection,
  openQuizDetail,
  openEditor,
  removeQuiz,
}) {
  if (loading || quizPage.listLoading) {
    return <ListSkeleton variant="rows" count={4} />;
  }
  if (!filtered.length) {
    return (
      <Card className="py-10 text-center text-sm text-muted">
        {courses.length ? 'Tidak ada course yang cocok dengan pencarian.' : 'Belum ada course yang dapat Anda kelola.'}
      </Card>
    );
  }
  return (
    <>
      {isAdmin && (
        <div className="dls-card-surface flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-sm text-on-surface-variant">
          <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
            <input
              type="checkbox"
              aria-label="Pilih semua quiz hasil filter"
              disabled={!filteredQuizzes.length || busy}
              checked={filteredQuizzes.length > 0 && selectedFilteredQuizzes.length === filteredQuizzes.length}
              onChange={toggleAllFilteredQuizzes}
              className="size-4 rounded accent-primary"
            />
            <span>Pilih semua quiz pada hasil filter ({filteredQuizzes.length})</span>
          </label>
          {selectedFilteredQuizzes.length > 0 && (
            <span className="ml-auto text-xs font-semibold text-primary">{selectedFilteredQuizzes.length} dipilih</span>
          )}
        </div>
      )}

      {quizPage.total > 0 && (
        <Card noPadding className="overflow-hidden">
          <Pagination
            position="top"
            {...quizPage}
            onPageChange={quizPage.setPage}
            onPageSizeChange={quizPage.setPageSize}
            pageSizes={[25, 50, 100, 200]}
          />
        </Card>
      )}

      <section className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3" aria-label="Daftar quiz per course">
        {quizPage.pagedItems.map((course) => (
          <QuizCard
            key={course.course_code}
            course={course}
            isAdmin={isAdmin}
            canManageQuiz={canManageQuiz}
            busy={busy}
            selected={selectedCourses.has(String(course.course_code))}
            onToggleSelect={toggleCourseSelection}
            onOpenDetail={openQuizDetail}
            onOpenEditor={openEditor}
            onRemove={removeQuiz}
          />
        ))}
      </section>

      <Card noPadding className="overflow-hidden">
        <Pagination
          {...quizPage}
          onPageChange={quizPage.setPage}
          onPageSizeChange={quizPage.setPageSize}
          pageSizes={[25, 50, 100, 200]}
        />
      </Card>
    </>
  );
}

QuizzesCatalogSection.propTypes = {
  loading: PropTypes.bool,
  quizPage: PropTypes.shape({
    listLoading: PropTypes.bool,
    total: PropTypes.number,
    pagedItems: PropTypes.array.isRequired,
    setPage: PropTypes.func.isRequired,
    setPageSize: PropTypes.func.isRequired,
  }).isRequired,
  filtered: PropTypes.array.isRequired,
  courses: PropTypes.array.isRequired,
  isAdmin: PropTypes.bool,
  busy: PropTypes.bool,
  filteredQuizzes: PropTypes.array.isRequired,
  selectedFilteredQuizzes: PropTypes.array.isRequired,
  selectedCourses: PropTypes.instanceOf(Set).isRequired,
  canManageQuiz: PropTypes.bool,
  toggleAllFilteredQuizzes: PropTypes.func.isRequired,
  toggleCourseSelection: PropTypes.func.isRequired,
  openQuizDetail: PropTypes.func.isRequired,
  openEditor: PropTypes.func.isRequired,
  removeQuiz: PropTypes.func.isRequired,
};

// Course quiz management page: list/filter quizzes, inspect questions, bulk queue deletion, and edit settings.
export default function QuizzesPage() {
  const user = useOutletContext();
  const isAdmin = user?.role === 'admin';
  const canManageQuiz = hasPermission(user, 'quizzes.manage');
  const [courses, setCourses] = useState([]);
  const [editor, setEditor] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useQueryParamState('status', 'all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useAutoClear(notice, setNotice);
  const [selectedCourses, setSelectedCourses] = useState(() => new Set());
  const [viewingQuizCourse, setViewingQuizCourse] = useState(null);
  const [viewingQuizDetails, setViewingQuizDetails] = useState(null);
  const [loadingQuizDetails, setLoadingQuizDetails] = useState(false);

  // Discards stale quiz-detail responses when the user clicks cards rapidly.
  const quizDetailSeqRef = useRef(0);

  async function openQuizDetail(course) {
    const seq = ++quizDetailSeqRef.current;
    setViewingQuizCourse(course);
    if (!course.quiz) {
      setViewingQuizDetails(null);
      return;
    }
    setLoadingQuizDetails(true);
    try {
      const res = await api(`/quizzes/${encodeURIComponent(course.course_code)}`);
      if (seq !== quizDetailSeqRef.current) return;
      setViewingQuizDetails(res.quiz || null);
    } catch {
      if (seq !== quizDetailSeqRef.current) return;
      setViewingQuizDetails(course.quiz);
    } finally {
      if (seq === quizDetailSeqRef.current) setLoadingQuizDetails(false);
    }
  }

  const loadSeqRef = useRef(0);

  // Fetches the course/quiz list once and re-fetches silently when background jobs progress/settle.
  const load = useCallback(async ({ silent = false } = {}) => {
    const seq = ++loadSeqRef.current;
    if (!silent) setLoading(true);
    try {
      const result = await api('/quizzes');
      if (seq !== loadSeqRef.current) return;
      const nextCourses = result.courses || [];
      setCourses(nextCourses);
      const validQuizCodes = new Set(nextCourses.filter((c) => c.quiz).map((c) => String(c.course_code)));
      setSelectedCourses((prev) => {
        const next = new Set([...prev].filter((code) => validQuizCodes.has(code)));
        return next.size === prev.size ? prev : next;
      });
      setError('');
    } catch (loadError) {
      if (seq !== loadSeqRef.current) return;
      if (!silent) {
        setError(loadError.message);
        void showAlert.error('Gagal Memuat Daftar Quiz', loadError.message);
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
        const result = await api('/quizzes');
        if (!active || seq !== loadSeqRef.current) return;
        const nextCourses = result.courses || [];
        setCourses(nextCourses);
        const validQuizCodes = new Set(nextCourses.filter((c) => c.quiz).map((c) => String(c.course_code)));
        setSelectedCourses((prev) => {
          const next = new Set([...prev].filter((code) => validQuizCodes.has(code)));
          return next.size === prev.size ? prev : next;
        });
        setError('');
      } catch (loadError) {
        if (!active || seq !== loadSeqRef.current) return;
        setError(loadError.message);
        void showAlert.error('Gagal Memuat Daftar Quiz', loadError.message);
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

  const filtered = useMemo(
    () =>
      courses.filter((course) => {
        const matchesSearch = `${course.title} ${course.course_code} ${course.quiz?.title || ''}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
        if (!matchesSearch) return false;
        if (statusFilter === 'published') return course.quiz?.status === 'published';
        if (statusFilter === 'draft') return course.quiz?.status !== 'published';
        return true;
      }),
    [courses, search, statusFilter]
  );

  const quizPage = usePagination(filtered, 25);
  const filteredQuizzes = filtered.filter((course) => course.quiz);
  const selectedFilteredQuizzes = filteredQuizzes.filter((course) => selectedCourses.has(String(course.course_code)));

  const summary = useMemo(() => {
    const withQuiz = courses.filter((c) => Boolean(c.quiz));
    return {
      coursesTotal: courses.length,
      published: withQuiz.filter((c) => c.quiz?.status === 'published').length,
      draft: withQuiz.filter((c) => c.quiz?.status !== 'published').length,
      attempts: withQuiz.reduce((sum, c) => sum + Number(c.quiz?.attempt_count || 0), 0),
    };
  }, [courses]);

  function toggleCourseSelection(courseCode) {
    const key = String(courseCode);
    setSelectedCourses((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAllFilteredQuizzes() {
    setSelectedCourses((previous) => {
      const next = new Set(previous);
      const allSelected =
        filteredQuizzes.length > 0 && filteredQuizzes.every((course) => next.has(String(course.course_code)));
      filteredQuizzes.forEach((course) =>
        allSelected ? next.delete(String(course.course_code)) : next.add(String(course.course_code))
      );
      return next;
    });
  }

  async function deleteSelectedQuizzes() {
    if (!isAdmin || !selectedFilteredQuizzes.length) return;
    const count = selectedFilteredQuizzes.length;
    const confirmed = await showAlert.confirm({
      title: `Hapus ${count} quiz?`,
      text: 'Quiz yang sudah pernah dikerjakan akan dinonaktifkan agar nilai dan riwayat student tetap tersimpan.',
      confirmText: `Proses ${count} Quiz`,
      cancelText: 'Batal',
      danger: true,
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api('/jobs/records/delete', {
        method: 'POST',
        body: JSON.stringify({
          items: selectedFilteredQuizzes.map((course) => ({
            kind: 'quiz',
            courseCode: course.course_code,
            label: `${course.title} (${course.course_code})`,
          })),
        }),
      });
      setSelectedCourses(new Set());
      void showAlert.success(
        'Penghapusan Masuk Antrean',
        `${result.total} quiz akan diproses satu per satu. Progress tersimpan jika halaman dimuat ulang.`
      );
    } catch (deleteError) {
      setError(deleteError.message);
      void showAlert.error('Gagal Membuat Antrean Hapus', deleteError.message);
    } finally {
      setBusy(false);
    }
  }

  async function openEditor(course) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api(`/quizzes/${encodeURIComponent(course.course_code)}`);
      const quiz = result.quiz;
      setEditor({
        course,
        quizId: quiz?.quiz_id || null,
        title: quiz?.title || '',
        description: quiz?.description || '',
        passingScore: quiz?.passing_score ?? 75,
        maxTabViolations: quiz?.max_tab_violations ?? 3,
        status: quiz?.status === 'published' ? 'published' : 'draft',
        questions: quiz?.questions?.length
          ? quiz.questions.map((question) => ({
              text: question.text,
              options: Array.isArray(question.options) ? question.options : ['', ''],
              correctOption: Number(question.correct_option || 0),
            }))
          : [blankQuestion()],
      });
    } catch (openError) {
      setError(openError.message);
      void showAlert.error('Quiz Tidak Dapat Dibuka', openError.message);
    } finally {
      setBusy(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    if (!editor) return;
    if (
      editor.questions.some(
        (question) =>
          !String(question.text || '').trim() ||
          question.options.filter((option) => option.trim()).length < 2 ||
          question.correctOption >= question.options.length ||
          !question.options[question.correctOption]?.trim()
      )
    ) {
      const msg = 'Setiap pertanyaan perlu teks pertanyaan, minimal dua opsi, dan satu jawaban benar.';
      setError(msg);
      void showAlert.warning('Quiz Belum Lengkap', msg);
      return;
    }

    const maxViol = Number(editor.maxTabViolations ?? 3);
    if (!Number.isInteger(maxViol) || maxViol < 0 || maxViol > 20) {
      const msg = 'Batas maksimal peringatan pelanggaran harus bilangan bulat antara 0 sampai 20.';
      setError(msg);
      void showAlert.warning('Batas Peringatan Tidak Valid', msg);
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(`/quizzes/${encodeURIComponent(editor.course.course_code)}`, {
        method: editor.quizId ? 'PUT' : 'POST',
        body: JSON.stringify({
          title: editor.title,
          description: editor.description,
          passingScore: Number(editor.passingScore),
          maxTabViolations: Number(editor.maxTabViolations ?? 3),
          status: editor.status,
          questions: editor.questions.map((question) => ({
            text: question.text,
            options: question.options.map((option) => option.trim()).filter(Boolean),
            correctOption: question.correctOption,
          })),
        }),
      });
      setEditor(null);
      const saveMsg =
        'Quiz berhasil disimpan. Student hanya dapat mengerjakan satu kali setelah seluruh materi selesai.';
      setNotice(saveMsg);
      void showAlert.success('Quiz Disimpan', saveMsg);
      await load();
    } catch (saveError) {
      setError(saveError.message);
      void showAlert.error('Quiz Gagal Disimpan', saveError.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeQuiz(course) {
    const confirmed = await showAlert.confirm({
      title: 'Hapus Quiz Course?',
      text:
        Number(course.quiz?.attempt_count || 0) > 0
          ? 'Quiz yang sudah dikerjakan akan dinonaktifkan agar nilai dan riwayat student tetap tersimpan.'
          : `Quiz untuk ${course.title} akan dihapus.`,
      confirmText: 'Ya, Hapus Quiz',
      cancelText: 'Batal',
      danger: true,
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api(`/quizzes/${encodeURIComponent(course.course_code)}`, { method: 'DELETE' });
      const delMsg = result.message || 'Quiz berhasil dihapus.';
      setNotice(delMsg);
      void showAlert.success('Quiz Dihapus', delMsg);
      await load();
    } catch (removeError) {
      setError(removeError.message);
      void showAlert.error('Quiz Gagal Dihapus', removeError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Evaluasi Pembelajaran"
        title="Kelola Quiz"
        description="Kelola evaluasi & soal Post Test per course."
        onRefresh={load}
        refreshing={loading}
        actions={
          <div className="flex w-full max-w-xl flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput
              wrapperClassName="flex-1"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onClear={() => setSearch('')}
              placeholder="Cari course atau judul quiz..."
              aria-label="Cari Course"
              className="h-10 w-full rounded-md border border-outline bg-surface-lowest pl-9 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
            />
            <SearchableSelect
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              title="Filter Status Quiz"
              placeholder="Semua status"
              clearable={false}
              aria-label="Filter status quiz"
              className="h-10 w-full cursor-pointer rounded-md border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface outline-none transition focus:border-primary sm:w-48 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
              options={[
                { value: 'all', label: 'Semua status' },
                { value: 'published', label: 'Quiz Terbit' },
                { value: 'draft', label: 'Draft / Belum Dibuat' },
              ]}
            />
            {isAdmin && selectedFilteredQuizzes.length > 0 && (
              <Button
                variant="danger"
                size="sm"
                disabled={busy}
                onClick={deleteSelectedQuizzes}
                icon={<Trash2 className="size-4" />}
              >
                Hapus Terpilih ({selectedFilteredQuizzes.length})
              </Button>
            )}
          </div>
        }
      />

      <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Course Terdaftar"
          to="/quizzes#quizzes-list"
          value={summary.coursesTotal}
          icon={<BookOpen className="size-5" />}
          tone="secondary"
          loading={loading}
        />
        <StatCard
          label="Quiz Terbit"
          to="/quizzes?status=published#quizzes-list"
          value={summary.published}
          icon={<CheckCircle2 className="size-5" />}
          tone="tertiary"
          loading={loading}
        />
        <StatCard
          label="Quiz Draft / Nonaktif"
          to="/quizzes?status=draft#quizzes-list"
          value={summary.draft}
          icon={<FileEdit className="size-5" />}
          tone="warning"
          loading={loading}
        />
        <StatCard
          label="Total Pengerjaan"
          to="/quizzes#quizzes-list"
          value={summary.attempts}
          icon={<Users className="size-5" />}
          tone="info"
          subtext="Percobaan student"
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

      <div id="quizzes-list" className="scroll-mt-20 space-y-4">
        <QuizzesCatalogSection
          loading={loading}
          quizPage={quizPage}
          filtered={filtered}
          courses={courses}
          isAdmin={isAdmin}
          busy={busy}
          filteredQuizzes={filteredQuizzes}
          selectedFilteredQuizzes={selectedFilteredQuizzes}
          selectedCourses={selectedCourses}
          canManageQuiz={canManageQuiz}
          toggleAllFilteredQuizzes={toggleAllFilteredQuizzes}
          toggleCourseSelection={toggleCourseSelection}
          openQuizDetail={openQuizDetail}
          openEditor={openEditor}
          removeQuiz={removeQuiz}
        />
      </div>

      <QuizEditorModal
        editor={editor}
        setEditor={setEditor}
        busy={busy}
        onClose={() => setEditor(null)}
        onSave={save}
      />

      <QuizDetailModal
        course={viewingQuizCourse}
        details={viewingQuizDetails}
        loading={loadingQuizDetails}
        canManageQuiz={canManageQuiz}
        onClose={() => {
          setViewingQuizCourse(null);
          setViewingQuizDetails(null);
        }}
        onEdit={(c) => {
          setViewingQuizCourse(null);
          setViewingQuizDetails(null);
          void openEditor(c);
        }}
      />
    </div>
  );
}
