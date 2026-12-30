import PropTypes from 'prop-types';
import { CheckCircle2, FileText, Film, PlayCircle, Plus, Upload, Video } from 'lucide-react';
import Button from '../../../../components/Button';
import Modal from '../../../../components/Modal';
import TinyEditor from '../../../../components/TinyEditor';
import VideoPreviewBox from '../../../materials/VideoPreviewBox';
import PostTestEditor from '../../../quizzes/components/PostTestEditor';
import { createDefaultQuizState, FIELD_CLASS, SESSION_CATEGORIES } from '../../constants/createCourseConstants';

function resolveSessionCategoryBtnClass(isLimitReached, active) {
  if (isLimitReached) {
    return 'cursor-not-allowed border-outline/50 bg-surface-low/60 opacity-60 dark:border-[#2e2e2e] dark:bg-[#242424]/40';
  }
  if (active) {
    return 'cursor-pointer border-primary bg-primary/[0.06] ring-2 ring-primary/20 dark:bg-red-950/30';
  }
  return 'cursor-pointer border-outline/70 bg-surface-lowest hover:border-primary/40 dark:border-[#3f3f3f] dark:bg-[#1a1a1a]';
}

function resolveSessionTitlePlaceholder(cat) {
  if (cat === 'pretest') return 'Contoh: Pretest — Pemahaman Awal K3';
  if (cat === 'posttest') return 'Contoh: Post Test — Evaluasi Akhir';
  return 'Contoh: Modul 1: Pengenalan Keselamatan Kerja';
}

function resolveQuizModeLabel(sessionCategory) {
  if (sessionCategory === 'pretest') return 'Pretest';
  if (sessionCategory === 'posttest') return 'Post Test';
  return 'Quiz Modul';
}

function renderMaterialFilePrompt(attachedFile, needsFile, typeName) {
  if (attachedFile) return attachedFile.name;
  if (needsFile)
    return (
      <>
        Pilih File {typeName.toUpperCase()} <span className="text-red-600">*</span>
      </>
    );
  return (
    <>
      Unggah File Video (MP4 / WebM / MOV) <span className="text-red-600">*</span>
    </>
  );
}

const DRAFT_MATERIAL_ACCEPT = {
  pdf: '.pdf',
  image: '.png,.jpg,.jpeg,.gif,.webp',
  video: '.mp4,.webm,.mov,.ogv',
  audio: '.mp3,.wav,.ogg,.m4a',
  document: '.doc,.docx,.ppt,.pptx,.xls,.xlsx,.odt,.ods,.odp',
};

const DRAFT_MATERIAL_HINT = {
  pdf: 'Format PDF · Maks. 250 MB',
  image: 'JPG, PNG, GIF, atau WebP · Maks. 1920 px · Maks. 250 MB',
  video: 'Format MP4, WebM, MOV, atau OGV · Maks. 250 MB',
  audio: 'Format MP3, WAV, OGG, atau M4A · Maks. 250 MB',
  document: 'Format DOC/DOCX, PPT/PPTX, XLS/XLSX, atau ODF · Maks. 250 MB',
};

function MaterialModalBodyContent({
  mForm,
  supportsOptionalFile,
  videoSource,
  attachedFile,
  needsFile,
  setMaterialModalState,
}) {
  if (mForm.type === 'text') {
    return (
      <div>
        <span className="mb-1.5 block text-xs font-bold text-on-surface-variant">
          Isi Materi Teks Pembelajaran <span className="text-red-600">*</span>
          <span className="ml-1 font-normal text-muted">(Mendukung heading, tabel, format teks, dan gambar)</span>
        </span>
        <div className="min-h-[280px]">
          <TinyEditor
            value={mForm.content}
            onChange={(val) => setMaterialModalState((prev) => ({ ...prev, form: { ...prev.form, content: val } }))}
          />
        </div>
      </div>
    );
  }
  if (mForm.type === 'link') {
    return (
      <label className="block text-xs font-bold text-on-surface-variant">
        <span>
          URL Tautan HTTPS <span className="text-red-600">*</span>
        </span>
        <input
          type="url"
          value={mForm.content}
          onChange={(e) =>
            setMaterialModalState((prev) => ({ ...prev, form: { ...prev.form, content: e.target.value } }))
          }
          placeholder="https://..."
          className={`${FIELD_CLASS} mt-1.5`}
        />
      </label>
    );
  }
  return (
    <div className="space-y-3">
      {supportsOptionalFile && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 dark:border-primary/30 dark:bg-primary/10">
          <p className="mb-2 text-xs font-bold text-on-surface-variant">
            Pilih Sumber Video <span className="text-red-600">*</span>
          </p>
          <div className="grid max-w-lg grid-cols-2 gap-2.5">
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={() => setMaterialModalState((prev) => ({ ...prev, videoSource: 'url', file: null }))}
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                videoSource === 'url'
                  ? 'bg-primary text-white shadow-xs'
                  : 'border border-outline bg-surface-lowest text-on-surface-variant hover:bg-surface-low dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#b8b8b8]'
              }`}
            >
              <PlayCircle className="size-4" />
              URL Video (YouTube / Link)
            </button>
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={() =>
                setMaterialModalState((prev) => ({ ...prev, videoSource: 'file', form: { ...prev.form, content: '' } }))
              }
              className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                videoSource === 'file'
                  ? 'bg-primary text-white shadow-xs'
                  : 'border border-outline bg-surface-lowest text-on-surface-variant hover:bg-surface-low dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#b8b8b8]'
              }`}
            >
              <Film className="size-4" />
              Unggah File Video
            </button>
          </div>
        </div>
      )}
      {supportsOptionalFile && videoSource === 'url' && (
        <label className="block text-xs font-bold text-on-surface-variant">
          <span>
            URL Video (YouTube / Link) <span className="text-red-600">*</span>
          </span>
          <input
            type="url"
            value={mForm.content}
            onChange={(e) =>
              setMaterialModalState((prev) => ({ ...prev, form: { ...prev.form, content: e.target.value } }))
            }
            placeholder="https://www.youtube.com/watch?v=..."
            className={`${FIELD_CLASS} mt-1.5`}
          />
        </label>
      )}
      {(!supportsOptionalFile || videoSource === 'file') && (
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-outline bg-surface-low px-3.5 text-xs font-semibold text-on-surface transition hover:border-primary hover:text-primary dark:border-[#3f3f3f] dark:bg-[#242424]">
            <Upload className="size-4 text-primary dark:text-red-400" />
            <span>{renderMaterialFilePrompt(attachedFile, needsFile, mForm.type)}</span>
            <input
              type="file"
              accept={DRAFT_MATERIAL_ACCEPT[mForm.type] || ''}
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setMaterialModalState((prev) => ({
                  ...prev,
                  file: f,
                  form: {
                    ...prev.form,
                    title: String(prev.form.title || '').trim() ? prev.form.title : f.name.replace(/\.[^.]+$/, ''),
                  },
                }));
              }}
            />
          </label>
          {attachedFile && (
            <button
              type="button"
              onClick={() => setMaterialModalState((prev) => ({ ...prev, file: null }))}
              className="text-xs font-semibold text-red-600 hover:underline"
            >
              Hapus File
            </button>
          )}
          <span className="w-full text-[11px] text-muted">
            {DRAFT_MATERIAL_HINT[mForm.type] || 'Maks. ukuran file: 250 MB'}
            {attachedFile ? ` · Dipilih: ${(attachedFile.size / (1024 * 1024)).toFixed(2)} MB` : ''}
          </span>
        </div>
      )}
      {mForm.type === 'video' && (attachedFile || mForm.content) && (
        <VideoPreviewBox
          file={attachedFile}
          url={attachedFile ? '' : mForm.content}
          onClearFile={() => setMaterialModalState((prev) => ({ ...prev, file: null }))}
        />
      )}
    </div>
  );
}

MaterialModalBodyContent.propTypes = {
  mForm: PropTypes.object.isRequired,
  supportsOptionalFile: PropTypes.bool,
  videoSource: PropTypes.string.isRequired,
  attachedFile: PropTypes.object,
  needsFile: PropTypes.bool,
  setMaterialModalState: PropTypes.func.isRequired,
};

// Modal for adding or editing a learning session (Pretest, Modul, or Posttest).
export function SessionFormModal({
  isOpen,
  editingSessionKey,
  newSessionCategory,
  newSessionTitle,
  newSessionStatus,
  hasOtherPretestSession,
  hasOtherPosttestSession,
  onClose,
  onChangeCategory,
  onChangeTitle,
  onChangeStatus,
  onSubmit,
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingSessionKey ? 'Edit Sesi Pembelajaran' : 'Tambah Sesi Baru'}
      subtitle="Pilih kategori sesi (Pretest, Modul, atau Posttest), lengkapi judul pertemuan, dan tentukan statusnya."
      maxWidth="2xl"
    >
      <form onSubmit={onSubmit} data-persist-form={editingSessionKey ? undefined : 'true'} className="space-y-4">
        <div>
          <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-muted">
            1. Kategori Sesi <span className="text-red-600">*</span>
          </span>
          <div className="grid gap-3 sm:grid-cols-3">
            {SESSION_CATEGORIES.map((cat) => {
              const isLimitReached =
                (cat.id === 'pretest' && hasOtherPretestSession) || (cat.id === 'posttest' && hasOtherPosttestSession);
              const active = !isLimitReached && newSessionCategory === cat.id;
              const Icon = cat.Icon;
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-dls-action-ignore="true"
                  disabled={isLimitReached}
                  onClick={() => {
                    if (!isLimitReached) onChangeCategory(cat.id);
                  }}
                  className={`flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition ${resolveSessionCategoryBtnClass(isLimitReached, active)}`}
                >
                  <span
                    className={`grid size-8 place-items-center rounded-lg ${
                      active ? 'bg-primary text-white' : 'bg-surface-low text-muted dark:bg-[#242424]'
                    }`}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold text-on-surface">{cat.label}</span>
                    {isLimitReached && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                        Sudah ada (Maks. 1)
                      </span>
                    )}
                  </span>
                  <span className="text-xs leading-snug text-muted">{cat.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        <label className="block text-xs font-bold uppercase tracking-wider text-muted">
          2. Judul Sesi <span className="text-red-600">*</span>
          <input
            type="text"
            required
            maxLength="200"
            value={newSessionTitle}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder={resolveSessionTitlePlaceholder(newSessionCategory)}
            className={`${FIELD_CLASS} mt-1.5 font-normal normal-case tracking-normal`}
          />
        </label>

        <div>
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">
            3. Status Sesi <span className="text-red-600">*</span>
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { id: 'active', label: 'Aktif (Siap Review)', desc: 'Muncul di Reviewer & Student saat dipublikasi.' },
              { id: 'draft', label: 'Draft', desc: 'Disembunyikan sementara dari Reviewer & Student.' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                data-dls-action-ignore="true"
                onClick={() => onChangeStatus(st.id)}
                className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                  newSessionStatus === st.id
                    ? 'border-primary bg-primary/[0.06] ring-2 ring-primary/20'
                    : 'border-outline/70 bg-surface-lowest hover:border-primary/40'
                }`}
              >
                <span className="block text-xs font-bold text-on-surface">{st.label}</span>
                <span className="mt-0.5 block text-[11px] text-muted">{st.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-[#2e2e2e]">
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" icon={<Plus className="size-4" />}>
            {editingSessionKey ? 'Simpan Perubahan Sesi' : 'Tambahkan Sesi'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// Modal for adding or editing staged material inside a draft course session.
export function MaterialFormModal({ materialModalState, setMaterialModalState, onSave }) {
  const mForm = materialModalState?.form;
  const needsFile = Boolean(mForm && ['pdf', 'image', 'document', 'audio'].includes(mForm.type));
  const supportsOptionalFile = mForm?.type === 'video';
  const attachedFile = materialModalState?.file || null;
  const videoSource = materialModalState?.videoSource || (attachedFile ? 'file' : 'url');
  const contentCards = [
    { value: 'text', label: 'Materi Teks', desc: 'Artikel & format kaya', Icon: FileText },
    { value: 'video', label: 'Video', desc: 'URL atau unggah langsung', Icon: Video },
    { value: 'pdf', label: 'Dokumen', desc: 'PDF, Word, PPT, Excel', Icon: Upload },
  ];

  return (
    <Modal
      isOpen={Boolean(materialModalState)}
      onClose={() => setMaterialModalState(null)}
      title={materialModalState?.matKey ? 'Detail & Edit Konten Materi' : 'Tambah Konten Materi'}
      subtitle="Lengkapi judul, tipe konten, waktu baca minimal, dan isi/file materi pembelajaran."
      maxWidth="3xl"
    >
      {materialModalState && mForm && (
        <form
          onSubmit={onSave}
          data-persist-form={materialModalState?.matKey ? undefined : 'true'}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
            <label className="block text-xs font-bold text-on-surface-variant">
              Judul Materi <span className="text-red-600">*</span>
              <input
                type="text"
                required
                maxLength="200"
                value={mForm.title}
                onChange={(e) =>
                  setMaterialModalState((prev) => ({ ...prev, form: { ...prev.form, title: e.target.value } }))
                }
                placeholder="Contoh: Pengenalan Prosedur LOTO"
                className={`${FIELD_CLASS} mt-1.5`}
              />
            </label>
            <label className="block text-xs font-bold text-on-surface-variant">
              <span>Waktu Baca &amp; Pahami (Menit)</span>
              <input
                type="number"
                min="0"
                max="180"
                value={mForm.minReadMinutes ?? 1}
                onChange={(e) =>
                  setMaterialModalState((prev) => ({
                    ...prev,
                    form: { ...prev.form, minReadMinutes: Number(e.target.value) },
                  }))
                }
                className={`${FIELD_CLASS} mt-1.5 font-semibold tabular-nums`}
              />
              <span className="mt-1 block text-[11px] font-normal text-muted">
                Durasi wajib sebelum tombol Tandai Selesai aktif (0 = tanpa batas).
              </span>
            </label>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-bold text-on-surface-variant">
              Pilih Tipe Konten <span className="text-red-600">*</span>
            </span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {contentCards.map((t) => {
                const isSelected = mForm.type === t.value;
                const IconComp = t.Icon;
                return (
                  <button
                    key={t.value}
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() =>
                      setMaterialModalState((prev) => ({ ...prev, file: null, form: { ...prev.form, type: t.value } }))
                    }
                    className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition ${
                      isSelected
                        ? 'border-primary bg-primary/10 text-primary ring-2 ring-primary/20 dark:bg-red-950/40 dark:text-red-300'
                        : 'border-outline/50 bg-surface-lowest text-on-surface-variant hover:border-outline-strong hover:bg-surface-low dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#b8b8b8]'
                    }`}
                  >
                    <span
                      className={`grid size-9 shrink-0 place-items-center rounded-lg ${isSelected ? 'bg-primary text-white' : 'bg-surface-low text-muted dark:bg-[#242424]'}`}
                    >
                      <IconComp className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <span className="block text-xs font-bold leading-tight">{t.label}</span>
                      <span className="mt-0.5 block text-[11px] font-normal text-muted">{t.desc}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <MaterialModalBodyContent
            mForm={mForm}
            supportsOptionalFile={supportsOptionalFile}
            videoSource={videoSource}
            attachedFile={attachedFile}
            needsFile={needsFile}
            setMaterialModalState={setMaterialModalState}
          />

          <div className="flex justify-end gap-2 border-t border-outline/40 pt-3 dark:border-[#2e2e2e]">
            <Button type="button" variant="outline" onClick={() => setMaterialModalState(null)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" icon={<CheckCircle2 className="size-4" />}>
              Simpan Konten Materi
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// Modal wrapping PostTestEditor for configuring Pretest, Module Quiz, or Post Test questions.
export function CourseQuizEditorModal({ session, onClose, onChangeQuiz }) {
  const modeLabel = resolveQuizModeLabel(session?.sessionCategory);
  const defaultTitle =
    session?.sessionCategory === 'pretest' || session?.sessionCategory === 'posttest'
      ? modeLabel
      : `Quiz ${session?.title || ''}`;

  return (
    <Modal
      isOpen={Boolean(session)}
      onClose={onClose}
      title={session ? `Kelola Soal ${modeLabel} — ${session.title}` : ''}
      subtitle="Tambahkan soal manual atau import dari template Excel (.xlsx / .csv). Total skor seluruh soal wajib tepat 100."
      maxWidth="5xl"
    >
      {session && (
        <div className="space-y-4">
          <PostTestEditor
            modeLabel={modeLabel}
            value={session.quiz || createDefaultQuizState(defaultTitle)}
            onChange={onChangeQuiz}
          />
          <div className="flex justify-end border-t border-outline/40 pt-3 dark:border-[#2e2e2e]">
            <Button type="button" variant="primary" onClick={onClose}>
              Selesai Kelola Soal
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

SessionFormModal.propTypes = {
  isOpen: PropTypes.bool,
  editingSessionKey: PropTypes.string,
  newSessionCategory: PropTypes.string.isRequired,
  newSessionTitle: PropTypes.string.isRequired,
  newSessionStatus: PropTypes.string.isRequired,
  hasOtherPretestSession: PropTypes.bool,
  hasOtherPosttestSession: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onChangeCategory: PropTypes.func.isRequired,
  onChangeTitle: PropTypes.func.isRequired,
  onChangeStatus: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
};

MaterialFormModal.propTypes = {
  materialModalState: PropTypes.object,
  setMaterialModalState: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
};

CourseQuizEditorModal.propTypes = {
  session: PropTypes.object,
  onClose: PropTypes.func.isRequired,
  onChangeQuiz: PropTypes.func.isRequired,
};
