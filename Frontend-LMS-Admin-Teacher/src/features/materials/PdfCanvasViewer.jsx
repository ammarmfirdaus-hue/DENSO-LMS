import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { AlertCircle, Download, ExternalLink, FileBadge, Loader2, ZoomIn, ZoomOut } from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

// Renders a single PDF page onto a HiDPI-capped canvas (max 2x DPR), cancelling stale renders on zoom/unmount.
function PdfPageCanvas({ pdfDoc, pageNumber, scale }) {
  const canvasRef = useRef(null);
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let renderTask = null;

    async function renderPage() {
      const canvas = canvasRef.current;
      if (!canvas || !pdfDoc) return;
      setRendering(true);
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const context = canvas.getContext('2d');
        if (!context) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderTask = page.render({ canvasContext: context, viewport });
        await renderTask.promise;
      } catch (err) {
        if (err?.name !== 'RenderingCancelledException') {
          // Ignore cancelled renders on zoom/unmount
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    void renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel?.();
    };
  }, [pdfDoc, pageNumber, scale]);

  return (
    <div className="relative flex flex-col items-center">
      <div className="relative overflow-hidden rounded-lg border border-outline/40 bg-white shadow-md dark:border-[#3f3f3f]">
        {rendering && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/70">
            <Loader2 className="size-5 animate-spin text-primary" />
          </div>
        )}
        <canvas ref={canvasRef} className="block max-w-full" />
      </div>
      <span className="mt-1.5 text-[11px] font-medium text-muted">Halaman {pageNumber}</span>
    </div>
  );
}

PdfPageCanvas.propTypes = {
  pdfDoc: PropTypes.shape({
    getPage: PropTypes.func.isRequired,
  }).isRequired,
  pageNumber: PropTypes.number.isRequired,
  scale: PropTypes.number.isRequired,
};

// Canvas-based PDF viewer that fetches with credentials and renders every page inline with zoom controls.
export default function PdfCanvasViewer({ fileUrl, fileName }) {
  const [pdfDoc, setPdfDoc] = useState(null);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.15);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Fetch bytes with session cookies so pdfjs can render protected files, destroying the doc on cleanup.
  useEffect(() => {
    if (!fileUrl) return;
    let cancelled = false;
    let loadedDoc = null;

    async function loadPdf() {
      setLoading(true);
      setError('');
      setPdfDoc(null);
      setNumPages(0);
      try {
        const res = await fetch(fileUrl, { credentials: 'include' });
        if (!res.ok) throw new Error(`Gagal memuat dokumen (HTTP ${res.status}).`);
        const buffer = await res.arrayBuffer();
        if (cancelled) return;
        const loadingTask = pdfjsLib.getDocument({ data: buffer });
        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          loadedDoc.destroy?.();
          return;
        }
        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages || 0);
      } catch (err) {
        if (!cancelled) setError(err?.message || 'Gagal merender dokumen PDF.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadPdf();
    return () => {
      cancelled = true;
      loadedDoc?.destroy?.();
    };
  }, [fileUrl]);

  const zoomPercent = Math.round((scale / 1.15) * 100);

  return (
    <div className="overflow-hidden rounded-2xl border border-outline/50 bg-slate-100/80 shadow-sm dark:border-[#2e2e2e] dark:bg-[#121212]/70">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline/40 bg-surface-low/90 px-4 py-2.5 text-xs dark:border-[#2e2e2e] dark:bg-[#1a1a1a]">
        <div className="flex min-w-0 items-center gap-2">
          <FileBadge className="size-4 shrink-0 text-primary" />
          <span className="truncate font-semibold text-on-surface">{fileName || 'Dokumen.pdf'}</span>
          {numPages > 0 && (
            <span className="shrink-0 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary dark:bg-red-950/50 dark:text-red-300">
              {numPages} Halaman
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center rounded-md border border-outline bg-white dark:border-[#3f3f3f] dark:bg-[#242424]">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.65, Number((s - 0.15).toFixed(2))))}
              title="Perkecil"
              className="grid size-7 place-items-center text-muted transition hover:text-on-surface"
            >
              <ZoomOut className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setScale(1.15)}
              title="Reset zoom"
              className="border-x border-outline/50 px-2 text-[11px] font-semibold text-on-surface dark:border-[#3f3f3f]"
            >
              {zoomPercent}%
            </button>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
              title="Perbesar"
              className="grid size-7 place-items-center text-muted transition hover:text-on-surface"
            >
              <ZoomIn className="size-3.5" />
            </button>
          </div>

          <a
            href={fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-outline bg-white px-2.5 font-semibold text-on-surface transition hover:border-primary/50 hover:text-primary dark:border-[#3f3f3f] dark:bg-[#242424]"
          >
            <ExternalLink className="size-3.5" />
            Tab Baru
          </a>
          <a
            href={`${fileUrl}${fileUrl.includes('?') ? '&' : '?'}download=1`}
            download
            className="inline-flex h-7 items-center gap-1 rounded-md bg-primary px-2.5 font-semibold text-white transition hover:bg-primary-container"
          >
            <Download className="size-3.5" />
            Unduh
          </a>
        </div>
      </div>

      {/* Canvas Pages Container */}
      <div className="max-h-[580px] space-y-5 overflow-auto p-4 sm:p-6">
        {loading && (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs text-muted">
            <Loader2 className="size-7 animate-spin text-primary" />
            <span>Memuat seluruh halaman dokumen ke canvas…</span>
          </div>
        )}

        {error && (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <AlertCircle className="size-8 text-amber-500" />
            <p className="text-xs font-semibold text-on-surface">{error}</p>
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white"
            >
              <ExternalLink className="size-3.5" />
              Buka Dokumen di Tab Baru
            </a>
          </div>
        )}

        {!loading &&
          !error &&
          pdfDoc &&
          Array.from({ length: numPages }, (_, idx) => (
            <PdfPageCanvas key={idx + 1} pdfDoc={pdfDoc} pageNumber={idx + 1} scale={scale} />
          ))}
      </div>
    </div>
  );
}

PdfCanvasViewer.propTypes = {
  fileUrl: PropTypes.string.isRequired,
  fileName: PropTypes.string,
};
