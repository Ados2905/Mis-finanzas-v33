/* Mis Finanzas 3.3 · Metas con aportes y retiros, catálogo de instituciones financieras,
   exportación por contenido (Excel / PDF) y enlaces entre módulos.
   Todo se registra en el mismo libro de movimientos (S.movs):
   - Aporte a una meta = transferencia con goalId. Si queda en la misma cuenta (reserva), origen = destino:
     el saldo bancario no cambia, no es ingreso ni gasto, y se descuenta del «dinero libre».
   - Retiro de una meta = transferencia con goalId y link.dir = -1. */
(function () {
  'use strict';
  const X = {}; window.MFX = X;
  let A = null, M = null; const C = () => window.MFCORE;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const S = () => A.S, E = s => A.esc(s), $m = c => A.money(c), today = () => A.todayS();
  const cents = v => { const c = A.toCents(v); return c == null ? 0 : c; };
  const accs = () => S().cfg.accounts, accOf = id => accs().find(a => a.id === id);
  const moneyAccs = () => accs().filter(a => C().isFin(a));
  const sel = (id, opts, val) => `<select class="in" id="${id}">${opts.map(([v, l]) => `<option value="${E(v)}"${String(v) === String(val) ? ' selected' : ''}>${E(l)}</option>`).join('')}</select>`;
  const row = (label, inner, id) => `<label class="fr"${id ? ` id="${id}"` : ''}><span>${label}</span>${inner}</label>`;
  const inp = (id, val = '', o = {}) => `<input class="in" id="${id}" value="${E(val)}"${o.type ? ` type="${o.type}"` : ''}${o.dec ? ' inputmode="decimal"' : ''}${o.ph ? ` placeholder="${E(o.ph)}"` : ''}${o.max ? ` maxlength="${o.max}"` : ''}>`;

  /* ====================== METAS DE AHORRO ====================== */
  /** Dinero de una cuenta ya reservado para metas (en esa misma cuenta). */
  function heldIn(accId) {
    let v = 0; for (const g of S().cfg.goals) for (const m of A.goalMovs(g)) { const sg = A.goalSign(m); if ((sg > 0 ? m.toAccountId : m.accountId) === accId) v += sg * m.amount; }
    return Math.max(0, v);
  }
  X.freeIn = accId => { const a = accOf(accId); return a ? A.accBalance(a).bal - heldIn(accId) : 0; };
  X.heldIn = heldIn;
  function goalStats(g) {
    const saved = A.goalSaved(g), left = Math.max(0, g.target - saved), p = g.target ? saved / g.target : 0;
    const now = new Date(), d = g.date ? A.pd(g.date) : null;
    const months = d ? Math.max(1, (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth()) : 0;
    const L = A.goalMovs(g), ap = L.filter(m => A.goalSign(m) > 0).reduce((t, m) => t + m.amount, 0), rt = L.filter(m => A.goalSign(m) < 0).reduce((t, m) => t + m.amount, 0);
    return { saved, left, p, months, need: months && left ? Math.ceil(left / months) : 0, ap, rt, L };
  }
  X.goalStats = goalStats;
  X.goalSheet = g => {
    if (!g) return;
    const st = goalStats(g), a0 = accOf(g.accountId);
    const hist = st.L.slice().sort((x, y) => y.date.localeCompare(x.date) || (y.ts || 0) - (x.ts || 0));
    const s = A.sheet(g.name, `<div class="card"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><b style="font-size:28px" class="amt">${$m(st.saved)}</b><span class="mute">de ${$m(g.target)}</span></div>
      <div class="meter" style="height:10px"><i style="width:${Math.min(100, st.p * 100)}%;background:var(--green)"></i></div>
      <div class="fgrid"><div><span>Cumplimiento</span><b>${A.pct(st.p, 1)}</b></div><div><span>Falta para la meta</span><b class="amt">${$m(st.left)}</b></div><div><span>Fecha límite</span><b>${E(g.date || '—')}</b></div>
      <div><span>Aportes</span><b class="amt pos">${$m(st.ap)}</b></div><div><span>Retiros</span><b class="amt">${$m(st.rt)}</b></div><div><span>Necesitas al mes</span><b class="amt">${st.need ? $m(st.need) : '—'}</b></div></div>
      ${g.base ? `<p class="note" style="margin:0">Incluye ${$m(g.base)} de valor acumulado inicial.</p>` : ''}${a0 ? `<p class="note">Cuenta de ahorro: ${E(a0.name)}</p>` : ''}
      <div class="btns" style="margin-top:8px"><button class="btn sm g" id="gsA">Aportar</button><button class="btn sm" id="gsR"${st.saved > 0 ? '' : ' disabled'}>Retirar</button><button class="btn sm" id="gsE">Editar meta</button></div></div>
      <div class="card"><h2>Historial de aportes y retiros <small>${hist.length}</small></h2>${hist.map(m => A.movRow(m).replace('</b><span>', `</b><span>${E(m.date)} · `)).join('') || '<div class="empty">Aún no hay aportes. Puedes aportar desde aquí o desde el formulario de un ingreso.</div>'}</div>`);
    $('#gsA').onclick = () => { s.close(); X.goalMove(g, 1); }; $('#gsR').onclick = () => { s.close(); X.goalMove(g, -1); };
    $('#gsE').onclick = () => { s.close(); A.goalForm(g); };
    s.el.querySelectorAll('[data-mov]').forEach(b => b.onclick = ev => { ev.stopPropagation(); s.close(); X.goalMovSheet(S().movs.find(m => m.id === b.dataset.mov)); });
  };
  /** Aporte (dir 1) o retiro (dir -1). */
  X.goalMove = (g, dir) => {
    const st = goalStats(g), fin = moneyAccs(); if (!fin.length) return A.toast('Primero crea una cuenta.');
    const liq = fin.filter(a => C().isLiquid(a));
    const savAcc = g.accountId && accOf(g.accountId) ? g.accountId : (fin.find(a => ['ahorro', 'emergencia', 'inversion', 'plazo'].includes(a.type)) || {}).id;
    const holding = [...new Set(st.L.map(m => A.goalSign(m) > 0 ? m.toAccountId : m.accountId))].filter(id => heldIn(id) > 0);
    const from0 = dir > 0 ? (liq[0] || fin[0]).id : (holding[0] || savAcc || fin[0].id);
    const s = A.sheet(dir > 0 ? 'Aportar a ' + g.name : 'Retirar de ' + g.name, `<form id="gmF"><input class="amtIn" id="gmV" inputmode="decimal" placeholder="$0,00" value="${dir > 0 && g.monthly ? E(A.centsToInput(g.monthly)) : ''}" aria-label="Valor">
      <div class="fg">${row('Fecha', inp('gmD', today(), { type: 'date' }))}
      ${row('Forma', sel('gmM', dir > 0 ? [['reserva', 'Apartar dentro de la misma cuenta'], ['transfer', 'Transferir a otra cuenta propia']] : [['reserva', 'Liberar la reserva (el dinero sigue en la cuenta)'], ['transfer', 'Transferir de la cuenta de ahorro a otra cuenta']], 'reserva'))}
      ${row(dir > 0 ? 'Cuenta de origen' : 'Cuenta donde está', sel('gmA', fin.map(a => [a.id, a.name]), from0))}
      ${row(dir > 0 ? 'Cuenta de ahorro (destino)' : 'Cuenta de destino', sel('gmT', fin.map(a => [a.id, a.name]), dir > 0 ? savAcc : (liq.find(a => a.id !== from0) || fin[0]).id), 'gmTR')}
      ${row('Nota', inp('gmN', '', { max: 200 }))}</div><p class="note" id="gmI"></p><p class="neg" id="gmE"></p><button class="btn ${dir > 0 ? 'g' : 'pri'}" style="width:100%">${dir > 0 ? 'Registrar aporte' : 'Registrar retiro'}</button></form>`);
    const info = () => { const md = $('#gmM').value, a = $('#gmA').value; $('#gmTR').hidden = md !== 'transfer'; const v = cents($('#gmV').value);
      $('#gmI').innerHTML = dir > 0 ? (md === 'reserva' ? `El dinero sigue en <b>${E(accOf(a).name)}</b> y en tu saldo bancario, pero deja de estar libre. Dinero libre en esa cuenta: ${$m(X.freeIn(a))}.` : 'Se registra como transferencia entre tus cuentas: no es gasto ni ingreso.') + ` Faltan ${$m(st.left)} para la meta.`
        : `Ahorrado en la meta: ${$m(st.saved)}. ${md === 'reserva' ? 'El dinero vuelve a estar libre en la cuenta.' : 'Se registra como transferencia entre tus cuentas.'}${v > st.saved ? ' <b class="neg">Supera lo ahorrado.</b>' : ''}`; };
    ['#gmM', '#gmA', '#gmT'].forEach(q => $(q).onchange = info); $('#gmV').oninput = info; info();
    $('#gmF').onsubmit = e => { e.preventDefault(); const v = cents($('#gmV').value), md = $('#gmM').value, a = $('#gmA').value, t = $('#gmT').value, d = $('#gmD').value;
      if (v <= 0) return $('#gmE').textContent = 'Escribe un valor mayor que cero.';
      if (md === 'transfer' && a === t) return $('#gmE').textContent = 'La cuenta de destino debe ser distinta.';
      if (dir > 0 && md === 'reserva' && v > X.freeIn(a)) return $('#gmE').textContent = `No tienes suficiente dinero libre en esa cuenta (${$m(Math.max(0, X.freeIn(a)))}).`;
      if (dir > 0 && md === 'transfer' && v > A.accBalance(accOf(a)).bal) return $('#gmE').textContent = 'La cuenta de origen no tiene saldo suficiente.';
      if (dir < 0 && v > st.saved) return $('#gmE').textContent = `No puedes retirar más de lo ahorrado (${$m(st.saved)}).`;
      if (dir < 0 && md === 'reserva' && v > heldIn(a) && v > st.saved - (g.base || 0)) return $('#gmE').textContent = `En esa cuenta solo hay ${$m(heldIn(a))} reservados para metas.`;
      A.preBackup(dir > 0 ? 'aportar a una meta' : 'retirar de una meta');
      M.newMov({ date: d, type: 'transferencia', amount: v, accountId: a, toAccountId: md === 'reserva' ? a : t, goalId: g.id, desc: (dir > 0 ? 'Aporte a ' : 'Retiro de ') + g.name, notes: $('#gmN').value.trim(), method: md === 'reserva' ? 'Reserva' : 'Transferencia', link: { kind: 'goal', dir, mode: md } });
      s.close(); M.commit(dir > 0 ? 'Aporte registrado' : 'Retiro registrado');
      const ns = goalStats(g); if (dir > 0 && ns.saved >= g.target && st.saved < g.target) A.toast('¡Cumpliste la meta ' + g.name + '!'); };
  };
  X.goalMovSheet = m => {
    if (!m) return; const g = S().cfg.goals.find(x => x.id === m.goalId), par = m.link && m.link.parent ? S().movs.find(x => x.id === m.link.parent) : null;
    const s = A.sheet(A.goalSign(m) < 0 ? 'Retiro de meta' : 'Aporte a meta', `<div class="card"><b style="font-size:26px" class="amt">${$m(m.amount)}</b><p class="note">${E(m.date)} · ${g ? E(g.name) : 'Meta eliminada'} · ${m.accountId === m.toAccountId ? 'reserva en ' + E((accOf(m.accountId) || {}).name || '—') : E((accOf(m.accountId) || {}).name || '—') + ' → ' + E((accOf(m.toAccountId) || {}).name || '—')}</p>
      ${par ? `<p class="note">Se registró junto con el ingreso «${E(par.desc || 'Ingreso')}» de ${$m(par.amount)}. Para cambiar el valor edita ese ingreso.</p>` : ''}${m.notes ? `<p class="note">${E(m.notes)}</p>` : ''}
      <div class="btns">${g ? '<button class="btn sm" id="gvG">Ver la meta</button>' : ''}${par ? '<button class="btn sm" id="gvP">Abrir el ingreso</button>' : ''}<button class="btn sm r" id="gvD">Eliminar</button></div></div>`);
    if (g) $('#gvG').onclick = () => { s.close(); X.goalSheet(g); };
    if (par) $('#gvP').onclick = () => { s.close(); A.openForm(par); };
    $('#gvD').onclick = () => { s.close(); A.deleteMov(m.id); };
  };

  /* ====================== INSTITUCIONES FINANCIERAS ====================== */
  const banks = () => S().cfg.banks && S().cfg.banks.length ? S().cfg.banks : A.BANKS_EC;
  function bankList() { let dl = $('#bankList'); if (!dl) { dl = document.createElement('datalist'); dl.id = 'bankList'; document.body.appendChild(dl); } dl.innerHTML = banks().map(b => `<option value="${E(b)}">`).join(''); }
  function banksCard() {
    const v = $('#v-config'); let box = $('#cfgBanks'); if (!box) { box = document.createElement('div'); box.id = 'cfgBanks'; box.className = 'card'; v.appendChild(box); }
    box.innerHTML = `<h2>Instituciones financieras <small>${banks().length}</small></h2><p class="note" style="margin-top:0">Catálogo para transferencias, tarjetas, créditos y cuentas. Es solo una lista de nombres: la app no se conecta con ningún banco.</p>
      <details class="more"><summary>Editar catálogo</summary><textarea class="in" id="bkT" rows="8" style="resize:vertical">${E(banks().join('\n'))}</textarea><div class="btns" style="margin-top:8px"><button class="btn sm pri" id="bkS">Guardar catálogo</button><button class="btn sm" id="bkR">Restablecer lista de Ecuador</button></div></details>`;
    const save = list => { const b = A.clone(S().cfg.banks || []); S().cfg.banks = list; A.logA('modificar', 'app', '', 'Catálogo de instituciones financieras', { banks: b }, { banks: list }); A.persist([], true); bankList(); banksCard(); A.toast('Catálogo guardado'); };
    $('#bkS').onclick = () => { const L = [...new Set($('#bkT').value.split('\n').map(x => x.trim()).filter(Boolean))]; if (!L.length) return A.toast('El catálogo no puede quedar vacío.'); save(L); };
    $('#bkR').onclick = () => save(A.BANKS_EC.slice());
  }

  /* ====================== INFORMES Y EXPORTACIONES POR CONTENIDO ====================== */
  const CONT = [['ingresos', 'Ingresos'], ['gastos', 'Gastos'], ['movs', 'Movimientos (incluye transferencias y costos bancarios)'], ['presupuesto', 'Presupuestos: distribución y ejecución'], ['tarjetas', 'Tarjetas y consumos'], ['creditos', 'Créditos y deudas'], ['cxc', 'Cuentas por cobrar'], ['metas', 'Metas de ahorro'], ['dashboard', 'Dashboard e informe financiero']];
  let inSel = new Set(CONT.map(c => c[0])), inPer = 'mes', inRef = null, inFrom = '', inTo = '';
  function informes() {
    const v = $('#v-informes'); inRef = inRef || today(); let cs = v.querySelector('.cfgsub'); const keep = cs ? cs.outerHTML : '';
    v.innerHTML = keep + `<div class="card"><h2>Periodo</h2><div class="filters"><label>Periodo<select class="in" id="inP">${Object.entries(A.PER_L).map(([k, l]) => `<option value="${k}"${k === inPer ? ' selected' : ''}>${E(l)}</option>`).join('')}</select></label><label id="inRL">Fecha de referencia<input class="in" type="date" id="inR" value="${E(inRef)}"></label><label id="inAL">Desde<input class="in" type="date" id="inA" value="${E(inFrom || today().slice(0, 8) + '01')}"></label><label id="inBL">Hasta<input class="in" type="date" id="inB" value="${E(inTo || today())}"></label></div><p class="note" id="inI"></p></div>
      <div class="card"><h2>Contenido <button class="link" id="inAll">Todo</button></h2>${CONT.map(([k, l]) => `<label class="fr sw"><span style="width:auto;flex:1">${l}</span><input type="checkbox" data-ct="${k}" ${inSel.has(k) ? 'checked' : ''}></label>`).join('')}<p class="note">El PDF siempre empieza con el resumen del periodo.</p></div>
      <div class="card"><h2>Exportar</h2><div class="tools"><button class="btn pri" id="inX">Excel (.xlsx)</button><button class="btn" id="inPe">PDF ejecutivo</button><button class="btn" id="inPd">PDF detallado</button><button class="btn" id="inC">CSV de movimientos</button><button class="btn" id="inJ">Copia de seguridad completa (JSON)</button></div><p class="note">Todo se genera en el dispositivo, sin internet. En el iPad o el celular elige «Guardar en Archivos», imprimir o compartir.</p><p class="neg" id="inE"></p></div>`;
    const upd = () => { inPer = $('#inP').value; inRef = $('#inR').value; inFrom = $('#inA').value; inTo = $('#inB').value; $('#inRL').hidden = ['rango', 'todo'].includes(inPer); $('#inAL').hidden = $('#inBL').hidden = inPer !== 'rango'; const d = A.reportData(inPer, inRef, inFrom, inTo); $('#inI').textContent = `${d.label} · ${d.list.length} movimientos.`; };
    ['#inP', '#inR', '#inA', '#inB'].forEach(q => $(q).onchange = upd); upd();
    $$('[data-ct]').forEach(c => c.onchange = () => { c.checked ? inSel.add(c.dataset.ct) : inSel.delete(c.dataset.ct); });
    $('#inAll').onclick = () => { inSel = new Set(CONT.map(c => c[0])); informes(); };
    const go = async (kind, det) => { const d = A.reportData(inPer, inRef, inFrom, inTo), mods = [...inSel]; $('#inE').textContent = ''; if (!mods.length) return $('#inE').textContent = 'Elige al menos un contenido.';
      try { if (kind === 'xlsx') await A.saveFile(`mis-finanzas-${d.a}_${d.b}.xlsx`, new Blob([A.buildXlsx(d, mods)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), null);
        else await A.saveFile(`informe-finanzas-${det ? 'detallado' : 'ejecutivo'}-${d.a}_${d.b}.pdf`, new Blob([A.buildPdf(d, det, mods)], { type: 'application/pdf' }), null); } catch (e) { $('#inE').textContent = 'No se pudo generar: ' + (e.message || e); } };
    $('#inX').onclick = () => go('xlsx'); $('#inPe').onclick = () => go('pdf', false); $('#inPd').onclick = () => go('pdf', true);
    $('#inC').onclick = () => { Object.assign(A.F, { per: inPer, ref: inRef, from: inFrom, to: inTo, tipo: '', cat: '', sub: '', acc: '', q: '' }); A.exportAs('csv'); };
    $('#inJ').onclick = () => A.exportBackupDialog();
  }
  const movKind = m => m.link && m.link.kind === 'fee' ? 'Costo bancario' : m.link && m.link.kind === 'goal' ? (A.goalSign(m) < 0 ? 'Retiro de meta' : 'Aporte a meta') : m.link && m.link.kind === 'cardpay' ? 'Pago de tarjeta' : m.xfer ? (m.xfer.mode === 'servicio' ? 'Pago de servicio' : 'Transferencia a terceros') : ({ gasto: 'Gasto', ingreso: 'Ingreso', transferencia: 'Transferencia' })[m.type];
  function budgetRows(d) { return d.months.map(mk => { const D = A.budgetDist(mk), g = A.monthSummary(mk).gas; return { mk, ...D, gas: g, saldo: D.total - g, ej: D.total ? g / D.total : 0 }; }).filter(r => r.total || r.gas); }
  function extraXlsx(wb, d, mods) {
    const m = new Set(mods || ['movs']), c = v => v / 100, names = [];
    const head = (sh, cols) => sh.row(cols.map(v => ({ v, s: 'head' })));
    const title = (sh, tt) => { sh.row([{ v: tt, s: 'title' }]); sh.row([{ v: d.label, s: 'note' }]); sh.blank(); };
    if (m.has('movs')) {
      const sh = wb.sheet('Movimientos', { cols: [12, 18, 34, 24, 20, 20, 22, 26, 14], freeze: [0, 4] }); names.push(sh.name); title(sh, 'Movimientos del periodo');
      head(sh, ['Fecha', 'Tipo de operación', 'Descripción', 'Categoría', 'Cuenta', 'Cuenta destino', 'Destinatario / establecimiento', 'Banco destino', 'Valor']);
      d.list.forEach(x => sh.row([{ date: x.date }, movKind(x), x.desc || '', x.catId ? A.catName(x.catId) + (x.sub ? ' · ' + x.sub : '') : '', (accOf(x.accountId) || {}).name || '', x.toAccountId ? (accOf(x.toAccountId) || {}).name || '' : '', x.xfer ? x.xfer.name : '', x.xfer ? x.xfer.bank || '' : '', { v: c((x.type === 'gasto' ? -1 : x.type === 'ingreso' ? 1 : 0) * x.amount || x.amount), s: 'money' }]));
      const L = 4 + Math.max(1, d.list.length); if (!d.list.length) sh.row(['', 'Sin movimientos']); sh.autofilter(0, 3, 8, L - 1);
      sh.blank(); sh.row([{ v: 'Gastos e ingresos con signo; transferencias, pagos de tarjeta y aportes a metas en positivo (no son ingresos ni gastos).', s: 'note' }]);
    }
    if (m.has('presupuesto')) {
      const sh = wb.sheet('Presupuesto', { cols: [18, 16, 16, 16, 14, 16, 16, 14] }); names.push(sh.name); title(sh, 'Presupuesto: distribución y ejecución');
      head(sh, ['Mes', 'Presupuesto total', 'Distribuido', 'Pendiente de distribuir', '% distribuido', 'Gasto real', 'Saldo disponible', '% ejecutado']);
      const R = budgetRows(d); R.forEach((r, i) => { const n = 5 + i; sh.row([A.mName(r.mk), { v: c(r.total), s: 'money' }, { v: c(r.dist), s: 'money' }, { f: `B${n}-C${n}`, v: c(r.pend), s: 'money' }, { f: `IF(B${n}>0,C${n}/B${n},0)`, v: r.pct, s: 'pct' }, { v: c(r.gas), s: 'money' }, { f: `B${n}-F${n}`, v: c(r.saldo), s: 'money' }, { f: `IF(B${n}>0,F${n}/B${n},0)`, v: r.ej, s: 'pct' }]); });
      if (!R.length) sh.row(['Sin presupuesto en el periodo']);
      sh.blank(); sh.row([{ v: 'Distribución = dinero asignado a categorías. Ejecución = dinero efectivamente gastado.', s: 'note' }]);
      for (const mk of d.months) { const b = A.budgetOf(mk); if (!Object.keys(b.cats).length) continue; sh.blank(); sh.row([{ v: 'Por categoría · ' + A.mName(mk), s: 'sub' }]); head(sh, ['Categoría', 'Asignado', 'Gasto real', 'Saldo', '% ejecutado']);
        const ms = A.monthSummary(mk).ms; Object.entries(b.cats).forEach(([id, v]) => { const g = ms.filter(x => x.type === 'gasto' && x.catId === id).reduce((t, x) => t + x.amount, 0); sh.row([A.catName(id), { v: c(v), s: 'money' }, { v: c(g), s: 'money' }, { v: c(v - g), s: 'money' }, { v: v ? g / v : 0, s: 'pct' }]); }); }
    }
    if (m.has('metas')) {
      const sh = wb.sheet('Metas de ahorro', { cols: [28, 16, 16, 16, 12, 14, 26] }); names.push(sh.name); title(sh, 'Metas de ahorro');
      head(sh, ['Meta', 'Objetivo', 'Ahorrado', 'Falta', '% cumplido', 'Fecha límite', 'Cuenta de ahorro']);
      S().cfg.goals.forEach(g => { const st = goalStats(g); sh.row([g.name, { v: c(g.target), s: 'money' }, { v: c(st.saved), s: 'money' }, { v: c(st.left), s: 'money' }, { v: st.p, s: 'pct' }, g.date || '', (accOf(g.accountId) || {}).name || '']); });
      if (!S().cfg.goals.length) sh.row(['Sin metas registradas']);
      sh.blank(); sh.row([{ v: 'Aportes y retiros del periodo', s: 'sub' }]); head(sh, ['Fecha', 'Meta', 'Operación', 'Forma', 'Cuenta', 'Valor']);
      d.list.filter(x => x.type === 'transferencia' && x.goalId).forEach(x => sh.row([{ date: x.date }, (S().cfg.goals.find(g => g.id === x.goalId) || {}).name || 'Meta eliminada', A.goalSign(x) < 0 ? 'Retiro' : 'Aporte', x.accountId === x.toAccountId ? 'Reserva en la cuenta' : 'Transferencia', (accOf(x.accountId) || {}).name || '', { v: c(A.goalSign(x) * x.amount), s: 'money' }]));
    }
    return names;
  }
  function extraPdf(Xp, d, det, mods) {
    const m = new Set(mods || []), P = Xp.P, mo = Xp.mo;
    if (m.has('presupuesto')) { const R = budgetRows(d); Xp.section('Presupuesto: distribución y ejecución', 60);
      if (!R.length) { P.text(Xp.M, Xp.y + 10, 'Sin presupuesto en el periodo.', { size: 10, color: '#6c6c74' }); Xp.y += 24; }
      else Xp.table([{ t: 'Mes', w: 92 }, { t: 'Total', w: 62, al: 'r' }, { t: 'Distribuido', w: 66, al: 'r' }, { t: 'Pendiente', w: 62, al: 'r' }, { t: '% distr.', w: 46, al: 'r' }, { t: 'Gasto real', w: 66, al: 'r' }, { t: 'Saldo', w: 62, al: 'r' }, { t: '% ejec.', w: Xp.CW - 456, al: 'r' }],
        R.map(r => [A.mName(r.mk), mo(r.total), mo(r.dist), mo(r.pend), A.pct(r.pct), mo(r.gas), mo(r.saldo), A.pct(r.ej)])); }
    if (m.has('metas') && S().cfg.goals.length) { Xp.section('Metas de ahorro', 60);
      Xp.table([{ t: 'Meta', w: 150 }, { t: 'Objetivo', w: 80, al: 'r' }, { t: 'Ahorrado', w: 80, al: 'r' }, { t: 'Falta', w: 80, al: 'r' }, { t: '% cumplido', w: 60, al: 'r' }, { t: 'Fecha límite', w: Xp.CW - 450 }],
        S().cfg.goals.map(g => { const st = goalStats(g); return [g.name, mo(g.target), mo(st.saved), mo(st.left), A.pct(st.p, 1), g.date || '—']; })); }
    if (m.has('movs') && !det) { const L = d.list.filter(x => x.xfer || (x.link && ['fee', 'goal', 'cardpay'].includes(x.link.kind)) || x.type === 'transferencia'); if (L.length) { Xp.section(`Transferencias, pagos y costos bancarios (${L.length})`, 60);
      Xp.table([{ t: 'Fecha', w: 58 }, { t: 'Operación', w: 100 }, { t: 'Descripción', w: Xp.CW - 318 }, { t: 'Cuenta', w: 90 }, { t: 'Valor', w: 70, al: 'r' }], L.map(x => [x.date, movKind(x), x.desc || '—', (accOf(x.accountId) || {}).name || '', mo(x.amount)])); } }
  }

  /* ====================== INTEGRACIÓN ====================== */
  function hook() {
    M = window.MFMOD; const init0 = M.init, after0 = M.afterRender, xx0 = M.xlsxExtra, px0 = M.pdfExtra;
    M.init = api => { A = api; init0(api); M.views.informes = informes; };
    M.afterRender = tab => { after0(tab); bankList(); if (tab === 'config') banksCard(); if (tab === 'informes') { /* la barra «‹ Configuración» se conserva */ } };
    M.xlsxExtra = (wb, d, mods) => { const base = xx0(wb, d, mods ? mods.filter(k => ['tarjetas', 'creditos', 'cxc', 'situacion', 'flujo', 'proyeccion', 'salud'].includes(k)) : undefined); return extraXlsx(wb, d, mods || ['movs', 'presupuesto', 'metas']).concat(base); };
    M.pdfExtra = (Xp, d, det, mods) => { extraPdf(Xp, d, det, mods || ['presupuesto', 'metas']); px0(Xp, d, det, mods ? mods.filter(k => ['tarjetas', 'creditos', 'cxc', 'situacion', 'flujo', 'proyeccion', 'salud'].includes(k)) : undefined); };
  }
  if (window.MFMOD) hook(); else document.addEventListener('DOMContentLoaded', hook);
})();
