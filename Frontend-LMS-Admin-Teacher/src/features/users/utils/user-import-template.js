import { columnName, makeZip, textCell } from '../../../utils/xlsx-export.js';
import {
  TPL_STYLE,
  buildCorporateTemplateStylesXml,
  resolveTemplateCellStyle,
} from '../../../utils/xlsx-template-styles.js';
import { parseCsvToMatrix, readXlsxFileMatrix } from '../../quizzes/utils/quiz-excel';

export const USER_IMPORT_HEADERS = [
  'npk',
  'fullname',
  'email',
  'password',
  'role',
  'department',
  'position',
  'phoneNumber',
  'birthPlace',
  'birthDate',
  'plant',
  'sendEmail',
];

const USER_COLUMNS = [
  { header: 'NPK *', width: 16, type: 'code-center' },
  { header: 'NAMA LENGKAP *', width: 28, type: 'left' },
  { header: 'ALAMAT EMAIL *', width: 32, type: 'left' },
  { header: 'KATA SANDI AWAL *', width: 24, type: 'code-center' },
  { header: 'PERAN *', width: 14, type: 'center' },
  { header: 'DEPARTEMEN / DIVISI', width: 26, type: 'center' },
  { header: 'JABATAN / POSISI', width: 24, type: 'center' },
  { header: 'TELEPON / WHATSAPP', width: 22, type: 'code-center' },
  { header: 'TEMPAT LAHIR', width: 20, type: 'left' },
  { header: 'TANGGAL LAHIR (YYYY-MM-DD)', width: 26, type: 'code-center' },
  { header: 'PENEMPATAN PLANT', width: 20, type: 'center' },
  { header: 'KIRIM KREDENSIAL VIA EMAIL', width: 28, type: 'center' },
];

const DATA_ROWS_COUNT = 50;
const VALIDATION_MAX_ROW = 501;

function buildDataSheet({ departments, positions, plants }) {
  const sampleRow = [
    '001234',
    'Contoh: Budi Santoso',
    'budi.santoso@denso.co.id',
    'DensoLms#2026!',
    'student',
    departments[0] || '',
    positions[0] || '',
    '081234567890',
    'Jakarta',
    '2000-01-31',
    plants[0] || '',
    'Tidak',
  ];

  const headerCells = USER_COLUMNS.map((col, i) => textCell(`${columnName(i)}1`, col.header, TPL_STYLE.HEADER)).join(
    ''
  );

  const rowsXml = Array.from({ length: DATA_ROWS_COUNT }, (_, idx) => {
    const rowNum = idx + 2;
    const isSample = idx === 0;
    const isLast = idx === DATA_ROWS_COUNT - 1;
    const cells = USER_COLUMNS.map((col, colIdx) => {
      const ref = `${columnName(colIdx)}${rowNum}`;
      const style = resolveTemplateCellStyle(col.type, isLast);
      return textCell(ref, isSample ? sampleRow[colIdx] : '', style);
    }).join('');
    return `<row r="${rowNum}" ht="${isSample ? 32 : 24}" customHeight="1">${cells}</row>`;
  }).join('');

  const colDefs = USER_COLUMNS.map(
    (col, i) => `<col min="${i + 1}" max="${i + 1}" width="${col.width}" customWidth="1"/>`
  ).join('');
  const lastRow = DATA_ROWS_COUNT + 1;
  const validations = [
    ['RoleOptions', 'E'],
    ['DepartmentOptions', 'F'],
    ['PositionOptions', 'G'],
    ['PlantOptions', 'K'],
    ['EmailOptions', 'L'],
  ]
    .map(
      ([name, col]) =>
        `<dataValidation type="list" allowBlank="1" errorStyle="stop" showErrorMessage="1" errorTitle="Pilihan tidak tersedia" error="Pilih salah satu nilai pada daftar." promptTitle="Pilih nilai" prompt="Gunakan dropdown untuk memilih nilai." sqref="${col}2:${col}${VALIDATION_MAX_ROW}"><formula1>${name}</formula1></dataValidation>`
    )
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
    `<dimension ref="A1:L${lastRow}"/>` +
    '<sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<cols>${colDefs}</cols>` +
    `<sheetData><row r="1" ht="32" customHeight="1">${headerCells}</row>${rowsXml}</sheetData>` +
    `<autoFilter ref="A1:L${lastRow}"/>` +
    `<dataValidations count="5">${validations}</dataValidations>` +
    '<pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.2" footer="0.2"/>' +
    '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0" paperSize="9"/>' +
    '</worksheet>'
  );
}

function buildGuideSheet() {
  const rows = [
    ['TOPIK / ATURAN', 'PENJELASAN'],
    [
      'Cara menggunakan',
      'Isi satu pengguna per baris pada sheet Input Pengguna mulai baris 2. Hapus atau ubah baris contoh sebelum impor.',
    ],
    ['Kolom wajib', 'NPK, Nama Lengkap, Alamat Email, Kata Sandi Awal, dan Peran (*).'],
    [
      'Pilihan dropdown',
      'Peran, Departemen, Jabatan, Plant, dan Kirim Kredensial memakai daftar pilihan aktif dari database.',
    ],
    [
      'Format teks otomatis',
      'NPK, Kata Sandi, Telepon, dan Tanggal Lahir dikunci sebagai Teks agar angka nol di depan tidak hilang.',
    ],
    ['Kata sandi', 'Minimal 12 karakter. Simpan file dengan aman dan hapus setelah impor selesai.'],
    ['Tanggal lahir', 'Gunakan format YYYY-MM-DD, contoh 2000-01-31.'],
    ['Kirim email', 'Pilih Ya atau Tidak. Jika Ya, pembuatan akun dan pengiriman kredensial masuk antrean.'],
  ];
  const xmlRows = rows
    .map((row, idx) => {
      const isLast = idx === rows.length - 1;
      const height = idx === 0 ? 32 : 28;
      const cells = row
        .map((value, col) => {
          let style = resolveTemplateCellStyle('left', isLast);
          if (idx === 0) style = TPL_STYLE.HEADER;
          else if (col === 0) style = resolveTemplateCellStyle('bold-left', isLast);
          return textCell(`${columnName(col)}${idx + 1}`, value, style);
        })
        .join('');
      return `<row r="${idx + 1}" ht="${height}" customHeight="1">${cells}</row>`;
    })
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
    `<dimension ref="A1:B${rows.length}"/>` +
    '<sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    '<cols><col min="1" max="1" width="26" customWidth="1"/><col min="2" max="2" width="96" customWidth="1"/></cols>' +
    `<sheetData>${xmlRows}</sheetData>` +
    '<pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.2" footer="0.2"/>' +
    '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0" paperSize="9"/>' +
    '</worksheet>'
  );
}

function buildOptionsSheet({ departments, positions, plants }) {
  const options = [
    ['RoleOptions', ['student', 'teacher', 'admin']],
    ['DepartmentOptions', departments.length ? departments : ['']],
    ['PositionOptions', positions.length ? positions : ['']],
    ['PlantOptions', plants.length ? plants : ['']],
    ['EmailOptions', ['Ya', 'Tidak']],
  ];
  const max = Math.max(...options.map(([, values]) => Math.max(values.length, 1)));
  const rows = Array.from({ length: max + 1 }, (_, r) => {
    const heightAttr = r === 0 ? ' ht="24" customHeight="1"' : ' ht="22" customHeight="1"';
    const cells = options
      .map(([name, values], c) => {
        const colLetter = columnName(c);
        if (r === 0) return textCell(`${colLetter}1`, name, TPL_STYLE.HEADER);
        const v = values[r - 1];
        if (v === undefined) return '';
        return textCell(`${colLetter}${r + 1}`, v, TPL_STYLE.CENTER);
      })
      .join('');
    return `<row r="${r + 1}"${heightAttr}>${cells}</row>`;
  }).join('');
  const names = options
    .map(
      ([name, values], idx) =>
        `<definedName name="${name}">'_Pilihan'!$${columnName(idx)}$2:$${columnName(idx)}$${Math.max(values.length + 1, 2)}</definedName>`
    )
    .join('');
  return {
    xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`,
    names,
  };
}

// Exports a consistent corporate OOXML (.xlsx) user import template with 1 valid sample row and hidden DB dropdowns.
export function buildUserImportTemplateXlsx({ departments = [], positions = [], plants = [] } = {}) {
  const unique = (values) => [...new Set((values || []).map((value) => String(value || '').trim()).filter(Boolean))];
  const safeDepartments = unique(departments);
  const safePositions = unique(positions);
  const safePlants = unique(plants);
  const optionSheet = buildOptionsSheet({ departments: safeDepartments, positions: safePositions, plants: safePlants });
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Input Pengguna" sheetId="1" r:id="rId1"/><sheet name="Panduan" sheetId="2" r:id="rId2"/><sheet name="_Pilihan" sheetId="3" state="hidden" r:id="rId3"/></sheets><definedNames>${optionSheet.names}</definedNames></workbook>`;
  const files = {
    '[Content_Types].xml': contentTypes,
    '_rels/.rels':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': workbook,
    'xl/_rels/workbook.xml.rels':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': buildDataSheet({
      departments: safeDepartments,
      positions: safePositions,
      plants: safePlants,
    }),
    'xl/worksheets/sheet2.xml': buildGuideSheet(),
    'xl/worksheets/sheet3.xml': optionSheet.xml,
    'xl/styles.xml': buildCorporateTemplateStylesXml(),
  };
  return makeZip(files);
}

export function downloadUserImportTemplate(options) {
  const bytes = buildUserImportTemplateXlsx(options);
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'template-import-pengguna.xlsx';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const normalizeHeaderKey = (value) => {
  const trimmed = String(value || '').trim();
  const stripped = trimmed.endsWith('*') ? trimmed.slice(0, -1).trim() : trimmed;
  return stripped.toLowerCase();
};

const HEADER_ALIASES = {
  npk: 'npk',
  fullname: 'fullname',
  'nama lengkap': 'fullname',
  email: 'email',
  'alamat email': 'email',
  password: 'password',
  'kata sandi awal': 'password',
  role: 'role',
  peran: 'role',
  department: 'department',
  'departemen / divisi': 'department',
  position: 'position',
  'jabatan / posisi': 'position',
  phonenumber: 'phoneNumber',
  'telepon / whatsapp': 'phoneNumber',
  birthplace: 'birthPlace',
  'tempat lahir': 'birthPlace',
  birthdate: 'birthDate',
  'tanggal lahir (yyyy-mm-dd)': 'birthDate',
  plant: 'plant',
  'penempatan plant': 'plant',
  sendemail: 'sendEmail',
  'kirim kredensial via email': 'sendEmail',
};

function isValidEmailAddress(value) {
  const s = String(value || '').trim();
  if (s.length < 3 || s.length > 254 || /\s/.test(s)) return false;
  const at = s.indexOf('@');
  if (at <= 0 || s.includes('@', at + 1)) return false;
  const dot = s.indexOf('.', at + 2);
  return dot > at + 1 && !s.endsWith('.');
}

// Parses uploaded CSV or XLSX user-import files and validates required fields, email, password, role, and master data.
export async function parseUserImportFile(
  file,
  { departments = [], positions = [], plants = [], allowedRoles = ['student', 'teacher', 'admin'] } = {}
) {
  const extension = String(file?.name || '')
    .toLowerCase()
    .split('.')
    .pop();
  if (!['csv', 'xlsx'].includes(extension)) {
    throw new Error('Gunakan file Excel (.xlsx) atau CSV (.csv).');
  }
  const matrix = extension === 'xlsx' ? await readXlsxFileMatrix(file) : parseCsvToMatrix(await file.text());
  const headers = (matrix.shift() || []).map(
    (value) => HEADER_ALIASES[normalizeHeaderKey(value)] || String(value).trim()
  );
  const missing = USER_IMPORT_HEADERS.filter((header) => !headers.includes(header));
  if (missing.length) {
    throw new Error(`Kolom template belum lengkap: ${missing.join(', ')}.`);
  }

  const departmentNames = new Set(departments.map((item) => String(item.name).toLowerCase()));
  const positionNames = new Set(positions.map((item) => String(item.name).toLowerCase()));
  const plantNames = new Set(plants.map((item) => String(item.name).toLowerCase()));
  const allowedRoleSet = new Set(allowedRoles);

  const rows = matrix.map((values, index) => {
    const data = Object.fromEntries(headers.map((header, col) => [header, values[col] || '']));
    const issues = [];
    if (!data.npk || !data.fullname || !data.email || !data.password) {
      issues.push('NPK, nama, email, dan password wajib diisi');
    }
    if (!isValidEmailAddress(data.email)) issues.push('email tidak valid');
    if (String(data.password || '').length < 12) issues.push('password minimal 12 karakter');
    data.role = String(data.role || '').toLowerCase();
    if (!allowedRoleSet.has(data.role)) issues.push(`role harus ${allowedRoles.join(', ')}`);
    if (data.department && !departmentNames.has(data.department.toLowerCase())) {
      issues.push('departemen tidak ada di master data; unduh template terbaru');
    }
    if (data.position && !positionNames.has(data.position.toLowerCase())) {
      issues.push('jabatan tidak ada di master data; unduh template terbaru');
    }
    if (data.plant && !plantNames.has(data.plant.toLowerCase())) {
      issues.push('plant tidak ada di master data; unduh template terbaru');
    }
    if (data.birthDate && /^\d+(?:\.\d+)?$/.test(String(data.birthDate))) {
      const serial = Number(data.birthDate);
      if (serial > 20000 && serial < 80000) {
        data.birthDate = new Date(Date.UTC(1899, 11, 30) + serial * 86400000).toISOString().slice(0, 10);
      }
    }
    data.sendEmail = ['true', '1', 'ya', 'yes'].includes(String(data.sendEmail || '').toLowerCase());
    return { ...data, line: index + 2, issue: issues.join('; ') };
  });

  if (!rows.length) {
    throw new Error('File belum berisi baris data pengguna.');
  }
  return rows;
}
