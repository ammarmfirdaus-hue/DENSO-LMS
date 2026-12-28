import { columnName, makeZip, xmlEscape } from '../../utils/xlsx-export.js';
import { parseCsvToMatrix, readXlsxFileMatrix } from '../quizzes/quiz-excel';

export const USER_IMPORT_HEADERS = [
  'npk', 'fullname', 'email', 'password', 'role', 'department', 'position',
  'phoneNumber', 'birthPlace', 'birthDate', 'plant', 'sendEmail'
];

const USER_COLUMN_TITLES = [
  'NPK', 'NAMA LENGKAP', 'ALAMAT EMAIL', 'KATA SANDI AWAL', 'PERAN',
  'DEPARTEMEN / DIVISI', 'JABATAN / POSISI', 'TELEPON / WHATSAPP', 'TEMPAT LAHIR',
  'TANGGAL LAHIR (YYYY-MM-DD)', 'PENEMPATAN PLANT', 'KIRIM KREDENSIAL VIA EMAIL'
];

const widths = [18, 28, 32, 24, 16, 28, 26, 22, 20, 24, 20, 28];

function inlineCell(ref, value, style = 0) {
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
}

const CENTER_DATA_COLUMNS = new Set([0, 3, 4, 5, 6, 9, 10, 11]);

function buildBlankDataRowsXml() {
  return Array.from({ length: 50 }, (_, idx) => {
    const row = idx + 2;
    const cells = USER_IMPORT_HEADERS
      .map((_, col) => {
        const ref = `${columnName(col)}${row}`;
        return inlineCell(ref, '', CENTER_DATA_COLUMNS.has(col) ? 3 : 0);
      })
      .join('');
    return `<row r="${row}" ht="30" customHeight="1">${cells}</row>`;
  }).join('');
}

function buildColWidthsXml() {
  return widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
}

function buildDataSheet() {
  const headers = USER_COLUMN_TITLES.map((title, i) => inlineCell(`${columnName(i)}1`, title, 1)).join('');
  const blankRows = buildBlankDataRowsXml();
  const colDefs = buildColWidthsXml();
  const validations = [
    ['RoleOptions', 'E'], ['DepartmentOptions', 'F'], ['PositionOptions', 'G'],
    ['PlantOptions', 'K'], ['EmailOptions', 'L']
  ].map(([name, col]) => `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Pilihan tidak tersedia" error="Pilih salah satu nilai pada daftar." promptTitle="Pilih nilai" prompt="Gunakan dropdown untuk memilih nilai." sqref="${col}2:${col}501"><formula1>${name}</formula1></dataValidation>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:L501"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${colDefs}</cols><sheetData><row r="1" ht="36" customHeight="1">${headers}</row>${blankRows}</sheetData><autoFilter ref="A1:L501"/><dataValidations count="5">${validations}</dataValidations><pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

function buildGuideSheet() {
  const rows = [
    ['PANDUAN IMPOR PENGGUNA', 'Template DENSO LMS'],
    ['Cara menggunakan', 'Isi satu pengguna per baris pada sheet Input Pengguna, mulai baris 2.'],
    ['Kolom wajib', 'NPK, Nama Lengkap, Alamat Email, Kata Sandi Awal, dan Peran.'],
    ['Pilihan dropdown', 'Peran, Departemen, Jabatan, Plant, dan Kirim Kredensial memakai daftar pilihan di sheet tersembunyi.'],
    ['Sumber pilihan', 'Daftar pilihan mengikuti data Departemen, Jabatan, dan Plant yang diterima dari LMS saat template diunduh.'],
    ['Kata sandi', 'Minimal 12 karakter. Simpan file dengan aman dan hapus setelah impor selesai.'],
    ['Tanggal lahir', 'Gunakan format YYYY-MM-DD, contoh 2000-01-31.'],
    ['Kirim email', 'Pilih Ya atau Tidak. Jika Ya, pembuatan akun dan pengiriman kredensial masuk antrean.'],
    ['Impor', 'Simpan sebagai .xlsx lalu unggah melalui modal Tambah Pengguna Baru.'],
    ['Catatan', 'Daftar pilihan adalah snapshot saat template diunduh; unduh ulang setelah master data berubah.']
  ];
  const xmlRows = rows.map((row, idx) => {
    const height = idx === 0 ? 34 : 30;
    const cells = row.map((value, col) => {
      let style = 0;
      if (idx === 0) style = 1;
      else if (col === 0) style = 2;
      const ref = `${columnName(col)}${idx + 1}`;
      return inlineCell(ref, value, style);
    }).join('');
    return `<row r="${idx + 1}" ht="${height}" customHeight="1">${cells}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:B${rows.length}"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><cols><col min="1" max="1" width="28" customWidth="1"/><col min="2" max="2" width="105" customWidth="1"/></cols><sheetData>${xmlRows}</sheetData></worksheet>`;
}

function buildOptionsSheet({ departments, positions, plants }) {
  const options = [
    ['RoleOptions', ['student', 'teacher', 'admin']],
    ['DepartmentOptions', departments],
    ['PositionOptions', positions],
    ['PlantOptions', plants],
    ['EmailOptions', ['Ya', 'Tidak']]
  ];
  const max = Math.max(...options.map(([, values]) => Math.max(values.length, 1)));
  const rows = Array.from({ length: max + 1 }, (_, r) => {
    const heightAttr = r === 0 ? ' ht="28" customHeight="1"' : '';
    const cells = options.map(([, values], c) => {
      const colLetter = columnName(c);
      if (r === 0) return inlineCell(`${colLetter}1`, options[c][0], 1);
      if (!values[r - 1]) return '';
      const ref = `${colLetter}${r + 1}`;
      return inlineCell(ref, values[r - 1], 3);
    }).join('');
    return `<row r="${r + 1}"${heightAttr}>${cells}</row>`;
  }).join('');
  const names = options.map(([name, values], idx) => `<definedName name="${name}">'_Pilihan'!$${columnName(idx)}$2:$${columnName(idx)}$${Math.max(values.length + 1, 2)}</definedName>`).join('');
  return {
    xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetData>${rows}</sheetData></worksheet>`,
    names
  };
}

export function buildUserImportTemplateXlsx({ departments = [], positions = [], plants = [] } = {}) {
  const unique = (values) => [...new Set((values || []).map((value) => String(value || '').trim()).filter(Boolean))];
  const safeDepartments = unique(departments);
  const safePositions = unique(positions);
  const safePlants = unique(plants);
  const optionSheet = buildOptionsSheet({ departments: safeDepartments, positions: safePositions, plants: safePlants });
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><color rgb="FF18181B"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF18181B"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDC2626"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFE4E4E7"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="left" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0"><alignment horizontal="left" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf></cellXfs></styleSheet>`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Input Pengguna" sheetId="1" r:id="rId1"/><sheet name="Panduan" sheetId="2" r:id="rId2"/><sheet name="_Pilihan" sheetId="3" state="hidden" r:id="rId3"/></sheets><definedNames>${optionSheet.names}</definedNames></workbook>`;
  const files = {
    '[Content_Types].xml': contentTypes,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': workbook,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': buildDataSheet(),
    'xl/worksheets/sheet2.xml': buildGuideSheet(),
    'xl/worksheets/sheet3.xml': optionSheet.xml,
    'xl/styles.xml': styles
  };
  return makeZip(files);
}

export function downloadUserImportTemplate(options) {
  const bytes = buildUserImportTemplateXlsx(options);
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = 'template-import-pengguna.xlsx'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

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
  const extension = String(file?.name || '').toLowerCase().split('.').pop();
  if (!['csv', 'xlsx'].includes(extension)) {
    throw new Error('Gunakan file Excel (.xlsx) atau CSV (.csv).');
  }
  const matrix = extension === 'xlsx'
    ? await readXlsxFileMatrix(file)
    : parseCsvToMatrix(await file.text());
  const headers = (matrix.shift() || []).map((value) => HEADER_ALIASES[String(value).trim().toLowerCase()] || String(value).trim());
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
