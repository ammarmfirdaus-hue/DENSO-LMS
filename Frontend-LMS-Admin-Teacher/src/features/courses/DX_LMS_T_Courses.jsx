import PropTypes from 'prop-types';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { BookOpen, Download, FileCheck2, Layers, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import Button from '../../components/Button';
import useAutoClear from '../../hooks/useAutoClear';
import Card from '../../components/Card';
import ListFilterBar from '../../components/ListFilterBar';
import ListSkeleton from '../../components/ListSkeleton';
import PageHeader from '../../components/PageHeader';
import Pagination, { usePagination } from '../../components/Pagination';
import StatCard from '../../components/StatCard';
import { hasPermission } from '../../utils/access-control';
import showAlert from '../../utils/alert';
import { useQueryParamState } from '../../hooks/useQueryParamState';
import { useQueueRefresh } from '../../hooks/useQueueRefresh';
import CourseCatalogCard from './components/courses-page/CourseCatalogCard';
import { exportCoursesExcel } from './services/exportCoursesExcel';

function CoursesCatalogContent({ listLoading, coursesLength, pagedItems, cardProps }) {
  if (listLoading) return <ListSkeleton variant="cards" count={6} />;
  if (pagedItems.length) {
    return (
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {pagedItems.map((course) => (
          <CourseCatalogCard
            key={course.course_id}
            course={course}
            trainers={cardProps.trainers}
            assignments={cardProps.assignments}
            setAssignments={cardProps.setAssignments}
            canAssignTrainer={cardProps.canAssignTrainer}
            isAdmin={cardProps.isAdmin}
            busy={cardProps.busy}
            selected={cardProps.selectedCourses.has(String(course.course_id))}
            onToggleSelect={cardProps.toggleCourseSelect}
            onAssignTrainer={cardProps.assignTrainer}
            onDeleteCourse={cardProps.deleteCourse}
          />
        ))}
      </div>
    );
  }
  const emptyTitle = coursesLength
    ? 'Tidak ada kursus yang cocok dengan pencarian atau filter kategori.'
    : 'Belum ada kursus yang terdaftar untuk akun ini.';
  return (
    <Card className="w-full border-dashed text-center">
      <div className="flex w-full flex-col items-center justify-center py-8 text-center text-muted">
        <BookOpen className="mb-3 size-10 opacity-40" />
        <p className="text-sm font-medium text-on-surface">{emptyTitle}</p>
        <p className="mt-1 text-xs text-muted">Coba ubah kata kunci pencarian atau pilih kategori lain.</p>
      </div>
    </Card>
  );
}

CoursesCatalogContent.propTypes = {
  listLoading: PropTypes.bool,
  coursesLength: PropTypes.number.isRequired,
  pagedItems: PropTypes.array.isRequired,
  cardProps: PropTypes.object.isRequired,
};

// Course catalog management page with review-status filtering, trainer assignment, and admin deletion.
export default function CoursesPage() {
  const user = useOutletContext();
  const isAdmin = user?.role === 'admin';
  const canCreateCourse = hasPermission(user, 'courses.create');
  const canAssignTrainer = hasPermission(user, 'courses.assign_trainer');
  const [courses, setCourses] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [assignments, setAssignments] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useAutoClear(notice, setNotice);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedCourses, setSelectedCourses] = useState(() => new Set());
  const [courseSearch, setCourseSearch] = useState('');
  const deferredCourseSearch = useDeferredValue(courseSearch);
  const [, setSearchParams] = useSearchParams();
  const [category, setCategory] = useQueryParamState('category', 'all');
  const [reviewStatusFilter, setReviewStatusFilter] = useQueryParamState('reviewStatus', 'all');

  const reviewCounts = useMemo(() => {
    const counts = {
      all: courses.length,
      published: 0,
      pending_review: 0,
      approved: 0,
      revision_requested: 0,
      draft: 0,
    };
    for (const c of courses) {
      const st = c.review_status || 'draft';
      if (st === 'published') counts.published += 1;
      else if (st === 'pending_review' || st === 'pending_admin') counts.pending_review += 1;
      else if (st === 'approved') counts.approved += 1;
      else if (st === 'revision_requested') counts.revision_requested += 1;
      else counts.draft += 1;
    }
    return counts;
  }, [courses]);

  const filteredCourses = useMemo(
    () =>
      courses.filter((course) => {
        const isOptionalFilter = category === 'Pilihan' || category === 'Opsional';
        const isOptionalCourse = course.category === 'Pilihan' || course.category === 'Opsional';
        const categoryMatch =
          category === 'all' || course.category === category || (isOptionalFilter && isOptionalCourse);
        const courseRev = course.review_status || 'draft';
        const reviewMatch =
          reviewStatusFilter === 'all' ||
          courseRev === reviewStatusFilter ||
          (reviewStatusFilter === 'pending_review' && courseRev === 'pending_admin');
        return (
          categoryMatch &&
          reviewMatch &&
          `${course.course_code} ${course.title} ${course.description || ''} ${course.assigned_trainer_name || ''} ${course.reviewer_name || ''}`
            .toLowerCase()
            .includes(deferredCourseSearch.trim().toLowerCase())
        );
      }),
    [courses, category, reviewStatusFilter, deferredCourseSearch]
  );

  const coursePage = usePagination(filteredCourses, 25);

  const summary = useMemo(
    () => ({
      total: courses.length,
      mandatoryCount: courses.filter((c) => c.category === 'Wajib').length,
      totalSessions: courses.reduce((acc, c) => acc + Number(c.session_count || 0), 0),
      totalMaterials: courses.reduce((acc, c) => acc + Number(c.material_count || 0), 0),
    }),
    [courses]
  );

  const loadSeqRef = useRef(0);

  const applyCoursesResult = useCallback((courseResult, trainerResult) => {
    const nextCourses = courseResult.courses || [];
    setCourses(nextCourses);
    const validIds = new Set(nextCourses.map((c) => String(c.course_id)));
    setSelectedCourses((prev) => {
      const next = new Set([...prev].filter((cid) => validIds.has(cid)));
      return next.size === prev.size ? prev : next;
    });
    if (trainerResult) setTrainers(trainerResult.trainers || []);
    setError('');
  }, []);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      const seq = ++loadSeqRef.current;
      if (!silent) setLoading(true);
      try {
        const courseResult = await api('/dashboard/courses');
        if (seq !== loadSeqRef.current) return;
        const trainerResult = canAssignTrainer ? await api('/material-workflow/trainers') : null;
        if (seq !== loadSeqRef.current) return;
        applyCoursesResult(courseResult, trainerResult);
      } catch (e) {
        if (seq !== loadSeqRef.current) return;
        if (!silent) {
          setError(e.message);
          void showAlert.error('Gagal Memuat Daftar Kursus', e.message);
        }
      } finally {
        setLoading(false);
      }
    },
    [canAssignTrainer, applyCoursesResult]
  );

  useEffect(() => {
    const seq = ++loadSeqRef.current;
    let active = true;
    void (async () => {
      try {
        const courseResult = await api('/dashboard/courses');
        if (!active || seq !== loadSeqRef.current) return;
        const trainerResult = canAssignTrainer ? await api('/material-workflow/trainers') : null;
        if (!active || seq !== loadSeqRef.current) return;
        applyCoursesResult(courseResult, trainerResult);
      } catch (e) {
        if (!active || seq !== loadSeqRef.current) return;
        setError(e.message);
        void showAlert.error('Gagal Memuat Daftar Kursus', e.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [canAssignTrainer, applyCoursesResult]);

  useQueueRefresh(
    useCallback(() => load({ silent: true }), [load]),
    { includeItemSettled: true }
  );

  const selectedFilteredCourses = useMemo(
    () => filteredCourses.filter((c) => selectedCourses.has(String(c.course_id))),
    [filteredCourses, selectedCourses]
  );

  function toggleCourseSelect(courseId) {
    const key = String(courseId);
    setSelectedCourses((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleSelectAllFiltered() {
    setSelectedCourses((prev) => {
      const next = new Set(prev);
      const allSelected = filteredCourses.length > 0 && filteredCourses.every((c) => next.has(String(c.course_id)));
      filteredCourses.forEach((c) => (allSelected ? next.delete(String(c.course_id)) : next.add(String(c.course_id))));
      return next;
    });
  }

  async function deleteSelectedCourses() {
    if (!isAdmin || !selectedFilteredCourses.length) return;
    const count = selectedFilteredCourses.length;
    const confirmed = await showAlert.confirm({
      title: `Hapus ${count} Course Permanen?`,
      text: `${count} course terpilih beserta seluruh sesi, materi, quiz, forum, dan progres terkait akan diproses dalam antrean hapus di latar belakang.`,
      confirmText: `Proses ${count} Course`,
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
          items: selectedFilteredCourses.map((c) => ({
            kind: 'course',
            courseId: c.course_id,
            courseCode: c.course_code,
            label: `${c.title} (${c.course_code})`,
          })),
        }),
      });
      setSelectedCourses(new Set());
      void showAlert.success(
        'Penghapusan Masuk Antrean',
        `Antrean #${result?.jobId || '-'} memproses penghapusan ${result?.total || count} course secara bertahap dan real-time.`
      );
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Membuat Antrean Hapus', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function assignTrainer(course) {
    setBusy(true);
    setError('');
    try {
      await api(`/courses/${course.course_id}/trainer`, {
        method: 'PUT',
        body: JSON.stringify({ trainerNpk: assignments[course.course_id] ?? course.assigned_trainer_npk ?? '' }),
      });
      setNotice('Teacher kursus berhasil diperbarui.');
      void showAlert.success(
        'Teacher Berhasil Ditugaskan',
        `Penugasan teacher untuk kursus "${course.title}" telah diperbarui.`
      );
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menugaskan Teacher', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteCourse(course) {
    if (!isAdmin) return;
    const learnerCount = Number(course.active_learners_count || 0) + Number(course.completed_learners_count || 0);
    const learnerHint =
      learnerCount > 0
        ? ` Saat ini terdapat ${learnerCount} student terdaftar yang memiliki progres/nilai pada kursus ini.`
        : '';
    const confirmed = await showAlert.confirm({
      title: 'Hapus Kursus Permanen?',
      text: `Course "${course.title}" (${course.course_code}) beserta seluruh sesi, materi, soal Pretest/Quiz/Post Test, forum, dan data enrollment terkait akan dihapus permanen.${learnerHint} Tindakan ini tidak dapat dibatalkan.`,
      confirmText: 'Ya, Hapus Kursus',
      cancelText: 'Batal',
      danger: true,
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    try {
      await api(`/courses/${course.public_id || course.course_id}`, { method: 'DELETE' });
      setNotice(`Course "${course.title}" (${course.course_code}) berhasil dihapus.`);
      void showAlert.success(
        'Course Dihapus',
        `Course "${course.title}" (${course.course_code}) telah dihapus permanen dari sistem.`
      );
      await load();
    } catch (e) {
      setError(e.message);
      void showAlert.error('Gagal Menghapus Course', e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Manajemen Pembelajaran"
        title="Manajemen Kursus"
        description="Katalog kursus, trainer, sesi, dan status review."
        onRefresh={() => load()}
        refreshing={loading}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<Download className="size-4" />}
              onClick={() =>
                exportCoursesExcel(selectedFilteredCourses.length ? selectedFilteredCourses : filteredCourses, {
                  selectedOnly: selectedFilteredCourses.length > 0,
                })
              }
              disabled={loading || !filteredCourses.length}
            >
              {selectedFilteredCourses.length ? `Export Terpilih (${selectedFilteredCourses.length})` : 'Export Excel'}
            </Button>
            {canCreateCourse && (
              <Link
                to="/courses/new"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-primary-container"
              >
                <Plus className="size-4" />
                Buat Kursus Baru
              </Link>
            )}
            <span className="inline-flex items-center gap-2 rounded-lg border border-outline/60 bg-surface-lowest px-3.5 py-2 text-xs font-semibold text-on-surface-variant dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#dedede]">
              <BookOpen className="size-3.5 text-primary" />
              Total {courses.length} kursus terdaftar
            </span>
          </div>
        }
      />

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

      <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Total Kursus"
          to="/courses#courses-list"
          value={summary.total}
          icon={<BookOpen className="size-5" />}
          tone="secondary"
          subtext="Seluruh kursus aktif di katalog"
          loading={loading}
        />
        <StatCard
          label="Kategori Wajib"
          to="/courses?category=Wajib#courses-list"
          value={summary.mandatoryCount}
          icon={<ShieldCheck className="size-5" />}
          tone="primary"
          subtext="Kurikulum pelatihan wajib"
          loading={loading}
        />
        <StatCard
          label="Total Sesi"
          to="/courses#courses-list"
          value={summary.totalSessions}
          icon={<Layers className="size-5" />}
          tone="info"
          subtext="Pertemuan di semua kursus"
          loading={loading}
        />
        <StatCard
          label="Materi Terbit"
          to="/courses#courses-list"
          value={summary.totalMaterials}
          icon={<FileCheck2 className="size-5" />}
          tone="tertiary"
          subtext="Siap diakses oleh peserta"
          loading={loading}
        />
      </section>

      <section id="courses-list" className="scroll-mt-20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-on-surface">Katalog Kursus</h2>
            <p className="text-xs text-muted">
              Menampilkan {filteredCourses.length} dari {courses.length} kursus yang tersedia.
            </p>
          </div>
          {isAdmin && filteredCourses.length > 0 && (
            <button
              type="button"
              data-dls-action-ignore="true"
              disabled={busy}
              onClick={toggleSelectAllFiltered}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary disabled:opacity-50 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
            >
              {selectedFilteredCourses.length === filteredCourses.length && filteredCourses.length > 0
                ? 'Batal Pilih Semua'
                : `Pilih Semua (${filteredCourses.length})`}
            </button>
          )}
        </div>

        {isAdmin && selectedFilteredCourses.length > 0 && (
          <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50/90 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-red-900/70 dark:bg-red-950/35">
            <p className="text-sm font-medium text-red-900 dark:text-red-200">
              {selectedFilteredCourses.length} course dipilih untuk dihapus lewat antrean.
            </p>
            <Button
              type="button"
              variant="danger"
              size="sm"
              icon={<Trash2 className="size-4" />}
              disabled={busy}
              onClick={deleteSelectedCourses}
              className="w-full sm:w-auto"
            >
              Hapus Terpilih ({selectedFilteredCourses.length})
            </Button>
          </div>
        )}

        <div className="flex w-full items-center gap-1.5 overflow-x-auto pb-1 hide-scrollbar sm:flex-wrap sm:overflow-visible sm:pb-0">
          {[
            { id: 'all', label: 'Semua', count: reviewCounts.all },
            { id: 'published', label: 'Dipublikasikan', count: reviewCounts.published },
            { id: 'pending_review', label: 'Menunggu Review', count: reviewCounts.pending_review },
            { id: 'approved', label: 'Disetujui Reviewer', count: reviewCounts.approved },
            { id: 'revision_requested', label: 'Perlu Revisi', count: reviewCounts.revision_requested },
            { id: 'draft', label: 'Draft', count: reviewCounts.draft },
          ].map((tab) => {
            const active = reviewStatusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-dls-action-ignore="true"
                onClick={() => setReviewStatusFilter(tab.id)}
                className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:min-h-0 sm:px-2.5 sm:py-1.5 ${
                  active
                    ? 'bg-primary text-white shadow-sm'
                    : 'border border-outline/50 bg-surface-lowest text-on-surface hover:border-outline dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#b8b8b8]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${active ? 'bg-black/25 text-white' : 'bg-surface-low text-muted dark:bg-[#242424] dark:text-[#8f8f8f]'}`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <ListFilterBar
          search={courseSearch}
          onSearch={setCourseSearch}
          placeholder="Cari kode kursus, judul, deskripsi, atau teacher..."
          filter={category === 'Pilihan' ? 'Opsional' : category}
          onFilter={setCategory}
          label="Filter kategori"
          hasActiveFilters={Boolean(courseSearch) || category !== 'all' || reviewStatusFilter !== 'all'}
          onReset={() => {
            setCourseSearch('');
            setSearchParams(
              (prev) => {
                const next = new URLSearchParams(prev);
                next.delete('category');
                next.delete('reviewStatus');
                return next;
              },
              { replace: true }
            );
          }}
          options={[
            { value: 'all', label: 'Semua Kategori' },
            { value: 'Wajib', label: 'Mandatory (Wajib)' },
            { value: 'Opsional', label: 'Opsional (Catalog)' },
          ]}
        />

        {Boolean(filteredCourses.length) && (
          <Card noPadding className="overflow-hidden">
            <Pagination
              position="top"
              {...coursePage}
              onPageChange={coursePage.setPage}
              onPageSizeChange={coursePage.setPageSize}
              pageSizes={[25, 50, 100, 200]}
            />
          </Card>
        )}

        <CoursesCatalogContent
          listLoading={loading || coursePage.listLoading}
          coursesLength={courses.length}
          pagedItems={filteredCourses.length ? coursePage.pagedItems : []}
          cardProps={{
            trainers,
            assignments,
            setAssignments,
            canAssignTrainer,
            isAdmin,
            busy,
            selectedCourses,
            toggleCourseSelect,
            assignTrainer,
            deleteCourse,
          }}
        />

        <Card noPadding className="overflow-hidden">
          <Pagination
            {...coursePage}
            onPageChange={coursePage.setPage}
            onPageSizeChange={coursePage.setPageSize}
            pageSizes={[25, 50, 100, 200]}
          />
        </Card>
      </section>
    </div>
  );
}
