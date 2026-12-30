import { downloadStyledXlsx, formatNpkAndName } from '../../../utils/xlsx-export';

// Exports all or checked reviewer accounts into a styled XLSX workbook.
export function exportReviewersExcel(reviewers, { selectedOnly = false } = {}) {
  const list = Array.isArray(reviewers) ? reviewers : [];
  const exportedAt = new Date();
  const exportTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(exportedAt);
  const activeCount = list.filter((r) => r.status === 'active').length;
  const inactiveCount = list.length - activeCount;
  const totalReviews = list.reduce((sum, r) => sum + Number(r.total_reviews || 0), 0);
  const activeReviews = list.reduce((sum, r) => sum + Number(r.active_reviews || 0), 0);
  const scopePrefix = selectedOnly ? 'reviewer-terpilih-denso-lms' : 'reviewer-denso-lms';

  downloadStyledXlsx(`${scopePrefix}-${exportedAt.toISOString().slice(0, 10)}.xlsx`, {
    sheetName: 'Daftar Reviewer',
    tableName: 'DaftarReviewer',
    title: selectedOnly ? 'DAFTAR REVIEWER TERPILIH — DENSO LMS' : 'DAFTAR REVIEWER (HRD) — DENSO LMS',
    subtitle: `Diekspor pada ${exportTime}`,
    summary: `RINGKASAN:  TOTAL: ${list.length}   |   AKTIF: ${activeCount}   |   NONAKTIF: ${inactiveCount}   |   TOTAL REVIEW: ${totalReviews}   |   REVIEW AKTIF: ${activeReviews}`,
    columns: [
      { header: 'NO', width: 7, type: 'int', align: 'center' },
      { header: 'NPK / NAMA', width: 32, align: 'left' },
      { header: 'EMAIL', width: 32, align: 'left' },
      { header: 'STATUS', width: 13, align: 'center' },
      { header: 'DEPARTEMEN', width: 22, align: 'left' },
      { header: 'JABATAN', width: 22, align: 'left' },
      { header: 'TELEPON', width: 18, align: 'center' },
      { header: 'TOTAL REVIEW', width: 15, type: 'int', align: 'center' },
      { header: 'REVIEW AKTIF', width: 15, type: 'int', align: 'center' },
    ],
    rows: list.map((r, idx) => [
      idx + 1,
      formatNpkAndName(r.employee_npk, r.fullname),
      r.email || '-',
      r.status === 'active' ? 'AKTIF' : 'NONAKTIF',
      r.department || '-',
      r.position || '-',
      r.phone_number || '-',
      Number(r.total_reviews || 0),
      Number(r.active_reviews || 0),
    ]),
    exportedAt,
  });
}
