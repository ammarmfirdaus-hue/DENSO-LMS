import PropTypes from 'prop-types';
import { CheckCircle2, FileEdit, ImagePlus, Layers, RefreshCw, Send, Users, X } from 'lucide-react';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import SearchableSelect from '../../../components/SearchableSelect';
import TargetStudentSelector from '../TargetStudentSelector';
import { FIELD_CLASS } from './constants';

function resolveStepperPublishDetail(effectivePublishMode) {
  if (effectivePublishMode === 'publish_now') return 'Langsung Publish ke Student';
  if (effectivePublishMode === 'submit_review') return 'Ajukan Review ke Reviewer';
  return 'Simpan sebagai Draft';
}

// Top 3-step readiness strip for the Create Course wizard.
export function CourseCreateStepper({
  courseCode,
  title,
  sessionsCount,
  filledMaterialCount,
  contentCompleteness,
  effectivePublishMode
}) {
  const steps = [
    {
      step: '01',
      label: 'Informasi & Target Peserta',
      detail: title.trim() && courseCode.trim() ? `${courseCode} · Siap` : 'Lengkapi kode, judul & peserta',
      done: Boolean(title.trim() && courseCode.trim()),
      Icon: Users
    },
    {
      step: '02',
      label: 'Struktur Sesi & Materi',
      detail: `${sessionsCount} Sesi · ${filledMaterialCount} Materi`,
      done: contentCompleteness.hasPretest && contentCompleteness.hasModuleMaterial && contentCompleteness.hasPostTest,
      Icon: Layers
    },
    {
      step: '03',
      label: 'Status & Publikasi',
      detail: resolveStepperPublishDetail(effectivePublishMode),
      done: contentCompleteness.isComplete,
      Icon: Send
    }
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {steps.map((step) => {
        const StepIcon = step.Icon;
        return (
          <div
            key={step.step}
            className="flex items-center gap-3 rounded-xl border border-outline/75 bg-surface-lowest px-4 py-3 shadow-2xs dark:border-[#2e2e2e] dark:bg-[#1a1a1a]"
          >
            <span
              className={`grid size-9 shrink-0 place-items-center rounded-lg border text-xs font-extrabold ${
                step.done
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-primary/20 bg-primary/10 text-primary dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300'
              }`}
            >
              <StepIcon className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Langkah {step.step}</p>
              <p className="truncate text-xs font-bold text-on-surface">{step.label}</p>
              <p className="truncate text-[11px] text-muted">{step.detail}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

CourseCreateStepper.propTypes = {
  courseCode: PropTypes.string.isRequired,
  title: PropTypes.string.isRequired,
  sessionsCount: PropTypes.number.isRequired,
  filledMaterialCount: PropTypes.number.isRequired,
  contentCompleteness: PropTypes.object.isRequired,
  effectivePublishMode: PropTypes.string.isRequired,
};

// Card 1: Course metadata, teacher assignment, target student enrollment, and cover image dropzone.
export function CourseInfoCard({
  courseCode,
  title,
  category,
  targetDivision,
  trainerNpk,
  description,
  enrollmentScope,
  targetStudentNpks,
  targetStudentBulkText,
  departments,
  trainers,
  loading,
  generatingCode,
  effectivePublishMode,
  canAssignTrainer,
  coverFile,
  coverPreview,
  coverInputRef,
  setDraft,
  onGenerateCode,
  onSelectCover,
  onClearCover
}) {
  return (
    <Card title="Informasi & Target Enrollment Course" subtitle={<>Field bertanda <span className="text-red-600">*</span> wajib diisi untuk mengidentifikasi course dan menentukan peserta.</>}>
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-xs font-semibold text-on-surface-variant">
            Kode Course <span className="text-red-600">*</span>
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
              <Button
                type="button"
                size="md"
                variant="outline"
                data-dls-action-ignore="true"
                disabled={generatingCode}
                onClick={onGenerateCode}
                icon={<RefreshCw className={`size-3.5 ${generatingCode ? 'animate-spin' : ''}`} />}
                title="Generate kode course berurutan berikutnya"
                className="h-10 shrink-0"
              >
                Generate
              </Button>
            </div>
          </label>
          <label className="block text-xs font-semibold text-on-surface-variant">
            Judul Course <span className="text-red-600">*</span>
            <input
              name="title"
              required
              maxLength="200"
              value={title}
              onChange={(e) => setDraft({ title: e.target.value })}
              placeholder="Masukkan judul pelatihan"
              className={`${FIELD_CLASS} mt-1`}
            />
          </label>
          <label className="block text-xs font-semibold text-on-surface-variant">
            <span>Kategori Course</span>
            <select
              name="category"
              value={category}
              onChange={(e) =>
                setDraft({
                  category: e.target.value,
                  targetDivision
                })
              }
              className={`${FIELD_CLASS} mt-1`}
            >
              <option value="Wajib">Mandatory (My Course Student)</option>
              <option value="Pilihan">Opsional (Catalog Student)</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-on-surface-variant">
            <span>Divisi Target</span>
            <select
              name="targetDivision"
              value={targetDivision || ''}
              onChange={(e) => setDraft({ targetDivision: e.target.value })}
              className={`${FIELD_CLASS} mt-1`}
            >
              <option value="">{departments.length ? 'Semua Divisi (Umum)' : 'Tidak ada data divisi'}</option>
              {departments.map((dept) => (
                <option key={dept.department_id || dept.name} value={dept.name}>
                  {dept.name}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-[11px] font-normal text-muted">
              {category === 'Wajib'
                ? 'Course wajib akan di-highlight untuk Student di divisi terpilih; divisi lain tetap dapat melihatnya.'
                : 'Pengaturan divisi diterapkan saat kategori course diubah menjadi Wajib.'}
            </span>
          </label>
          <label className={`block text-xs font-semibold text-on-surface-variant ${category === 'Wajib' ? 'md:col-span-2' : ''}`}>
            <span>Teacher Penanggung Jawab {effectivePublishMode !== 'draft' && canAssignTrainer && <span className="text-red-600">*</span>}</span>
            <SearchableSelect
              name="trainerNpk"
              title="Pilih Teacher Penanggung Jawab"
              value={trainerNpk}
              onChange={(e) => setDraft({ trainerNpk: e.target.value })}
              className={`${FIELD_CLASS} mt-1`}
              placeholder={loading ? 'Memuat teacher...' : 'Pilih teacher (wajib untuk Review / Publish)'}
              options={trainers.map((t) => ({ value: t.employee_npk, label: `${t.fullname} (${t.employee_npk})` }))}
            />
          </label>
          <label className="block text-xs font-semibold text-on-surface-variant md:col-span-2">
            <span>Deskripsi Ringkas</span>
            <textarea
              name="description"
              maxLength="4000"
              rows="3"
              value={description}
              onChange={(e) => setDraft({ description: e.target.value })}
              placeholder="Tujuan dan cakupan materi course"
              className={`${FIELD_CLASS} mt-1 h-auto py-2.5`}
            />
          </label>
        </div>

        <div className="border-t border-outline/50 pt-5 dark:border-[#2e2e2e]">
          <TargetStudentSelector
            scope={enrollmentScope}
            onScopeChange={(nextScope) => setDraft({ enrollmentScope: nextScope })}
            selectedNpks={targetStudentNpks}
            onSelectedNpksChange={(nextNpks) => setDraft({ targetStudentNpks: nextNpks })}
            bulkText={targetStudentBulkText}
            onBulkTextChange={(nextText) => setDraft({ targetStudentBulkText: nextText })}
          />
        </div>

        <div className="border-t border-outline/50 pt-5 dark:border-[#2e2e2e]">
          <p className="text-xs font-semibold text-on-surface-variant">
            Foto Sampul Course{' '}
            <span className="font-normal text-muted">(Opsional · JPG/PNG/GIF/WebP, maks. 5 MB)</span>
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-outline/80 bg-surface-low/40 p-3.5 dark:border-[#3f3f3f] dark:bg-[#141414]/40">
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-outline bg-surface-lowest px-3.5 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]">
              <ImagePlus className="size-4 text-primary dark:text-red-400" />
              <span>{coverFile ? coverFile.name : 'Pilih Foto Sampul'}</span>
              <input ref={coverInputRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp" onChange={onSelectCover} className="sr-only" />
            </label>
            {coverPreview ? (
              <div className="flex items-center gap-2 rounded-lg border border-outline/60 bg-surface-lowest p-1.5 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
                <img src={coverPreview} alt="Pratinjau sampul course" className="h-12 w-20 rounded object-cover" />
                <button
                  type="button"
                  onClick={onClearCover}
                  aria-label="Hapus foto sampul"
                  className="grid size-7 cursor-pointer place-items-center rounded text-muted hover:bg-red-500/10 hover:text-red-500"
                >
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <span className="text-xs text-muted">Disarankan rasio 16:9 agar tampil proporsional di katalog Student.</span>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

// Card 3: Draft vs Reviewer vs Direct Publish selector with reviewer target picker.
export function CoursePublishOptionsCard({
  isAdmin,
  effectivePublishMode,
  reviewerEmail,
  reviewComment,
  reviewers,
  setDraft
}) {
  const modes = [
    {
      id: 'draft',
      label: 'Simpan sebagai Draft',
      desc: 'Belum tampil di portal Student. Cocok untuk melengkapi sesi, materi, dan Post Test terlebih dahulu.',
      Icon: FileEdit
    },
    {
      id: 'submit_review',
      label: 'Review Dulu ke Reviewer',
      desc: 'Course dikirim ke Reviewer untuk ditinjau. Publikasi terbuka setelah Reviewer menyetujui.',
      Icon: Send
    },
    ...(isAdmin
      ? [
          {
            id: 'publish_now',
            label: 'Langsung Publish ke Student',
            desc: 'Khusus Admin: terbitkan langsung ke portal Student tanpa menunggu persetujuan Reviewer.',
            Icon: CheckCircle2
          }
        ]
      : [])
  ];

  return (
    <Card
      title="Opsi Status & Publikasi Course"
      subtitle={
        isAdmin
          ? 'Sebagai Admin, Anda dapat menyimpan sebagai Draft, mengajukan Review dulu ke Reviewer, atau Langsung Publish ke Student.'
          : 'Sebagai Teacher, Anda dapat menyimpan sebagai Draft terlebih dahulu atau mengajukan ke Reviewer sebelum dipublikasikan.'
      }
    >
      <div className="space-y-4">
        <div className={`grid gap-3 ${isAdmin ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
          {modes.map((opt) => {
            const active = effectivePublishMode === opt.id;
            const Icon = opt.Icon;
            return (
              <button
                key={opt.id}
                type="button"
                data-dls-action-ignore="true"
                onClick={() => setDraft({ publishMode: opt.id })}
                className={`relative flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-left transition ${
                  active
                    ? 'border-primary bg-primary/[0.06] ring-2 ring-primary/20 dark:border-red-500 dark:bg-red-950/30'
                    : 'border-outline/70 bg-surface-lowest hover:border-primary/40 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]'
                }`}
              >
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-lg ${
                    active ? 'bg-primary text-white' : 'bg-surface-low text-muted dark:bg-[#242424]'
                  }`}
                >
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block pr-6 text-sm font-bold text-on-surface">{opt.label}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted">{opt.desc}</span>
                </span>
                {active && (
                  <CheckCircle2 className="absolute right-3.5 top-3.5 size-4 text-primary dark:text-red-400" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        {effectivePublishMode === 'submit_review' && (
          <div className="grid gap-3 rounded-xl border border-outline/60 bg-surface-low/50 p-4 md:grid-cols-2 dark:border-[#3f3f3f] dark:bg-[#242424]/40">
            <label className="block text-xs font-semibold text-on-surface-variant">
              Pilih Reviewer Tujuan <span className="text-red-600">*</span>
              <SearchableSelect
                title="Pilih Reviewer Course"
                value={reviewerEmail}
                onChange={(e) => setDraft({ reviewerEmail: e.target.value })}
                placeholder="Cari Reviewer aktif..."
                options={reviewers.map((r) => ({ value: r.email, label: `${r.fullname} (${r.email})` }))}
                className={`${FIELD_CLASS} mt-1`}
              />
            </label>
            <label className="block text-xs font-semibold text-on-surface-variant">
              <span>Catatan untuk Reviewer (Opsional)</span>
              <input
                type="text"
                maxLength="1000"
                value={reviewComment}
                onChange={(e) => setDraft({ reviewComment: e.target.value })}
                placeholder="Contoh: Mohon tinjau struktur materi & evaluasi course ini..."
                className={`${FIELD_CLASS} mt-1`}
              />
            </label>
          </div>
        )}
      </div>
    </Card>
  );
}

CourseInfoCard.propTypes = {
  courseCode: PropTypes.string.isRequired,
  title: PropTypes.string.isRequired,
  category: PropTypes.string.isRequired,
  targetDivision: PropTypes.string,
  trainerNpk: PropTypes.string,
  description: PropTypes.string,
  enrollmentScope: PropTypes.string.isRequired,
  targetStudentNpks: PropTypes.array.isRequired,
  targetStudentBulkText: PropTypes.string,
  departments: PropTypes.array.isRequired,
  trainers: PropTypes.array.isRequired,
  loading: PropTypes.bool,
  generatingCode: PropTypes.bool,
  effectivePublishMode: PropTypes.string.isRequired,
  canAssignTrainer: PropTypes.bool,
  coverFile: PropTypes.object,
  coverPreview: PropTypes.string,
  coverInputRef: PropTypes.object,
  setDraft: PropTypes.func.isRequired,
  onGenerateCode: PropTypes.func.isRequired,
  onSelectCover: PropTypes.func.isRequired,
  onClearCover: PropTypes.func.isRequired,
};

CoursePublishOptionsCard.propTypes = {
  isAdmin: PropTypes.bool,
  effectivePublishMode: PropTypes.string.isRequired,
  reviewerEmail: PropTypes.string,
  reviewComment: PropTypes.string,
  reviewers: PropTypes.array.isRequired,
  setDraft: PropTypes.func.isRequired,
};

