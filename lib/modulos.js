/* Mis Finanzas 3 · Módulos: cuentas financieras, tarjetas, créditos, cuentas por cobrar, flujo de efectivo,
   proyecciones, salud financiera, calendario, informes y navegación. Usa el motor MFCORE y la API interna MFAPP. */
(function () {
  'use strict';
  const C = window.MFCORE; let A = null;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const M = { views: {} };
  window.MFMOD = M;
  const S = () => A.S, E = s => A.esc(s), $m = c => A.money(c), today = () => A.todayS();
  const pctS = (x, d = 1) => x == null || !isFinite(x) ? '—' : (x * 100).toFixed(d).replace('.', ',') + '%';
  const num = (x, d = 1) => x == null || !isFinite(x) ? '—' : x.toFixed(d).replace('.', ',');
  const cents = v => { const c = A.toCents(v); return c == null ? 0 : c; };
  const finCfg = () => { const c = S().cfg; c.fin = c.fin || {}; c.fin.util = c.fin.util || [30, 50, 75]; c.fin.alertDays = c.fin.alertDays || 7; c.fin.fx = c.fin.fx || {}; return c.fin; };
  const LV = { verde: 'var(--green)', amarillo: 'var(--yellow)', naranja: 'var(--orange)', rojo: 'var(--red)', na: 'var(--mute)' };
  const accs = () => S().cfg.accounts;
  const finAccs = () => accs().filter(C.isFin), cards = () => accs().filter(C.isCard), loans = () => accs().filter(C.isLoan), cxcs = () => accs().filter(C.isCxc);
  const accName = id => (accs().find(a => a.id === id) || {}).name || '—';
  const sel = (id, opts, val) => `<select class="in" id="${id}">${opts.map(([v, l]) => `<option value="${E(v)}"${String(v) === String(val) ? ' selected' : ''}>${E(l)}</option>`).join('')}</select>`;
  const row = (label, inner, id) => `<label class="fr"${id ? ` id="${id}"` : ''}><span>${label}</span>${inner}</label>`;
  const inp = (id, val = '', o = {}) => `<input class="in" id="${id}" value="${E(val)}"${o.type ? ` type="${o.type}"` : ''}${o.dec ? ' inputmode="decimal"' : ''}${o.ph ? ` placeholder="${E(o.ph)}"` : ''}${o.max ? ` maxlength="${o.max}"` : ''}${o.list ? ` list="${o.list}" autocomplete="off"` : ''}>`;
  const kpi = (l, v, cls = '', title = '') => `<div class="kpi"><span>${l}</span><b class="${cls}" title="${E(title || v)}">${v}</b></div>`;
  const meter = (u, level) => `<div class="meter" style="height:10px"><i style="width:${Math.min(100, (u || 0) * 100)}%;background:${LV[level] || 'var(--mute)'}"></i></div>`;
  const moneyAcc = a => (c) => ((a && a.currency && a.currency !== 'USD') ? a.currency + ' ' + (c / 100).toFixed(2).replace('.', ',') : $m(c));

  /* ---------- Movimientos del libro central ---------- */
  function newMov(o) {
    const m = { id: A.uid(), date: today(), type: 'gasto', amount: 0, catId: '', sub: '', desc: '', accountId: '', toAccountId: '', method: '', fix: 'V', nat: 'N', freq: 'unico', notes: '', goalId: '', ts: Date.now(), ...o };
    S().movs.unshift(m); A.logA('crear', 'mov', m.id, A.movLabel(m), null, m); return m;
  }
  /** Garantiza una categoría (y subcategoría) existente; no duplica. */
  function ensureCat(kind, names, sub) {
    let c = S().cfg.cats.find(x => x.kind === kind && names.some(n => x.name.toLowerCase() === n.toLowerCase()));
    if (!c) { c = { id: A.uid(), kind, name: names[0], icon: kind === 'gasto' ? 'bank' : 'trend', color: kind === 'gasto' ? '#475569' : '#7c3aed', fix: 'F', nat: 'N', subs: [] }; S().cfg.cats.push(c); A.logA('crear', 'cat', c.id, 'Categoría: ' + c.name, null, c); }
    if (sub && !c.subs.includes(sub)) { const b = JSON.parse(JSON.stringify(c)); c.subs.push(sub); A.logA('modificar', 'cat', c.id, 'Categoría: ' + c.name + ' (subcategoría ' + sub + ')', b, c); }
    return c;
  }
  const finCat = sub => ensureCat('gasto', ['Obligaciones financieras'], sub);
  function commit(msg) { A.persist([], true); A.render(); if (msg) A.toast(msg); }
  function addAccount(a, label) { a.since = a.since || today(); S().cfg.accounts.push(a); A.logA('crear', 'acc', a.id, label + ': ' + a.name, null, a); }
  function editAccount(a, patch, label) { const b = JSON.parse(JSON.stringify(a)); A.preBackup('modificar ' + label.toLowerCase()); Object.assign(a, patch); A.logA('modificar', 'acc', a.id, label + ': ' + a.name, b, a); }
  function deletePayGroup(ids, label) { A.confirmBox(`¿Eliminar ${label}? Sus movimientos van a la papelera y los saldos se recalculan.`, 'Eliminar', () => { ids.forEach(id => A.deleteMov(id, true)); commit('Pago enviado a la papelera'); }); }

  /* ---------- Navegación (14 secciones) ---------- */
  const NAV = [
    ['inicio', 'Inicio', 'Inicio', 'M3 11l9-7 9 7M5 10v10h14V10'],
    ['movimientos', 'Ingresos y gastos', 'Movimientos', 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01'],
    ['presupuesto', 'Presupuesto', 'Presupuesto', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z'],
    ['dashboard', 'Dashboard', 'Dashboard', 'M12 3a9 9 0 1 0 9 9h-9zM15 2.6A9 9 0 0 1 21.4 9H15z'],
    ['config', 'Configuración', 'Ajustes', 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4']
  ];
  const EXTRA = [
    ['tarjetas', 'Tarjetas de crédito', 'Tarjetas', 'M2 6h20v12H2zM2 10h20M6 15h4'],
    ['creditos', 'Créditos y deudas', 'Deudas', 'M4 21V4h10v17M14 9h6v12M7 8h4M7 12h4M3 21h18'],
    ['calendario', 'Calendario', 'Calendario', 'M4 5h16v15H4zM4 9h16M9 3v4M15 3v4'],
    ['cxc', 'Cuentas por cobrar', 'Por cobrar', 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20a7 7 0 0 1 14 0M17 8v6M14 11h6']
  ];
  const modOn = () => { let m = {}; try { m = finCfg().mods || {}; } catch (e) {} const o = {}; EXTRA.forEach(([k]) => o[k] = m[k] !== false); return o; };
  const extrasOn = () => EXTRA.filter(([k]) => modOn()[k]);
  const ALLNAV = () => NAV.concat(EXTRA);
  const CFG_SUB = ['datos', 'respaldos', 'informes', 'cuentas', 'flujo', 'proyeccion', 'salud'];
  const GROUP = {}; CFG_SUB.forEach(k => GROUP[k] = 'config');
  const BOTTOM = NAV.map(x => x[0]);
  const svg = p => `<svg class="i" viewBox="0 0 24 24"><path d="${p}"/></svg>`;
  function buildNav() {
    let side = $('#side'); if (!side) { side = document.createElement('aside'); side.className = 'side'; side.id = 'side'; document.body.appendChild(side); }
    const ex = extrasOn(), item = ([k, l, , p]) => `<button class="sideI" data-nav="${k}">${svg(p)}<span>${l}</span></button>`;
    side.innerHTML = `<div class="sideH">Mis Finanzas</div>` + NAV.map(item).join('') + (ex.length ? `<div class="sideS">Control adicional</div>` + ex.map(item).join('') : '');
    const tabs = $('#tabs'); tabs.classList.toggle('t6', !!ex.length);
    tabs.innerHTML = NAV.map(n => `<button class="tab" data-nav="${n[0]}">${svg(n[3])}<span>${n[2]}</span></button>`).join('') + (ex.length ? `<button class="tab" data-nav="__mas">${svg('M5 12h.01M12 12h.01M19 12h.01')}<span>Más</span></button>` : '');
    if (!buildNav.done) { buildNav.done = true; document.addEventListener('click', e => { const b = e.target.closest('[data-nav]'); if (!b) return; e.preventDefault(); e.stopPropagation(); const k = b.dataset.nav; if (k === '__mas') return moreSheet(); A.go(k); }, true); }
  }
  function moreSheet() {
    const s = A.sheet('Control adicional', `<div class="moreG">${extrasOn().map(([k, l, , p]) => `<button class="moreI" data-go2="${k}">${svg(p)}<span>${E(l)}</span></button>`).join('')}</div><p class="note">Puedes activar o quitar estas secciones en Configuración.</p>`);
    s.el.querySelectorAll('[data-go2]').forEach(b => b.onclick = () => { s.close(); A.go(b.dataset.go2); });
  }
  function highlight(tab) {
    const k = GROUP[tab] || tab, isEx = EXTRA.some(x => x[0] === k);
    $$('.sideI,.tab').forEach(b => { if (b.dataset.nav === k || (b.dataset.nav === '__mas' && isEx)) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    const t = ALLNAV().find(x => x[0] === k); if (t && tab === k && tab !== 'movimientos' && tab !== 'dashboard') $('#ttl').textContent = t[1]; else if (GROUP[tab] === 'config' && A.TITLES[tab]) $('#ttl').textContent = A.TITLES[tab];
    if (tab === 'inicio') $('#ttl').textContent = 'Inicio';
  }
  function subSeg(id, items, cur, onPick) {
    if (items.length < 2) return '';
    return `<div class="seg subseg" id="${id}" role="group">${items.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${k === cur}">${l}</button>`).join('')}</div>`;
  }

  /* ---------- Vistas: helpers ---------- */
  function view(key, title) {
    let s = document.getElementById('v-' + key);
    if (!s) { s = document.createElement('section'); s.id = 'v-' + key; s.className = 'view'; s.hidden = true; $('#app').appendChild(s); }
    A.TITLES[key] = title; return s;
  }
  const cfgFin = finCfg;

  /* ====================== INICIO: dashboard integral ====================== */
  function renderInicioExtra() {
    const vi = $('#v-inicio'); let box = $('#iFin'); if (!box) { box = document.createElement('div'); box.id = 'iFin'; }
    const up = $('#hUp') && $('#hUp').closest('.card'); if (up && box.contains(up)) up.remove();
    vi.appendChild(box);
    const t = today(), on = modOn();
    const al = (on.tarjetas || on.creditos || on.cxc) ? alerts(t).filter(x => x.kind !== 'recurrente' && (x.kind === 'cobro' ? on.cxc : x.kind === 'cuota' ? on.creditos : on.tarjetas)) : [];
    const cl = on.tarjetas ? cards().filter(a => ((a.card || {}).status || 'activa') !== 'cerrada') : [];
    const th = finCfg().util;
    const tc = !on.tarjetas ? '' : `<div class="card" id="iTc"><h2>Saldos de tarjetas <button class="link" data-nav="tarjetas">Ver tarjetas</button></h2>${cl.length ? cl.map(a => { const i = C.cardInfo(S(), a, t), lv = C.utilLevel(i.util, th); return `<button class="tcRow" data-nav="tarjetas"><span class="t"><b>${E(a.name)}</b><span>Pagar hasta ${E(i.nextPayDate || '—')}${i.minimo ? ' · mínimo ' + $m(i.minimo) : ''}</span>${i.limit ? meter(i.util, lv) : ''}</span><span class="v"><b class="${i.debt ? 'neg' : ''}">${$m(i.debt)}</b><span>Disponible ${$m(i.available)}</span></span></button>`; }).join('') + `<p class="note">El cupo disponible no es dinero propio.</p>` : `<p class="note">Aún no registras tarjetas. <button class="link" data-nav="tarjetas">Agregar tarjeta</button></p>`}</div>`;
    box.innerHTML = `<div class="secH">Próximos pagos y tarjetas</div>`
      + (al.length ? `<div class="card alerts"><h2>Tarjetas, créditos y cobros <small>próximos ${finCfg().alertDays} días</small></h2>${al.slice(0, 5).map(x => `<div class="alert"><i style="background:${x.late ? 'var(--red)' : 'var(--orange)'}"></i><span><b>${E(x.when)}</b> · ${E(x.text)}${x.amount ? ' · ' + $m(x.amount) : ''}</span></div>`).join('')}${al.length > 5 && on.calendario ? `<button class="link" data-nav="calendario">Ver todo en el calendario</button>` : ''}</div>` : '')
      + `<div class="grid2" id="iFinG"></div>`;
    const g = $('#iFinG'); if (up) g.appendChild(up); if (tc) g.insertAdjacentHTML('beforeend', tc);
  }
  function balanceHtml(bs) {
    const r = (l, v, b) => `<tr${b ? ' class="tot"' : ''}><td>${l}</td><td class="amt">${$m(v)}</td></tr>`;
    return `<table class="bt bs"><tbody><tr class="hd"><td colspan="2">Activos financieros</td></tr>${r('Efectivo', bs.efectivo)}${r('Bancos', bs.bancos)}${r('Ahorros', bs.ahorros)}${r('Inversiones y fondos restringidos', bs.inversiones)}${r('Cuentas por cobrar', bs.cxc)}${r('Total activos', bs.activos, 1)}
      <tr class="hd"><td colspan="2">Pasivos financieros</td></tr>${r('Tarjetas de crédito', bs.tarjetas)}${r('Préstamos bancarios', bs.prestamosBanc)}${r('Créditos personales', bs.creditosPers)}${r('Otras cuentas por pagar', bs.otrasCxp)}${r('Total pasivos', bs.pasivos, 1)}
      <tr class="tot big"><td>Patrimonio financiero neto</td><td class="amt ${bs.patrimonio < 0 ? 'neg' : 'pos'}">${$m(bs.patrimonio)}</td></tr></tbody></table>
      <table class="bt bs" style="margin-top:10px"><thead><tr><th>Plazo</th><th>Activos</th><th>Pasivos</th></tr></thead><tbody><tr><td>Corto plazo (≤ 12 meses)</td><td class="amt">${$m(bs.activosCorto)}</td><td class="amt">${$m(bs.pasCorto)}</td></tr><tr><td>Largo plazo</td><td class="amt">${$m(bs.activosLargo)}</td><td class="amt">${$m(bs.pasLargo)}</td></tr></tbody></table>`;
  }
  function patrimonySeries(mk, n) { const out = []; for (let k = n - 1; k >= 0; k--) { const m = A.addMonths(mk, -k), d = m + '-' + String(A.dim(m)).padStart(2, '0'), date = d < today() ? d : today(); const b = C.balanceSheet(S(), date); out.push({ mk: m, act: b.activos, pas: b.pasivos, pat: b.patrimonio }); } return out; }

  /* ---------- Gráficos simples (SVG) ---------- */
  function lineChart(el, pts, o = {}) {
    const W = el.clientWidth, H = el.clientHeight, pl = W < 520 ? 8 : 56, pb = 22, pt = 12, pr = 10; if (!pts.length) { el.innerHTML = '<div class="empty">Sin datos</div>'; return; }
    const vals = pts.map(p => p.v).concat(pts.map(p => p.v2).filter(v => v != null)); const mn = Math.min(0, ...vals), mx = Math.max(1, ...vals);
    const ys = v => pt + (H - pt - pb) * (1 - (v - mn) / ((mx - mn) || 1)), xs = i => pl + (W - pl - pr) * (pts.length > 1 ? i / (pts.length - 1) : .5); let h = '';
    if (W >= 520) for (let t = 0; t <= 4; t++) { const v = mn + (mx - mn) * t / 4; h += `<line x1="${pl}" x2="${W - pr}" y1="${ys(v)}" y2="${ys(v)}" stroke="var(--line)"/><text x="${pl - 6}" y="${ys(v) + 4}" text-anchor="end" font-size="11" fill="var(--mute)">${E(A.money0(v))}</text>`; }
    if (mn < 0) h += `<line x1="${pl}" x2="${W - pr}" y1="${ys(0)}" y2="${ys(0)}" stroke="var(--mute)" stroke-dasharray="3 3"/>`;
    const seg = (sel, dash, color) => { const P = pts.map((p, i) => [p, i]).filter(([p]) => sel(p)); if (P.length < 1) return; h += `<polyline points="${P.map(([p, i]) => xs(i).toFixed(1) + ',' + ys(p.v).toFixed(1)).join(' ')}" fill="none" stroke="${color}" stroke-width="2.5"${dash ? ' stroke-dasharray="6 5"' : ''}/>`; };
    seg(p => !p.proj, false, o.color || 'var(--navy)');
    if (pts.some(p => p.proj)) { const firstP = pts.findIndex(p => p.proj); const P2 = pts.map((p, i) => [p, i]).filter(([p, i]) => p.proj || i === firstP - 1); h += `<polyline points="${P2.map(([p, i]) => xs(i).toFixed(1) + ',' + ys(p.v).toFixed(1)).join(' ')}" fill="none" stroke="var(--orange)" stroke-width="2.5" stroke-dasharray="6 5"/>`; }
    pts.forEach((p, i) => { h += `<circle cx="${xs(i)}" cy="${ys(p.v)}" r="3.5" fill="${p.v < 0 ? 'var(--red)' : p.proj ? 'var(--orange)' : (o.color || 'var(--navy)')}" data-t="${E(p.t || '')}" style="cursor:pointer"/>`; if (W >= 520 || i % 2 === 0) h += `<text x="${xs(i)}" y="${H - 5}" text-anchor="middle" font-size="10.5" fill="var(--mute)">${E(p.l)}</text>`; });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${h}</svg>`; el.querySelectorAll('[data-t]').forEach(c => c.onclick = c.onmouseenter = () => A.tipOn(el, +c.getAttribute('cx'), +c.getAttribute('cy') - 6, c.dataset.t));
  }
  function barsChart(el, pts) { // pts: [{l, a, b, t}]  a = entradas (verde), b = salidas (rojo)
    const W = el.clientWidth, H = el.clientHeight, pl = W < 520 ? 8 : 56, pb = 22, pt = 10; const mx = Math.max(1, ...pts.map(p => Math.max(p.a, p.b))); const ys = v => pt + (H - pt - pb) * (1 - v / mx); const bw = (W - pl) / Math.max(1, pts.length); let h = '';
    if (W >= 520) for (let t = 0; t <= 4; t++) { const v = mx * t / 4; h += `<line x1="${pl}" x2="${W}" y1="${ys(v)}" y2="${ys(v)}" stroke="var(--line)"/><text x="${pl - 6}" y="${ys(v) + 4}" text-anchor="end" font-size="11" fill="var(--mute)">${E(A.money0(v))}</text>`; }
    pts.forEach((p, i) => { const x0 = pl + i * bw + bw * .14, w = bw * .34; h += `<rect x="${x0}" y="${ys(p.a)}" width="${w}" height="${H - pb - ys(p.a)}" rx="2" fill="var(--green)"${p.proj ? ' opacity=".45"' : ''}><title>${E(p.t || '')}</title></rect><rect x="${x0 + w + 2}" y="${ys(p.b)}" width="${w}" height="${H - pb - ys(p.b)}" rx="2" fill="var(--red)"${p.proj ? ' opacity=".45"' : ''}><title>${E(p.t || '')}</title></rect><text x="${pl + i * bw + bw / 2}" y="${H - 5}" text-anchor="middle" font-size="10.5" fill="var(--mute)">${E(p.l)}</text>`; });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${h}</svg>`;
  }
  const hbars = (items, color = 'var(--navy)') => { const mx = Math.max(1, ...items.map(x => x.v)); return `<div class="hb">${items.map(x => `<div><div class="l"><span>${E(x.l)}</span><b class="amt">${$m(x.v)}</b></div><div class="tr"><i style="width:${x.v / mx * 100}%;background:${x.c || color}"></i></div></div>`).join('')}</div>`; };

  /* ====================== CUENTAS FINANCIERAS ====================== */
  M.views.cuentas = () => {
    const v = $('#v-cuentas'), t = today(), list = finAccs();
    const bal = a => C.balAt(S(), a, t), conv = a => { const f = C.fx(S().cfg, a); return f == null ? null : Math.round(bal(a) * f); };
    const liq = list.filter(C.isLiquid), res = list.filter(C.isRestricted);
    const tot = L => L.reduce((x, a) => x + (conv(a) || 0), 0);
    const rowA = a => { const b = bal(a), ini = a.initial || 0, mv = C.movsOf(S(), a.id); const inn = mv.reduce((x, m) => x + Math.max(0, C.delta(m, a.id)), 0), out = mv.reduce((x, m) => x + Math.max(0, -C.delta(m, a.id)), 0); const f = moneyAcc(a);
      return `<div class="acct"><div class="acctH"><div><b>${E(a.name)}</b><span class="mute">${E([a.institution, C.FIN_TYPES[a.type] || a.type, a.currency && a.currency !== 'USD' ? a.currency : ''].filter(Boolean).join(' · '))}${a.available === false ? ' · restringida' : ''}</span></div><b class="amt big ${b < 0 ? 'neg' : ''}">${f(b)}</b></div>
        <div class="accn"><span>Saldo inicial<b class="amt">${f(ini)}</b></span><span>Entradas<b class="amt pos">${f(inn)}</b></span><span>Salidas<b class="amt neg">${f(out)}</b></span></div>
        <div class="btns" style="margin-top:8px"><button class="btn sm" data-fa-ed="${E(a.id)}">Editar</button><button class="btn sm" data-fa-mv="${E(a.id)}">Movimientos (${mv.length})</button><button class="btn sm" data-fa-rc="${E(a.id)}">Conciliar</button></div></div>`; };
    v.innerHTML = `<div class="kpis k3">${kpi('Disponibilidad inmediata', $m(tot(liq)), 'pos')}${kpi('Fondos restringidos e inversiones', $m(tot(res)))}${kpi('Total en cuentas financieras', $m(tot(list)))}</div>
      <div class="btns" style="margin-bottom:12px"><button class="btn pri" id="faNew">Nueva cuenta</button><button class="btn" id="faTr">Transferir entre mis cuentas</button></div>
      <div class="card"><h2>Disponibilidad inmediata <small>${liq.length} cuentas</small></h2>${liq.map(rowA).join('') || '<div class="empty">Sin cuentas disponibles.</div>'}</div>
      <div class="card"><h2>Fondos restringidos e inversiones <small>${res.length} cuentas</small></h2>${res.map(rowA).join('') || '<div class="empty">Depósitos a plazo, inversiones u otras cuentas que no puedes usar de inmediato.</div>'}<p class="note">Las transferencias entre tus cuentas no son ingresos ni gastos. Tarjetas, créditos y cuentas por cobrar se administran en sus propias secciones.</p></div>`;
    $('#faNew').onclick = () => finAccForm(); $('#faTr').onclick = () => A.openForm({ type: 'transferencia' });
    $$('[data-fa-ed]').forEach(b => b.onclick = () => finAccForm(accs().find(a => a.id === b.dataset.faEd)));
    $$('[data-fa-mv]').forEach(b => b.onclick = () => { A.F.acc = b.dataset.faMv; A.F.per = 'todo'; A.go('movimientos'); });
    $$('[data-fa-rc]').forEach(b => b.onclick = () => reconcile(accs().find(a => a.id === b.dataset.faRc)));
  };
  function finAccForm(a) {
    const isNew = !a; a = a || { id: A.uid(), name: '', type: 'corriente', initial: 0, currency: 'USD', available: true };
    const s = A.sheet(isNew ? 'Nueva cuenta financiera' : 'Editar cuenta', `<form id="faF"><div class="fg">
      ${row('Institución', inp('faI', a.institution || '', { ph: 'Banco, cooperativa…', max: 60, list: 'bankList' }))}${row('Nombre de la cuenta', inp('faN', a.name, { max: 60 }))}
      ${row('Tipo', sel('faT', Object.entries(C.FIN_TYPES), a.type))}${row('Moneda', inp('faC', a.currency || 'USD', { max: 3 }))}
      ${row('Saldo inicial', inp('faS', A.centsToInput(a.initial || 0), { dec: 1, ph: '0,00' }))}
      <label class="fr"><span>Disponibilidad inmediata</span><input type="checkbox" id="faD" ${a.available !== false ? 'checked' : ''} style="width:24px;height:24px;margin-left:auto"></label></div>
      <p class="note">El saldo inicial es el dinero que la cuenta tenía al empezar a registrarla: no cuenta como ingreso del periodo. Desmarca «Disponibilidad inmediata» para depósitos a plazo, inversiones o fondos que no puedes usar ya.</p>
      <p class="neg" id="faE"></p><button class="btn pri" style="width:100%">Guardar</button>${!isNew ? '<div class="btns" style="justify-content:center;margin-top:10px"><button type="button" class="btn sm r" id="faX">Eliminar cuenta</button></div>' : ''}</form>`);
    $('#faT').onchange = e => { if (['plazo', 'inversion'].includes(e.target.value)) $('#faD').checked = false; };
    $('#faF').onsubmit = e => { e.preventDefault(); const n = $('#faN').value.trim(); if (!n) return $('#faE').textContent = 'Escribe el nombre de la cuenta.';
      const cur = ($('#faC').value.trim() || 'USD').toUpperCase(); if (!/^[A-Z]{3}$/.test(cur)) return $('#faE').textContent = 'La moneda debe ser un código de 3 letras (USD, EUR…).';
      const patch = { institution: $('#faI').value.trim(), name: n, type: $('#faT').value, currency: cur, initial: cents($('#faS').value), available: $('#faD').checked };
      if (isNew) { Object.assign(a, patch); addAccount(a, 'Cuenta'); } else editAccount(a, patch, 'Cuenta');
      if (cur !== 'USD' && !finCfg().fx[cur]) A.toast(`Configura el tipo de cambio de ${cur} en Configuración para sumarla a los totales.`);
      s.close(); commit('Cuenta guardada'); };
    if (!isNew) $('#faX').onclick = () => { if (C.movsOf(S(), a.id).length) return $('#faE').textContent = 'La cuenta tiene movimientos: no se puede eliminar.'; A.preBackup('eliminar una cuenta'); A.removeEntity('acc', a); s.close(); commit('Cuenta enviada a la papelera'); };
  }
  /** Conciliación: compara el saldo de la app con el del estado de cuenta real y, si lo autorizas, registra un ajuste. */
  function reconcile(a) {
    const t = today(), b = C.balAt(S(), a, t), card = C.isCard(a);
    const s = A.sheet('Conciliar ' + a.name, `<form id="rcF"><p class="note" style="margin-top:0">Saldo en la app al ${E(t)}: <b>${card ? 'deuda ' + $m(Math.max(0, -b)) : $m(b)}</b>.</p><div class="fg">${row(card ? 'Deuda según el banco' : 'Saldo según el banco', inp('rcV', '', { dec: 1, ph: '0,00' }))}${row('Fecha', inp('rcD', t, { type: 'date' }))}</div><div id="rcR" class="note"></div><p class="neg" id="rcE"></p><button class="btn pri" style="width:100%">Comparar</button></form>`);
    $('#rcF').onsubmit = e => { e.preventDefault(); const real = cents($('#rcV').value), d = $('#rcD').value; const app = C.balAt(S(), a, d); const target = card ? -real : real; const diff = target - app;
      if (!diff) { $('#rcR').innerHTML = '<b class="pos">Conciliada: los saldos coinciden.</b>'; return; }
      $('#rcR').innerHTML = `Diferencia de <b>${$m(Math.abs(diff))}</b> (${diff > 0 ? 'el banco muestra más a tu favor' : 'el banco muestra menos a tu favor'}). Revisa movimientos faltantes; si corresponde, registra un ajuste.<div class="btns" style="margin-top:8px"><button type="button" class="btn sm" id="rcA">Registrar ajuste de conciliación</button></div>`;
      $('#rcA').onclick = () => A.confirmBox(`Se registrará un ajuste de ${$m(Math.abs(diff))} como ${diff > 0 ? 'ingreso' : 'gasto'} «Ajuste de conciliación». ¿Continuar?`, 'Registrar', () => {
        const c = diff > 0 ? ensureCat('ingreso', ['Otros ingresos'], 'Ajustes de conciliación') : ensureCat('gasto', ['Otros'], 'Ajustes de conciliación');
        newMov({ date: d, type: diff > 0 ? 'ingreso' : 'gasto', amount: Math.abs(diff), catId: c.id, sub: 'Ajustes de conciliación', desc: 'Ajuste de conciliación · ' + a.name, accountId: a.id, link: { kind: 'conciliacion' } });
        s.close(); commit('Ajuste registrado'); }); };
  }

  /* ====================== TARJETAS DE CRÉDITO ====================== */
  const BRANDS = ['Visa', 'Mastercard', 'American Express', 'Diners Club', 'Discover', 'Otra'];
  const CARD_TYPES = ['Clásica', 'Oro', 'Platinum', 'Black', 'Signature', 'Infinite', 'Titanium', 'Empresarial', 'Otra'];
  M.views.tarjetas = () => {
    const v = $('#v-tarjetas'), t = today(), th = cfgFin().util, list = cards();
    const infos = list.map(a => C.cardInfo(S(), a, t)); const tot = C.cardTotals(S(), t);
    v.innerHTML = `<div class="kpis k3">${kpi('Deuda total en tarjetas', $m(tot.used), tot.used ? 'neg' : '')}${kpi('Cupo disponible', $m(tot.avail), '', 'No es dinero propio')}${kpi('Uso del cupo', pctS(tot.util))}</div>
      <div class="btns" style="margin-bottom:12px"><button class="btn pri" id="tcNew">Agregar tarjeta</button><button class="btn g" id="tcPay">Registrar pago</button><button class="btn" id="tcBuy">Registrar consumo</button>${list.length ? '<button class="btn" id="tcImp">Cargar estado de cuenta</button>' : ''}</div>
      <div class="legend"><span><i style="background:var(--green)"></i>Hasta ${th[0]}%</span><span><i style="background:var(--yellow)"></i>Hasta ${th[1]}%</span><span><i style="background:var(--orange)"></i>Hasta ${th[2]}%</span><span><i style="background:var(--red)"></i>Más de ${th[2]}%</span><span>Uso del cupo</span></div>
      <div class="grid2">${infos.map(i => cardFicha(i, th)).join('') || '<div class="card"><div class="empty">Agrega tus tarjetas: institución, cupo, fechas de corte y de pago. Nunca se piden números completos, claves ni CVV.</div></div>'}</div>`;
    $('#tcNew').onclick = () => cardForm(); $('#tcPay').onclick = () => cardPayForm(list.find(a => (a.card || {}).status !== 'cancelada'));
    $('#tcBuy').onclick = () => A.openForm({ type: 'gasto', accountId: (list.find(a => (a.card || {}).status === 'activa' || !(a.card || {}).status) || {}).id });
    const by = id => list.find(a => a.id === id);
    $$('[data-tc-ed]').forEach(b => b.onclick = () => cardForm(by(b.dataset.tcEd)));
    $$('[data-tc-imp]').forEach(b => b.onclick = () => window.MFIMP && MFIMP.open(by(b.dataset.tcImp)));
    if ($('#tcImp')) $('#tcImp').onclick = () => window.MFIMP && MFIMP.open(list.find(a => (a.card || {}).status !== 'cancelada'));
    $$('[data-tc-pay]').forEach(b => b.onclick = () => cardPayForm(by(b.dataset.tcPay)));
    $$('[data-tc-buy]').forEach(b => b.onclick = () => A.openForm({ type: 'gasto', accountId: b.dataset.tcBuy }));
    $$('[data-tc-st]').forEach(b => b.onclick = () => statementForm(by(b.dataset.tcSt)));
    $$('[data-tc-def]').forEach(b => b.onclick = () => deferredSheet(by(b.dataset.tcDef)));
    $$('[data-tc-his]').forEach(b => b.onclick = () => cardHistory(by(b.dataset.tcHis)));
    $$('[data-tc-rc]').forEach(b => b.onclick = () => reconcile(by(b.dataset.tcRc)));
  };
  function cardFicha(i, th) {
    const c = i.card, lv = C.utilLevel(i.util, th), st = c.status || 'activa';
    const cell = (l, v, cls = '') => `<div><span>${l}</span><b class="amt ${cls}">${v}</b></div>`;
    return `<div class="card ficha"><div class="fichaH"><div><b>${E(c.institution || 'Tarjeta')} · ${E(i.a.name)}</b><span class="mute">${E([c.brand, c.cardType].filter(Boolean).join(' '))}${c.currency && c.currency !== 'USD' ? ' · ' + E(c.currency) : ''} · ${E(st)}</span></div><span class="tag ${lv}">${pctS(i.util, 0)}</span></div>
      ${!c.limit ? '<p class="note" style="color:var(--orange)">Completa el cupo y las fechas de corte y pago en «Editar».</p>' : ''}
      ${meter(i.util, lv)}
      <div class="fgrid f4">${cell('Cupo disponible', $m(i.available))}${cell('Deuda', $m(i.debt), i.debt ? 'neg' : '')}${cell('Pago mínimo' + (i.minimoEstimado ? ' (est.)' : ''), $m(i.minimo))}${cell('Fecha de pago', E(i.nextPayDate) + (i.overdue ? ' · vencido' : ''), i.overdue ? 'neg' : '')}</div>
      ${i.favor ? `<p class="note pos">Saldo a favor: ${$m(i.favor)}</p>` : ''}
      <div class="btns"><button class="btn sm g" data-tc-pay="${E(i.a.id)}">Registrar pago</button><button class="btn sm" data-tc-buy="${E(i.a.id)}">Registrar consumo</button><button class="btn sm" data-tc-imp="${E(i.a.id)}">Cargar estado de cuenta</button><button class="btn sm" data-tc-ed="${E(i.a.id)}">Editar</button></div>
      <details class="more"><summary>Ver más detalles</summary>
      <div class="fgrid">${cell('Cupo total', $m(i.limit))}${cell('Valor facturado' + (i.facturadoManual ? '' : ' (calculado)'), $m(i.facturado))}${cell('Consumos no facturados', $m(i.noFacturado))}
      ${cell('Diferidos pendientes', $m(i.diferidoPendiente))}${cell('Intereses del año', $m(i.interesesAnio))}${cell('Exigible próximo estado', $m(i.exigibleProximo))}</div>
      ${c.statement && c.statement.source === 'import' ? `<p class="note">Último estado importado (${E(c.statement.importedAt || '')}): saldo ${c.statement.balance != null ? $m(c.statement.balance) : 'no detectado'} · mínimo ${c.statement.minimum != null ? $m(c.statement.minimum) : 'no detectado'} · pagar hasta ${E(c.statement.dueDate || 'no detectado')}</p>` : ''}${c.fixedFees ? `<p class="note">Cargos fijos: ${E(c.fixedFees)}</p>` : ''}
      <p class="note">Corte: ${E(i.lastCut)} · próximo corte ${E(i.nextCut)}${i.interesesDiferidos ? ' · intereses de diferidos por facturar ' + $m(i.interesesDiferidos) : ''}</p>
      <div class="btns"><button class="btn sm" data-tc-st="${E(i.a.id)}">Estado de cuenta</button><button class="btn sm" data-tc-def="${E(i.a.id)}">Diferidos (${i.deferred.length})</button><button class="btn sm" data-tc-his="${E(i.a.id)}">Historial de pagos</button><button class="btn sm" data-tc-rc="${E(i.a.id)}">Conciliar con el banco</button></div></details></div>`;
  }
  function cardForm(a) {
    const isNew = !a; const c = (a && a.card) || {};
    const debtNow = a ? Math.max(0, -C.balAt(S(), a, today())) : 0;
    const s = A.sheet(isNew ? 'Nueva tarjeta de crédito' : 'Editar tarjeta', `<form id="cfF"><p class="note" style="margin-top:0">No escribas el número de la tarjeta, claves ni el código de seguridad: la app no los necesita.</p><div class="fg">
      ${row('Institución financiera', inp('cfI', c.institution || '', { max: 60, list: 'bankList' }))}${row('Nombre de la tarjeta', inp('cfN', a ? a.name : '', { max: 60, ph: 'Visa Oro, Mastercard Black…' }))}
      ${row('Franquicia', sel('cfB', BRANDS.map(b => [b, b]), c.brand || 'Visa'))}${row('Tipo de tarjeta', sel('cfTy', CARD_TYPES.map(b => [b, b]), c.cardType || 'Clásica'))}${row('Moneda', inp('cfC', c.currency || a?.currency || 'USD', { max: 3 }))}
      ${row('Cupo total autorizado', inp('cfL', A.centsToInput(c.limit || 0), { dec: 1, ph: '0,00' }))}
      ${isNew ? row('Saldo utilizado hoy', inp('cfU', '', { dec: 1, ph: '0,00' })) : `<div class="fr"><span>Saldo utilizado</span><b class="amt" style="margin-left:auto">${$m(debtNow)}</b></div>`}
      <div class="fr"><span>Cupo disponible</span><b class="amt" id="cfA" style="margin-left:auto"></b></div>
      ${row('Día de corte', inp('cfK', c.cutDay || '', { dec: 1, ph: '1 a 31' }))}${row('Día máximo de pago', inp('cfP', c.payDay || '', { dec: 1, ph: '1 a 31' }))}
      ${row('Valor del último estado de cuenta', inp('cfS', c.statement ? A.centsToInput(c.statement.amount) : '', { dec: 1, ph: 'Opcional' }))}
      ${row('Pago mínimo del estado', inp('cfM', c.statement && c.statement.minimum != null ? A.centsToInput(c.statement.minimum) : '', { dec: 1, ph: 'Opcional' }))}
      ${row('Cuenta habitual de pago', sel('cfQ', [['', 'Elegir']].concat(finAccs().map(x => [x.id, x.name])), c.payAccountId || ''))}
      ${row('Estado', sel('cfE', [['activa', 'Activa'], ['inactiva', 'Inactiva'], ['cancelada', 'Cancelada']], c.status || 'activa'))}
      ${row('Tasa de interés anual (%)', inp('cfR', c.rate != null ? String(c.rate).replace('.', ',') : '', { dec: 1, ph: 'Para simulaciones' }))}
      ${row('Pago mínimo estimado (% del facturado)', inp('cfX', String(c.minPct ?? 10).replace('.', ','), { dec: 1 }))}
      ${row('Comisiones y cargos fijos', inp('cfFe', c.fixedFees || '', { max: 120, ph: 'Membresía, seguro de desgravamen… (opcional)' }))}</div>
      ${c.limitHist && c.limitHist.length ? `<div class="card"><h3 style="margin-top:0">Historial de cupo</h3>${c.limitHist.map(h => `<div class="note">${E(h.date)}: ${$m(h.from)} → ${$m(h.to)}</div>`).join('')}</div>` : ''}
      <p class="note">El saldo utilizado al registrar la tarjeta es tu deuda de partida: no se registra como gasto del periodo.</p>
      <p class="neg" id="cfErr"></p><button class="btn pri" style="width:100%">Guardar</button>${!isNew ? '<div class="btns" style="justify-content:center;margin-top:10px"><button type="button" class="btn sm r" id="cfX0">Eliminar tarjeta</button></div>' : ''}</form>`);
    const upd = () => { const L = cents($('#cfL').value), u = isNew ? cents($('#cfU').value) : debtNow; $('#cfA').textContent = $m(Math.max(0, L - u)); };
    $('#cfL').oninput = upd; if (isNew) $('#cfU').oninput = upd; upd();
    $('#cfF').onsubmit = e => { e.preventDefault();
      const name = $('#cfN').value.trim(); if (!name) return $('#cfErr').textContent = 'Escribe el nombre de la tarjeta.';
      const cut = parseInt($('#cfK').value, 10), pay = parseInt($('#cfP').value, 10);
      if (!(cut >= 1 && cut <= 31) || !(pay >= 1 && pay <= 31)) return $('#cfErr').textContent = 'Indica el día de corte y el día de pago (1 a 31).';
      if (/\d{12,}/.test(name + $('#cfI').value)) return $('#cfErr').textContent = 'Por seguridad no escribas el número de la tarjeta.';
      const L = cents($('#cfL').value), rate = parseFloat(($('#cfR').value || '').replace(',', '.')), mp = parseFloat(($('#cfX').value || '10').replace(',', '.'));
      const cur = ($('#cfC').value.trim() || 'USD').toUpperCase();
      const card = { ...c, institution: $('#cfI').value.trim(), brand: $('#cfB').value, cardType: $('#cfTy').value, fixedFees: $('#cfFe').value.trim(), currency: cur, limit: L, cutDay: cut, payDay: pay, payAccountId: $('#cfQ').value, status: $('#cfE').value, rate: isFinite(rate) ? rate : null, minPct: isFinite(mp) ? mp : 10 };
      card.limitHist = (c.limitHist || []).slice(); if (!isNew && c.limit !== L) card.limitHist.push({ date: today(), from: c.limit || 0, to: L });
      const stV = $('#cfS').value.trim(); if (stV) { const tmp = { ...card }; card.statement = { cut: C.cutDate(tmp, today()), amount: cents(stV), minimum: $('#cfM').value.trim() ? cents($('#cfM').value) : null }; } else delete card.statement;
      if (isNew) { const used = cents($('#cfU').value); addAccount({ id: A.uid(), name, type: 'credito', initial: -Math.abs(used), currency: cur, card }, 'Tarjeta'); }
      else editAccount(a, { name, currency: cur, card }, 'Tarjeta');
      s.close(); commit('Tarjeta guardada'); };
    if (!isNew) $('#cfX0').onclick = () => { if (C.movsOf(S(), a.id).length) return $('#cfErr').textContent = 'La tarjeta tiene movimientos: márcala como «Cancelada» en lugar de eliminarla.'; A.preBackup('eliminar una tarjeta'); A.removeEntity('acc', a); s.close(); commit('Tarjeta enviada a la papelera'); };
  }
  function statementForm(a) {
    const c = a.card || {}, i = C.cardInfo(S(), a, today());
    const s = A.sheet('Estado de cuenta · ' + a.name, `<form id="stF"><p class="note" style="margin-top:0">Corte del ${E(i.lastCut)}. Valor calculado por la app: <b>${$m(Math.max(0, i.facturado))}</b>. Si tienes el estado del banco, escribe sus valores para usarlos.</p><div class="fg">${row('Valor total del estado', inp('stA', c.statement && c.statement.cut === i.lastCut ? A.centsToInput(c.statement.amount) : '', { dec: 1 }))}${row('Pago mínimo', inp('stM', c.statement && c.statement.cut === i.lastCut && c.statement.minimum != null ? A.centsToInput(c.statement.minimum) : '', { dec: 1 }))}</div><button class="btn pri" style="width:100%">Guardar</button><button type="button" class="btn" id="stX" style="width:100%;margin-top:8px">Usar el valor calculado</button></form>`);
    $('#stF').onsubmit = e => { e.preventDefault(); const card = { ...c, statement: { cut: i.lastCut, amount: cents($('#stA').value), minimum: $('#stM').value.trim() ? cents($('#stM').value) : null } }; editAccount(a, { card }, 'Tarjeta'); s.close(); commit('Estado de cuenta guardado'); };
    $('#stX').onclick = () => { const card = { ...c }; delete card.statement; editAccount(a, { card }, 'Tarjeta'); s.close(); commit(); };
  }
  function cardPayForm(a) {
    if (!cards().length) return A.toast('Primero agrega una tarjeta.');
    a = a || cards()[0]; const i = C.cardInfo(S(), a, today());
    const s = A.sheet('Registrar pago de tarjeta', `<form id="cpF"><div class="fg">${row('Tarjeta', sel('cpT', cards().map(x => [x.id, x.name]), a.id))}${row('Fecha del pago', inp('cpD', today(), { type: 'date' }))}
      ${row('Tipo de pago', sel('cpK', [['total', 'Total del estado'], ['minimo', 'Mínimo'], ['parcial', 'Parcial'], ['anticipado', 'Anticipado']], i.pendienteEstado ? 'total' : 'parcial'))}
      ${row('Valor pagado', inp('cpV', A.centsToInput(i.pendienteEstado), { dec: 1 }))}${row('Desde la cuenta', sel('cpA', finAccs().map(x => [x.id, x.name]), (a.card || {}).payAccountId || (finAccs().find(C.isLiquid) || {}).id))}
      ${row('Observaciones', inp('cpO', '', { max: 200 }))}</div>
      <details class="more"><summary>Costos bancarios (opcional)</summary><div class="fg">${row('Comisión bancaria', inp('cpFc', '', { dec: 1, ph: '0,00' }))}${row('IVA de la comisión', inp('cpFi', '', { dec: 1, ph: '0,00' }))}${row('Otros cargos', inp('cpFo', '', { dec: 1, ph: '0,00' }))}</div></details><div class="note" id="cpTot"></div><div class="note" id="cpI"></div>
      <p class="note">El pago reduce la deuda y el saldo de la cuenta. No se registra como gasto: los consumos ya se registraron cuando compraste.</p><p class="neg" id="cpE"></p><button class="btn pri" style="width:100%">Registrar pago</button></form>`);
    const info = () => { const x = C.cardInfo(S(), accs().find(y => y.id === $('#cpT').value), today()); $('#cpI').innerHTML = `Deuda total ${$m(x.debt)} · pendiente del estado ${$m(x.pendienteEstado)} · mínimo ${$m(x.minimo)}`; return x; };
    const fill = () => { const x = info(), k = $('#cpK').value; if (k === 'total') $('#cpV').value = A.centsToInput(x.pendienteEstado); if (k === 'minimo') $('#cpV').value = A.centsToInput(x.minimo); };
    $('#cpT').onchange = fill; $('#cpK').onchange = fill; info();
    const tot = () => { const f = ['#cpFc', '#cpFi', '#cpFo'].reduce((x, q) => x + cents($(q).value || '0'), 0); $('#cpTot').innerHTML = f ? `Pago ${$m(cents($('#cpV').value))} + costos ${$m(f)} = <b>Total debitado ${$m(cents($('#cpV').value) + f)}</b>` : ''; };
    ['#cpV', '#cpFc', '#cpFi', '#cpFo'].forEach(q => $(q).addEventListener('input', tot));
    $('#cpF').onsubmit = e => { e.preventDefault(); const v = cents($('#cpV').value), card = accs().find(y => y.id === $('#cpT').value), from = $('#cpA').value;
      if (v <= 0) return $('#cpE').textContent = 'Escribe un valor mayor que cero.'; if (!from) return $('#cpE').textContent = 'Elige la cuenta de origen.';
      const k = $('#cpK').value, kl = { total: 'total', minimo: 'mínimo', parcial: 'parcial', anticipado: 'anticipado' }[k];
      A.preBackup('registrar un pago de tarjeta');
      const pm = newMov({ date: $('#cpD').value, type: 'transferencia', amount: v, accountId: from, toAccountId: card.id, desc: `Pago ${card.name} (${kl})`, notes: $('#cpO').value.trim(), method: 'Pago de tarjeta', link: { kind: 'cardpay', id: card.id, payType: k } });
      const fc = cents($('#cpFc').value || '0'), fi = cents($('#cpFi').value || '0'), fo = cents($('#cpFo').value || '0');
      A.syncChildren(pm, 'fee', [fc && { part: 'comision', type: 'gasto', amount: fc, catId: finCat('Comisiones bancarias').id, sub: 'Comisiones bancarias', desc: 'Comisión bancaria · ' + pm.desc }, fi && { part: 'iva', type: 'gasto', amount: fi, catId: ensureCat('gasto', ['Impuestos'], 'IVA de comisiones bancarias').id, sub: 'IVA de comisiones bancarias', desc: 'IVA de la comisión · ' + pm.desc }, fo && { part: 'otros', type: 'gasto', amount: fo, catId: finCat('Otros cargos bancarios').id, sub: 'Otros cargos bancarios', desc: 'Otros cargos bancarios · ' + pm.desc }].filter(Boolean));
      s.close(); commit('Pago registrado'); };
  }
  function deferredSheet(a) {
    const i = C.cardInfo(S(), a, today()), t = today();
    const s = A.sheet('Compras diferidas · ' + a.name, i.deferred.length ? i.deferred.map(d => { const R = d.rows, paid = R.filter(r => r.date <= t), pend = R.filter(r => r.date > t);
      return `<div class="card"><h2>${E(d.m.desc || 'Compra diferida')} <small>${E(C.CARD_KINDS[d.m.card.kind])}</small></h2><div class="fgrid">
        <div><span>Valor original</span><b class="amt">${$m(d.m.amount)}</b></div><div><span>Fecha de compra</span><b>${E(d.m.date)}</b></div><div><span>Cuotas</span><b>${R.length}</b></div>
        <div><span>Tasa anual</span><b>${num(d.m.card.rate || 0, 2)}%</b></div><div><span>Cuota mensual</span><b class="amt">${$m(R[0] ? R[0].total : 0)}</b></div><div><span>Cuotas facturadas</span><b>${paid.length}</b></div>
        <div><span>Cuotas pendientes</span><b>${pend.length}</b></div><div><span>Capital pendiente</span><b class="amt">${$m(pend.reduce((x, r) => x + r.capital, 0))}</b></div><div><span>Intereses pendientes</span><b class="amt">${$m(pend.reduce((x, r) => x + r.interest, 0))}</b></div>
        <div><span>Finaliza</span><b>${E(R.length ? R[R.length - 1].date : '—')}</b></div></div>
        <details><summary class="link">Ver cronograma</summary><table class="bt"><thead><tr><th>N.º</th><th>Corte</th><th>Capital</th><th>Interés</th><th>Cuota</th><th>Saldo</th></tr></thead><tbody>${R.map(r => `<tr${r.date <= t ? ' class="mute"' : ''}><td>${r.n}</td><td>${E(r.date)}</td><td class="amt">${$m(r.capital)}</td><td class="amt">${$m(r.interest)}</td><td class="amt">${$m(r.total)}</td><td class="amt">${$m(r.end)}</td></tr>`).join('')}</tbody></table></details>
        ${d.m.card.kind === 'diferido_con' ? `<p class="note">Los intereses de cada cuota se reconocen como gasto cuando el banco los cobra: usa «Registrar intereses» al recibir el estado.</p><button class="btn sm" data-int="${E(d.m.id)}">Registrar intereses de la cuota actual</button>` : ''}</div>`; }).join('') : '<div class="empty">No hay compras diferidas en esta tarjeta.</div>');
    s.el.querySelectorAll('[data-int]').forEach(b => b.onclick = () => { const d = i.deferred.find(x => x.m.id === b.dataset.int); const r = d.rows.filter(x => x.date <= t).pop() || d.rows[0]; s.close();
      const c = finCat('Intereses'); A.openForm({ type: 'gasto', accountId: a.id, amount: r.interest, catId: c.id, sub: 'Intereses', desc: 'Intereses diferido · ' + (d.m.desc || ''), card: { kind: 'interes' }, fix: 'F', nat: 'N' }, { dup: true }); });
  }
  function cardHistory(a) {
    const s = A.sheet('Historial · ' + a.name, `<div class="filters" style="margin-bottom:10px"><label>Desde<input class="in" type="date" id="chA" value="${A.addMonths(today().slice(0, 7), -2)}-01"></label><label>Hasta<input class="in" type="date" id="chB" value="${today()}"></label><label>Categoría<select class="in" id="chC"><option value="">Todas</option>${S().cfg.cats.filter(c => c.kind === 'gasto').map(c => `<option value="${E(c.id)}">${E(c.name)}</option>`).join('')}</select></label><label>Establecimiento<input class="in" id="chQ" type="search" placeholder="Buscar"></label></div><div id="chL"></div>`);
    const draw = () => { const a1 = $('#chA').value, b1 = $('#chB').value, cq = $('#chC').value, q = $('#chQ').value.trim().toLowerCase();
      const L = C.movsOf(S(), a.id).filter(m => m.date >= a1 && m.date <= b1 && (!cq || m.catId === cq) && (!q || (m.desc || '').toLowerCase().includes(q))).sort((x, y) => y.date.localeCompare(x.date));
      const cons = L.filter(m => m.accountId === a.id), pays = L.filter(m => m.toAccountId === a.id);
      $('#chL').innerHTML = `<div class="sumbar"><div><span>Consumos y cargos</span><b class="neg amt">${$m(cons.reduce((x, m) => x + (m.type === 'ingreso' ? -m.amount : m.amount), 0))}</b></div><div><span>Pagos</span><b class="pos amt">${$m(pays.reduce((x, m) => x + m.amount, 0))}</b></div><div><span>Movimientos</span><b>${L.length}</b></div></div>` + (L.map(m => A.movRow(m).replace('</b><span>', `</b><span>${E(m.date)} · ${m.card ? E(C.CARD_KINDS[m.card.kind] || '') + ' · ' : ''}`)).join('') || '<div class="empty">Sin movimientos en el periodo.</div>');
      $('#chL').querySelectorAll('[data-mov]').forEach(b => b.onclick = ev => { ev.stopPropagation(); s.close(); A.openForm(S().movs.find(m => m.id === b.dataset.mov)); }); };
    ['#chA', '#chB', '#chC'].forEach(q => $(q).onchange = draw); $('#chQ').oninput = draw; draw();
  }

  /* ====================== CRÉDITOS Y DEUDAS ====================== */
  let crTab = 'lista';
  M.views.creditos = () => {
    const v = $('#v-creditos'), t = today(); const L = loans().map(a => C.loanInfo(S(), a, t));
    const tot = L.reduce((x, i) => x + i.balance, 0), cuota = L.reduce((x, i) => x + i.monthlyPayment, 0), intP = L.reduce((x, i) => x + i.interestPending, 0), venc = L.reduce((x, i) => x + i.overdue, 0);
    const next = L.filter(i => i.next).sort((x, y) => x.next.date.localeCompare(y.next.date))[0];
    v.innerHTML = subSeg('crSeg', [['lista', 'Créditos']], crTab = 'lista') + `<div id="crBody"></div>`;
    $$('#crSeg button').forEach(b => b.onclick = () => { crTab = b.dataset.k; M.views.creditos(); });
    const body = $('#crBody');
    if (crTab === 'lista') {
      body.innerHTML = `<div class="kpis k4">${kpi('Saldo pendiente total', $m(tot), tot ? 'neg' : '')}${kpi('Cuotas del mes', $m(cuota))}${kpi('Intereses por pagar (estimado)', $m(intP))}${kpi('Próximo vencimiento', next ? E(next.next.date) : '—')}</div>
        ${venc ? `<div class="alert"><i style="background:var(--red)"></i><span><b>Cuotas vencidas sin pago: ${$m(venc)}</b>. Regístralas con «Registrar pago».</span></div>` : ''}
        <div class="btns" style="margin-bottom:12px"><button class="btn pri" id="lnNew">Agregar crédito o deuda</button></div>
        ${L.map(loanCard).join('') || '<div class="card"><div class="empty">Registra tus créditos vigentes con su saldo actual: no necesitas reconstruir los pagos anteriores.</div></div>'}
        <div class="card"><h2>Préstamos que otorgaste <small>cuentas por cobrar</small></h2>${(() => { const I = cxcs().map(a => C.cxcInfo(S(), a, t)).filter(i => i.balance > 0); return I.length ? I.map(i => `<div class="row" style="cursor:default"><span class="t"><b>${E(i.X.debtor || i.a.name)}</b><span>${E(i.status)}${i.next ? ' · próximo cobro ' + E(i.next.date) : ''}</span></span><b class="amt">${$m(i.balance)}</b></div>`).join('') + `<p class="note">Total por cobrar ${$m(I.reduce((x, i) => x + i.balance, 0))}. Prestar dinero no es gasto; recuperar el capital no es ingreso (los intereses sí).</p>` : '<p class="note" style="margin-top:0">No tienes préstamos otorgados con saldo pendiente.</p>'; })()}
        <div class="btns"><button class="btn sm" id="lnGive">Prestar dinero</button><button class="btn sm" data-nav="cxc">Ver cuentas por cobrar</button></div></div>`;
      $('#lnGive').onclick = () => cxcForm();
      $('#lnNew').onclick = () => loanForm();
      const by = id => loans().find(a => a.id === id);
      $$('[data-ln-pay]').forEach(b => b.onclick = () => loanPayForm(by(b.dataset.lnPay)));
      $$('[data-ln-am]').forEach(b => b.onclick = () => amortSheet(by(b.dataset.lnAm)));
      $$('[data-ln-ed]').forEach(b => b.onclick = () => loanForm(by(b.dataset.lnEd)));
      $$('[data-ln-his]').forEach(b => b.onclick = () => loanHistory(by(b.dataset.lnHis)));
    } else if (crTab === 'clasif') body.innerHTML = classifHtml(t);
    else strategyView(body, t);
  };
  function loanCard(i) {
    const L = i.L; const prog = L.original ? Math.min(1, 1 - i.balance / L.original) : null;
    return `<div class="card"><h2>${E(i.a.name)} <small>${E(C.LOAN_KINDS[L.kind] || '')} · ${E(L.creditor || '')}</small></h2>
      ${prog != null ? `<div class="meter" style="height:10px"><i style="width:${prog * 100}%;background:var(--green)"></i></div><p class="note">${pctS(prog, 0)} del valor original pagado</p>` : ''}
      <div class="fgrid"><div><span>Saldo pendiente</span><b class="amt neg">${$m(i.balance)}</b></div><div><span>Valor original</span><b class="amt">${$m(L.original || 0)}</b></div><div><span>Tasa</span><b>${num(L.rate || 0, 2)}% ${L.rateType === 'efectiva' ? 'efectiva' : 'nominal'}</b></div>
      <div><span>Próxima cuota</span><b class="amt">${i.next ? $m(i.next.total) : '—'}</b></div><div><span>Vence</span><b class="${i.overdueCount ? 'neg' : ''}">${i.next ? E(i.next.date) : '—'}${i.overdueCount ? ' · ' + i.overdueCount + ' vencida(s)' : ''}</b></div><div><span>Cuotas restantes</span><b>${i.remaining}</b></div>
      <div><span>Fecha de vencimiento</span><b>${E(L.maturity || i.endDate || '—')}</b></div><div><span>Intereses por pagar</span><b class="amt">${$m(i.interestPending)}</b></div><div><span>Sistema</span><b>${E({ frances: 'Francés', aleman: 'Alemán', personalizado: 'Personalizado' }[L.system || 'frances'])}</b></div></div>
      <div class="btns" style="margin-top:8px"><button class="btn sm g" data-ln-pay="${E(i.a.id)}">Registrar pago</button><button class="btn sm" data-ln-am="${E(i.a.id)}">Tabla de amortización</button><button class="btn sm" data-ln-his="${E(i.a.id)}">Pagos (${i.pays.length})</button><button class="btn sm" data-ln-ed="${E(i.a.id)}">Editar</button></div></div>`;
  }
  function loanForm(a) {
    const isNew = !a; const L = (a && a.loan) || { kind: 'bancario', system: 'frances', rateType: 'nominal', priority: 3, extraMode: 'cuota' };
    const bal = a ? Math.max(0, -C.balAt(S(), a, today())) : 0;
    const s = A.sheet(isNew ? 'Nuevo crédito o deuda' : 'Editar crédito', `<form id="lnF"><div class="fg">
      ${row('Nombre del crédito', inp('lnN', a ? a.name : '', { max: 60 }))}${row('Institución o persona acreedora', inp('lnC', L.creditor || '', { max: 60, list: 'bankList', ph: 'Banco o nombre de la persona' }))}${row('Tipo de crédito', sel('lnK', Object.entries(C.LOAN_KINDS), L.kind))}
      ${row('Valor original del préstamo', inp('lnO', A.centsToInput(L.original || 0), { dec: 1 }))}
      ${isNew ? row('Saldo pendiente actual', inp('lnB', '', { dec: 1, ph: 'Lo que debes hoy' })) : `<div class="fr"><span>Saldo pendiente</span><b class="amt" style="margin-left:auto">${$m(bal)}</b></div>`}
      ${row('Fecha de inicio (desembolso)', inp('lnD', L.disburseDate || today(), { type: 'date' }))}${row('Fecha de vencimiento', inp('lnMt', L.maturity || '', { type: 'date' }))}${row('Tasa de interés anual (%)', inp('lnR', L.rate != null ? String(L.rate).replace('.', ',') : '', { dec: 1 }))}
      ${row('Tipo de tasa', sel('lnRT', [['nominal', 'Nominal'], ['efectiva', 'Efectiva']], L.rateType))}${row('Plazo total (meses)', inp('lnT', L.term || '', { dec: 1 }))}
      ${row('Sistema de amortización', sel('lnS', [['frances', 'Francés (cuota fija)'], ['aleman', 'Alemán (capital fijo)'], ['personalizado', 'Cronograma del banco']], L.system))}
      ${row('Cuota mensual', inp('lnP', L.payment ? A.centsToInput(L.payment) : '', { dec: 1, ph: 'Se calcula si la dejas vacía' }))}
      ${row('Fecha de la próxima cuota', inp('lnF1', L.firstDue || A.addMonths(today().slice(0, 7), 1) + today().slice(7), { type: 'date' }))}
      ${row('Cuotas ya pagadas', inp('lnPB', L.paidBefore ?? 0, { dec: 1 }))}${row('Cuotas pendientes', inp('lnPN', L.pending ?? '', { dec: 1 }))}
      ${row('Seguro mensual', inp('lnIn', L.insurance ? A.centsToInput(L.insurance) : '', { dec: 1 }))}${row('Otros cargos mensuales', inp('lnOt', L.otherFees ? A.centsToInput(L.otherFees) : '', { dec: 1 }))}
      ${row('Garantía', inp('lnG', L.guarantee || '', { max: 100, ph: 'Si aplica' }))}${row('Finalidad', inp('lnFi', L.purpose || '', { max: 100 }))}
      ${row('Prioridad de pago (1 = máxima)', sel('lnPr', [1, 2, 3, 4, 5].map(x => [x, x]), L.priority || 3))}${row('Abonos extraordinarios', sel('lnEx', [['cuota', 'Reducen la cuota'], ['plazo', 'Reducen el plazo']], L.extraMode || 'cuota'))}
      ${row('Cuenta habitual de pago', sel('lnA', [['', 'Elegir']].concat(finAccs().map(x => [x.id, x.name])), L.payAccountId || ''))}
      ${isNew ? row('Origen', sel('lnNw', [['vigente', 'Crédito vigente (ya tengo la deuda)'], ['nuevo', 'Desembolso nuevo: registrar la entrada de dinero']], 'vigente')) : ''}</div>
      <div id="lnCu" hidden><div class="lblS">Cronograma del banco: una cuota por línea con «fecha; capital; interés; seguro; otros»</div><textarea class="in" id="lnCT" rows="6" placeholder="2027-01-15; 210,50; 48,20; 5,00; 0">${E((L.custom || []).map(r => [r.date, A.centsToInput(r.capital), A.centsToInput(r.interest || 0), A.centsToInput(r.insurance || 0), A.centsToInput(r.other || 0)].join('; ')).join('\n'))}</textarea></div>
      <div class="note" id="lnPrev"></div><p class="note">El saldo de un crédito vigente no se registra como ingreso. Un desembolso nuevo aumenta tu efectivo y tu deuda, pero tampoco es un ingreso.</p>
      <p class="neg" id="lnE"></p><button class="btn pri" style="width:100%">Guardar</button>${!isNew ? '<div class="btns" style="justify-content:center;margin-top:10px"><button type="button" class="btn sm r" id="lnX">Eliminar crédito</button></div>' : ''}</form>`);
    const prev = () => { $('#lnCu').hidden = $('#lnS').value !== 'personalizado'; const P = isNew ? cents($('#lnB').value) : bal, r = C.monthlyRate(parseFloat(($('#lnR').value || '0').replace(',', '.')), $('#lnRT').value), n = parseInt($('#lnPN').value, 10) || 0; if (P && n) $('#lnPrev').textContent = `Cuota estimada (francés): ${$m(C.annuity(P, r, n))} + seguros y cargos.`; };
    ['#lnS', '#lnR', '#lnRT', '#lnPN'].forEach(q => $(q).oninput = $(q).onchange = prev); if (isNew) $('#lnB').oninput = prev; prev();
    $('#lnF').onsubmit = e => { e.preventDefault(); const name = $('#lnN').value.trim(); if (!name) return $('#lnE').textContent = 'Escribe el nombre del crédito.';
      const rate = parseFloat(($('#lnR').value || '0').replace(',', '.')); const pend = parseInt($('#lnPN').value, 10), term = parseInt($('#lnT').value, 10), paidB = parseInt($('#lnPB').value, 10) || 0;
      let custom = null; if ($('#lnS').value === 'personalizado') { try { custom = $('#lnCT').value.split('\n').map(x => x.trim()).filter(Boolean).map(line => { const p = line.split(';').map(x => x.trim()); if (!/^\d{4}-\d{2}-\d{2}$/.test(p[0])) throw 0; return { date: p[0], capital: cents(p[1]), interest: cents(p[2] || '0'), insurance: cents(p[3] || '0'), other: cents(p[4] || '0') }; }); if (!custom.length) throw 0; } catch (x) { return $('#lnE').textContent = 'Revisa el cronograma: cada línea debe empezar con una fecha AAAA-MM-DD.'; } }
      else if (!(pend > 0)) return $('#lnE').textContent = 'Indica cuántas cuotas faltan por pagar.';
      const B = isNew ? cents($('#lnB').value) : bal; if (isNew && B <= 0) return $('#lnE').textContent = 'Indica el saldo pendiente.';
      const loan = { ...L, creditor: $('#lnC').value.trim(), kind: $('#lnK').value, original: cents($('#lnO').value) || B, disburseDate: $('#lnD').value, rate: isFinite(rate) ? rate : 0, rateType: $('#lnRT').value, term: term || (pend + paidB), system: $('#lnS').value, payment: $('#lnP').value.trim() ? cents($('#lnP').value) : null, firstDue: $('#lnF1').value, paidBefore: paidB, pending: pend || (custom ? custom.length : 0), insurance: cents($('#lnIn').value || '0'), otherFees: cents($('#lnOt').value || '0'), guarantee: $('#lnG').value.trim(), purpose: $('#lnFi').value.trim(), priority: +$('#lnPr').value, extraMode: $('#lnEx').value, payAccountId: $('#lnA').value, custom, maturity: $('#lnMt').value };
      if (isNew) { loan.balanceStart = B; loan.regDate = today(); const nuevo = $('#lnNw').value === 'nuevo'; const acc0 = { id: A.uid(), name, type: 'prestamo', initial: nuevo ? 0 : -B, currency: 'USD', loan };
        if (nuevo && !loan.payAccountId) return $('#lnE').textContent = 'Elige la cuenta donde recibiste el dinero (cuenta habitual de pago).';
        A.preBackup('registrar un crédito'); addAccount(acc0, 'Crédito');
        if (nuevo) newMov({ date: loan.disburseDate, type: 'transferencia', amount: B, accountId: acc0.id, toAccountId: loan.payAccountId, desc: 'Desembolso · ' + name, method: 'Préstamo recibido', link: { kind: 'loandisb', id: acc0.id } }); }
      else editAccount(a, { name, loan }, 'Crédito');
      s.close(); commit('Crédito guardado'); };
    if (!isNew) $('#lnX').onclick = () => { if (C.movsOf(S(), a.id).length) return $('#lnE').textContent = 'El crédito tiene pagos registrados: elimínalos primero o déjalo con saldo cero.'; A.preBackup('eliminar un crédito'); A.removeEntity('acc', a); s.close(); commit('Crédito enviado a la papelera'); };
  }
  function loanPayForm(a) {
    const i = C.loanInfo(S(), a, today()), r = i.next || { capital: 0, interest: 0, insurance: 0, other: 0 };
    const s = A.sheet('Pago · ' + a.name, `<form id="lpF"><div class="fg">${row('Fecha', inp('lpD', today(), { type: 'date' }))}${row('Tipo de pago', sel('lpK', [['ordinario', 'Cuota ordinaria'], ['parcial', 'Pago parcial'], ['extraordinario', 'Abono extraordinario a capital'], ['anticipado', 'Cancelación anticipada']], 'ordinario'))}
      ${row('Desde la cuenta', sel('lpA', finAccs().map(x => [x.id, x.name]), (a.loan || {}).payAccountId || (finAccs().find(C.isLiquid) || {}).id))}
      ${row('Abono a capital', inp('lpC', A.centsToInput(r.capital), { dec: 1 }))}${row('Intereses', inp('lpI', A.centsToInput(r.interest), { dec: 1 }))}${row('Seguros', inp('lpS', A.centsToInput(r.insurance), { dec: 1 }))}
      ${row('Comisiones', inp('lpO', A.centsToInput(r.other), { dec: 1 }))}${row('Intereses por mora', inp('lpM', '', { dec: 1 }))}${row('Observaciones', inp('lpN', '', { max: 200 }))}</div>
      <div class="note" id="lpT"></div><p class="note">El capital reduce la deuda (no es gasto). Intereses, seguros, comisiones y mora se registran como gastos financieros.</p><p class="neg" id="lpE"></p><button class="btn pri" style="width:100%">Registrar pago</button></form>`);
    const tot = () => { const v = ['#lpC', '#lpI', '#lpS', '#lpO', '#lpM'].reduce((x, q) => x + cents($(q).value || '0'), 0); $('#lpT').innerHTML = `Total del pago: <b>${$m(v)}</b> · saldo pendiente ${$m(i.balance)}`; return v; };
    $$('#lpF input').forEach(x => x.oninput = tot); tot();
    $('#lpK').onchange = e => { const k = e.target.value; if (k === 'anticipado') { $('#lpC').value = A.centsToInput(i.balance); } else if (k === 'extraordinario') { ['#lpI', '#lpS', '#lpO'].forEach(q => $(q).value = ''); } else { $('#lpC').value = A.centsToInput(r.capital); $('#lpI').value = A.centsToInput(r.interest); $('#lpS').value = A.centsToInput(r.insurance); $('#lpO').value = A.centsToInput(r.other); } tot(); };
    $('#lpF').onsubmit = e => { e.preventDefault(); const parts = { capital: cents($('#lpC').value || '0'), interes: cents($('#lpI').value || '0'), seguro: cents($('#lpS').value || '0'), comision: cents($('#lpO').value || '0'), mora: cents($('#lpM').value || '0') };
      const total = Object.values(parts).reduce((x, y) => x + y, 0); if (total <= 0) return $('#lpE').textContent = 'Escribe al menos un valor.';
      if (parts.capital > i.balance) return $('#lpE').textContent = `El abono a capital supera el saldo pendiente (${$m(i.balance)}).`;
      const from = $('#lpA').value; if (!from) return $('#lpE').textContent = 'Elige la cuenta.';
      A.preBackup('registrar un pago de crédito');
      const payId = A.uid(), k = $('#lpK').value, d = $('#lpD').value, notes = $('#lpN').value.trim(), base = { date: d, accountId: from, notes, method: 'Pago de crédito', fix: 'F', nat: 'N' };
      const lk = part => ({ kind: 'loanpay', id: a.id, payId, payType: k, part });
      if (parts.capital) newMov({ ...base, type: 'transferencia', amount: parts.capital, toAccountId: a.id, desc: 'Abono a capital · ' + a.name, link: lk('capital') });
      const sub = { interes: 'Intereses', seguro: 'Seguros de deuda', comision: 'Comisiones', mora: 'Intereses por mora' };
      for (const p of ['interes', 'seguro', 'comision', 'mora']) if (parts[p]) { const c = finCat(sub[p]); newMov({ ...base, type: 'gasto', amount: parts[p], catId: c.id, sub: sub[p], desc: sub[p] + ' · ' + a.name, link: lk(p) }); }
      s.close(); commit('Pago registrado'); };
  }
  function amortSheet(a) {
    const i = C.loanInfo(S(), a, today());
    const hist = i.pays.map((p, k) => `<tr class="mute"><td>${k + 1}</td><td>${E(p.date)}</td><td class="amt">—</td><td class="amt">${$m(p.capital)}</td><td class="amt">${$m(p.interest + p.mora)}</td><td class="amt">${$m(p.insurance + p.fee)}</td><td class="amt">${$m(p.total)}</td><td class="amt">—</td><td>Pagada (${E(p.payType)})</td></tr>`).join('');
    const proj = i.rows.map(r => `<tr><td>${i.pays.length + r.n}</td><td>${E(r.date)}</td><td class="amt">${$m(r.start)}</td><td class="amt">${$m(r.capital)}</td><td class="amt">${$m(r.interest)}</td><td class="amt">${$m(r.insurance + r.other)}</td><td class="amt">${$m(r.total)}</td><td class="amt">${$m(r.end)}</td><td class="${r.status === 'Vencida' ? 'neg' : ''}">${r.status}</td></tr>`).join('');
    A.sheet('Tabla de amortización · ' + a.name, `<p class="note" style="margin-top:0">Saldo actual ${$m(i.balance)} · ${i.rows.length} cuotas restantes · tasa mensual ${num(i.r * 100, 4)}%${(a.loan || {}).paidBefore ? ' · ' + a.loan.paidBefore + ' cuotas pagadas antes de registrar el crédito' : ''}. Las filas grises son pagos registrados; el resto, la proyección desde el saldo actual.</p><div class="scroll"><table class="bt amort"><thead><tr><th>N.º</th><th>Vence</th><th>Saldo inicial</th><th>Capital</th><th>Intereses</th><th>Seguros y otros</th><th>Cuota</th><th>Saldo</th><th>Estado</th></tr></thead><tbody>${hist}${proj}</tbody></table></div>`);
  }
  function loanHistory(a) {
    const i = C.loanInfo(S(), a, today());
    const s = A.sheet('Pagos · ' + a.name, i.pays.length ? i.pays.slice().reverse().map(p => `<div class="row" style="cursor:default"><span class="t"><b>${E(p.date)} · ${E(p.payType)}</b><span>Capital ${$m(p.capital)} · intereses ${$m(p.interest)} · seguros ${$m(p.insurance)} · comisiones ${$m(p.fee)}${p.mora ? ' · mora ' + $m(p.mora) : ''}</span></span><b class="amt">${$m(p.total)}</b><button class="btn sm" data-del="${E(p.payId)}">Eliminar</button></div>`).join('') : '<div class="empty">Aún no hay pagos registrados.</div>');
    s.el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { const p = i.pays.find(x => x.payId === b.dataset.del); s.close(); deletePayGroup(p.movs.map(m => m.id), 'este pago'); });
  }
  function debtList(t) {
    const out = [];
    for (const a of loans()) { const i = C.loanInfo(S(), a, t); if (i.balance <= 0) continue; const L = i.L; out.push({ id: a.id, name: a.name, kind: C.LOAN_KINDS[L.kind] || 'Crédito', balance: i.balance, rate: L.rateType === 'efectiva' ? (Math.pow(1 + (L.rate || 0) / 100, 1 / 12) - 1) * 1200 : (L.rate || 0), minPay: Math.max(1, (i.next ? i.next.capital + i.next.interest : i.balance)), term: i.rows.length <= 12 ? 'Corto plazo' : 'Largo plazo', cost: i.interestPending, purpose: L.purpose || '—', priority: L.priority || 3, status: i.overdueCount ? 'Vencida' : 'Al día', guarantee: L.guarantee ? 'Sí' : 'No' }); }
    for (const a of cards()) { const i = C.cardInfo(S(), a, t); if (i.debt <= 0) continue; const c = a.card || {}; out.push({ id: a.id, name: a.name, kind: 'Tarjeta de crédito', balance: i.debt, rate: c.rate || 0, noRate: c.rate == null, minPay: Math.max(2500, Math.round(i.debt * (c.minPct ?? 10) / 100)), term: 'Corto plazo', cost: Math.round(i.debt * (c.rate || 0) / 1200), purpose: 'Consumo', priority: c.priority || 2, status: i.overdue ? 'Vencida' : 'Al día', guarantee: 'No' }); }
    return out;
  }
  function classifHtml(t) {
    const D = debtList(t).sort((a, b) => a.priority - b.priority || b.rate - a.rate);
    return `<div class="card"><h2>Clasificación de deudas</h2><div class="scroll"><table class="bt"><thead><tr><th>Deuda</th><th>Tipo</th><th>Plazo</th><th>Tasa anual</th><th>Saldo</th><th>Costo financiero pendiente</th><th>Finalidad</th><th>Prioridad</th><th>Estado</th><th>Garantía</th></tr></thead><tbody>${D.map(d => `<tr><td>${E(d.name)}</td><td>${E(d.kind)}</td><td>${E(d.term)}</td><td class="amt">${d.noRate ? 'Sin tasa' : num(d.rate, 2) + '%'}</td><td class="amt">${$m(d.balance)}</td><td class="amt">${$m(d.cost)}</td><td>${E(d.purpose)}</td><td class="amt">${d.priority}</td><td class="${d.status === 'Vencida' ? 'neg' : ''}">${E(d.status)}</td><td>${E(d.guarantee)}</td></tr>`).join('') || '<tr><td colspan="10" class="empty">Sin deudas pendientes.</td></tr>'}</tbody></table></div><p class="note">En tarjetas, el costo financiero es el interés de un mes con la tasa registrada. Cambia la prioridad en «Editar».</p></div>`;
  }
  let simExtra = '', simMethod = 'avalancha';
  function strategyView(body, t) {
    const D = debtList(t);
    body.innerHTML = `<div class="card"><h2>Simulador de reducción de deudas <small>no modifica tus registros</small></h2><div class="filters">
      <label>Pago adicional mensual<input class="in" id="smX" inputmode="decimal" value="${E(simExtra)}" placeholder="0,00"></label>
      <label>Método<select class="in" id="smM"><option value="avalancha"${simMethod === 'avalancha' ? ' selected' : ''}>Avalancha: mayor tasa primero</option><option value="bola"${simMethod === 'bola' ? ' selected' : ''}>Bola de nieve: menor saldo primero</option><option value="personalizado"${simMethod === 'personalizado' ? ' selected' : ''}>Personalizado: según prioridad</option></select></label></div>
      <div id="smR" style="margin-top:12px"></div></div>`;
    const run = () => { simExtra = $('#smX').value; simMethod = $('#smM').value; const extra = cents(simExtra);
      if (!D.length) { $('#smR').innerHTML = '<div class="empty">No hay deudas pendientes para simular.</div>'; return; }
      const order = D.slice().sort((a, b) => a.priority - b.priority).map(d => d.id);
      const base = C.simulate(D, 0, simMethod, order), sim = C.simulate(D, extra, simMethod, order);
      const end = n => { const d = A.pd(t); d.setMonth(d.getMonth() + n); return A.ymd(d).slice(0, 7); };
      $('#smR').innerHTML = (D.some(d => d.noRate) ? '<p class="note" style="color:var(--orange)">Algunas tarjetas no tienen tasa registrada: se simulan sin intereses.</p>' : '') + (sim.stuck || base.stuck ? '<p class="note neg">Con los pagos actuales alguna deuda no se cancela en 50 años: aumenta el pago.</p>' : '')
        + `<div class="kpis k4">${kpi('Tiempo para cancelar', sim.months + ' meses', '', 'Sin pago adicional: ' + base.months)}${kpi('Nueva fecha de finalización', end(sim.months))}${kpi('Intereses estimados', $m(sim.interest))}${kpi('Intereses que ahorrarías', $m(Math.max(0, base.interest - sim.interest)), 'pos')}</div>
        <p class="note">Sin pago adicional: ${base.months} meses y ${$m(base.interest)} en intereses (hasta ${end(base.months)}). Impacto en tu flujo de efectivo: ${$m(extra)} menos disponibles cada mes mientras dure el plan; al cancelar cada deuda, su pago se suma a la siguiente.</p>
        <table class="bt"><thead><tr><th>Orden</th><th>Deuda</th><th>Saldo</th><th>Tasa</th><th>Se cancela en</th><th>Intereses</th></tr></thead><tbody>${sim.debts.slice().sort((a, b) => (a.done || 999) - (b.done || 999)).map((x, k) => { const d = D.find(y => y.id === x.id); return `<tr><td>${k + 1}</td><td>${E(x.name)}</td><td class="amt">${$m(d.balance)}</td><td class="amt">${num(d.rate, 2)}%</td><td>${x.done ? 'Mes ' + x.done + ' (' + end(x.done) + ')' : 'No se cancela'}</td><td class="amt">${$m(x.interest)}</td></tr>`; }).join('')}</tbody></table>`; };
    $('#smX').oninput = run; $('#smM').onchange = run; run();
  }

  /* ====================== CUENTAS POR COBRAR ====================== */
  let cxTab = 'resumen';
  M.views.cxc = () => {
    const v = $('#v-cxc'), t = today(); const I = cxcs().map(a => C.cxcInfo(S(), a, t));
    v.innerHTML = subSeg('cxSeg', [['resumen', 'Resumen'], ['detalle', 'Cuentas']], cxTab = cxTab === 'antiguedad' ? 'resumen' : cxTab) + '<div class="btns" style="margin:0 0 12px"><button class="btn pri" id="cxNew">Nueva cuenta por cobrar</button></div><div id="cxBody"></div>';
    $$('#cxSeg button').forEach(b => b.onclick = () => { cxTab = b.dataset.k; M.views.cxc(); }); $('#cxNew').onclick = () => cxcForm();
    const body = $('#cxBody'), act = I.filter(i => !(i.X.flags || {}).incobrable);
    const tot = { orig: I.reduce((x, i) => x + i.original, 0), col: I.reduce((x, i) => x + i.collected, 0), pend: act.reduce((x, i) => x + i.balance, 0), venc: act.reduce((x, i) => x + i.overdueAmt, 0), mes: act.reduce((x, i) => x + i.expectedMonth, 0) };
    if (cxTab === 'resumen') {
      const byD = {}; act.forEach(i => { const k = i.X.debtor || i.a.name; byD[k] = (byD[k] || 0) + i.balance; });
      const conc = Object.entries(byD).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l: l + ' · ' + pctS(tot.pend ? v / tot.pend : 0, 0), v }));
      const cal = []; act.forEach(i => i.sched.filter(r => !r.paid).forEach(r => cal.push({ date: r.date, who: i.X.debtor || i.a.name, amount: r.left, late: r.date < t })));
      cal.sort((a, b) => a.date.localeCompare(b.date));
      body.innerHTML = `<div class="kpis k4">${kpi('Total de cuentas por cobrar', $m(tot.orig))}${kpi('Total recuperado', $m(tot.col), 'pos')}${kpi('Saldo pendiente', $m(tot.pend))}${kpi('Total vencido', $m(tot.venc), tot.venc ? 'neg' : '')}${kpi('Total por vencer', $m(tot.pend - tot.venc))}${kpi('Cobros esperados este mes', $m(tot.mes))}${kpi('Porcentaje de recuperación', pctS(tot.orig ? tot.col / tot.orig : null))}${kpi('Deudores con saldo', String(conc.length))}</div>
        <div class="grid2"><div class="card"><h2>Concentración por deudor</h2>${conc.length ? hbars(conc) : '<div class="empty">Sin saldos pendientes.</div>'}</div>
        <div class="card"><h2>Próximos cobros</h2>${cal.slice(0, 12).map(c => `<div class="row" style="cursor:default"><span class="t"><b>${E(c.who)}</b><span class="${c.late ? 'neg' : ''}">${E(c.date)}${c.late ? ' · vencido' : ''}</span></span><b class="amt">${$m(c.amount)}</b></div>`).join('') || '<div class="empty">Sin cobros programados.</div>'}</div></div>`;
    } else if (cxTab === 'detalle') {
      body.innerHTML = I.map(i => `<div class="card"><h2>${E(i.X.debtor || i.a.name)} <small>${E(C.CXC_KINDS[i.X.cat] || '')}</small></h2><p class="note" style="margin-top:0">${E(i.X.concept || '')}</p>
        <div class="fgrid"><div><span>Valor original</span><b class="amt">${$m(i.original)}</b></div><div><span>Total cobrado</span><b class="amt pos">${$m(i.collected)}</b></div><div><span>Saldo pendiente</span><b class="amt">${$m(i.balance)}</b></div>
        <div><span>Estado</span><b class="${/Vencida|Incobrable|difícil/.test(i.status) ? 'neg' : ''}">${E(i.status)}</b></div><div><span>Próximo cobro</span><b>${i.next ? E(i.next.date) + ' · ' + $m(i.next.left) : '—'}</b></div><div><span>Días de atraso</span><b>${i.days || 0}</b></div>
        <div><span>Intereses cobrados</span><b class="amt">${$m(i.interest)}</b></div><div><span>Vencimiento</span><b>${E(i.X.dueDate || '—')}</b></div><div><span>Cuotas</span><b>${i.X.n || 1}</b></div></div>
        <div class="btns" style="margin-top:8px"><button class="btn sm g" data-cx-pay="${E(i.a.id)}">Registrar cobro</button><button class="btn sm" data-cx-adj="${E(i.a.id)}">Ajuste o castigo</button><button class="btn sm" data-cx-rn="${E(i.a.id)}">Renegociar</button><button class="btn sm" data-cx-his="${E(i.a.id)}">Historial</button><button class="btn sm" data-cx-ed="${E(i.a.id)}">Editar</button></div></div>`).join('') || '<div class="card"><div class="empty">Registra el dinero que otras personas o instituciones te deben.</div></div>';
      const by = id => cxcs().find(a => a.id === id);
      $$('[data-cx-pay]').forEach(b => b.onclick = () => cxcPayForm(by(b.dataset.cxPay))); $$('[data-cx-adj]').forEach(b => b.onclick = () => cxcAdjust(by(b.dataset.cxAdj)));
      $$('[data-cx-rn]').forEach(b => b.onclick = () => cxcReneg(by(b.dataset.cxRn))); $$('[data-cx-ed]').forEach(b => b.onclick = () => cxcForm(by(b.dataset.cxEd)));
      $$('[data-cx-his]').forEach(b => b.onclick = () => cxcHistory(by(b.dataset.cxHis)));
    } else {
      const B = Object.keys(C.BUCKETS).map(k => { const L = act.filter(i => i.bucket === k); return { k, l: C.BUCKETS[k], n: L.length, v: L.reduce((x, i) => x + (k === 'porvencer' ? i.balance : i.overdueAmt), 0) }; });
      body.innerHTML = `<div class="card"><h2>Antigüedad de saldos</h2><table class="bt"><thead><tr><th>Tramo</th><th>Cuentas</th><th>Valor</th></tr></thead><tbody>${B.map(b => `<tr><td>${E(b.l)}</td><td class="amt">${b.n}</td><td class="amt">${$m(b.v)}</td></tr>`).join('')}</tbody></table>${hbars(B.filter(b => b.v).map(b => ({ l: b.l, v: b.v, c: b.k === 'porvencer' ? 'var(--green)' : b.k === 'v1_30' ? 'var(--yellow)' : b.k === 'v31_60' ? 'var(--orange)' : 'var(--red)' })))}
        <p class="note">En cuentas vencidas el valor es la parte vencida; el resto del saldo sigue por vencer.</p></div>
        <div class="card"><h2>Por cuenta</h2><table class="bt stack"><thead><tr><th>Deudor</th><th>Estado</th><th>Tramo</th><th>Días</th><th>Vencido</th><th>Saldo</th></tr></thead><tbody>${I.map(i => `<tr><td>${E(i.X.debtor || i.a.name)}</td><td data-l="Estado">${E(i.status)}</td><td data-l="Tramo">${E(C.BUCKETS[i.bucket] || 'Cobrada')}</td><td data-l="Días" class="amt">${i.days}</td><td data-l="Vencido" class="amt">${$m(i.overdueAmt)}</td><td data-l="Saldo" class="amt">${$m(i.balance)}</td></tr>`).join('')}</tbody></table></div>`;
    }
  };
  function cxcForm(a) {
    const isNew = !a; const X = (a && a.cxc) || { cat: 'prestamo', n: 1, flags: {} };
    const s = A.sheet(isNew ? 'Nueva cuenta por cobrar' : 'Editar cuenta por cobrar', `<form id="cxF"><div class="fg">
      ${row('Deudor (persona o institución)', inp('cxD', X.debtor || '', { max: 80 }))}${row('Concepto', inp('cxC', X.concept || '', { max: 120 }))}${row('Categoría', sel('cxK', Object.entries(C.CXC_KINDS), X.cat))}
      ${row('Fecha de origen', inp('cxO', X.originDate || today(), { type: 'date' }))}${row('Valor original', inp('cxV', X.original ? A.centsToInput(X.original) : '', { dec: 1 }))}${row('Moneda', inp('cxM', X.currency || 'USD', { max: 3 }))}
      ${isNew ? row('Saldo pendiente hoy', inp('cxB', '', { dec: 1, ph: 'Si ya te pagaron una parte' })) : ''}
      ${row('Fecha de vencimiento', inp('cxDue', X.dueDate || A.addMonths(today().slice(0, 7), 1) + today().slice(7), { type: 'date' }))}${row('Tasa de interés anual (%)', inp('cxR', X.rate ? String(X.rate).replace('.', ',') : '', { dec: 1, ph: 'Si aplica' }))}
      ${row('Forma de pago acordada', inp('cxF0', X.form || '', { max: 80, ph: 'Efectivo, transferencia…' }))}${row('Número de cuotas', inp('cxN', X.n || 1, { dec: 1 }))}${row('Valor de cada cuota', inp('cxQ', X.cuota ? A.centsToInput(X.cuota) : '', { dec: 1, ph: 'Se calcula si la dejas vacía' }))}
      ${row('Primera cuota', inp('cxF1', X.firstDue || X.dueDate || '', { type: 'date' }))}${row('Observaciones', inp('cxNt', X.notes || '', { max: 300 }))}
      ${isNew ? row('Origen', sel('cxMd', [['existente', 'Ya existía: solo registrar el saldo'], ['prestamo', 'Entrego el dinero ahora (sale de una cuenta)'], ['venta', 'Venta a crédito (se registra el ingreso)']], 'existente')) + row('Cuenta de origen', sel('cxAc', finAccs().map(x => [x.id, x.name]), (finAccs().find(C.isLiquid) || {}).id), 'cxAcR') : ''}
      ${!isNew ? `<label class="fr"><span>De difícil recuperación</span><input type="checkbox" id="cxFd" ${X.flags && X.flags.dificil ? 'checked' : ''} style="width:24px;height:24px;margin-left:auto"></label>` : ''}</div>
      <p class="note">Prestar dinero reduce tu efectivo y aumenta tus cuentas por cobrar; no es un gasto. La recuperación del capital no es un ingreso; los intereses cobrados sí.</p>
      <p class="neg" id="cxE"></p><button class="btn pri" style="width:100%">Guardar</button>${!isNew ? '<div class="btns" style="justify-content:center;margin-top:10px"><button type="button" class="btn sm r" id="cxX">Eliminar</button></div>' : ''}</form>`);
    if (isNew) { const md = () => { $('#cxAcR').hidden = $('#cxMd').value !== 'prestamo'; }; $('#cxMd').onchange = md; md(); }
    $('#cxF').onsubmit = e => { e.preventDefault(); const debtor = $('#cxD').value.trim(), orig = cents($('#cxV').value); if (!debtor) return $('#cxE').textContent = 'Escribe el nombre del deudor.'; if (orig <= 0) return $('#cxE').textContent = 'Escribe el valor original.';
      const n = Math.max(1, parseInt($('#cxN').value, 10) || 1), rate = parseFloat(($('#cxR').value || '0').replace(',', '.'));
      const meta = { ...X, debtor, concept: $('#cxC').value.trim(), cat: $('#cxK').value, originDate: $('#cxO').value, original: orig, currency: ($('#cxM').value || 'USD').toUpperCase(), dueDate: $('#cxDue').value, rate: isFinite(rate) ? rate : 0, form: $('#cxF0').value.trim(), n, cuota: $('#cxQ').value.trim() ? cents($('#cxQ').value) : Math.round(orig / n), firstDue: $('#cxF1').value || $('#cxDue').value, notes: $('#cxNt').value.trim(), flags: { ...(X.flags || {}) } };
      if (!isNew) { meta.flags.dificil = $('#cxFd').checked; editAccount(a, { name: 'Por cobrar · ' + debtor, cxc: meta }, 'Cuenta por cobrar'); s.close(); return commit('Guardado'); }
      const mode = $('#cxMd').value, pend = $('#cxB').value.trim() ? cents($('#cxB').value) : orig;
      if (pend > orig) return $('#cxE').textContent = 'El saldo pendiente no puede superar el valor original.';
      meta.balanceStart = mode === 'existente' ? pend : orig;
      const acc0 = { id: A.uid(), name: 'Por cobrar · ' + debtor, type: 'cxc', initial: mode === 'existente' ? pend : 0, currency: meta.currency, cxc: meta };
      A.preBackup('registrar una cuenta por cobrar'); addAccount(acc0, 'Cuenta por cobrar');
      if (mode === 'prestamo') newMov({ date: meta.originDate, type: 'transferencia', amount: orig, accountId: $('#cxAc').value, toAccountId: acc0.id, desc: 'Préstamo otorgado · ' + debtor, method: 'Préstamo otorgado', link: { kind: 'cxcdisb', id: acc0.id } });
      if (mode === 'venta') { const c = ensureCat('ingreso', ['Otros ingresos'], 'Ventas'); newMov({ date: meta.originDate, type: 'ingreso', amount: orig, catId: c.id, sub: 'Ventas', accountId: acc0.id, desc: 'Venta a crédito · ' + debtor + (meta.concept ? ' · ' + meta.concept : ''), link: { kind: 'cxcventa', id: acc0.id } }); }
      s.close(); commit('Cuenta por cobrar registrada'); };
    if (!isNew) $('#cxX').onclick = () => { if (C.movsOf(S(), a.id).length) return $('#cxE').textContent = 'Tiene movimientos: márcala como cobrada o castígala en lugar de eliminarla.'; A.preBackup('eliminar una cuenta por cobrar'); A.removeEntity('acc', a); s.close(); commit('Enviada a la papelera'); };
  }
  function cxcPayForm(a) {
    const i = C.cxcInfo(S(), a, today());
    const s = A.sheet('Cobro · ' + (a.cxc.debtor || a.name), `<form id="ccF"><div class="fg">${row('Fecha', inp('ccD', today(), { type: 'date' }))}${row('Tipo', sel('ccK', [['parcial', 'Cobro parcial'], ['total', 'Cobro total'], ['anticipado', 'Abono anticipado']], 'parcial'))}
      ${row('Capital recuperado', inp('ccC', A.centsToInput(i.next ? Math.min(i.next.amount, i.balance) : i.balance), { dec: 1 }))}${row('Intereses cobrados', inp('ccI', '', { dec: 1 }))}
      ${row('Cuenta donde recibes', sel('ccA', finAccs().map(x => [x.id, x.name]), (finAccs().find(C.isLiquid) || {}).id))}${row('Observaciones', inp('ccN', '', { max: 200 }))}</div>
      <p class="note">Saldo pendiente ${$m(i.balance)}. El capital recuperado es una entrada de efectivo pero no un ingreso; los intereses sí son ingreso financiero.</p><p class="neg" id="ccE"></p><button class="btn pri" style="width:100%">Registrar cobro</button></form>`);
    $('#ccK').onchange = e => { if (e.target.value === 'total') $('#ccC').value = A.centsToInput(i.balance); };
    $('#ccF').onsubmit = e => { e.preventDefault(); const cap = cents($('#ccC').value || '0'), int = cents($('#ccI').value || '0'); if (cap + int <= 0) return $('#ccE').textContent = 'Escribe un valor.'; if (cap > i.balance) return $('#ccE').textContent = `El capital supera el saldo pendiente (${$m(i.balance)}).`;
      A.preBackup('registrar un cobro'); const payId = A.uid(), k = $('#ccK').value, d = $('#ccD').value, to = $('#ccA').value, who = a.cxc.debtor || a.name;
      if (cap) newMov({ date: d, type: 'transferencia', amount: cap, accountId: a.id, toAccountId: to, desc: 'Cobro · ' + who, notes: $('#ccN').value.trim(), method: 'Cobro', link: { kind: 'cxcpay', id: a.id, payId, payType: k, part: 'capital' } });
      if (int) { const c = ensureCat('ingreso', ['Rendimientos financieros'], 'Intereses cobrados'); newMov({ date: d, type: 'ingreso', amount: int, catId: c.id, sub: 'Intereses cobrados', accountId: to, desc: 'Intereses cobrados · ' + who, link: { kind: 'cxcpay', id: a.id, payId, payType: k, part: 'interes' } }); }
      s.close(); commit('Cobro registrado'); };
  }
  function cxcAdjust(a) {
    const i = C.cxcInfo(S(), a, today());
    const s = A.sheet('Ajuste o castigo', `<form id="caF"><div class="fg">${row('Motivo', sel('caK', [['ajuste', 'Ajuste autorizado (descuento o condonación)'], ['incobrable', 'Declarar incobrable (castigar el saldo)']], 'ajuste'))}${row('Valor', inp('caV', '', { dec: 1 }))}${row('Fecha', inp('caD', today(), { type: 'date' }))}</div><p class="note">Reduce el saldo por cobrar y se registra como gasto «Ajustes y cuentas incobrables». No mueve efectivo.</p><p class="neg" id="caE"></p><button class="btn r" style="width:100%">Registrar</button></form>`);
    $('#caK').onchange = e => { if (e.target.value === 'incobrable') $('#caV').value = A.centsToInput(i.balance); };
    $('#caF').onsubmit = e => { e.preventDefault(); const v = cents($('#caV').value); if (v <= 0 || v > i.balance) return $('#caE').textContent = `Escribe un valor entre 0 y ${$m(i.balance)}.`;
      A.confirmBox('¿Registrar el ajuste? Podrás deshacerlo desde el historial de actividad.', 'Registrar', () => { A.preBackup('ajustar una cuenta por cobrar', true); const k = $('#caK').value; const c = ensureCat('gasto', ['Otros'], 'Ajustes y cuentas incobrables');
        newMov({ date: $('#caD').value, type: 'gasto', amount: v, catId: c.id, sub: 'Ajustes y cuentas incobrables', accountId: a.id, desc: (k === 'incobrable' ? 'Castigo por incobrable · ' : 'Ajuste autorizado · ') + (a.cxc.debtor || a.name), nat: 'N', link: { kind: 'cxcpay', id: a.id, payId: A.uid(), payType: k, part: 'ajuste' } });
        if (k === 'incobrable') { const X = { ...a.cxc, flags: { ...(a.cxc.flags || {}), incobrable: true } }; editAccount(a, { cxc: X }, 'Cuenta por cobrar'); }
        s.close(); commit('Ajuste registrado'); }); };
  }
  function cxcReneg(a) {
    const X = a.cxc, i = C.cxcInfo(S(), a, today());
    const s = A.sheet('Renegociar deuda', `<form id="rnF"><p class="note" style="margin-top:0">Saldo pendiente ${$m(i.balance)}. Las nuevas condiciones reemplazan el cronograma (el anterior queda en el historial).</p><div class="fg">${row('Nueva fecha de vencimiento', inp('rnD', A.addMonths(today().slice(0, 7), 1) + today().slice(7), { type: 'date' }))}${row('Número de cuotas', inp('rnN', X.n || 1, { dec: 1 }))}${row('Valor de cada cuota', inp('rnQ', '', { dec: 1, ph: 'Se calcula si la dejas vacía' }))}${row('Primera cuota', inp('rnF', '', { type: 'date' }))}${row('Tasa anual (%)', inp('rnR', X.rate ? String(X.rate).replace('.', ',') : '', { dec: 1 }))}${row('Motivo', inp('rnM', '', { max: 200 }))}</div><button class="btn pri" style="width:100%">Guardar renegociación</button></form>`);
    $('#rnF').onsubmit = e => { e.preventDefault(); const n = Math.max(1, parseInt($('#rnN').value, 10) || 1), settled = X.original - i.balance, due = $('#rnD').value;
      // El nuevo cronograma conserva lo ya cobrado: la primera fila representa lo saldado y las siguientes el saldo renegociado.
      const cuota = $('#rnQ').value.trim() ? cents($('#rnQ').value) : Math.ceil(i.balance / n);
      const hist = (X.history || []).concat([{ date: today(), from: { dueDate: X.dueDate, n: X.n, cuota: X.cuota, firstDue: X.firstDue }, reason: $('#rnM').value.trim() }]);
      const meta = { ...X, dueDate: due, n, cuota, firstDue: $('#rnF').value || due, rate: parseFloat(($('#rnR').value || '0').replace(',', '.')) || 0, history: hist, flags: { ...(X.flags || {}), reneg: true }, renegSettled: settled };
      editAccount(a, { cxc: meta }, 'Cuenta por cobrar'); s.close(); commit('Renegociación guardada'); };
  }
  function cxcHistory(a) {
    const L = C.movsOf(S(), a.id).concat(S().movs.filter(m => m.link && m.link.kind === 'cxcpay' && m.link.id === a.id && m.accountId !== a.id)).sort((x, y) => y.date.localeCompare(x.date));
    const s = A.sheet('Historial · ' + (a.cxc.debtor || a.name), (L.map(m => A.movRow(m)).join('') || '<div class="empty">Sin movimientos.</div>') + ((a.cxc.history || []).length ? `<div class="card"><h3 style="margin-top:0">Renegociaciones</h3>${a.cxc.history.map(h => `<div class="note">${E(h.date)} · antes: vencía ${E(h.from.dueDate || '—')}, ${h.from.n || 1} cuotas${h.reason ? ' · ' + E(h.reason) : ''}</div>`).join('')}</div>` : ''));
    s.el.querySelectorAll('[data-mov]').forEach(b => b.onclick = ev => { ev.stopPropagation(); s.close(); A.openForm(S().movs.find(m => m.id === b.dataset.mov)); });
  }

  /* ====================== FLUJO DE EFECTIVO ====================== */
  let flPer = 'mes', flRef = null, flFrom = '', flTo = '';
  const ACT = { op: 'Actividades operativas', inv: 'Actividades de inversión', fin: 'Actividades de financiamiento' };
  M.views.flujo = () => {
    const v = $('#v-flujo'); flRef = flRef || today();
    const [a, b] = A.rangeFor(flPer, flRef, flFrom, flTo); const f = C.cashFlow(S(), a, b);
    const sec = act => { const L = f.lines.filter(l => l.act === act); const i = L.filter(l => l.dir === 'in'), o = L.filter(l => l.dir === 'out'); const ti = i.reduce((x, l) => x + l.total, 0), to = o.reduce((x, l) => x + l.total, 0);
      return `<div class="card"><h2>${ACT[act]} <small class="amt ${ti - to < 0 ? 'neg' : 'pos'}">Neto ${$m(ti - to)}</small></h2><table class="bt"><tbody>${i.map(l => `<tr><td>${E(l.key)} <span class="mute">(${l.n})</span></td><td class="amt pos">+${$m(l.total)}</td></tr>`).join('')}${o.map(l => `<tr><td>${E(l.key)} <span class="mute">(${l.n})</span></td><td class="amt neg">−${$m(l.total)}</td></tr>`).join('')}${!L.length ? '<tr><td class="mute">Sin movimientos</td><td></td></tr>' : ''}</tbody></table></div>`; };
    v.innerHTML = `<div class="card"><div class="filters"><label>Periodo<select class="in" id="flP">${['dia', 'semana', 'mes', 'trimestre', 'semestre', 'anio', 'rango', 'todo'].map(k => `<option value="${k}"${k === flPer ? ' selected' : ''}>${E(A.PER_L[k])}</option>`).join('')}</select></label><label id="flRL">Fecha de referencia<input class="in" type="date" id="flR" value="${E(flRef)}"></label><label id="flAL">Desde<input class="in" type="date" id="flA" value="${E(flFrom || a)}"></label><label id="flBL">Hasta<input class="in" type="date" id="flB" value="${E(flTo || b)}"></label></div><p class="note">${E(a)} a ${E(b)} · solo cuentas de disponibilidad inmediata. Las transferencias entre tus cuentas no se cuentan; las compras con tarjeta salen del efectivo cuando pagas la tarjeta.</p></div>
      <div class="kpis k4">${kpi('Saldo inicial de efectivo', $m(f.inicial))}${kpi('Total de entradas', $m(f.entradas), 'pos')}${kpi('Total de salidas', $m(f.salidas), 'neg')}${kpi('Flujo neto', $m(f.neto), f.neto < 0 ? 'neg' : 'pos')}${kpi('Saldo final de efectivo', $m(f.final))}${kpi('Operativo', $m(f.op), f.op < 0 ? 'neg' : '')}${kpi('Inversión', $m(f.inv), f.inv < 0 ? 'neg' : '')}${kpi('Financiamiento', $m(f.fin), f.fin < 0 ? 'neg' : '')}</div>
      ${f.cuadra ? '' : '<p class="note" style="color:var(--orange)">El saldo final no cuadra exactamente por cuentas en otra moneda sin tipo de cambio.</p>'}
      <div class="card"><h2>Entradas y salidas de efectivo <small>12 meses</small></h2><div class="legend"><span><i style="background:var(--green)"></i>Entradas</span><span><i style="background:var(--red)"></i>Salidas</span></div><div class="fig" id="flG"></div></div>
      ${sec('op')}${sec('inv')}${sec('fin')}`;
    const upd = () => { flPer = $('#flP').value; flRef = $('#flR').value; flFrom = $('#flA').value; flTo = $('#flB').value; M.views.flujo(); };
    ['#flP', '#flR', '#flA', '#flB'].forEach(q => $(q).onchange = upd);
    $('#flRL').hidden = ['rango', 'todo'].includes(flPer); $('#flAL').hidden = $('#flBL').hidden = flPer !== 'rango';
    const mk = a.slice(0, 7), ser = []; for (let k = 11; k >= 0; k--) { const m = A.addMonths(b.slice(0, 7), -k), x = C.cashFlow(S(), m + '-01', m + '-' + String(A.dim(m)).padStart(2, '0')); ser.push({ l: A.mShort(m), a: x.entradas, b: x.salidas, t: `${A.mName(m)} · entradas ${$m(x.entradas)} · salidas ${$m(x.salidas)}` }); }
    A.fig('#flG', el => barsChart(el, ser));
  };

  /* ====================== PROYECCIONES ====================== */
  let prDays = 90, prScen = 'normal';
  M.views.proyeccion = () => {
    const v = $('#v-proyeccion'), t = today(), P = C.projection(S(), t, prDays, prScen);
    const keys = b => [...new Set(Object.keys(b.in).concat(Object.keys(b.out)))];
    v.innerHTML = `<div class="card"><div class="filters"><label>Horizonte<select class="in" id="prD">${[[30, '30 días'], [60, '60 días'], [90, '90 días'], [180, '6 meses'], [360, '12 meses']].map(([d, l]) => `<option value="${d}"${d === prDays ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
      ${subSeg('prS', [['conservador', 'Conservador'], ['normal', 'Normal'], ['optimista', 'Optimista']], prScen)}<p class="note" style="margin:0">Escenario ${E(prScen)}: ingresos ×${num(C.SCEN[prScen].ing * 1, 2)}, cobros pendientes ×${num(C.SCEN[prScen].cxc, 2)}, gastos variables ×${num(C.SCEN[prScen].gas, 2)} (ajustables en Configuración).</p></div>
      <div class="kpis k4">${kpi('Saldo inicial proyectado', $m(P.inicial))}${kpi('Entradas esperadas', $m(P.entradas), 'pos')}${kpi('Salidas comprometidas', $m(P.salidas), 'neg')}${kpi('Saldo final proyectado', $m(P.final), P.final < 0 ? 'neg' : 'pos')}${kpi('Periodos con déficit', String(P.deficitBlocks), P.deficitBlocks ? 'neg' : '')}${kpi('Necesidad de liquidez', $m(P.necesidad), P.necesidad ? 'neg' : '')}${kpi('Capacidad de ahorro (por mes)', $m(P.ahorroPosible))}</div>
      <div class="card"><h2>Saldo de efectivo: real y proyectado</h2><div class="legend"><span><i style="background:var(--navy)"></i>Real (fin de mes)</span><span><i style="background:var(--orange)"></i>Proyectado</span></div><div class="fig" id="prG"></div></div>
      <div class="card"><h2>Detalle por periodo de 30 días</h2><div class="scroll"><table class="bt"><thead><tr><th>Periodo</th><th>Saldo inicial</th><th>Entradas</th><th>Salidas</th><th>Saldo final</th></tr></thead><tbody>${P.blocks.map(b => `<tr><td>${E(b.from)} a ${E(b.to)}<details><summary class="link">Ver conceptos</summary>${keys(b).map(k => `<div class="note">${E(k)}: ${b.in[k] ? '+' + $m(b.in[k]) : ''}${b.out[k] ? ' −' + $m(b.out[k]) : ''}</div>`).join('')}</details></td><td class="amt">${$m(b.inicial)}</td><td class="amt pos">${$m(b.entradas)}</td><td class="amt neg">${$m(b.salidas)}</td><td class="amt ${b.deficit ? 'neg' : ''}"><b>${$m(b.final)}</b>${b.deficit ? ' · déficit' : ''}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">Se consideran ingresos y gastos recurrentes, el gasto variable promedio de los últimos 3 meses, los pagos de tarjetas (saldo exigible y cuotas diferidas), las cuotas de créditos y los cobros pendientes. Es una estimación: no incluye gastos que no hayas registrado antes.</p></div>`;
    $('#prD').onchange = e => { prDays = +e.target.value; M.views.proyeccion(); }; $$('#prS button').forEach(b => b.onclick = () => { prScen = b.dataset.k; M.views.proyeccion(); });
    const real = []; for (let k = 5; k >= 0; k--) { const m = A.addMonths(t.slice(0, 7), -k), d = k === 0 ? t : m + '-' + String(A.dim(m)).padStart(2, '0'); const b = C.balanceSheet(S(), d); real.push({ l: A.mShort(m), v: b.liquidos, t: 'Real ' + d + ' · ' + $m(b.liquidos) }); }
    const pts = real.concat(P.blocks.map((b, k) => ({ l: '+' + ((k + 1) * 30) + 'd', v: b.final, proj: true, t: 'Proyectado al ' + b.to + ' · ' + $m(b.final) })));
    A.fig('#prG', el => lineChart(el, pts));
  };

  /* ====================== SALUD FINANCIERA ====================== */
  M.views.salud = () => {
    const v = $('#v-salud'), t = today(), H = C.health(S(), t, A.monthSummary);
    const color = s => s == null ? 'var(--mute)' : s >= 4 ? 'var(--green)' : s >= 3 ? 'var(--green)' : s >= 2 ? 'var(--yellow)' : s >= 1 ? 'var(--orange)' : 'var(--red)';
    const val = i => i.insuf ? 'Sin datos suficientes' : i.val == null ? 'Sin datos suficientes' : i.unit === '%' ? num(i.val, 1) + '%' : i.unit === 'USD' ? $m(i.val) : num(i.val, 1) + ' ' + i.unit;
    const weak = H.I.filter(i => !i.insuf && i.score != null && i.score <= 1);
    const rc = { Excelente: 'var(--green)', Saludable: 'var(--green)', Moderada: 'var(--yellow)', Riesgosa: 'var(--orange)', Crítica: 'var(--red)' };
    v.innerHTML = `<div class="card rating"><div><span class="mute">Calificación financiera interna</span><b style="color:${rc[H.rating] || 'var(--mute)'}">${H.rating || 'Sin datos suficientes'}</b><p class="note">${H.rating ? `Basada en ${H.valid} indicadores (puntaje ${num(H.avg, 2)} de 4).` : 'Se necesitan al menos 4 indicadores con datos para calificar.'} Es una evaluación orientativa para tu control personal; no es un score crediticio oficial.</p></div></div>
      ${weak.length ? `<div class="card"><h2>Qué afecta tu calificación y cómo mejorarla</h2>${weak.map(i => `<div class="alert"><i style="background:${color(i.score)}"></i><span><b>${E(i.name)}</b> (${E(val(i))}): ${E(i.tip)}</span></div>`).join('')}</div>` : ''}
      <div class="grid2">${H.I.map(i => `<div class="card ind"><div class="indH"><b>${E(i.name)}</b><span class="dot" style="background:${i.insuf ? 'var(--mute)' : color(i.score)}"></span></div><div class="indV ${i.insuf ? 'mute' : ''}">${E(val(i))}</div><p class="note">${E(i.formula)}${i.insuf ? ' · ' + E(i.insuf) : ''}</p>${!i.insuf && i.score != null && i.score <= 2 ? `<p class="note">${E(i.tip)}</p>` : ''}</div>`).join('')}</div>
      <p class="note">Promedios de los últimos 3 meses completos: ingresos ${$m(Math.round(H.ingAvg))}, gastos ${$m(Math.round(H.gasAvg))}, gastos esenciales ${$m(Math.round(H.esencial))}; pagos de deudas del mes ${$m(H.pagosDeuda)}. Los umbrales se configuran en Configuración.</p>`;
  };

  /* ====================== CALENDARIO ====================== */
  let calMonth = null;
  function events(from, to) {
    const t = today(), ev = [], add = (date, kind, text, amount, late) => { if (date >= from && date <= to) ev.push({ date, kind, text, amount, late }); };
    for (const a of cards()) { if ((a.card || {}).status === 'cancelada') continue; const c = a.card || {}; if (!c.cutDay) continue; const i = C.cardInfo(S(), a, t);
      for (let k = -1; k < 14; k++) { const cut = C.addM(i.lastCut, k); add(cut, 'corte', 'Corte · ' + a.name, 0); const pay = C.payDateFor(c, cut); add(pay, 'pago', 'Pago máximo · ' + a.name, pay === i.nextPayDate ? i.pendienteEstado || i.exigibleProximo : 0, pay < t && i.overdue); } }
    for (const a of loans()) { const i = C.loanInfo(S(), a, t); i.rows.forEach(r => add(r.date < t ? r.date : r.date, 'cuota', 'Cuota · ' + a.name, r.total, r.date < t)); }
    for (const a of cxcs()) { const i = C.cxcInfo(S(), a, t); if ((a.cxc.flags || {}).incobrable) continue; i.sched.filter(r => !r.paid).forEach(r => add(r.date, 'cobro', 'Cobro · ' + (a.cxc.debtor || a.name), r.left, r.date < t)); }
    const tpl = {}; for (const m of S().movs) if (m.freq === 'recurrente' && m.type === 'gasto' && !m.link) { const k = m.catId + '|' + (m.desc || '').toLowerCase(); if (!tpl[k] || tpl[k].date < m.date) tpl[k] = m; }
    for (const m of Object.values(tpl)) for (let k = 1; k < 14; k++) { const d = C.addM(m.date, k); add(d, 'recurrente', (m.desc || A.catName(m.catId)), m.amount, false); if (d > to) break; }
    return ev.sort((a, b) => a.date.localeCompare(b.date));
  }
  function alerts(t) { const lim = C.ymd(new Date(C.pd(t).getTime() + cfgFin().alertDays * 86400000)); const past = C.addM(t, -3);
    return events(past, lim).filter(e => e.kind !== 'corte' && ((e.date >= t) || e.late)).map(e => ({ ...e, when: e.late ? 'Vencido ' + e.date : e.date === t ? 'Hoy' : e.date, text: e.text })); }
  M.views.calendario = () => {
    const v = $('#v-calendario'), t = today(); calMonth = calMonth || t.slice(0, 7);
    const first = calMonth + '-01', last = calMonth + '-' + String(A.dim(calMonth)).padStart(2, '0'); const ev = events(first, last);
    const late = events(C.addM(t, -6), t).filter(e => e.late);
    const d0 = C.pd(first), off = (d0.getDay() + 6) % 7, nd = A.dim(calMonth);
    const KC = { corte: 'var(--navy)', pago: 'var(--red)', cuota: 'var(--orange)', cobro: 'var(--green)', recurrente: '#8fb3ea' };
    let cells = ''; for (let k = 0; k < off; k++) cells += '<div class="cd empty"></div>';
    for (let d = 1; d <= nd; d++) { const ds = calMonth + '-' + String(d).padStart(2, '0'); const E2 = ev.filter(e => e.date === ds); cells += `<div class="cd${ds === t ? ' today' : ''}"><span class="dn">${d}</span>${E2.slice(0, 3).map(e => `<span class="ev" style="background:${KC[e.kind]}" title="${E(e.text)}">${E(e.text.split(' · ')[0])}</span>`).join('')}${E2.length > 3 ? `<span class="mute" style="font-size:10px">+${E2.length - 3}</span>` : ''}</div>`; }
    v.innerHTML = `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div class="msel"><button id="caP" aria-label="Mes anterior">‹</button><span>${E(A.mName(calMonth))}</span><button id="caN" aria-label="Mes siguiente">›</button></div>
      <label class="note">Avisar con <select class="in" id="caAd" style="width:auto;min-height:36px">${[3, 5, 7, 15].map(d => `<option value="${d}"${d === cfgFin().alertDays ? ' selected' : ''}>${d} días</option>`).join('')}</select> de anticipación</label></div>
      <div class="legend">${Object.entries({ corte: 'Corte de tarjeta', pago: 'Pago de tarjeta', cuota: 'Cuota de crédito', cobro: 'Cobro', recurrente: 'Gasto recurrente' }).map(([k, l]) => `<span><i style="background:${KC[k]}"></i>${l}</span>`).join('')}</div>
      <div class="cal"><div class="cw">L</div><div class="cw">M</div><div class="cw">M</div><div class="cw">J</div><div class="cw">V</div><div class="cw">S</div><div class="cw">D</div>${cells}</div></div>
      ${late.length ? `<div class="card"><h2>Obligaciones vencidas</h2>${late.map(e => `<div class="alert"><i style="background:var(--red)"></i><span><b>${E(e.date)}</b> · ${E(e.text)}${e.amount ? ' · ' + $m(e.amount) : ''}</span></div>`).join('')}</div>` : ''}
      <div class="card"><h2>Eventos del mes</h2>${ev.map(e => `<div class="row" style="cursor:default"><span class="ico" style="background:${KC[e.kind]};width:12px;height:12px;border-radius:4px"></span><span class="t"><b>${E(e.text)}</b><span class="${e.late ? 'neg' : ''}">${E(e.date)}${e.late ? ' · vencido' : ''}</span></span>${e.amount ? `<b class="amt">${$m(e.amount)}</b>` : ''}</div>`).join('') || '<div class="empty">Sin eventos este mes.</div>'}
      <p class="note">Los avisos se muestran dentro de la app al abrirla (Inicio y este calendario). iPadOS no permite notificaciones en segundo plano para esta app web.</p></div>`;
    $('#caP').onclick = () => { calMonth = A.addMonths(calMonth, -1); M.views.calendario(); }; $('#caN').onclick = () => { calMonth = A.addMonths(calMonth, 1); M.views.calendario(); };
    $('#caAd').onchange = e => { const f = cfgFin(), b = f.alertDays; f.alertDays = +e.target.value; A.logA('modificar', 'app', '', 'Anticipación de alertas: ' + f.alertDays + ' días', { alertDays: b }, { alertDays: f.alertDays }); A.persist([], true); };
  };

  /* ====================== INFORMES Y EXPORTACIONES ====================== */
  const MODS = [['tarjetas', 'Tarjetas: detalle, consumos y pagos'], ['creditos', 'Créditos y deudas: pagos y tablas de amortización'], ['cxc', 'Cuentas por cobrar']];
  let infMods = new Set(MODS.map(m => m[0])), infPer = 'mes', infRef = null, infFrom = '', infTo = '';
  M.views.informes = () => {
    const v = $('#v-informes'); infRef = infRef || today();
    v.innerHTML = `<div class="card"><h2>Periodo</h2><div class="filters"><label>Periodo<select class="in" id="inP">${Object.entries(A.PER_L).map(([k, l]) => `<option value="${k}"${k === infPer ? ' selected' : ''}>${E(l)}</option>`).join('')}</select></label><label id="inRL">Fecha de referencia<input class="in" type="date" id="inR" value="${E(infRef)}"></label><label id="inAL">Desde<input class="in" type="date" id="inA" value="${E(infFrom || today().slice(0, 8) + '01')}"></label><label id="inBL">Hasta<input class="in" type="date" id="inB" value="${E(infTo || today())}"></label></div><p class="note" id="inI"></p></div>
      <div class="card"><h2>Módulos a incluir</h2><p class="note" style="margin-top:0">Ingresos, gastos, presupuesto y comparativo mensual se incluyen siempre.</p>${MODS.map(([k, l]) => `<label class="fr"><span style="width:auto;flex:1">${l}</span><input type="checkbox" data-mod="${k}" ${infMods.has(k) ? 'checked' : ''} style="width:24px;height:24px"></label>`).join('')}</div>
      <div class="card"><h2>Exportar</h2><div class="tools"><button class="btn pri" id="inX">Excel (.xlsx)</button><button class="btn" id="inPe">PDF ejecutivo</button><button class="btn" id="inPd">PDF detallado</button><button class="btn" id="inC">CSV de movimientos</button></div><p class="note">Todo se genera en el dispositivo, sin internet. En el iPad elige «Guardar en Archivos», imprimir o compartir.</p><p class="neg" id="inE"></p></div>`;
    const upd = () => { infPer = $('#inP').value; infRef = $('#inR').value; infFrom = $('#inA').value; infTo = $('#inB').value; $('#inRL').hidden = ['rango', 'todo'].includes(infPer); $('#inAL').hidden = $('#inBL').hidden = infPer !== 'rango'; const d = A.reportData(infPer, infRef, infFrom, infTo); $('#inI').textContent = `${d.label} · ${d.list.length} movimientos.`; };
    ['#inP', '#inR', '#inA', '#inB'].forEach(q => $(q).onchange = upd); upd();
    $$('[data-mod]').forEach(c => c.onchange = () => { c.checked ? infMods.add(c.dataset.mod) : infMods.delete(c.dataset.mod); });
    const go = async (kind, det) => { const d = A.reportData(infPer, infRef, infFrom, infTo), mods = [...infMods]; $('#inE').textContent = '';
      try { if (kind === 'xlsx') await A.saveFile(`mis-finanzas-${d.a}_${d.b}.xlsx`, new Blob([A.buildXlsx(d, mods)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), null);
        else await A.saveFile(`informe-finanzas-${det ? 'detallado' : 'ejecutivo'}-${d.a}_${d.b}.pdf`, new Blob([A.buildPdf(d, det, mods)], { type: 'application/pdf' }), null); } catch (e) { $('#inE').textContent = 'No se pudo generar: ' + (e.message || e); } };
    $('#inX').onclick = () => go('xlsx'); $('#inPe').onclick = () => go('pdf', false); $('#inPd').onclick = () => go('pdf', true);
    $('#inC').onclick = () => { A.F.per = infPer; A.F.ref = infRef; A.F.from = infFrom; A.F.to = infTo; A.exportAs('csv'); };
  };

  /* ---------- Excel: hojas de los módulos ---------- */
  M.xlsxExtra = (wb, d, mods) => {
    const m = new Set(mods || MODS.map(x => x[0])), t = d.b < today() ? d.b : today(), c = v => v / 100, names = [];
    const head = (sh, cols) => sh.row(cols.map(v => ({ v, s: 'head' })));
    const title = (sh, tt, note) => { sh.row([{ v: tt, s: 'title' }]); sh.row([{ v: note || d.label, s: 'note' }]); sh.blank(); };
    if (m.has('situacion')) {
      const bs = C.balanceSheet(S(), t), sh = wb.sheet('Situación financiera', { cols: [44, 20, 18] }); names.push(sh.name); title(sh, 'Estado de situación financiera personal', 'Saldos al ' + t + ' · USD');
      head(sh, ['Concepto', 'Valor', '']);
      const A0 = [['Efectivo', bs.efectivo], ['Bancos', bs.bancos], ['Ahorros', bs.ahorros], ['Inversiones y fondos restringidos', bs.inversiones], ['Cuentas por cobrar', bs.cxc]];
      sh.row([{ v: 'ACTIVOS FINANCIEROS', s: 'sub' }]); const r0 = sh.rows.length + 1; A0.forEach(([l, v]) => sh.row([l, { v: c(v), s: 'money' }])); const r1 = sh.rows.length;
      sh.row([{ v: 'Total activos financieros', s: 'tot' }, { f: `SUM(B${r0}:B${r1})`, v: c(bs.activos), s: 'moneyTot' }]); const rA = sh.rows.length;
      const P0 = [['Tarjetas de crédito', bs.tarjetas], ['Préstamos bancarios', bs.prestamosBanc], ['Créditos personales', bs.creditosPers], ['Otras cuentas por pagar', bs.otrasCxp]];
      sh.row([{ v: 'PASIVOS FINANCIEROS', s: 'sub' }]); const p0 = sh.rows.length + 1; P0.forEach(([l, v]) => sh.row([l, { v: c(v), s: 'money' }])); const p1 = sh.rows.length;
      sh.row([{ v: 'Total pasivos financieros', s: 'tot' }, { f: `SUM(B${p0}:B${p1})`, v: c(bs.pasivos), s: 'moneyTot' }]); const rP = sh.rows.length;
      sh.blank(); sh.row([{ v: 'PATRIMONIO FINANCIERO NETO', s: 'tot' }, { f: `B${rA}-B${rP}`, v: c(bs.patrimonio), s: 'moneyTot' }]);
      sh.blank(); head(sh, ['Plazo', 'Activos', 'Pasivos']); sh.row(['Corto plazo (≤ 12 meses)', { v: c(bs.activosCorto), s: 'money' }, { v: c(bs.pasCorto), s: 'money' }]); sh.row(['Largo plazo', { v: c(bs.activosLargo), s: 'money' }, { v: c(bs.pasLargo), s: 'money' }]);
      sh.row([{ v: 'El cupo disponible de las tarjetas no se considera dinero propio ni patrimonio.', s: 'note' }]);
      const ev = patrimonySeries(t.slice(0, 7), 12), se = wb.sheet('Evolución patrimonial', { cols: [16, 18, 18, 18] }); names.push(se.name); title(se, 'Evolución patrimonial', 'Saldos al cierre de cada mes');
      head(se, ['Mes', 'Activos', 'Pasivos', 'Patrimonio neto']); ev.forEach((x, i) => { const R = 5 + i; se.row([A.mName(x.mk), { v: c(x.act), s: 'money' }, { v: c(x.pas), s: 'money' }, { f: `B${R}-C${R}`, v: c(x.pat), s: 'money' }]); });
      wb.chart(se, { type: 'line', title: 'Patrimonio financiero neto', from: [5, 3], to: [13, 20], cat: { ref: se.range(0, 4, 3 + ev.length), values: ev.map(x => A.mName(x.mk)) }, series: [{ name: 'Patrimonio', ref: se.range(3, 4, 3 + ev.length), values: ev.map(x => c(x.pat)), color: '#0B2D63' }, { name: 'Pasivos', ref: se.range(2, 4, 3 + ev.length), values: ev.map(x => c(x.pas)), color: '#D12B20' }] });
    }
    if (m.has('flujo')) {
      const f = C.cashFlow(S(), d.a, d.b), sh = wb.sheet('Flujo de efectivo', { cols: [44, 14, 18] }); names.push(sh.name); title(sh, 'Flujo de efectivo real', d.label + ' · cuentas de disponibilidad inmediata');
      head(sh, ['Concepto', 'Movimientos', 'Valor']); sh.row(['Saldo inicial de efectivo', '', { v: c(f.inicial), s: 'money' }]); const rI = sh.rows.length; const tots = [];
      for (const act of ['op', 'inv', 'fin']) { sh.row([{ v: ACT[act].toUpperCase(), s: 'sub' }]); const s0 = sh.rows.length + 1; f.lines.filter(l => l.act === act).forEach(l => sh.row([(l.dir === 'in' ? 'Entrada: ' : 'Salida: ') + l.key, { v: l.n, s: 'int' }, { v: c(l.dir === 'in' ? l.total : -l.total), s: 'money' }])); const s1 = sh.rows.length; const net = f.lines.filter(l => l.act === act).reduce((x, l) => x + (l.dir === 'in' ? l.total : -l.total), 0); sh.row([{ v: 'Flujo neto · ' + ACT[act].toLowerCase(), s: 'tot' }, { v: '', s: 'tot' }, s1 >= s0 ? { f: `SUM(C${s0}:C${s1})`, v: c(net), s: 'moneyTot' } : { v: 0, s: 'moneyTot' }]); tots.push(sh.rows.length); }
      sh.row([{ v: 'Flujo neto total', s: 'tot' }, { v: '', s: 'tot' }, { f: tots.map(r => 'C' + r).join('+'), v: c(f.neto), s: 'moneyTot' }]); const rN = sh.rows.length;
      sh.row([{ v: 'Saldo final de efectivo', s: 'tot' }, { v: '', s: 'tot' }, { f: `C${rI}+C${rN}`, v: c(f.final), s: 'moneyTot' }]);
      sh.row([{ v: 'Las transferencias entre cuentas propias no se cuentan como entradas ni salidas.', s: 'note' }]);
    }
    if (m.has('proyeccion')) {
      const P = C.projection(S(), today(), 360, 'normal'), sh = wb.sheet('Flujo proyectado', { cols: [26, 18, 18, 18, 18, 12] }); names.push(sh.name); title(sh, 'Flujo de efectivo proyectado', '12 meses desde ' + today() + ' · escenario normal · valores estimados');
      head(sh, ['Periodo', 'Saldo inicial', 'Entradas esperadas', 'Salidas comprometidas', 'Saldo final', 'Déficit']);
      P.blocks.forEach((b, i) => { const R = 5 + i; sh.row([b.from + ' a ' + b.to, i ? { f: `E${R - 1}`, v: c(b.inicial), s: 'money' } : { v: c(b.inicial), s: 'money' }, { v: c(b.entradas), s: 'money' }, { v: c(b.salidas), s: 'money' }, { f: `B${R}+C${R}-D${R}`, v: c(b.final), s: 'money' }, { f: `IF(E${R}<0,"Sí","No")`, v: b.deficit ? 'Sí' : 'No' }]); });
      sh.autofilter(0, 3, 5, 3 + P.blocks.length);
      wb.chart(sh, { type: 'line', title: 'Saldo final proyectado', from: [7, 3], to: [15, 20], cat: { ref: sh.range(0, 4, 3 + P.blocks.length), values: P.blocks.map(b => b.from + ' a ' + b.to) }, series: [{ name: 'Saldo final', ref: sh.range(4, 4, 3 + P.blocks.length), values: P.blocks.map(b => c(b.final)), color: '#E2660A' }] });
    }
    if (m.has('tarjetas')) {
      const sh = wb.sheet('Tarjetas', { cols: [26, 16, 14, 16, 16, 16, 12, 16, 16, 14, 16, 16] }); names.push(sh.name); title(sh, 'Detalle de tarjetas de crédito', 'Al ' + t);
      head(sh, ['Tarjeta', 'Institución', 'Marca', 'Cupo total', 'Utilizado', 'Disponible', '% uso', 'Facturado', 'Pago mínimo', 'Próximo pago', 'Diferidos pendientes', 'Intereses del año']);
      const L = cards(); L.forEach((a, i) => { const x = C.cardInfo(S(), a, t), R = 5 + i; sh.row([a.name, x.card.institution || '', x.card.brand || '', { v: c(x.limit), s: 'money' }, { v: c(x.debt), s: 'money' }, { f: `MAX(0,D${R}-E${R})`, v: c(x.available), s: 'money' }, { f: `IF(D${R}>0,E${R}/D${R},0)`, v: x.util || 0, s: 'pct' }, { v: c(x.facturado), s: 'money' }, { v: c(x.minimo), s: 'money' }, { date: x.nextPayDate }, { v: c(x.diferidoPendiente), s: 'money' }, { v: c(x.interesesAnio), s: 'money' }]); });
      const cons = d.list.filter(mv => cards().some(a => a.id === mv.accountId) && mv.type !== 'transferencia' || (mv.type === 'transferencia' && cards().some(a => a.id === mv.accountId)));
      const sc = wb.sheet('Consumos con tarjeta', { cols: [12, 22, 34, 22, 20, 22, 14] }); names.push(sc.name); title(sc, 'Historial de consumos con tarjeta'); head(sc, ['Fecha', 'Tarjeta', 'Establecimiento / descripción', 'Categoría', 'Subcategoría', 'Tipo de cargo', 'Valor']);
      cons.forEach(mv => sc.row([{ date: mv.date }, accName(mv.accountId), mv.desc || '', A.catName(mv.catId), mv.sub || '', mv.type === 'transferencia' ? 'Avance de efectivo' : (C.CARD_KINDS[(mv.card || {}).kind] || 'Compra corriente'), { v: c(mv.type === 'ingreso' ? -mv.amount : mv.amount), s: 'money' }]));
      const ce = 4 + Math.max(1, cons.length); if (!cons.length) sc.row(['', 'Sin consumos en el periodo']); sc.row([{ v: 'Total', s: 'tot' }, ...Array(5).fill({ v: '', s: 'tot' }), { f: `SUBTOTAL(109,G5:G${ce})`, v: c(cons.reduce((x, mv) => x + (mv.type === 'ingreso' ? -mv.amount : mv.amount), 0)), s: 'moneyTot' }]); sc.autofilter(0, 3, 6, ce - 1);
    }
    if (m.has('tarjetas') || m.has('creditos')) {
      const pays = []; d.list.forEach(mv => { if (mv.link && mv.link.kind === 'cardpay') pays.push([mv.date, 'Pago de tarjeta (' + mv.link.payType + ')', accName(mv.toAccountId), accName(mv.accountId), mv.amount, 0, 0, mv.amount]); });
      for (const a of loans()) C.loanPays(S(), a).filter(p => p.date >= d.a && p.date <= d.b).forEach(p => pays.push([p.date, 'Crédito (' + p.payType + ')', a.name, accName(p.movs[0].accountId), p.capital, p.interest + p.mora, p.insurance + p.fee, p.total]));
      pays.sort((x, y) => x[0].localeCompare(y[0]));
      const sp = wb.sheet('Historial de pagos', { cols: [12, 24, 26, 22, 14, 14, 16, 14] }); names.push(sp.name); title(sp, 'Historial de pagos de tarjetas y créditos'); head(sp, ['Fecha', 'Tipo', 'Obligación', 'Desde la cuenta', 'Capital', 'Intereses', 'Seguros y cargos', 'Total']);
      pays.forEach(p => sp.row([{ date: p[0] }, p[1], p[2], p[3], { v: c(p[4]), s: 'money' }, { v: c(p[5]), s: 'money' }, { v: c(p[6]), s: 'money' }, { v: c(p[7]), s: 'money' }]));
      const pe = 4 + Math.max(1, pays.length); if (!pays.length) sp.row(['', 'Sin pagos en el periodo']); sp.row([{ v: 'Total', s: 'tot' }, ...Array(3).fill({ v: '', s: 'tot' }), ...['E', 'F', 'G', 'H'].map((L, k) => ({ f: `SUBTOTAL(109,${L}5:${L}${pe})`, v: c(pays.reduce((x, p) => x + p[4 + k], 0)), s: 'moneyTot' }))]); sp.autofilter(0, 3, 7, pe - 1);
    }
    if (m.has('creditos')) {
      const sh = wb.sheet('Créditos vigentes', { cols: [24, 22, 20, 16, 16, 10, 12, 16, 12, 14, 16, 22] }); names.push(sh.name); title(sh, 'Créditos y deudas vigentes', 'Al ' + t);
      head(sh, ['Crédito', 'Acreedor', 'Tipo', 'Valor original', 'Saldo pendiente', 'Tasa %', 'Tipo de tasa', 'Cuota', 'Restantes', 'Finaliza', 'Intereses por pagar', 'Finalidad']);
      loans().forEach(a => { const i = C.loanInfo(S(), a, t), L = i.L; sh.row([a.name, L.creditor || '', C.LOAN_KINDS[L.kind] || '', { v: c(L.original || 0), s: 'money' }, { v: c(i.balance), s: 'money' }, { v: L.rate || 0 }, L.rateType || 'nominal', { v: c(i.monthlyPayment), s: 'money' }, { v: i.remaining, s: 'int' }, i.endDate ? { date: i.endDate } : '', { v: c(i.interestPending), s: 'money' }, L.purpose || '']); });
      const n = loans().length; if (n) { const LI = loans().map(a => C.loanInfo(S(), a, t)); sh.row([{ v: 'Total', s: 'tot' }, { v: '', s: 'tot' }, { v: '', s: 'tot' }, { f: `SUM(D5:D${4 + n})`, v: c(LI.reduce((x, i) => x + (i.L.original || 0), 0)), s: 'moneyTot' }, { f: `SUM(E5:E${4 + n})`, v: c(LI.reduce((x, i) => x + i.balance, 0)), s: 'moneyTot' }]); }
      const sa = wb.sheet('Tablas de amortización', { cols: [24, 8, 12, 16, 14, 14, 16, 14, 16, 12] }); names.push(sa.name); title(sa, 'Tablas de amortización', 'Proyección desde el saldo actual al ' + t);
      head(sa, ['Crédito', 'N.º', 'Vence', 'Saldo inicial', 'Capital', 'Intereses', 'Seguros y otros', 'Cuota', 'Saldo', 'Estado']); let k = 0;
      loans().forEach(a => { const i = C.loanInfo(S(), a, t); i.rows.forEach(r => { const R = 5 + k++; sa.row([a.name, { v: i.pays.length + r.n, s: 'int' }, { date: r.date }, { v: c(r.start), s: 'money' }, { v: c(r.capital), s: 'money' }, { v: c(r.interest), s: 'money' }, { v: c(r.insurance + r.other), s: 'money' }, { f: `E${R}+F${R}+G${R}`, v: c(r.total), s: 'money' }, { f: `D${R}-E${R}`, v: c(r.end), s: 'money' }, r.status]); }); });
      if (k) sa.autofilter(0, 3, 9, 3 + k);
    }
    if (m.has('cxc')) {
      const sh = wb.sheet('Cuentas por cobrar', { cols: [24, 26, 22, 12, 16, 16, 16, 12, 22, 22, 10] }); names.push(sh.name); title(sh, 'Cuentas por cobrar', 'Al ' + t);
      head(sh, ['Deudor', 'Concepto', 'Categoría', 'Origen', 'Valor original', 'Cobrado', 'Saldo pendiente', 'Vence', 'Estado', 'Tramo', 'Días']);
      const I = cxcs().map(a => C.cxcInfo(S(), a, t)); I.forEach((i, k) => { const R = 5 + k; sh.row([i.X.debtor || i.a.name, i.X.concept || '', C.CXC_KINDS[i.X.cat] || '', i.X.originDate ? { date: i.X.originDate } : '', { v: c(i.original), s: 'money' }, { v: c(i.collected), s: 'money' }, { v: c(i.balance), s: 'money' }, i.X.dueDate ? { date: i.X.dueDate } : '', i.status, C.BUCKETS[i.bucket] || 'Cobrada', { v: i.days, s: 'int' }]); });
      const n = I.length; if (n) { sh.row([{ v: 'Total', s: 'tot' }, ...Array(3).fill({ v: '', s: 'tot' }), { f: `SUM(E5:E${4 + n})`, v: c(I.reduce((x, i) => x + i.original, 0)), s: 'moneyTot' }, { f: `SUM(F5:F${4 + n})`, v: c(I.reduce((x, i) => x + i.collected, 0)), s: 'moneyTot' }, { f: `SUM(G5:G${4 + n})`, v: c(I.reduce((x, i) => x + i.balance, 0)), s: 'moneyTot' }]); sh.autofilter(0, 3, 10, 3 + n); }
      const sa = wb.sheet('Antigüedad de saldos', { cols: [30, 12, 18] }); names.push(sa.name); title(sa, 'Antigüedad de saldos por cobrar'); head(sa, ['Tramo', 'Cuentas', 'Saldo']);
      Object.entries(C.BUCKETS).forEach(([b, l]) => sa.row([l, { f: `COUNTIF('Cuentas por cobrar'!J5:J${4 + Math.max(1, n)},A${sa.rows.length + 1})`, v: I.filter(i => i.bucket === b).length, s: 'int' }, { f: `SUMIF('Cuentas por cobrar'!J5:J${4 + Math.max(1, n)},A${sa.rows.length + 1},'Cuentas por cobrar'!G5:G${4 + Math.max(1, n)})`, v: c(I.filter(i => i.bucket === b).reduce((x, i) => x + i.balance, 0)), s: 'money' }]));
      sa.row([{ v: 'El saldo se agrupa por el tramo de la cuota impaga más antigua.', s: 'note' }]);
    }
    if (m.has('salud')) {
      const H = C.health(S(), today(), A.monthSummary), sh = wb.sheet('Salud financiera', { cols: [40, 18, 12, 60] }); names.push(sh.name); title(sh, 'Indicadores de endeudamiento y salud financiera', 'Calificación interna orientativa: ' + (H.rating || 'sin datos suficientes') + ' · no es un score crediticio oficial');
      head(sh, ['Indicador', 'Valor', 'Puntaje (0-4)', 'Fórmula']); H.I.forEach(i => sh.row([i.name, i.insuf || i.val == null ? 'Sin datos suficientes' : (i.unit === '%' ? { v: i.val / 100, s: 'pct' } : i.unit === 'USD' ? { v: c(i.val), s: 'money' } : { v: Math.round(i.val * 10) / 10 }), i.insuf || i.score == null ? '' : { v: i.score, s: 'int' }, i.formula]));
      sh.blank(); sh.row([{ v: 'Calificación', s: 'tot' }, { v: H.rating || 'Sin datos suficientes', s: 'tot' }]);
    }
    return names;
  };

  /* ---------- PDF: secciones de los módulos ---------- */
  M.pdfExtra = (X, d, det, mods) => {
    X.lineChart = (pts, h) => { const P = X.P; X.need(h + 24); const top = X.y, vals = pts.map(p => p.v), mn = Math.min(0, ...vals), mx = Math.max(1, ...vals), ys = v => top + h - ((v - mn) / ((mx - mn) || 1)) * h, xs = i => X.M + 50 + (X.CW - 60) * (pts.length > 1 ? i / (pts.length - 1) : .5);
      for (let k = 0; k <= 3; k++) { const v = mn + (mx - mn) * k / 3; P.line(X.M + 50, ys(v), X.M + X.CW, ys(v), { color: '#e3e3e8' }); P.text(X.M + 44, ys(v) + 3, A.money0(v).replace(/\u00a0/g, ' '), { size: 7, color: '#6c6c74', align: 'right' }); }
      P.polyline(pts.map((p, i) => [xs(i), ys(p.v)]), { color: '#0b2d63', lw: 1.8 }); pts.forEach((p, i) => { P.circle(xs(i), ys(p.v), 2.4, { fill: p.v < 0 ? '#d12b20' : '#0b2d63' }); P.text(xs(i), top + h + 11, p.l, { size: 7, color: '#6c6c74', align: 'center' }); }); X.y = top + h + 20; };
    const m = new Set(mods || MODS.map(x => x[0])), t = d.b < today() ? d.b : today(), P = X.P, mo = X.mo;
    const kv = (pairs) => { X.need(16 * Math.ceil(pairs.length / 2) + 6); const w = (X.CW - 10) / 2; pairs.forEach(([l, v, col], i) => { const x = X.M + (i % 2) * (w + 10), y = X.y + Math.floor(i / 2) * 16; P.text(x, y + 11, P.fit(l, 9, w - 100), { size: 9, color: '#6c6c74' }); P.text(x + w, y + 11, v, { size: 9.5, bold: true, align: 'right', color: col || '#111114' }); }); X.y += 16 * Math.ceil(pairs.length / 2) + 6; };
    if (m.has('situacion')) {
      const bs = C.balanceSheet(S(), t); X.section('Estado de situación financiera personal (al ' + t + ')', 220);
      X.table([{ t: 'Activos financieros', w: X.CW / 2 - 70 }, { t: 'Valor', w: 70, al: 'r' }, { t: 'Pasivos financieros', w: X.CW / 2 - 70 }, { t: 'Valor', w: 70, al: 'r' }],
        [['Efectivo', mo(bs.efectivo), 'Tarjetas de crédito', mo(bs.tarjetas)], ['Bancos', mo(bs.bancos), 'Préstamos bancarios', mo(bs.prestamosBanc)], ['Ahorros', mo(bs.ahorros), 'Créditos personales', mo(bs.creditosPers)], ['Inversiones y restringidos', mo(bs.inversiones), 'Otras cuentas por pagar', mo(bs.otrasCxp)], ['Cuentas por cobrar', mo(bs.cxc), '', ''], Object.assign(['Total activos', mo(bs.activos), 'Total pasivos', mo(bs.pasivos)], { bold: true }), Object.assign(['Patrimonio financiero neto', mo(bs.patrimonio), 'Corto plazo: activos / pasivos', mo(bs.activosCorto) + ' / ' + mo(bs.pasCorto)], { bold: true })]);
      const ev = patrimonySeries(t.slice(0, 7), 12); X.section('Evolución patrimonial (12 meses)', 140); X.lineChart(ev.map(x => ({ l: A.mShort(x.mk), v: x.pat })), 110);
    }
    if (m.has('flujo')) {
      const f = C.cashFlow(S(), d.a, d.b); X.section('Flujo de efectivo real', 120);
      kv([['Saldo inicial de efectivo', mo(f.inicial)], ['Total de entradas', mo(f.entradas), '#178a4c'], ['Total de salidas', mo(f.salidas), '#d12b20'], ['Flujo neto', mo(f.neto)], ['Saldo final de efectivo', mo(f.final)], ['Actividades operativas', mo(f.op)], ['Actividades de inversión', mo(f.inv)], ['Actividades de financiamiento', mo(f.fin)]]);
      X.table([{ t: 'Actividad', w: 120 }, { t: 'Concepto', w: X.CW - 300 }, { t: 'Movs.', w: 60, al: 'r' }, { t: 'Valor', w: 120, al: 'r' }], f.lines.map(l => { const r = [ACT[l.act].replace('Actividades ', ''), (l.dir === 'in' ? 'Entrada: ' : 'Salida: ') + l.key, String(l.n), (l.dir === 'in' ? '+' : '-') + mo(l.total)]; r.colors = [0, 0, 0, l.dir === 'in' ? '#178a4c' : '#d12b20']; return r; }));
    }
    if (m.has('proyeccion')) {
      const Pj = C.projection(S(), today(), det ? 360 : 180, 'normal'); X.section(`Flujo de efectivo proyectado (${det ? 12 : 6} meses, escenario normal)`, 140);
      kv([['Saldo inicial', mo(Pj.inicial)], ['Entradas esperadas', mo(Pj.entradas), '#178a4c'], ['Salidas comprometidas', mo(Pj.salidas), '#d12b20'], ['Saldo final proyectado', mo(Pj.final), Pj.final < 0 ? '#d12b20' : '#111114'], ['Periodos con déficit', String(Pj.deficitBlocks)], ['Necesidad de liquidez', mo(Pj.necesidad)]]);
      X.table([{ t: 'Periodo', w: 160 }, { t: 'Saldo inicial', w: (X.CW - 160) / 4, al: 'r' }, { t: 'Entradas', w: (X.CW - 160) / 4, al: 'r' }, { t: 'Salidas', w: (X.CW - 160) / 4, al: 'r' }, { t: 'Saldo final', w: (X.CW - 160) / 4, al: 'r' }], Pj.blocks.map(b => { const r = [b.from + ' a ' + b.to, mo(b.inicial), mo(b.entradas), mo(b.salidas), mo(b.final)]; r.colors = [0, 0, 0, 0, b.deficit ? '#d12b20' : 0]; return r; }));
    }
    if (m.has('tarjetas') && cards().length) {
      X.section('Tarjetas de crédito', 80);
      X.table([{ t: 'Tarjeta', w: 110 }, { t: 'Cupo', w: 65, al: 'r' }, { t: 'Utilizado', w: 65, al: 'r' }, { t: 'Disponible', w: 65, al: 'r' }, { t: 'Uso', w: 40, al: 'r' }, { t: 'Facturado', w: 60, al: 'r' }, { t: 'Mínimo', w: 55, al: 'r' }, { t: 'Pago', w: X.CW - 460, al: 'r' }], cards().map(a => { const x = C.cardInfo(S(), a, t); return [a.name, mo(x.limit), mo(x.debt), mo(x.available), x.util == null ? '—' : Math.round(x.util * 100) + '%', mo(x.facturado), mo(x.minimo), x.nextPayDate]; }));
      if (det) { const cons = d.list.filter(mv => cards().some(a => a.id === mv.accountId)); X.section(`Consumos con tarjeta (${cons.length})`, 60); X.table([{ t: 'Fecha', w: 60 }, { t: 'Tarjeta', w: 90 }, { t: 'Establecimiento', w: X.CW - 360 }, { t: 'Categoría', w: 130 }, { t: 'Valor', w: 80, al: 'r' }], cons.map(mv => [mv.date, accName(mv.accountId), mv.desc || '—', mv.type === 'transferencia' ? 'Avance de efectivo' : A.catName(mv.catId), mo(mv.type === 'ingreso' ? -mv.amount : mv.amount)])); }
    }
    if (m.has('creditos') && loans().length) {
      X.section('Créditos vigentes', 80);
      X.table([{ t: 'Crédito', w: 110 }, { t: 'Acreedor', w: 90 }, { t: 'Saldo', w: 70, al: 'r' }, { t: 'Tasa', w: 45, al: 'r' }, { t: 'Cuota', w: 65, al: 'r' }, { t: 'Restan', w: 45, al: 'r' }, { t: 'Finaliza', w: X.CW - 425, al: 'r' }], loans().map(a => { const i = C.loanInfo(S(), a, t); return [a.name, i.L.creditor || '', mo(i.balance), (i.L.rate || 0).toFixed(2).replace('.', ',') + '%', mo(i.monthlyPayment), String(i.remaining), i.endDate || '—']; }));
      if (det) loans().forEach(a => { const i = C.loanInfo(S(), a, t); X.section('Tabla de amortización · ' + a.name, 60); X.table([{ t: 'N.º', w: 35, al: 'r' }, { t: 'Vence', w: 65 }, { t: 'Saldo inicial', w: 75, al: 'r' }, { t: 'Capital', w: 65, al: 'r' }, { t: 'Intereses', w: 65, al: 'r' }, { t: 'Seguros', w: 60, al: 'r' }, { t: 'Cuota', w: 70, al: 'r' }, { t: 'Saldo', w: X.CW - 435, al: 'r' }], i.rows.map(r => [String(i.pays.length + r.n), r.date, mo(r.start), mo(r.capital), mo(r.interest), mo(r.insurance + r.other), mo(r.total), mo(r.end)])); });
    }
    if (m.has('cxc') && cxcs().length) {
      const I = cxcs().map(a => C.cxcInfo(S(), a, t)); X.section('Cuentas por cobrar y antigüedad de saldos', 80);
      X.table([{ t: 'Deudor', w: 120 }, { t: 'Original', w: 70, al: 'r' }, { t: 'Cobrado', w: 70, al: 'r' }, { t: 'Saldo', w: 70, al: 'r' }, { t: 'Estado', w: 100 }, { t: 'Días', w: X.CW - 430, al: 'r' }], I.map(i => [i.X.debtor || i.a.name, mo(i.original), mo(i.collected), mo(i.balance), i.status, String(i.days)]));
      X.table([{ t: 'Tramo', w: X.CW - 180 }, { t: 'Cuentas', w: 60, al: 'r' }, { t: 'Valor', w: 120, al: 'r' }], Object.entries(C.BUCKETS).map(([b, l]) => [l, String(I.filter(i => i.bucket === b).length), mo(I.filter(i => i.bucket === b).reduce((x, i) => x + (b === 'porvencer' ? i.balance : i.overdueAmt), 0))]));
    }
    if (m.has('salud')) {
      const H = C.health(S(), today(), A.monthSummary); X.section('Evaluación de salud financiera', 120);
      X.need(30); P.text(X.M, X.y + 14, 'Calificación interna: ' + (H.rating || 'sin datos suficientes'), { size: 13, bold: true, color: '#0b2d63' }); X.y += 22; P.text(X.M, X.y + 8, 'Evaluación orientativa para control personal; no es un score crediticio oficial.', { size: 8.5, color: '#6c6c74' }); X.y += 16;
      X.table([{ t: 'Indicador', w: 190 }, { t: 'Valor', w: 110, al: 'r' }, { t: 'Puntaje', w: 50, al: 'r' }, { t: 'Fórmula', w: X.CW - 350 }], H.I.map(i => [i.name, i.insuf || i.val == null ? 'Sin datos suficientes' : i.unit === '%' ? i.val.toFixed(1).replace('.', ',') + '%' : i.unit === 'USD' ? mo(i.val) : i.val.toFixed(1).replace('.', ',') + ' ' + i.unit, i.insuf || i.score == null ? '—' : String(i.score) + '/4', i.formula]));
    }
  };

  /* ---------- Configuración: ajustes de los módulos ---------- */
  function configExtra() {
    let dz = $('#cfgData'); if (!dz) { dz = document.createElement('div'); dz.id = 'cfgData'; $('#v-config').prepend(dz); }
    const go = [['respaldos', 'Copias de seguridad', 'Guardar, restaurar e historial de copias'], ['informes', 'Exportar a Excel o PDF', 'Informes por periodo'], ['datos', 'Papelera, actividad y seguridad', 'Recuperar lo eliminado, deshacer cambios, verificación'], ['cuentas', 'Cuentas y monedas', 'Cuentas líquidas o restringidas']];
    const on = modOn();
    dz.innerHTML = `<div class="card"><h2>Control adicional</h2><p class="note" style="margin-top:0">Elige qué secciones quieres usar. Al quitar una, sus datos no se borran: solo se ocultan.</p>${EXTRA.map(([k, l]) => `<label class="fr sw"><span>${l}</span><input type="checkbox" data-mod="${k}"${on[k] ? ' checked' : ''}></label>`).join('')}</div>
    <div class="card"><h2>Datos y copias de seguridad</h2><button class="btn pri" id="cfBk" style="width:100%;margin-bottom:8px">Guardar copia ahora en Archivos / iCloud Drive</button>${go.map(([k, l, d]) => `<button class="row" data-tk="${k}"><span class="t"><b>${l}</b><span>${d}</span></span><span class="mute">›</span></button>`).join('')}</div>`;
    dz.querySelectorAll('[data-mod]').forEach(c => c.onchange = () => { const f = finCfg(), b = JSON.parse(JSON.stringify(f)); f.mods = { ...(f.mods || {}), [c.dataset.mod]: c.checked }; A.logA('modificar', 'app', '', 'Secciones adicionales', b, f); A.persist([], true); buildNav(); highlight('config'); A.toast(c.checked ? 'Sección activada' : 'Sección oculta (sus datos se conservan)'); });
    $('#cfBk').onclick = () => A.exportBackupDialog && A.exportBackupDialog(); dz.querySelectorAll('[data-tk]').forEach(b => b.onclick = () => A.go(b.dataset.tk));
    let box = $('#cfgFin'); if (!box) { box = document.createElement('div'); box.id = 'cfgFin'; box.className = 'grid2'; $('#v-config').appendChild(box); }
    const f = cfgFin(), H = { ...C.HEALTH_DEFAULT, ...(f.health || {}) }, sc = { ...C.SCEN, ...(f.scen || {}) }, multi = Object.keys(f.fx).length || accs().some(a => a.currency && a.currency !== 'USD');
    const HL = { endeud: 'Endeudamiento % (menor es mejor)', carga: 'Carga financiera % (menor es mejor)', util: 'Uso de tarjetas % (menor es mejor)', ahorro: 'Capacidad de ahorro % (mayor es mejor)', cobertura: 'Cobertura de liquidez, veces (mayor es mejor)', fondo: 'Fondo de emergencia, meses (mayor es mejor)' };
    box.innerHTML = `<div class="card"><h2>Tarjetas de crédito <button class="link" id="cfCard">Agregar</button></h2>${cards().map(a => `<div class="row" style="cursor:default"><span class="t"><b>${E(a.name)}</b><span>${E((a.card || {}).institution || 'Completa sus datos')} · corte ${(a.card || {}).cutDay || '—'} · pago ${(a.card || {}).payDay || '—'} · ${E((a.card || {}).status || 'activa')}</span></span><button class="btn sm" data-cfc="${E(a.id)}">Editar</button></div>`).join('') || '<div class="empty">Sin tarjetas.</div>'}
      <h3>Niveles de utilización (%)</h3><div class="filters"><label>Verde hasta<input class="in" id="u0" value="${f.util[0]}" inputmode="decimal"></label><label>Amarillo hasta<input class="in" id="u1" value="${f.util[1]}" inputmode="decimal"></label><label>Naranja hasta<input class="in" id="u2" value="${f.util[2]}" inputmode="decimal"></label></div><p class="note">Indicadores internos de control, no una calificación crediticia.</p></div>
      ${multi ? `<div class="card"><h2>Monedas</h2><p class="note" style="margin-top:0">Moneda principal: dólar estadounidense (USD). Para cuentas en otra moneda, indica cuántos USD vale 1 unidad (una por línea, por ejemplo «EUR=1,08»). Los saldos se convierten para los totales consolidados.</p><textarea class="in" id="fxT" rows="3">${E(Object.entries(f.fx).map(([k, v]) => k + '=' + String(v).replace('.', ',')).join('\n'))}</textarea>
      </div>` : ''}
      <div class="card"><h2>Guardar ajustes</h2><button class="btn pri" id="cfSave" style="width:100%">Guardar ajustes de tarjetas</button><p class="neg" id="cfE"></p></div>`;
    $('#cfCard').onclick = () => cardForm(); $$('[data-cfc]').forEach(b => b.onclick = () => cardForm(accs().find(a => a.id === b.dataset.cfc)));
    $('#cfSave').onclick = () => { const p = x => parseFloat(String(x).replace(',', '.'));
      const util = ['#u0', '#u1', '#u2'].map(q => p($(q).value)); if (util.some(x => !isFinite(x)) || !(util[0] < util[1] && util[1] < util[2])) return $('#cfE').textContent = 'Los niveles de utilización deben ser crecientes.';
      const fx = { ...f.fx }; if ($('#fxT')) { for (const k in fx) delete fx[k]; } for (const line of ($('#fxT') ? $('#fxT').value : '').split('\n').map(x => x.trim()).filter(Boolean)) { const [k, v] = line.split('='); const r = p(v); if (!/^[A-Za-z]{3}$/.test((k || '').trim()) || !(r > 0)) return $('#cfE').textContent = 'Revisa los tipos de cambio: «EUR=1,08».'; fx[k.trim().toUpperCase()] = r; }
      const scen = { ...(f.scen || {}) }; $$('[data-sc]').forEach(i => { const [k, q] = i.dataset.sc.split('.'); scen[k] = scen[k] || {}; scen[k][q] = p(i.value); });
      const health = { ...(f.health || {}) }; for (const i of $$('[data-h]')) { const arr = i.value.split(';').map(p); if (arr.length !== 4 || arr.some(x => !isFinite(x))) return $('#cfE').textContent = 'Cada umbral necesita 4 números separados por «;».'; health[i.dataset.h] = arr; }
      const b = JSON.parse(JSON.stringify(f)); Object.assign(f, { util, fx, scen, health }); A.logA('modificar', 'app', '', 'Ajustes financieros', b, f); A.persist([], true); A.toast('Ajustes guardados'); A.render(); };
  }

  /* ---------- Integración con la app ---------- */
  M.init = api => {
    A = api;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    [['cuentas', 'Cuentas financieras'], ['tarjetas', 'Tarjetas de crédito'], ['creditos', 'Créditos y deudas'], ['cxc', 'Cuentas por cobrar'], ['flujo', 'Flujo de efectivo'], ['proyeccion', 'Proyecciones financieras'], ['salud', 'Salud financiera'], ['calendario', 'Calendario financiero'], ['informes', 'Informes y exportaciones']].forEach(([k, l]) => view(k, l));
    A.TITLES.inicio = 'Inicio'; A.TITLES.movimientos = 'Ingresos y gastos'; A.TITLES.presupuesto = 'Presupuestos';
    buildNav();
  };
  M.afterRender = tab => {
    const sig = JSON.stringify(modOn()); if (sig !== buildNav.sig) { buildNav.sig = sig; buildNav(); }
    highlight(tab);
    if (tab === 'inicio') renderInicioExtra();
    if (tab === 'config') configExtra();
    if (CFG_SUB.includes(tab)) cfgSub(tab);
    const w = document.getElementById('bkWarn'); if (w) w.classList.toggle('offpage', !['inicio', 'config', 'respaldos'].includes(tab));
  };
  function cfgSub(tab) {
    const v = $('#v-' + tab); let s = v.querySelector('.cfgsub'); if (!s) { s = document.createElement('div'); s.className = 'cfgsub'; v.prepend(s); }
    s.innerHTML = `<button class="link" data-tk="config">‹ Configuración</button>`;
    s.querySelectorAll('[data-tk]').forEach(b => b.onclick = () => A.go(b.dataset.tk));
  }
  function segTop(tab, items) {
    const v = $('#v-' + tab); let s = v.querySelector('.topseg'); if (!s) { s = document.createElement('div'); s.className = 'seg topseg'; v.prepend(s); }
    s.innerHTML = items.map(([k, l]) => `<button type="button" data-tk="${k}" aria-pressed="${k === tab}">${l}</button>`).join('');
    s.querySelectorAll('[data-tk]').forEach(b => b.onclick = () => A.go(b.dataset.tk));
  }
  M.cardPay = a => cardPayForm(a); M.finCat = finCat;
  M.ensureCat = ensureCat; M.cardForm = a => cardForm(a); M.reconcile = a => reconcile(a); M.newMov = newMov; M.commit = commit; M.cxcForm = a => cxcForm(a); M.cxcPay = a => cxcPayForm(a);
  M.loanPay = a => { if (a) return loanPayForm(a); const L = loans().filter(x => C.loanInfo(S(), x, today()).balance > 0); if (L.length === 1) return loanPayForm(L[0]);
    const s = A.sheet('¿Qué crédito pagas?', L.map(x => `<button class="row" data-lp="${E(x.id)}"><span class="t"><b>${E(x.name)}</b><span>Saldo ${$m(C.loanInfo(S(), x, today()).balance)}</span></span><span class="mute">›</span></button>`).join('') || '<div class="empty">No tienes créditos con saldo.</div>');
    s.el.querySelectorAll('[data-lp]').forEach(b => b.onclick = () => { s.close(); loanPayForm(loans().find(x => x.id === b.dataset.lp)); }); };
  M.formAccounts = sel => accs().filter(a => (C.isFin(a) || (C.isCard(a) && (a.card || {}).status !== 'cancelada' && (a.card || {}).status !== 'inactiva')) || a.id === sel);

  const CSS = `
.side{display:none}
@media(min-width:900px){.side{display:flex;flex-direction:column;gap:2px;position:fixed;left:0;top:0;bottom:0;width:238px;padding:calc(env(safe-area-inset-top) + 16px) 10px 16px;background:var(--card);border-right:1px solid var(--line);overflow-y:auto;z-index:25}
 .sideH{font-weight:700;font-size:18px;padding:4px 10px 12px;color:var(--navy)}
 .sideI{display:flex;align-items:center;gap:10px;border:0;background:none;text-align:left;padding:9px 10px;border-radius:10px;font-size:14px;color:var(--ink);cursor:pointer;min-height:40px}
 .sideI svg{width:20px;height:20px;flex:none;color:var(--mute)}.sideI:hover{background:var(--card2)}
 .sideI[aria-current=page]{background:var(--navyBg);color:#fff}.sideI[aria-current=page] svg{color:#fff}
 #app.app{margin-left:238px!important;margin-right:0!important;max-width:1180px;padding-bottom:40px;padding-left:24px;padding-right:24px}#tabs{display:none!important}}
#tabs{grid-template-columns:repeat(5,minmax(0,1fr))!important}
.moreG{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}@media(min-width:560px){.moreG{grid-template-columns:repeat(3,minmax(0,1fr))}}
.moreI{display:flex;align-items:center;gap:8px;border:1px solid var(--line);background:var(--card);border-radius:14px;padding:12px;min-height:56px;text-align:left;font-size:14px;cursor:pointer}.moreI svg{width:22px;height:22px;flex:none;color:var(--navy)}
.subseg,.topseg{max-width:640px;margin-bottom:12px}
.kpis.k3{grid-template-columns:repeat(1,minmax(0,1fr))}@media(min-width:600px){.kpis.k3{grid-template-columns:repeat(3,minmax(0,1fr))}}
.kpis.k4{grid-template-columns:repeat(2,minmax(0,1fr))}@media(min-width:760px){.kpis.k4{grid-template-columns:repeat(4,minmax(0,1fr))}}
.card .kpis{margin-bottom:6px}.card .kpi{background:var(--card2);box-shadow:none}
.acct{border-top:1px solid var(--line);padding:12px 0}.acct:first-of-type{border-top:0}.acctH{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.acctH .mute{display:block;font-size:13px}.amt.big{font-size:19px}
.fgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0}@media(min-width:520px){.fgrid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.fgrid div{background:var(--card2);border-radius:10px;padding:7px 10px}.fgrid span{display:block;font-size:11.5px;color:var(--mute)}.fgrid b{font-size:14.5px}
.ficha .fichaH{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px}.ficha .fichaH .mute{display:block;font-size:13px}
.tag{border-radius:20px;padding:4px 10px;font-weight:700;font-size:13px;color:#fff;background:var(--mute)}.tag.verde{background:var(--green)}.tag.amarillo{background:var(--yellow);color:#222}.tag.naranja{background:var(--orange)}.tag.rojo{background:var(--red)}
.bt.bs td{white-space:normal}.bt.bs tr.hd td{font-weight:700;color:var(--navy);padding-top:14px}.bt.bs tr.tot td{font-weight:700;background:var(--card2)}.bt.bs tr.big td{font-size:16px}
.bt.amort{font-size:13px}.bt.amort td,.bt.amort th{padding:6px 6px}
.rating{display:flex;align-items:center}.rating b{display:block;font-size:34px;letter-spacing:-.02em}
.ind .indH{display:flex;justify-content:space-between;gap:8px}.ind .dot{width:14px;height:14px;border-radius:50%;flex:none;margin-top:3px}.ind .indV{font-size:24px;font-weight:700;margin:6px 0;font-variant-numeric:tabular-nums}
.cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin-top:10px}.cw{font-size:12px;color:var(--mute);text-align:center;font-weight:600}
.cd{min-height:74px;background:var(--card2);border-radius:10px;padding:4px;display:flex;flex-direction:column;gap:2px;overflow:hidden}.cd.empty{background:none}.cd.today{outline:2px solid var(--navy)}
.cd .dn{font-size:12px;font-weight:600}.cd .ev{font-size:10px;color:#fff;border-radius:4px;padding:1px 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media(max-width:600px){.cd{min-height:52px}.cd .ev{font-size:0;height:6px;padding:0}}
.alerts .alert{margin-bottom:6px}
.warn.offpage{display:none!important}
.sideS{font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--mute);padding:14px 10px 4px}
#tabs.t6{grid-template-columns:repeat(6,minmax(0,1fr))!important}#tabs.t6 .tab span{font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.secH{font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--mute);margin:22px 2px 8px}
.tcRow{display:flex;justify-content:space-between;gap:12px;width:100%;border:0;border-bottom:1px solid var(--line);background:none;padding:10px 0;text-align:left;font:inherit;color:inherit;cursor:pointer}.tcRow:last-of-type{border-bottom:0}
.tcRow .t{display:flex;flex-direction:column;gap:3px;flex:1;min-width:0}.tcRow .t>span{font-size:12.5px;color:var(--mute)}.tcRow .t .meter{height:6px!important;margin-top:4px}
.tcRow .v{display:flex;flex-direction:column;align-items:flex-end;gap:3px;white-space:nowrap}.tcRow .v span{font-size:12px;color:var(--mute)}
.fr.sw{display:flex;justify-content:space-between;align-items:center}.fr.sw input{width:22px;height:22px;accent-color:var(--navy)}.tab:focus:not(:focus-visible),.sideI:focus:not(:focus-visible){outline:none}.cfgsub{margin:-4px 0 8px}
.kpi.qk{border:0;text-align:left;cursor:pointer;font:inherit;color:inherit;display:flex;flex-direction:column;gap:2px}.kpi.qk .l{font-size:13px;color:var(--mute)}.kpi.qk b{font-size:20px}.kpi.qk small{font-size:12px;color:var(--mute)}
.fgrid.f4{grid-template-columns:repeat(2,minmax(0,1fr))}@media(min-width:520px){.fgrid.f4{grid-template-columns:repeat(4,minmax(0,1fr))}}
details.more{margin-top:10px;border-top:1px solid var(--line);padding-top:6px}details.more summary{cursor:pointer;color:var(--navy);font-weight:600;padding:6px 0;list-style:none}details.more summary::-webkit-details-marker{display:none}`;
})();
