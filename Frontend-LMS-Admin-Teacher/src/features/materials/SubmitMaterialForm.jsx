import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import {
  File,
  FileBadge,
  FileText,
  Film,
  Headphones,
  Image,
  Link2,
  PlayCircle,
  Send,
  UploadCloud
} from 'lucide-react';
import Button from '../../components/Button';
import TinyEditor from '../../components/TinyEditor';
import usePersistentDraft from '../../hooks/usePersistentDraft';
import showAlert from '../../utils/alert';

const MATERIAL_TYPES = [
  {
    value: 'text',
    label: 'Materi Teks',
    Icon: FileText,
    desc: 'Konten artikel/bacaan dengan format HTML (Bold, Heading, tabel, dll.)'
  },
  {
    value: 'video',
    label: 'Video YouTube / File',
    Icon: PlayCircle,
    desc: 'Link YouTube atau unggah file video (mp4, webm, mov)'
  },
  {
    value: 'pdf',
    label: 'Dokumen PDF',
    Icon: FileBadge,
    desc: 'Unggah file PDF'
  },
  {
    value: 'image',
    label: 'Gambar / Infografis',
    Icon: Image,
    desc: 'Unggah gambar (PNG, JPG, WebP, GIF)'
  },
  {
    value: 'document',
    label: 'Dokumen Office / ODF',
    Icon: File,
    desc: 'Unggah file Word, PowerPoint, Excel, atau ODF'
  },
  {
    value: 'audio',
    label: 'Audio',
    Icon: Headphones,
    desc: 'Unggah file audio (MP3, WAV, OGG, M4A)'
  },
  {
    value: 'link',
    label: 'Tautan HTTPS',
    Icon: Link2,
    desc: 'Masukkan URL tautan eksternal (harus HTTPS)'
  }
];

const ACCEPT_MAP = {
  pdf: '.pdf',
  image: '.png,.jpg,.jpeg,.gif,.webp',
  video: '.mp4,.webm,.mov,.ogv',
  audio: '.mp3,.wav,.ogg,.m4a',
  document: '.doc,.docx,.ppt,.pptx,.xls,.xlsx,.odt,.ods,.odp'
};

const FIELD_CLASS =
  'mt-1.5 h-10 w-full rounded-md border border-outline bg-surface-lowest px-3 text-sm text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]';

const YOUTUBE_VALID_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtube-nocookie.com',
  'youtube-nocookie.com'
]);

function validateYoutubeMaterialUrl(urlInput, setUrlInput) {
  let normalizedUrl = urlInput.trim();
  if (!normalizedUrl) {
    void showAlert.warning(
      'Tautan YouTube Diperlukan',
      'Silakan masukkan URL YouTube yang valid (diawali https://).'
    );
    return false;
  }
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
    setUrlInput(normalizedUrl);
  }
  try {
    const parsed = new URL(normalizedUrl);
    if (!YOUTUBE_VALID_HOSTS.has(parsed.hostname.toLowerCase())) {
      void showAlert.warning(
        'URL YouTube Tidak Valid',
        'Pastikan URL berasal dari YouTube (youtube.com atau youtu.be).'
      );
      return false;
    }
    return true;
  } catch {
    void showAlert.warning(
      'Tautan Tidak Valid',
      'Silakan periksa kembali format URL YouTube Anda.'
    );
    return false;
  }
}

function validateExternalLinkUrl(urlInput, setUrlInput) {
  const normalizedUrl = urlInput.trim();
  if (!normalizedUrl) {
    void showAlert.warning(
      'Tautan URL Diperlukan',
      'Silakan masukkan tautan eksternal yang valid (diawali https://).'
    );
    return false;
  }
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    setUrlInput(`https://${normalizedUrl}`);
  }
  return true;
}

function validateSubmitMaterialForm({ type, videoSource, isText, htmlContent, urlInput, setUrlInput, formEl }) {
  if (isText) {
    if (!htmlContent.trim()) {
      void showAlert.warning(
        'Isi Materi Diperlukan',
        'Silakan ketikkan konten materi pembelajaran pada editor teks TinyMCE.'
      );
      return false;
    }
    return true;
  }
  if (type === 'video' && videoSource === 'youtube') {
    return validateYoutubeMaterialUrl(urlInput, setUrlInput);
  }
  if (type === 'link') {
    return validateExternalLinkUrl(urlInput, setUrlInput);
  }
  const requiresFile =
    (type === 'video' && videoSource === 'file') ||
    ['pdf', 'image', 'document', 'audio'].includes(type);
  if (requiresFile && !formEl?.querySelector('input[name="file"]')?.files?.length) {
    const title = type === 'video' ? 'File Video Diperlukan' : 'File Materi Diperlukan';
    const message = type === 'video'
      ? 'Silakan pilih file video (MP4/WebM) dari perangkat Anda.'
      : 'Silakan pilih file materi yang ingin diunggah.';
    void showAlert.warning(title, message);
    return false;
  }
  return true;
}

// Dynamic per-session material submission form with per-session draft persistence and TinyMCE for text.
export default function SubmitMaterialForm({ sessionId, busy, onSubmit }) {
  const [matDraft, setMatDraft, clearMatDraft] = usePersistentDraft(
    `dls_draft_submit_material_v1_${sessionId || 'default'}`,
    () => ({
      type: 'text',
      videoSource: 'youtube',
      htmlContent: '',
      urlInput: ''
    })
  );
  const type = matDraft.type || 'text';
  const setType = (val) => setMatDraft((prev) => ({ ...prev, type: typeof val === 'function' ? val(prev.type) : val }));
  const videoSource = matDraft.videoSource || 'youtube';
  const setVideoSource = (val) => setMatDraft((prev) => ({ ...prev, videoSource: typeof val === 'function' ? val(prev.videoSource) : val }));
  const htmlContent = matDraft.htmlContent || '';
  const setHtmlContent = (val) => setMatDraft((prev) => ({ ...prev, htmlContent: typeof val === 'function' ? val(prev.htmlContent) : val }));
  const urlInput = matDraft.urlInput || '';
  const setUrlInput = (val) => setMatDraft((prev) => ({ ...prev, urlInput: typeof val === 'function' ? val(prev.urlInput) : val }));
  const formRef = useRef(null);

  const needsFile =
    ['pdf', 'image', 'document', 'audio'].includes(type) ||
    (type === 'video' && videoSource === 'file');
  const needsUrl = type === 'link' || (type === 'video' && videoSource === 'youtube');
  const isText = type === 'text';

// Validates material content/URL/file per type and syncs TinyMCE HTML into the hidden input.
  function handleSubmit(e) {
    e.preventDefault();
    const ok = validateSubmitMaterialForm({
      type,
      videoSource,
      isText,
      htmlContent,
      urlInput,
      setUrlInput,
      formEl: formRef.current,
    });
    if (!ok) return;
    const hidden = formRef.current?.querySelector('input[name="content"]');
    if (hidden && isText) hidden.value = htmlContent;
    onSubmit(e, sessionId);
  }

  // Clear local draft and DOM-persisted inputs once submission finishes (busy: true -> false).
  const prevBusy = useRef(busy);
  useEffect(() => {
    if (prevBusy.current && !busy) {
      clearMatDraft();
      if (formRef.current) window.DLS_REACT_PERSIST?.clearContainer(formRef.current);
    }
    prevBusy.current = busy;
  }, [busy, clearMatDraft]);

  const typeInfo = MATERIAL_TYPES.find((t) => t.value === type) || MATERIAL_TYPES[0];
  const ActiveIcon = typeInfo.Icon;

  return (
    <div className="border-t border-outline/40 bg-surface-lowest px-5 py-5 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
      <div className="mb-4 flex items-center gap-3">
        <ActiveIcon className="size-6 shrink-0 text-primary dark:text-red-400" />
        <div>
          <h4 className="text-sm font-bold text-on-surface">Ajukan Materi Baru</h4>
          <p className="text-xs text-muted">Dikirim ke antrean persetujuan Admin setelah diajukan.</p>
        </div>
      </div>

      <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
          <div>
            <label
              htmlFor={`title-${sessionId}`}
              className="block text-xs font-semibold text-on-surface-variant"
            >
              Judul Materi <span className="text-red-600">*</span>
            </label>
            <input
              id={`title-${sessionId}`}
              name="title"
              required
              maxLength="200"
              placeholder="Contoh: Pengenalan Keselamatan Kerja"
              className={FIELD_CLASS}
            />
          </div>
          <div>
            <label
              htmlFor={`min-read-${sessionId}`}
              className="block text-xs font-semibold text-on-surface-variant"
            >
              Waktu Baca &amp; Pahami (Menit)
            </label>
            <input
              id={`min-read-${sessionId}`}
              name="minReadMinutes"
              type="number"
              min="0"
              max="180"
              defaultValue={1}
              className={FIELD_CLASS}
            />
            <p className="mt-1 text-[11px] text-muted">
              Durasi minimal sebelum Tandai Selesai aktif (0 = tanpa tunggu).
            </p>
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold text-on-surface-variant">
            Tipe Materi <span className="text-red-600">*</span>
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {MATERIAL_TYPES.map((t) => {
              const IconComp = t.Icon;
              const selected = type === t.value;
              return (
                <label
                  key={t.value}
                  className={[
                    'flex cursor-pointer select-none items-center gap-2 rounded-lg border p-2.5 text-xs transition-all',
                    selected
                      ? 'border-primary bg-primary/10 font-bold text-primary ring-1 ring-primary/30 dark:bg-red-950/40 dark:text-red-300'
                      : 'border-outline/50 bg-surface-lowest text-on-surface-variant hover:border-primary/40 hover:bg-surface-low dark:border-[#3f3f3f] dark:bg-[#242424]/60 dark:text-[#b8b8b8]'
                  ].join(' ')}
                >
                  <input
                    type="radio"
                    name="type"
                    value={t.value}
                    checked={selected}
                    onChange={() => setType(t.value)}
                    className="sr-only"
                  />
                  <IconComp className="size-4 shrink-0" />
                  <span className="leading-tight">{t.label}</span>
                </label>
              );
            })}
          </div>
          {typeInfo && <p className="mt-2 text-[11px] text-muted">{typeInfo.desc}</p>}
        </div>

        {type === 'video' && (
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 dark:border-primary/30 dark:bg-primary/10">
            <p className="mb-2 text-xs font-bold text-on-surface-variant">
              Pilih Sumber Video <span className="text-red-600">*</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-dls-action-ignore="true"
                onClick={() => setVideoSource('youtube')}
                className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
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
                className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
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
            <label className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
              Isi Materi <span className="text-red-600">*</span>{' '}
              <span className="font-normal text-muted">(Bold, Heading, Tabel, dsb.)</span>
            </label>
            <input type="hidden" name="content" defaultValue="" />
            <TinyEditor value={htmlContent} onChange={setHtmlContent} />
            {!htmlContent.trim() && (
              <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                Isi materi wajib diisi minimal satu paragraf.
              </p>
            )}
          </div>
        )}

        {needsUrl && (
          <div>
            <label
              htmlFor={`url-${sessionId}`}
              className="block text-xs font-semibold text-on-surface-variant"
            >
              {type === 'link' ? <>URL Tautan HTTPS <span className="text-red-600">*</span></> : <>Link Video YouTube HTTPS <span className="text-red-600">*</span></>}
            </label>
            <input
              id={`url-${sessionId}`}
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
            {type === 'video' && (
              <p className="mt-1 text-[11px] text-muted">
                Video akan langsung disematkan (embed) dari YouTube untuk student.
              </p>
            )}
          </div>
        )}

        {needsFile && (
          <div>
            <label className="block text-xs font-semibold text-on-surface-variant">
              Unggah File {type === 'video' ? 'Video' : typeInfo?.label}{' '}
              <span className="text-red-600">*</span>
            </label>
            <div className="mt-1.5 rounded-xl border border-dashed border-outline bg-surface-low/50 p-4 transition hover:border-primary/50 dark:border-[#3f3f3f] dark:bg-[#242424]/40">
              <div className="flex items-start gap-3">
                <UploadCloud className="size-7 shrink-0 text-primary dark:text-red-400" />
                <div className="flex-1">
                  <p className="text-xs font-semibold text-primary">Pilih atau unggah berkas</p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {type === 'pdf' && 'Format: PDF'}
                    {type === 'image' && 'Format: PNG, JPG, WebP, GIF · Maks. 1920 px'}
                    {type === 'video' && 'Format: MP4, WebM, MOV'}
                    {type === 'audio' && 'Format: MP3, WAV, OGG, M4A'}
                    {type === 'document' && 'Format: Word, PowerPoint, Excel, ODF'}
                    {' · Maks. 250 MB'}
                  </p>
                  <input
                    type="file"
                    name="file"
                    required
                    accept={ACCEPT_MAP[type] || ''}
                    className="mt-2 block w-full text-xs text-on-surface-variant file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary hover:file:bg-primary/20"
                  />
                </div>
              </div>
            </div>
            <p className="mt-1 text-[11px] text-muted">Berkas disimpan aman di server LMS.</p>
          </div>
        )}

        <div className="flex justify-end pt-1">
          <Button
            type="submit"
            variant="primary"
            loading={busy}
            disabled={busy || (isText && !htmlContent.trim())}
            icon={<Send className="size-4" />}
          >
            Kirim ke Antrean Persetujuan Admin
          </Button>
        </div>
      </form>
    </div>
  );
}

SubmitMaterialForm.propTypes = {
  sessionId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  busy: PropTypes.bool,
  onSubmit: PropTypes.func.isRequired,
};
