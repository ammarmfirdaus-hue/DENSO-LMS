import { getCourseCategoryLabel, getCourseReviewLabel } from '../../../utils/course-status';
import { downloadStyledXlsx, formatNpkAndName } from '../../../utils/xlsx-export';

// Exports filtered or checked course catalog metadata and counts into a styled XLSX workbook.
export function exportCoursesExcel(filteredCourses, { selectedOnly = false } = {}) {
  const list = Array.isArray(filteredCourses) ? filteredCourses : [];
  const exportedAt = new Date();
  const exportTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(exportedAt);
  const publishedCount = list.filter((c) => c.review_status === 'published').length;
  const pendingCount = list.filter(
    (c) => c.review_status === 'pending_review' || c.review_status === 'pending_admin'
  ).length;
  const draftCount = list.filter((c) => !c.review_status || c.review_status === 'draft').length;
  const prefix = selectedOnly ? 'daftar-course-terpilih-denso-lms' : 'daftar-course-denso-lms';

  downloadStyledXlsx(`${prefix}-${exportedAt.toISOString().slice(0, 10)}.xlsx`, {
    sheetName: 'Daftar Course',
    tableName: 'DaftarCourse',
    title: selectedOnly ? 'DAFTAR COURSE TERPILIH — DENSO LMS' : 'DAFTAR COURSE — DENSO LMS',
    subtitle: `Diekspor pada ${exportTime}`,
    summary: `RINGKASAN:  TOTAL: ${list.length}   |   DIPUBLIKASIKAN: ${publishedCount}   |   MENUNGGU REVIEW: ${pendingCount}   |   DRAFT: ${draftCount}`,
    columns: [
      { header: 'NO', width: 7, type: 'int', align: 'center' },
      { header: 'KODE COURSE', width: 16, align: 'center' },
      { header: 'NAMA COURSE', width: 40, align: 'left' },
      { header: 'KATEGORI', width: 14, align: 'center' },
      { header: 'DIVISI TARGET', width: 20, align: 'center' },
      { header: 'TRAINER', width: 28, align: 'left' },
      { header: 'REVIEWER', width: 28, align: 'left' },
      { header: 'TOTAL SESI', width: 13, type: 'int', align: 'center' },
      { header: 'MATERI TERBIT', width: 15, type: 'int', align: 'center' },
      { header: 'STATUS REVIEW', width: 20, align: 'center' },
    ],
    rows: list.map((c, idx) => [
      idx + 1,
      c.course_code || '-',
      c.title || '-',
      getCourseCategoryLabel(c.category),
      c.target_division || 'Semua Divisi',
      formatNpkAndName(c.assigned_trainer_npk, c.trainer_name || c.assigned_trainer_name),
      c.reviewer_npk || c.reviewer_name ? formatNpkAndName(c.reviewer_npk, c.reviewer_name) : '-',
      Number(c.session_count || 0),
      Number(c.published_material_count ?? c.material_count ?? 0),
      getCourseReviewLabel(c.review_status),
    ]),
    exportedAt,
  });
}
