import { useEffect, useState } from 'react';
import { AlertCircle, Film, PlayCircle, Trash2 } from 'lucide-react';
import { resolveDirectVideoUrl, resolveVideoEmbed } from './MaterialContentPreview';

function formatVideoDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// Inline video preview for local File selections (blob URL), existing uploads, or YouTube/Vimeo/MP4 links.
export default function VideoPreviewBox({
  file = null,
  url = '',
  existingFileUrl = '',
  existingFileName = '',
  onClearFile = null
}) {
  const [objectUrl, setObjectUrl] = useState('');
  const [meta, setMeta] = useState(null);
  const [playbackError, setPlaybackError] = useState(false);

  // Manage blob URL lifecycle for newly selected local files to avoid memory leaks.
  useEffect(() => {
    setMeta(null);
    setPlaybackError(false);
    if (!file) {
      setObjectUrl('');
      return undefined;
    }
    const created = URL.createObjectURL(file);
    setObjectUrl(created);
    return () => {
      URL.revokeObjectURL(created);
    };
  }, [file]);

  const embed = !file && url ? resolveVideoEmbed(url) : null;
  const directUrl = !file && !embed && url ? resolveDirectVideoUrl(url) : null;
  const playableSrc = objectUrl || directUrl || (!file && !url ? existingFileUrl : '');

  if (!playableSrc && !embed) return null;

  const displayName = file?.name || existingFileName || (embed ? `${embed.provider} Embed` : 'Video');
  const sizeLabel = file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : null;
  const durationLabel = meta?.duration ? formatVideoDuration(meta.duration) : null;
  const resolutionLabel = meta?.width && meta?.height ? `${meta.width}×${meta.height}` : null;
  const subParts = [sizeLabel, durationLabel, resolutionLabel].filter(Boolean);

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
            <span className="shrink-0 font-mono text-[11px] text-slate-400">
              ({subParts.join(' · ')})
            </span>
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

      {embed ? (
        <div className="aspect-video max-h-[340px] w-full bg-black">
          <iframe
            src={embed.embedUrl}
            title={`Pratinjau ${displayName}`}
            className="size-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      ) : playbackError ? (
        <div className="flex flex-col items-center justify-center gap-2 p-6 text-center text-slate-300">
          <AlertCircle className="size-7 text-amber-400" />
          <p className="text-xs font-semibold text-white">Pratinjau video tidak dapat diputar di browser ini</p>
          <p className="max-w-md text-[11px] text-slate-400">
            Codec atau format video mungkin tidak didukung langsung oleh pemutar HTML5 (disarankan MP4 H.264 / WebM). File tetap dapat diunggah jika diinginkan.
          </p>
        </div>
      ) : (
        <video
          key={playableSrc}
          src={playableSrc}
          controls
          preload="metadata"
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            setMeta({
              duration: v.duration,
              width: v.videoWidth,
              height: v.videoHeight
            });
          }}
          onError={() => setPlaybackError(true)}
          className="aspect-video max-h-[340px] w-full bg-black object-contain"
        >
          Browser Anda tidak mendukung pemutar video HTML5.
        </video>
      )}
    </div>
  );
}

