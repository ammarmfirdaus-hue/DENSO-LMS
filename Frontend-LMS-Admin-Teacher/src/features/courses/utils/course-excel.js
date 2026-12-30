import { columnName, makeZip, numberCell, textCell, xmlEscape } from '../../../utils/xlsx-export.js';
import {
  TPL_STYLE,
  buildCorporateTemplateStylesXml,
  resolveTemplateCellStyle,
} from '../../../utils/xlsx-template-styles.js';
import { createDefaultQuizState } from '../constants/createCourseConstants';
import { downloadBytesAsXlsx } from '../../quizzes/utils/quiz-excel';

const CATEGORY_COURSE_OPTIONS = ['Wajib', 'Pilihan'];
const SCOPE_OPTIONS = ['all', 'specific'];
const SESI_CATEGORY_OPTIONS = ['pretest', 'modul', 'posttest'];
const SESI_STATUS_OPTIONS = ['active', 'draft'];
const YES_NO_OPTIONS = ['Ya', 'Tidak'];
const QUIZ_STATUS_OPTIONS = ['published', 'draft'];
const MATERIAL_TYPE_OPTIONS = ['text', 'link', 'video', 'pdf', 'image', 'document', 'audio'];
const QUESTION_TYPE_OPTIONS = ['pg', 'essay', 'file_upload'];
const PG_KEY_OPTIONS = ['A', 'B', 'C', 'D', 'E', 'F'];

const EMPTY_TRAINER_PLACEHOLDER = '(Belum ada teacher aktif)';
const ALL_DIVISIONS_LABEL = 'Semua Divisi';

const LIST_MAX_ROW = 51;
const VALIDATION_MAX_ROW = 501;

function uniqueStrings(values) {
  return [...new Set(values.map((v) => String(v ?? '').trim()).filter(Boolean))];
}

function normalizeDepartmentNames(departments = []) {
  const names = (Array.isArray(departments) ? departments : []).map((item) =>
    typeof item === 'string' ? item : item?.name
  );
  return [
    ALL_DIVISIONS_LABEL,
    ...uniqueStrings(names).filter((name) => !['all', 'semua', 'semua divisi'].includes(name.toLowerCase())),
  ];
}

function normalizeTrainerEntries(trainers = []) {
  const seen = new Set();
  const entries = [];
  for (const item of Array.isArray(trainers) ? trainers : []) {
    const npk = String(typeof item === 'string' ? item : (item?.employee_npk ?? item?.npk ?? '')).trim();
    const fullname = String(typeof item === 'string' ? '' : (item?.fullname ?? item?.name ?? '')).trim();
    if (!npk || seen.has(npk)) continue;
    seen.add(npk);
    entries.push({
      npk,
      fullname: fullname || '-',
      label: fullname ? `${npk} - ${fullname}` : npk,
    });
  }
  return entries;
}

function buildDataValidationXml({
  type = 'list',
  sqref,
  formula1,
  formula2,
  operator,
  allowBlank = true,
  errorStyle = 'stop',
  showErrorMessage = true,
  promptTitle,
  prompt,
  errorTitle,
  error,
}) {
  const attrs = [
    `type="${type}"`,
    `allowBlank="${allowBlank ? '1' : '0'}"`,
    `errorStyle="${errorStyle}"`,
    `showInputMessage="${prompt ? '1' : '0'}"`,
    `showErrorMessage="${showErrorMessage ? '1' : '0'}"`,
    `sqref="${sqref}"`,
  ];
  if (operator) attrs.push(`operator="${operator}"`);
  if (promptTitle) attrs.push(`promptTitle="${xmlEscape(promptTitle)}"`);
  if (prompt) attrs.push(`prompt="${xmlEscape(prompt)}"`);
  if (errorTitle) attrs.push(`errorTitle="${xmlEscape(errorTitle)}"`);
  if (error) attrs.push(`error="${xmlEscape(error)}"`);
  const f2Xml = formula2 !== undefined ? `<formula2>${xmlEscape(formula2)}</formula2>` : '';
  return `<dataValidation ${attrs.join(' ')}><formula1>${xmlEscape(formula1)}</formula1>${f2Xml}</dataValidation>`;
}

function buildSheetValidationsXml(validations = []) {
  if (!validations.length) return '';
  return `<dataValidations count="${validations.length}">${validations.map(buildDataValidationXml).join('')}</dataValidations>`;
}

function buildTemplateWorksheetXml(sheet) {
  const headerRow = 1;
  const firstDataRow = 2;
  const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
  const totalDataRows = Math.max(rows.length, Number(sheet.minBodyRows || rows.length || 1));
  const lastDataRow = headerRow + totalDataRows;
  const lastCol = columnName(sheet.columns.length - 1);

  const headerCells = sheet.columns
    .map((col, idx) => textCell(`${columnName(idx)}${headerRow}`, col.header, TPL_STYLE.HEADER))
    .join('');

  const rowXml = [`<row r="${headerRow}" ht="32" customHeight="1">${headerCells}</row>`];
  const sampleRowHeight = Number(sheet.sampleRowHeight || 32);
  const emptyRowHeight = Number(sheet.emptyRowHeight || 24);

  for (let i = 0; i < totalDataRows; i += 1) {
    const rowNum = firstDataRow + i;
    const isSample = i < rows.length;
    const isLast = i === totalDataRows - 1;
    const values = isSample ? rows[i] : [];
    const cells = sheet.columns
      .map((col, colIdx) => {
        const ref = `${columnName(colIdx)}${rowNum}`;
        const style = resolveTemplateCellStyle(col.type, isLast);
        const raw = values[colIdx];
        if (
          (col.type === 'int' || col.type === 'decimal') &&
          raw !== undefined &&
          raw !== null &&
          raw !== '' &&
          Number.isFinite(Number(raw))
        ) {
          return numberCell(ref, Number(raw), style);
        }
        return textCell(ref, raw ?? '', style);
      })
      .join('');
    rowXml.push(
      `<row r="${rowNum}" ht="${isSample ? sampleRowHeight : emptyRowHeight}" customHeight="1">${cells}</row>`
    );
  }

  const colsXml = sheet.columns
    .map((col, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${col.width}" customWidth="1"/>`)
    .join('');
  const autoFilterXml = sheet.autoFilter === false ? '' : `<autoFilter ref="A${headerRow}:${lastCol}${lastDataRow}"/>`;
  const validationsXml = buildSheetValidationsXml(sheet.validations);

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
    `<dimension ref="A1:${lastCol}${lastDataRow}"/>` +
    `<sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="1" topLeftCell="A${firstDataRow}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${colsXml}</cols>` +
    `<sheetData>${rowXml.join('')}</sheetData>` +
    autoFilterXml +
    validationsXml +
    '<pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.2" footer="0.2"/>' +
    '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0" paperSize="9"/>' +
    '</worksheet>'
  );
}

function buildCourseTemplateSheets({ departments, trainers, nextCourseCode }) {
  const departmentOptions = normalizeDepartmentNames(departments);
  const trainerEntries = normalizeTrainerEntries(trainers);
  const trainerDropdownValues = trainerEntries.length
    ? trainerEntries.map((t) => t.label)
    : [EMPTY_TRAINER_PLACEHOLDER];
  const sampleCode =
    String(nextCourseCode || '')
      .trim()
      .toUpperCase() || 'DX-CRS-021';
  const sampleTrainer = trainerEntries.length ? trainerEntries[0].label : '';
  const sampleSessionTitle = 'Modul 1: Pengenalan & Materi Utama';

  const courseSheet = {
    name: 'Course',
    columns: [
      { header: 'KODE COURSE *', width: 18, type: 'code-center' },
      { header: 'JUDUL COURSE *', width: 34, type: 'left' },
      { header: 'KATEGORI *', width: 14, type: 'center' },
      { header: 'DIVISI TARGET', width: 24, type: 'center' },
      { header: 'TEACHER (NPK - NAMA)', width: 32, type: 'code-left' },
      { header: 'DESKRIPSI COURSE', width: 42, type: 'left' },
      { header: 'SCOPE PESERTA *', width: 17, type: 'center' },
      { header: 'NPK PESERTA (KOMA)', width: 30, type: 'code-left' },
    ],
    rows: [
      [
        sampleCode,
        'Contoh: Keselamatan Kerja LOTO',
        'Wajib',
        ALL_DIVISIONS_LABEL,
        sampleTrainer,
        'Tujuan dan cakupan materi pelatihan keselamatan kerja.',
        'all',
        '',
      ],
    ],
    minBodyRows: 50,
    sampleRowHeight: 32,
    emptyRowHeight: 24,
    validations: [
      {
        sqref: `C2:C${VALIDATION_MAX_ROW}`,
        formula1: 'CategoryOptions',
        promptTitle: 'Kategori Course',
        prompt: 'Pilih Wajib atau Pilihan.',
      },
      {
        sqref: `D2:D${VALIDATION_MAX_ROW}`,
        formula1: 'DivisionOptions',
        promptTitle: 'Divisi Target',
        prompt: 'Pilih divisi aktif dari database.',
      },
      {
        sqref: `E2:E${VALIDATION_MAX_ROW}`,
        formula1: 'TrainerOptions',
        promptTitle: 'Teacher',
        prompt: 'Pilih teacher aktif (NPK - Nama).',
      },
      {
        sqref: `G2:G${VALIDATION_MAX_ROW}`,
        formula1: 'ScopeOptions',
        promptTitle: 'Scope Peserta',
        prompt: 'Pilih all atau specific.',
      },
    ],
  };

  const sesiSheet = {
    name: 'Sesi',
    columns: [
      { header: 'KODE COURSE *', width: 18, type: 'code-center' },
      { header: 'URUTAN *', width: 11, type: 'int' },
      { header: 'KATEGORI SESI *', width: 18, type: 'center' },
      { header: 'JUDUL SESI *', width: 38, type: 'left' },
      { header: 'STATUS SESI *', width: 15, type: 'center' },
      { header: 'QUIZ AKTIF *', width: 14, type: 'center' },
      { header: 'JUDUL QUIZ', width: 28, type: 'left' },
      { header: 'DESKRIPSI QUIZ', width: 34, type: 'left' },
      { header: 'KKM POSTTEST (OPSIONAL)', width: 22, type: 'decimal' },
      { header: 'MAKS. PELANGGARAN', width: 20, type: 'int' },
      { header: 'STATUS QUIZ', width: 15, type: 'center' },
    ],
    rows: [
      [
        sampleCode,
        1,
        'modul',
        sampleSessionTitle,
        'active',
        'Ya',
        'Quiz Modul 1',
        'Evaluasi pemahaman materi Modul 1.',
        75,
        3,
        'published',
      ],
    ],
    minBodyRows: 50,
    sampleRowHeight: 32,
    emptyRowHeight: 24,
    validations: [
      {
        sqref: `A2:A${VALIDATION_MAX_ROW}`,
        formula1: 'CourseCodeOptions',
        errorStyle: 'information',
        showErrorMessage: true,
        error: 'Pastikan kode sesuai kolom KODE COURSE di sheet Course.',
      },
      {
        sqref: `B2:B${VALIDATION_MAX_ROW}`,
        type: 'whole',
        operator: 'greaterThanOrEqual',
        formula1: '1',
        error: 'Urutan harus bilangan bulat minimal 1.',
      },
      { sqref: `C2:C${VALIDATION_MAX_ROW}`, formula1: 'SesiCategoryOptions' },
      { sqref: `E2:E${VALIDATION_MAX_ROW}`, formula1: 'SesiStatusOptions' },
      { sqref: `F2:F${VALIDATION_MAX_ROW}`, formula1: 'YesNoOptions' },
      {
        sqref: `I2:I${VALIDATION_MAX_ROW}`,
        type: 'decimal',
        operator: 'between',
        formula1: '0',
        formula2: '100',
        error: 'KKM harus 0 sampai 100.',
      },
      {
        sqref: `J2:J${VALIDATION_MAX_ROW}`,
        type: 'whole',
        operator: 'between',
        formula1: '0',
        formula2: '20',
        error: 'Maks. pelanggaran harus bilangan bulat 0 sampai 20.',
      },
      { sqref: `K2:K${VALIDATION_MAX_ROW}`, formula1: 'QuizStatusOptions' },
    ],
  };

  const materiSheet = {
    name: 'Materi',
    columns: [
      { header: 'KODE COURSE *', width: 18, type: 'code-center' },
      { header: 'JUDUL SESI MODUL *', width: 38, type: 'left' },
      { header: 'URUTAN *', width: 11, type: 'int' },
      { header: 'JUDUL MATERI *', width: 34, type: 'left' },
      { header: 'TIPE MATERI *', width: 16, type: 'center' },
      { header: 'MENIT BACA MIN.', width: 18, type: 'int' },
      { header: 'ISI TEKS / URL HTTPS *', width: 58, type: 'left' },
    ],
    rows: [
      [
        sampleCode,
        sampleSessionTitle,
        1,
        'Contoh: Pengenalan 5S & Keselamatan',
        'text',
        3,
        'Tuliskan ringkasan atau isi materi pembelajaran di sini.',
      ],
    ],
    minBodyRows: 50,
    sampleRowHeight: 32,
    emptyRowHeight: 24,
    validations: [
      {
        sqref: `A2:A${VALIDATION_MAX_ROW}`,
        formula1: 'CourseCodeOptions',
        errorStyle: 'information',
        showErrorMessage: true,
        error: 'Pastikan kode sesuai kolom KODE COURSE di sheet Course.',
      },
      {
        sqref: `B2:B${VALIDATION_MAX_ROW}`,
        formula1: 'SesiJudulOptions',
        errorStyle: 'information',
        showErrorMessage: true,
        error: 'Pastikan judul sama persis dengan JUDUL SESI di sheet Sesi.',
      },
      { sqref: `C2:C${VALIDATION_MAX_ROW}`, type: 'whole', operator: 'greaterThanOrEqual', formula1: '1' },
      { sqref: `E2:E${VALIDATION_MAX_ROW}`, formula1: 'MaterialTypeOptions' },
      { sqref: `F2:F${VALIDATION_MAX_ROW}`, type: 'whole', operator: 'between', formula1: '1', formula2: '600' },
    ],
  };

  const soalSheet = {
    name: 'Soal',
    columns: [
      { header: 'KODE COURSE *', width: 18, type: 'code-center' },
      { header: 'JUDUL SESI *', width: 34, type: 'left' },
      { header: 'TIPE SOAL *', width: 15, type: 'center' },
      { header: 'PERTANYAAN / INSTRUKSI *', width: 46, type: 'left' },
      { header: 'SKOR *', width: 11, type: 'decimal' },
      { header: 'OPSI A', width: 22, type: 'left' },
      { header: 'OPSI B', width: 22, type: 'left' },
      { header: 'OPSI C', width: 22, type: 'left' },
      { header: 'OPSI D', width: 22, type: 'left' },
      { header: 'OPSI E', width: 18, type: 'left' },
      { header: 'OPSI F', width: 18, type: 'left' },
      { header: 'KUNCI PG (A-F)', width: 15, type: 'center' },
      { header: 'KUNCI / PEDOMAN', width: 36, type: 'left' },
    ],
    rows: [
      [
        sampleCode,
        sampleSessionTitle,
        'pg',
        'Apa langkah pertama sebelum memperbaiki mesin sesuai prosedur LOTO?',
        100,
        'Matikan sumber energi dan pasang gembok LOTO',
        'Langsung membuka pelindung mesin',
        'Melapor setelah selesai',
        'Membersihkan area kerja saja',
        '',
        '',
        'A',
        '',
      ],
    ],
    minBodyRows: 50,
    sampleRowHeight: 34,
    emptyRowHeight: 24,
    validations: [
      {
        sqref: `A2:A${VALIDATION_MAX_ROW}`,
        formula1: 'CourseCodeOptions',
        errorStyle: 'information',
        showErrorMessage: true,
        error: 'Pastikan kode sesuai kolom KODE COURSE di sheet Course.',
      },
      {
        sqref: `B2:B${VALIDATION_MAX_ROW}`,
        formula1: 'SesiJudulOptions',
        errorStyle: 'information',
        showErrorMessage: true,
        error: 'Pastikan judul sama persis dengan JUDUL SESI di sheet Sesi.',
      },
      { sqref: `C2:C${VALIDATION_MAX_ROW}`, formula1: 'QuestionTypeOptions' },
      {
        sqref: `E2:E${VALIDATION_MAX_ROW}`,
        type: 'decimal',
        operator: 'between',
        formula1: '0.01',
        formula2: '100',
        error: 'Skor harus > 0 hingga 100.',
      },
      { sqref: `L2:L${VALIDATION_MAX_ROW}`, formula1: 'PgKeyOptions' },
    ],
  };

  const optionLists = [
    ['DivisionOptions', 'DIVISI TARGET', departmentOptions],
    ['TrainerOptions', 'TEACHER (NPK - NAMA)', trainerDropdownValues],
    ['CategoryOptions', 'KATEGORI COURSE', CATEGORY_COURSE_OPTIONS],
    ['ScopeOptions', 'SCOPE PESERTA', SCOPE_OPTIONS],
    ['SesiCategoryOptions', 'KATEGORI SESI', SESI_CATEGORY_OPTIONS],
    ['SesiStatusOptions', 'STATUS SESI', SESI_STATUS_OPTIONS],
    ['YesNoOptions', 'QUIZ AKTIF', YES_NO_OPTIONS],
    ['QuizStatusOptions', 'STATUS QUIZ', QUIZ_STATUS_OPTIONS],
    ['MaterialTypeOptions', 'TIPE MATERI', MATERIAL_TYPE_OPTIONS],
    ['QuestionTypeOptions', 'TIPE SOAL', QUESTION_TYPE_OPTIONS],
    ['PgKeyOptions', 'KUNCI PG', PG_KEY_OPTIONS],
  ];
  const maxOptRows = Math.max(...optionLists.map(([, , list]) => list.length), 1);

  const hiddenOptionsSheet = {
    name: '_Pilihan',
    hidden: true,
    autoFilter: false,
    columns: optionLists.map(([, header]) => ({ header, width: 26, type: 'left' })),
    rows: Array.from({ length: maxOptRows }, (_, rIdx) => optionLists.map(([, , list]) => list[rIdx] || '')),
    minBodyRows: maxOptRows,
    sampleRowHeight: 22,
  };

  const definedNames = [
    ...optionLists.map(([name, , list], colIdx) => {
      const col = columnName(colIdx);
      return [name, `'_Pilihan'!$${col}$2:$${col}$${Math.max(list.length, 1) + 1}`];
    }),
    ['CourseCodeOptions', `'Course'!$A$2:$A$${LIST_MAX_ROW}`],
    ['SesiJudulOptions', `'Sesi'!$D$2:$D$${LIST_MAX_ROW}`],
  ];

  return {
    workbookSheets: [courseSheet, sesiSheet, materiSheet, soalSheet, hiddenOptionsSheet],
    definedNames,
  };
}

// Exports a multi-course corporate OOXML (.xlsx) template with 1 valid sample row per sheet and hidden DB dropdowns.
export function downloadCourseTemplateXlsx({ departments = [], trainers = [], nextCourseCode = '' } = {}) {
  const { workbookSheets, definedNames } = buildCourseTemplateSheets({
    departments,
    trainers,
    nextCourseCode,
  });
  const contentTypes = workbookSheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');
  const rels = workbookSheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('');
  const sheetNodes = workbookSheets
    .map(
      (s, i) =>
        `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`
    )
    .join('');
  const definedNamesXml = `<definedNames>${definedNames
    .map(([name, ref]) => `<definedName name="${name}">${ref}</definedName>`)
    .join('')}</definedNames>`;

  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${contentTypes}</Types>`,
    '_rels/.rels':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheetNodes}</sheets>${definedNamesXml}</workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}<Relationship Id="rId${workbookSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': buildCorporateTemplateStylesXml(),
    ...Object.fromEntries(
      workbookSheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, buildTemplateWorksheetXml(s)])
    ),
  };
  downloadBytesAsXlsx(makeZip(files), 'template-import-course-denso-lms.xlsx');
}

const val = (row, index) => String(row?.[index] ?? '').trim();
const truthy = (value) => ['ya', 'yes', 'true', '1', 'aktif'].includes(String(value).toLowerCase());
const isNoteRow = (row) =>
  /^(catatan|tips|ringkasan)\s*:/i.test(val(row, 0)) && row.slice(1).every((c) => !String(c ?? '').trim());

function findHeaderRowIndex(rows, matcher) {
  const limit = Math.min(rows.length, 6);
  for (let i = 0; i < limit; i += 1) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const nonEmptyCount = row.filter((c) => String(c ?? '').trim().length > 0).length;
    if (nonEmptyCount < 2) continue;
    if (matcher(row.map((c) => String(c ?? '').trim()))) {
      return i;
    }
  }
  return 0;
}

function hasLeadingCourseCodeColumn(headerRow) {
  const first = String(headerRow?.[0] ?? '').trim();
  return /kode(\s*course)?/i.test(first);
}

function normalizeCourseCategory(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return 'Wajib';
  const low = clean.toLowerCase();
  if (low === 'wajib' || low === 'mandatory') return 'Wajib';
  if (low === 'pilihan' || low === 'opsional' || low === 'optional') return 'Pilihan';
  return clean;
}

function extractTrainerNpk(raw) {
  const clean = String(raw || '').trim();
  if (!clean || clean === EMPTY_TRAINER_PLACEHOLDER) return '';
  const parenIdx = clean.indexOf('(');
  const beforeParen = parenIdx >= 0 ? clean.slice(0, parenIdx) : clean;
  const dashIdx = beforeParen.search(/\s[-/]\s/);
  return (dashIdx >= 0 ? beforeParen.slice(0, dashIdx) : beforeParen).trim();
}

function parseCourseRow(row, rowIdx, errors, seenCodes) {
  const rawDivision = val(row, 3);
  const courseCode = val(row, 0).toUpperCase();
  const title = val(row, 1);
  const category = normalizeCourseCategory(val(row, 2));
  const enrollmentScope = val(row, 6).toLowerCase() || 'all';
  const targetStudentNpks = val(row, 7)
    .split(/[\s,;]+/)
    .filter(Boolean);
  const label = courseCode ? `(${courseCode})` : `baris ${rowIdx}`;

  if (courseCode.length < 2) errors.push(`Sheet Course ${label}: KODE COURSE wajib diisi (minimal 2 karakter).`);
  else if (seenCodes.has(courseCode))
    errors.push(`Sheet Course baris ${rowIdx}: KODE COURSE "${courseCode}" duplikat.`);
  seenCodes.add(courseCode);

  if (title.length < 2) errors.push(`Sheet Course ${label}: JUDUL COURSE wajib diisi (minimal 2 karakter).`);
  if (!['Wajib', 'Pilihan'].includes(category))
    errors.push(`Sheet Course ${label}: KATEGORI harus Wajib atau Pilihan.`);
  if (!['all', 'specific'].includes(enrollmentScope))
    errors.push(`Sheet Course ${label}: SCOPE PESERTA harus all atau specific.`);
  if (enrollmentScope === 'specific' && !targetStudentNpks.length)
    errors.push(`Sheet Course ${label}: isi NPK peserta bila scope specific.`);

  return {
    courseCode,
    title,
    category,
    targetDivision: ['all', 'semua', 'semua divisi', 'semua divisi (umum)'].includes(rawDivision.toLowerCase())
      ? ''
      : rawDivision,
    trainerNpk: extractTrainerNpk(val(row, 4)),
    description: val(row, 5),
    enrollmentScope,
    targetStudentNpks,
    targetStudentBulkText: '',
    sessions: [],
  };
}

function applyPgQuestionOptions(q, row, qOffset, idx, errors) {
  q.options = row.slice(qOffset + 4, qOffset + 10).map((x) => String(x || '').trim());
  while (q.options.length && !q.options.at(-1)) q.options.pop();
  const letter = val(row, qOffset + 10).toUpperCase();
  q.correctOption = letter ? letter.codePointAt(0) - 65 : -1;
  if (q.options.length < 2 || q.options.some((x) => !x)) {
    errors.push(`Sheet Soal baris ${idx + 2}: isi opsi PG berurutan mulai A, minimal 2 opsi.`);
  }
  if (q.correctOption < 0 || q.correctOption >= q.options.length) {
    errors.push(`Sheet Soal baris ${idx + 2}: kunci PG harus menunjuk opsi yang terisi.`);
  }
}

function parseQuestionRow(row, idx, qOffset, resolveTargetCourse, errors) {
  if (!row?.some((c) => String(c || '').trim()) || isNoteRow(row)) return;
  const targetCourse = resolveTargetCourse(row, qOffset === 1);
  if (!targetCourse) {
    errors.push(`Sheet Soal baris ${idx + 2}: KODE COURSE "${val(row, 0)}" tidak ditemukan di sheet Course.`);
    return;
  }
  const session = targetCourse.sessions.find((s) => s.title === val(row, qOffset));
  if (!session) {
    errors.push(`Sheet Soal baris ${idx + 2}: judul sesi tidak cocok dengan sheet Sesi.`);
    return;
  }
  const type = val(row, qOffset + 1).toLowerCase();
  const q = {
    questionType: type,
    text: val(row, qOffset + 2),
    points: Number(val(row, qOffset + 3) || 0),
    options: [],
    correctOption: 0,
    answerKey: val(row, qOffset + 11),
  };
  if (!['pg', 'essay', 'file_upload'].includes(type))
    errors.push(`Sheet Soal baris ${idx + 2}: tipe harus pg, essay, atau file_upload.`);
  if (q.text.length < 2) errors.push(`Sheet Soal baris ${idx + 2}: pertanyaan minimal 2 karakter.`);
  if (!Number.isFinite(q.points) || q.points <= 0 || q.points > 100)
    errors.push(`Sheet Soal baris ${idx + 2}: skor harus lebih dari 0 sampai 100.`);
  if (type === 'pg') applyPgQuestionOptions(q, row, qOffset, idx, errors);
  session.quiz.questions.push(q);
  session.hasQuiz = true;
}

// Parses and validates single-course (legacy) or multi-course (leading KODE COURSE column) Excel workbooks.
export function parseCourseWorkbook(matrices) {
  const errors = [];
  const courseRows = matrices[0] || [];
  const sessionRows = matrices[1] || [];
  const materialRows = matrices[2] || [];
  const questionRows = matrices[3] || [];

  const courseHeaderIdx = findHeaderRowIndex(
    courseRows,
    (cells) => cells.some((c) => /kode(\s*course)?/i.test(c)) && cells.some((c) => /judul(\s*course)?/i.test(c))
  );
  const sessionHeaderIdx = findHeaderRowIndex(
    sessionRows,
    (cells) => cells.some((c) => /urut/i.test(c)) && cells.some((c) => /judul/i.test(c))
  );
  const materialHeaderIdx = findHeaderRowIndex(
    materialRows,
    (cells) => cells.some((c) => /sesi/i.test(c)) && cells.some((c) => /tipe/i.test(c))
  );
  const questionHeaderIdx = findHeaderRowIndex(
    questionRows,
    (cells) =>
      cells.some((c) => /pertanyaan|instruksi/i.test(c)) ||
      (cells.some((c) => /sesi/i.test(c)) && cells.some((c) => /skor/i.test(c)))
  );

  const sesiOffset = hasLeadingCourseCodeColumn(sessionRows[sessionHeaderIdx]) ? 1 : 0;
  const matOffset = hasLeadingCourseCodeColumn(materialRows[materialHeaderIdx]) ? 1 : 0;
  const qOffset = hasLeadingCourseCodeColumn(questionRows[questionHeaderIdx]) ? 1 : 0;

  const seenCodes = new Set();
  const courses = [];
  courseRows.slice(courseHeaderIdx + 1).forEach((row, idx) => {
    if (!row?.some((c) => String(c || '').trim()) || isNoteRow(row)) return;
    courses.push(parseCourseRow(row, idx + 2, errors, seenCodes));
  });
  if (!courses.length) {
    errors.push('Sheet Course: isi minimal satu baris data course.');
    return { draft: null, courses: [], errors };
  }

  const courseByCode = new Map(courses.map((c) => [c.courseCode, c]));
  const resolveTargetCourse = (row, hasCodeCol) => {
    if (!hasCodeCol) return courses[0];
    const code = val(row, 0).toUpperCase();
    if (!code && courses.length === 1) return courses[0];
    return courseByCode.get(code) || null;
  };

  sessionRows.slice(sessionHeaderIdx + 1).forEach((row, idx) => {
    if (!row?.some((c) => String(c || '').trim()) || isNoteRow(row)) return;
    const targetCourse = resolveTargetCourse(row, sesiOffset === 1);
    if (!targetCourse) {
      errors.push(`Sheet Sesi baris ${idx + 2}: KODE COURSE "${val(row, 0)}" tidak ditemukan di sheet Course.`);
      return;
    }
    const category = val(row, sesiOffset + 1).toLowerCase();
    const title = val(row, sesiOffset + 2);
    const status = val(row, sesiOffset + 3).toLowerCase() || 'active';
    if (!['pretest', 'modul', 'posttest'].includes(category)) {
      errors.push(`Sheet Sesi baris ${idx + 2}: kategori harus pretest, modul, atau posttest.`);
      return;
    }
    if (title.length < 2) {
      errors.push(`Sheet Sesi baris ${idx + 2}: judul sesi minimal 2 karakter.`);
      return;
    }
    if (!['active', 'draft'].includes(status))
      errors.push(`Sheet Sesi baris ${idx + 2}: status harus active atau draft.`);
    const rawKkm = val(row, sesiOffset + 7);
    const quiz = {
      ...createDefaultQuizState(val(row, sesiOffset + 5) || `Quiz ${title}`),
      description: val(row, sesiOffset + 6),
      passingScore: rawKkm === '' ? 75 : Number(rawKkm),
      maxTabViolations: Number(val(row, sesiOffset + 8) || 3),
      status: val(row, sesiOffset + 9).toLowerCase() || 'published',
      questions: [],
    };
    if (
      category === 'posttest' &&
      rawKkm !== '' &&
      (!Number.isFinite(quiz.passingScore) || quiz.passingScore < 0 || quiz.passingScore > 100)
    ) {
      errors.push(`Sheet Sesi baris ${idx + 2}: KKM Posttest harus 0–100.`);
    }
    if (!Number.isFinite(quiz.passingScore) || quiz.passingScore < 0 || quiz.passingScore > 100) {
      quiz.passingScore = 75;
    }
    if (!Number.isInteger(quiz.maxTabViolations) || quiz.maxTabViolations < 0 || quiz.maxTabViolations > 20)
      errors.push(`Sheet Sesi baris ${idx + 2}: pelanggaran harus bilangan bulat 0–20.`);
    targetCourse.sessions.push({
      key: `import-sess-${targetCourse.courseCode}-${idx}-${Date.now()}`,
      title,
      sessionCategory: category,
      status,
      materials: [],
      hasQuiz: truthy(val(row, sesiOffset + 4)),
      quiz,
    });
  });

  courses.forEach((course) => {
    if (!course.sessions.length)
      errors.push(`Course "${course.courseCode || course.title}": tambahkan minimal satu sesi di sheet Sesi.`);
    for (const category of ['pretest', 'posttest']) {
      if (course.sessions.filter((s) => s.sessionCategory === category).length > 1) {
        errors.push(`Course "${course.courseCode || course.title}": maksimal satu sesi ${category}.`);
      }
    }
  });

  materialRows.slice(materialHeaderIdx + 1).forEach((row, idx) => {
    if (!row?.some((c) => String(c || '').trim()) || isNoteRow(row)) return;
    const targetCourse = resolveTargetCourse(row, matOffset === 1);
    if (!targetCourse) {
      errors.push(`Sheet Materi baris ${idx + 2}: KODE COURSE "${val(row, 0)}" tidak ditemukan di sheet Course.`);
      return;
    }
    const session = targetCourse.sessions.find((s) => s.title === val(row, matOffset));
    if (!session) {
      errors.push(`Sheet Materi baris ${idx + 2}: judul sesi tidak cocok dengan sheet Sesi.`);
      return;
    }
    if (session.sessionCategory !== 'modul') {
      errors.push(`Sheet Materi baris ${idx + 2}: materi hanya dapat dipasang pada sesi modul.`);
      return;
    }
    const type = val(row, matOffset + 3).toLowerCase() || 'text';
    if (!['text', 'link', 'video'].includes(type)) {
      errors.push(
        `Sheet Materi baris ${idx + 2}: tipe ${type} memerlukan lampiran file; unggah file manual setelah impor.`
      );
      return;
    }
    const mat = {
      key: `import-mat-${targetCourse.courseCode}-${idx}-${Date.now()}`,
      title: val(row, matOffset + 2),
      type,
      minReadMinutes: Number(val(row, matOffset + 4) || 1),
      content: val(row, matOffset + 5),
    };
    if (mat.title.length < 2) errors.push(`Sheet Materi baris ${idx + 2}: judul materi minimal 2 karakter.`);
    if (type === 'text' && mat.content.length < 5)
      errors.push(`Sheet Materi baris ${idx + 2}: isi teks minimal 5 karakter.`);
    if (['link', 'video'].includes(type) && !/^https:\/\//i.test(mat.content))
      errors.push(`Sheet Materi baris ${idx + 2}: isi URL HTTPS yang valid.`);
    session.materials.push(mat);
  });

  questionRows.slice(questionHeaderIdx + 1).forEach((row, idx) => {
    parseQuestionRow(row, idx, qOffset, resolveTargetCourse, errors);
  });

  courses.forEach((course) => {
    course.sessions.forEach((session) => {
      if (!session.quiz.questions.length) return;
      const total = session.quiz.questions.reduce((sum, q) => sum + q.points, 0);
      if (Math.abs(total - 100) > 0.01) {
        errors.push(
          `Course "${course.courseCode || course.title}" — Quiz "${session.title}" total skornya ${total}; wajib tepat 100.`
        );
      }
    });
  });

  return { draft: courses[0], courses, errors };
}
