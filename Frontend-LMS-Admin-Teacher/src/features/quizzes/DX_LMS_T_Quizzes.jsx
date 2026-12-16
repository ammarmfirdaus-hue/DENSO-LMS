import { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileEdit,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { api } from '../../api/client';
import PageHeader from '../../components/PageHeader';
import StatCard from '../../components/StatCard';
import Card from '../../components/Card';
import Button from '../../components/Button';
import StatusBadge from '../../components/StatusBadge';
import Pagination, { usePagination } from '../../components/Pagination';
import ListSkeleton from '../../components/ListSkeleton';
import Modal from '../../components/Modal';
import SearchableSelect from '../../components/SearchableSelect';
import SearchInput from '../../components/SearchInput';
import showAlert from '../../utils/alert';
import { useQueryParamState } from '../../utils/useQueryParamState';
import { hasPermission } from '../../utils/access-control';

const blankQuestion = () => ({ text: '', options: ['', '', '', ''], correctOption: 0 });
const FIELD_CLASS =
  'mt-1.5 min-h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 py-2 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

/**
 * Halaman Manajemen Quiz akhir course untuk peran Admin dan Pengajar.
 */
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
  const [selectedCourses, setSelectedCourses] = useState(() => new Set());
  const [viewingQuizCourse, setViewingQuizCourse] = useState(null);
  const [viewingQuizDetails, setViewingQuizDetails] = useState(null);
  const [loadingQuizDetails, setLoadingQuizDetails] = useState(false);

  async function openQuizDetail(course) {
    setViewingQuizCourse(course);
    if (!course.quiz) {
      setViewingQuizDetails(null);
      return;
    }
    setLoadingQuizDetails(true);
    try {
      const res = await api(`/quizzes/${encodeURIComponent(course.course_code)}`);
      setViewingQuizDetails(res.quiz || null);
    } catch {
      setViewingQuizDetails(course.quiz);
    } finally {
      setLoadingQuizDetails(false);
    }
  }

  async function load() {
    try {
      const result = await api('/quizzes');
      setCourses(result.courses || []);
      setError('');
    } catch (loadError) {
      setError(loadError.message);
      showAlert.error('Gagal Memuat Daftar Quiz', loadError.message);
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

  const filtered = useMemo(
    () =>
      courses.filter((course) => {
        const matchesSearch = `${course.title} ${course.course_code} ${course.quiz?.title || ''}`
          .toLowerCase()
          .includes(search.trim().toLowerCase());
        if (!matchesSearch) return false;
        if (statusFilter === 'published') return course.quiz?.status === 'published';
        if (statusFilter === 'draft') return !course.quiz || course.quiz.status !== 'published';
        return true;
      }),
    [courses, search, statusFilter]
  );

  const quizPage = usePagination(filtered, 8);
  const filteredQuizzes = filtered.filter((course) => course.quiz);
  const selectedFilteredQuizzes = filteredQuizzes.filter((course) =>
    selectedCourses.has(String(course.course_code))
  );

  const summary = useMemo(() => {
    const withQuiz = courses.filter((c) => Boolean(c.quiz));
    const published = withQuiz.filter((c) => c.quiz?.status === 'published').length;
    const draft = withQuiz.filter((c) => c.quiz?.status !== 'published').length;
    const attempts = withQuiz.reduce((sum, c) => sum + Number(c.quiz?.attempt_count || 0), 0);
    return {
      coursesTotal: courses.length,
      published,
      draft,
      attempts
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
        filteredQuizzes.length > 0 &&
        filteredQuizzes.every((course) => next.has(String(course.course_code)));
      filteredQuizzes.forEach((course) =>
        allSelected
          ? next.delete(String(course.course_code))
          : next.add(String(course.course_code))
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
      danger: true
    });
    if (!confirmed) return;

    const maxViol = Number(editor.maxTabViolations ?? 3);
    if (!Number.isInteger(maxViol) || maxViol < 0 || maxViol > 20) {
      const msg = 'Batas maksimal peringatan pelanggaran harus bilangan bulat antara 0 sampai 20.';
      setError(msg);
      showAlert.warning('Batas Peringatan Tidak Valid', msg);
      return;
    }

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
            label: `${course.title} (${course.course_code})`
          }))
        })
      });
      setSelectedCourses(new Set());
      showAlert.success(
        'Penghapusan Masuk Antrean',
        `${result.total} quiz akan diproses satu per satu. Progress tersimpan jika halaman dimuat ulang.`
      );
    } catch (deleteError) {
      setError(deleteError.message);
      showAlert.error('Gagal Membuat Antrean Hapus', deleteError.message);
    } finally {
      setBusy(false);
    }
  }

  async function openEditor(course) {
    const maxViol = Number(editor.maxTabViolations ?? 3);
    if (!Number.isInteger(maxViol) || maxViol < 0 || maxViol > 20) {
      const msg = 'Batas maksimal peringatan pelanggaran harus bilangan bulat antara 0 sampai 20.';
      setError(msg);
      showAlert.warning('Batas Peringatan Tidak Valid', msg);
      return;
    }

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
              correctOption: Number(question.correct_option || 0)
            }))
          : [blankQuestion()]
      });
    } catch (openError) {
      setError(openError.message);
      showAlert.error('Quiz Tidak Dapat Dibuka', openError.message);
    } finally {
      setBusy(false);
    }
  }

  function updateQuestion(questionIndex, patch) {
    setEditor((current) => ({
      ...current,
      questions: current.questions.map((question, index) =>
        index === questionIndex ? { ...question, ...patch } : question
      )
    }));
  }

  function updateOption(questionIndex, optionIndex, value) {
    const question = editor.questions[questionIndex];
    updateQuestion(questionIndex, {
      options: question.options.map((option, index) => (index === optionIndex ? value : option))
    });
  }

  async function save(event) {
    event.preventDefault();
    if (!editor) return;
    if (
      editor.questions.some(
        (question) =>
          question.options.filter((option) => option.trim()).length < 2 ||
          question.correctOption >= question.options.length ||
          !question.options[question.correctOption]?.trim()
      )
    ) {
      const msg = 'Setiap pertanyaan perlu minimal dua opsi dan satu jawaban benar.';
      setError(msg);
      showAlert.warning('Quiz Belum Lengkap', msg);
      return;
    }

    const maxViol = Number(editor.maxTabViolations ?? 3);
    if (!Number.isInteger(maxViol) || maxViol < 0 || maxViol > 20) {
      const msg = 'Batas maksimal peringatan pelanggaran harus bilangan bulat antara 0 sampai 20.';
      setError(msg);
      showAlert.warning('Batas Peringatan Tidak Valid', msg);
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
            correctOption: question.correctOption
          }))
        })
      });
      setEditor(null);
      const saveMsg =
        'Quiz berhasil disimpan. Student hanya dapat mengerjakan satu kali setelah seluruh materi selesai.';
      setNotice(saveMsg);
      showAlert.success('Quiz Disimpan', saveMsg);
      await load();
    } catch (saveError) {
      setError(saveError.message);
      showAlert.error('Quiz Gagal Disimpan', saveError.message);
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
      danger: true
    });
    if (!confirmed) return;

    const maxViol = Number(editor.maxTabViolations ?? 3);
    if (!Number.isInteger(maxViol) || maxViol < 0 || maxViol > 20) {
      const msg = 'Batas maksimal peringatan pelanggaran harus bilangan bulat antara 0 sampai 20.';
      setError(msg);
      showAlert.warning('Batas Peringatan Tidak Valid', msg);
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api(`/quizzes/${encodeURIComponent(course.course_code)}`, {
        method: 'DELETE'
      });
      const delMsg = result.message || 'Quiz berhasil dihapus.';
      setNotice(delMsg);
      showAlert.success('Quiz Dihapus', delMsg);
      await load();
    } catch (removeError) {
      setError(removeError.message);
      showAlert.error('Quiz Gagal Dihapus', removeError.message);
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
        actions={
          <div className="flex w-full max-w-xl flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput
              wrapperClassName="flex-1"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onClear={() => setSearch('')}
              placeholder="Cari course atau judul quiz..."
              aria-label="Cari Course"
              className="h-10 w-full rounded-md border border-outline bg-surface-lowest pl-9 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <SearchableSelect
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              title="Filter Status Quiz"
              placeholder="Semua status"
              clearable={false}
              aria-label="Filter status quiz"
              className="h-10 w-full cursor-pointer rounded-md border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface outline-none transition focus:border-primary sm:w-48 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              options={[
                { value: 'all', label: 'Semua status' },
                { value: 'published', label: 'Quiz Terbit' },
                { value: 'draft', label: 'Draft / Belum Dibuat' }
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

      {/* Ringkasan Quiz */}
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
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          {notice}
        </div>
      )}

      <div id="quizzes-list" className="scroll-mt-20 space-y-4">
      {loading || quizPage.listLoading ? (
        <ListSkeleton variant="rows" count={4} />
      ) : filtered.length ? (
        <>
          {isAdmin && (
            <div className="dls-card-surface flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-sm text-on-surface-variant">
              <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  aria-label="Pilih semua quiz hasil filter"
                  disabled={!filteredQuizzes.length || busy}
                  checked={
                    filteredQuizzes.length > 0 &&
                    selectedFilteredQuizzes.length === filteredQuizzes.length
                  }
                  onChange={toggleAllFilteredQuizzes}
                  className="size-4 rounded accent-primary"
                />
                <span>Pilih semua quiz pada hasil filter ({filteredQuizzes.length})</span>
              </label>
              {selectedFilteredQuizzes.length > 0 && (
                <span className="ml-auto text-xs font-semibold text-primary">
                  {selectedFilteredQuizzes.length} dipilih
                </span>
              )}
            </div>
          )}

          <section className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3" aria-label="Daftar quiz per course">
            {quizPage.pagedItems.map((course) => {
              const quiz = course.quiz;
              const statusLabel =
                { published: 'Terbit', draft: 'Draft', inactive: 'Nonaktif' }[quiz?.status] ||
                'Belum dibuat';

              return (
                <article
                  key={course.course_code}
                  onClick={(e) => {
                    if (e.target.closest('button, a, input, select')) return;
                    openQuizDetail(course);
                  }}
                  title="Klik untuk melihat detail quiz course ini"
                  className="dls-card-surface dls-card-interactive flex min-w-0 cursor-pointer flex-col rounded-xl p-5"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      {isAdmin && quiz && (
                        <input
                          type="checkbox"
                          aria-label={`Pilih quiz ${course.title}`}
                          disabled={busy}
                          checked={selectedCourses.has(String(course.course_code))}
                          onChange={() => toggleCourseSelection(course.course_code)}
                          className="mt-1 size-4 shrink-0 rounded accent-primary"
                        />
                      )}
                      <div className="min-w-0">
                        <span className="inline-block rounded-md bg-surface-low px-2 py-0.5 font-mono text-[11px] font-bold text-on-surface-variant dark:bg-slate-800 dark:text-slate-300">
                          {course.course_code}
                        </span>
                        <h2 className="mt-1.5 truncate text-base font-bold text-on-surface">
                          {course.title}
                        </h2>
                      </div>
                    </div>
                    <StatusBadge status={quiz?.status || 'not_created'} label={statusLabel} dot />
                  </div>

                  {quiz ? (
                    <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-outline/40 bg-surface-low/60 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/50">
                      <div>
                        <span className="block text-muted">Judul Quiz</span>
                        <strong className="mt-1 block truncate text-sm text-on-surface">
                          {quiz.title || 'Tanpa judul'}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-muted">Soal · Percobaan</span>
                        <strong className="mt-1 block text-sm text-on-surface tabular-nums">
                          {quiz.question_count} soal · {quiz.attempt_count} student
                        </strong>
                      </div>
                      <div>
                        <span className="block text-muted">Nilai Kelulusan</span>
                        <strong className="mt-1 block text-sm text-primary tabular-nums">
                          {Number(quiz.passing_score).toLocaleString('id-ID')}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-muted">Terakhir Diubah</span>
                        <strong className="mt-1 block text-sm text-on-surface">
                          {quiz.updated_at
                            ? new Date(quiz.updated_at).toLocaleDateString('id-ID')
                            : '—'}
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 flex items-center gap-2 rounded-lg border border-dashed border-outline/60 bg-surface-low/40 p-4 text-xs text-muted dark:border-slate-700 dark:bg-slate-900/40">
                      <ClipboardCheck className="size-4 shrink-0" />
                      <span>Belum ada quiz untuk course ini. Klik Buat Quiz untuk memulai.</span>
                    </div>
                  )}

                  {canManageQuiz && (
                    <div className="mt-auto flex flex-wrap gap-2 pt-5">
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busy}
                        onClick={() => openEditor(course)}
                        icon={quiz ? <Pencil className="size-3.5" /> : <Plus className="size-3.5" />}
                      >
                        {quiz ? 'Edit Quiz' : 'Buat Quiz'}
                      </Button>
                      {quiz && (
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={busy}
                          onClick={() => removeQuiz(course)}
                          icon={<Trash2 className="size-3.5" />}
                        >
                          Hapus
                        </Button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </section>

          <Card noPadding className="overflow-hidden">
            <Pagination
              {...quizPage}
              onPageChange={quizPage.setPage}
              onPageSizeChange={quizPage.setPageSize}
              pageSizes={[8, 16, 32]}
            />
          </Card>
        </>
      ) : (
        <Card className="py-10 text-center text-sm text-muted">
          {courses.length
            ? 'Tidak ada course yang cocok dengan pencarian.'
            : 'Belum ada course yang dapat Anda kelola.'}
        </Card>
      )}
      </div>

      {/* Modal Editor Quiz */}
      {editor && (
        <div
          className="dls-modal-backdrop fixed inset-0 z-50 grid place-items-center overflow-y-auto p-3 sm:p-6"
          onClick={(event) => {
            if (event.target === event.currentTarget) setEditor(null);
          }}
        >
          <form
            onSubmit={save}
            role="dialog"
            aria-modal="true"
            aria-labelledby="quiz-editor-title"
            data-persist-form={!editor.quizId ? 'true' : undefined}
            data-no-persist={editor.quizId ? 'true' : undefined}
            className="dls-modal-panel my-auto flex max-h-[92dvh] min-h-[60vh] w-full max-w-5xl flex-col overflow-hidden"
          >
            <header className="sticky top-0 z-10 flex shrink-0 items-start justify-between gap-3 border-b border-[#EBECEF] bg-white px-6 py-4 sm:px-7 sm:py-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="min-w-0">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-primary dark:text-red-400">
                  {editor.course.course_code} · {editor.course.title}
                </p>
                <h2 id="quiz-editor-title" className="mt-1 text-[18px] font-semibold tracking-[-0.015em] text-[#1E2329] sm:text-[19px] dark:text-slate-100">
                  {editor.quizId ? 'Edit Quiz Course' : 'Buat Quiz Course'}
                </h2>
                <p className="mt-1 text-[12.5px] text-[#6B7280] dark:text-slate-400">
                  Tambahkan pertanyaan dan tandai satu opsi sebagai jawaban yang benar.
                </p>
              </div>
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={() => setEditor(null)}
                className="-mr-1 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#8C939F] transition hover:bg-[#F3F4F6] hover:text-[#111827] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                aria-label="Tutup form quiz"
              >
                <X className="size-[18px]" strokeWidth={1.75} />
              </button>
            </header>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 sm:px-7 sm:py-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="text-xs font-bold text-on-surface-variant">
                  Judul Quiz *
                  <input
                    required
                    minLength="2"
                    maxLength="200"
                    value={editor.title}
                    onChange={(event) => setEditor({ ...editor, title: event.target.value })}
                    placeholder="Contoh: Evaluasi akhir course"
                    className={FIELD_CLASS}
                  />
                </label>

                <label className="text-xs font-bold text-on-surface-variant">
                  Nilai Kelulusan (0–100) *
                  <input
                    required
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={editor.passingScore}
                    onChange={(event) =>
                      setEditor({ ...editor, passingScore: event.target.value })
                    }
                    className={FIELD_CLASS}
                  />
                </label>

                <label className="text-xs font-bold text-on-surface-variant">
                  Maks. Peringatan Pelanggaran (0–20)
                  <input
                    required
                    type="number"
                    min="0"
                    max="20"
                    step="1"
                    value={editor.maxTabViolations === '' ? '' : (editor.maxTabViolations ?? 3)}
                    onChange={(event) => {
                      const raw = event.target.value;
                      setEditor({
                        ...editor,
                        maxTabViolations: raw === '' ? '' : Math.trunc(Number(raw))
                      });
                    }}
                    onBlur={() => {
                      const cur = Number(editor.maxTabViolations);
                      const clean =
                        editor.maxTabViolations === '' || !Number.isFinite(cur)
                          ? 3
                          : Math.max(0, Math.min(20, Math.trunc(cur)));
                      setEditor((prev) => (prev ? { ...prev, maxTabViolations: clean } : prev));
                    }}
                    className={FIELD_CLASS}
                  />
                  <span className="mt-1 block text-[11px] font-normal text-muted">
                    Mencakup pindah tab, buka window/aplikasi lain, split layar, DevTools &amp; copy.
                  </span>
                </label>
              </div>

              <label className="block text-xs font-bold text-on-surface-variant">
                Petunjuk Pengerjaan
                <textarea
                  maxLength="2000"
                  rows="3"
                  value={editor.description}
                  onChange={(event) => setEditor({ ...editor, description: event.target.value })}
                  placeholder="Jelaskan aturan mengerjakan quiz"
                  className={FIELD_CLASS}
                />
              </label>

              <label className="block text-xs font-bold text-on-surface-variant">
                Status Quiz
                <select
                  value={editor.status}
                  onChange={(event) => setEditor({ ...editor, status: event.target.value })}
                  className={FIELD_CLASS}
                >
                  <option value="draft">Draft — belum tersedia untuk Student</option>
                  <option value="published">
                    Terbit — tersedia setelah semua materi selesai
                  </option>
                </select>
              </label>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-on-surface">
                    Daftar Pertanyaan ({editor.questions.length})
                  </h3>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={editor.questions.length >= 100}
                    icon={<Plus className="size-4" />}
                    onClick={() =>
                      setEditor({
                        ...editor,
                        questions: [...editor.questions, blankQuestion()]
                      })
                    }
                  >
                    Tambah Pertanyaan
                  </Button>
                </div>

                {editor.questions.map((question, questionIndex) => (
                  <section
                    key={questionIndex}
                    className="rounded-xl border border-outline/50 bg-surface-low/30 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/40"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h4 className="text-sm font-bold text-on-surface">
                        Pertanyaan {questionIndex + 1}
                      </h4>
                      <Button
                        type="button"
                        size="xs"
                        variant="danger"
                        disabled={editor.questions.length <= 1}
                        icon={<Trash2 className="size-3.5" />}
                        onClick={() =>
                          setEditor({
                            ...editor,
                            questions: editor.questions.filter(
                              (_, index) => index !== questionIndex
                            )
                          })
                        }
                      >
                        Hapus Soal
                      </Button>
                    </div>

                    <label className="mt-3 block text-xs font-semibold text-on-surface-variant">
                      Teks Pertanyaan *
                      <textarea
                        required
                        minLength="2"
                        maxLength="2000"
                        rows="3"
                        value={question.text}
                        onChange={(event) =>
                          updateQuestion(questionIndex, { text: event.target.value })
                        }
                        placeholder="Tulis pertanyaan dengan jelas..."
                        className={FIELD_CLASS}
                      />
                    </label>

                    <fieldset className="mt-4 space-y-2">
                      <legend className="mb-2 text-xs font-semibold text-on-surface-variant">
                        Opsi Jawaban{' '}
                        <span className="font-normal text-muted">(tandai jawaban benar)</span>
                      </legend>

                      {question.options.map((option, optionIndex) => (
                        <div key={optionIndex} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={`correct-${questionIndex}`}
                            checked={question.correctOption === optionIndex}
                            onChange={() =>
                              updateQuestion(questionIndex, { correctOption: optionIndex })
                            }
                            className="size-4 shrink-0 accent-primary"
                            aria-label={`Tandai opsi ${optionIndex + 1} sebagai jawaban benar`}
                          />
                          <input
                            required
                            minLength="1"
                            maxLength="500"
                            value={option}
                            onChange={(event) =>
                              updateOption(questionIndex, optionIndex, event.target.value)
                            }
                            placeholder={`Opsi ${optionIndex + 1}`}
                            className="min-h-9 min-w-0 flex-1 rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            data-dls-action-ignore="true"
                            disabled={question.options.length <= 2}
                            onClick={() =>
                              updateQuestion(questionIndex, {
                                options: question.options.filter(
                                  (_, index) => index !== optionIndex
                                ),
                                correctOption:
                                  question.correctOption === optionIndex
                                    ? 0
                                    : question.correctOption > optionIndex
                                      ? question.correctOption - 1
                                      : question.correctOption
                              })
                            }
                            className="grid size-9 shrink-0 place-items-center rounded-md border border-outline/60 text-muted hover:bg-surface-low disabled:opacity-40 dark:border-slate-700"
                            aria-label={`Hapus opsi ${optionIndex + 1}`}
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      ))}

                      {question.options.length < 6 && (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          icon={<Plus className="size-3.5" />}
                          onClick={() =>
                            updateQuestion(questionIndex, {
                              options: [...question.options, '']
                            })
                          }
                        >
                          Tambah Opsi
                        </Button>
                      )}
                    </fieldset>
                  </section>
                ))}
              </div>
            </div>

            <footer className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-outline/40 bg-surface-low/60 px-6 py-4 sm:flex-row sm:justify-end dark:border-slate-800 dark:bg-slate-800/60">
              <Button type="button" variant="outline" onClick={() => setEditor(null)}>
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={busy}
                loading={busy}
                icon={<Save className="size-4" />}
              >
                Simpan Quiz
              </Button>
            </footer>
          </form>
        </div>
      )}

      {/* Modal Detail Quiz Course */}
      {viewingQuizCourse && (
        <Modal
          isOpen={Boolean(viewingQuizCourse)}
          onClose={() => {
            setViewingQuizCourse(null);
            setViewingQuizDetails(null);
          }}
          title="Detail Quiz Course"
          maxWidth="3xl"
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 rounded-lg border border-outline/40 bg-surface-low p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="min-w-0">
                <span className="inline-block rounded-md bg-surface-container px-2 py-0.5 font-mono text-xs font-bold text-on-surface-variant">
                  {viewingQuizCourse.course_code}
                </span>
                <h4 className="mt-1.5 font-bold text-on-surface">
                  {viewingQuizCourse.title}
                </h4>
                {viewingQuizCourse.quiz?.title && (
                  <p className="mt-0.5 text-xs text-muted">
                    Judul: <span className="font-semibold text-on-surface">{viewingQuizCourse.quiz.title}</span>
                  </p>
                )}
              </div>
              <StatusBadge
                status={viewingQuizCourse.quiz?.status || 'not_created'}
                label={
                  { published: 'Terbit', draft: 'Draft', inactive: 'Nonaktif' }[viewingQuizCourse.quiz?.status] ||
                  'Belum Dibuat'
                }
                dot
              />
            </div>

            {viewingQuizCourse.quiz ? (
              <>
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-outline/40 bg-surface-low p-3.5 text-xs sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-800/40">
                  <div>
                    <span className="text-muted">Nilai Kelulusan</span>
                    <strong className="mt-0.5 block font-mono text-sm font-bold text-primary">
                      {Number(viewingQuizCourse.quiz.passing_score || 75).toLocaleString('id-ID')}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted">Jumlah Soal</span>
                    <strong className="mt-0.5 block font-mono text-sm font-bold text-on-surface">
                      {viewingQuizCourse.quiz.question_count ?? 0} soal
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted">Total Dikerjakan</span>
                    <strong className="mt-0.5 block font-mono text-sm font-bold text-on-surface">
                      {viewingQuizCourse.quiz.attempt_count ?? 0} peserta
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted">Terakhir Diperbarui</span>
                    <strong className="mt-0.5 block text-xs font-semibold text-on-surface">
                      {viewingQuizCourse.quiz.updated_at
                        ? new Date(viewingQuizCourse.quiz.updated_at).toLocaleDateString('id-ID')
                        : '—'}
                    </strong>
                  </div>
                </div>

                {viewingQuizDetails?.description && (
                  <div>
                    <span className="text-xs font-semibold text-muted">Petunjuk / Deskripsi:</span>
                    <p className="mt-1 rounded-lg border border-outline/40 bg-white p-3 text-xs leading-relaxed text-on-surface dark:border-slate-800 dark:bg-slate-900">
                      {viewingQuizDetails.description}
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Daftar Pertanyaan ({viewingQuizDetails?.questions?.length || viewingQuizCourse.quiz.question_count || 0})
                    </span>
                    {loadingQuizDetails && (
                      <span className="text-xs text-muted">Memuat pertanyaan...</span>
                    )}
                  </div>

                  {loadingQuizDetails ? (
                    <div className="space-y-2 py-4">
                      {[1, 2].map((idx) => (
                        <div key={idx} className="h-16 animate-pulse rounded-lg bg-surface-container" />
                      ))}
                    </div>
                  ) : viewingQuizDetails?.questions?.length ? (
                    <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
                      {viewingQuizDetails.questions.map((q, qIdx) => (
                        <div
                          key={qIdx}
                          className="rounded-lg border border-outline/40 bg-surface-low/80 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                        >
                          <p className="font-semibold text-on-surface">
                            <span className="text-primary font-bold">#{qIdx + 1}. </span>
                            {q.text}
                          </p>
                          <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {(Array.isArray(q.options) ? q.options : []).map((opt, oIdx) => {
                              const isCorrect = Number(q.correct_option) === oIdx;
                              return (
                                <div
                                  key={oIdx}
                                  className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs ${
                                    isCorrect
                                      ? 'border border-emerald-300 bg-emerald-50 font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                                      : 'border border-outline/30 bg-white text-muted dark:border-slate-700 dark:bg-slate-900'
                                  }`}
                                >
                                  <span className="font-mono font-bold">
                                    {String.fromCharCode(65 + oIdx)}.
                                  </span>
                                  <span className="truncate">{opt}</span>
                                  {isCorrect && (
                                    <CheckCircle2 className="ml-auto size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-outline/60 p-4 text-center text-xs text-muted">
                      Rincian butir soal belum dimuat. Buka editor untuk meninjau opsi soal.
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="rounded-lg border border-dashed border-outline/60 p-6 text-center text-sm text-muted">
                <ClipboardCheck className="mx-auto size-8 text-muted/60" />
                <p className="mt-2 font-medium">Belum ada quiz yang dikonfigurasi untuk course ini.</p>
                <p className="mt-0.5 text-xs">Klik tombol Buat Quiz untuk membuat soal evaluasi bagi peserta.</p>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-outline/40 pt-3 dark:border-slate-800">
              {canManageQuiz && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={viewingQuizCourse.quiz ? <Pencil className="size-3.5" /> : <Plus className="size-3.5" />}
                  onClick={() => {
                    const c = viewingQuizCourse;
                    setViewingQuizCourse(null);
                    setViewingQuizDetails(null);
                    openEditor(c);
                  }}
                >
                  {viewingQuizCourse.quiz ? 'Edit Quiz' : 'Buat Quiz'}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setViewingQuizCourse(null);
                  setViewingQuizDetails(null);
                }}
              >
                Tutup
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
