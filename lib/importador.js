/* Mis Finanzas 3.3 · Importación de estados de cuenta de tarjetas de crédito.
   Proceso: 1) subir archivo · 2) leer y extraer · 3) vista previa · 4) corregir · 5) detectar duplicados ·
   6) confirmar · 7) actualizar saldos y movimientos. Nada se modifica hasta que el usuario confirma.
   Todo se procesa en el dispositivo: PDF con pdf.js, imágenes y PDF escaneados con OCR (tesseract.js, español),
   Excel (.xlsx) y CSV con lectores propios. Si un dato no aparece en el documento se indica como «No detectado»:
   la app nunca lo inventa. */
(function (root) {
  'use strict';
  const BASE = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^/]*$/, '') : './lib/';

  /* ====================== ANALIZADOR (funciones puras, se prueban sin navegador) ====================== */
  const P = {};
  P.norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  const MON = { ENE: 1, JAN: 1, FEB: 2, MAR: 3, ABR: 4, APR: 4, MAY: 5, JUN: 6, JUL: 7, AGO: 8, AUG: 8, SEP: 9, SET: 9, OCT: 10, NOV: 11, DIC: 12, DEC: 12 };
  const pad = n => String(n).padStart(2, '0');
  const okDate = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate() && y >= 2000 && y <= 2100;
  /** Convierte un texto de valor en centavos con signo. Acepta 1.234,56 · 1,234.56 · -45,30 · 45,30- · (45,30) · 45,30 CR */
  P.amount = tok => {
    let s = String(tok).toUpperCase().trim(); let neg = false;
    if (/CR$/.test(s)) { neg = true; s = s.replace(/\s*CR$/, ''); }
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (/-$/.test(s)) { neg = true; s = s.slice(0, -1); }
    s = s.replace(/[$\sUSD]/g, ''); if (s.startsWith('-')) { neg = !neg; s = s.slice(1); }
    const m = s.match(/^(\d{1,3}(?:[.,]\d{3})*|\d+)[.,](\d{2})$/); if (!m) return null;
    const v = parseInt(m[1].replace(/[.,]/g, ''), 10) * 100 + parseInt(m[2], 10);
    return neg ? -v : v;
  };
  const AMT_RE = /(^|\s)(\(?-?\s?\$?\s?(?:\d{1,3}(?:[.,]\d{3})+|\d+)[.,]\d{2}\)?-?(?:\s?CR)?)(?=\s|$)/gi;
  /** Valores monetarios de una línea, en orden. */
  P.amounts = line => { const out = []; let m; AMT_RE.lastIndex = 0; while ((m = AMT_RE.exec(line))) { const v = P.amount(m[2]); if (v != null) out.push({ v, raw: m[2], i: m.index + m[1].length }); } return out; };
  const DATE_RES = [
    { re: /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/, f: m => [+m[1], +m[2], +m[3]] },
    { re: /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/, f: m => [+m[3], +m[2], +m[1]] },
    { re: /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})\b/, f: m => [2000 + +m[3], +m[2], +m[1]] },
    { re: /\b(\d{1,2})[-/ .]?(ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEPT?|SET|OCT|NOV|DIC|JAN|APR|AUG|DEC)[A-Z]*[-/ .,]*(\d{4}|\d{2})?\b/, f: m => [m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null, MON[m[2].slice(0, 3)], +m[1]] },
    { re: /\b(\d{1,2})[/-](\d{1,2})\b(?![/-]\d)/, f: m => [null, +m[2], +m[1]] }
  ];
  /** Primera fecha de una línea. `ref` (AAAA-MM-DD) completa el año cuando falta. */
  P.date = (line, ref) => {
    const L = P.norm(line);
    for (const D of DATE_RES) { const m = L.match(D.re); if (!m) continue; let [y, mo, d] = D.f(m);
      if (y == null) { const r = ref || new Date().toISOString().slice(0, 10); y = +r.slice(0, 4); if (`${y}-${pad(mo)}-${pad(d)}` > addDays(r, 5)) y--; }
      if (okDate(y, mo, d)) return { date: `${y}-${pad(mo)}-${pad(d)}`, raw: m[0], i: m.index };
    }
    return null;
  };
  function addDays(s, n) { const d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  /* Datos del resumen: se buscan por su etiqueta, en la misma línea o en la siguiente. */
  const SUM = [
    ['prevBalance', 'amt', /SALDO ANTERIOR|SALDO DEL (?:MES|PERIODO) ANTERIOR|SALDO INICIAL/],
    ['minimum', 'amt', /PAGO MINIMO|MINIMO A PAGAR|VALOR MINIMO|PAGO MIN\b/],
    ['balance', 'amt', /SALDO ACTUAL|NUEVO SALDO|SALDO TOTAL|TOTAL A PAGAR|SALDO A PAGAR|DEUDA TOTAL|SALDO AL CORTE|PAGO TOTAL|SALDO A LA FECHA/],
    ['dueDate', 'date', /FECHA MAXIMA DE PAGO|FECHA LIMITE DE PAGO|FECHA MAXIMA|PAGAR HASTA|FECHA DE PAGO|FECHA DE VENCIMIENTO|VENCE EL/],
    ['cutDate', 'date', /FECHA DE CORTE|FECHA CORTE|CORTE AL|FECHA DE ESTADO|FECHA DE EMISION|ESTADO DE CUENTA AL/],
    ['limit', 'amt', /CUPO TOTAL|CUPO AUTORIZADO|CUPO APROBADO|LIMITE DE CREDITO|CUPO DE CREDITO|LINEA DE CREDITO/],
    ['used', 'amt', /CUPO UTILIZADO|CUPO USADO|MONTO UTILIZADO/],
    ['available', 'amt', /CUPO DISPONIBLE|SALDO DISPONIBLE|DISPONIBLE PARA COMPRAS|CREDITO DISPONIBLE/]
  ];
  P.SUM_LABELS = { prevBalance: 'Saldo anterior', balance: 'Saldo actual / total a pagar', minimum: 'Pago mínimo', dueDate: 'Fecha máxima de pago', cutDate: 'Fecha de corte', limit: 'Cupo total', used: 'Cupo utilizado', available: 'Cupo disponible' };
  const SUM_ANY = /SALDO ANTERIOR|SALDO ACTUAL|NUEVO SALDO|SALDO TOTAL|TOTAL A PAGAR|SALDO A PAGAR|DEUDA TOTAL|SALDO AL CORTE|PAGO MINIMO|MINIMO A PAGAR|VALOR MINIMO|FECHA MAXIMA|FECHA LIMITE|PAGAR HASTA|FECHA DE PAGO|FECHA DE CORTE|FECHA CORTE|CORTE AL|CUPO|LIMITE DE CREDITO|DISPONIBLE|TOTAL CONSUMOS|TOTAL PAGOS|TOTAL CARGOS|SUBTOTAL|TOTAL DEL PERIODO|FECHA DE VENCIMIENTO|FECHA DE EMISION|ESTADO DE CUENTA AL|SALDO INICIAL|PAGO TOTAL/;
  P.summary = lines => {
    const out = {};
    for (const [k, type, re] of SUM) {
      for (let i = 0; i < lines.length && out[k] == null; i++) {
        const L = P.norm(lines[i]); const m = L.match(re); if (!m) continue;
        const after = L.slice(m.index + m[0].length);
        const take = s => { if (type === 'amt') { const a = P.amounts(s); return a.length ? Math.abs(a[0].v) : null; } const d = P.date(s); return d ? d.date : null; };
        let v = take(after); if (v == null && i + 1 < lines.length && !SUM_ANY.test(P.norm(lines[i + 1]))) v = take(P.norm(lines[i + 1]));
        if (v != null) out[k] = v;
      }
    }
    return out;
  };
  const KW = [
    ['devolucion', /DEVOLUCION|REVERSO|REVERSION|NOTA DE CREDITO|ANULACION|REEMBOLSO|CONTRACARGO/],
    ['interes', /INTERES|INTERESES|MORA\b|FINANCIAMIENTO/],
    ['impuesto', /\bIVA\b|IMPUESTO|\bISD\b|SOLCA|RETENCION|TRIBUTO|\bICE\b/],
    ['comision', /COMISION|MEMBRESIA|CUOTA ANUAL|CARGO POR|CARGO ADMIN|MANEJO DE CUENTA|SEGURO|DESGRAVAMEN|EMISION DE ESTADO|RENOVACION/],
    ['pago', /\b(SU PAGO|PAGO RECIBIDO|PAGO TARJETA|PAGO EN LINEA|PAGO DEBITO|PAGOS?|ABONOS?|GRACIAS POR SU PAGO)\b/],
    ['avance', /AVANCE|RETIRO EN EFECTIVO|CASH ADVANCE|DISPOSICION DE EFECTIVO/],
    ['diferido', /DIFERID|CUOTA \d+ DE \d+|\bCUOTA\b|PLAZO|MESES SIN|\b\d{1,2}\/\d{1,2}\s*(?:CUOTAS?)?$/]
  ];
  P.classify = (desc, v) => {
    const D = P.norm(desc);
    for (const [k, re] of KW) if (re.test(D)) { if (k === 'pago' && /PAGO MINIMO/.test(D)) continue; return k; }
    return v < 0 ? 'devolucion' : 'consumo';
  };
  /** Cuota «n/m» o «cuota n de m». */
  P.cuota = line => { const L = P.norm(line); let m = L.match(/CUOTA\s*(\d{1,3})\s*(?:DE|\/)\s*(\d{1,3})/) || L.match(/(?:^|\s)(\d{1,2})\s*\/\s*(\d{1,2})(?:\s|$)/); if (!m) return null; const n = +m[1], t = +m[2]; return n >= 1 && t >= 2 && n <= t && t <= 72 ? { n, m: t, raw: m[0].trim(), i: m.index } : null; };
  /** Movimientos de un texto línea por línea: fecha + descripción + valor. */
  P.parseLines = (lines, ref) => {
    const rows = [];
    for (const raw of lines) {
      const line = String(raw).replace(/\s+/g, ' ').trim(); if (line.length < 6) continue;
      const N = P.norm(line); if (SUM_ANY.test(N) && !/\b(SU PAGO|PAGO RECIBIDO)\b/.test(N)) continue;
      const d = P.date(line, ref); if (!d) continue;
      let rest = (N.slice(0, d.i) + ' ' + N.slice(d.i + d.raw.length)).trim();
      const d2 = P.date(rest, ref); if (d2 && d2.i < 12) rest = (rest.slice(0, d2.i) + ' ' + rest.slice(d2.i + d2.raw.length)).trim(); // fecha de proceso
      const am = P.amounts(rest); if (!am.length) continue;
      const cu = P.cuota(rest);
      let pick = am[am.length - 1];
      if (cu) { const after = am.find(a => a.i > cu.i); if (after) pick = after; }
      let desc = rest; for (const a of am) desc = desc.replace(a.raw, ' '); if (cu) desc = desc.replace(cu.raw, ' ');
      desc = desc.replace(/\$/g, ' ').replace(/\b\d{6,}\b/g, ' ').replace(/\s+/g, ' ').replace(/^[-–·|:]+|[-–·|:]+$/g, '').trim();
      if (!desc) desc = 'Movimiento sin descripción';
      let kind = P.classify(desc + (cu ? ' ' + cu.raw : ''), pick.v); if (cu && kind === 'consumo') kind = 'diferido';
      rows.push({ date: d.date, desc: titleCase(desc), amount: Math.abs(pick.v), neg: pick.v < 0, kind, cuota: cu ? { n: cu.n, m: cu.m } : null, src: line });
    }
    return rows;
  };
  function titleCase(s) { return s.toLowerCase().replace(/(^|[\s.(/-])([a-zñ])/g, (m, a, b) => a + b.toUpperCase()); }
  P.titleCase = titleCase;
  /** Tablas (Excel / CSV): si hay encabezados reconocibles se usan las columnas; si no, se analiza como texto. */
  P.parseTable = (rows, ref) => {
    const H = rows.findIndex(r => { const n = r.map(P.norm); return n.some(c => /^FECHA/.test(c)) && n.some(c => /DESCRIPCION|DETALLE|CONCEPTO|ESTABLECIMIENTO|COMERCIO|REFERENCIA/.test(c)) && n.some(c => /VALOR|MONTO|IMPORTE|CARGO|DEBITO|CREDITO|ABONO|TOTAL/.test(c)); });
    if (H < 0) return { rows: P.parseLines(rows.map(r => r.join('  ')), ref), summary: P.summary(rows.map(r => r.join('  '))), tabular: false };
    const hd = rows[H].map(P.norm), col = re => hd.findIndex(c => re.test(c));
    const cD = col(/^FECHA/), cT = col(/DESCRIPCION|DETALLE|CONCEPTO|ESTABLECIMIENTO|COMERCIO/) >= 0 ? col(/DESCRIPCION|DETALLE|CONCEPTO|ESTABLECIMIENTO|COMERCIO/) : col(/REFERENCIA/);
    const cDeb = col(/DEBITO|CARGO/), cCre = col(/CREDITO|ABONO|PAGO/), cV = col(/VALOR|MONTO|IMPORTE|TOTAL/), cK = col(/TIPO/), cQ = col(/CUOTA|PLAZO/);
    const out = [];
    for (const r of rows.slice(H + 1)) {
      const ds = r[cD]; if (ds == null || ds === '') continue;
      const d = typeof ds === 'number' ? { date: serialDate(ds) } : P.date(String(ds), ref); if (!d || !d.date) continue;
      const num = x => x == null || x === '' ? null : typeof x === 'number' ? Math.round(x * 100) : (P.amount(String(x)) ?? (/^-?\d+$/.test(String(x).trim()) ? parseInt(x, 10) * 100 : null));
      let v = null; if (cV >= 0 && cV !== cDeb && cV !== cCre) v = num(r[cV]);
      if (v == null && cDeb >= 0 && num(r[cDeb])) v = Math.abs(num(r[cDeb]));
      if (v == null && cCre >= 0 && num(r[cCre])) v = -Math.abs(num(r[cCre]));
      if (v == null || v === 0) continue;
      const desc = String(r[cT] ?? '').trim() || 'Movimiento sin descripción';
      const cu = P.cuota(String(cQ >= 0 ? r[cQ] : '') + ' ' + desc);
      let kind = P.classify(desc + ' ' + (cK >= 0 ? r[cK] || '' : ''), v); if (cu && kind === 'consumo') kind = 'diferido';
      out.push({ date: d.date, desc: titleCase(P.norm(desc)), amount: Math.abs(v), neg: v < 0, kind, cuota: cu ? { n: cu.n, m: cu.m } : null, src: r.join(' | ') });
    }
    const flat = rows.map(r => r.map(c => typeof c === 'number' ? (Number.isInteger(c) && c > 30000 && c < 60000 ? serialDate(c) : c.toFixed(2)) : c).join('  '));
    return { rows: out, summary: P.summary(flat), tabular: true };
  };
  function serialDate(n) { const d = new Date(Math.round((n - 25569) * 86400000)); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  P.serialDate = serialDate;
  /** Análisis completo de un texto. */
  P.parseText = text => {
    const lines = String(text || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    const summary = P.summary(lines);
    const ref = summary.cutDate || summary.dueDate || null;
    return { rows: P.parseLines(lines, ref), summary, lines: lines.length };
  };
  P.csv = text => {
    const first = String(text).split(/\r?\n/)[0] || ''; const dl = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) { const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === dl) { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c; }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim()));
  };
  /* Categoría probable por el nombre del establecimiento (solo una sugerencia: se puede cambiar en la vista previa). */
  const GUESS = [
    [/SUPERMAXI|MEGAMAXI|GRAN AKI|\bAKI\b|\bTIA\b|CORAL|SANTA MARIA|COMISARIATO|SUPERMERCADO|MINIMARKET|HIPERMARKET|PANADERIA/, 'Alimentación', 'Supermercado'],
    [/UBER ?EATS|RAPPI|PEDIDOS ?YA|DIDI FOOD|DELIVERY/, 'Alimentación', 'Delivery'],
    [/RESTAURANT|KFC|MCDONALD|BURGER|PIZZA|SUSHI|CAFE|COFFEE|STARBUCKS|SWEET|POLLO|ASADERO|PARRILLA|JUAN VALDEZ|EL ESPANOL/, 'Alimentación', 'Restaurantes'],
    [/PRIMAX|PETROECUADOR|GASOLINERA|SHELL|MOBIL|TERPEL|PDV|COMBUSTIBLE/, 'Transporte', 'Combustible'],
    [/\bUBER\b|CABIFY|TAXI|\bDIDI\b|INDRIVE/, 'Transporte', 'Taxi'],
    [/PARQUEADERO|PARKING|ESTACIONAMIENTO/, 'Transporte', 'Estacionamiento'],
    [/PEAJE/, 'Transporte', 'Peajes'],
    [/FYBECA|SANA SANA|CRUZ AZUL|FARMACIA|PHARMACY|MEDICITY|ECONOMICAS/, 'Salud', 'Medicamentos'],
    [/CLINICA|HOSPITAL|LABORATORIO|MEDIC|DENTAL|ODONTO/, 'Salud', 'Consultas'],
    [/NETFLIX|SPOTIFY|DISNEY|HBO|\bMAX\b|PRIME VIDEO|AMAZON PRIME|YOUTUBE|APPLE\.COM|ICLOUD|GOOGLE ?\*|PARAMOUNT|STAR\+/, 'Entretenimiento', 'Suscripciones'],
    [/SUPERCINES|CINEMARK|MULTICINES|CINE\b/, 'Entretenimiento', 'Cine'],
    [/\bCNT\b|CLARO|MOVISTAR|TUENTI|NETLIFE|PUNTONET|XTRIM|CELERITY/, 'Servicios básicos', 'Telefonía'],
    [/EMPRESA ELECTRICA|\bEEQ\b|CNEL|ELECTRIC/, 'Servicios básicos', 'Electricidad'],
    [/EPMAPS|AGUA POTABLE|INTERAGUA|ETAPA/, 'Servicios básicos', 'Agua'],
    [/ETAFASHION|DE PRATI|ZARA|BERSHKA|PULL ?& ?BEAR|H ?& ?M|NIKE|ADIDAS|MARATHON|TOTTO|RM\b|PAYLESS|BATA/, 'Vestimenta', 'Ropa'],
    [/KYWI|SUKASA|PYCCA|COMANDATO|ARTEFACTA|JAPON|CREDIMAX|MARCIMEX|LA GANGA|IKEA|FERRETERIA|DISENSA/, 'Hogar', 'Electrodomésticos'],
    [/LATAM|AVIANCA|COPA AIR|AEROREGIONAL|EQUAIR|HOTEL|BOOKING|AIRBNB|EXPEDIA|DESPEGAR/, 'Viajes', 'Pasajes'],
    [/COLEGIO|UNIVERSIDAD|ESCUELA|LIBRERIA|MR BOOKS|UDEMY|COURSERA/, 'Educación', 'Cursos'],
    [/VETERINAR|PET ?SHOP|MASCOTA/, 'Mascotas', 'Veterinaria'],
    [/PELUQUERIA|BARBERIA|SPA\b|SALON/, 'Cuidado personal', 'Peluquería'],
    [/SRI\b|MUNICIPIO|ANT\b|MATRICULA/, 'Impuestos', 'Tasas']
  ];
  P.guess = desc => { const D = P.norm(desc); for (const [re, c, s] of GUESS) if (re.test(D)) return { cat: c, sub: s }; return null; };
  const words = s => new Set(P.norm(s).split(/[^A-Z0-9]+/).filter(w => w.length >= 4 && !/^\d+$/.test(w)));
  P.similar = (a, b) => { const A = words(a), B = words(b); for (const w of A) if (B.has(w)) return true; return false; };
  /** Marca posibles duplicados frente a los movimientos ya registrados de la tarjeta. */
  P.dups = (rows, movs, cardId) => {
    const days = (a, b) => Math.abs((Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8)) - Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8))) / 86400000);
    const used = new Set();
    for (const r of rows) {
      r.dup = null;
      const isPay = r.kind === 'pago', isAdv = r.kind === 'avance';
      const cand = movs.filter(m => !used.has(m.id) && (isPay ? m.type === 'transferencia' && m.toAccountId === cardId : isAdv ? m.type === 'transferencia' && m.accountId === cardId : m.accountId === cardId && m.type === 'gasto'));
      let hit = cand.find(m => Math.abs(m.amount) === r.amount && days(m.date, r.date) <= 3 && (m.date === r.date || P.similar(m.desc, r.desc) || isPay));
      if (!hit && r.kind === 'diferido') hit = cand.find(m => m.card && String(m.card.kind).startsWith('diferido') && P.similar(m.desc, r.desc));
      if (hit) { used.add(hit.id); r.dup = { id: hit.id, date: hit.date, desc: hit.desc, amount: hit.amount, deferred: !!(hit.card && String(hit.card.kind).startsWith('diferido') && Math.abs(hit.amount) !== r.amount) }; }
    }
    return rows;
  };
  root.MFIMP_PARSER = P;
  if (typeof module !== 'undefined' && module.exports) { module.exports = P; return; }

  /* ====================== LECTORES DE ARCHIVOS ====================== */
  async function sha(buf) { try { const h = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch (e) { return String(buf.byteLength); } }
  let pdfLib = null;
  async function pdfjs() { if (!pdfLib) { pdfLib = await import(BASE + 'vendor/pdfjs/pdf.min.mjs'); pdfLib.GlobalWorkerOptions.workerSrc = BASE + 'vendor/pdfjs/pdf.worker.min.mjs'; } return pdfLib; }
  /** Texto de un PDF, reconstruyendo las líneas por su posición. Si no tiene texto (escaneado), lo pasa por OCR. */
  async function readPdf(buf, progress, askPass) {
    const lib = await pdfjs();
    const task = lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false });
    task.onPassword = (update, reason) => { askPass(reason === 2).then(p => p == null ? task.destroy() : update(p)); };
    const doc = await task.promise; const lines = [];
    for (let p = 1; p <= doc.numPages; p++) {
      progress(`Leyendo página ${p} de ${doc.numPages}…`);
      const page = await doc.getPage(p); const tc = await page.getTextContent(); const rows = [];
      for (const it of tc.items) { if (!it.str || !it.str.trim()) continue; const y = it.transform[5], x = it.transform[4]; let r = rows.find(q => Math.abs(q.y - y) < 3); if (!r) rows.push(r = { y, items: [] }); r.items.push({ x, w: it.width || 0, s: it.str }); }
      rows.sort((a, b) => b.y - a.y).forEach(r => { r.items.sort((a, b) => a.x - b.x); let t = '', end = null; for (const it of r.items) { t += (end != null && it.x - end > 2 ? '  ' : end != null ? ' ' : '') + it.s; end = it.x + it.w; } lines.push(t); });
    }
    if (lines.join('').replace(/\s/g, '').length > 40) return { text: lines.join('\n'), method: 'PDF con texto' };
    // PDF escaneado: se renderiza cada página y se reconoce con OCR
    const canv = [];
    for (let p = 1; p <= Math.min(doc.numPages, 6); p++) { progress(`Preparando página escaneada ${p}…`); const page = await doc.getPage(p); const vp = page.getViewport({ scale: 2 }); const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; canv.push(c); }
    return { text: await ocr(canv, progress), method: 'PDF escaneado (OCR)' };
  }
  let tess = null;
  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar el lector de imágenes. Conéctate una vez a internet para descargarlo.')); document.head.appendChild(s); }); }
  async function ocr(images, progress) {
    if (!window.Tesseract) await loadScript(BASE + 'vendor/ocr/tesseract.min.js');
    if (!tess) { progress('Preparando el reconocimiento de texto (la primera vez tarda un poco)…');
      tess = await Tesseract.createWorker('spa', 1, { workerPath: BASE + 'vendor/ocr/worker.min.js', corePath: BASE + 'vendor/ocr/', langPath: BASE + 'vendor/ocr', gzip: true, workerBlobURL: false, logger: m => { if (m.status === 'recognizing text') progress(`Reconociendo texto… ${Math.round(m.progress * 100)}%`); } }); }
    let out = []; for (const im of images) { const r = await tess.recognize(im); out.push(r.data.text); }
    return out.join('\n');
  }
  async function unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf); let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('El archivo Excel está dañado.');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const files = {};
    for (let i = 0; i < n; i++) { const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + el + cl;
      files[name] = async () => { const ln = dv.getUint16(off + 26, true), le = dv.getUint16(off + 28, true), data = u8.subarray(off + 30 + ln + le, off + 30 + ln + le + csize);
        if (method === 0) return new TextDecoder().decode(data);
        const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return await new Response(ds).text(); }; }
    return files;
  }
  async function readXlsx(buf) {
    const f = await unzip(buf); const X = s => new DOMParser().parseFromString(s, 'application/xml');
    const ss = f['xl/sharedStrings.xml'] ? [...X(await f['xl/sharedStrings.xml']()).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
    const name = Object.keys(f).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)))[0];
    if (!name) throw new Error('El Excel no tiene hojas legibles.');
    const doc = X(await f[name]()); const rows = [];
    for (const r of doc.getElementsByTagName('row')) { const out = []; for (const c of r.getElementsByTagName('c')) { const ref = c.getAttribute('r') || ''; const col = ref.replace(/\d/g, '').split('').reduce((t, ch) => t * 26 + ch.charCodeAt(0) - 64, 0) - 1; const t = c.getAttribute('t'); const v = c.getElementsByTagName('v')[0];
      let val = t === 's' ? ss[+v.textContent] : t === 'inlineStr' ? [...c.getElementsByTagName('t')].map(x => x.textContent).join('') : t === 'str' || t === 'b' ? (v ? v.textContent : '') : v ? Number(v.textContent) : '';
      out[col >= 0 ? col : out.length] = val; } rows.push([...out].map(x => x == null ? '' : x)); }
    return rows;
  }
  /** Lee cualquier archivo admitido y devuelve {rows, summary, method}. */
  async function readFile(file, progress, askPass) {
    const buf = await file.arrayBuffer(), name = (file.name || '').toLowerCase(), type = file.type || '';
    const hash = await sha(buf);
    if (/\.pdf$/.test(name) || type === 'application/pdf') { const r = await readPdf(buf, progress, askPass); return { ...P.parseText(r.text), method: r.method, hash, text: r.text }; }
    if (/^image\//.test(type) || /\.(png|jpe?g|webp|heic|heif|bmp|gif)$/.test(name)) { const url = URL.createObjectURL(file); try { const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('No se pudo abrir la imagen. Si es HEIC, compártela como JPG.')); i.src = url; });
      const k = Math.min(1, 2400 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k * (img.width < 1200 ? 2 : 1)); c.height = Math.round(img.height * k * (img.width < 1200 ? 2 : 1)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const text = await ocr([c], progress); return { ...P.parseText(text), method: 'Imagen (OCR)', hash, text }; } finally { URL.revokeObjectURL(url); } }
    if (/\.xlsx$/.test(name) || /spreadsheetml/.test(type)) { progress('Leyendo Excel…'); const rows = await readXlsx(buf); return { ...P.parseTable(rows), method: 'Excel', hash, text: rows.map(r => r.join(' | ')).join('\n') }; }
    if (/\.xls$/.test(name)) throw new Error('Los archivos .xls antiguos no se pueden leer. Ábrelo y guárdalo como .xlsx o .csv.');
    if (/\.(csv|txt|tsv)$/.test(name) || /^text\//.test(type)) { let text = new TextDecoder('utf-8').decode(buf); if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf); const rows = P.csv(text.replace(/^﻿/, '')); return { ...P.parseTable(rows), method: 'CSV', hash, text }; }
    throw new Error('Formato no admitido. Usa PDF, imagen (JPG o PNG), Excel (.xlsx) o CSV.');
  }

  /* ====================== INTERFAZ ====================== */
  let A = null, M = null, C = null;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const E = s => A.esc(s), $m = c => A.money(c);
  const KIND_L = { consumo: 'Consumo', diferido: 'Cuota de diferido', interes: 'Interés', impuesto: 'Impuesto', comision: 'Comisión o cargo', pago: 'Pago', devolucion: 'Devolución', avance: 'Avance de efectivo', ignorar: 'No importar' };
  const X = { parser: P, readFile };
  root.MFIMP = X;
  const init = () => { A = window.MFAPP; M = window.MFMOD; C = window.MFCORE; };
  const cards = () => A.S.cfg.accounts.filter(a => C.isCard(a) && (a.card || {}).status !== 'cancelada');
  function catFor(r) {
    const S = A.S, byName = n => S.cfg.cats.find(c => c.kind === 'gasto' && P.norm(c.name) === P.norm(n));
    if (r.kind === 'interes') return { id: M.finCat('Intereses').id, sub: 'Intereses' };
    if (r.kind === 'comision') return { id: M.finCat('Comisiones').id, sub: 'Comisiones' };
    if (r.kind === 'impuesto') return { id: M.ensureCat('gasto', ['Impuestos'], 'Impuestos en tarjeta').id, sub: 'Impuestos en tarjeta' };
    const g = P.guess(r.desc), c = g && byName(g.cat); if (c) return { id: c.id, sub: c.subs.includes(g.sub) ? g.sub : '' };
    const o = byName('Otros') || S.cfg.cats.find(c => c.kind === 'gasto'); return { id: o.id, sub: '' };
  }
  /** Paso 1: elegir tarjeta y archivo. */
  X.open = card => {
    init(); const L = cards(); if (!L.length) return A.toast('Primero agrega una tarjeta de crédito.');
    card = card && L.find(a => a.id === card.id) ? card : L[0];
    const s = A.sheet('Cargar estado de cuenta', `<p class="note" style="margin-top:0">Sube el estado de cuenta de tu tarjeta. Se lee en este dispositivo (no se envía a internet) y verás una vista previa antes de guardar cualquier cambio.</p>
      <div class="fg"><label class="fr"><span>Tarjeta</span><select class="in" id="imC">${L.map(a => `<option value="${E(a.id)}"${a.id === card.id ? ' selected' : ''}>${E(a.name)}</option>`).join('')}</select></label></div>
      <label class="btn pri" style="display:flex;align-items:center;justify-content:center;width:100%;min-height:52px">Elegir archivo (PDF, imagen, Excel o CSV)<input type="file" id="imF" accept=".pdf,application/pdf,image/*,.xlsx,.csv,.txt,text/csv" hidden></label>
      <p class="note" id="imP" role="status" aria-live="polite"></p><p class="neg" id="imE"></p>
      <p class="note">Formatos: PDF del banco (también protegido con contraseña o escaneado), foto o captura del estado, Excel (.xlsx) o CSV. La lectura de imágenes descarga una vez el motor de reconocimiento de texto y después funciona sin conexión.</p>
      <p class="note">¿No tienes el estado de cuenta? Puedes seguir registrando cada consumo a mano con «Registrar consumo».</p>`);
    $('#imF').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const cid = $('#imC').value; $('#imE').textContent = ''; $('#imF').disabled = true;
      const prog = t => { const el = $('#imP'); if (el) el.textContent = t; };
      try { prog('Leyendo ' + f.name + '…'); const res = await readFile(f, prog, again => askPass(again)); s.close(); X.preview(A.S.cfg.accounts.find(a => a.id === cid), res, f.name); }
      catch (err) { $('#imF').disabled = false; prog(''); $('#imE').textContent = (err && err.name === 'PasswordException') ? 'No se abrió el PDF: falta la contraseña o es incorrecta.' : 'No se pudo leer el archivo: ' + (err.message || err); } };
  };
  function askPass(again) { return new Promise(res => { let done = false; const h = document.createElement('div'); h.className = 'sheetBg on'; h.style.zIndex = 70;
    h.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Contraseña del PDF"><form id="ipw" style="padding:14px 0"><h2 style="font-size:18px;margin:0 0 6px">PDF protegido</h2><p class="note" style="margin-top:0">${again ? '<b class="neg">Contraseña incorrecta.</b> ' : ''}Muchos bancos protegen el estado de cuenta con tu número de cédula u otra clave. No se guarda.</p><input class="in" id="ipwI" type="password" autocomplete="off"><div class="btns" style="margin-top:10px"><button class="btn pri">Abrir</button><button type="button" class="btn" id="ipwX">Cancelar</button></div></form></div>`;
    document.body.appendChild(h); const end = v => { if (done) return; done = true; h.remove(); res(v); };
    h.querySelector('#ipw').onsubmit = e => { e.preventDefault(); end(h.querySelector('#ipwI').value); }; h.querySelector('#ipwX').onclick = () => end(null); setTimeout(() => h.querySelector('#ipwI').focus(), 80); }); }
  /** Confirmación encima de la vista previa (si se cancela, la vista previa sigue intacta). */
  function askOk(msg, fn) { const h = document.createElement('div'); h.className = 'sheetBg on'; h.style.zIndex = 70;
    h.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Confirmar importación"><div style="padding:14px 0"><h2 style="font-size:18px;margin:0 0 6px">Confirmar importación</h2><p style="font-size:16px">${E(msg)}</p><div class="btns"><button class="btn pri" id="iokY">Confirmar</button><button class="btn" id="iokN">Volver a la vista previa</button></div></div></div>`;
    document.body.appendChild(h); h.querySelector('#iokN').onclick = () => h.remove(); h.querySelector('#iokY').onclick = () => { h.remove(); fn(); }; }
  /** Pasos 3 a 6: vista previa, corrección, duplicados y confirmación. */
  X.preview = (card, res, fname) => {
    init(); const S = A.S, t = A.todayS();
    const rows = res.rows.map((r, i) => ({ ...r, i, include: true }));
    P.dups(rows, S.movs, card.id);
    rows.forEach(r => { if (r.dup) r.include = false; const c = catFor(r); r.catId = c.id; r.sub = c.sub; });
    const sm = { ...res.summary }; const prevImp = ((card.card || {}).imports || []).find(x => x.hash === res.hash);
    const fin = S.cfg.accounts.filter(C.isFin), payAcc = (card.card || {}).payAccountId || (fin.find(C.isLiquid) || {}).id;
    const gcats = S.cfg.cats.filter(c => c.kind === 'gasto');
    const sumField = k => { const v = sm[k], isD = k === 'dueDate' || k === 'cutDate';
      return `<label class="fr"><span>${P.SUM_LABELS[k]}</span><input class="in" data-sm="${k}" ${isD ? 'type="date"' : 'inputmode="decimal"'} value="${v == null ? '' : E(isD ? v : A.centsToInput(v))}" placeholder="—">${v == null ? '<span class="tagnd">No detectado</span>' : ''}</label>`; };
    const s = A.sheet('Vista previa del estado de cuenta', `<div class="card"><p style="margin:0"><b>${E(fname)}</b> · ${E(res.method)} · tarjeta <b>${E(card.name)}</b></p>
      ${prevImp ? `<p class="note neg">Este mismo archivo ya se importó el ${E(prevImp.date)} (${prevImp.count} movimientos). Revisa los duplicados.</p>` : ''}
      <p class="note" style="margin-bottom:0">Revisa y corrige los datos. Los campos marcados «No detectado» no aparecen en el documento: complétalos solo si los conoces. <b>Nada se guarda hasta que confirmes.</b></p></div>
      <div class="card"><h2>Resumen del estado</h2><div class="fg">${Object.keys(P.SUM_LABELS).map(sumField).join('')}</div><div id="imTot" class="fgrid"></div></div>
      <div class="card"><h2>Movimientos detectados <small id="imCnt"></small></h2>${rows.length ? `<div class="btns" style="margin-bottom:8px"><button type="button" class="btn sm" id="imAll">Marcar todos</button><button type="button" class="btn sm" id="imNone">Desmarcar todos</button></div><div id="imRows"></div>` : '<div class="empty">No se reconocieron movimientos en el documento. Puedes guardar solo el resumen o registrar los consumos a mano.</div>'}</div>
      <div class="card"><h2>Opciones</h2><div class="fg">
        <label class="fr"><span>Pagos realizados desde</span><select class="in" id="imPay">${fin.map(a => `<option value="${E(a.id)}"${a.id === payAcc ? ' selected' : ''}>${E(a.name)}</option>`).join('')}</select></label>
        <label class="fr"><span>Avances recibidos en</span><select class="in" id="imAdv">${fin.map(a => `<option value="${E(a.id)}"${a.type === 'efectivo' ? ' selected' : ''}>${E(a.name)}</option>`).join('')}</select></label>
        <label class="fr sw"><span>Guardar saldo, mínimo y fecha de pago del estado</span><input type="checkbox" id="imSt"${sm.balance != null ? ' checked' : ''}></label>
        ${sm.limit != null && sm.limit !== (card.card || {}).limit ? `<label class="fr sw"><span>Actualizar el cupo total a ${$m(sm.limit)}</span><input type="checkbox" id="imLim"></label>` : ''}
        ${sm.cutDate && +sm.cutDate.slice(8) !== (card.card || {}).cutDay ? `<label class="fr sw"><span>Usar el día ${+sm.cutDate.slice(8)} como día de corte</span><input type="checkbox" id="imCut" ${(card.card || {}).cutDay ? '' : 'checked'}></label>` : ''}
        ${sm.dueDate && +sm.dueDate.slice(8) !== (card.card || {}).payDay ? `<label class="fr sw"><span>Usar el día ${+sm.dueDate.slice(8)} como día máximo de pago</span><input type="checkbox" id="imDue" ${(card.card || {}).payDay ? '' : 'checked'}></label>` : ''}</div>
        <p class="note">Los consumos se registran como gastos de la tarjeta (suben la deuda, no tocan tu banco). Los pagos bajan la deuda y el saldo de la cuenta elegida. Las cuotas de diferidos ya registrados como compra completa aparecen como duplicadas para no contarlas dos veces.</p></div>
      <p class="neg" id="imErr"></p><button class="btn pri" id="imOk" style="width:100%;min-height:52px">Confirmar importación</button><button class="btn" id="imNo" style="width:100%;margin-top:8px">Cancelar sin guardar</button>`);
    const draw = () => { const box = $('#imRows'); if (!box) return;
      box.innerHTML = `<table class="bt stack imt"><thead><tr><th>Incluir</th><th>Fecha</th><th>Descripción</th><th>Tipo</th><th>Categoría</th><th>Valor</th></tr></thead><tbody>${rows.map(r => `<tr class="${r.include ? '' : 'off'}"><td><label class="imChk"><input type="checkbox" data-r="${r.i}" data-f="include"${r.include ? ' checked' : ''}> ${r.dup ? `<span class="tagdup">Posible duplicado</span><span class="mute" style="font-size:12px;display:block">Ya existe: ${E(r.dup.date)} · ${E(r.dup.desc || '')} · ${$m(Math.abs(r.dup.amount))}${r.dup.deferred ? ' (compra diferida)' : ''}</span>` : '<span class="mute" style="font-size:12px">Nuevo</span>'}</label></td>
        <td data-l="Fecha"><input class="in" type="date" data-r="${r.i}" data-f="date" value="${E(r.date)}"></td><td data-l="Descripción"><input class="in" data-r="${r.i}" data-f="desc" value="${E(r.desc)}" maxlength="120">${r.cuota ? `<span class="mute" style="font-size:12px">Cuota ${r.cuota.n} de ${r.cuota.m}</span>` : ''}</td>
        <td data-l="Tipo"><select class="in" data-r="${r.i}" data-f="kind">${Object.entries(KIND_L).map(([k, l]) => `<option value="${k}"${k === r.kind ? ' selected' : ''}>${l}</option>`).join('')}</select></td>
        <td data-l="Categoría">${['consumo', 'diferido', 'devolucion'].includes(r.kind) ? `<select class="in" data-r="${r.i}" data-f="catId">${gcats.map(c => `<option value="${E(c.id)}"${c.id === r.catId ? ' selected' : ''}>${E(c.name)}</option>`).join('')}</select>` : '<span class="mute">Automática</span>'}</td>
        <td data-l="Valor"><input class="in num" inputmode="decimal" data-r="${r.i}" data-f="amount" value="${E(A.centsToInput(r.amount))}"></td></tr>`).join('')}</tbody></table>`;
      box.querySelectorAll('[data-r]').forEach(el => el.onchange = () => { const r = rows[+el.dataset.r], f = el.dataset.f;
        if (f === 'include') r.include = el.checked; else if (f === 'amount') r.amount = Math.abs(A.toCents(el.value) || 0); else if (f === 'kind') { r.kind = el.value; if (r.kind === 'ignorar') r.include = false; const c = catFor(r); r.catId = c.id; r.sub = c.sub; draw(); } else if (f === 'catId') { r.catId = el.value; r.sub = ''; } else r[f] = el.value; tot(); if (f === 'include') el.closest('tr').classList.toggle('off', !r.include); });
      tot(); };
    const tot = () => { const inc = rows.filter(r => r.include && r.kind !== 'ignorar'); const by = k => inc.filter(r => r.kind === k).reduce((x, r) => x + r.amount, 0);
      if ($('#imCnt')) $('#imCnt').textContent = `${inc.length} de ${rows.length} para importar · ${rows.filter(r => r.dup).length} posibles duplicados`;
      $('#imTot').innerHTML = [['Consumos', by('consumo')], ['Cuotas de diferidos', by('diferido')], ['Intereses', by('interes')], ['Impuestos', by('impuesto')], ['Comisiones', by('comision')], ['Devoluciones', by('devolucion')], ['Pagos', by('pago')], ['Avances', by('avance')]].map(([l, v]) => `<div><span>${l}</span><b class="amt">${$m(v)}</b></div>`).join('');
      $('#imOk').textContent = `Confirmar importación (${inc.length} movimientos)`; };
    s.el.querySelectorAll('[data-sm]').forEach(el => el.onchange = () => { const k = el.dataset.sm; sm[k] = el.value.trim() === '' ? null : (el.type === 'date' ? el.value : A.toCents(el.value)); const tag = el.parentElement.querySelector('.tagnd'); if (tag) tag.hidden = sm[k] != null; });
    if ($('#imAll')) { $('#imAll').onclick = () => { rows.forEach(r => { if (r.kind !== 'ignorar') r.include = true; }); draw(); }; $('#imNone').onclick = () => { rows.forEach(r => r.include = false); draw(); }; }
    draw(); tot();
    $('#imNo').onclick = () => { s.close(); A.toast('Importación cancelada: no se guardó nada.'); };
    $('#imOk').onclick = () => {
      const inc = rows.filter(r => r.include && r.kind !== 'ignorar');
      for (const r of inc) { if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return $('#imErr').textContent = `Revisa la fecha de «${r.desc}».`; if (!(r.amount > 0)) return $('#imErr').textContent = `Revisa el valor de «${r.desc}».`; }
      const payFrom = $('#imPay').value, advTo = $('#imAdv').value;
      if (inc.some(r => r.kind === 'pago') && !payFrom) return $('#imErr').textContent = 'Elige la cuenta desde la que pagaste.';
      const keepSt = $('#imSt').checked, upLim = $('#imLim') && $('#imLim').checked, upCut = $('#imCut') && $('#imCut').checked, upDue = $('#imDue') && $('#imDue').checked;
      if (keepSt && sm.balance == null) return $('#imErr').textContent = 'Para guardar el estado de cuenta escribe el saldo actual (total a pagar) o desmarca esa opción.';
      if (keepSt && !sm.cutDate) return $('#imErr').textContent = 'Para guardar el estado de cuenta escribe la fecha de corte o desmarca esa opción.';
      if (!inc.length && !keepSt && !upLim) return $('#imErr').textContent = 'No hay nada para importar.';
      askOk(`Se registrarán ${inc.length} movimientos en ${card.name}${keepSt ? ' y se guardarán los datos del estado de cuenta' : ''}. Antes se crea una copia de seguridad automática.`, async () => {
        await A.preBackup('importar un estado de cuenta', true);
        const imp = { file: fname, hash: res.hash }, months = new Set();
        for (const r of inc) {
          const base = { date: r.date, desc: r.desc, notes: 'Importado del estado de cuenta' + (r.cuota ? ` · cuota ${r.cuota.n} de ${r.cuota.m}` : ''), imp, method: 'Estado de cuenta' }; months.add(r.date.slice(0, 7));
          const cat = A.cat(r.catId) || {}; const g = { fix: cat.fix || 'V', nat: cat.nat || 'N' };
          if (r.kind === 'pago') M.newMov({ ...base, type: 'transferencia', amount: r.amount, accountId: payFrom, toAccountId: card.id, link: { kind: 'cardpay', id: card.id, payType: 'importado' } });
          else if (r.kind === 'avance') M.newMov({ ...base, type: 'transferencia', amount: r.amount, accountId: card.id, toAccountId: advTo, card: { kind: 'avance' } });
          else if (r.kind === 'devolucion') M.newMov({ ...base, type: 'gasto', amount: -r.amount, refund: true, catId: r.catId, sub: r.sub || '', accountId: card.id, card: { kind: 'devolucion' }, ...g });
          else { const k = r.kind === 'interes' ? 'interes' : (r.kind === 'comision' || r.kind === 'impuesto') ? 'comision' : 'corriente';
            M.newMov({ ...base, type: 'gasto', amount: r.amount, catId: r.catId, sub: r.sub || '', accountId: card.id, card: { kind: k }, ...(k === 'corriente' ? g : { fix: 'F', nat: 'N' }) }); }
        }
        const before = JSON.parse(JSON.stringify(card)), c = { ...(card.card || {}) };
        if (keepSt) c.statement = { cut: sm.cutDate, amount: sm.balance, minimum: sm.minimum != null ? sm.minimum : null, dueDate: sm.dueDate || null, prevBalance: sm.prevBalance ?? null, balance: sm.balance ?? null, limit: sm.limit ?? null, used: sm.used ?? null, available: sm.available ?? null, source: 'import', importedAt: A.todayS(), file: fname };
        if (upLim) { c.limitHist = (c.limitHist || []).concat([{ date: A.todayS(), from: c.limit || 0, to: sm.limit }]); c.limit = sm.limit; }
        if (upCut) c.cutDay = +sm.cutDate.slice(8); if (upDue) c.payDay = +sm.dueDate.slice(8);
        c.imports = (c.imports || []).concat([{ hash: res.hash, date: A.todayS(), name: fname, count: inc.length }]).slice(-24);
        card.card = c; A.logA('importar', 'acc', card.id, `Estado de cuenta ${fname}: ${inc.length} movimientos en ${card.name}`, before, card);
        A.persist([...months], true); A.render();
        const debt = Math.max(0, -C.balAt(A.S, card, A.todayS()));
        const r2 = A.sheet('Importación completada', `<div class="card"><p style="margin-top:0"><b>${inc.length} movimientos registrados</b> en ${E(card.name)}${rows.length - inc.length ? `; ${rows.length - inc.length} se omitieron (duplicados o desmarcados)` : ''}.</p>
          <div class="fgrid"><div><span>Deuda en la app</span><b class="amt">${$m(debt)}</b></div><div><span>Saldo del estado</span><b class="amt">${sm.balance != null ? $m(sm.balance) : 'No detectado'}</b></div><div><span>Diferencia</span><b class="amt ${sm.balance != null && sm.balance !== debt ? 'neg' : ''}">${sm.balance != null ? $m(debt - sm.balance) : '—'}</b></div></div>
          ${sm.balance == null ? '<p class="note">El documento no indica el saldo actual, así que no se puede comparar con la deuda registrada.</p>' : sm.balance !== debt ? '<p class="note">La diferencia puede venir de consumos posteriores al corte, diferidos aún no facturados o movimientos anteriores no registrados. Puedes revisarla con «Conciliar».</p><button class="btn sm" id="imRc">Conciliar con el banco</button>' : '<p class="note pos">La deuda coincide con el estado de cuenta.</p>'}</div>`);
        if ($('#imRc')) $('#imRc').onclick = () => { r2.close(); M.reconcile(card); };
      });
    };
  };
  if (typeof document !== 'undefined') { const st = document.createElement('style'); st.textContent = `.imt input.in,.imt select.in{min-height:38px;padding:4px 8px;font-size:14px}.imt td{white-space:normal!important;vertical-align:top}.imt tr.off td{opacity:.55}.imt td:nth-child(3){min-width:12em}.imChk{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.tagdup{background:var(--orange);color:#fff;border-radius:8px;padding:1px 6px;font-size:11.5px;font-weight:700}.tagnd{font-size:11px;color:var(--orange);white-space:nowrap;margin-left:6px}`; document.head.appendChild(st); }
})(typeof globalThis !== 'undefined' ? globalThis : self);
