import { buildGradesXlsx } from '../services/grade-export';

// Formats timestamps into compact Indonesian date/time labels.
export function formatDateTimeId(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// Formats elapsed reading duration into compact Indonesian minutes/seconds (e.g. "2 mnt 15 dtk").
export function formatReadingSeconds(seconds) {
  const s = Math.max(0, Number(seconds || 0));
  if (!s) return '0 dtk';
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m <= 0) return `${rem} dtk`;
  const remPart = rem > 0 ? ` ${rem} dtk` : '';
  return `${m} mnt${remPart}`.trim();
}

// Generates and downloads a styled XLSX grade report for the provided enrollment rows.
export function exportGrades(rows) {
  const workbook = buildGradesXlsx(rows);
  const url = URL.createObjectURL(
    new Blob([workbook], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `rekap-nilai-student-${new Date().toISOString().slice(0, 10)}.xlsx`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Rolls up course enrollment rows for one student into dashboard/modal averages.
export function aggregateStudentSummary(courseList) {
  const list = [...courseList].sort((a, b) => {
    const ta = a.latest_activity_at ? new Date(a.latest_activity_at).getTime() : 0;
    const tb = b.latest_activity_at ? new Date(b.latest_activity_at).getTime() : 0;
    return tb - ta;
  });
  const totalCourses = list.length;
  const completedCourses = list.filter((c) => c.enrollment_status === 'completed').length;
  const activeCourses = totalCourses - completedCourses;
  const mandatoryCount = list.filter((c) => (c.category || 'Wajib') !== 'Pilihan').length;
  const optionalCount = totalCourses - mandatoryCount;
  const avgProgress = totalCourses
    ? Math.round(list.reduce((sum, c) => sum + Number(c.progress || 0), 0) / totalCourses)
    : 0;

  const postTestRows = list.filter((c) => c.quiz_score !== null && c.quiz_score !== undefined);
  const avgPostTest = postTestRows.length
    ? Math.round((postTestRows.reduce((sum, c) => sum + Number(c.quiz_score || 0), 0) / postTestRows.length) * 10) / 10
    : null;
  const postTestPassed = list.filter((c) => c.pass_status === 'passed').length;

  const pendingOverallCount = list.reduce((sum, c) => {
    const manualFallback = Number(c.ungraded_manual_count || 0) > 0 ? 1 : 0;
    const itemPending =
      c.pending_overall_count !== undefined
        ? c.pending_overall_count
        : Math.max(Number(c.pending_release_attempts || 0), manualFallback);
    return sum + Number(itemPending);
  }, 0);

  const quizRows = list.filter((c) => c.score !== null && c.score !== undefined);
  const avgQuizScore = quizRows.length
    ? Math.round((quizRows.reduce((sum, c) => sum + Number(c.score || 0), 0) / quizRows.length) * 10) / 10
    : null;

  const overallStatus = totalCourses > 0 && completedCourses === totalCourses ? 'completed' : 'active';
  const lastUpdated = list.reduce((latest, c) => {
    const ts =
      c.latest_activity_at ||
      c.latest_submitted_at ||
      c.latest_material_progress_at ||
      c.graded_at ||
      c.source_updated_at ||
      null;
    if (!ts) return latest;
    if (!latest || new Date(ts) > new Date(latest)) return ts;
    return latest;
  }, null);

  return {
    courses: list,
    totalCourses,
    completedCourses,
    activeCourses,
    mandatoryCount,
    optionalCount,
    avgProgress,
    avgPostTest,
    postTestAttempted: postTestRows.length,
    postTestPassed,
    pendingOverallCount,
    avgQuizScore,
    quizGradedCount: quizRows.length,
    overallStatus,
    lastUpdated,
  };
}
