import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';
import ProgressiveImage from '../../../components/ProgressiveImage';
import { sanitizeHtml } from '../../../utils/sanitizeHtml';

export const REVIEW_TOKEN_KEY = 'dls_reviewer_portal_token';
export const REVIEW_INFO_KEY = 'dls_reviewer_portal_info';

export const statusLabel = {
  pending_review: 'Perlu ditinjau',
  approved: 'Disetujui',
  revision_requested: 'Perlu revisi',
  rejected: 'Perlu revisi',
  published: 'Terbit ke Student',
  draft: 'Draft (Ditarik)',
};

export function youtubeEmbed(value = '') {
  try {
    const url = new URL(value);
    let id = url.hostname.includes('youtu.be') ? url.pathname.slice(1) : url.searchParams.get('v');
    if (!id && url.pathname.startsWith('/embed/')) id = url.pathname.split('/')[2];
    return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  } catch {
    return null;
  }
}

export function roleLabel(r) {
  const v = String(r || '').toLowerCase();
  if (v === 'admin') return 'Admin';
  if (v === 'teacher') return 'Teacher';
  if (v === 'reviewer') return 'Reviewer';
  return v ? v.toUpperCase() : 'Pengelola';
}

// Allows only safe http(s) URLs for link-type materials, blocking javascript:/data: schemes.
function isSafeLinkUrl(value) {
  try {
    const parsed = new URL(String(value || ''), 'http://localhost');
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function renderInlineMaterialContent(type, item) {
  if (type === 'video') {
    const embed = youtubeEmbed(item.content);
    return embed ? (
      <div className="aspect-video overflow-hidden rounded-lg bg-black">
        <iframe
          title={item.title}
          src={embed}
          className="size-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      </div>
    ) : (
      <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">Tautan video tidak dapat ditampilkan.</p>
    );
  }
  if (!item.content) return null;
  if (!isSafeLinkUrl(item.content)) {
    return <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">Tautan materi tidak valid.</p>;
  }
  return (
    <a
      className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-white"
      href={item.content}
      target="_blank"
      rel="noopener noreferrer"
    >
      Buka Tautan Materi
    </a>
  );
}

// Renders sanitized rich text, embedded YouTube videos, or protected file previews inside the reviewer workspace.
export function MaterialPreviewRenderer({ item, fileUrl }) {
  if (!item) return null;
  const type = item.material_type;
  if (type === 'text') {
    return (
      <div
        className="prose prose-sm max-h-[50vh] max-w-none overflow-auto rounded-lg bg-white p-4 text-sm leading-7 text-on-surface dark:prose-invert dark:bg-[#1a1a1a]"
        dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.content || '<em>Belum ada konten teks.</em>') }}
      />
    );
  }
  if (!item.file_path) {
    return renderInlineMaterialContent(type, item);
  }
  if (!fileUrl) {
    return (
      <div className="grid min-h-32 place-items-center rounded-lg bg-surface-low text-sm text-muted">
        Memuat file materi…
      </div>
    );
  }
  if (type === 'image') {
    return (
      <div className="mx-auto max-h-[50vh] max-w-full overflow-hidden rounded-lg">
        <ProgressiveImage
          src={fileUrl}
          alt={item.title}
          className="mx-auto max-h-[50vh] max-w-full rounded-lg object-contain"
        />
      </div>
    );
  }
  if (type === 'video') {
    return (
      <video src={fileUrl} controls className="max-h-[50vh] w-full rounded-lg bg-black">
        <track kind="captions" label="Teks bahasa Indonesia" default />
      </video>
    );
  }
  if (type === 'audio') {
    return (
      <audio src={fileUrl} controls className="w-full">
        <track kind="captions" label="Transkrip audio" default />
      </audio>
    );
  }
  if (type === 'pdf')
    return <iframe title={item.title} src={fileUrl} className="h-[55vh] w-full rounded-lg border border-outline" />;
  return (
    <a
      className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-white"
      href={fileUrl}
      download={item.original_file_name || item.title}
    >
      Unduh {item.original_file_name || 'dokumen'}
    </a>
  );
}

MaterialPreviewRenderer.propTypes = {
  item: PropTypes.shape({
    material_type: PropTypes.string,
    content: PropTypes.string,
    file_path: PropTypes.string,
    title: PropTypes.string,
    original_file_name: PropTypes.string,
  }),
  fileUrl: PropTypes.string,
};

// Centered status card shown while redeeming a link or when the reviewer session is absent/expired.
export function PortalMessage({ title, message, loading = false }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-surface p-4 sm:p-8">
      <section className="dls-card-surface w-full max-w-lg rounded-xl p-8 text-center">
        <img
          src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo.png`}
          alt="DENSO"
          className="mx-auto size-14 object-contain dark:hidden"
        />
        <img
          src={`${import.meta.env.BASE_URL}assets/img/icon/denso-vector-logo-dark.png`}
          alt="DENSO"
          className="mx-auto hidden size-14 object-contain dark:block"
        />
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.08em] text-primary">
          DENSO LMS · Portal Reviewer
        </p>
        <h1 className="mt-2 text-2xl font-bold text-on-surface">{title}</h1>
        <p className="mt-2.5 text-sm leading-relaxed text-muted">{message}</p>
        {loading && <Loader2 className="mx-auto mt-5 size-6 animate-spin text-primary" aria-hidden="true" />}
      </section>
    </main>
  );
}

PortalMessage.propTypes = {
  title: PropTypes.string.isRequired,
  message: PropTypes.string,
  loading: PropTypes.bool,
};
