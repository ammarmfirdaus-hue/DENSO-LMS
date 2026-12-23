import { buildStyledXlsx, formatNpkAndName } from '../../utils/xlsx-export.js';

function formatStatusLabel(status) {
  const key = String(status || '').trim().toLowerCase();
  if (key === 'completed') return 'Selesai';
  if (key === 'active') return 'Berlangsung';
  if (key === 'dropped') return 'Dihentikan';
  return status || '-';
}

// Generates a styled, summary-equipped, auto-filtered "Rekap Nilai" .xlsx binary.
export function buildGradesXlsx(rows, exportedAt = new Date()) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const exportTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(exportedAt);
  const completedCount = safeRows.filter((r) => String(r.enrollment_status || '').toLowerCase() === 'completed').length;
  const progressVals = safeRows.map((r) => Number(r.progress)).filter((v) => Number.isFinite(v));
  const avgProgress = progressVals.length ? (progressVals.reduce((a, b) => a + b, 0) / progressVals.length).toFixed(1) : '0.0';
  const quizVals = safeRows.map((r) => r.quiz_score).filter((v) => v != null && Number.isFinite(Number(v))).map(Number);
  const avgQuiz = quizVals.length ? (quizVals.reduce((a, b) => a + b, 0) / quizVals.length).toFixed(2) : '-';
  const postVals = safeRows.map((r) => r.score).filter((v) => v != null && Number.isFinite(Number(v))).map(Number);
  const avgPost = postVals.length ? (postVals.reduce((a, b) => a + b, 0) / postVals.length).toFixed(2) : '-';

  const columns = [
    { header: 'NO', width: 7, type: 'int', align: 'center' },
    { header: 'NPK / NAMA', width: 32, align: 'left' },
    { header: 'KODE COURSE', width: 16, align: 'center' },
    { header: 'NAMA COURSE', width: 38, align: 'left' },
    { header: 'PROGRES', width: 13, type: 'percent', align: 'center' },
    { header: 'NILAI QUIZ', width: 16, type: 'number', align: 'right' },
    { header: 'NILAI POST TEST', width: 17, type: 'number', align: 'right' },
    { header: 'STATUS', width: 16, align: 'center' },
    { header: 'UMPAN BALIK', width: 44, align: 'left' },
    { header: 'TANGGAL PENILAIAN', width: 24, align: 'center' },
    { header: 'DINILAI OLEH', width: 22, align: 'center' }
  ];

  const dataRows = safeRows.map((row, index) => {
    const gradeDate = row.graded_at
      ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(row.graded_at))
      : '';
    return [
      index + 1,
      formatNpkAndName(row.student_npk, row.student_name),
      row.course_code || '-',
      row.course_title || '-',
      row.progress == null ? { value: '-', type: 'text', align: 'center' } : Number(row.progress) / 100,
      row.quiz_score == null ? { value: 'Belum dikerjakan', type: 'text', align: 'center' } : row.quiz_score,
      row.score == null ? { value: 'Belum dinilai', type: 'text', align: 'center' } : row.score,
      formatStatusLabel(row.enrollment_status),
      row.grade_feedback || '',
      gradeDate,
      row.graded_by || ''
    ];
  });

  return buildStyledXlsx({
    sheetName: 'Rekap Nilai',
    tableName: 'RekapNilai',
    title: 'REKAP NILAI STUDENT — DENSO LMS',
    subtitle: `Diekspor pada ${exportTime}  |  Total ${safeRows.length} data  |  Selesai: ${completedCount}`,
    summary: `RINGKASAN:  TOTAL DATA: ${safeRows.length}   |   SELESAI: ${completedCount}   |   RATA-RATA PROGRES: ${avgProgress}%   |   RATA-RATA NILAI QUIZ: ${avgQuiz}   |   RATA-RATA NILAI POST TEST: ${avgPost}`,
    columns,
    rows: dataRows,
    exportedAt
  });
}
