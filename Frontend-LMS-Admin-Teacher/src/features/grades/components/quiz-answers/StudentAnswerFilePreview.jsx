import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Download, Eye, FileText } from 'lucide-react';
import { fetchApi } from '../../../../api/client';
import Button from '../../../../components/Button';
import showAlert from '../../../../utils/alert';

const PdfCanvasViewer = lazy(() => import('../../../materials/PdfCanvasViewer'));

// Renders a student image upload onto a <canvas> via Blob URL (prevents CORS taint and opens the lightbox on click).
function ImageCanvasPreview({ blobUrl, alt }) {
  const canvasRef = useRef(null);
  const [dimensions, setDimensions] = useState(null);

  useEffect(() => {
    if (!blobUrl) return undefined;
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (!active || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      setDimensions({ w: canvas.width, h: canvas.height });
    };
    img.src = blobUrl;
    return () => {
      active = false;
    };
  }, [blobUrl]);

  return (
    <div className="space-y-2">
      <div className="overflow-auto rounded-xl border border-outline/60 bg-slate-950/5 p-3 dark:border-[#3f3f3f] dark:bg-[#121212]/60">
        <canvas
          ref={canvasRef}
          aria-label={alt}
          title="Klik untuk memperbesar gambar jawaban"
          onClick={() => {
            if (!blobUrl) return;
            window.dispatchEvent(
              new CustomEvent('dls:open-image-preview', {
                detail: {
                  src: blobUrl,
                  alt: alt || 'Gambar jawaban student',
                  width: dimensions?.w || 0,
                  height: dimensions?.h || 0,
                },
              })
            );
          }}
          className="mx-auto block max-h-[60vh] max-w-full cursor-zoom-in rounded-lg shadow-xs"
          style={{ height: 'auto' }}
        />
      </div>
      {dimensions && (
        <p className="text-right font-mono text-[11px] text-muted">
          Canvas Preview · {dimensions.w} × {dimensions.h} px
        </p>
      )}
    </div>
  );
}

ImageCanvasPreview.propTypes = {
  blobUrl: PropTypes.string,
  alt: PropTypes.string,
};

function renderFileBlobPreview({ loading, error, blobUrl, isPdf, isImage, answer }) {
  if (loading) {
    return (
      <div className="grid min-h-32 place-items-center rounded-xl border border-outline/50 bg-surface-low/40 text-xs text-muted">
        Memuat pratinjau canvas...
      </div>
    );
  }
  if (error) {
    return <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">{error}</p>;
  }
  if (!blobUrl) return null;
  if (isPdf) {
    return (
      <Suspense
        fallback={
          <div className="h-[360px] rounded-xl border border-outline/50 bg-surface-low/40 p-4 text-center text-xs text-muted">
            Memuat penampil PDF...
          </div>
        }
      >
        <PdfCanvasViewer fileUrl={blobUrl} fileName={answer.originalName || 'Dokumen PDF'} />
      </Suspense>
    );
  }
  if (isImage) {
    return <ImageCanvasPreview blobUrl={blobUrl} alt={answer.originalName || 'Gambar jawaban'} />;
  }
  return (
    <p className="text-xs text-muted">
      Format dokumen ini tidak mendukung pratinjau langsung. Gunakan tombol Unduh di atas.
    </p>
  );
}

// Fetches uploaded answer files lazily as Blob URLs for inline PDF/image canvas preview and download.
export default function StudentAnswerFilePreview({ answer }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [blobUrl, setBlobUrl] = useState('');
  const [mime, setMime] = useState(answer?.mimeType || '');
  const [error, setError] = useState('');

  useEffect(
    () => () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    },
    [blobUrl]
  );

  async function loadBlob() {
    if (!answer?.fileUrl) return;
    if (blobUrl) {
      setOpen((prev) => !prev);
      return;
    }
    setOpen(true);
    setLoading(true);
    setError('');
    try {
      const res = await fetchApi(answer.fileUrl);
      if (!res.ok) throw new Error('Gagal memuat file jawaban student.');
      const ct = res.headers.get('content-type') || answer.mimeType || '';
      const blob = await res.blob();
      setMime(ct || blob.type || '');
      setBlobUrl(URL.createObjectURL(blob));
    } catch (e) {
      setError(e.message || 'Gagal membuka pratinjau file.');
    } finally {
      setLoading(false);
    }
  }

  async function downloadFile() {
    if (!answer?.fileUrl) return;
    try {
      let url = blobUrl;
      let temp = false;
      if (!url) {
        const res = await fetchApi(answer.fileUrl);
        if (!res.ok) throw new Error('Gagal mengunduh file.');
        url = URL.createObjectURL(await res.blob());
        temp = true;
      }
      const a = document.createElement('a');
      a.href = url;
      a.download = answer.originalName || 'jawaban-student';
      a.click();
      if (temp) setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      void showAlert.error('Gagal Mengunduh File', e.message);
    }
  }

  const ext = String(answer?.originalName || answer?.filePath || '')
    .split('.')
    .pop()
    .toLowerCase();
  const isPdf = mime.includes('pdf') || ext === 'pdf';
  const isImage = mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext);
  const sizeKb = answer?.size ? `${(Number(answer.size) / 1024).toFixed(1)} KB` : '';

  if (!answer?.fileUrl) {
    return <p className="text-xs italic text-muted">Student belum mengunggah file jawaban.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline/60 bg-surface-low/60 px-3.5 py-2.5 dark:border-[#3f3f3f] dark:bg-[#242424]/50">
        <div className="flex min-w-0 items-center gap-2.5">
          <FileText className="size-4 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-on-surface">{answer.originalName}</p>
            <p className="text-[11px] text-muted">
              {ext.toUpperCase()} {sizeKb ? `· ${sizeKb}` : ''}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {(isPdf || isImage) && (
            <Button
              type="button"
              size="xs"
              variant="outline"
              icon={<Eye className="size-3.5" />}
              onClick={loadBlob}
              loading={loading}
            >
              {open ? 'Tutup Pratinjau' : 'Pratinjau Canvas'}
            </Button>
          )}
          <Button
            type="button"
            size="xs"
            variant="secondary"
            icon={<Download className="size-3.5" />}
            onClick={downloadFile}
          >
            Unduh
          </Button>
        </div>
      </div>

      {open && <div>{renderFileBlobPreview({ loading, error, blobUrl, isPdf, isImage, answer })}</div>}
    </div>
  );
}

StudentAnswerFilePreview.propTypes = {
  answer: PropTypes.shape({
    fileUrl: PropTypes.string,
    filePath: PropTypes.string,
    mimeType: PropTypes.string,
    originalName: PropTypes.string,
    size: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  }),
};
