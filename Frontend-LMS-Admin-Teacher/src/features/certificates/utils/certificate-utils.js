// Shared metadata and formatting helpers for certificates, awards, and official documents.
export const AWARD_TYPE_OPTIONS = [
  { value: 'certificate', label: 'Sertifikat Pelatihan' },
  { value: 'award', label: 'Penghargaan / Apresiasi' },
  { value: 'document', label: 'Dokumen Resmi / Lampiran' },
];

export const AWARD_TYPE_META = {
  certificate: { label: 'Sertifikat', status: 'certificate' },
  award: { label: 'Penghargaan', status: 'award' },
  document: { label: 'Dokumen', status: 'document' },
};

export const ACCEPTED_CERT_FILES = '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.ppt,.pptx,.xls,.xlsx';

export function formatFileSize(bytes) {
  const num = Number(bytes || 0);
  if (!Number.isFinite(num) || num <= 0) return '-';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateShort(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function isImageFile(item) {
  const mime = String(item?.mime_type || '').toLowerCase();
  const name = String(item?.original_filename || item?.name || '').toLowerCase();
  return mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/.test(name);
}

export function isPdfFile(item) {
  const mime = String(item?.mime_type || '').toLowerCase();
  const name = String(item?.original_filename || item?.name || '').toLowerCase();
  return mime === 'application/pdf' || name.endsWith('.pdf');
}
