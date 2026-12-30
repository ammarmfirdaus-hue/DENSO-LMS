// Shared zero-dependency OOXML (.xlsx) exporter following the DENSO LMS spreadsheet style:
// - Gridlines OFF, pure white canvas, ZERO background fills on title/metadata/summary/data rows.
// - ONLY the table column header row uses DENSO red (#DC2626) fill with bold white UPPERCASE text.
// - Horizontal hairline borders only (#E4E4E7), no vertical box borders, clean closing border on final row.
// - Native <autoFilter> (no TableStyleMedium2, preventing Excel from injecting blue zebra stripes).
// - Landscape print setup fit-to-1-page-wide.
const encoder = new TextEncoder();

// Control characters illegal in XML 1.0 text content; tab, newline, and CR are kept.
const XML_ILLEGAL_CONTROL_RE = /\p{Cc}/gu;
const XML_SAFE_CONTROLS = new Set(['\t', '\n', '\r']);

export function xmlEscape(value) {
  return String(value ?? '')
    .replace(XML_ILLEGAL_CONTROL_RE, (ch) => (XML_SAFE_CONTROLS.has(ch) ? ch : ''))
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function columnName(index) {
  let value = index + 1;
  let result = '';
  while (value) {
    const remainder = (value - 1) % 26;
    result = String.fromCodePoint(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
}

export function textCell(reference, value, style = 0) {
  return `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
}

export function numberCell(reference, value, style = 0) {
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

function write16(view, offset, value) {
  view.setUint16(offset, value, true);
}
function write32(view, offset, value) {
  view.setUint32(offset, value >>> 0, true);
}

export function makeZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const [name, contents] of Object.entries(files)) {
    const filename = encoder.encode(name);
    const data = encoder.encode(contents);
    const checksum = crc32(data);
    const local = new Uint8Array(30 + filename.length);
    const localView = new DataView(local.buffer);
    write32(localView, 0, 0x04034b50);
    write16(localView, 4, 20);
    write16(localView, 6, 0);
    write16(localView, 8, 0);
    write16(localView, 10, 0);
    write16(localView, 12, 0);
    write32(localView, 14, checksum);
    write32(localView, 18, data.length);
    write32(localView, 22, data.length);
    write16(localView, 26, filename.length);
    write16(localView, 28, 0);
    local.set(filename, 30);
    localParts.push(local, data);

    const central = new Uint8Array(46 + filename.length);
    const centralView = new DataView(central.buffer);
    write32(centralView, 0, 0x02014b50);
    write16(centralView, 4, 20);
    write16(centralView, 6, 20);
    write16(centralView, 8, 0);
    write16(centralView, 10, 0);
    write16(centralView, 12, 0);
    write16(centralView, 14, 0);
    write32(centralView, 16, checksum);
    write32(centralView, 20, data.length);
    write32(centralView, 24, data.length);
    write16(centralView, 28, filename.length);
    write16(centralView, 30, 0);
    write16(centralView, 32, 0);
    write16(centralView, 34, 0);
    write16(centralView, 36, 0);
    write32(centralView, 38, 0);
    write32(centralView, 42, offset);
    central.set(filename, 46);
    centralParts.push(central);
    offset += local.length + data.length;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  write32(endView, 0, 0x06054b50);
  write16(endView, 4, 0);
  write16(endView, 6, 0);
  write16(endView, 8, centralParts.length);
  write16(endView, 10, centralParts.length);
  write32(endView, 12, centralSize);
  write32(endView, 16, offset);
  write16(endView, 20, 0);
  const parts = [...localParts, ...centralParts, end];
  const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let cursor = 0;
  for (const part of parts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  return output;
}

export function formatNpkAndName(npk, name) {
  const safeNpk = String(npk || '').trim();
  const safeName = String(name || '').trim();
  if (safeNpk && safeName && safeName !== safeNpk) return `${safeNpk} / ${safeName}`;
  return safeNpk || safeName || '-';
}

const TEXT_ALIGN_STYLES = {
  center: { regular: 5, last: 11 },
  right: { regular: 6, last: 12 },
  left: { regular: 4, last: 10 },
};

const NUMERIC_CELL_STYLES = {
  number: { regular: 6, last: 12 },
  percent: { regular: 7, last: 13 },
  int: { regular: 9, last: 14 },
};

function renderStyledDataCell(col, raw, ref, isLast) {
  const cell =
    raw && typeof raw === 'object' && !Array.isArray(raw) && 'value' in raw
      ? raw
      : { value: raw, type: col.type || 'text', align: col.align || 'left' };
  const type = cell.type || col.type || 'text';
  const align = cell.align || col.align || 'left';
  const hasNumeric = cell.value != null && cell.value !== '' && Number.isFinite(Number(cell.value));

  const numericStyles = NUMERIC_CELL_STYLES[type];
  if (numericStyles && hasNumeric) {
    const numericVal = type === 'int' ? Math.round(Number(cell.value)) : cell.value;
    return numberCell(ref, numericVal, isLast ? numericStyles.last : numericStyles.regular);
  }
  const stylePair = TEXT_ALIGN_STYLES[align] || TEXT_ALIGN_STYLES.left;
  return textCell(ref, cell.value ?? '', isLast ? stylePair.last : stylePair.regular);
}

function buildStyledRowsXml({ title, subtitleText, headers, columns, safeRows, summaryText }) {
  const headerRow = 4;
  const firstDataRow = headerRow + 1;
  const lastDataRow = headerRow + safeRows.length;
  const summaryRow = lastDataRow + 2;
  const headerCells = headers.map((h, i) => textCell(`${columnName(i)}${headerRow}`, h, 3)).join('');

  const rowXml = [
    `<row r="1" ht="30" customHeight="1">${textCell('A1', title, 1)}</row>`,
    `<row r="2" ht="20" customHeight="1">${textCell('A2', subtitleText, 2)}</row>`,
    '<row r="3" ht="8" customHeight="1"/>',
    `<row r="${headerRow}" ht="28" customHeight="1">${headerCells}</row>`,
  ];

  safeRows.forEach((cells, rowIdx) => {
    const rowNumber = rowIdx + firstDataRow;
    const isLast = rowIdx === safeRows.length - 1;
    const rendered = columns.map((col, colIdx) => {
      const ref = `${columnName(colIdx)}${rowNumber}`;
      return renderStyledDataCell(col, cells[colIdx], ref, isLast);
    });
    const cellsXml = rendered.join('');
    rowXml.push(`<row r="${rowNumber}" ht="26" customHeight="1">${cellsXml}</row>`);
  });

  const summaryCell = textCell(`A${summaryRow}`, summaryText, 8);
  rowXml.push(
    `<row r="${lastDataRow + 1}" ht="8" customHeight="1"/>`,
    `<row r="${summaryRow}" ht="24" customHeight="1">${summaryCell}</row>`
  );
  return { rowXml, headerRow, firstDataRow, lastDataRow, summaryRow };
}

function buildWorksheetXml({ widths, rowXml, headerRow, firstDataRow, lastDataRow, summaryRow, lastCol }) {
  const colTags = widths
    .map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`)
    .join('');
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` +
    `<dimension ref="A1:${lastCol}${summaryRow}"/>` +
    `<sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="${headerRow}" topLeftCell="A${firstDataRow}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${colTags}</cols>` +
    `<sheetData>${rowXml.join('')}</sheetData>` +
    `<autoFilter ref="A${headerRow}:${lastCol}${lastDataRow}"/>` +
    `<mergeCells count="3"><mergeCell ref="A1:${lastCol}1"/><mergeCell ref="A2:${lastCol}2"/><mergeCell ref="A${summaryRow}:${lastCol}${summaryRow}"/></mergeCells>` +
    `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.25" footer="0.25"/>` +
    `<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0" paperSize="9"/>` +
    `</worksheet>`
  );
}

/**
 * Generates a minimalist monochrome corporate OOXML (.xlsx) binary.
 * Only the column header row is DENSO red (#DC2626) with white bold UPPERCASE text.
 */
export function buildStyledXlsx({
  sheetName = 'Laporan',
  title = 'LAPORAN — DENSO LMS',
  subtitle = '',
  summary = '',
  columns = [],
  rows = [],
  exportedAt = new Date(),
}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const headers = columns.map((c) => String(c.header || '').toUpperCase());
  const widths = columns.map((c) => Number(c.width || 18));
  const lastCol = columnName(Math.max(0, headers.length - 1));
  const safeSheetName =
    String(sheetName || 'Laporan')
      .replace(/[\\/?*[\]:]/g, ' ')
      .slice(0, 31)
      .trim() || 'Laporan';
  const exportTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(exportedAt);
  const subtitleText = subtitle || `Diekspor pada ${exportTime}  |  Total ${safeRows.length} data`;
  const summaryText = summary || `RINGKASAN: TOTAL DATA: ${safeRows.length}`;
  const sheetRows = buildStyledRowsXml({ title, subtitleText, headers, columns, safeRows, summaryText });
  const worksheet = buildWorksheetXml({ widths, lastCol, ...sheetRows });

  const styles =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<numFmts count="3">` +
    `<numFmt numFmtId="164" formatCode="0.00"/>` +
    `<numFmt numFmtId="165" formatCode="0%"/>` +
    `<numFmt numFmtId="166" formatCode="#,##0"/>` +
    `</numFmts>` +
    `<fonts count="5">` +
    `<font><sz val="11"/><color rgb="FF18181B"/><name val="Calibri"/><family val="2"/></font>` +
    `<font><b/><sz val="15"/><color rgb="FF18181B"/><name val="Calibri"/><family val="2"/></font>` +
    `<font><sz val="10.5"/><color rgb="FF52525B"/><name val="Calibri"/><family val="2"/></font>` +
    `<font><b/><sz val="11.5"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>` +
    `<font><b/><sz val="10.5"/><color rgb="FF18181B"/><name val="Calibri"/><family val="2"/></font>` +
    `</fonts>` +
    `<fills count="3">` +
    `<fill><patternFill patternType="none"/></fill>` +
    `<fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFDC2626"/><bgColor indexed="64"/></patternFill></fill>` +
    `</fills>` +
    `<borders count="4">` +
    `<border><left/><right/><top/><bottom/><diagonal/></border>` +
    `<border><left/><right/><top/><bottom style="thin"><color rgb="FFE4E4E7"/></bottom><diagonal/></border>` +
    `<border><left/><right/><top/><bottom style="thin"><color rgb="FFD4D4D8"/></bottom><diagonal/></border>` +
    `<border><left/><right/><top/><bottom style="medium"><color rgb="FF18181B"/></bottom><diagonal/></border>` +
    `</borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="15">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"><alignment horizontal="left" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="2" fillId="0" borderId="2" xfId="0"><alignment horizontal="left" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="3" fillId="2" borderId="3" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="left" vertical="center" indent="1" wrapText="1"/></xf>` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>` +
    `<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="right" vertical="center" indent="1"/></xf>` +
    `<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0"><alignment horizontal="left" vertical="center"/></xf>` +
    `<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="3" xfId="0"><alignment horizontal="left" vertical="center" indent="1" wrapText="1"/></xf>` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="3" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>` +
    `<xf numFmtId="164" fontId="0" fillId="0" borderId="3" xfId="0"><alignment horizontal="right" vertical="center" indent="1"/></xf>` +
    `<xf numFmtId="165" fontId="0" fillId="0" borderId="3" xfId="0"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="166" fontId="0" fillId="0" borderId="3" xfId="0"><alignment horizontal="center" vertical="center"/></xf>` +
    `</cellXfs>` +
    `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
    `</styleSheet>`;

  const files = {
    '[Content_Types].xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEscape(safeSheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': worksheet,
    'xl/styles.xml': styles,
  };
  return makeZip(files);
}

export function downloadStyledXlsx(filename, options) {
  const bytes = buildStyledXlsx(options);
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
