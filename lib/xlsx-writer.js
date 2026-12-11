/* Mis Finanzas · escritor de Excel (.xlsx) sin dependencias.
   Genera libros Office Open XML reales: valores numéricos editables, fórmulas con
   resultado precalculado, formatos en USD, encabezados, filtros, paneles fijos y
   gráficos nativos (barras, columnas, líneas, circular y dona).
   Compatible con Microsoft Excel, Apple Numbers, Google Sheets y LibreOffice. */
(function (root) {
  'use strict';
  const enc = new TextEncoder();
  const x = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const colName = i => { let n = i + 1, s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
  const ref = (c, r) => colName(c) + (r + 1);
  const qs = name => "'" + String(name).replace(/'/g, "''") + "'";

  // ---- CRC32 + ZIP (método "stored") ----
  const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    const d = new Date(), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), tm = (d.getHours() << 11) | (d.getMinutes() << 5);
    const parts = [], central = []; let off = 0;
    for (const [name, content] of files) {
      const n = enc.encode(name), data = typeof content === 'string' ? enc.encode(content) : content, c = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, tm, true); h.setUint16(12, dt, true); h.setUint32(14, c, true); h.setUint32(18, data.length, true);
      h.setUint32(22, data.length, true); h.setUint16(26, n.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), n, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true); ch.setUint16(12, tm, true); ch.setUint16(14, dt, true); ch.setUint32(16, c, true);
      ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, n.length, true);
      ch.setUint32(42, off, true);
      central.push(new Uint8Array(ch.buffer), n);
      off += 30 + n.length + data.length;
    }
    const csize = central.reduce((a, b) => a + b.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, csize, true); e.setUint32(16, off, true);
    const all = [...parts, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
    let p = 0; for (const a of all) { out.set(a, p); p += a.length; } return out;
  }

  // ---- Estilos ----
  const NAVY = 'FF0B2D63', LIGHT = 'FFEEF2F8';
  const STYLES = { def: 0, head: 1, money: 2, pct: 3, date: 4, title: 5, bold: 6, moneyTot: 7, pctTot: 8, note: 9, month: 10, tot: 11, sub: 12, int: 13, moneyBig: 14 };
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="5"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00;[Red]\\-&quot;$&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="0.0%"/><numFmt numFmtId="166" formatCode="dd/mm/yyyy"/><numFmt numFmtId="167" formatCode="mmm yyyy"/><numFmt numFmtId="168" formatCode="#,##0"/></numFmts>
<fonts count="7"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="18"/><color rgb="${NAVY}"/><name val="Calibri"/><family val="2"/></font><font><i/><sz val="10"/><color rgb="FF6C6C74"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="12"/><color rgb="${NAVY}"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="14"/><name val="Calibri"/><family val="2"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="${NAVY}"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="${LIGHT}"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFD0D5DD"/></bottom><diagonal/></border><border><left/><right/><top style="thin"><color rgb="${NAVY}"/></top><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="15">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="164" fontId="1" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="165" fontId="1" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left"/></xf>
<xf numFmtId="0" fontId="1" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="168" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="164" fontId="6" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  const excelDate = iso => { const [y, m, d] = iso.split('-').map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000; };

  function workbook() {
    const sheets = [], strings = [], sIndex = new Map();
    const si = s => { s = String(s); if (!sIndex.has(s)) { sIndex.set(s, strings.length); strings.push(s); } return sIndex.get(s); };

    function sheet(name, opt = {}) {
      const sh = { name: String(name).slice(0, 31), rows: [], cols: opt.cols || [], freeze: opt.freeze || null, filter: null, merges: [], charts: [], landscape: !!opt.landscape };
      sh.row = cells => { sh.rows.push(cells || []); return sh.rows.length - 1; };
      sh.blank = () => sh.row([]);
      sh.autofilter = (c0, r0, c1, r1) => { sh.filter = `${ref(c0, r0)}:${ref(c1, r1)}`; sh.filterAbs = `${qs(sh.name)}!$${colName(c0)}$${r0 + 1}:$${colName(c1)}$${r1 + 1}`; };
      sh.merge = (c0, r0, c1, r1) => sh.merges.push(`${ref(c0, r0)}:${ref(c1, r1)}`);
      sh.range = (c, r0, r1) => `${qs(sh.name)}!$${colName(c)}$${r0 + 1}:$${colName(c)}$${r1 + 1}`;
      sheets.push(sh); return sh;
    }

    function cellXml(c, r, cell) {
      if (cell === null || cell === undefined || cell === '') return '';
      const o = typeof cell === 'object' ? cell : { v: cell };
      const s = STYLES[o.s] || 0, R = ref(c, r), sa = s ? ` s="${s}"` : '';
      if (o.f) {
        const v = o.v;
        if (typeof v === 'string') return `<c r="${R}"${sa} t="str"><f>${x(o.f)}</f><v>${x(v)}</v></c>`;
        return `<c r="${R}"${sa}><f>${x(o.f)}</f>${Number.isFinite(v) ? `<v>${v}</v>` : ''}</c>`;
      }
      if (o.date) return `<c r="${R}"${sa || ` s="${STYLES.date}"`}><v>${excelDate(o.date)}</v></c>`;
      if (typeof o.v === 'number') return Number.isFinite(o.v) ? `<c r="${R}"${sa}><v>${o.v}</v></c>` : '';
      if (typeof o.v === 'boolean') return `<c r="${R}"${sa} t="b"><v>${o.v ? 1 : 0}</v></c>`;
      return `<c r="${R}"${sa} t="s"><v>${si(o.v)}</v></c>`;
    }

    function sheetXml(sh, i) {
      const maxC = Math.max(1, ...sh.rows.map(r => r.length)), maxR = Math.max(1, sh.rows.length);
      let out = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`;
      out += `<sheetPr>${sh.landscape ? '<pageSetUpPr fitToPage="1"/>' : ''}</sheetPr><dimension ref="A1:${ref(maxC - 1, maxR - 1)}"/>`;
      out += `<sheetViews><sheetView workbookViewId="0" showGridLines="${sh.charts.length ? 0 : 1}"${i === 0 ? ' tabSelected="1"' : ''}>`;
      if (sh.freeze) { const [fc, fr] = sh.freeze; out += `<pane${fc ? ` xSplit="${fc}"` : ''}${fr ? ` ySplit="${fr}"` : ''} topLeftCell="${ref(fc, fr)}" activePane="${fc && fr ? 'bottomRight' : fr ? 'bottomLeft' : 'topRight'}" state="frozen"/>`; }
      out += `</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`;
      if (sh.cols.length) out += '<cols>' + sh.cols.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>';
      out += '<sheetData>';
      sh.rows.forEach((cells, r) => {
        const body = cells.map((cell, c) => cellXml(c, r, cell)).join('');
        const big = cells.some(c => c && typeof c === 'object' && (c.s === 'title'));
        out += `<row r="${r + 1}"${big ? ' ht="28" customHeight="1"' : ''}>${body}</row>`;
      });
      out += '</sheetData>';
      if (sh.filter) out += `<autoFilter ref="${sh.filter}"/>`;
      if (sh.merges.length) out += `<mergeCells count="${sh.merges.length}">${sh.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`;
      out += `<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>`;
      out += `<pageSetup paperSize="9" orientation="${sh.landscape ? 'landscape' : 'portrait'}"${sh.landscape ? ' fitToWidth="1" fitToHeight="0"' : ''}/>`;
      if (sh.charts.length) out += `<drawing r:id="rId1"/>`;
      return out + '</worksheet>';
    }

    // ---- Gráficos ----
    // chart: {type:'col'|'bar'|'line'|'pie'|'doughnut', title, from:[c,r], to:[c,r], cat:{ref, values}, series:[{name, ref, values, color}], pct?:bool}
    function chart(sh, ch) { sh.charts.push(ch); }

    const strCache = vals => `<c:strCache><c:ptCount val="${vals.length}"/>${vals.map((v, i) => `<c:pt idx="${i}"><c:v>${x(v)}</c:v></c:pt>`).join('')}</c:strCache>`;
    const numCache = (vals, fmt) => `<c:numCache><c:formatCode>${x(fmt)}</c:formatCode><c:ptCount val="${vals.length}"/>${vals.map((v, i) => Number.isFinite(v) ? `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>` : '').join('')}</c:numCache>`;
    const solid = hex => `<a:solidFill><a:srgbClr val="${hex.replace('#', '').toUpperCase()}"/></a:solidFill>`;
    const txPr = (sz = 900) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${sz}"><a:solidFill><a:srgbClr val="3C3C43"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="es-EC"/></a:p></c:txPr>`;
    function chartXml(ch) {
      const fmt = ch.pct ? '0.0%' : '"$"#,##0';
      const ser = (s, i) => {
        let o = `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${x(s.name)}</c:v></c:tx>`;
        if (ch.type === 'pie' || ch.type === 'doughnut') {
          o += `<c:spPr><a:ln w="12700">${solid('FFFFFF')}</a:ln></c:spPr>`;
          (s.pointColors || []).forEach((col, k) => { o += `<c:dPt><c:idx val="${k}"/><c:bubble3D val="0"/><c:spPr>${solid(col)}<a:ln w="12700">${solid('FFFFFF')}</a:ln></c:spPr></c:dPt>`; });
          o += `<c:dLbls><c:numFmt formatCode="0.0%" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${txPr(800)}<c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/><c:showLeaderLines val="1"/></c:dLbls>`;
        } else if (ch.type === 'line') {
          o += `<c:spPr><a:ln w="28575" cap="rnd">${solid(s.color || '#178A4C')}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr>${solid(s.color || '#178A4C')}</c:spPr></c:marker>`;
        } else {
          o += `<c:spPr>${solid(s.color || '#0B2D63')}</c:spPr><c:invertIfNegative val="0"/>`;
        }
        o += `<c:cat><c:strRef><c:f>${x(ch.cat.ref)}</c:f>${strCache(ch.cat.values)}</c:strRef></c:cat>`;
        o += `<c:val><c:numRef><c:f>${x(s.ref)}</c:f>${numCache(s.values, fmt)}</c:numRef></c:val>`;
        if (ch.type === 'line') o += `<c:smooth val="0"/>`;
        return o + '</c:ser>';
      };
      const axes = `<c:catAx><c:axId val="5001"/><c:scaling><c:orientation val="${ch.type === 'bar' ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${ch.type === 'bar' ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr><a:ln>${solid('D0D5DD')}</a:ln></c:spPr>${txPr()}<c:crossAx val="5002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>`
        + `<c:valAx><c:axId val="5002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${ch.type === 'bar' ? 'b' : 'l'}"/><c:majorGridlines><c:spPr><a:ln>${solid('E6E9EF')}</a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="${x(fmt)}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${txPr()}<c:crossAx val="5001"/><c:crosses val="${ch.type === 'bar' ? 'max' : 'autoZero'}"/><c:crossBetween val="between"/></c:valAx>`;
      let plot;
      if (ch.type === 'pie') plot = `<c:pieChart><c:varyColors val="1"/>${ch.series.map(ser).join('')}<c:firstSliceAng val="0"/></c:pieChart>`;
      else if (ch.type === 'doughnut') plot = `<c:doughnutChart><c:varyColors val="1"/>${ch.series.map(ser).join('')}<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>`;
      else if (ch.type === 'line') plot = `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${ch.series.map(ser).join('')}<c:marker val="1"/><c:axId val="5001"/><c:axId val="5002"/></c:lineChart>${axes}`;
      else plot = `<c:barChart><c:barDir val="${ch.type === 'bar' ? 'bar' : 'col'}"/><c:grouping val="clustered"/><c:varyColors val="0"/>${ch.series.map(ser).join('')}<c:gapWidth val="60"/><c:overlap val="-10"/><c:axId val="5001"/><c:axId val="5002"/></c:barChart>${axes}`;
      const legend = ch.series.length > 1 || ch.type === 'pie' || ch.type === 'doughnut'
        ? `<c:legend><c:legendPos val="${ch.type === 'pie' || ch.type === 'doughnut' ? 'r' : 'b'}"/><c:overlay val="0"/>${txPr()}</c:legend>` : '';
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="es-EC" sz="1200" b="1"><a:solidFill><a:srgbClr val="0B2D63"/></a:solidFill></a:rPr><a:t>${x(ch.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}</c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr>${solid('FFFFFF')}<a:ln>${solid('E3E3E8')}</a:ln></c:spPr></c:chartSpace>`;
    }
    function drawingXml(sh, firstId) {
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">`
        + sh.charts.map((ch, k) => `<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${ch.from[0]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${ch.from[1]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${ch.to[0]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${ch.to[1]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${firstId + k + 1}" name="Gráfico ${firstId + k + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${k + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`).join('')
        + '</xdr:wsDr>';
    }

    function build(meta = {}, order) {
      if (Array.isArray(order) && meta.only) { const keep = new Set(order); for (let i = sheets.length - 1; i >= 0; i--) if (!keep.has(sheets[i].name)) sheets.splice(i, 1); if (!sheets.length) throw new Error('Elige al menos un contenido para exportar.'); }
      if (Array.isArray(order)) sheets.sort((a, b) => { const ia = order.indexOf(a.name), ib = order.indexOf(b.name); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); });
      const files = [];
      // Las cadenas se registran al generar las hojas, así que las hojas van primero.
      const sheetFiles = sheets.map((sh, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sh, i)]);
      let chartN = 0, drawN = 0; const over = [];
      sheets.forEach((sh, i) => {
        if (!sh.charts.length) return;
        drawN++;
        const dId = drawN, first = chartN;
        files.push([`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${dId}.xml"/></Relationships>`]);
        files.push([`xl/drawings/drawing${dId}.xml`, drawingXml(sh, first)]);
        files.push([`xl/drawings/_rels/drawing${dId}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sh.charts.map((c, k) => `<Relationship Id="rId${k + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${first + k + 1}.xml"/>`).join('')}</Relationships>`]);
        over.push(`<Override PartName="/xl/drawings/drawing${dId}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
        sh.charts.forEach(ch => { chartN++; files.push([`xl/charts/chart${chartN}.xml`, chartXml(ch)]); over.push(`<Override PartName="/xl/charts/chart${chartN}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`); });
      });
      const defNames = sheets.map((sh, i) => sh.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${x(sh.filterAbs)}</definedName>` : '').join('');
      files.unshift(
        ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}${over.join('')}</Types>`],
        ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`],
        ['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(meta.title || 'Mis Finanzas')}</dc:title><dc:creator>Mis Finanzas</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`],
        ['docProps/app.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Mis Finanzas</Application></Properties>`],
        ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${defNames ? `<definedNames>${defNames}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
        ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId${sheets.length + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
        ['xl/styles.xml', stylesXml],
        ...sheetFiles,
        ['xl/sharedStrings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${strings.length}" uniqueCount="${strings.length}">${strings.map(s => `<si><t xml:space="preserve">${x(s)}</t></si>`).join('')}</sst>`]
      );
      return zip(files);
    }
    return { sheet, chart, build, ref, colName };
  }

  root.MFXLSX = { workbook, colName, ref, excelDate, crc32 };
})(typeof globalThis !== 'undefined' ? globalThis : self);
