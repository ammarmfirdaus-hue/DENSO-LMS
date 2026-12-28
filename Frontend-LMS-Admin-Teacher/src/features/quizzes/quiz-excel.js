// Zero-dependency OOXML (.xlsx) writer/reader and strict validator for quiz question imports.
import {
  columnName,
  textCell,
  numberCell,
  makeZip
} from '../../utils/xlsx-export.js';

const decoder = new TextDecoder('utf-8');

function colRefToIndex(ref) {
  const letters = String(ref || '').replace(/\d/g, '').toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + ((letters.codePointAt(i) ?? 64) - 64);
  }
  return Math.max(0, idx - 1);
}

const HEADERS = [
  'NO',
  'TIPE SOAL',
  'PERTANYAAN / INSTRUKSI',
  'SKOR (0-100)',
  'OPSI A',
  'OPSI B',
  'OPSI C',
  'OPSI D',
  'OPSI E',
  'OPSI F',
  'KUNCI PG (A-F)',
  'KUNCI / PEDOMAN ESSAY & FILE'
];

const WIDTHS = [6, 16, 46, 14, 24, 24, 24, 24, 20, 20, 15, 38];

const SAMPLE_QUESTIONS = [
  {
    questionType: 'pg',
    text: 'Apa langkah pertama sebelum melakukan perbaikan mesin sesuai prosedur LOTO?',
    points: 40,
    options: [
      'Mematikan sumber energi utama dan memasang gembok LOTO',
      'Langsung membuka pelindung mesin',
      'Menghubungi bagian gudang',
      'Membersihkan lantai kerja saja'
    ],
    correctOption: 0,
    answerKey: ''
  },
  {
    questionType: 'essay',
    text: 'Jelaskan secara singkat 3 manfaat utama penerapan budaya 5S di area lini produksi.',
    points: 30,
    options: [],
    correctOption: 0,
    answerKey: 'Meningkatkan keselamatan kerja, mengurangi pemborosan waktu pencarian alat, dan menjaga kualitas produk.'
  },
  {
    questionType: 'file_upload',
    text: 'Unggah foto atau dokumen PDF hasil inspeksi keselamatan kerja (K3) di area Anda.',
    points: 30,
    options: [],
    correctOption: 0,
    answerKey: 'Format PDF/JPG/PNG, maksimal 10 MB, mencantumkan tanggal dan nama area kerja.'
  }
];

// Generates structured OOXML workbook with red column headers, readable row spacing, and wrapped text.
function buildQuizWorkbookXml({ questions }) {
  const rows = questions || [];
  const totalPts = Number(rows.reduce((sum, q) => sum + Number(q.points ?? 10), 0).toFixed(2));
  const lastDataRow = Math.max(1, rows.length + 1);
  const totalRow = lastDataRow + 1;
  const headerCells = HEADERS.map((header, i) => textCell(`${columnName(i)}1`, header, 1)).join('');
  const rowXml = [`<row r="1" ht="36" customHeight="1">${headerCells}</row>`];

  rows.forEach((q, idx) => {
    const rNum = idx + 2;
    const qType = q.questionType || q.question_type || 'pg';
    const opts = Array.isArray(q.options) ? q.options : [];
    const correctIdx = Number(q.correctOption ?? q.correct_option ?? 0);
    const correctLetter = qType === 'pg' ? String.fromCodePoint(65 + Math.max(0, Math.min(5, correctIdx))) : '';
    const cells = [
      numberCell(`A${rNum}`, idx + 1, 4),
      textCell(`B${rNum}`, qType, 3),
      textCell(`C${rNum}`, q.text || '', 2),
      numberCell(`D${rNum}`, Number(q.points ?? 10), 4),
      textCell(`E${rNum}`, qType === 'pg' ? (opts[0] || '') : '', 2),
      textCell(`F${rNum}`, qType === 'pg' ? (opts[1] || '') : '', 2),
      textCell(`G${rNum}`, qType === 'pg' ? (opts[2] || '') : '', 2),
      textCell(`H${rNum}`, qType === 'pg' ? (opts[3] || '') : '', 2),
      textCell(`I${rNum}`, qType === 'pg' ? (opts[4] || '') : '', 2),
      textCell(`J${rNum}`, qType === 'pg' ? (opts[5] || '') : '', 2),
      textCell(`K${rNum}`, correctLetter, 3),
      textCell(`L${rNum}`, qType !== 'pg' ? (q.answerKey || q.answer_key || '') : '', 2)
    ];
    const rowCellsXml = cells.join('');
    rowXml.push(`<row r="${rNum}" ht="36" customHeight="1">${rowCellsXml}</row>`);
  });

  const totalFormulaXml = `<c r="D${totalRow}" s="6"><f>SUM(D2:D${lastDataRow})</f><v>${totalPts}</v></c>`;
  const totalLabelXml = textCell(`A${totalRow}`, 'TOTAL SKOR', 5);
  const totalNoteXml = textCell(`E${totalRow}`, 'Target: 100 poin', 5);
  rowXml.push(`<row r="${totalRow}" ht="28" customHeight="1">${totalLabelXml}${totalFormulaXml}${totalNoteXml}</row>`);
  const colsXml = WIDTHS.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const sheetDataXml = rowXml.join('');
  const worksheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:L${totalRow}"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${colsXml}</cols><sheetData>${sheetDataXml}</sheetData><autoFilter ref="A1:L${lastDataRow}"/><mergeCells count="2"><mergeCell ref="A${totalRow}:C${totalRow}"/><mergeCell ref="E${totalRow}:L${totalRow}"/></mergeCells><dataValidations count="3"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="B2:B501"><formula1>"pg,essay,file_upload"</formula1></dataValidation><dataValidation type="decimal" operator="between" allowBlank="1" showErrorMessage="1" sqref="D2:D501"><formula1>0</formula1><formula2>100</formula2></dataValidation><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="K2:K501"><formula1>"A,B,C,D,E,F"</formula1></dataValidation></dataValidations><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.25" footer="0.25"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0" paperSize="9"/></worksheet>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.##"/></numFmts><fonts count="3"><font><sz val="11"/><color rgb="FF18181B"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF18181B"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDC2626"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="3"><border><left/><right/><top/><bottom/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFE4E4E7"/></bottom></border><border><left/><right/><top/><bottom style="medium"><color rgb="FF18181B"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="2" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"><alignment vertical="top" wrapText="1" indent="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="2" xfId="0"><alignment vertical="center"/></xf><xf numFmtId="164" fontId="2" fillId="0" borderId="2" xfId="0"><alignment horizontal="center" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Daftar Soal" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': worksheet,
    'xl/styles.xml': styles
  };
  return makeZip(files);
}

export function downloadBytesAsXlsx(bytes, filename) {
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadQuizTemplateXlsx(modeLabel = 'Post Test') {
  const bytes = buildQuizWorkbookXml({
    questions: SAMPLE_QUESTIONS
  });
  const slug = String(modeLabel).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadBytesAsXlsx(bytes, `template-soal-${slug}.xlsx`);
}

export function exportQuizQuestionsXlsx(questions, modeLabel = 'Post Test', quizTitle = '') {
  const bytes = buildQuizWorkbookXml({
    questions
  });
  const slug = String(quizTitle || modeLabel).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  downloadBytesAsXlsx(bytes, `soal-${slug || 'evaluasi'}.xlsx`);
}

// Native browser XLSX/CSV reader and strict validator (enforces exact 100-point total).

// Decompresses raw DEFLATE ZIP entries via the browser's DecompressionStream API.
async function inflateRaw(compressedBytes) {
  if (typeof DecompressionStream !== 'function') {
    throw new TypeError('Browser tidak mendukung DecompressionStream untuk membaca file XLSX terkompresi. Gunakan browser modern atau format CSV.');
  }
  const stream = new Blob([compressedBytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

// Parses EOCD and central directory records to extract sharedStrings.xml and sheet1.xml.
async function readZipEntries(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  // Locate End of Central Directory (0x06054b50)
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('File bukan arsip XLSX yang valid.');

  const cdCount = view.getUint16(eocd + 10, true);
  let cdOffset = view.getUint32(eocd + 16, true);
  const entries = {};
  const compressedTargets = [];

  for (let i = 0; i < cdCount; i += 1) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
    const method = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);
    const name = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (name === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(name)) {
      const lNameLen = view.getUint16(localHeaderOffset + 26, true);
      const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
      const raw = bytes.subarray(dataStart, dataStart + compSize);
      if (method === 0) {
        entries[name] = decoder.decode(raw);
      } else if (method === 8) {
        compressedTargets.push({ name, raw });
      }
    }
  }
  if (compressedTargets.length > 0) {
    const inflatedPairs = await Promise.all(
      compressedTargets.map(async ({ name, raw }) => [name, decoder.decode(await inflateRaw(raw))])
    );
    inflatedPairs.forEach(([name, text]) => {
      entries[name] = text;
    });
  }
  return entries;
}

// Converts XLSX sheet XML and shared strings into a 2D cell-value matrix indexed by column letter.
function parseXlsxSheetXmlToMatrix(sheetXml, sharedStrings) {
  const parser = new DOMParser();
  if (!sheetXml) return [];
  const doc = parser.parseFromString(sheetXml, 'application/xml');
  const matrix = [];
  doc.querySelectorAll('sheetData > row').forEach((rowEl) => {
    const rowArr = [];
    rowEl.querySelectorAll('c').forEach((cEl) => {
      const ref = cEl.getAttribute('r') || '';
      const colIdx = ref ? colRefToIndex(ref) : rowArr.length;
      const type = cEl.getAttribute('t') || '';
      let val = '';
      if (type === 's') {
        const idx = Number(cEl.querySelector('v')?.textContent || 0);
        val = sharedStrings[idx] ?? '';
      } else if (type === 'inlineStr') {
        val = Array.from(cEl.querySelectorAll('t')).map((t) => t.textContent || '').join('');
      } else {
        val = cEl.querySelector('v')?.textContent ?? '';
      }
      rowArr[colIdx] = String(val).trim();
    });
    if (rowArr.some((v) => v && v.length > 0)) {
      matrix.push(rowArr);
    }
  });
  return matrix;
}

function parseXlsxXmlToMatrix(entries) {
  const parser = new DOMParser();
  const sharedStrings = [];
  if (entries['xl/sharedStrings.xml']) {
    const ssDoc = parser.parseFromString(entries['xl/sharedStrings.xml'], 'application/xml');
    ssDoc.querySelectorAll('si').forEach((si) => sharedStrings.push(Array.from(si.querySelectorAll('t')).map((t) => t.textContent || '').join('')));
  }
  const sheet = entries['xl/worksheets/sheet1.xml'];
  if (!sheet) throw new Error('Sheet pertama tidak ditemukan di dalam file XLSX.');
  return parseXlsxSheetXmlToMatrix(sheet, sharedStrings);
}

// Reads each worksheet in workbook order (sheet1, sheet2, ...) for structured imports.
export async function readXlsxWorkbookMatrices(file) {
  const entries = await readZipEntries(await file.arrayBuffer());
  const parser = new DOMParser();
  const sharedStrings = [];
  if (entries['xl/sharedStrings.xml']) {
    const ssDoc = parser.parseFromString(entries['xl/sharedStrings.xml'], 'application/xml');
    ssDoc.querySelectorAll('si').forEach((si) => sharedStrings.push(Array.from(si.querySelectorAll('t')).map((t) => t.textContent || '').join('')));
  }
  const names = Object.keys(entries)
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
    .sort((a, b) => Number(/sheet(\d+)/.exec(a)?.[1] || 0) - Number(/sheet(\d+)/.exec(b)?.[1] || 0));
  return names.map((name) => parseXlsxSheetXmlToMatrix(entries[name], sharedStrings));
}

// Reads the first worksheet of an XLSX file as a header/data matrix.
export async function readXlsxFileMatrix(file) {
  const entries = await readZipEntries(await file.arrayBuffer());
  return parseXlsxXmlToMatrix(entries);
}

function pushNonEmptyRow(rows, row, cell) {
  row.push(cell.trim());
  if (row.some((v) => v.length > 0)) rows.push(row);
}

function detectCsvSeparator(clean) {
  const firstLine = clean.split(/\r?\n/)[0] || '';
  return (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
}

function advanceQuotedCsvChar(state, ch, nextCh) {
  if (ch === '"' && nextCh === '"') {
    state.cell += '"';
    return 1;
  }
  if (ch === '"') {
    state.inQuotes = false;
  } else {
    state.cell += ch;
  }
  return 0;
}

// Auto-detects comma vs semicolon delimiter and parses RFC-4180 quoted CSV rows into a matrix.
export function parseCsvToMatrix(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const sep = detectCsvSeparator(clean);
  const rows = [];
  const state = { row: [], cell: '', inQuotes: false };
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (state.inQuotes) {
      i += advanceQuotedCsvChar(state, ch, clean[i + 1]);
      continue;
    }
    if (ch === '"') {
      state.inQuotes = true;
    } else if (ch === sep) {
      state.row.push(state.cell.trim());
      state.cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1;
      pushNonEmptyRow(rows, state.row, state.cell);
      state.row = [];
      state.cell = '';
    } else {
      state.cell += ch;
    }
  }
  pushNonEmptyRow(rows, state.row, state.cell);
  return rows;
}

function normalizeQuestionType(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (['pg', 'pilihan ganda', 'multiple choice', 'multiple_choice', 'mc'].includes(v)) return 'pg';
  if (['essay', 'esai', 'uraian', 'isian'].includes(v)) return 'essay';
  if (['file_upload', 'file', 'upload', 'upload file', 'unggah file', 'dokumen'].includes(v)) return 'file_upload';
  return null;
}

async function readQuizImportMatrix(file) {
  const ext = String(file.name || '').split('.').pop().toLowerCase();
  if (ext === 'xlsx') {
    const entries = await readZipEntries(await file.arrayBuffer());
    return parseXlsxXmlToMatrix(entries);
  }
  if (ext === 'csv') {
    return parseCsvToMatrix(await file.text());
  }
  throw new Error('Format file harus .xlsx (Excel) atau .csv.');
}

function compactPgOptionIndex(rawOpts, letterIdx) {
  let compactedCorrectIdx = 0;
  let cursor = 0;
  for (let i = 0; i < rawOpts.length; i += 1) {
    if (!rawOpts[i]) continue;
    if (i === letterIdx) compactedCorrectIdx = cursor;
    cursor += 1;
  }
  return compactedCorrectIdx;
}

function parseQuizImportRow(row, excelRowNum, errors) {
  const rawType = row[1] ?? '';
  const rawText = String(row[2] ?? '').trim();
  const rawPts = row[3] ?? '';
  const rawOpts = [row[4], row[5], row[6], row[7], row[8], row[9]].map((o) => String(o ?? '').trim());
  const rawCorrect = String(row[10] ?? '').trim().toUpperCase();
  const rawKey = String(row[11] ?? '').trim();

  if (!rawType && !rawText && !rawOpts.some(Boolean)) return null;
  if (/^total\s*skor$/i.test(String(row[0] ?? '').trim()) && !rawType && !rawText) return null;

  const qType = normalizeQuestionType(rawType);
  if (!qType) {
    errors.push(`Baris ${excelRowNum}: Tipe soal "${rawType || '(kosong)'}" tidak valid. Gunakan pg, essay, atau file_upload.`);
    return null;
  }
  if (rawText.length < 2) {
    errors.push(`Baris ${excelRowNum}: Pertanyaan / instruksi minimal 2 karakter.`);
    return null;
  }
  const pts = rawPts === '' ? 10 : Number(String(rawPts).replace(',', '.'));
  if (!Number.isFinite(pts) || pts < 0 || pts > 100) {
    errors.push(`Baris ${excelRowNum}: Skor "${rawPts}" harus berupa angka 0 s.d. 100.`);
    return null;
  }

  if (qType !== 'pg') {
    return {
      questionType: qType,
      text: rawText,
      imagePath: null,
      options: [],
      correctOption: 0,
      answerKey: rawKey || null,
      points: Number(pts.toFixed(2)),
    };
  }

  const filledOpts = rawOpts.filter(Boolean);
  if (filledOpts.length < 2) {
    errors.push(`Baris ${excelRowNum}: Soal Pilihan Ganda minimal harus memiliki 2 opsi jawaban (Opsi A & B).`);
    return null;
  }
  const letterIdx = rawCorrect ? (rawCorrect.codePointAt(0) ?? 0) - 65 : 0;
  if (letterIdx < 0 || letterIdx >= 6 || !rawOpts[letterIdx]) {
    errors.push(`Baris ${excelRowNum}: Kunci PG "${rawCorrect || '(kosong)'}" tidak valid atau merujuk ke opsi kosong.`);
    return null;
  }
  return {
    questionType: 'pg',
    text: rawText,
    imagePath: null,
    options: filledOpts,
    correctOption: compactPgOptionIndex(rawOpts, letterIdx),
    answerKey: null,
    points: Number(pts.toFixed(2)),
  };
}

// Parses an uploaded .xlsx/.csv file, validates question fields/PG answer keys, and enforces total points == 100.
export async function parseAndValidateQuizImportFile(file) {
  if (!file) throw new Error('Pilih file .xlsx atau .csv terlebih dahulu.');
  const matrix = await readQuizImportMatrix(file);

  // Locate header row (contains "Tipe Soal" or "Pertanyaan")
  let headerRowIdx = matrix.findIndex((r) =>
    r.some((c) => /tipe\s*soal/i.test(String(c || ''))) &&
    r.some((c) => /pertanyaan|instruksi/i.test(String(c || '')))
  );
  if (headerRowIdx < 0) headerRowIdx = 0;

  const dataRows = matrix.slice(headerRowIdx + 1);
  if (!dataRows.length) {
    return { questions: [], errors: ['File tidak memiliki baris soal. Pastikan data dimulai di bawah baris header.'] };
  }

  const questions = [];
  const errors = [];
  let totalPoints = 0;

  dataRows.forEach((row, idx) => {
    const parsed = parseQuizImportRow(row, headerRowIdx + idx + 2, errors);
    if (parsed) {
      totalPoints += parsed.points;
      questions.push(parsed);
    }
  });

  if (!questions.length && !errors.length) {
    errors.push('Tidak ditemukan soal yang valid di dalam file.');
  }
  if (questions.length > 0 && Math.abs(totalPoints - 100) > 0.01) {
    errors.push(`Total skor seluruh soal yang diimpor adalah ${Number(totalPoints.toFixed(2))}. Total skor wajib tepat 100 (tidak boleh kurang atau lebih).`);
  }

  return { questions, errors, totalPoints: Number(totalPoints.toFixed(2)) };
}

