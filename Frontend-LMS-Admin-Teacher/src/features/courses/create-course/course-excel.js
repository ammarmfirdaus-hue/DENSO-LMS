import { columnName, makeZip, numberCell, textCell, xmlEscape } from '../../../utils/xlsx-export.js';
import { createDefaultQuizState } from './constants';
import { downloadBytesAsXlsx } from '../../quizzes/quiz-excel';

const sheets = [
  { name: 'Course', headers: ['KODE COURSE', 'JUDUL COURSE', 'KATEGORI', 'DIVISI TARGET', 'NPK TEACHER', 'DESKRIPSI', 'SCOPE PESERTA', 'NPK PESERTA (pisahkan koma)'], widths: [20, 34, 16, 24, 18, 48, 18, 36], rows: [['DX-CRS-021', 'Contoh: Keselamatan Kerja', 'Wajib', '', '', 'Tujuan dan cakupan course', 'all', '']] },
  { name: 'Sesi', headers: ['URUTAN', 'KATEGORI SESI', 'JUDUL SESI', 'STATUS', 'QUIZ AKTIF', 'JUDUL QUIZ', 'DESKRIPSI QUIZ', 'KKM', 'MAKS. PELANGGARAN', 'STATUS QUIZ'], widths: [10, 20, 36, 16, 14, 30, 40, 12, 22, 16], rows: [[1, 'pretest', 'Pretest — Evaluasi Awal', 'active', 'Ya', 'Pretest', '', 75, 3, 'published'], [2, 'modul', 'Modul 1: Pengenalan & Materi Utama', 'active', 'Ya', 'Quiz Modul 1', '', 75, 3, 'published'], [3, 'posttest', 'Post Test — Evaluasi Akhir', 'active', 'Ya', 'Post Test', '', 75, 3, 'published']] },
  { name: 'Materi', headers: ['JUDUL SESI MODUL', 'URUTAN', 'JUDUL MATERI', 'TIPE', 'MENIT BACA MIN.', 'ISI / URL HTTPS'], widths: [36, 10, 30, 16, 20, 58], rows: [['Modul 1: Pengenalan & Materi Utama', 1, 'Contoh: Pengenalan 5S', 'text', 3, 'Tuliskan isi materi di sini.']] },
  { name: 'Soal', headers: ['JUDUL SESI', 'TIPE SOAL', 'PERTANYAAN / INSTRUKSI', 'SKOR', 'OPSI A', 'OPSI B', 'OPSI C', 'OPSI D', 'OPSI E', 'OPSI F', 'KUNCI PG (A-F)', 'KUNCI / PEDOMAN'], widths: [34, 16, 48, 12, 24, 24, 24, 24, 20, 20, 16, 40], rows: [['Pretest — Evaluasi Awal', 'pg', 'Contoh pertanyaan pilihan ganda?', 100, 'Jawaban A', 'Jawaban B', '', '', '', '', 'A', ''], ['Post Test — Evaluasi Akhir', 'essay', 'Contoh instruksi essay', 100, '', '', '', '', '', '', '', 'Pedoman jawaban/rubrik']] },
  { name: 'Panduan', headers: ['PANDUAN PENGISIAN TEMPLATE COURSE'], widths: [110], rows: [['Isi data pada sheet Course, Sesi, Materi, dan Soal; hapus atau ubah baris contoh.'], ['Nama sesi pada sheet Materi dan Soal harus sama persis dengan kolom JUDUL SESI di sheet Sesi.'], ['Kategori sesi: pretest, modul, posttest. Setiap course maksimal satu pretest dan satu posttest.'], ['Tipe materi: text, link, video, pdf, image, document, audio. Lampiran file harus diunggah manual setelah impor; isi spreadsheet tidak dapat membawa file.'], ['Sampul course: pilih file gambar melalui kontrol Unggah Sampul di form setelah data Excel dimuat. Format JPG, PNG, GIF, atau WebP; maksimal 5 MB.'], ['Tipe soal: pg, essay, file_upload. Total skor setiap quiz harus tepat 100. Kunci PG memakai huruf A sampai F.'], ['Kategori course: Wajib atau Pilihan. Scope peserta: all atau specific; untuk specific, isi NPK peserta dipisah koma.'], ['Status sesi: active atau draft. Quiz aktif: Ya atau Tidak. Status quiz: published atau draft.'], ['Impor hanya mengisi draft form. Periksa kembali seluruh data lalu gunakan tombol simpan course.']] }
];

const CENTER_COLS_BY_SHEET = {
  Course: new Set([0, 2, 3, 4, 6]),
  Sesi: new Set([0, 1, 3, 4, 7, 8, 9]),
  Materi: new Set([1, 3, 4]),
  Soal: new Set([1, 3, 10]),
};

function buildSheetRowCellsXml(values, rowNum, centerColumns) {
  return values.map((v, i) => {
    const style = centerColumns.has(i) ? 3 : 2;
    const cellRef = `${columnName(i)}${rowNum}`;
    return typeof v === 'number' ? numberCell(cellRef, v, style) : textCell(cellRef, v, style);
  }).join('');
}

function buildSheetValidationsXml(sheetName) {
  if (sheetName === 'Sesi') {
    return '<dataValidations count="4"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="B2:B501"><formula1>"pretest,modul,posttest"</formula1></dataValidation><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="D2:D501"><formula1>"active,draft"</formula1></dataValidation><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="E2:E501"><formula1>"Ya,Tidak"</formula1></dataValidation><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="J2:J501"><formula1>"published,draft"</formula1></dataValidation></dataValidations>';
  }
  if (sheetName === 'Soal') {
    return '<dataValidations count="2"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="B2:B501"><formula1>"pg,essay,file_upload"</formula1></dataValidation><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="K2:K501"><formula1>"A,B,C,D,E,F"</formula1></dataValidation></dataValidations>';
  }
  if (sheetName === 'Course') {
    const lists = [
      ['C2:C501', '"Wajib,Pilihan"'],
      ['D2:D501', 'DivisionOptions'],
      ['E2:E501', 'TrainerOptions'],
      ['G2:G501', '"all,specific"']
    ];
    const items = lists.map(([range, formula]) => `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${range}"><formula1>${xmlEscape(formula)}</formula1></dataValidation>`).join('');
    return `<dataValidations count="${lists.length}">${items}</dataValidation>`;
  }
  return '';
}

function worksheetXml(sheet, _options = {}) {
  const rows = [];
  const head = sheet.headers.map((h, i) => textCell(`${columnName(i)}1`, h, 1)).join('');
  rows.push(`<row r="1" ht="36" customHeight="1">${head}</row>`);
  const centerColumns = CENTER_COLS_BY_SHEET[sheet.name] || new Set();
  const rowHeight = sheet.name === 'Panduan' ? 38 : 34;
  sheet.rows.forEach((values, idx) => {
    const n = idx + 2;
    const cells = buildSheetRowCellsXml(values, n, centerColumns);
    rows.push(`<row r="${n}" ht="${rowHeight}" customHeight="1">${cells}</row>`);
  });
  const lastCol = columnName(sheet.headers.length - 1);
  const last = sheet.rows.length + 1;
  const validations = buildSheetValidationsXml(sheet.name);
  const colDefs = sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const autoFilterXml = sheet.name === 'Panduan' ? '' : `<autoFilter ref="A1:${lastCol}${last}"/>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${lastCol}${last}"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${colDefs}</cols><sheetData>${rows.join('')}</sheetData>${autoFilterXml}${validations}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.25" footer="0.25"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0" paperSize="9"/></worksheet>`;
}

export function downloadCourseTemplateXlsx({ departments = [], trainers = [] } = {}) {
  const unique = (values) => [...new Set(values.map((value) => String(value || '').trim()).filter(Boolean))];
  const departmentOptions = ['all', ...unique(departments).filter((value) => value.toLowerCase() !== 'all')];
  const trainerOptions = unique(trainers);
  const optionsSheet = { name: '_Pilihan', headers: ['DIVISI TARGET', 'NPK TEACHER'], widths: [36, 22], rows: Array.from({ length: Math.max(departmentOptions.length, trainerOptions.length) }, (_, index) => [departmentOptions[index] || '', trainerOptions[index] || '']) };
  const workbookSheets = [...sheets, optionsSheet];
  const contentTypes = workbookSheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('');
  const rels = workbookSheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('');
  const sheetNodes = workbookSheets.map((s, i) => `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"${s.name === '_Pilihan' ? ' state="hidden"' : ''}/>`).join('');
  const definedNames = `<definedNames><definedName name="DivisionOptions">'_Pilihan'!$A$2:$A$${departmentOptions.length + 1}</definedName><definedName name="TrainerOptions">'_Pilihan'!$B$2:$B$${Math.max(trainerOptions.length, 1) + 1}</definedName></definedNames>`;
  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${contentTypes}</Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheetNodes}</sheets>${definedNames}</workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}<Relationship Id="rId${workbookSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDC2626"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFE4E4E7"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="left" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="left" vertical="center" wrapText="1" indent="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ...Object.fromEntries(workbookSheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, worksheetXml(s)]))
  };
  downloadBytesAsXlsx(makeZip(files), 'template-import-course-denso-lms.xlsx');
}

const val = (row, index) => String(row?.[index] ?? '').trim();
const truthy = (value) => ['ya', 'yes', 'true', '1', 'aktif'].includes(String(value).toLowerCase());

export function parseCourseWorkbook(matrices) {
  const errors = [];
  const courseRows = matrices[0] || [];
  const sessionRows = matrices[1] || [];
  const materialRows = matrices[2] || [];
  const questionRows = matrices[3] || [];
  const course = courseRows.slice(1).find((r) => r.some((c) => String(c || '').trim()));
  if (!course) errors.push('Sheet Course: isi satu baris data course.');
  const dataCourse = {
    courseCode: val(course, 0).toUpperCase(), title: val(course, 1), category: val(course, 2) || 'Wajib',
    targetDivision: ['all', 'semua', 'semua divisi'].includes(val(course, 3).toLowerCase()) ? '' : val(course, 3), trainerNpk: val(course, 4), description: val(course, 5),
    enrollmentScope: val(course, 6).toLowerCase() || 'all',
    targetStudentNpks: val(course, 7).split(/[\s,;]+/).filter(Boolean), targetStudentBulkText: ''
  };
  if (dataCourse.courseCode.length < 2) errors.push('Sheet Course: KODE COURSE wajib diisi (minimal 2 karakter).');
  if (dataCourse.title.length < 2) errors.push('Sheet Course: JUDUL COURSE wajib diisi (minimal 2 karakter).');
  if (!['Wajib', 'Pilihan'].includes(dataCourse.category)) errors.push('Sheet Course: KATEGORI harus Wajib atau Pilihan.');
  if (!['all', 'specific'].includes(dataCourse.enrollmentScope)) errors.push('Sheet Course: SCOPE PESERTA harus all atau specific.');
  if (dataCourse.enrollmentScope === 'specific' && !dataCourse.targetStudentNpks.length) errors.push('Sheet Course: isi NPK peserta bila scope specific.');

  const sessions = [];
  sessionRows.slice(1).forEach((row, idx) => {
    if (!row?.some((c) => String(c || '').trim())) return;
    const category = val(row, 1).toLowerCase();
    const title = val(row, 2);
    const status = val(row, 3).toLowerCase() || 'active';
    if (!['pretest', 'modul', 'posttest'].includes(category)) { errors.push(`Sheet Sesi baris ${idx + 2}: kategori harus pretest, modul, atau posttest.`); return; }
    if (title.length < 2) { errors.push(`Sheet Sesi baris ${idx + 2}: judul sesi minimal 2 karakter.`); return; }
    if (!['active', 'draft'].includes(status)) errors.push(`Sheet Sesi baris ${idx + 2}: status harus active atau draft.`);
    const quiz = { ...createDefaultQuizState(val(row, 5) || `Quiz ${title}`), description: val(row, 6), passingScore: Number(val(row, 7) || 75), maxTabViolations: Number(val(row, 8) || 3), status: val(row, 9).toLowerCase() || 'published', questions: [] };
    if (!Number.isFinite(quiz.passingScore) || quiz.passingScore < 0 || quiz.passingScore > 100) errors.push(`Sheet Sesi baris ${idx + 2}: KKM harus 0–100.`);
    if (!Number.isInteger(quiz.maxTabViolations) || quiz.maxTabViolations < 0 || quiz.maxTabViolations > 20) errors.push(`Sheet Sesi baris ${idx + 2}: pelanggaran harus bilangan bulat 0–20.`);
    sessions.push({ key: `import-sess-${idx}-${Date.now()}`, title, sessionCategory: category, status, materials: [], hasQuiz: truthy(val(row, 4)), quiz });
  });
  if (!sessions.length) errors.push('Sheet Sesi: tambahkan minimal satu sesi.');
  for (const category of ['pretest', 'posttest']) if (sessions.filter((s) => s.sessionCategory === category).length > 1) errors.push(`Maksimal satu sesi ${category}.`);
  const findSession = (title) => sessions.find((s) => s.title === title);
  materialRows.slice(1).forEach((row, idx) => {
    if (!row?.some((c) => String(c || '').trim())) return;
    const session = findSession(val(row, 0));
    if (!session) { errors.push(`Sheet Materi baris ${idx + 2}: judul sesi tidak cocok dengan sheet Sesi.`); return; }
    if (session.sessionCategory !== 'modul') { errors.push(`Sheet Materi baris ${idx + 2}: materi hanya dapat dipasang pada sesi modul.`); return; }
    const type = val(row, 3).toLowerCase() || 'text';
    if (!['text', 'link', 'video'].includes(type)) { errors.push(`Sheet Materi baris ${idx + 2}: tipe ${type} memerlukan lampiran file; unggah file manual setelah impor.`); return; }
    const mat = { key: `import-mat-${idx}-${Date.now()}`, title: val(row, 2), type, minReadMinutes: Number(val(row, 4) || 1), content: val(row, 5) };
    if (mat.title.length < 2) errors.push(`Sheet Materi baris ${idx + 2}: judul materi minimal 2 karakter.`);
    if (type === 'text' && mat.content.length < 5) errors.push(`Sheet Materi baris ${idx + 2}: isi teks minimal 5 karakter.`);
    if (['link', 'video'].includes(type) && !/^https:\/\//i.test(mat.content)) errors.push(`Sheet Materi baris ${idx + 2}: isi URL HTTPS yang valid.`);
    session.materials.push(mat);
  });
  questionRows.slice(1).forEach((row, idx) => {
    if (!row?.some((c) => String(c || '').trim())) return;
    const session = findSession(val(row, 0));
    if (!session) { errors.push(`Sheet Soal baris ${idx + 2}: judul sesi tidak cocok dengan sheet Sesi.`); return; }
    const type = val(row, 1).toLowerCase();
    const q = { questionType: type, text: val(row, 2), points: Number(val(row, 3) || 0), options: [], correctOption: 0, answerKey: val(row, 11) };
    if (!['pg', 'essay', 'file_upload'].includes(type)) errors.push(`Sheet Soal baris ${idx + 2}: tipe harus pg, essay, atau file_upload.`);
    if (q.text.length < 2) errors.push(`Sheet Soal baris ${idx + 2}: pertanyaan minimal 2 karakter.`);
    if (!Number.isFinite(q.points) || q.points <= 0 || q.points > 100) errors.push(`Sheet Soal baris ${idx + 2}: skor harus lebih dari 0 sampai 100.`);
    if (type === 'pg') {
      q.options = row.slice(4, 10).map((x) => String(x || '').trim());
      while (q.options.length && !q.options.at(-1)) q.options.pop();
      const letter = val(row, 10).toUpperCase();
      q.correctOption = letter ? letter.codePointAt(0) - 65 : -1;
      if (q.options.length < 2 || q.options.some((x) => !x)) errors.push(`Sheet Soal baris ${idx + 2}: isi opsi PG berurutan mulai A, minimal 2 opsi.`);
      if (q.correctOption < 0 || q.correctOption >= q.options.length) errors.push(`Sheet Soal baris ${idx + 2}: kunci PG harus menunjuk opsi yang terisi.`);
    }
    session.quiz.questions.push(q);
    session.hasQuiz = true;
  });
  sessions.forEach((session) => {
    if (!session.quiz.questions.length) return;
    const total = session.quiz.questions.reduce((sum, q) => sum + q.points, 0);
    if (Math.abs(total - 100) > 0.01) errors.push(`Quiz pada sesi "${session.title}" total skornya ${total}; wajib tepat 100.`);
  });
  return { draft: { ...dataCourse, sessions }, errors };
}
