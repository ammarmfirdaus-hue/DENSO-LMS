// Shared OOXML (.xlsx) corporate styling primitives for all DENSO LMS import/export templates.
// Matches the exact design language: no gridlines, pure white canvas, DENSO red (#DC2626) header row,
// subtle cell borders (#E4E4E7), crisp medium closing border (#18181B), and text (@) locking for codes/NPKs.

export const TPL_STYLE = {
  BLANK: 0,
  HEADER: 1,
  LEFT: 2,
  CENTER: 3,
  INT: 4,
  DECIMAL: 5,
  CODE_CENTER: 6,
  CODE_LEFT: 7,
  LAST_LEFT: 8,
  LAST_CENTER: 9,
  LAST_INT: 10,
  LAST_DECIMAL: 11,
  LAST_CODE_CENTER: 12,
  LAST_CODE_LEFT: 13,
  BOLD_LEFT: 14,
  BOLD_CENTER: 15,
  LAST_BOLD_LEFT: 16,
  LAST_BOLD_CENTER: 17,
  LAST_BOLD_DECIMAL: 18,
};

const TPL_STYLE_PAIRS = {
  center: [TPL_STYLE.CENTER, TPL_STYLE.LAST_CENTER],
  int: [TPL_STYLE.INT, TPL_STYLE.LAST_INT],
  decimal: [TPL_STYLE.DECIMAL, TPL_STYLE.LAST_DECIMAL],
  'code-center': [TPL_STYLE.CODE_CENTER, TPL_STYLE.LAST_CODE_CENTER],
  'code-left': [TPL_STYLE.CODE_LEFT, TPL_STYLE.LAST_CODE_LEFT],
  'bold-left': [TPL_STYLE.BOLD_LEFT, TPL_STYLE.LAST_BOLD_LEFT],
  'bold-center': [TPL_STYLE.BOLD_CENTER, TPL_STYLE.LAST_BOLD_CENTER],
};

export function resolveTemplateCellStyle(colType, isLast = false) {
  const pair = TPL_STYLE_PAIRS[colType] || [TPL_STYLE.LEFT, TPL_STYLE.LAST_LEFT];
  return isLast ? pair[1] : pair[0];
}

export function buildCorporateTemplateStylesXml() {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="2">' +
      '<numFmt numFmtId="164" formatCode="#,##0"/>' +
      '<numFmt numFmtId="165" formatCode="0.##"/>' +
    '</numFmts>' +
    '<fonts count="3">' +
      '<font><sz val="10.5"/><color rgb="FF18181B"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><b/><sz val="10.5"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>' +
      '<font><b/><sz val="10.5"/><color rgb="FF18181B"/><name val="Calibri"/><family val="2"/></font>' +
    '</fonts>' +
    '<fills count="3">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFDC2626"/><bgColor indexed="64"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="3">' +
      '<border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border><left/><right style="thin"><color rgb="FFE4E4E7"/></right><top/><bottom style="thin"><color rgb="FFE4E4E7"/></bottom><diagonal/></border>' +
      '<border><left/><right style="thin"><color rgb="FFE4E4E7"/></right><top/><bottom style="medium"><color rgb="FF18181B"/></bottom><diagonal/></border>' +
    '</borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="19">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="2" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="left" vertical="center" indent="1" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0"><alignment horizontal="left" vertical="center" indent="1" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0"><alignment horizontal="left" vertical="center" indent="1" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="164" fontId="0" fillId="0" borderId="2" xfId="0"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="165" fontId="0" fillId="0" borderId="2" xfId="0"><alignment horizontal="center" vertical="center"/></xf>' +
      '<xf numFmtId="49" fontId="0" fillId="0" borderId="2" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="49" fontId="0" fillId="0" borderId="2" xfId="0"><alignment horizontal="left" vertical="center" indent="1" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0"><alignment horizontal="left" vertical="center" indent="1" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="2" fillId="0" borderId="2" xfId="0"><alignment horizontal="left" vertical="center" indent="1" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="2" fillId="0" borderId="2" xfId="0"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="165" fontId="2" fillId="0" borderId="2" xfId="0"><alignment horizontal="center" vertical="center"/></xf>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>'
  );
}
