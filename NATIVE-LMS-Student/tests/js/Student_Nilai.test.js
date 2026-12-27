/** @jest-environment jsdom */
// Tests for student grades modal/chart rendering and student dashboard filters, week picker, and stat modals.
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

function runScript(relPath) {
  jest.resetModules();
  require(path.join(ROOT, relPath));
}

beforeEach(() => {
  jest.useFakeTimers();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  localStorage.clear();
  sessionStorage.clear();
  delete window.Chart;
  delete window.dlsSetDashFilter;
  delete window.dlsOpenStatModal;
  delete window.Swal;
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Verifies Chart.js initialization, evaluation detail modal population/empty state, and status/search filtering.
test('DX_LMS_T_Student_Nilai renders detail modal evaluations, Chart', () => {
  const destroyFn = jest.fn();
  window.Chart = jest.fn(() => ({ destroy: destroyFn }));

  document.body.innerHTML = `
    <input id="gradesSearchInput" value="" />
    <select id="gradesStatusFilter"><option value="all">Semua</option><option value="passed">Lulus</option><option value="remedial">Remedial</option></select>
    <div id="gradesEmptyRow" class="hidden">Kosong</div>
    <div data-grade-row data-search="safety loto" data-status="passed"></div>
    <div data-grade-row data-search="ergonomi" data-status="remedial"></div>
    <button data-open-grade-detail='${JSON.stringify({
      course_code: 'DX-01',
      category: 'Wajib',
      course_title: 'Safety LOTO',
      detail_url: '?route=/student/courses/detail&id=DX-01',
      progress: 100,
      completed_materials: 3,
      total_materials: 3,
      opened_at: '2026-01-01T00:00:00Z',
      completed_at: '2026-01-02T00:00:00Z',
      evaluations: [
        { eval_type: 'Pretest', quiz_title: 'Pre', score_released: true, score: 65, passing_score: 75, grader_feedback: 'Cukup' },
        { eval_type: 'Quiz Modul', quiz_title: 'Mod 1', score_released: false, has_attempt: true, passing_score: 75 },
        { eval_type: 'Post Test', quiz_title: 'Post', score_released: true, score: 92, passing_score: 75, submitted_at: '2026-01-02T00:00:00Z', released_at: '2026-01-03T00:00:00Z', grader_feedback: 'Bagus' }
      ]
    })}'>Detail</button>
    <button data-open-grade-detail='{"course_title":"Kosong","evaluations":[]}'>Detail Empty</button>
    <div id="gradeDetailModal">
      <button id="gradeDetailCloseBtn" type="button">X</button>
      <button id="gradeDetailCloseFootBtn" type="button">Tutup</button>
      <span id="gradeDetailCode"></span>
      <h3 id="gradeDetailTitle"></h3>
      <a id="gradeDetailOpenLink"></a>
      <div id="gradeDetailBody"></div>
    </div>
    <script id="dlsGradesChartData" type="application/json">${JSON.stringify([
      { label: 'LOTO', score: 92, passing: 75 },
      { label: '5S', score: 60, passing: 75 }
    ])}</script>
    <canvas id="dlsGradesChart"></canvas>
  `;

  runScript('public/assets/js/pages/DX_LMS_T_Student_Nilai.js');
  expect(window.Chart).toHaveBeenCalled();

  // Open rich detail modal & empty detail modal, then close
  document.querySelectorAll('[data-open-grade-detail]')[0].click();
  expect(document.getElementById('gradeDetailModal').classList.contains('is-open')).toBe(true);
  expect(document.getElementById('gradeDetailBody').innerHTML).toContain('Bagus');

  document.querySelectorAll('[data-open-grade-detail]')[1].click();
  expect(document.getElementById('gradeDetailBody').innerHTML).toContain('Belum ada evaluasi');

  document.getElementById('gradeDetailCloseBtn').click();
  expect(document.getElementById('gradeDetailModal').classList.contains('is-open')).toBe(false);

  // Status filter + search
  document.getElementById('gradesStatusFilter').value = 'remedial';
  document.getElementById('gradesStatusFilter').dispatchEvent(new Event('change'));
  document.getElementById('gradesSearchInput').value = 'ergonomi';
  document.getElementById('gradesSearchInput').dispatchEvent(new Event('input'));
  expect(document.getElementById('gradesEmptyRow').classList.contains('hidden')).toBe(true);
});

// Verifies dashboard status/search filter reset, week picker day selection, and stat detail modal states.
test('DX_LMS_T_Student_Dashboard covers status filter tabs', () => {
  document.body.innerHTML = `
    <script id="dlsDashboardConfig" type="application/json">${JSON.stringify({
      summary: { activeCount: 2, completedCount: 1, doneModules: 4, totalModules: 6, overallPct: 67, avgScore: '89', certCount: 1 },
      courses: [
        { title: 'Safety LOTO', status: 'selesai', category: 'Wajib', progress: 100, done: 3, total: 3, url: '?route=/c1' },
        { title: '5S Workplace', status: 'berjalan', category: 'Wajib', progress: 50, done: 1, total: 2, url: '?route=/c2' },
        { title: 'Kaizen Intro', status: 'belum', category: 'Pilihan', progress: 0, done: 0, total: 1, url: '?route=/c3' }
      ]
    })}</script>
    <div id="dashCourseListSection">
      <button data-dash-filter="all" type="button">Semua</button>
      <button data-dash-filter="selesai" type="button">Selesai</button>
      <button data-dash-filter="berjalan" type="button">Berjalan</button>
      <input id="dashCourseSearch" value="" />
      <button id="dashCourseResetBtn" type="button">Reset</button>
      <div id="dashCourseEmpty" class="hidden">Kosong</div>
      <div data-dash-row data-status="selesai" data-title="safety loto"></div>
      <div data-dash-row data-status="berjalan" data-title="5s workplace"></div>
    </div>
    <div id="dashWeekPicker">
      <button data-day-today="1" data-day-label="Senin" type="button"><span>Sen</span><span>23</span></button>
      <button data-day-today="0" data-day-label="Selasa" type="button"><span>Sel</span><span>24</span></button>
    </div>
    <div id="dashDayNote"></div>
    <div id="dlsStatDetailModal" class="hidden">
      <h3 id="dlsStatModalTitle"></h3>
      <p id="dlsStatModalSub"></p>
      <div id="dlsStatModalBody"></div>
      <a id="dlsStatModalCta" href="#">CTA</a>
      <button id="dlsStatModalFilterBtn" class="hidden" type="button">Filter</button>
      <button id="dlsStatModalClose" type="button">Tutup</button>
    </div>
  `;

  runScript('public/assets/js/pages/DX_LMS_T_Student_Dashboard.js');

  document.querySelector('[data-dash-filter="selesai"]').click();
  document.getElementById('dashCourseSearch').value = 'loto';
  document.getElementById('dashCourseSearch').dispatchEvent(new Event('input'));
  document.getElementById('dashCourseResetBtn').click();

  document.querySelectorAll('#dashWeekPicker button').forEach((b) => b.click());
  expect(document.getElementById('dashDayNote').innerHTML).toContain('Selasa');

  window.dlsOpenStatModal('course', { title: 'Safety LOTO', status: 'selesai', category: 'Wajib', progress: 100, done: 3, total: 3 });
  window.dlsOpenStatModal('status_selesai');
  window.dlsOpenStatModal('active');
  window.dlsOpenStatModal('status_belum');
  expect(document.getElementById('dlsStatModalTitle').textContent).toBe('Belum Dimulai');
  document.getElementById('dlsStatModalClose').click();
  expect(document.getElementById('dlsStatDetailModal').classList.contains('hidden')).toBe(true);
});

