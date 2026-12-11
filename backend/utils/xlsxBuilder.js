const { buildZipBuffer } = require('./zipBuilder');

function escapeXmlText(str) {
  return String(str ?? '')
    // Remove invalid XML 1.0 control characters
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToName(idx) {
  let n = idx + 1;
  let name = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function sanitizeSheetName(name, usedNames) {
  let clean = String(name || 'Sheet')
    .replace(/[:\\/?*\[\]]/g, '_')
    .trim()
    .slice(0, 31);
  if (!clean) clean = 'Sheet';
  let candidate = clean;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = `_${counter}`;
    candidate = `${clean.slice(0, 31 - suffix.length)}${suffix}`;
    counter++;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function buildStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="4">
    <numFmt numFmtId="164" formatCode="#,##0.00&quot; ₺&quot;"/>
    <numFmt numFmtId="165" formatCode="#,##0.00"/>
    <numFmt numFmtId="166" formatCode="#,##0.0&quot;%&quot;"/>
    <numFmt numFmtId="167" formatCode="#,##0"/>
  </numFmts>
  <fonts count="8">
    <font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF059669"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFDC2626"/><name val="Calibri"/></font>
    <font><sz val="10"/><color rgb="FF166534"/><name val="Calibri"/></font>
    <font><sz val="10"/><color rgb="FF64748B"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF92400E"/><name val="Calibri"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDC2626"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF0FDF4"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF3C7"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE2E8F0"/></left>
      <right style="thin"><color rgb="FFE2E8F0"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left/><right/>
      <top style="medium"><color rgb="FF94A3B8"/></top>
      <bottom style="double"><color rgb="FF0F172A"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="18">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="167" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="2" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="3" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="2" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="167" fontId="2" fillId="3" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="2" fillId="3" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="2" fillId="3" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="5" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="6" fillId="6" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="7" fillId="7" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
}

/**
 * Cell styles:
 *  default=0, header=1, int=2, dec=3, tl=4, tlGreen=5, tlRed=6, pct=7,
 *  totalText=8, totalInt=9, totalDec=10, totalTl=11
 */
function resolveNamedStyle(name) {
  if (name === 'redAlert') return 12;
  if (name === 'okTime') return 13;
  if (name === 'mutedCenter') return 14;
  if (name === 'amberCenter') return 15;
  if (name === 'centerText') return 16;
  if (name === 'centerBold') return 17;
  if (name === 'int') return 2;
  if (name === 'dec') return 3;
  if (name === 'tl') return 4;
  if (name === 'tlGreen') return 5;
  if (name === 'tlRed') return 6;
  if (name === 'pct') return 7;
  if (name === 'totalText') return 8;
  return null;
}

function resolveStyleId(typeHint, isTotalRow) {
  if (isTotalRow) {
    if (typeHint === 'int') return 9;
    if (typeHint === 'dec') return 10;
    if (typeHint === 'tl' || typeHint === 'tlGreen' || typeHint === 'tlRed') return 11;
    if (typeHint === 'pct') return 10;
    return 8;
  }
  const named = resolveNamedStyle(typeHint);
  if (named !== null) return named;
  return 0;
}

function unwrapCell(raw) {
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw) && Object.prototype.hasOwnProperty.call(raw, 'v')) {
    return { val: raw.v, customStyle: raw.s || null };
  }
  return { val: raw, customStyle: null };
}

function buildWorksheetXml(sheet) {
  const columns = sheet.columns || [];
  const rows = sheet.rows || [];
  const totalRow = sheet.totalRow || null;
  const freezeCols = Math.max(0, Number(sheet.freezeCols || 0));

  const colWidths = columns.map((col, idx) => {
    let maxLen = String(col.header || '').length + 4;
    for (const r of rows) {
      const { val } = unwrapCell(Array.isArray(r) ? r[idx] : r[col.key]);
      const len = String(val ?? '').length + 3;
      if (len > maxLen) maxLen = len;
    }
    if (totalRow) {
      const { val } = unwrapCell(Array.isArray(totalRow) ? totalRow[idx] : totalRow[col.key]);
      const len = String(val ?? '').length + 4;
      if (len > maxLen) maxLen = len;
    }
    return Math.min(48, Math.max(col.minWidth || 10, maxLen));
  });

  const colsXml = `<cols>${colWidths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('')}</cols>`;

  const allRowXml = [];

  // Header row (row 1)
  const headerCells = columns
    .map((col, cIdx) => {
      const ref = `${colIndexToName(cIdx)}1`;
      return `<c r="${ref}" t="inlineStr" s="1"><is><t xml:space="preserve">${escapeXmlText(col.header)}</t></is></c>`;
    })
    .join('');
  allRowXml.push(`<row r="1" ht="24" customHeight="1">${headerCells}</row>`);

  const emitDataRow = (rowObj, rowNum, isTotal) => {
    const cells = columns
      .map((col, cIdx) => {
        const ref = `${colIndexToName(cIdx)}${rowNum}`;
        const cellRaw = Array.isArray(rowObj) ? rowObj[cIdx] : rowObj[col.key];
        const { val: raw, customStyle } = unwrapCell(cellRaw);
        const namedCustom = customStyle ? resolveNamedStyle(customStyle) : null;
        const styleId = namedCustom !== null ? namedCustom : resolveStyleId(col.type, isTotal);
        if (raw === null || raw === undefined || raw === '') {
          return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t></t></is></c>`;
        }
        if (typeof raw === 'number' && Number.isFinite(raw)) {
          return `<c r="${ref}" s="${styleId}"><v>${raw}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t xml:space="preserve">${escapeXmlText(raw)}</t></is></c>`;
      })
      .join('');
    return `<row r="${rowNum}" ht="20" customHeight="1">${cells}</row>`;
  };

  rows.forEach((r, idx) => {
    allRowXml.push(emitDataRow(r, idx + 2, false));
  });

  if (totalRow) {
    allRowXml.push(emitDataRow(totalRow, rows.length + 2, true));
  }

  const lastCol = colIndexToName(Math.max(0, columns.length - 1));
  const lastFilterRow = Math.max(1, rows.length + 1);
  const paneXml =
    freezeCols > 0
      ? `<pane xSplit="${freezeCols}" ySplit="1" topLeftCell="${colIndexToName(freezeCols)}2" activePane="bottomRight" state="frozen"/>`
      : `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      ${paneXml}
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  ${colsXml}
  <sheetData>${allRowXml.join('')}</sheetData>
  <autoFilter ref="A1:${lastCol}${lastFilterRow}"/>
</worksheet>`;
}

/**
 * Build a multi-sheet .xlsx Buffer with native TL currency columns, frozen headers & auto-filter.
 * @param {Array<{ name: string, columns: Array<{ key: string, header: string, type?: 'text'|'int'|'dec'|'tl'|'tlGreen'|'tlRed'|'pct', minWidth?: number }>, rows: Array<any>, totalRow?: any }>} sheets
 * @returns {Buffer}
 */
function buildXlsxBuffer(sheets) {
  const usedNames = new Set();
  const normalized = sheets.map((s, idx) => ({
    ...s,
    safeName: sanitizeSheetName(s.name || `Sayfa_${idx + 1}`, usedNames),
  }));

  const entries = [
    {
      name: '[Content_Types].xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${normalized
    .map(
      (_, idx) =>
        `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('\n  ')}
</Types>`,
    },
    {
      name: '_rels/.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${normalized
    .map(
      (_, idx) =>
        `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
    )
    .join('\n  ')}
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${normalized
      .map(
        (s, idx) =>
          `<sheet name="${escapeXmlText(s.safeName)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`
      )
      .join('\n    ')}
  </sheets>
</workbook>`,
    },
    {
      name: 'xl/styles.xml',
      data: buildStylesXml(),
    },
  ];

  normalized.forEach((s, idx) => {
    entries.push({
      name: `xl/worksheets/sheet${idx + 1}.xml`,
      data: buildWorksheetXml(s),
    });
  });

  return buildZipBuffer(entries);
}

module.exports = {
  buildXlsxBuffer,
};
