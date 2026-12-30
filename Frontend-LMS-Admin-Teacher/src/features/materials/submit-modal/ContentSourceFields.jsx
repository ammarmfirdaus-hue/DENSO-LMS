import PropTypes from 'prop-types';
import { FileBadge, FileText, Film, PlayCircle, UploadCloud } from 'lucide-react';
import TinyEditor from '../../../components/TinyEditor';
import VideoPreviewBox from '../VideoPreviewBox';
import { MATERIAL_FIELD_CLASS } from './CourseSessionPicker';

const MATERIAL_TYPES = [
  { value: 'text', label: 'Materi Teks', desc: 'Artikel & format kaya', Icon: FileText },
  { value: 'video', label: 'Video', desc: 'URL atau unggah langsung', Icon: PlayCircle },
  { value: 'document', label: 'Dokumen', desc: 'PDF, Word, PPT, Excel', Icon: FileBadge },
];

const ACCEPT_MAP = {
  video: '.mp4,.webm,.mov,.ogv,.m4v',
  document: '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.odt,.ods,.odp',
};

// Material type selector and conditional content input (TinyMCE editor, video URL/file, or document dropzone).
export default function ContentSourceFields({
  type,
  setType,
  videoSource,
  setVideoSource,
  htmlContent,
  setHtmlContent,
  urlInput,
  setUrlInput,
  file,
  setFile,
  fileInputRef,
}) {
  const isText = type === 'text';
  const needsUrl = type === 'video' && videoSource === 'url';
  const needsFile = type === 'document' || (type === 'video' && videoSource === 'file');

  return (
    <>
      <div>
        <span className="mb-1.5 block text-xs font-bold text-on-surface-variant">
          Pilih Tipe Konten <span className="text-red-600">*</span>
        </span>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {MATERIAL_TYPES.map((t) => {
            const isSelected = type === t.value;
            const IconComp = t.Icon;
            return (
              <button
                key={t.value}
                type="button"
                data-dls-action-ignore="true"
                onClick={() => {
                  setType(t.value);
                  setFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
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

      {type === 'video' && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 dark:border-primary/30 dark:bg-primary/10">
          <p className="mb-2 text-xs font-bold text-on-surface-variant">
            Pilih Sumber Video <span className="text-red-600">*</span>
          </p>
          <div className="grid max-w-lg grid-cols-2 gap-2.5">
            <button
              type="button"
              data-dls-action-ignore="true"
              onClick={() => setVideoSource('url')}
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
              onClick={() => setVideoSource('file')}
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

      {isText && (
        <div>
          <span className="mb-1.5 block text-xs font-bold text-on-surface-variant">
            Isi Materi Teks Pembelajaran <span className="text-red-600">*</span>
            <span className="ml-1 font-normal text-muted">(Mendukung heading, tabel, format teks, dan gambar)</span>
          </span>
          <div className="min-h-[300px]">
            <TinyEditor value={htmlContent} onChange={setHtmlContent} />
          </div>
        </div>
      )}

      {needsUrl && (
        <div>
          <label htmlFor="submitmaterialmodal-f660" className="mb-1.5 block text-xs font-bold text-on-surface-variant">
            URL Video (YouTube / Vimeo / Tautan Video) <span className="text-red-600">*</span>
          </label>
          <input
            id="submitmaterialmodal-f660"
            type="url"
            required
            maxLength={2000}
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=... atau https://.../video.mp4"
            className={MATERIAL_FIELD_CLASS}
          />
          <p className="mt-1 text-[11px] text-muted">
            Video akan disematkan dan dapat diputar langsung di dalam modal detail maupun portal student.
          </p>
          {type === 'video' && <VideoPreviewBox url={urlInput} />}
        </div>
      )}

      {needsFile && (
        <div>
          <label className="mb-1.5 block text-xs font-bold text-on-surface-variant">
            Unggah File {type === 'video' ? 'Video (MP4 / WebM / MOV)' : 'Dokumen (PDF / Word / PPT / Excel)'}{' '}
            <span className="text-red-600">*</span>
          </label>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full cursor-pointer items-center gap-3.5 rounded-xl border-2 border-dashed border-outline bg-surface-low/50 p-5 text-left transition hover:border-primary/60 dark:border-[#3f3f3f] dark:bg-[#242424]/40"
          >
            <UploadCloud className="size-8 shrink-0 text-primary dark:text-red-400" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-on-surface sm:text-sm">
                {file ? file.name : 'Klik untuk memilih file materi'}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                {file ? `${(file.size / 1024 / 1024).toFixed(2)} MB · ` : ''}Format didukung: {ACCEPT_MAP[type] || '*'}{' '}
                · Maks. 250 MB
              </p>
            </div>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT_MAP[type] || ''}
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="hidden"
          />
          {type === 'video' && file && (
            <VideoPreviewBox
              file={file}
              onClearFile={() => {
                setFile(null);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
            />
          )}
        </div>
      )}
    </>
  );
}

ContentSourceFields.propTypes = {
  type: PropTypes.string.isRequired,
  setType: PropTypes.func.isRequired,
  videoSource: PropTypes.string.isRequired,
  setVideoSource: PropTypes.func.isRequired,
  htmlContent: PropTypes.string.isRequired,
  setHtmlContent: PropTypes.func.isRequired,
  urlInput: PropTypes.string.isRequired,
  setUrlInput: PropTypes.func.isRequired,
  file: PropTypes.shape({
    name: PropTypes.string,
    size: PropTypes.number,
  }),
  setFile: PropTypes.func.isRequired,
  fileInputRef: PropTypes.shape({
    current: PropTypes.any,
  }).isRequired,
};
