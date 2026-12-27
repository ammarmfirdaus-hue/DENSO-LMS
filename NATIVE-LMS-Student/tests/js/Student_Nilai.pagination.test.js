/** @jest-environment jsdom */
// Tests for student grades table search, category/status filtering, and pagination with list-swap hook.
const path = require('node:path');

const scriptPath = path.resolve(__dirname, '../../public/assets/js/pages/DX_LMS_T_Student_Nilai.js');

describe('DX_LMS_T_Student_Nilai table search, filters, and pagination', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    delete window.Chart;
    delete window.dlsScheduleListSwap;
  });

  // Verifies table pagination, category filtering hiding pagination, synced search inputs, and empty-row visibility.
  test('filters grade rows by search/category/status and paginates', () => {
    window.dlsScheduleListSwap = (cb) => cb();

    const makeRow = (title, cat, status) =>
      `<tr class="grade-row" data-search="${title.toLowerCase()}" data-category="${cat}" data-status="${status}"><td>${title}</td></tr>`;

    document.body.innerHTML = `
      <input id="nilaiQuickSearch" value="" />
      <input id="nilaiTableSearch" value="" />
      <select id="nilaiCategoryFilter"><option value="all">All</option><option value="Wajib">Wajib</option></select>
      <select id="nilaiStatusFilter"><option value="all">All</option><option value="Lulus">Lulus</option></select>
      <select id="pageSizeSelect"><option value="2">2</option><option value="15">15</option></select>
      <table><tbody>
        ${makeRow('Safety LOTO', 'Wajib', 'Lulus')}
        ${makeRow('Forklift Basic', 'Wajib', 'Lulus')}
        ${makeRow('Quality Audit', 'Pilihan', 'Remedial')}
        <tr id="nilaiEmptyRow" style="display:none"><td>Kosong</td></tr>
      </tbody></table>
      <div id="paginationContainer" class="hidden">
        <span id="pageIndicator"></span>
        <button id="prevPageBtn" type="button">Prev</button>
        <button id="nextPageBtn" type="button">Next</button>
      </div>
    `;

    jest.resetModules();
    require(scriptPath);

    const rows = Array.from(document.querySelectorAll('.grade-row'));
    const nextBtn = document.getElementById('nextPageBtn');
    const prevBtn = document.getElementById('prevPageBtn');
    const pageInd = document.getElementById('pageIndicator');
    const pagBox = document.getElementById('paginationContainer');

    // Initial render shows page 1 of 2 (rows 0 & 1 visible, row 2 hidden)
    expect(pagBox.classList.contains('hidden')).toBe(false);
    expect(pageInd.textContent).toBe('Halaman 1 dari 2');
    expect(rows[0].style.display).toBe('');
    expect(rows[2].style.display).toBe('none');

    // Next page -> shows row 2
    nextBtn.click();
    expect(pageInd.textContent).toBe('Halaman 2 dari 2');
    expect(rows[2].style.display).toBe('');
    prevBtn.click();
    expect(pageInd.textContent).toBe('Halaman 1 dari 2');

    // Category filter reduces to 2 Mandatory rows -> pagination hides
    const catFilter = document.getElementById('nilaiCategoryFilter');
    catFilter.value = 'Wajib';
    catFilter.dispatchEvent(new Event('change'));
    expect(pagBox.classList.contains('hidden')).toBe(true);

    // Search syncs both inputs and shows empty row when no matches
    const quick = document.getElementById('nilaiQuickSearch');
    const table = document.getElementById('nilaiTableSearch');
    quick.value = 'Forklift';
    quick.dispatchEvent(new Event('input'));
    expect(table.value).toBe('Forklift');
    expect(rows[1].style.display).toBe('');

    table.value = 'tidak-ada-match';
    table.dispatchEvent(new Event('input'));
    expect(quick.value).toBe('tidak-ada-match');
    expect(document.getElementById('nilaiEmptyRow').style.display).toBe('');
  });
});

