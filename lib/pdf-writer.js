/* Mis Finanzas · generador de PDF sin dependencias.
   Páginas A4, fuentes estándar Helvetica (incluidas en todo lector PDF), texto con
   acentos y ñ (WinAnsi), rectángulos, líneas, sectores circulares y medición de texto
   para paginar sin cortar tablas ni gráficos. */
(function (root) {
  'use strict';
const W_REG=[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 350, 556, 350, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350, 350, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 350, 500, 667, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500];
const W_BOLD=[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 350, 556, 350, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350, 350, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 350, 500, 667, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556];
  // Unicode → WinAnsi (cp1252)
  const CP = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F, 0x2212: 0x2D, 0x00A0: 0x20, 0x202F: 0x20 };
  const toWin = s => { let o = ''; for (const ch of String(s ?? '')) { const c = ch.codePointAt(0); if (c < 0x80 || (c >= 0xA0 && c <= 0xFF && c !== 0xA0)) o += String.fromCharCode(c); else if (CP[c] !== undefined) o += String.fromCharCode(CP[c]); else o += '?'; } return o; };
  const escPdf = s => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const hex = h => { h = (h || '#000').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); return [0, 2, 4].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' '); };
  const n = v => (Math.round(v * 100) / 100).toString();

  function create(opt = {}) {
    const W = opt.width || 595.28, H = opt.height || 841.89;
    const pages = []; let cur = null;
    const width = (s, size, bold) => { const t = toWin(s), w = bold ? W_BOLD : W_REG; let sum = 0; for (let i = 0; i < t.length; i++) sum += w[t.charCodeAt(i)] || 556; return sum * size / 1000; };
    const api = {
      W, H,
      page() { cur = []; pages.push(cur); return api; },
      goto(i) { cur = pages[i]; return api; },
      get pageCount() { return pages.length; },
      width,
      fit(s, size, maxW, bold) { s = String(s ?? ''); if (width(s, size, bold) <= maxW) return s; while (s.length > 1 && width(s + '…', size, bold) > maxW) s = s.slice(0, -1); return s + '…'; },
      wrap(s, size, maxW, bold) { const words = String(s ?? '').split(/\s+/); const lines = []; let line = ''; for (const w of words) { const t = line ? line + ' ' + w : w; if (width(t, size, bold) > maxW && line) { lines.push(line); line = w; } else line = t; } if (line) lines.push(line); return lines; },
      text(x, y, s, o = {}) {
        const size = o.size || 10, bold = !!o.bold; let tx = x; const w = width(s, size, bold);
        if (o.align === 'right') tx = x - w; else if (o.align === 'center') tx = x - w / 2;
        cur.push(`BT /${bold ? 'F2' : 'F1'} ${n(size)} Tf ${hex(o.color || '#111114')} rg ${n(tx)} ${n(H - y)} Td (${escPdf(toWin(s))}) Tj ET`);
        return w;
      },
      rect(x, y, w, h, o = {}) {
        const r = Math.min(o.r || 0, w / 2, h / 2);
        let p;
        if (r > 0) {
          const k = 0.5523 * r, X = x, Y = H - y - h;
          p = `${n(X + r)} ${n(Y)} m ${n(X + w - r)} ${n(Y)} l ${n(X + w - r + k)} ${n(Y)} ${n(X + w)} ${n(Y + r - k)} ${n(X + w)} ${n(Y + r)} c ${n(X + w)} ${n(Y + h - r)} l ${n(X + w)} ${n(Y + h - r + k)} ${n(X + w - r + k)} ${n(Y + h)} ${n(X + w - r)} ${n(Y + h)} c ${n(X + r)} ${n(Y + h)} l ${n(X + r - k)} ${n(Y + h)} ${n(X)} ${n(Y + h - r + k)} ${n(X)} ${n(Y + h - r)} c ${n(X)} ${n(Y + r)} l ${n(X)} ${n(Y + r - k)} ${n(X + r - k)} ${n(Y)} ${n(X + r)} ${n(Y)} c h`;
        } else p = `${n(x)} ${n(H - y - h)} ${n(w)} ${n(h)} re`;
        if (o.fill && o.stroke) cur.push(`${hex(o.fill)} rg ${hex(o.stroke)} RG ${n(o.lw || 0.5)} w ${p} B`);
        else if (o.stroke) cur.push(`${hex(o.stroke)} RG ${n(o.lw || 0.5)} w ${p} S`);
        else cur.push(`${hex(o.fill || '#000')} rg ${p} f`);
      },
      line(x1, y1, x2, y2, o = {}) { cur.push(`${hex(o.color || '#D0D5DD')} RG ${n(o.lw || 0.5)} w ${o.dash ? `[${o.dash.join(' ')}] 0 d ` : ''}${n(x1)} ${n(H - y1)} m ${n(x2)} ${n(H - y2)} l S${o.dash ? ' [] 0 d' : ''}`); },
      polyline(pts, o = {}) { if (pts.length < 2) return; cur.push(`${hex(o.color || '#178A4C')} RG ${n(o.lw || 1.5)} w 1 j 1 J ` + pts.map((p, i) => `${n(p[0])} ${n(H - p[1])} ${i ? 'l' : 'm'}`).join(' ') + ' S'); },
      circle(cx, cy, r, o = {}) { api.sector(cx, cy, r, 0, 0, Math.PI * 2 - 1e-6, o.fill || '#000'); },
      // Sector de anillo (r0 = radio interior; 0 = sector de pastel). Ángulos en radianes, 0 = arriba, sentido horario.
      sector(cx, cy, r, r0, a0, a1, color) {
        const P = (a, rr) => [cx + rr * Math.sin(a), H - (cy - rr * Math.cos(a))];
        const arc = (rr, from, to) => {
          let out = ''; const segs = Math.max(1, Math.ceil(Math.abs(to - from) / (Math.PI / 2))); const step = (to - from) / segs;
          for (let i = 0; i < segs; i++) {
            const t0 = from + i * step, t1 = t0 + step, k = 4 / 3 * Math.tan((t1 - t0) / 4);
            const p0 = P(t0, rr), p3 = P(t1, rr);
            const c1 = [p0[0] + k * rr * Math.cos(t0), p0[1] - k * rr * Math.sin(t0)];
            const c2 = [p3[0] - k * rr * Math.cos(t1), p3[1] + k * rr * Math.sin(t1)];
            out += ` ${n(c1[0])} ${n(c1[1])} ${n(c2[0])} ${n(c2[1])} ${n(p3[0])} ${n(p3[1])} c`;
          }
          return out;
        };
        const s0 = P(a0, r);
        let p = `${n(s0[0])} ${n(s0[1])} m` + arc(r, a0, a1);
        if (r0 > 0) { const e = P(a1, r0); p += ` ${n(e[0])} ${n(e[1])} l` + arc(r0, a1, a0); }
        else p += ` ${n(cx)} ${n(H - cy)} l`;
        cur.push(`${hex(color)} rg ${p} h f`);
      },
      output(meta = {}) {
        const objs = [];
        const add = s => { objs.push(s); return objs.length; };
        const catalog = add(''), pagesId = add(''), f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'), f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
        const kids = [];
        for (const pg of pages) {
          const content = pg.join('\n');
          const cId = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
          kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${n(W)} ${n(H)}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${cId} 0 R >>`));
        }
        objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
        objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
        const info = add(`<< /Title (${escPdf(toWin(meta.title || 'Informe'))}) /Producer (Mis Finanzas) /Creator (Mis Finanzas) >>`);
        let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'; const offs = [];
        objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
        const xref = out.length;
        out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
        out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF`;
        const b = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) b[i] = out.charCodeAt(i) & 0xFF; return b;
      }
    };
    return api;
  }
  root.MFPDF = { create };
})(typeof globalThis !== 'undefined' ? globalThis : self);
