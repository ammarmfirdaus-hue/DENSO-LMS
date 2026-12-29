import PropTypes from 'prop-types';
import { Award, Download, ExternalLink, FileText, QrCode, Trash2 } from 'lucide-react';
import { API_BASE } from '../../api/client';
import Button from '../../components/Button';
import Modal from '../../components/Modal';
import StatusBadge from '../../components/StatusBadge';
import {
  AWARD_TYPE_META,
  formatDateTime,
  formatFileSize,
  isImageFile,
  isPdfFile
} from './certificate-utils';

function CertificatePreviewFrame({ imgPreview, pdfPreview, viewUrl, cert }) {
  if (imgPreview) {
    return (
      <img
        src={viewUrl}
        alt={cert.title}
        className="mx-auto max-h-[380px] w-full object-contain bg-white dark:bg-[#121212]"
      />
    );
  }
  if (pdfPreview) {
    return (
      <iframe
        src={viewUrl}
        title={`Pratinjau ${cert.title}`}
        className="h-[380px] w-full border-0 bg-white"
      />
    );
  }
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <span className="grid size-14 place-items-center rounded-xl border border-outline bg-white text-primary dark:border-[#3f3f3f] dark:bg-[#1a1a1a]">
        <FileText className="size-7" />
      </span>
      <p className="mt-3 text-sm font-semibold text-on-surface">
        {cert.original_filename || 'Dokumen Lampiran'}
      </p>
      <p className="mt-1 text-xs text-muted">
        {formatFileSize(cert.file_size)} — klik Unduh untuk membuka dokumen ini.
      </p>
    </div>
  );
}

CertificatePreviewFrame.propTypes = {
  imgPreview: PropTypes.bool,
  pdfPreview: PropTypes.bool,
  viewUrl: PropTypes.string,
  cert: PropTypes.object.isRequired,
};

// Preview modal displaying inline image/PDF preview, metadata, download, and optional delete.
export default function CertificatePreviewModal({
  cert,
  onClose,
  canDelete,
  onDelete
}) {
  if (!cert) return null;

  const viewUrl = `${API_BASE}/certificates/${cert.certificate_id}/file`;
  const downloadUrl = `${API_BASE}/certificates/${cert.certificate_id}/file?download=1`;
  const meta = AWARD_TYPE_META[cert.award_type] || AWARD_TYPE_META.certificate;
  const imgPreview = isImageFile(cert);
  const pdfPreview = isPdfFile(cert);

  return (
    <Modal
      isOpen={Boolean(cert)}
      onClose={onClose}
      title="Detail Dokumen & Penghargaan"
      subtitle={cert.certificate_no ? `No: ${cert.certificate_no}` : undefined}
      maxWidth="3xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          {canDelete ? (
            <Button
              variant="danger"
              size="sm"
              icon={<Trash2 className="size-3.5" />}
              onClick={() => onDelete(cert)}
            >
              Hapus Dokumen
            </Button>
          ) : (
            <div />
          )}
          <div className="flex flex-wrap items-center gap-2">
            {cert.verification_code && (
              <a href={`/verify/${encodeURIComponent(cert.verification_code)}`} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" size="sm" icon={<QrCode className="size-3.5" />}>
                  Verifikasi QR
                </Button>
              </a>
            )}
            <a href={viewUrl} target="_blank" rel="noopener noreferrer">
              <Button variant="outline" size="sm" icon={<ExternalLink className="size-3.5" />}>
                Buka Tab Baru
              </Button>
            </a>
            <a href={downloadUrl} download={cert.original_filename || true}>
              <Button variant="primary" size="sm" icon={<Download className="size-3.5" />}>
                Unduh
              </Button>
            </a>
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Tutup
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Inline preview frame for images and PDFs */}
        <div className="overflow-hidden rounded-xl border border-outline bg-surface-low/60 dark:border-[#2e2e2e] dark:bg-[#121212]">
          <CertificatePreviewFrame imgPreview={imgPreview} pdfPreview={pdfPreview} viewUrl={viewUrl} cert={cert} />
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-outline bg-surface-low/50 p-4 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <Award className="mt-0.5 size-6 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={meta.status} label={meta.label} />
              {cert.certificate_no && (
                <span className="font-mono text-xs text-muted">No: {cert.certificate_no}</span>
              )}
            </div>
            <h4 className="mt-1.5 text-base font-bold text-on-surface">{cert.title}</h4>
            {cert.description && (
              <p className="mt-1.5 text-xs leading-relaxed text-on-surface-variant">
                {cert.description}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 rounded-xl border border-outline p-4 sm:grid-cols-2 dark:border-[#2e2e2e]">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Penerima (Student)
            </span>
            <p className="mt-0.5 text-sm font-semibold text-on-surface">{cert.student_name}</p>
            <span className="font-mono text-xs text-muted">NPK: {cert.student_npk}</span>
          </div>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Terkait Course
            </span>
            <p className="mt-0.5 text-sm font-semibold text-on-surface">
              {cert.course_title || 'Umum (Semua Course Selesai)'}
            </p>
            {cert.course_code && (
              <span className="font-mono text-xs text-muted">{cert.course_code}</span>
            )}
          </div>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Diterbitkan Oleh
            </span>
            <p className="mt-0.5 text-sm font-semibold text-on-surface">
              {cert.issued_by_name || '—'}
            </p>
          </div>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Tanggal Terbit &amp; Ukuran
            </span>
            <p className="mt-0.5 text-sm font-semibold text-on-surface">
              {formatDateTime(cert.issued_at)}
            </p>
            <span className="text-xs text-muted">{formatFileSize(cert.file_size)}</span>
          </div>
        </div>
      </div>
    </Modal>
  );
}

CertificatePreviewModal.propTypes = {
  cert: PropTypes.object,
  onClose: PropTypes.func,
  canDelete: PropTypes.bool,
  onDelete: PropTypes.func,
};

