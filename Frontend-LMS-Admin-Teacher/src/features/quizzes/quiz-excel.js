const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');

function xmlEscape(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function columnName(index) {
  let value = index + 1;
  let result = '';
  while (value) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
}

function colRefToIndex(ref) {
  const letters = String(ref || '').replace(/[0-9]/g, '').toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

function textCell(reference, value, style = 0) {
  return `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
}

function numberCell(reference, value, style = 0) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return textCell(reference, '', style);
  return `<c r="${reference}" s="${style}"><v>${Number(value)}</v></c>`;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function write16(view, offset, value) { view.setUint16(offset, value, true); }
function write32(view, offset, value) { view.setUint32(offset, value >>> 0, true); }

function makeZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const [name, contents] of Object.entries(files)) {
    const filename = encoder.encode(name);
    const data = encoder.encode(contents);
    const checksum = crc32(data);
    const local = new Uint8Array(30 + filename.length);
    const localView = new DataView(local.buffer);
    write32(localView, 0, 0x04034b50); write16(localView, 4, 20); write16(localView, 6, 0);
    write16(localView, 8, 0); write16(localView, 10, 0); write16(localView, 12, 0);
    write32(localView, 14, checksum); write32(localView, 18, data.length); write32(localView, 22, data.length);
    write16(localView, 26, filename.length); write16(localView, 28, 0); local.set(filename, 30);
    localParts.push(local, data);

    const central = new Uint8Array(46 + filename.length);
    const centralView = new DataView(central.buffer);
    write32(centralView, 0, 0x02014b50); write16(centralView, 4, 20); write16(centralView, 6, 20);
    write16(centralView, 8, 0); write16(centralView, 10, 0); write16(centralView, 12, 0); write16(centralView, 14, 0);
    write32(centralView, 16, checksum); write32(centralView, 20, data.length); write32(centralView, 24, data.length);
    write16(centralView, 28, filename.length); write16(centralView, 30, 0); write16(centralView, 32, 0);
    write16(centralView, 34, 0); write16(centralView, 36, 0); write32(centralView, 38, 0); write32(centralView, 42, offset);
    central.set(filename, 46); centralParts.push(central); offset += local.length + data.length;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  write32(endView, 0, 0x06054b50); write16(endView, 4, 0); write16(endView, 6, 0);
  write16(endView, 8, centralParts.length); write16(endView, 10, centralParts.length);
  write32(endView, 12, centralSize); write32(endView, 16, offset); write16(endView, 20, 0);
  const parts = [...localParts, ...centralParts, end];
  const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let cursor = 0;
  for (const part of parts) { output.set(part, cursor); cursor += part.length; }
  return output;
}

const HEADERS = [
  'No',
  'Tipe Soal',
  'Pertanyaan / Instruksi',
  'Skor (0-100)',
  'Opsi A',
  'Opsi B',
  'Opsi C',
  'Opsi D',
  'Opsi E',
  'Opsi F',
  'Kunci PG (A-F)',
  'Kunci / Pedoman Essay & File'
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

function buildQuizWorkbookXml({ title, subtitle, questions }) {
  const rows = questions || [];
  const lastDataRow = Math.max(5, rows.length + 4);
  const totalPts = Number(rows.reduce((sum, q) => sum + Number(q.points ?? 10), 0).toFixed(2));
  const rowXml = [];

  // Row 1: Title banner (DENSO Navy)
  rowXml.push(`<row r="1" ht="32" customHeight="1"><c r="A1" s="1" t="inlineStr"><is><t>${xmlEscape(title)}</t></is></c></row>`);
  // Row 2: Subtitle / Guidelines
  rowXml.push(`<row r="2" ht="24" customHeight="1"><c r="A2" s="2" t="inlineStr"><is><t>${xmlEscape(subtitle)}</t></is></c></row>`);
  // Row 3: Info summary
  rowXml.push(`<row r="3" ht="22" customHeight="1"><c r="A3" s="7" t="inlineStr"><is><t>${xmlEscape(`Tipe Soal valid: pg | essay | file_upload  •  Total Skor: ${totalPts} / 100 (maksimal 100)  •  Kunci PG: huruf A s.d. F`)}</t></is></c></row>`);
  // Row 4: Styled Table Header (DENSO Red/Dark)
  rowXml.push(`<row r="4" ht="30" customHeight="1">${HEADERS.map((h, i) => textCell(`${columnName(i)}4`, h, 3)).join('')}</row>`);

  rows.forEach((q, idx) => {
    const rNum = idx + 5;
    const isAlt = idx % 2 === 1;
    const cellStyle = isAlt ? 5 : 4;
    const numStyle = isAlt ? 8 : 6;
    const qType = q.questionType || q.question_type || 'pg';
    const opts = Array.isArray(q.options) ? q.options : [];
    const correctIdx = Number(q.correctOption ?? q.correct_option ?? 0);
    const correctLetter = qType === 'pg' ? String.fromCharCode(65 + Math.max(0, Math.min(5, correctIdx))) : '';
    const cells = [
      numberCell(`A${rNum}`, idx + 1, numStyle),
      textCell(`B${rNum}`, qType, cellStyle),
      textCell(`C${rNum}`, q.text || '', cellStyle),
      numberCell(`D${rNum}`, Number(q.points ?? 10), numStyle),
      textCell(`E${rNum}`, qType === 'pg' ? (opts[0] || '') : '', cellStyle),
      textCell(`F${rNum}`, qType === 'pg' ? (opts[1] || '') : '', cellStyle),
      textCell(`G${rNum}`, qType === 'pg' ? (opts[2] || '') : '', cellStyle),
      textCell(`H${rNum}`, qType === 'pg' ? (opts[3] || '') : '', cellStyle),
      textCell(`I${rNum}`, qType === 'pg' ? (opts[4] || '') : '', cellStyle),
      textCell(`J${rNum}`, qType === 'pg' ? (opts[5] || '') : '', cellStyle),
      textCell(`K${rNum}`, correctLetter, cellStyle),
      textCell(`L${rNum}`, qType !== 'pg' ? (q.answerKey || q.answer_key || '') : '', cellStyle)
    ];
    rowXml.push(`<row r="${rNum}" ht="26" customHeight="1">${cells.join('')}</row>`);
  });

  const worksheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><dimension ref="A1:L${lastDataRow}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${WIDTHS.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rowXml.join('')}</sheetData><mergeCells count="3"><mergeCell ref="A1:L1"/><mergeCell ref="A2:L2"/><mergeCell ref="A3:L3"/></mergeCells><tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>`;

  // DENSO LMS themed styles: Navy header (#0F172A), Red accent (#DC2626), subtle slate zebra stripes (#F8FAFC)
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.##"/></numFmts><fonts count="5"><font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF475569"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="9"/><color rgb="FF991B1B"/><name val="Calibri"/></font></fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDC2626"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFEF2F2"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="top"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0"><alignment vertical="center" indent="1"/></xf><xf numFmtId="0" fontId="2" fillId="4" borderId="0" xfId="0"><alignment vertical="center" indent="1"/></xf><xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="center" vertical="top"/></xf><xf numFmtId="0" fontId="4" fillId="5" borderId="0" xfId="0"><alignment vertical="center" indent="1"/></xf><xf numFmtId="164" fontId="0" fillId="4" borderId="1" xfId="0"><alignment horizontal="center" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/tables/table1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/></Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Daftar Soal" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': worksheet,
    'xl/worksheets/_rels/sheet1.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table1.xml"/></Relationships>`,
    'xl/styles.xml': styles,
    'xl/tables/table1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="1" name="DaftarSoal" displayName="DaftarSoal" ref="A4:L${lastDataRow}" totalsRowShown="0"><autoFilter ref="A4:L${lastDataRow}"/><tableColumns count="${HEADERS.length}">${HEADERS.map((h, i) => `<tableColumn id="${i + 1}" name="${xmlEscape(h)}"/>`).join('')}</table>`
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
    title: `TEMPLATE IMPORT SOAL ${String(modeLabel).toUpperCase()} — DENSO LMS`,
    subtitle: 'Isi daftar soal mulai baris ke-5. Hapus/ubah 3 baris contoh di bawah sesuai kebutuhan lalu unggah kembali melalui tombol Import.',
    questions: SAMPLE_QUESTIONS
  });
  const slug = String(modeLabel).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadBytesAsXlsx(bytes, `template-soal-${slug}.xlsx`);
}

export function exportQuizQuestionsXlsx(questions, modeLabel = 'Post Test', quizTitle = '') {
  const dateStr = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(new Date());
  const bytes = buildQuizWorkbookXml({
    title: `DAFTAR SOAL ${String(modeLabel).toUpperCase()}${quizTitle ? ` — ${quizTitle}` : ''}`,
    subtitle: `Diekspor pada ${dateStr}  •  Total ${questions.length} soal`,
    questions
  });
  const slug = String(quizTitle || modeLabel).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  downloadBytesAsXlsx(bytes, `soal-${slug || 'evaluasi'}.xlsx`);
}

// ============================================================
// Native Browser XLSX & CSV Reader + Strict Validator
// ============================================================

async function inflateRaw(compressedBytes) {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('Browser tidak mendukung DecompressionStream untuk membaca file XLSX terkompresi. Gunakan browser modern atau format CSV.');
  }
  const stream = new Blob([compressedBytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const ab = await new Response(stream).arrayBuffer();
  return new Uint8Array(ab);
}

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

    if (name === 'xl/sharedStrings.xml' || name === 'xl/worksheets/sheet1.xml') {
      const lNameLen = view.getUint16(localHeaderOffset + 26, true);
      const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
      const raw = bytes.subarray(dataStart, dataStart + compSize);
      if (method === 0) {
        entries[name] = decoder.decode(raw);
      } else if (method === 8) {
        const inflated = await inflateRaw(raw);
        entries[name] = decoder.decode(inflated);
      }
    }
  }
  return entries;
}

function parseXlsxXmlToMatrix(entries) {
  const parser = new DOMParser();
  const sharedStrings = [];
  if (entries['xl/sharedStrings.xml']) {
    const ssDoc = parser.parseFromString(entries['xl/sharedStrings.xml'], 'application/xml');
    ssDoc.querySelectorAll('si').forEach((si) => {
      const parts = Array.from(si.querySelectorAll('t')).map((t) => t.textContent || '');
      sharedStrings.push(parts.join(''));
    });
  }
  const sheetXml = entries['xl/worksheets/sheet1.xml'];
  if (!sheetXml) throw new Error('Sheet pertama (Daftar Soal) tidak ditemukan di dalam file XLSX.');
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

function parseCsvToMatrix(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v.length > 0)) rows.push(row);
  return rows;
}

function normalizeQuestionType(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (['pg', 'pilihan ganda', 'multiple choice', 'multiple_choice', 'mc'].includes(v)) return 'pg';
  if (['essay', 'esai', 'uraian', 'isian'].includes(v)) return 'essay';
  if (['file_upload', 'file', 'upload', 'upload file', 'unggah file', 'dokumen'].includes(v)) return 'file_upload';
  return null;
}

export async function parseAndValidateQuizImportFile(file) {
  if (!file) throw new Error('Pilih file .xlsx atau .csv terlebih dahulu.');
  const ext = String(file.name || '').split('.').pop().toLowerCase();
  let matrix = [];
  if (ext === 'xlsx') {
    const ab = await file.arrayBuffer();
    const entries = await readZipEntries(ab);
    matrix = parseXlsxXmlToMatrix(entries);
  } else if (ext === 'csv') {
    const txt = await file.text();
    matrix = parseCsvToMatrix(txt);
  } else {
    throw new Error('Format file harus .xlsx (Excel) atau .csv.');
  }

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
    const excelRowNum = headerRowIdx + idx + 2;
    const rawType = row[1] ?? '';
    const rawText = String(row[2] ?? '').trim();
    const rawPts = row[3] ?? '';
    const rawOpts = [row[4], row[5], row[6], row[7], row[8], row[9]].map((o) => String(o ?? '').trim());
    const rawCorrect = String(row[10] ?? '').trim().toUpperCase();
    const rawKey = String(row[11] ?? '').trim();

    // Skip fully blank rows
    if (!rawType && !rawText && !rawOpts.some(Boolean)) return;

    const qType = normalizeQuestionType(rawType);
    if (!qType) {
      errors.push(`Baris ${excelRowNum}: Tipe soal "${rawType || '(kosong)'}" tidak valid. Gunakan pg, essay, atau file_upload.`);
      return;
    }
    if (rawText.length < 2) {
      errors.push(`Baris ${excelRowNum}: Pertanyaan / instruksi minimal 2 karakter.`);
      return;
    }
    const pts = rawPts === '' ? 10 : Number(String(rawPts).replace(',', '.'));
    if (!Number.isFinite(pts) || pts < 0 || pts > 100) {
      errors.push(`Baris ${excelRowNum}: Skor "${rawPts}" harus berupa angka 0 s.d. 100.`);
      return;
    }

    if (qType === 'pg') {
      const filledOpts = rawOpts.filter(Boolean);
      if (filledOpts.length < 2) {
        errors.push(`Baris ${excelRowNum}: Soal Pilihan Ganda minimal harus memiliki 2 opsi jawaban (Opsi A & B).`);
        return;
      }
      const letterIdx = rawCorrect ? rawCorrect.charCodeAt(0) - 65 : 0;
      if (letterIdx < 0 || letterIdx >= 6 || !rawOpts[letterIdx]) {
        errors.push(`Baris ${excelRowNum}: Kunci PG "${rawCorrect || '(kosong)'}" tidak valid atau merujuk ke opsi kosong.`);
        return;
      }
      // Map original slot index to compacted filledOpts index
      let compactedCorrectIdx = 0;
      let cursor = 0;
      for (let i = 0; i < rawOpts.length; i += 1) {
        if (rawOpts[i]) {
          if (i === letterIdx) compactedCorrectIdx = cursor;
          cursor += 1;
        }
      }
      totalPoints += pts;
      questions.push({
        questionType: 'pg',
        text: rawText,
        imagePath: null,
        options: filledOpts,
        correctOption: compactedCorrectIdx,
        answerKey: null,
        points: Number(pts.toFixed(2))
      });
    } else {
      totalPoints += pts;
      questions.push({
        questionType: qType,
        text: rawText,
        imagePath: null,
        options: [],
        correctOption: 0,
        answerKey: rawKey || null,
        points: Number(pts.toFixed(2))
      });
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

