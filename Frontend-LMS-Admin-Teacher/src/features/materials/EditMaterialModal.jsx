import { useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Film, PlayCircle, Save, X } from 'lucide-react';
import { api } from '../../api/client';
import Button from '../../components/Button';
import TinyEditor from '../../components/TinyEditor';
import showAlert from '../../utils/alert';
import { resolveMaterialFileUrl } from './MaterialContentPreview';
import VideoPreviewBox from './VideoPreviewBox';

const MATERIAL_TYPES = [
  { value: 'text', label: 'Materi Teks' },
  { value: 'video', label: 'Video (URL / Upload)' },
  { value: 'document', label: 'Dokumen (PDF / Office)' }
];

const FIELD_CLASS =
  'mt-1.5 h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';

function resolveInitialEditVideoSource(submission, isInitialUrl) {
  if (isInitialUrl) return 'youtube';
  return submission?.file_path ? 'file' : 'youtube';
}

function normalizeMaterialExternalUrl(rawValue, onNormalized) {
  let normalized = rawValue.trim();
  if (!normalized) return '';
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
    onNormalized(normalized);
  }
  return normalized;
}

function validateAndBuildEditContent({ type, videoSource, isText, htmlContent, urlInput, setUrlInput }) {
  if (isText) {
    if (!htmlContent.trim()) {
      void showAlert.warning(
        'Isi Materi Diperlukan',
        'Silakan ketikkan konten materi pembelajaran pada editor teks TinyMCE.'
      );
      return { ok: false, content: '' };
    }
    return { ok: true, content: htmlContent };
  }
  if (type === 'video' && videoSource === 'youtube') {
    const normalized = normalizeMaterialExternalUrl(urlInput, setUrlInput);
    if (!normalized) {
      void showAlert.warning(
        'Tautan YouTube Diperlukan',
        'Silakan masukkan URL YouTube yang valid (diawali https://).'
      );
      return { ok: false, content: '' };
    }
    try {
      new URL(normalized);
    } catch {
      void showAlert.warning('URL Tidak Valid', 'Format URL video tidak valid.');
      return { ok: false, content: '' };
    }
    return { ok: true, content: normalized };
  }
  if (type === 'link') {
    const normalized = normalizeMaterialExternalUrl(urlInput, setUrlInput);
    if (!normalized) {
      void showAlert.warning('Tautan Diperlukan', 'Silakan masukkan tautan eksternal yang valid.');
      return { ok: false, content: '' };
    }
    return { ok: true, content: normalized };
  }
  return { ok: true, content: '' };
}

function applyEditSubmissionPayload(formData, { type, isText, showUrlInput, finalContent, submission }) {
  if (isText || showUrlInput) {
    formData.set('content', finalContent);
  }
  if (type !== 'document') return;
  const uploadedFile = formData.get('file');
  if (uploadedFile instanceof File && uploadedFile.size > 0) {
    const isPdf = uploadedFile.type === 'application/pdf' || /\.pdf$/i.test(uploadedFile.name);
    formData.set('type', isPdf ? 'pdf' : 'document');
  } else if (submission?.material_type === 'pdf') {
    formData.set('type', 'pdf');
  }
}

// Modal for editing rejected or pending-admin submissions and direct published course materials.
export default function EditMaterialModal({ submission, onClose, onSuccess }) {
  // Normalizes PDF/document types to a single dropdown value and infers initial video source.
  const initialType = submission?.material_type === 'pdf' ? 'document' : (submission?.material_type || 'text');
  const defaultType = ['text', 'video', 'document'].includes(initialType) ? initialType : 'document';
  const isInitialUrl = Boolean(
    submission?.content && /^https?:\/\//i.test(submission.content.trim())
  );
  const defaultVideoSource = resolveInitialEditVideoSource(submission, isInitialUrl);
  const [type, setType] = useState(defaultType);
  const [videoSource, setVideoSource] = useState(defaultVideoSource);
  const [htmlContent, setHtmlContent] = useState(submission?.content || '');
  const [urlInput, setUrlInput] = useState(submission?.content || '');
  const [selectedFile, setSelectedFile] = useState(null);
  const editFileInputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!submission) return null;

  const isText = type === 'text';
  const showUrlInput = type === 'link' || (type === 'video' && videoSource === 'youtube');
  const showFileInput =
    ['pdf', 'document', 'image', 'audio'].includes(type) ||
    (type === 'video' && videoSource === 'file');

  // Normalizes URL/HTML content and maps uploaded PDF files back to type "pdf" before PUT.
  async function handleSubmit(e) {
    e.preventDefault();
    const resolved = validateAndBuildEditContent({
      type,
      videoSource,
      isText,
      htmlContent,
      urlInput,
      setUrlInput,
    });
    if (!resolved.ok) return;

    setBusy(true);
    setError('');

    const formData = new FormData(e.currentTarget);
    applyEditSubmissionPayload(formData, {
      type,
      isText,
      showUrlInput,
      finalContent: resolved.content,
      submission,
    });

    // Published course materials edit directly; workflow items update the submission record.
    try {
      const endpoint = submission.directCourseMaterial && submission.material_id
        ? `/courses/materials/${submission.material_id}`
        : `/material-workflow/submissions/${submission.submission_id}`;
      const result = await api(endpoint, {
        method: 'PUT',
        body: formData
      });
      void showAlert.success('Perubahan Materi Disimpan', result.message || 'Materi berhasil diperbarui.');
      onSuccess(result.message);
    } catch (err) {
      setError(err.message);
      void showAlert.error('Gagal Menyimpan Perubahan', err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="dls-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8 md:p-10"
      data-no-persist="true"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Area luar edit materi"
        data-dls-action-ignore="true"
        onClick={onClose}
        className="absolute inset-0 cursor-default border-0 bg-transparent"
      />
      <dialog
        open
        aria-modal="true"
        aria-label="Edit Materi Pembelajaran"
        className="dls-modal-panel relative z-10 m-0 flex max-h-[88dvh] w-full max-w-4xl flex-col overflow-hidden border-0 p-0 text-inherit sm:max-h-[85dvh]"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#EBECEF] px-6 py-4 sm:px-7 sm:py-5 dark:border-[#2e2e2e]">
          <div className="min-w-0">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-primary dark:text-red-400">
              Materi Pembelajaran
            </p>
            <h3 className="text-[18px] font-semibold tracking-[-0.015em] text-[#1E2329] sm:text-[19px] dark:text-[#ededed]">
              Edit Materi Pembelajaran
            </h3>
            <p className="mt-1 text-[12.5px] text-[#6B7280] dark:text-[#8f8f8f]">
              {submission.status === 'rejected'
                ? 'Perbaiki materi yang ditolak dan ajukan kembali untuk persetujuan Admin.'
                : 'Perbarui materi sebelum diteruskan ke reviewer.'}
            </p>
          </div>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onClose}
            aria-label="Tutup modal"
            className="-mr-1 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#8C939F] transition hover:bg-[#F3F4F6] hover:text-[#111827] dark:text-[#8f8f8f] dark:hover:bg-[#242424] dark:hover:text-white"
          >
            <X className="size-[18px]" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-7 sm:py-6">
          {error && (
            <p
              role="alert"
              className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </p>
          )}
          {submission.reviewer_comment && (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
              <span className="font-bold">Catatan Reviewer: </span>
              {submission.reviewer_comment}
            </div>
          )}
          {submission.admin_comment && (
            <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <span className="font-bold">Catatan Admin: </span>
              {submission.admin_comment}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
              <div>
                <label htmlFor="editmaterialmodal-f187" className="block text-xs font-bold text-on-surface-variant">
                  Judul Materi <span className="text-red-600">*</span>
                </label>
                <input id="editmaterialmodal-f187"
                  name="title"
                  required
                  maxLength="200"
                  defaultValue={submission.title}
                  placeholder="Contoh: Pengenalan Safety DENSO"
                  className={FIELD_CLASS}
                />
              </div>
              <div>
                <label htmlFor="editmaterialmodal-f200" className="block text-xs font-bold text-on-surface-variant">
                  Waktu Baca (Menit)
                </label>
                <input id="editmaterialmodal-f200"
                  name="minReadMinutes"
                  type="number"
                  min="0"
                  max="180"
                  defaultValue={submission.min_read_minutes ?? 1}
                  className={FIELD_CLASS}
                />
                <p className="mt-1 text-[11px] text-muted">0 = tanpa timer wajib.</p>
              </div>
            </div>

            <div>
              <label htmlFor="editmaterialmodal-f216" className="block text-xs font-bold text-on-surface-variant">
                Tipe Materi <span className="text-red-600">*</span>
              </label>
              <select id="editmaterialmodal-f216"
                name="type"
                value={type}
                onChange={(e) => setType(e.target.value)}
                className={FIELD_CLASS}
              >
                {MATERIAL_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {type === 'video' && (
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 dark:border-primary/30 dark:bg-primary/10">
                <p className="mb-2 text-xs font-bold text-on-surface-variant">
                  Pilih Sumber Video <span className="text-red-600">*</span>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => setVideoSource('youtube')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                      videoSource === 'youtube'
                        ? 'bg-primary text-white shadow-xs'
                        : 'border border-outline bg-surface-lowest text-on-surface-variant hover:bg-surface-low dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#b8b8b8]'
                    }`}
                  >
                    <PlayCircle className="size-4" />
                    Link YouTube (HTTPS)
                  </button>
                  <button
                    type="button"
                    data-dls-action-ignore="true"
                    onClick={() => setVideoSource('file')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                      videoSource === 'file'
                        ? 'bg-primary text-white shadow-xs'
                        : 'border border-outline bg-surface-lowest text-on-surface-variant hover:bg-surface-low dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#b8b8b8]'
                    }`}
                  >
                    <Film className="size-4" />
                    Unggah File Video (MP4)
                  </button>
                </div>
              </div>
            )}

            {isText && (
              <div>
                <label className="mb-1.5 block text-xs font-bold text-on-surface-variant">
                  Isi Materi <span className="text-red-600">*</span>{' '}
                  <span className="font-normal text-muted">(Bold, Heading, Tabel, dll.)</span>
                </label>
                <input type="hidden" name="content" value={htmlContent} readOnly />
                <TinyEditor value={htmlContent} onChange={setHtmlContent} />
                {!htmlContent.trim() && (
                  <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                    Isi materi wajib diisi.
                  </p>
                )}
              </div>
            )}

            {showUrlInput && (
              <div>
                <label className="block text-xs font-bold text-on-surface-variant">
                  {type === 'link' ? <>Tautan HTTPS <span className="text-red-600">*</span></> : <>Link YouTube HTTPS <span className="text-red-600">*</span></>}
                </label>
                <input
                  name="content"
                  type="url"
                  required
                  maxLength="2000"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder={
                    type === 'link'
                      ? 'https://contoh.com/halaman'
                      : 'https://www.youtube.com/watch?v=... atau https://youtu.be/...'
                  }
                  className={FIELD_CLASS}
                />
                {type === 'video' && <VideoPreviewBox url={urlInput} />}
              </div>
            )}

            {showFileInput && (
              <div>
                <label className="block text-xs font-bold text-on-surface-variant">
                  {type === 'video' ? 'Unggah File Video (MP4, WebM)' : <>Unggah File <span className="text-red-600">*</span></>}
                </label>
                {submission.original_file_name && (
                  <p className="mt-1 text-xs text-muted">
                    <span>File saat ini: </span>
                    <span className="font-semibold text-primary">
                      {submission.original_file_name}
                    </span>
                    <span>. Unggah berkas baru jika ingin mengganti.</span>
                  </p>
                )}
                <input
                  ref={editFileInputRef}
                  type="file"
                  name="file"
                  required={!submission.file_path && ['pdf', 'document', 'image', 'audio'].includes(type)}
                  accept={
                    ({ video: '.mp4,.webm,.mov,.ogv', image: '.png,.jpg,.jpeg,.gif,.webp' })[type]
                    || '.pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.odt,.ods,.odp,.mp3,.wav,.ogg,.m4a'
                  }
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="mt-1.5 block w-full rounded-md border border-outline/60 bg-surface-lowest p-2 text-xs text-on-surface dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#dedede]"
                />
                <p className="mt-1 text-[11px] text-muted">
                  {type === 'video' && 'Format MP4, WebM, MOV, atau OGV · Maks. 250 MB'}
                  {type === 'image' && 'Format PNG, JPG, GIF, atau WebP · Maks. 1920 px · Maks. 250 MB'}
                  {type !== 'video' && type !== 'image' && 'Format PDF, JPG/PNG/GIF/WebP, Office, atau Audio · Maks. 250 MB'}
                  {selectedFile ? ` · Dipilih: ${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB` : ''}
                </p>
                {type === 'video' && (
                  <VideoPreviewBox
                    file={selectedFile}
                    existingFileUrl={resolveMaterialFileUrl(submission) || ''}
                    existingFileName={submission.original_file_name || ''}
                    onClearFile={() => {
                      setSelectedFile(null);
                      if (editFileInputRef.current) editFileInputRef.current.value = '';
                    }}
                  />
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-outline/40 pt-4 dark:border-[#2e2e2e]">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={busy}
                disabled={busy || (isText && !htmlContent.trim())}
                icon={<Save className="size-3.5" />}
              >
                Simpan &amp; Ajukan Ulang
              </Button>
            </div>
          </form>
        </div>
      </dialog>
    </div>
  );
}

EditMaterialModal.propTypes = {
  submission: PropTypes.shape({
    material_type: PropTypes.string,
    content: PropTypes.string,
    file_path: PropTypes.string,
    directCourseMaterial: PropTypes.bool,
    material_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    submission_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    status: PropTypes.string,
    reviewer_comment: PropTypes.string,
    admin_comment: PropTypes.string,
    title: PropTypes.string,
    min_read_minutes: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    original_file_name: PropTypes.string,
  }),
  onClose: PropTypes.func.isRequired,
  onSuccess: PropTypes.func.isRequired,
};
