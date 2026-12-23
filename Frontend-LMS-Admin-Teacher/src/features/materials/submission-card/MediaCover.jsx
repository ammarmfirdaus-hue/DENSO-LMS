import {
  Camera,
  File,
  FileBadge,
  FileText,
  Film,
  Headphones,
  Image,
  Link2,
  Music,
  Play,
  PlayCircle,
} from 'lucide-react';
import ProgressiveImage from '../../../components/ProgressiveImage';

export const STATUS_LABEL = {
  pending_admin: 'Menunggu admin',
  pending_review: 'Menunggu reviewer',
  approved: 'Disetujui reviewer',
  rejected: 'Perlu diperbaiki',
  published: 'Terbit untuk student',
};

export const TYPE_ICON = {
  text: FileText,
  video: PlayCircle,
  pdf: FileBadge,
  image: Image,
  document: File,
  audio: Headphones,
  link: Link2,
};

// Parses HTTPS external links into thumbnail/embed metadata for YouTube, TikTok, and Instagram.
export function externalPreview(value = '') {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be' || host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const id =
        host === 'youtu.be'
          ? url.pathname.split('/').filter(Boolean)[0]
          : url.searchParams.get('v') || url.pathname.match(/\/(?:embed|shorts)\/([^/?]+)/)?.[1];
      if (id && /^[A-Za-z0-9_-]{6,20}$/.test(id)) {
        return { platform: 'YouTube', Icon: PlayCircle, image: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, url: value };
      }
    }
    if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
      const id = url.pathname.match(/\/video\/(\d+)/)?.[1];
      return { platform: 'TikTok', Icon: Music, embed: id ? `https://www.tiktok.com/player/v1/${id}?description=0&music_info=0` : null, url: value };
    }
    if (host === 'instagram.com' || host.endsWith('.instagram.com')) {
      const match = url.pathname.match(/^\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/);
      const pathType = match?.[1] === 'reels' ? 'reel' : match?.[1];
      return { platform: 'Instagram', Icon: Camera, embed: match ? `https://www.instagram.com/${pathType}/${match[2]}/embed/` : null, url: value };
    }
    return { platform: host, Icon: Link2, url: value };
  } catch {
    return null;
  }
}

// Picks a clickable thumbnail, inline iframe embed, or fallback card cover per material type.
export default function MediaCover({ item, onPreview }) {
  const preview = externalPreview(item.content || '');
  const wrapClass = 'relative h-28 w-full overflow-hidden sm:h-auto sm:aspect-video';

  if (item.material_type === 'video' && item.file_path) {
    return (
      <button type="button" data-dls-action-ignore="true" data-no-preview="true" onClick={onPreview} className={`group block bg-slate-900 text-left ${wrapClass}`} aria-label={`Pratinjau video ${item.title}`}>
        <span className="absolute inset-0 grid place-items-center text-white">
          <span className="grid size-12 place-items-center rounded-full bg-black/55 transition group-hover:scale-105 sm:size-14">
            <Play className="ml-0.5 size-6 fill-current" />
          </span>
        </span>
        <span className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-black/65 px-3 py-1.5 text-[11px] font-medium text-white sm:py-2 sm:text-xs">
          <Film className="size-3.5 shrink-0" />
          <span className="truncate">{item.original_file_name || 'File video'}</span>
        </span>
      </button>
    );
  }

  if (preview?.image) {
    return (
      <button type="button" data-dls-action-ignore="true" data-no-preview="true" onClick={onPreview} className={`group block bg-slate-900 text-left ${wrapClass}`} aria-label={`Buka pratinjau ${preview.platform}: ${item.title}`}>
        <ProgressiveImage src={preview.image} alt={`Thumbnail ${item.title}`} className="size-full object-cover transition duration-200 group-hover:scale-[1.02]" skeletonClassName="bg-slate-800" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
        <span className="absolute inset-0 grid place-items-center bg-black/20 text-white">
          <span className="grid size-10 place-items-center rounded-full bg-black/60 transition group-hover:scale-105 sm:size-12">
            <Play className="ml-0.5 size-5 fill-current" />
          </span>
        </span>
        <span className="absolute bottom-2 left-2 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white">YouTube</span>
      </button>
    );
  }

  if (preview?.embed) {
    return (
      <div className={`bg-slate-950 ${wrapClass}`}>
        <iframe title={`${preview.platform}: ${item.title}`} src={preview.embed} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; web-share" allowFullScreen className="size-full border-0" />
      </div>
    );
  }

  const label = preview?.platform || (item.material_type === 'video' ? 'Video materi' : item.material_type === 'link' ? 'Tautan materi' : item.original_file_name || 'Konten materi');
  const CoverIcon = preview?.Icon || TYPE_ICON[item.material_type] || FileText;
  const color =
    preview?.platform === 'TikTok'
      ? 'bg-slate-950 text-white'
      : preview?.platform === 'Instagram'
        ? 'bg-fuchsia-700 text-white'
        : 'bg-surface-low text-on-surface-variant dark:bg-[#242424] dark:text-[#dedede]';

  return (
    <button type="button" data-dls-action-ignore="true" onClick={onPreview} className={`group flex flex-col items-center justify-center gap-2 px-4 text-center ${color} ${wrapClass}`} aria-label={`Buka pratinjau ${item.title}`}>
      <span className="grid size-11 place-items-center rounded-full border border-current/20 bg-white/20 dark:bg-black/20">
        <CoverIcon className="size-5" />
      </span>
      <span className="max-w-full truncate text-[11px] font-semibold sm:text-xs">{label}</span>
      {preview?.url && <span className="max-w-full truncate text-[10px] opacity-80">Buka pratinjau materi</span>}
    </button>
  );
}

