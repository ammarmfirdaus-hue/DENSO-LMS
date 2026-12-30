import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { registerModalLayer } from '../utils/modalStack';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Image as ImageIcon,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';

const EXCLUDED_SRC_RE = /(denso-vector-logo|dls-admin-teacher-|dls-student-pwa-|brand-placeholder)/i;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

function isLogoAlt(alt) {
  const clean = String(alt || '').trim();
  return /^logo\b/i.test(clean) || /^denso(\s+lms|\s+learning)?$/i.test(clean);
}

// Filters out logos, broken/tiny images, header/aside icons, and opted-out elements.
export function isPreviewableImageElement(img) {
  if (img?.tagName !== 'IMG') return false;
  if (!img.complete || img.naturalWidth === 0) return false;
  if (
    img.closest(
      '[data-dls-image-preview-modal], [data-no-preview="true"], .dls-pwa-banner, footer, .driver-popover'
    )
  ) {
    return false;
  }
  // Exclude header/sidebar logos while still allowing images rendered inside dialog modals.
  if (img.closest('header, aside') && !img.closest('dialog, [role="dialog"]')) return false;

  const rawSrc = img.currentSrc || img.getAttribute('src') || '';
  if (!rawSrc || EXCLUDED_SRC_RE.test(rawSrc)) return false;
  if (isLogoAlt(img.getAttribute('alt'))) return false;

  const rect = img.getBoundingClientRect();
  if (rect.width < 20 && rect.height < 20) return false;
  return true;
}

function resolveImgLabel(img) {
  return (
    img.dataset.previewTitle ||
    img.getAttribute('alt') ||
    img.getAttribute('title') ||
    'Pratinjau Gambar'
  ).trim();
}

function collectGalleryItems(clickedImg) {
  const scope = clickedImg.closest('dialog, [role="dialog"]') || clickedImg.closest('main') || document.body;
  const allImgs = Array.from(scope.querySelectorAll('img')).filter(isPreviewableImageElement);
  const items = [];
  const seen = new Set();
  for (const el of allImgs) {
    const src = el.currentSrc || el.getAttribute('src') || '';
    if (!src || seen.has(src)) continue;
    seen.add(src);
    items.push({
      src,
      alt: resolveImgLabel(el),
      width: el.naturalWidth || 0,
      height: el.naturalHeight || 0
    });
  }
  const clickedSrc = clickedImg.currentSrc || clickedImg.getAttribute('src') || '';
  let activeIndex = items.findIndex((item) => item.src === clickedSrc);
  if (activeIndex === -1 && clickedSrc) {
    items.unshift({
      src: clickedSrc,
      alt: resolveImgLabel(clickedImg),
      width: clickedImg.naturalWidth || 0,
      height: clickedImg.naturalHeight || 0
    });
    activeIndex = 0;
  }
  return { items, activeIndex: Math.max(0, activeIndex) };
}

// Global lightbox modal supporting gallery navigation, zoom/rotate, download, and custom open events.
export default function GlobalImagePreview() {
  const [viewer, setViewer] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [dims, setDims] = useState({ width: 0, height: 0 });
  const modalId = useId();
  const dialogRef = useRef(null);
  const [zIndex, setZIndex] = useState(240);

  const closeViewer = useCallback(() => {
    setViewer(null);
    setZoom(1);
    setRotation(0);
  }, []);

  const openDirectPreview = useCallback(({ src, alt = 'Pratinjau Gambar', width = 0, height = 0 }) => {
    if (!src) return;
    setZoom(1);
    setRotation(0);
    setDims({ width, height });
    setViewer({
      items: [{ src, alt, width, height }],
      index: 0
    });
  }, []);

  const stepIndex = useCallback((delta) => {
    setViewer((prev) => {
      if (!prev || prev.items.length <= 1) return prev;
      const nextIdx = (prev.index + delta + prev.items.length) % prev.items.length;
      return { ...prev, index: nextIdx };
    });
    setZoom(1);
    setRotation(0);
  }, []);

  // Intercepts capture-phase clicks on previewable <img> tags and listens for dls:open-image-preview events.
  useEffect(() => {
    const handleCaptureClick = (event) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      const img = target?.tagName === 'IMG' ? target : null;
      if (!isPreviewableImageElement(img)) return;

      event.preventDefault();
      event.stopPropagation();

      const { items, activeIndex } = collectGalleryItems(img);
      if (!items.length) return;
      const active = items[activeIndex];
      setZoom(1);
      setRotation(0);
      setDims({ width: active.width || 0, height: active.height || 0 });
      setViewer({ items, index: activeIndex });
    };

    const handleCustomOpen = (event) => {
      const detail = event?.detail;
      if (detail?.src) openDirectPreview(detail);
    };

    document.addEventListener('click', handleCaptureClick, true);
    window.addEventListener('dls:open-image-preview', handleCustomOpen);
    return () => {
      document.removeEventListener('click', handleCaptureClick, true);
      window.removeEventListener('dls:open-image-preview', handleCustomOpen);
    };
  }, [openDirectPreview]);

  // Locks background with inert + scroll lock and binds keyboard shortcuts (Esc, Arrows, +/-, 0, R).
  useLayoutEffect(() => {
    if (!viewer) return undefined;
    const layer = registerModalLayer(modalId, closeViewer, 240, dialogRef.current);
    setZIndex(layer.zIndex);
    layer.setContainer(dialogRef.current);
    return () => layer.cleanup();
  }, [viewer, modalId, closeViewer]);

  useEffect(() => {
    if (!viewer) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepIndex(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepIndex(1);
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        setZoom((z) => Math.min(MAX_ZOOM, Number((z + 0.25).toFixed(2))));
      } else if (event.key === '-') {
        event.preventDefault();
        setZoom((z) => Math.max(MIN_ZOOM, Number((z - 0.25).toFixed(2))));
      } else if (event.key === '0') {
        event.preventDefault();
        setZoom(1);
        setRotation(0);
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        setRotation((deg) => (deg + 90) % 360);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [viewer, stepIndex]);

  if (!viewer) return null;

  const current = viewer.items[viewer.index] || viewer.items[0];
  if (!current) return null;

  const hasGallery = viewer.items.length > 1;
  const shownWidth = dims.width || current.width || 0;
  const shownHeight = dims.height || current.height || 0;

  async function handleDownload() {
    try {
      const res = await fetch(current.src, { credentials: 'include' });
      if (!res.ok) throw new Error('download');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objUrl;
      const safeName = String(current.alt || 'gambar-denso-lms')
        .replace(/[^\w\s.-]+/g, '')
        .trim()
        .replace(/\s+/g, '-')
        .slice(0, 60);
      link.download = safeName || 'gambar-denso-lms';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
    } catch {
      window.open(current.src, '_blank', 'noopener,noreferrer');
    }
  }

  const modalNode = (
    <dialog
      open
      ref={dialogRef}
      data-modal-layer="true"
      data-dls-image-preview-modal="true"
      aria-modal="true"
      aria-label={`Pratinjau gambar: ${current.alt}`}
      style={{ zIndex }}
      className="fixed inset-0 m-0 flex h-dvh max-h-none w-full max-w-none flex-col border-0 bg-slate-950/92 p-0 text-white overscroll-contain backdrop-blur-sm"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Area luar pratinjau gambar"
        data-dls-action-ignore="true"
        className="absolute inset-0 cursor-default border-0 bg-transparent"
        onClick={closeViewer}
      />
      {/* Top Toolbar */}
      <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/80 px-3 py-2.5 sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 text-red-400">
            <ImageIcon className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white sm:text-sm">
              {current.alt || 'Pratinjau Gambar'}
            </p>
            <p className="font-mono text-[11px] text-slate-300">
              {shownWidth > 0 && shownHeight > 0 ? `${shownWidth} × ${shownHeight} px` : 'Gambar'}
              {hasGallery ? ` · ${viewer.index + 1} / ${viewer.items.length}` : ''}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5" data-dls-action-ignore="true">
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - 0.25).toFixed(2))))}
            disabled={zoom <= MIN_ZOOM}
            title="Perkecil (-)"
            aria-label="Perkecil gambar"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40 sm:size-9"
          >
            <ZoomOut className="size-4" />
          </button>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => {
              setZoom(1);
              setRotation(0);
            }}
            title="Reset zoom & rotasi (0)"
            aria-label="Reset zoom"
            className="inline-flex h-8 min-w-[50px] cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/10 px-2 font-mono text-[11px] font-semibold text-white transition hover:bg-white/20 sm:h-9"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + 0.25).toFixed(2))))}
            disabled={zoom >= MAX_ZOOM}
            title="Perbesar (+)"
            aria-label="Perbesar gambar"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40 sm:size-9"
          >
            <ZoomIn className="size-4" />
          </button>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={() => setRotation((deg) => (deg + 90) % 360)}
            title="Putar 90° (R)"
            aria-label="Putar gambar 90 derajat"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white transition hover:bg-white/20 sm:size-9"
          >
            <RotateCw className="size-4" />
          </button>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={handleDownload}
            title="Unduh gambar"
            aria-label="Unduh gambar"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white transition hover:bg-white/20 sm:size-9"
          >
            <Download className="size-4" />
          </button>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={closeViewer}
            title="Tutup (Esc)"
            aria-label="Tutup pratinjau gambar"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-red-500/40 bg-red-600 text-white transition hover:bg-red-500 sm:size-9"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {/* Center Stage */}
      <div className="pointer-events-none relative z-10 flex min-h-0 flex-1 overflow-auto p-3 sm:p-8">
        {hasGallery && (
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={(e) => {
              e.stopPropagation();
              stepIndex(-1);
            }}
            aria-label="Gambar sebelumnya"
            className="pointer-events-auto fixed left-2.5 top-1/2 z-10 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/20 bg-slate-900/80 text-white shadow-lg transition hover:bg-white/20 sm:left-5 sm:size-11"
          >
            <ChevronLeft className="size-5" />
          </button>
        )}

        <button
          type="button"
          data-dls-action-ignore="true"
          onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 1.75))}
          aria-label={`Sesuaikan zoom ${current.alt || 'gambar'}`}
          className="pointer-events-auto m-auto border-0 bg-transparent p-0 focus:outline-none"
        >
          <img
            src={current.src}
            alt={current.alt || 'Pratinjau Gambar'}
            onLoad={(e) => {
              const { naturalWidth, naturalHeight } = e.currentTarget;
              if (naturalWidth && naturalHeight) {
                setDims({ width: naturalWidth, height: naturalHeight });
              }
            }}
            style={{
              transform: `scale(${zoom}) rotate(${rotation}deg)`,
              transformOrigin: 'center center'
            }}
            className="max-h-[78dvh] max-w-[90vw] select-none rounded-xl border border-white/15 bg-slate-900/70 object-contain shadow-2xl transition-transform duration-150"
          />
        </button>

        {hasGallery && (
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={(e) => {
              e.stopPropagation();
              stepIndex(1);
            }}
            aria-label="Gambar berikutnya"
            className="pointer-events-auto fixed right-2.5 top-1/2 z-10 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/20 bg-slate-900/80 text-white shadow-lg transition hover:bg-white/20 sm:right-5 sm:size-11"
          >
            <ChevronRight className="size-5" />
          </button>
        )}
      </div>

      {/* Footer Hint */}
      <div className="relative z-10 hidden shrink-0 items-center justify-center border-t border-white/10 bg-slate-950/70 px-4 py-2 text-[11px] text-slate-300 sm:flex">
        Klik luar area gambar atau tekan <span className="mx-1 rounded bg-white/10 px-1.5 py-0.5 font-mono text-white">ESC</span> untuk menutup · Klik 2× pada gambar untuk perbesar
      </div>
    </dialog>
  );

  return createPortal(modalNode, document.body);
}
