import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  FileCheck2,
  ImagePlus,
  Layers,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  X
} from 'lucide-react';
import { api, resolveCourseThumbnailUrl } from '../../api/client';
import ListFilterBar from '../../components/ListFilterBar';
import ListSkeleton from '../../components/ListSkeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import PageHeader from '../../components/PageHeader';
import StatCard from '../../components/StatCard';
import Card from '../../components/Card';
import Button from '../../components/Button';
import SearchableSelect from '../../components/SearchableSelect';
import StatusBadge from '../../components/StatusBadge';
import ProgressiveImage from '../../components/ProgressiveImage';
import showAlert from '../../utils/alert';
import { compressImageToWebP } from '../../utils/compress-forum-image';
import { useQueryParamState } from '../../utils/useQueryParamState';
import { hasPermission } from '../../utils/access-control';
import {
  getCourseCategoryLabel,
  getCourseReviewBadgeStatus,
  getCourseReviewLabel
} from '../../utils/course-status';

const FIELD_CLASS =
  'h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

/**
 * Halaman Manajemen Course untuk peran Admin dan Pengajar.
 * Menyediakan katalog, pembuatan course baru, serta penugasan trainer.
 */
export default function CoursesPage() {
  const user = useOutletContext();
  const isAdmin = user?.role === 'admin';
  const canCreateCourse = hasPermission(user, 'courses.create');
  const canAssignTrainer = hasPermission(user, 'courses.assign_trainer');
  const canUploadCover = hasPermission(user, 'courses.manage_cover');
  const [courses, setCourses] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [assignments, setAssignments] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [courseSearch, setCourseSearch] = useState('');
  const [, setSearchParams] = useSearchParams();
  const [category, setCategory] = useQueryParamState('category', 'all');
  const [reviewStatusFilter, setReviewStatusFilter] = useQueryParamState('reviewStatus', 'all');
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState('');
  const coverInputRef = useRef(null);

  useEffect(() => {
    return () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    };
  }, [coverPreview]);

  async function handleSelectCover(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type)) {
      showAlert.error('Format Tidak Didukung', 'Pilih file gambar JPG, PNG, GIF, atau WebP.');
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showAlert.error('Ukuran Terlalu Besar', 'Ukuran foto sampul maksimal 5 MB.');
      event.target.value = '';
      return;
    }
    const optimized = await compressImageToWebP(file);
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(optimized);
    setCoverPreview(URL.createObjectURL(optimized));
  }

  function clearSelectedCover() {
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(null);
    setCoverPreview('');
    if (coverInputRef.current) coverInputRef.current.value = '';
  }

  const reviewCounts = useMemo(() => {
    const counts = {
      all: courses.length,
      published: 0,
      pending_review: 0,
      approved: 0,
      revision_requested: 0,
      draft: 0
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
      courses.filter(
        (course) => {
          const isOptionalFilter = category === 'Pilihan' || category === 'Opsional';
          const isOptionalCourse = course.category === 'Pilihan' || course.category === 'Opsional';
          const categoryMatch =
            category === 'all' ||
            course.category === category ||
            (isOptionalFilter && isOptionalCourse);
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
              .includes(courseSearch.trim().toLowerCase())
          );
        }
      ),
    [courses, category, reviewStatusFilter, courseSearch]
  );

  const coursePage = usePagination(filteredCourses, 9);

  const summary = useMemo(() => {
    const mandatoryCount = courses.filter((c) => c.category === 'Wajib').length;
    const totalSessions = courses.reduce((acc, c) => acc + Number(c.session_count || 0), 0);
    const totalMaterials = courses.reduce((acc, c) => acc + Number(c.material_count || 0), 0);
    return {
      total: courses.length,
      mandatoryCount,
      totalSessions,
      totalMaterials
    };
  }, [courses]);

  async function load() {
    setLoading(true);
    try {
      const courseResult = await api('/dashboard/courses');
      setCourses(courseResult.courses || []);
      if (canAssignTrainer) {
        const trainerResult = await api('/material-workflow/trainers');
        setTrainers(trainerResult.trainers || []);
      }
      setError('');
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Memuat Daftar Course', e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function createCourse(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError('');
    try {
      const created = await api('/courses', { method: 'POST', body: JSON.stringify(values) });
      let uploadWarning = '';
      if (coverFile && created?.course?.course_id) {
        try {
          const fd = new FormData();
          fd.append('thumbnail', coverFile);
          await api(`/courses/${created.course.course_id}/thumbnail`, { method: 'POST', body: fd });
        } catch (uploadErr) {
          uploadWarning = uploadErr.message;
        }
      }
      form.reset();
      clearSelectedCover();
      if (uploadWarning) {
        setNotice(`Course dibuat, namun sampul gagal diunggah (${uploadWarning}). Anda dapat mengunggah ulang dari Detail Course.`);
        showAlert.warning(
          'Course Dibuat Tanpa Sampul',
          `Course "${values.title}" telah dibuat, tetapi foto sampul gagal diunggah: ${uploadWarning}`
        );
      } else {
        setNotice('Course berhasil dibuat. Buka detail course untuk menambah sesi dan materi.');
        showAlert.success(
          'Course Berhasil Dibuat',
          `Course "${values.title}" telah dibuat. Buka detail course untuk menambahkan sesi dan materi.`
        );
      }
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Membuat Course', e.message);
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
        body: JSON.stringify({
          trainerNpk: assignments[course.course_id] ?? course.assigned_trainer_npk ?? ''
        })
      });
      setNotice('Teacher course berhasil diperbarui.');
      showAlert.success(
        'Teacher Berhasil Ditugaskan',
        `Penugasan teacher untuk course "${course.title}" telah diperbarui.`
      );
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menugaskan Teacher', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteCourse(course) {
    if (!isAdmin) return;
    const learnerCount = Number(course.active_learners_count || 0) + Number(course.completed_learners_count || 0);
    const learnerHint =
      learnerCount > 0
        ? ` Saat ini terdapat ${learnerCount} student terdaftar yang memiliki progres/nilai pada course ini.`
        : '';
    const confirmed = await showAlert.confirm({
      title: 'Hapus Course Permanen?',
      text: `Course "${course.title}" (${course.course_code}) beserta seluruh sesi, materi, soal Pretest/Quiz/Post Test, forum, dan data enrollment terkait akan dihapus permanen.${learnerHint} Tindakan ini tidak dapat dibatalkan.`,
      confirmText: 'Ya, Hapus Course',
      cancelText: 'Batal',
      danger: true
    });
    if (!confirmed) return;

    setBusy(true);
    setError('');
    try {
      await api(`/courses/${course.public_id || course.course_id}`, { method: 'DELETE' });
      setNotice(`Course "${course.title}" (${course.course_code}) berhasil dihapus.`);
      showAlert.success(
        'Course Dihapus',
        `Course "${course.title}" (${course.course_code}) telah dihapus permanen dari sistem.`
      );
      await load();
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Menghapus Course', e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <PageHeader
        eyebrow="Manajemen Pembelajaran"
        title="Kelola Course"
        description="Katalog course, trainer, sesi, dan status review."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canCreateCourse && (
              <Link
                to="/courses/new"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-primary-container"
              >
                <Plus className="size-4" />
                Buat Course Baru
              </Link>
            )}
            <span className="inline-flex items-center gap-2 rounded-lg border border-outline/60 bg-surface-lowest px-3.5 py-2 text-xs font-semibold text-on-surface-variant dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <BookOpen className="size-3.5 text-primary" />
              Total {courses.length} course terdaftar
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
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          {notice}
        </div>
      )}

      {/* Ringkasan Katalog */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Total Course"
          to="/courses#courses-list"
          value={summary.total}
          icon={<BookOpen className="size-5" />}
          tone="secondary"
          subtext="Seluruh course aktif di katalog"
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
          subtext="Pertemuan di semua course"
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

      {/* Katalog & Pencarian */}
      <section id="courses-list" className="scroll-mt-20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-on-surface">Katalog Course</h2>
            <p className="text-xs text-muted">
              Menampilkan {filteredCourses.length} dari {courses.length} course yang tersedia.
            </p>
          </div>
        </div>

        {/* Quick Filter Tabs Status Review & Publikasi */}
        <div className="flex w-full items-center gap-1.5 overflow-x-auto pb-1 hide-scrollbar sm:flex-wrap sm:overflow-visible sm:pb-0">
          {[
            { id: 'all', label: 'Semua', count: reviewCounts.all },
            { id: 'published', label: 'Dipublikasikan', count: reviewCounts.published },
            { id: 'pending_review', label: 'Menunggu Review', count: reviewCounts.pending_review },
            { id: 'approved', label: 'Disetujui Reviewer', count: reviewCounts.approved },
            { id: 'revision_requested', label: 'Perlu Revisi', count: reviewCounts.revision_requested },
            { id: 'draft', label: 'Draft', count: reviewCounts.draft }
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
                    : 'border border-outline/50 bg-surface-lowest text-on-surface hover:border-outline dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-surface-low text-muted dark:bg-slate-800 dark:text-slate-400'
                  }`}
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
          placeholder="Cari kode course, judul, deskripsi, atau teacher..."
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
            { value: 'Opsional', label: 'Opsional (Catalog)' }
          ]}
        />

        {loading || coursePage.listLoading ? (
          <ListSkeleton variant="cards" count={6} />
        ) : filteredCourses.length ? (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {coursePage.pagedItems.map((course) => (
              <article
                key={course.course_id}
                className="dls-card-surface dls-card-interactive group flex flex-col overflow-hidden rounded-xl"
              >
                <CourseCoverThumbnail course={course} />

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-md border border-outline/40 bg-surface-low px-2.5 py-0.5 font-mono text-xs font-bold text-on-surface-variant dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {course.course_code}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge
                        status={course.category}
                        label={getCourseCategoryLabel(course.category)}
                      />
                      <StatusBadge
                        status={getCourseReviewBadgeStatus(course)}
                        label={getCourseReviewLabel(course)}
                        dot
                      />
                    </div>
                  </div>
                  <p className="mt-1.5 text-[11px] font-medium text-muted">
                    Target: {course.enrollment_scope === 'specific' ? `Specific (${course.target_student_count || 0} student)` : 'All Student'}
                  </p>
                  {(course.review_status || 'draft') !== 'published' && (
                    <p
                      className={`mt-1 text-[11px] font-semibold ${
                        course.review_status === 'pending_review' || course.review_status === 'pending_admin'
                          ? 'text-amber-700 dark:text-amber-300'
                          : course.review_status === 'approved'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : course.review_status === 'revision_requested'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {course.review_status === 'pending_review' || course.review_status === 'pending_admin'
                        ? `Menunggu Reviewer${course.reviewer_name ? `: ${course.reviewer_name}` : ''}`
                        : course.review_status === 'approved'
                          ? `Disetujui Reviewer${course.reviewer_name ? ` (${course.reviewer_name})` : ''} · Siap Publish`
                          : course.review_status === 'revision_requested'
                            ? 'Perlu Revisi · Lihat catatan reviewer'
                            : 'Draft · Belum diajukan ke Reviewer'}
                    </p>
                  )}

                  <h3 className="mt-3 text-base font-bold leading-snug text-on-surface">
                    <Link
                      to={`/courses/view/${course.public_id || course.course_id}`}
                      className="outline-none transition hover:text-primary focus-visible:text-primary"
                    >
                      {course.title}
                    </Link>
                  </h3>

                  <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-relaxed text-muted">
                    {course.description || 'Belum ada deskripsi ringkas untuk course ini.'}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    <MiniStat label="Sesi Pertemuan" value={course.session_count} />
                    <MiniStat label="Materi Terbit" value={course.material_count} />
                    <MiniStat
                      label="Sedang Mengerjakan"
                      value={course.in_progress_students ?? 0}
                    />
                    <MiniStat
                      label={`Selesai / ${course.enrolled_students ?? 0} Peserta`}
                      value={course.completed_students ?? 0}
                    />
                  </div>

                  <div className="mt-4 flex items-center gap-2 rounded-lg bg-surface-low/80 px-3 py-2 text-xs text-muted dark:bg-slate-800/60">
                    <UserCheck className="size-3.5 shrink-0 text-secondary dark:text-slate-300" />
                    <span className="truncate">
                      Teacher:{' '}
                      <strong className="font-semibold text-on-surface">
                        {course.assigned_trainer_name || 'Belum ditugaskan'}
                      </strong>
                    </span>
                  </div>

                  {canAssignTrainer && (
                    <div className="mt-3 border-t border-outline/40 pt-3 dark:border-slate-800">
                      <label className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                        Ubah Teacher
                      </label>
                      <div className="mt-1.5 flex gap-2">
                        <SearchableSelect
                          aria-label={`Teacher ${course.title}`}
                          title={`Pilih Teacher untuk ${course.title}`}
                          value={assignments[course.course_id] ?? course.assigned_trainer_npk ?? ''}
                          onChange={(event) =>
                            setAssignments((current) => ({
                              ...current,
                              [course.course_id]: event.target.value
                            }))
                          }
                          options={trainers.map((t) => ({ value: t.employee_npk, label: `${t.fullname} (${t.employee_npk})` }))}
                          placeholder="Cari teacher..."
                          className="h-9 min-w-0 flex-1 rounded-md border border-outline bg-surface-lowest px-2.5 text-xs text-on-surface outline-none focus:border-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <Button
                          size="sm"
                          variant="indigo"
                          disabled={busy}
                          onClick={() => assignTrainer(course)}
                        >
                          Simpan
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="mt-5 flex items-center gap-2">
                    <Link
                      to={`/courses/view/${course.public_id || course.course_id}`}
                      data-dls-action-ignore="true"
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-secondary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary"
                    >
                      <span>Buka Detail Course</span>
                      <ArrowRight className="size-4" />
                    </Link>
                    {isAdmin && (
                      <button
                        type="button"
                        data-dls-action-ignore="true"
                        disabled={busy}
                        onClick={() => deleteCourse(course)}
                        title={`Hapus course ${course.course_code}`}
                        aria-label={`Hapus course ${course.title}`}
                        className="inline-flex h-[40px] w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-red-50/80 text-red-600 transition hover:border-red-300 hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-400 dark:hover:bg-red-600 dark:hover:text-white"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <Card className="border-dashed text-center">
            <div className="mx-auto flex max-w-md flex-col items-center py-8 text-muted">
              <BookOpen className="mb-3 size-10 opacity-40" />
              <p className="text-sm font-medium text-on-surface">
                {courses.length
                  ? 'Tidak ada course yang cocok dengan pencarian atau filter kategori.'
                  : 'Belum ada course yang terdaftar untuk akun ini.'}
              </p>
              <p className="mt-1 text-xs text-muted">
                Coba ubah kata kunci pencarian atau pilih kategori lain.
              </p>
            </div>
          </Card>
        )}

        <Card noPadding className="overflow-hidden">
          <Pagination
            {...coursePage}
            onPageChange={coursePage.setPage}
            onPageSizeChange={coursePage.setPageSize}
            pageSizes={[9, 18, 36, 72]}
          />
        </Card>
      </section>
    </div>
  );
}

/** Ringkasan angka sesi dan materi pada kartu katalog course */
function MiniStat({ label, value }) {
  return (
    <div className="rounded-lg border border-outline/40 bg-surface-low/60 px-3 py-2 dark:border-slate-700/60 dark:bg-slate-800/50">
      <p className="text-base font-bold leading-tight text-on-surface tabular-nums">
        {value || 0}
      </p>
      <p className="mt-0.5 text-[11px] font-medium text-muted">{label}</p>
    </div>
  );
}

/** Menampilkan gambar sampul course atau latar belakang ikon bawaan saat belum tersedia */
function CourseCoverThumbnail({ course }) {
  const [failed, setFailed] = useState(false);
  const src = resolveCourseThumbnailUrl(course.thumbnail_path);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <Link
      to={`/courses/view/${course.public_id || course.course_id}`}
      className="relative block aspect-video w-full overflow-hidden bg-slate-900"
    >
      {src && !failed ? (
        <ProgressiveImage
          src={src}
          alt={`Sampul ${course.title}`}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          skeletonClassName="bg-slate-800"
        />
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center ${
            course.category === 'Wajib'
              ? 'bg-gradient-to-br from-slate-900 via-[#2a1215] to-primary/80'
              : 'bg-gradient-to-br from-slate-900 via-slate-800 to-secondary/90'
          }`}
        >
          <span className="grid size-14 place-items-center rounded-2xl border border-white/15 bg-white/10 text-white/90 shadow-inner">
            <BookOpen className="size-7" />
          </span>
        </div>
      )}
      <div
        className={`absolute inset-x-0 top-0 h-1 ${
          course.category === 'Wajib' ? 'bg-primary' : 'bg-secondary'
        }`}
      />
    </Link>
  );
}
