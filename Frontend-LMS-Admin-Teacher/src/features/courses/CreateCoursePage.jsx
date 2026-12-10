import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ImagePlus, Plus, RefreshCw, RotateCcw, X } from 'lucide-react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { api } from '../../api/client';
import Button from '../../components/Button';
import Card from '../../components/Card';
import PageHeader from '../../components/PageHeader';
import SearchableSelect from '../../components/SearchableSelect';
import showAlert from '../../utils/alert';
import { hasPermission } from '../../utils/access-control';
import { compressImageToWebP } from '../../utils/compress-forum-image';
import usePersistentDraft from '../../hooks/usePersistentDraft';
import TargetStudentSelector from './TargetStudentSelector';

const FIELD_CLASS =
  'h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';

const CREATE_COURSE_DRAFT_KEY = 'dls_draft_create_course_v1';

function createInitialCourseDraft() {
  return {
    courseCode: '',
    title: '',
    category: 'Wajib',
    trainerNpk: '',
    description: '',
    enrollmentScope: 'all',
    targetStudentNpks: [],
    targetStudentBulkText: ''
  };
}

export default function CreateCoursePage() {
  const user = useOutletContext();
  const navigate = useNavigate();
  const canCreateCourse = hasPermission(user, 'courses.create');
  const canAssignTrainer = hasPermission(user, 'courses.assign_trainer');
  const [trainers, setTrainers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState('');
  const coverInputRef = useRef(null);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [draft, setDraft, clearDraft, hasSavedDraft] = usePersistentDraft(
    CREATE_COURSE_DRAFT_KEY,
    createInitialCourseDraft
  );

  const {
    courseCode,
    title,
    category,
    trainerNpk,
    description,
    enrollmentScope,
    targetStudentNpks,
    targetStudentBulkText
  } = draft;

  async function generateNextCode() {
    setGeneratingCode(true);
    try {
      const res = await api('/courses/next-code');
      if (res?.code) setDraft({ courseCode: res.code });
    } catch {
      /* keep current input if offline */
    } finally {
      setGeneratingCode(false);
    }
  }

  useEffect(() => {
    if (!canCreateCourse) {
      setLoading(false);
      return;
    }
    if (!draft.courseCode) {
      generateNextCode();
    }
    if (!canAssignTrainer) {
      setLoading(false);
      return;
    }
    api('/material-workflow/trainers')
      .then((result) => setTrainers(result.trainers || []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canCreateCourse, canAssignTrainer]);

  useEffect(() => () => coverPreview && URL.revokeObjectURL(coverPreview), [coverPreview]);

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

  async function createCourse(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (enrollmentScope === 'specific' && targetStudentNpks.length === 0) {
      showAlert.warning('Pilih Student', 'Pilih minimal satu student untuk enrollment Specific.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const created = await api('/courses', {
        method: 'POST',
        body: JSON.stringify({
          ...values,
          enrollmentScope,
          targetStudentNpks,
          quiz: null
        })
      });
      if (coverFile && created?.course?.course_id) {
        const fd = new FormData();
        fd.append('thumbnail', coverFile);
        await api(`/courses/${created.course.course_id}/thumbnail`, { method: 'POST', body: fd });
      }
      clearDraft();
      showAlert.success(
        'Course Berhasil Dibuat',
        `Course "${values.title}" tersimpan sebagai Draft. Tambahkan sesi/konten lalu ajukan review course.`
      );
      navigate(`/courses/${created?.course?.public_id || created?.course?.course_id}`);
    } catch (e) {
      setError(e.message);
      showAlert.error('Gagal Membuat Course', e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!canCreateCourse) return null;

  return (
    <div className="w-full max-w-none space-y-6">
      <PageHeader
        eyebrow="Manajemen Pembelajaran"
        title="Buat Course Baru"
        description="Atur informasi course dan target enrollment student (All/Specific). Pengelolaan sesi, materi, dan Post Test dilakukan setelah course dibuat di halaman Kelola Course."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {hasSavedDraft && (
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={() => {
                  clearDraft();
                  clearSelectedCover();
                  generateNextCode();
                }}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-outline bg-surface-lowest px-3 text-xs font-semibold text-muted transition hover:border-red-400 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900"
                title="Hapus draft tersimpan dan reset form"
              >
                <RotateCcw className="size-3.5" />
                Reset Draft
              </button>
            )}
            <Link to="/courses" className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-300 bg-red-100/80 px-4 text-sm font-semibold text-red-800 transition hover:bg-red-200/80 dark:border-red-700/70 dark:bg-red-950/60 dark:text-red-200">
              <ArrowLeft className="size-4" />
              Kembali ke Course
            </Link>
          </div>
        }
      />

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{error}</div>}

      <form onSubmit={createCourse} className="space-y-6">
        <Card title="Informasi & Target Enrollment Course" subtitle="Field bertanda * wajib diisi.">
          <div className="grid gap-5 md:grid-cols-2">
            <label className="block text-xs font-semibold text-on-surface-variant">
              Kode Course *
              <div className="mt-1 flex items-center gap-2">
                <input
                  name="courseCode"
                  required
                  maxLength="30"
                  value={courseCode}
                  onChange={(e) => setDraft({ courseCode: e.target.value.toUpperCase() })}
                  placeholder="Contoh: DX-CRS-021"
                  className={`${FIELD_CLASS} mt-0 flex-1 font-mono`}
                />
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={generatingCode}
                  onClick={generateNextCode}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-outline bg-surface-lowest px-3 text-xs font-semibold text-on-surface transition hover:border-primary hover:text-primary disabled:opacity-60 cursor-pointer dark:border-slate-700 dark:bg-slate-900"
                  title="Generate kode course berurutan berikutnya"
                >
                  <RefreshCw className={`size-3.5 ${generatingCode ? 'animate-spin' : ''}`} />
                  <span>Generate</span>
                </button>
              </div>
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant">
              Judul Course *
              <input
                name="title"
                required
                maxLength="200"
                value={title}
                onChange={(e) => setDraft({ title: e.target.value })}
                placeholder="Masukkan judul pelatihan"
                className={FIELD_CLASS}
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant">
              Kategori Course
              <select
                name="category"
                value={category}
                onChange={(e) => setDraft({ category: e.target.value })}
                className={FIELD_CLASS}
              >
                <option value="Wajib">Mandatory (My Course Student)</option>
                <option value="Pilihan">Opsional (Catalog Student)</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant">
              Trainer Penanggung Jawab
              <SearchableSelect
                name="trainerNpk"
                title="Pilih Trainer Penanggung Jawab"
                value={trainerNpk}
                onChange={(e) => setDraft({ trainerNpk: e.target.value })}
                className={FIELD_CLASS}
                placeholder={loading ? 'Memuat trainer...' : 'Pilih trainer (opsional)'}
                options={trainers.map((t) => ({ value: t.employee_npk, label: `${t.fullname} (${t.employee_npk})` }))}
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant md:col-span-2">
              Deskripsi Ringkas
              <textarea
                name="description"
                maxLength="4000"
                rows="3"
                value={description}
                onChange={(e) => setDraft({ description: e.target.value })}
                placeholder="Tujuan dan cakupan materi course"
                className={`${FIELD_CLASS} h-auto py-2.5`}
              />
            </label>
            <div className="md:col-span-2">
              <TargetStudentSelector
                scope={enrollmentScope}
                onScopeChange={(nextScope) => setDraft({ enrollmentScope: nextScope })}
                selectedNpks={targetStudentNpks}
                onSelectedNpksChange={(nextNpks) => setDraft({ targetStudentNpks: nextNpks })}
                bulkText={targetStudentBulkText}
                onBulkTextChange={(nextText) => setDraft({ targetStudentBulkText: nextText })}
              />
            </div>
            <div className="md:col-span-2">
              <p className="text-xs font-semibold text-on-surface-variant">Foto Sampul Course <span className="font-normal text-muted">(Opsional · JPG/PNG/GIF/WebP, maks. 5 MB)</span></p>
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-outline bg-surface-lowest px-3.5 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                  <ImagePlus className="size-4 text-primary" />
                  <span>{coverFile ? coverFile.name : 'Pilih Foto Sampul'}</span>
                  <input ref={coverInputRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp" onChange={handleSelectCover} className="sr-only" />
                </label>
                {coverPreview && <div className="flex items-center gap-2 rounded-lg border border-outline/60 bg-surface-low p-1.5 dark:border-slate-700 dark:bg-slate-800/70"><img src={coverPreview} alt="Pratinjau sampul course" className="h-12 w-20 rounded object-cover" /><button type="button" onClick={clearSelectedCover} aria-label="Hapus foto sampul" className="grid size-7 place-items-center rounded text-muted hover:bg-red-500/10 hover:text-red-500"><X className="size-4" /></button></div>}
              </div>
            </div>
          </div>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={busy} loading={busy} icon={<Plus className="size-4" />} className="w-full sm:w-auto sm:min-w-52">
            Buat Course & Lanjut Tambah Konten
          </Button>
        </div>
      </form>
    </div>
  );
}
