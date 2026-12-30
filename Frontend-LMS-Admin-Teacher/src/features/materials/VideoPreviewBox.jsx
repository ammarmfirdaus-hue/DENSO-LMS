import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { AlertCircle, Film, PlayCircle, Trash2 } from 'lucide-react';
import { resolveDirectVideoUrl, resolveVideoEmbed } from './MaterialContentPreview';

function formatVideoDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function renderVideoPreviewPlayer({
  sourceKey,
  videoRef,
  externalSrc,
  hasFile,
  embed,
  playbackError,
  displayName,
  onMetaLoaded,
  onPlaybackError,
}) {
  if (embed) {
    return (
      <div className="aspect-video max-h-[340px] w-full bg-black">
        <iframe
          src={embed.embedUrl}
          title={`Pratinjau ${displayName}`}
          className="size-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }
  if (playbackError) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 p-6 text-center text-slate-300">
        <AlertCircle className="size-7 text-amber-400" />
        <p className="text-xs font-semibold text-white">Pratinjau video tidak dapat diputar di browser ini</p>
        <p className="max-w-md text-[11px] text-slate-400">
          Codec atau format video mungkin tidak didukung langsung oleh pemutar HTML5 (disarankan MP4 H.264 / WebM). File
          tetap dapat diunggah jika diinginkan.
        </p>
      </div>
    );
  }
  return (
    <video
      key={sourceKey}
      ref={videoRef}
      src={hasFile ? undefined : externalSrc}
      controls
      preload="metadata"
      onLoadedMetadata={(e) => {
        const v = e.currentTarget;
        onMetaLoaded({
          sourceKey,
          duration: v.duration,
          width: v.videoWidth,
          height: v.videoHeight,
        });
      }}
      onError={() => onPlaybackError(sourceKey)}
      className="aspect-video max-h-[340px] w-full bg-black object-contain"
    >
      <track kind="captions" label="Teks bahasa Indonesia" default />
      Browser Anda tidak mendukung pemutar video HTML5.
    </video>
  );
}

function buildVideoSubParts(file, meta) {
  const sizeLabel = file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : null;
  const durationLabel = meta?.duration ? formatVideoDuration(meta.duration) : null;
  const resolutionLabel = meta?.width && meta?.height ? `${meta.width}×${meta.height}` : null;
  return [sizeLabel, durationLabel, resolutionLabel].filter(Boolean);
}

function resolveVideoDisplayName(file, existingFileName, embed) {
  if (file?.name) return file.name;
  if (existingFileName) return existingFileName;
  return embed ? `${embed.provider} Embed` : 'Video';
}

// Inline video preview for local File selections (blob URL), existing uploads, or YouTube/Vimeo/MP4 links.
export default function VideoPreviewBox({
  file = null,
  url = '',
  existingFileUrl = '',
  existingFileName = '',
  onClearFile = null,
}) {
  const videoRef = useRef(null);
  const [metaState, setMetaState] = useState(null);
  const [errorSourceKey, setErrorSourceKey] = useState('');

  const embed = !file && url ? resolveVideoEmbed(url) : null;
  const directUrl = !file && !embed && url ? resolveDirectVideoUrl(url) : null;
  const externalSrc = directUrl || (!file && !url ? existingFileUrl : '');
  const sourceKey = file ? `file:${file.name || ''}:${file.size || 0}:${file.lastModified || 0}` : externalSrc;
  const playbackError = Boolean(sourceKey) && errorSourceKey === sourceKey;

  // Bind blob object URL or adaptive HLS stream directly to the <video> element and clean up on unmount.
  useEffect(() => {
    const el = videoRef.current;
    if (!el || playbackError) return undefined;
    if (file) {
      const created = URL.createObjectURL(file);
      el.src = created;
      return () => {
        el.removeAttribute('src');
        URL.revokeObjectURL(created);
      };
    }
    if (/\.m3u8(\?|$)/i.test(externalSrc || '') && !el.canPlayType('application/vnd.apple.mpegurl')) {
      let cancelled = false;
      let hls = null;
      void import('hls.js')
        .then(({ default: Hls }) => {
          if (cancelled || !Hls?.isSupported?.()) return;
          hls = new Hls({ enableWorker: false });
          hls.loadSource(externalSrc);
          hls.attachMedia(el);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
        hls?.destroy();
      };
    }
    return undefined;
  }, [file, externalSrc, playbackError]);

  if (!file && !externalSrc && !embed) return null;

  const meta = metaState?.sourceKey === sourceKey ? metaState : null;
  const displayName = resolveVideoDisplayName(file, existingFileName, embed);
  const subParts = buildVideoSubParts(file, meta);

  return (
    <div className="mt-3 overflow-hidden rounded-xl border border-outline/60 bg-slate-950 shadow-xs dark:border-[#3f3f3f]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-3.5 py-2 text-xs text-slate-200">
        <div className="flex min-w-0 items-center gap-2">
          {embed ? (
            <PlayCircle className="size-4 shrink-0 text-red-400" />
          ) : (
            <Film className="size-4 shrink-0 text-red-400" />
          )}
          <span className="shrink-0 rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-300">
            Review Video
          </span>
          <span className="truncate font-semibold text-white">{displayName}</span>
          {subParts.length > 0 && (
            <span className="shrink-0 font-mono text-[11px] text-slate-400">({subParts.join(' · ')})</span>
          )}
        </div>
        {file && onClearFile && (
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={onClearFile}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-red-300 transition hover:bg-red-500/15 hover:text-red-200"
          >
            <Trash2 className="size-3.5" />
            Ganti / Hapus
          </button>
        )}
      </div>

      {renderVideoPreviewPlayer({
        sourceKey,
        videoRef,
        externalSrc,
        hasFile: Boolean(file),
        embed,
        playbackError,
        displayName,
        onMetaLoaded: setMetaState,
        onPlaybackError: setErrorSourceKey,
      })}
    </div>
  );
}

VideoPreviewBox.propTypes = {
  file: PropTypes.shape({
    name: PropTypes.string,
    size: PropTypes.number,
  }),
  url: PropTypes.string,
  existingFileUrl: PropTypes.string,
  existingFileName: PropTypes.string,
  onClearFile: PropTypes.func,
};
