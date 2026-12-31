import { Suspense, lazy, useState } from 'react';
import PropTypes from 'prop-types';
import {
  AlertCircle,
  Download,
  ExternalLink,
  File,
  FileText,
  Film,
  Globe,
  Headphones,
  Image as ImageIcon,
  Link2,
  Maximize2,
  PlayCircle,
} from 'lucide-react';
import { API_BASE } from '../../api/client';
import { sanitizeHtml } from '../../utils/sanitizeHtml';

const PdfCanvasViewer = lazy(() => import('./PdfCanvasViewer'));

const YOUTUBE_EMBED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

function extractYoutubeVideoId(parsed, host) {
  if (host === 'youtu.be') {
    return parsed.pathname.split('/').find(Boolean) || '';
  }
  if (!YOUTUBE_EMBED_HOSTS.has(host)) return '';
  const queryId = parsed.searchParams.get('v');
  if (queryId) return queryId;
  const parts = parsed.pathname.split('/').filter(Boolean);
  return ['shorts', 'embed', 'live', 'v'].includes(parts[0]) ? parts[1] || '' : '';
}

// Extracts privacy-friendly YouTube/Vimeo embed URLs from watch, share, shorts, live, or embed links.
export function resolveVideoEmbed(rawContent) {
  const text = String(rawContent || '')
    .replace(/<[^<>]{0,200}>/g, ' ')
    .trim();
  if (!text) return null;
  const urlMatch = /https?:\/\/[^\s"'<>]+/i.exec(text);
  const candidate = urlMatch ? urlMatch[0] : text;

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    const ytId = extractYoutubeVideoId(parsed, host);
    if (ytId) {
      return {
        provider: 'YouTube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0`,
        externalUrl: candidate,
      };
    }
    if (host === 'vimeo.com' || host === 'www.vimeo.com') {
      const id = parsed.pathname
        .split('/')
        .filter(Boolean)
        .find((part) => /^\d+$/.test(part));
      return id
        ? { provider: 'Vimeo', embedUrl: `https://player.vimeo.com/video/${id}`, externalUrl: candidate }
        : null;
    }
  } catch {
    return null;
  }
  return null;
}

// Detects direct HTTPS video file URLs when no YouTube/Vimeo embed matches.
export function resolveDirectVideoUrl(rawContent) {
  const text = String(rawContent || '')
    .replace(/<[^<>]{0,200}>/g, ' ')
    .trim();
  if (!text) return null;
  const urlMatch = /https?:\/\/[^\s"'<>]+/i.exec(text);
  const candidate = urlMatch ? urlMatch[0] : '';
  if (!candidate) return null;
  if (/\.(mp4|webm|ogg|m4v|mov)(\?|#|$)/i.test(candidate)) return candidate;
  return null;
}

// Resolves the API download/stream URL for either published materials or workflow submissions.
export function resolveMaterialFileUrl(material) {
  if (!material) return null;
  const raw =
    material.fileUrl ||
    (material.file_path && material.material_id ? `/material-workflow/published/${material.material_id}/file` : null) ||
    (material.file_path && material.submission_id
      ? `/material-workflow/submissions/${material.submission_id}/file`
      : null);
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  const normalized = raw.startsWith('/') ? raw : `/${raw}`;
  return `${API_BASE}${normalized}`;
}

function getFileExtension(name) {
  const match = /\.([a-z0-9]{2,6})$/i.exec(String(name || '').trim());
  return match ? match[1].toUpperCase() : 'FILE';
}

function getHostname(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return 'Tautan Eksternal';
  }
}

function buildDownloadHref(url) {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}download=1`;
}

function TextMaterialPreview({ material }) {
  return (
    <div className="rounded-xl border border-outline/40 bg-surface-low/30 p-5 sm:p-7 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/50">
      <div className="mb-4 flex items-center justify-between border-b border-outline/30 pb-3 dark:border-[#2e2e2e]">
        <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted">
          <FileText className="size-4 text-primary" />
          Isi Materi Bacaan / Artikel
        </span>
        <span className="rounded-md bg-surface-lowest px-2.5 py-0.5 text-[11px] font-medium text-muted ring-1 ring-outline/40 dark:bg-[#242424]">
          Format Teks Terstruktur
        </span>
      </div>
      {material.content ? (
        <div
          className="prose prose-slate max-w-none text-sm leading-relaxed text-on-surface dark:prose-invert [&_blockquote]:border-l-4 [&_blockquote]:border-primary [&_blockquote]:pl-4 [&_blockquote]:italic [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-bold [&_h3]:text-lg [&_h3]:font-semibold [&_img]:max-w-full [&_img]:rounded-xl [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2.5 [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-outline/40 [&_td]:p-2.5 [&_th]:border [&_th]:border-outline/40 [&_th]:bg-surface-low [&_th]:p-2.5 [&_ul]:list-disc [&_ul]:pl-5"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(material.content) }}
        />
      ) : (
        <p className="text-sm italic text-muted">Materi ini belum memiliki isi konten teks.</p>
      )}
    </div>
  );
}

TextMaterialPreview.propTypes = {
  material: PropTypes.shape({ content: PropTypes.string }).isRequired,
};

function VideoMaterialPreview({ material, fileUrl, videoErrorSrc, onVideoError }) {
  const embed = resolveVideoEmbed(material.content);
  const directVideoUrl = !embed ? fileUrl || resolveDirectVideoUrl(material.content) : null;
  const rawText = String(material.content || '').trim();
  const isContentOnlyUrl =
    Boolean(embed?.externalUrl && rawText === embed.externalUrl) ||
    Boolean(directVideoUrl && rawText === directVideoUrl);
  const videoError = Boolean(directVideoUrl && videoErrorSrc === directVideoUrl);

  let playerNode;
  if (embed) {
    playerNode = (
      <div className="overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-950 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-900/95 px-4 py-2.5 text-xs text-slate-200">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-red-500/20 px-2 py-0.5 font-semibold text-red-300">
              <PlayCircle className="size-3.5" />
              {embed.provider}
            </span>
            <span className="truncate text-slate-400">Siap diputar langsung di popup</span>
          </div>
          <a
            href={embed.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1 font-semibold text-white transition hover:bg-white/20"
          >
            Buka di {embed.provider}
            <ExternalLink className="size-3.5" />
          </a>
        </div>
        <div className="aspect-video w-full bg-black">
          <iframe
            src={embed.embedUrl}
            title={material.title}
            className="size-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
      </div>
    );
  } else if (directVideoUrl) {
    playerNode = (
      <div className="overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-950 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-900/95 px-4 py-2.5 text-xs text-slate-200">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-primary/25 px-2 py-0.5 font-semibold text-red-200">
              <Film className="size-3.5" />
              Video Player
            </span>
            <span className="truncate text-slate-300">{material.original_file_name || 'File Video Pembelajaran'}</span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={directVideoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1 font-semibold text-white transition hover:bg-white/20"
            >
              <ExternalLink className="size-3.5" />
              Tab Baru
            </a>
            <a
              href={buildDownloadHref(directVideoUrl)}
              download
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 font-semibold text-white transition hover:bg-primary-container"
            >
              <Download className="size-3.5" />
              Unduh
            </a>
          </div>
        </div>
        {videoError ? (
          <div className="flex aspect-video flex-col items-center justify-center gap-3 bg-slate-950 p-6 text-center text-slate-300">
            <AlertCircle className="size-10 text-amber-400" />
            <div>
              <p className="text-sm font-semibold text-white">Video tidak dapat diputar langsung di browser ini</p>
              <p className="mt-1 text-xs text-slate-400">
                Format atau codec video mungkin tidak didukung browser. Anda tetap dapat mengunduh atau membukanya di
                tab baru.
              </p>
            </div>
            <a
              href={directVideoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white transition hover:bg-primary-container"
            >
              <ExternalLink className="size-3.5" />
              Buka / Unduh Video
            </a>
          </div>
        ) : (
          <video
            key={directVideoUrl}
            controls
            playsInline
            preload="metadata"
            src={directVideoUrl}
            onError={() => onVideoError(directVideoUrl)}
            className="aspect-video max-h-[520px] w-full bg-black object-contain"
          >
            <track kind="captions" label="Teks bahasa Indonesia" default />
            Browser Anda tidak mendukung pemutar video HTML5.
          </video>
        )}
      </div>
    );
  } else {
    playerNode = (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-outline p-10 text-center dark:border-[#3f3f3f]">
        <PlayCircle className="size-10 text-muted/60" />
        <p className="text-sm font-semibold text-on-surface">Pratinjau video belum tersedia</p>
        <p className="text-xs text-muted">URL atau file video tidak ditemukan untuk materi ini.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {playerNode}
      {rawText && !isContentOnlyUrl && (
        <div className="rounded-xl border border-outline/40 bg-surface-low/40 p-4 text-xs leading-relaxed text-on-surface dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/40">
          <p className="mb-1 font-semibold uppercase tracking-wider text-muted">Catatan / Deskripsi Video</p>
          <p className="whitespace-pre-line">{rawText.replace(/<[^<>]{0,200}>/g, '')}</p>
        </div>
      )}
    </div>
  );
}

VideoMaterialPreview.propTypes = {
  material: PropTypes.shape({
    title: PropTypes.string,
    content: PropTypes.string,
    original_file_name: PropTypes.string,
  }).isRequired,
  fileUrl: PropTypes.string,
  videoErrorSrc: PropTypes.string,
  onVideoError: PropTypes.func.isRequired,
};

function ImageMaterialPreview({ material, fileUrl }) {
  return (
    <div className="space-y-3">
      {fileUrl ? (
        <div className="overflow-hidden rounded-2xl border border-outline/50 bg-surface-low/40 shadow-sm dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/50">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline/40 bg-surface-low/80 px-4 py-2.5 text-xs dark:border-[#2e2e2e] dark:bg-[#242424]/80">
            <span className="flex min-w-0 items-center gap-2 font-semibold text-on-surface">
              <ImageIcon className="size-4 shrink-0 text-primary" />
              <span className="truncate">{material.original_file_name || material.title}</span>
            </span>
            <div className="flex items-center gap-2">
              <a
                href={fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-outline bg-white px-2.5 py-1 font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
              >
                <Maximize2 className="size-3.5" />
                Ukuran Penuh
              </a>
              <a
                href={buildDownloadHref(fileUrl)}
                download
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 font-semibold text-white transition hover:bg-primary-container"
              >
                <Download className="size-3.5" />
                Unduh
              </a>
            </div>
          </div>
          <div className="flex items-center justify-center bg-slate-100/70 p-4 dark:bg-[#121212]/60">
            <img
              src={fileUrl}
              alt={material.title}
              className="max-h-[520px] w-auto rounded-lg object-contain shadow-sm"
            />
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-outline p-8 text-center text-sm text-muted">
          File gambar tidak ditemukan.
        </div>
      )}
      {material.content && (
        <div className="rounded-xl border border-outline/40 bg-surface-low/40 p-3.5 text-xs text-muted dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/40">
          <span className="font-semibold text-on-surface">Keterangan: </span>
          {material.content}
        </div>
      )}
    </div>
  );
}

ImageMaterialPreview.propTypes = {
  material: PropTypes.shape({
    title: PropTypes.string,
    content: PropTypes.string,
    original_file_name: PropTypes.string,
  }).isRequired,
  fileUrl: PropTypes.string,
};

function AudioMaterialPreview({ material, fileUrl }) {
  return (
    <div className="space-y-4 rounded-2xl border border-outline bg-surface-elevated p-6 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl border border-outline bg-surface-low text-primary dark:border-[#2e2e2e] dark:bg-[#242424] dark:text-[#ff5f63]">
            <Headphones className="size-6" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-bold text-on-surface">{material.title}</p>
            <p className="truncate text-xs text-muted">
              {material.original_file_name || 'File rekaman audio pembelajaran'}
            </p>
          </div>
        </div>
        {fileUrl && (
          <a
            href={buildDownloadHref(fileUrl)}
            download
            className="inline-flex items-center gap-1.5 rounded-lg border border-outline bg-white px-3 py-1.5 text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]"
          >
            <Download className="size-3.5" />
            Unduh Audio
          </a>
        )}
      </div>
      {fileUrl ? (
        <audio controls preload="metadata" src={fileUrl} className="w-full">
          <track kind="captions" label="Transkrip audio" default />
        </audio>
      ) : (
        <p className="text-xs text-red-600">File audio tidak tersedia.</p>
      )}
    </div>
  );
}

AudioMaterialPreview.propTypes = {
  material: PropTypes.shape({
    title: PropTypes.string,
    original_file_name: PropTypes.string,
  }).isRequired,
  fileUrl: PropTypes.string,
};

function DocumentMaterialPreview({ material, fileUrl }) {
  const ext = getFileExtension(material.original_file_name);
  return (
    <div className="rounded-2xl border border-outline/50 bg-surface-low/40 p-6 shadow-sm dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/50">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-blue-600/10 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300">
            <File className="size-6" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                {ext}
              </span>
              <p className="truncate font-bold text-on-surface">{material.original_file_name || material.title}</p>
            </div>
            <p className="mt-1 text-xs text-muted">
              Dokumen Office / ODF tidak dapat dirender langsung di browser — silakan unduh untuk membuka.
            </p>
          </div>
        </div>
        {fileUrl && (
          <a
            href={buildDownloadHref(fileUrl)}
            download
            className="inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white transition hover:bg-primary-container"
          >
            <Download className="size-4" />
            Unduh Dokumen
          </a>
        )}
      </div>
    </div>
  );
}

DocumentMaterialPreview.propTypes = {
  material: PropTypes.shape({
    title: PropTypes.string,
    original_file_name: PropTypes.string,
  }).isRequired,
  fileUrl: PropTypes.string,
};

function LinkMaterialPreview({ material }) {
  return (
    <div className="rounded-2xl border border-outline/50 bg-surface-low/40 p-6 shadow-sm dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/50">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-teal-600/10 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
            <Link2 className="size-6" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                <Globe className="size-3" />
                {getHostname(material.content)}
              </span>
            </div>
            <p className="mt-1 font-bold text-on-surface">{material.title}</p>
            <a
              href={material.content}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-0.5 block truncate text-xs text-primary underline"
            >
              {material.content}
            </a>
          </div>
        </div>
        <a
          href={material.content}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white transition hover:bg-primary-container"
        >
          <ExternalLink className="size-4" />
          Kunjungi Tautan
        </a>
      </div>
    </div>
  );
}

LinkMaterialPreview.propTypes = {
  material: PropTypes.shape({
    title: PropTypes.string,
    content: PropTypes.string,
  }).isRequired,
};

// Unified previewer for text, video, PDF, image, audio, Office docs, and external links.
export default function MaterialContentPreview({ material }) {
  const [videoErrorSrc, setVideoErrorSrc] = useState('');
  const fileUrl = resolveMaterialFileUrl(material);

  if (!material) return null;

  const type = material.material_type;
  if (type === 'text') return <TextMaterialPreview material={material} />;
  if (type === 'video') {
    return (
      <VideoMaterialPreview
        material={material}
        fileUrl={fileUrl}
        videoErrorSrc={videoErrorSrc}
        onVideoError={setVideoErrorSrc}
      />
    );
  }
  if (type === 'pdf' || (type === 'document' && /\.pdf$/i.test(material.original_file_name || ''))) {
    return fileUrl ? (
      <Suspense
        fallback={
          <div className="h-[420px] rounded-xl border border-outline/60 bg-surface-low/60 p-6 text-center text-xs text-muted">
            Memuat pratinjau dokumen PDF...
          </div>
        }
      >
        <PdfCanvasViewer
          fileUrl={fileUrl}
          fileName={material.original_file_name || `${material.title || 'Dokumen'}.pdf`}
        />
      </Suspense>
    ) : (
      <div className="rounded-xl border border-dashed border-outline p-8 text-center text-sm text-muted">
        File PDF tidak ditemukan di server.
      </div>
    );
  }
  if (type === 'image') return <ImageMaterialPreview material={material} fileUrl={fileUrl} />;
  if (type === 'audio') return <AudioMaterialPreview material={material} fileUrl={fileUrl} />;
  if (type === 'document') return <DocumentMaterialPreview material={material} fileUrl={fileUrl} />;
  if (type === 'link') return <LinkMaterialPreview material={material} />;

  return (
    <div className="rounded-xl border border-dashed border-outline p-6 text-center text-sm text-muted">
      Pratinjau untuk tipe materi ini tidak tersedia.
    </div>
  );
}

MaterialContentPreview.propTypes = {
  material: PropTypes.shape({
    material_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    submission_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    material_type: PropTypes.string,
    title: PropTypes.string,
    content: PropTypes.string,
    fileUrl: PropTypes.string,
    file_path: PropTypes.string,
    original_file_name: PropTypes.string,
  }),
};
