/* Mis Finanzas 3 · Motor financiero integral.
   Un solo libro de movimientos para todos los módulos:
   - Cada tarjeta, crédito y cuenta por cobrar es una CUENTA del libro (saldo = inicial + efectos).
   - Compra con tarjeta = gasto en la cuenta de la tarjeta (gasto + deuda, sin salida de efectivo).
   - Pago de tarjeta / abono a capital / préstamo otorgado / cobro de capital = transferencia (no es ingreso ni gasto).
   - Intereses, seguros, comisiones y mora pagados = gasto financiero. Intereses cobrados = ingreso financiero.
   - Saldos iniciales: viven en la cuenta (no generan ingresos ni gastos del periodo).
   Todo valor de un módulo se DERIVA de los movimientos: editar o eliminar un movimiento actualiza todo. */
(function (root) {
  'use strict';
  const C = {};
  C.LIQ = ['efectivo', 'corriente', 'ahorro', 'debito', 'billetera', 'emergencia'];
  C.RESTR = ['plazo', 'inversion', 'otra'];
  C.FIN_TYPES = { efectivo: 'Efectivo', corriente: 'Cuenta corriente', ahorro: 'Cuenta de ahorros', plazo: 'Depósito a plazo', billetera: 'Billetera digital', emergencia: 'Fondo de emergencia', inversion: 'Inversión', debito: 'Tarjeta de débito', otra: 'Otra cuenta financiera' };
  C.LOAN_KINDS = { bancario: 'Crédito bancario', personal: 'Préstamo personal', hipotecario: 'Crédito hipotecario', vehicular: 'Crédito vehicular', familiar: 'Préstamo familiar', comercial: 'Crédito comercial', cxp: 'Otra cuenta por pagar' };
  C.CXC_KINDS = { prestamo: 'Préstamo personal otorgado', familiar: 'Préstamo familiar', anticipo: 'Anticipo entregado', reembolso: 'Reembolso pendiente', venta: 'Venta pendiente de cobro', otro: 'Otro valor por recuperar' };
  C.CARD_KINDS = { corriente: 'Compra corriente', diferido_sin: 'Diferida sin intereses', diferido_con: 'Diferida con intereses', interes: 'Interés financiero', comision: 'Comisión bancaria', devolucion: 'Devolución o reverso' };

  const pad = n => String(n).padStart(2, '0');
  C.ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  C.pd = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c || 1); };
  C.dim = (y, m) => new Date(y, m + 1, 0).getDate();
  /** Fecha con día `day` en el mes de `d` desplazado `k` meses (ajusta 31 → fin de mes). */
  C.dayIn = (d, day, k = 0) => { const x = new Date(d.getFullYear(), d.getMonth() + k, 1); return new Date(x.getFullYear(), x.getMonth(), Math.min(day, C.dim(x.getFullYear(), x.getMonth()))); };
  C.addM = (s, k) => { const d = C.pd(s); return C.ymd(C.dayIn(d, d.getDate(), k)); };
  C.daysBetween = (a, b) => Math.round((C.pd(b) - C.pd(a)) / 86400000);

  C.isCard = a => a && a.type === 'credito';
  C.isLoan = a => a && a.type === 'prestamo';
  C.isCxc = a => a && a.type === 'cxc';
  C.isFin = a => a && !C.isCard(a) && !C.isLoan(a) && !C.isCxc(a);
  C.isLiquid = a => C.isFin(a) && C.LIQ.includes(a.type) && a.available !== false;
  C.isRestricted = a => C.isFin(a) && !C.isLiquid(a);
  C.fx = (cfg, a) => { const cur = (a && a.currency) || 'USD'; if (cur === 'USD') return 1; const r = cfg && cfg.fin && cfg.fin.fx && cfg.fin.fx[cur]; return r > 0 ? r : null; };

  /** Efecto de un movimiento sobre una cuenta (en centavos, signo del saldo). */
  C.delta = (m, id) => {
    let v = 0;
    if (m.accountId === id) v += m.type === 'ingreso' ? m.amount : -m.amount;
    if (m.type === 'transferencia' && m.toAccountId === id) v += m.amount;
    return v;
  };
  /** Saldo a una fecha. Con useSince, el saldo inicial de una cuenta cuenta desde su fecha de registro (evolución histórica). */
  C.balAt = (S, a, date, useSince) => { let v = useSince && a.since && date && date < a.since ? 0 : (a.initial || 0); for (const m of S.movs) if (!date || m.date <= date) { if (m.accountId === a.id || m.toAccountId === a.id) v += C.delta(m, a.id); } return v; };
  C.movsOf = (S, id) => S.movs.filter(m => m.accountId === id || m.toAccountId === id);

  /* ---------- Cuotas (francés / alemán) ---------- */
  C.monthlyRate = (ratePct, type) => { const r = (ratePct || 0) / 100; if (!r) return 0; return type === 'efectiva' ? Math.pow(1 + r, 1 / 12) - 1 : r / 12; };
  C.annuity = (P, r, n) => n <= 0 ? P : r === 0 ? Math.round(P / n) : Math.round(P * r / (1 - Math.pow(1 + r, -n)));
  /** Tabla de amortización. P en centavos; devuelve filas {n,date,start,capital,interest,insurance,other,total,end}. */
  C.amortize = ({ P, r, n, system = 'frances', payment, firstDate, insurance = 0, other = 0, mode = 'cuota', maxRows = 600 }) => {
    const rows = []; let bal = P; if (P <= 0) return rows;
    const fixedPay = mode === 'plazo' && payment ? payment : C.annuity(P, r, n);
    const capConst = Math.round(P / Math.max(1, n));
    for (let i = 0; i < maxRows && bal > 0; i++) {
      const interest = Math.round(bal * r);
      let capital = system === 'aleman' ? capConst : fixedPay - interest;
      if (capital <= 0 && r > 0) capital = Math.max(1, Math.round(bal / Math.max(1, n - i))); // cuota insuficiente: evita bucle infinito
      if (mode !== 'plazo' && i === n - 1) capital = bal;
      capital = Math.min(capital, bal);
      const end = bal - capital;
      rows.push({ n: i + 1, date: C.addM(firstDate, i), start: bal, capital, interest, insurance, other, total: capital + interest + insurance + other, end });
      bal = end;
    }
    return rows;
  };

  /* ---------- Tarjetas de crédito ---------- */
  C.cutDate = (card, today) => { const t = C.pd(today), cd = card.cutDay || 1; let c = C.dayIn(t, cd); if (c > t) c = C.dayIn(t, cd, -1); return C.ymd(c); };
  C.nextCut = (card, today) => { const t = C.pd(today), cd = card.cutDay || 1; let c = C.dayIn(t, cd); if (c <= t) c = C.dayIn(t, cd, 1); return C.ymd(c); };
  C.payDateFor = (card, cut) => { const c = C.pd(cut), pdDay = card.payDay || 1; return C.ymd(pdDay > (card.cutDay || 1) ? C.dayIn(c, pdDay) : C.dayIn(c, pdDay, 1)); };
  C.firstBilling = (card, date) => { const d = C.pd(date), cd = card.cutDay || 1; let c = C.dayIn(d, cd); if (c < d) c = C.dayIn(d, cd, 1); return C.ymd(c); };
  /** Cronograma de una compra diferida (cuotas facturadas en cada corte desde el primero posterior a la compra). */
  C.deferredSchedule = (card, m) => {
    const k = (m.card && m.card.kind) || ''; if (!k.startsWith('diferido') || m.amount <= 0) return [];
    const n = Math.max(1, m.card.n | 0), r = k === 'diferido_con' ? (m.card.rate || 0) / 1200 : 0;
    return C.amortize({ P: m.amount, r, n, firstDate: C.firstBilling(card, m.date) });
  };
  C.cardInfo = (S, a, today) => {
    const card = a.card || {}, limit = card.limit || 0, movs = C.movsOf(S, a.id);
    const bal = C.balAt(S, a, today), debt = Math.max(0, -bal);
    const lastCut = C.cutDate(card, today), nextCut = C.nextCut(card, today);
    const deferred = movs.filter(m => m.type === 'gasto' && m.accountId === a.id && m.card && String(m.card.kind).startsWith('diferido') && m.amount > 0)
      .map(m => ({ m, rows: C.deferredSchedule(card, m) }));
    const unbilledAt = date => deferred.reduce((t, d) => d.m.date <= date ? t + d.rows.filter(r => r.date > date).reduce((x, r) => x + r.capital, 0) : t, 0);
    const debtAtCut = Math.max(0, -C.balAt(S, a, lastCut));
    const autoFact = Math.max(0, debtAtCut - unbilledAt(lastCut));
    const st = card.statement && card.statement.cut === lastCut ? card.statement : null;
    const facturado = st ? st.amount : autoFact;
    const payAfter = movs.filter(m => m.type === 'transferencia' && m.toAccountId === a.id && m.date > lastCut && m.date <= today).reduce((t, m) => t + m.amount, 0);
    const pendienteEstado = Math.max(0, facturado - payAfter);
    const isDef = m => m.card && String(m.card.kind).startsWith('diferido');
    const noFacturado = movs.filter(m => m.date > lastCut && m.date <= today && m.accountId === a.id && !isDef(m)).reduce((t, m) => t + (m.type === 'ingreso' ? -m.amount : m.amount), 0)
;
    const cuotasEnCorte = cut => deferred.reduce((t, d) => t + d.rows.filter(r => r.date === cut).reduce((x, r) => x + r.capital + r.interest, 0), 0);
    const minPct = (card.minPct ?? 10) / 100, defCut = cuotasEnCorte(lastCut);
    const minimoEst = Math.min(pendienteEstado, Math.round(defCut + Math.max(0, facturado - defCut) * minPct));
    const minimo = st && st.minimum != null ? Math.max(0, st.minimum - payAfter) : minimoEst;
    const payDate = st && st.dueDate ? st.dueDate : C.payDateFor(card, lastCut);
    const nextPayDate = payDate >= today || pendienteEstado > 0 ? payDate : C.payDateFor(card, nextCut);
    const diferidoPendiente = unbilledAt(today);
    const y = today.slice(0, 4);
    const interesesAnio = movs.filter(m => m.accountId === a.id && m.type === 'gasto' && m.card && m.card.kind === 'interes' && m.date.startsWith(y)).reduce((t, m) => t + m.amount, 0);
    const interesesDiferidos = deferred.reduce((t, d) => t + d.rows.filter(r => r.date > today).reduce((x, r) => x + r.interest, 0), 0);
    const exigibleProximo = pendienteEstado + noFacturado + cuotasEnCorte(nextCut);
    return {
      a, card, limit, debt, favor: Math.max(0, bal), available: limit ? Math.max(0, limit - debt) : 0, util: limit ? debt / limit : null,
      lastCut, nextCut, facturado, facturadoManual: !!st, payAfter, pendienteEstado, noFacturado, minimo, minimoEstimado: !(st && st.minimum != null),
      nextPayDate, overdue: today > payDate && pendienteEstado > 0 && payDate > lastCut, diferidoPendiente, deferred, interesesAnio, interesesDiferidos, exigibleProximo, comprometido: debt
    };
  };
  C.utilLevel = (u, th = [30, 50, 75]) => u == null ? 'na' : u * 100 <= th[0] ? 'verde' : u * 100 <= th[1] ? 'amarillo' : u * 100 <= th[2] ? 'naranja' : 'rojo';

  /* ---------- Créditos y deudas ---------- */
  C.loanPays = (S, a) => {
    const g = {};
    for (const m of S.movs) if (m.link && m.link.kind === 'loanpay' && m.link.id === a.id) {
      const p = g[m.link.payId] || (g[m.link.payId] = { payId: m.link.payId, date: m.date, payType: m.link.payType, capital: 0, interest: 0, insurance: 0, fee: 0, mora: 0, total: 0, movs: [] });
      p.movs.push(m); const part = m.link.part; const v = m.amount;
      if (part === 'capital') p.capital += v; else if (part === 'interes') p.interest += v; else if (part === 'seguro') p.insurance += v; else if (part === 'comision') p.fee += v; else if (part === 'mora') p.mora += v;
      p.total += v;
    }
    return Object.values(g).sort((x, y) => x.date.localeCompare(y.date));
  };
  C.loanInfo = (S, a, today) => {
    const L = a.loan || {}, bal = Math.max(0, -C.balAt(S, a, today)), pays = C.loanPays(S, a);
    const r = C.monthlyRate(L.rate, L.rateType), ordinary = pays.filter(p => p.payType === 'ordinario').length;
    const pendingStart = Math.max(0, (L.pending != null ? L.pending : (L.term || 0) - (L.paidBefore || 0)));
    const remaining = Math.max(1, pendingStart - ordinary);
    let rows;
    if (L.system === 'personalizado' && Array.isArray(L.custom) && L.custom.length) {
      const capPaid = pays.reduce((t, p) => t + p.capital, 0); let cum = 0;
      rows = L.custom.map((x, i) => { cum += x.capital; return { n: i + 1, date: x.date, start: 0, capital: x.capital, interest: x.interest || 0, insurance: x.insurance || 0, other: x.other || 0, total: x.capital + (x.interest || 0) + (x.insurance || 0) + (x.other || 0), end: 0, paid: cum <= capPaid + 1 }; });
      let b = (L.balanceStart != null ? L.balanceStart : bal); rows.forEach(x => { x.start = b; b -= x.capital; x.end = Math.max(0, b); });
      rows = rows.filter(x => !x.paid);
    } else {
      const first = L.firstDue ? C.addM(L.firstDue, ordinary) : C.addM(today, 1);
      rows = bal > 0 ? C.amortize({ P: bal, r, n: remaining, system: L.system || 'frances', payment: L.payment, firstDate: first, insurance: L.insurance || 0, other: L.otherFees || 0, mode: L.extraMode || 'cuota' }) : [];
    }
    rows.forEach(x => { x.status = x.date < today ? 'Vencida' : 'Pendiente'; });
    const next = rows[0] || null, in12 = C.addM(today, 12);
    const overdueRows = rows.filter(x => x.date < today);
    return {
      a, L, balance: bal, r, pays, rows, next, ordinary, remaining: rows.length,
      endDate: rows.length ? rows[rows.length - 1].date : null,
      interestPending: rows.reduce((t, x) => t + x.interest, 0),
      shortTerm: rows.filter(x => x.date <= in12).reduce((t, x) => t + x.capital, 0),
      overdue: overdueRows.reduce((t, x) => t + x.total, 0), overdueCount: overdueRows.length,
      paidCapital: pays.reduce((t, p) => t + p.capital, 0), paidInterest: pays.reduce((t, p) => t + p.interest + p.mora, 0),
      monthlyPayment: next ? next.total : 0
    };
  };

  /* ---------- Cuentas por cobrar ---------- */
  C.cxcPays = (S, a) => S.movs.filter(m => m.link && m.link.kind === 'cxcpay' && m.link.id === a.id).sort((x, y) => x.date.localeCompare(y.date));
  C.cxcSchedule = X => {
    // Tras una renegociación, lo ya saldado queda como primera fila y el saldo se reparte en el nuevo cronograma.
    const pre = X.renegSettled > 0 ? [{ n: 0, date: X.originDate, amount: X.renegSettled }] : [];
    const base = (X.original || 0) - (X.renegSettled || 0), n = Math.max(1, X.n | 0);
    if (n <= 1) return pre.concat([{ n: 1, date: X.dueDate || X.originDate, amount: base }]);
    const cuota = X.cuota || Math.round(base / n), first = X.firstDue || X.dueDate || C.addM(X.originDate, 1);
    const rows = pre.slice(); let left = base;
    for (let i = 0; i < n; i++) { const v = i === n - 1 ? left : Math.min(cuota, left); rows.push({ n: i + 1, date: C.addM(first, i), amount: v }); left -= v; if (left <= 0) break; }
    return rows;
  };
  C.cxcInfo = (S, a, today) => {
    const X = a.cxc || {}, bal = Math.max(0, C.balAt(S, a, today)), original = X.original || 0;
    const movs = C.movsOf(S, a.id);
    const recovered = movs.filter(m => m.type === 'transferencia' && m.accountId === a.id).reduce((t, m) => t + m.amount, 0);
    const adjusted = movs.filter(m => m.type === 'gasto' && m.accountId === a.id).reduce((t, m) => t + m.amount, 0);
    const preCollected = Math.max(0, original - (X.balanceStart != null ? X.balanceStart : original));
    const collected = preCollected + recovered;
    const interest = S.movs.filter(m => m.link && m.link.kind === 'cxcpay' && m.link.id === a.id && m.link.part === 'interes').reduce((t, m) => t + m.amount, 0);
    const rows = C.cxcSchedule(X); const settled = original - bal; let cum = 0, firstUnpaid = null;
    const sched = rows.map(r => { cum += r.amount; const paid = cum <= settled + 1; if (!paid && !firstUnpaid) firstUnpaid = r; return { ...r, paid, left: paid ? 0 : Math.min(r.amount, cum - settled) }; });
    const dueByToday = rows.filter(r => r.date <= today).reduce((t, r) => t + r.amount, 0);
    const overdueAmt = bal > 0 ? Math.max(0, Math.min(bal, dueByToday - settled)) : 0;
    const days = overdueAmt > 0 && firstUnpaid ? C.daysBetween(firstUnpaid.date, today) : 0;
    const bucket = bal <= 0 ? 'cobrada' : overdueAmt <= 0 ? 'porvencer' : days <= 30 ? 'v1_30' : days <= 60 ? 'v31_60' : days <= 90 ? 'v61_90' : 'v90';
    const f = X.flags || {};
    const status = f.incobrable ? 'Incobrable' : bal <= 0 ? 'Totalmente cobrada' : f.dificil ? 'De difícil recuperación' : overdueAmt > 0 ? (f.reneg ? 'Renegociada (vencida)' : 'Vencida') : f.reneg ? 'Renegociada' : collected > 0 ? 'Parcialmente cobrada' : 'Vigente';
    const ym = today.slice(0, 7);
    const expectedMonth = bal > 0 ? Math.min(bal, sched.filter(r => !r.paid && (r.date.startsWith(ym) || r.date < today)).reduce((t, r) => t + r.left, 0)) : 0;
    return { a, X, balance: bal, original, collected, recovered, adjusted, interest, sched, overdueAmt, days, bucket, status, expectedMonth, next: sched.find(r => !r.paid) || null, recovery: original ? collected / original : null };
  };
  C.BUCKETS = { porvencer: 'Por vencer', v1_30: 'Vencidas 1–30 días', v31_60: 'Vencidas 31–60 días', v61_90: 'Vencidas 61–90 días', v90: 'Vencidas más de 90 días' };

  /* ---------- Situación financiera (balance personal) ---------- */
  C.balanceSheet = (S, date) => {
    const cfg = S.cfg, out = { efectivo: 0, bancos: 0, ahorros: 0, inversiones: 0, cxc: 0, cxcCorto: 0, tarjetas: 0, prestamosBanc: 0, creditosPers: 0, otrasCxp: 0, pasCorto: 0, noConvertidas: [] };
    for (const a of cfg.accounts) {
      if (a.card && a.card.status === 'cancelada' && C.balAt(S, a, date) === 0) continue;
      const fx = C.fx(cfg, a); const raw = C.balAt(S, a, date, true);
      if (fx == null) { if (raw) out.noConvertidas.push(a.name); continue; }
      const v = Math.round(raw * fx);
      if (C.isCard(a)) { out.tarjetas += Math.max(0, -v); out.pasCorto += Math.max(0, -v); if (v > 0) out.bancos += v; }
      else if (C.isLoan(a)) {
        const d = Math.max(0, -v), k = (a.loan || {}).kind;
        if (k === 'cxp') out.otrasCxp += d; else if (k === 'personal' || k === 'familiar') out.creditosPers += d; else out.prestamosBanc += d;
        const info = C.loanInfo(S, a, date); out.pasCorto += Math.min(d, Math.round(info.shortTerm * fx));
      } else if (C.isCxc(a)) { out.cxc += v; const X = a.cxc || {}; const in12 = C.addM(date, 12); const info = C.cxcInfo(S, a, date); out.cxcCorto += Math.min(v, info.sched.filter(r => !r.paid && r.date <= in12).reduce((t, r) => t + r.left, 0)); }
      else if (a.type === 'efectivo' || a.type === 'billetera') out.efectivo += v;
      else if (a.type === 'corriente' || a.type === 'debito') out.bancos += v;
      else if (a.type === 'ahorro' || a.type === 'emergencia') { if (a.available === false) out.inversiones += v; else out.ahorros += v; }
      else out.inversiones += v;
    }
    out.liquidos = out.efectivo + out.bancos + out.ahorros;
    out.activos = out.liquidos + out.inversiones + out.cxc;
    out.activosCorto = out.liquidos + out.cxcCorto; out.activosLargo = out.activos - out.activosCorto;
    out.pasivos = out.tarjetas + out.prestamosBanc + out.creditosPers + out.otrasCxp;
    out.pasLargo = out.pasivos - out.pasCorto;
    out.patrimonio = out.activos - out.pasivos;
    return out;
  };
  C.cardTotals = (S, today) => { let used = 0, limit = 0, avail = 0; for (const a of S.cfg.accounts) if (C.isCard(a) && (a.card || {}).status !== 'cancelada') { const i = C.cardInfo(S, a, today); used += i.debt; if ((a.card || {}).status !== 'inactiva') { limit += i.limit; avail += i.available; } } return { used, limit, avail, util: limit ? used / limit : null }; };

  /* ---------- Flujo de efectivo real ---------- */
  const catName = (S, id) => (S.cfg.cats.find(c => c.id === id) || {}).name || '';
  C.cashFlow = (S, from, to) => {
    const accs = S.cfg.accounts, cash = new Set(accs.filter(C.isLiquid).map(a => a.id)), byId = Object.fromEntries(accs.map(a => [a.id, a]));
    const fx = id => C.fx(S.cfg, byId[id]) || 0;
    const prev = C.addM(from, 0); const dayBefore = C.ymd(new Date(C.pd(from).getTime() - 86400000));
    const bal = date => accs.filter(C.isLiquid).reduce((t, a) => t + Math.round(C.balAt(S, a, date) * (C.fx(S.cfg, a) || 0)), 0);
    const lines = {}; const add = (act, dir, key, v, m) => { const k = act + '|' + dir + '|' + key; const L = lines[k] || (lines[k] = { act, dir, key, total: 0, n: 0, movs: [] }); L.total += v; L.n++; L.movs.push(m.id); };
    for (const m of S.movs) {
      if (m.date < from || m.date > to) continue;
      const src = cash.has(m.accountId), dst = m.type === 'transferencia' && cash.has(m.toAccountId);
      if (m.type === 'transferencia') {
        if (src && dst) continue; // transferencia entre cuentas propias de efectivo
        if (!src && !dst) continue;
        const other = byId[src ? m.toAccountId : m.accountId], v = Math.round(m.amount * fx(src ? m.accountId : m.toAccountId));
        if (src) { // salida
          if (C.isCard(other)) add('fin', 'out', 'Pagos de tarjetas de crédito', v, m);
          else if (C.isLoan(other)) add('fin', 'out', m.link && ['extraordinario', 'anticipado'].includes(m.link.payType) ? 'Abonos extraordinarios a deudas' : 'Cuotas de préstamos (capital)', v, m);
          else if (C.isCxc(other)) add('inv', 'out', 'Préstamos otorgados a terceros', v, m);
          else add('inv', 'out', 'Inversiones y depósitos realizados', v, m);
        } else { // entrada
          if (C.isCard(other)) add('fin', 'in', 'Avances de efectivo de tarjetas', v, m);
          else if (C.isLoan(other)) add('fin', 'in', 'Préstamos recibidos', v, m);
          else if (C.isCxc(other)) add('inv', 'in', 'Recuperación de cuentas por cobrar', v, m);
          else add('inv', 'in', 'Retiros de inversiones y depósitos', v, m);
        }
        continue;
      }
      if (!src) continue; // ingresos/gastos en tarjetas, créditos o cuentas por cobrar no mueven efectivo
      const v = Math.round(Math.abs(m.amount) * fx(m.accountId));
      if (m.type === 'ingreso') {
        const cn = catName(S, m.catId).toLowerCase();
        const key = m.link && m.link.kind === 'cxcpay' ? 'Intereses cobrados' : cn.startsWith('sueldo') ? 'Sueldos' : cn.startsWith('honorario') || cn.startsWith('comision') ? 'Ingresos profesionales' : cn.startsWith('rendimiento') || cn.startsWith('dividendo') ? 'Intereses y rendimientos cobrados' : 'Otros ingresos cobrados';
        add(m.link && m.link.kind === 'cxcpay' ? 'inv' : 'op', 'in', key, v, m);
      } else if (m.amount < 0) add('op', 'in', 'Devoluciones recibidas', v, m);
      else if (m.link && m.link.kind === 'loanpay') add('fin', 'out', 'Intereses, seguros y cargos de créditos', v, m);
      else add('op', 'out', 'Gastos pagados en efectivo o débito', v, m);
    }
    const L = Object.values(lines).sort((a, b) => b.total - a.total);
    const tot = (act, dir) => L.filter(l => (!act || l.act === act) && l.dir === dir).reduce((t, l) => t + l.total, 0);
    const ini = bal(dayBefore), fin = bal(to), entradas = tot(null, 'in'), salidas = tot(null, 'out');
    return { from, to, lines: L, inicial: ini, final: fin, entradas, salidas, neto: entradas - salidas, cuadra: ini + entradas - salidas === fin, op: tot('op', 'in') - tot('op', 'out'), inv: tot('inv', 'in') - tot('inv', 'out'), fin: tot('fin', 'in') - tot('fin', 'out') };
  };

  /* ---------- Proyección ---------- */
  C.SCEN = { conservador: { ing: 0.9, cxc: 0.5, gas: 1.1 }, normal: { ing: 1, cxc: 0.8, gas: 1 }, optimista: { ing: 1.05, cxc: 1, gas: 0.95 } };
  C.projection = (S, today, days, scenario = 'normal', fallback = {}) => {
    const sc = { ...C.SCEN[scenario], ...((S.cfg.fin || {}).scen || {})[scenario] };
    const accs = S.cfg.accounts, liq = accs.filter(C.isLiquid), cashIds = new Set(liq.map(a => a.id));
    const blocks = Math.max(1, Math.round(days / 30)); const B = [];
    for (let i = 0; i < blocks; i++) { const a = C.ymd(new Date(C.pd(today).getTime() + (i * 30 + 1) * 86400000)), b = C.ymd(new Date(C.pd(today).getTime() + (i + 1) * 30 * 86400000)); B.push({ from: a, to: b, in: {}, out: {} }); }
    const put = (date, dir, key, v) => { if (v <= 0) return; const b = B.find(x => date >= x.from && date <= x.to); if (b) b[dir][key] = (b[dir][key] || 0) + Math.round(v); };
    // Plantillas recurrentes (última ocurrencia de cada concepto)
    const tpl = {};
    for (const m of S.movs) if (m.freq === 'recurrente' && !m.link) { const k = m.type + '|' + m.catId + '|' + (m.desc || '').toLowerCase() + '|' + m.accountId + '|' + (m.toAccountId || ''); if (!tpl[k] || tpl[k].date < m.date) tpl[k] = m; }
    const end = B[B.length - 1].to;
    for (const m of Object.values(tpl)) {
      for (let k = 1; k < 30; k++) { const d = C.addM(m.date, k); if (d <= today) continue; if (d > end) break;
        if (m.type === 'ingreso' && cashIds.has(m.accountId)) put(d, 'in', 'Ingresos recurrentes', m.amount * sc.ing);
        else if (m.type === 'gasto' && cashIds.has(m.accountId)) put(d, 'out', 'Gastos fijos recurrentes', m.amount);
        else if (m.type === 'transferencia' && cashIds.has(m.accountId) && !cashIds.has(m.toAccountId) && !accs.find(a => a.id === m.toAccountId && (C.isCard(a) || C.isLoan(a)))) put(d, 'out', 'Ahorro e inversiones programadas', m.amount);
      }
    }
    // Gasto variable: promedio de los últimos 3 meses completos pagado desde efectivo (no recurrente) y consumos de tarjeta
    const t = C.pd(today), months = [1, 2, 3].map(k => C.ymd(new Date(t.getFullYear(), t.getMonth() - k, 1)).slice(0, 7));
    const avg = f => months.reduce((s, mk) => s + S.movs.filter(m => m.date.startsWith(mk) && f(m)).reduce((x, m) => x + m.amount, 0), 0) / 3;
    const varCash = avg(m => m.type === 'gasto' && cashIds.has(m.accountId) && m.freq !== 'recurrente' && !m.link);
    const cards = accs.filter(a => C.isCard(a) && (a.card || {}).status !== 'cancelada');
    const cardSpend = Object.fromEntries(cards.map(a => [a.id, avg(m => m.type === 'gasto' && m.accountId === a.id && !(m.card && String(m.card.kind).startsWith('diferido')))]));
    B.forEach((b, i) => {
      put(b.to, 'out', 'Gastos variables estimados', varCash * sc.gas);
    });
    // Tarjetas: saldo exigible en su fecha de pago y, después, el consumo promedio + cuotas diferidas
    for (const a of cards) {
      const info = C.cardInfo(S, a, today); let first = true;
      for (let k = 0; k < 14; k++) { const cut = C.addM(info.nextCut, k - 1); const pay = C.payDateFor(a.card || {}, cut); if (pay <= today) continue; if (pay > end) break;
        let v;
        if (first) { v = info.pendienteEstado > 0 && pay === info.nextPayDate ? info.pendienteEstado : info.noFacturado + info.deferred.reduce((t, d) => t + d.rows.filter(r => r.date === cut).reduce((x, r) => x + r.total, 0), 0); first = false; }
        else v = cardSpend[a.id] * sc.gas + info.deferred.reduce((t, d) => t + d.rows.filter(r => r.date === cut).reduce((x, r) => x + r.total, 0), 0);
        put(pay, 'out', 'Pagos de tarjetas de crédito', v);
      }
    }
    // Créditos
    for (const a of accs.filter(C.isLoan)) { const info = C.loanInfo(S, a, today); for (const r of info.rows) { const d = r.date < today ? B[0].from : r.date; put(d, 'out', (a.loan || {}).kind === 'cxp' ? 'Otras obligaciones' : 'Cuotas de créditos', r.total); } }
    // Cuentas por cobrar
    for (const a of accs.filter(C.isCxc)) { const info = C.cxcInfo(S, a, today); if ((a.cxc || {}).flags && (a.cxc.flags.incobrable)) continue; for (const r of info.sched.filter(x => !x.paid)) { const d = r.date < today ? B[0].from : r.date; put(d, 'in', 'Cobros de cuentas por cobrar', r.left * sc.cxc); } }
    const ini = liq.reduce((t, a) => t + Math.round(C.balAt(S, a, today) * (C.fx(S.cfg, a) || 0)), 0);
    let run = ini, minBal = ini;
    for (const b of B) { b.entradas = Object.values(b.in).reduce((x, y) => x + y, 0); b.salidas = Object.values(b.out).reduce((x, y) => x + y, 0); b.inicial = run; run += b.entradas - b.salidas; b.final = run; b.deficit = b.final < 0; minBal = Math.min(minBal, run); }
    const entradas = B.reduce((t, b) => t + b.entradas, 0), salidas = B.reduce((t, b) => t + b.salidas, 0);
    return { blocks: B, inicial: ini, entradas, salidas, final: run, necesidad: Math.max(0, -minBal), ahorroPosible: Math.max(0, Math.round((entradas - salidas) / blocks)), deficitBlocks: B.filter(b => b.deficit).length, scenario };
  };

  /* ---------- Salud financiera ---------- */
  C.HEALTH_DEFAULT = { endeud: [30, 50, 70, 90], carga: [15, 30, 40, 50], util: [10, 30, 50, 75], ahorro: [20, 10, 5, 0], cobertura: [3, 1.5, 1, 0.5], fondo: [6, 3, 1, 0.5] };
  C.health = (S, today, monthSum) => {
    const th = { ...C.HEALTH_DEFAULT, ...((S.cfg.fin || {}).health || {}) };
    const bs = C.balanceSheet(S, today);
    const t = C.pd(today), months = [1, 2, 3].map(k => C.ymd(new Date(t.getFullYear(), t.getMonth() - k, 1)).slice(0, 7));
    const ms = months.map(monthSum); const ingAvg = ms.reduce((x, m) => x + m.ing, 0) / 3, gasAvg = ms.reduce((x, m) => x + m.gas, 0) / 3;
    const esencial = months.reduce((s, mk) => s + S.movs.filter(m => m.date.startsWith(mk) && m.type === 'gasto' && m.nat !== 'D').reduce((x, m) => x + m.amount, 0), 0) / 3;
    const loans = S.cfg.accounts.filter(C.isLoan).map(a => C.loanInfo(S, a, today));
    const cards = S.cfg.accounts.filter(a => C.isCard(a) && (a.card || {}).status !== 'cancelada').map(a => C.cardInfo(S, a, today));
    const pagosDeuda = loans.reduce((x, l) => x + l.monthlyPayment, 0) + cards.reduce((x, c) => x + c.minimo, 0);
    const proj = C.projection(S, today, 30, 'normal');
    const obl30 = proj.blocks[0] ? Object.entries(proj.blocks[0].out).filter(([k]) => k !== 'Gastos variables estimados').reduce((x, [, v]) => x + v, 0) : 0;
    const emerg = S.cfg.accounts.filter(a => a.type === 'emergencia' || (a.emergency === true)).reduce((x, a) => x + Math.max(0, Math.round(C.balAt(S, a, today) * (C.fx(S.cfg, a) || 0))), 0);
    const ct = C.cardTotals(S, today);
    const vencidas = loans.reduce((x, l) => x + l.overdue, 0) + cards.filter(c => c.overdue).reduce((x, c) => x + c.pendienteEstado, 0);
    const I = [];
    const lvl = (v, arr, higherBetter) => { if (v == null || !isFinite(v)) return null; if (higherBetter) return v >= arr[0] ? 4 : v >= arr[1] ? 3 : v >= arr[2] ? 2 : v >= arr[3] ? 1 : 0; return v <= arr[0] ? 4 : v <= arr[1] ? 3 : v <= arr[2] ? 2 : v <= arr[3] ? 1 : 0; };
    const ind = (key, name, val, unit, score, formula, insuf, tip) => I.push({ key, name, val, unit, score, formula, insuf, tip });
    const endeud = bs.activos > 0 ? bs.pasivos / bs.activos * 100 : null;
    ind('endeud', 'Nivel de endeudamiento patrimonial', endeud, '%', lvl(endeud, th.endeud, false), 'Pasivos financieros ÷ Activos financieros × 100', bs.activos <= 0 ? (bs.pasivos > 0 ? 'Tienes deudas pero no activos registrados.' : 'Registra tus cuentas y deudas.') : '', 'Reduce deudas o aumenta tu ahorro para bajar este porcentaje.');
    const carga = ingAvg > 0 ? pagosDeuda / ingAvg * 100 : null;
    ind('carga', 'Carga financiera mensual', carga, '%', lvl(carga, th.carga, false), 'Pagos mensuales obligatorios de deudas ÷ Ingresos netos mensuales × 100', ingAvg > 0 ? '' : 'Faltan ingresos registrados en los últimos 3 meses.', 'Negocia plazos, cancela primero las deudas más caras y evita nuevas cuotas.');
    ind('util', 'Utilización de tarjetas de crédito', ct.util != null ? ct.util * 100 : null, '%', lvl(ct.util != null ? ct.util * 100 : null, th.util, false), 'Cupo utilizado ÷ Cupo total autorizado × 100', ct.limit ? '' : 'Registra el cupo de tus tarjetas.', 'Paga el total facturado y mantén el uso por debajo del 30 %.');
    const ahorro = ingAvg > 0 ? (ingAvg - gasAvg) / ingAvg * 100 : null;
    ind('ahorro', 'Capacidad de ahorro', ahorro, '%', lvl(ahorro, th.ahorro, true), '(Ingresos − Gastos) ÷ Ingresos × 100 (promedio de 3 meses)', ingAvg > 0 ? '' : 'Faltan ingresos registrados en los últimos 3 meses.', 'Fija un presupuesto y reduce gastos discrecionales.');
    const cob = obl30 > 0 ? bs.liquidos / obl30 : null;
    ind('cobertura', 'Cobertura de liquidez', cob, 'veces', lvl(cob, th.cobertura, true), 'Activos líquidos ÷ Obligaciones de los próximos 30 días', obl30 > 0 ? '' : 'No hay obligaciones proyectadas para los próximos 30 días.', 'Mantén en efectivo al menos lo que debes pagar en 30 días.');
    const fondo = esencial > 0 ? emerg / esencial : null;
    ind('fondo', 'Fondo de emergencia', fondo, 'meses', lvl(fondo, th.fondo, true), 'Activos de emergencia ÷ Gastos esenciales mensuales', esencial > 0 ? (S.cfg.accounts.some(a => a.type === 'emergencia' || a.emergency) ? '' : 'Marca una cuenta como «Fondo de emergencia» en Cuentas financieras.') : 'Faltan gastos registrados en los últimos 3 meses.', 'Aparta cada mes una cantidad fija hasta cubrir de 3 a 6 meses de gastos esenciales.');
    const projScore = proj.deficitBlocks ? 0 : proj.final < proj.inicial ? 2 : 4;
    ind('flujo', 'Flujo de efectivo proyectado (30 días)', proj.final, 'USD', projScore, 'Saldo líquido + entradas esperadas − salidas comprometidas', '', 'Si el saldo proyectado es negativo, adelanta cobros o pospone gastos no esenciales.');
    ind('vencidas', 'Obligaciones vencidas', vencidas, 'USD', vencidas > 0 ? 0 : 4, 'Cuotas de créditos y pagos de tarjetas vencidos sin pagar', '', 'Ponte al día cuanto antes para evitar intereses por mora.');
    const valid = I.filter(x => x.score != null && !x.insuf);
    let rating = null, avg = null;
    if (valid.length >= 4) {
      avg = valid.reduce((x, i) => x + i.score, 0) / valid.length;
      rating = avg >= 3.5 ? 'Excelente' : avg >= 2.75 ? 'Saludable' : avg >= 2 ? 'Moderada' : avg >= 1.25 ? 'Riesgosa' : 'Crítica';
      if (vencidas > 0 && (rating === 'Excelente' || rating === 'Saludable' || rating === 'Moderada')) rating = 'Riesgosa';
    }
    return { I, rating, avg, valid: valid.length, bs, ingAvg, gasAvg, esencial, pagosDeuda, obl30, emerg, proj, th };
  };

  /* ---------- Estrategia de deudas (simulación: no modifica datos) ---------- */
  C.simulate = (debts, extra, method, order) => {
    const D = debts.map(d => ({ ...d, bal: d.balance, interest: 0, done: null }));
    const sorter = method === 'avalancha' ? (a, b) => b.rate - a.rate || a.bal - b.bal : method === 'bola' ? (a, b) => a.bal - b.bal || b.rate - a.rate : (a, b) => (order.indexOf(a.id) - order.indexOf(b.id));
    let month = 0, totalInt = 0;
    while (D.some(d => d.bal > 0) && month < 600) {
      month++; let pool = extra;
      for (const d of D) if (d.bal > 0) { const i = Math.round(d.bal * d.rate / 1200); d.bal += i; d.interest += i; totalInt += i; }
      for (const d of D) if (d.bal > 0) { const p = Math.min(d.bal, d.minPay); d.bal -= p; }
      for (const d of D) if (d.bal <= 0 && !d.done) { d.done = month; pool += d.minPay; } // los pagos liberados se suman al extra (efecto acumulado)
      for (const d of [...D].filter(x => x.bal > 0).sort(sorter)) { if (pool <= 0) break; const p = Math.min(pool, d.bal); d.bal -= p; pool -= p; if (d.bal <= 0 && !d.done) d.done = month; }
      if (month === 600) break;
    }
    return { months: month, interest: totalInt, debts: D.map(d => ({ id: d.id, name: d.name, done: d.done, interest: d.interest })), stuck: D.some(d => d.bal > 0) };
  };

  root.MFCORE = C;
})(typeof globalThis !== 'undefined' ? globalThis : self);
