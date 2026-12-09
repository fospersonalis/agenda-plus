/* Agenda+ — Relatórios e indicadores
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
function monthsBack(n) {
  const out = [], a = pd(S.anchor);
  for (let i = n - 1; i >= 0; i--) { const d = new Date(a.getFullYear(), a.getMonth() - i, 1); out.push(iso(d).slice(0, 7)); }
  return out;
}
function barChart(months) {
  const rows = months.map(k => {
    let inn = 0, out = 0;
    S.data.finance.forEach(f => { if (monthKey(f.due) === k && f.kind !== "transf") { if (f.kind === "receita") inn += +f.amount; else out += +f.amount; } });
    return { k, inn, out, net: inn - out };
  });
  const max = Math.max(1, ...rows.map(r => Math.max(r.inn, r.out)));
  const H = 150;
  let h = '<div class="chart">';
  rows.forEach(r => {
    h += '<div class="cmo" title="' + MES[+r.k.slice(5, 7) - 1] + " " + r.k.slice(0, 4) +
      " — entradas " + money(r.inn) + " / saídas " + money(r.out) + '">' +
      '<div class="cbars" style="height:' + H + 'px">' +
      '<i class="bin" style="height:' + Math.max(2, (r.inn / max) * H) + 'px"></i>' +
      '<i class="bout" style="height:' + Math.max(2, (r.out / max) * H) + 'px"></i></div>' +
      '<div class="cml">' + MES[+r.k.slice(5, 7) - 1].slice(0, 3) + "</div>" +
      '<div class="cmv ' + (r.net >= 0 ? "pos" : "neg") + '">' + (r.net >= 0 ? "+" : "−") + moneyShort(Math.abs(r.net)) + "</div></div>";
  });
  h += "</div>";
  return h + '<div class="legend2"><span><i class="dot" style="background:var(--in)"></i>Entradas</span><span><i class="dot" style="background:var(--out)"></i>Saídas</span><span>Valor abaixo = saldo do mês</span></div>';
}
function catBreakdown(from, to, kind) {
  const m = {};
  S.data.finance.forEach(f => { if (f.kind === kind && f.due >= from && f.due <= to) m[f.cat || "Sem categoria"] = (m[f.cat || "Sem categoria"] || 0) + (kind === "despesa" ? myPart(f) : (+f.amount || 0)); });
  const arr = Object.entries(m).sort((a, b) => b[1] - a[1]);
  const tot = arr.reduce((a, x) => a + x[1], 0) || 1;
  if (!arr.length) return empty("Sem dados no período.");
  const col = kind === "despesa" ? "var(--out)" : "var(--in)";
  return arr.map(([c, v]) => '<div class="catrow"><div class="nm">' + esc(c) + '</div><div class="bb"><i style="width:' + ((v / tot) * 100).toFixed(1) + "%;background:" + col + '"></i></div>' +
    '<div class="vv">' + money(v) + '</div><div class="hint" style="width:38px;text-align:right">' + ((v / tot) * 100).toFixed(0) + "%</div></div>").join("");
}
function metodoBreakdown(from, to) {
  const m = {};
  S.data.finance.forEach(f => {
    if (f.kind !== "despesa" || f.due < from || f.due > to) return;
    const k = f.metodo || (isCard(accById(f.accountId)) ? "credito" : "");
    m[k] = (m[k] || 0) + myPart(f);
  });
  const arr = Object.entries(m).sort((a, b) => b[1] - a[1]), tot = arr.reduce((a, x) => a + x[1], 0) || 1;
  if (!arr.length) return empty("Sem dados no período.");
  return arr.map(([k, v]) => '<div class="catrow"><div class="nm">' + esc(metodoNome(k)) + '</div><div class="bb"><i style="width:' + ((v / tot) * 100).toFixed(1) + '%;background:var(--trip)"></i></div>' +
    '<div class="vv">' + money(v) + '</div><div class="hint" style="width:38px;text-align:right">' + ((v / tot) * 100).toFixed(0) + "%</div></div>").join("") +
    '<div class="hint" style="margin-top:6px">Lançamentos sem meio informado contam como crédito quando estão num cartão.</div>';
}
function viewReports() {
  const months = monthsBack(S.rep.months);
  const from = months[0] + "-01", d = pd(S.anchor), to = iso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  const st = rangeStats(from, to);
  const ano = pd(S.anchor).getFullYear();
  const stAno = rangeStats(ano + "-01-01", ano + "-12-31");
  const mediaOut = months.reduce((a, k) => a + S.data.finance.filter(f => f.kind === "despesa" && monthKey(f.due) === k).reduce((x, f) => x + +f.amount, 0), 0) / months.length;
  const caixa = balanceAt(TODAY());
  const mesesReserva = mediaOut > 0 ? caixa / mediaOut : 0;
  let h = alertBar() + '<div class="stats">' +
    stat("Entradas (" + months.length + " meses)", money(st.inn), "pos", "↑") +
    stat("Saídas (" + months.length + " meses)", money(st.out), "neg", "↓") +
    stat("Saldo do período", money(st.net), st.net >= 0 ? "pos" : "neg", "Σ") +
    stat("Gasto médio / mês", money(mediaOut), "wrn", "x̄") +
    stat("Reserva de emergência", (mesesReserva ? mesesReserva.toFixed(1) : "0") + " meses", mesesReserva >= 6 ? "pos" : mesesReserva >= 3 ? "wrn" : "neg", "🛟") +
    stat("Saldo do ano " + ano, money(stAno.net), stAno.net >= 0 ? "pos" : "neg", "◎") + "</div>" +
    '<div class="hint" style="margin:-4px 0 10px">Reserva = caixa de hoje (' + money(caixa) + ") ÷ gasto médio mensal. Referência usual: 6 meses.</div>";
  h += '<div class="filters">' + sel("repmonths", S.rep.months, [[3, "Últimos 3 meses"], [6, "Últimos 6 meses"], [12, "Últimos 12 meses"], [24, "Últimos 24 meses"]]) + "</div>";
  h += '<div class="card chartcard" style="margin-bottom:12px"><div class="ch" style="padding:0 0 10px"><h3>📊 Fluxo de caixa mensal</h3><span class="badge">' + MES[pd(months[0] + "-01").getMonth()] + " → " + MES[d.getMonth()] + "</span></div>" + barChart(months) + "</div>";
  const nat = { fixo: 0, variavel: 0, investimento: 0 };
  S.data.finance.forEach(f => { if (f.kind === "despesa" && f.due >= from && f.due <= to) nat[catNature(f.cat)] = (nat[catNature(f.cat)] || 0) + myPart(f); });
  const totNat = nat.fixo + nat.variavel + nat.investimento || 1;
  const mesAtual = monthKey(S.anchor);
  let fixoMes = 0, rendaMes = 0;
  S.data.finance.forEach(f => {
    if (monthKey(f.due) !== mesAtual) return;
    if (f.kind === "receita") rendaMes += +f.amount || 0;
    else if (catNature(f.cat) === "fixo") fixoMes += myPart(f);
  });
  const rendaPer = st.inn || 1;
  h += '<div style="margin-bottom:12px">' + card("🧱 Estrutura do gasto", "", NATUREZA.map(n => {
    const v = nat[n[0]] || 0;
    return '<div class="catrow"><div class="nm">' + n[1] + '</div><div class="bb"><i style="width:' + ((v / totNat) * 100).toFixed(1) + "%;background:" + NAT_COLOR[n[0]] + '"></i></div><div class="vv">' + money(v) + '</div><div class="hint" style="width:38px;text-align:right">' + Math.round((v / totNat) * 100) + "%</div></div>";
  }).join("") + '<div class="hint" style="margin-top:8px">Custo fixo em ' + MES[+mesAtual.slice(5, 7) - 1] + ": <b>" + money(fixoMes) + '</b> · comprometimento da renda do mês: <b class="' + (fixoMes / (rendaMes || 1) > .6 ? "neg" : fixoMes / (rendaMes || 1) > .45 ? "wrn" : "pos") + '">' +
    (rendaMes ? Math.round((fixoMes / rendaMes) * 100) + "%" : "—") + "</b> · taxa de poupança do período: <b class='" + (st.net > 0 ? "pos" : "neg") + "'>" + Math.round((st.net / rendaPer) * 100) + "%</b></div>", "") + "</div>";
  h += '<div class="daywrap">';
  h += card("💸 Saídas por categoria", "", catBreakdown(from, to, "despesa"), "");
  h += card("💵 Entradas por categoria", "", catBreakdown(from, to, "receita"), "");
  h += "</div><div style='height:12px'></div>" + card("💳 Saídas por meio de pagamento", "", metodoBreakdown(from, to), "");
  const trips = S.data.trips.slice().sort((a, b) => b.start.localeCompare(a.start));
  if (trips.length) {
    const maxT = Math.max(1, ...trips.map(t => tripTotals(t.id).prev));
    h += '<div style="margin-top:12px">' + card("✈️ Custo por viagem", trips.length, trips.map(t => {
      const tt = tripTotals(t.id);
      return '<div class="catrow"><div class="nm">' + esc(t.name) + '</div><div class="bb"><i style="width:' + ((tt.prev / maxT) * 100).toFixed(1) + '%;background:var(--trip)"></i></div><div class="vv">' + money(tt.prev) + "</div>" +
        '<div class="hint" style="width:70px;text-align:right">' + (t.budget ? Math.round((tt.prev / t.budget) * 100) + "% orç." : "—") + "</div></div>";
    }).join(""), "") + "</div>";
  }
  const mesRef = monthKey(S.anchor);
  const varia = catsOf("despesa").map(c => {
    const atual = realizadoCat(c.name, mesRef, false);
    let soma = 0;
    for (let i = 1; i <= 3; i++) soma += realizadoCat(c.name, addMonths(mesRef + "-01", -i).slice(0, 7), false);
    const med = soma / 3;
    return { c: c.name, atual: atual, med: med, dif: atual - med, pct: med ? ((atual - med) / med) * 100 : (atual ? 100 : 0) };
  }).filter(x => x.atual || x.med).sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif)).slice(0, 8);
  if (varia.length) {
    const maxv = Math.max(1, ...varia.map(v => Math.abs(v.dif)));
    h += '<div style="margin-top:12px">' + card("📈 Variação vs média de 3 meses — " + MES[+mesRef.slice(5, 7) - 1], varia.length, varia.map(v =>
      '<div class="catrow"><div class="nm">' + esc(v.c) + '</div><div class="bb"><i style="width:' + ((Math.abs(v.dif) / maxv) * 100).toFixed(1) + "%;background:" + (v.dif > 0 ? "var(--out)" : "var(--in)") + '"></i></div>' +
      '<div class="vv ' + (v.dif > 0 ? "neg" : "pos") + '">' + (v.dif > 0 ? "+" : "−") + money(Math.abs(v.dif)) + '</div><div class="hint" style="width:66px;text-align:right">' +
      (v.med ? (v.pct > 0 ? "+" : "") + Math.round(v.pct) + "%" : "novo") + "</div></div>").join(""), "") + "</div>";
  }
  const maiores = S.data.finance.filter(f => f.kind === "despesa" && f.due >= from && f.due <= to).sort((a, b) => b.amount - a.amount).slice(0, 10);
  if (maiores.length) h += '<div style="margin-top:12px">' + card("🔎 Maiores saídas do período", maiores.length, maiores.map(rowFn).join(""), "") + "</div>";
  return h;
}

/* ------------------------------ 12. Busca global ------------------------------ */


/* ---------------- Relatório de fechamento do mês (feito para imprimir) ---------------- */
function viewFechamento() {
  const mes = monthKey(S.anchor), y = mes.slice(0, 4), mi = +mes.slice(5, 7) - 1;
  const de = mes + "-01", ate = iso(new Date(+y, mi + 1, 0));
  const itens = S.data.finance.filter(f => f.due >= de && f.due <= ate).sort((a, b) => a.due.localeCompare(b.due));
  const ent = itens.filter(f => f.kind === "receita"), sai = itens.filter(f => f.kind === "despesa");
  const tot = arr => arr.reduce((a, f) => a + (+f.amount || 0), 0);
  const pagos = arr => arr.filter(f => finStatus(f) === "realizado");
  const saldoIni = balanceAt(addDays(de, -1)), saldoFim = balanceAt(ate);
  const roots = catRoots("despesa");
  const fat = allInvoices().filter(i => i.dueDate >= de && i.dueDate <= ate && i.total > 0);
  const fechado = isClosed(de);

  let h = '<div class="printhead print-only"><div><h1>Fechamento — ' + MES[mi] + " " + y + '</h1>' +
    '<div class="hint">Agenda+ · relatório gerado em ' + fmtBR(TODAY()) + "</div></div>" +
    '<div class="meta">' + itens.length + " lançamentos<br>" + (fechado ? "período fechado" : "período aberto") + "</div></div>";

  h += '<div class="filters"><button class="btn sm ghost" id="fechaPrev">‹ Mês anterior</button>' +
    '<button class="btn sm ghost" id="fechaNext">Mês seguinte ›</button><div class="spacer"></div>' +
    '<button class="btn sm ghost" id="fechaLock">' + (fechado ? "🔓 Reabrir mês" : "🔒 Fechar mês") + "</button>" +
    '<button class="btn sm" id="fechaPrint">🖨️ Imprimir / PDF</button></div>';

  h += '<div class="stats">' +
    stat("Saldo inicial", money(saldoIni), "", "◐") +
    stat("Entradas", money(tot(ent)), "pos", "↑") +
    stat("Saídas", money(tot(sai)), "neg", "↓") +
    stat("Resultado do mês", money(tot(ent) - tot(sai)), tot(ent) - tot(sai) >= 0 ? "pos" : "neg", "=") +
    stat("Saldo final", money(saldoFim), saldoFim >= 0 ? "pos" : "neg", "◑") + "</div>";

  h += '<div class="daywrap">';
  h += card("🎯 Orçado × realizado", "", '<div class="budrow head"><div class="bn">Categoria</div><div class="bi">Orçado</div><div class="br">Realizado</div><div class="bd">Saldo</div><div class="bb"></div><div class="bp">%</div></div>' +
    roots.map(r => {
      const b = budgetFor(r, mes) + catChildren(r).reduce((a, c) => a + budgetFor(c, mes), 0);
      const rl = realizadoCat(r, mes, true);
      if (!b && !rl) return "";
      const pct = b ? (rl / b) * 100 : 0;
      const cor = !b ? "var(--soft)" : pct > 100 ? "var(--out)" : pct > 85 ? "var(--warn)" : "var(--in)";
      return '<div class="budrow"><div class="bn">' + esc(r) + '</div><div class="bi" style="text-align:right">' + (b ? money(b) : "—") + "</div>" +
        '<div class="br">' + money(rl) + '</div><div class="bd ' + (b - rl >= 0 ? "pos" : "neg") + '">' + (b ? money(b - rl) : "—") + "</div>" +
        '<div class="bb"><i style="width:' + Math.min(100, pct) + "%;background:" + cor + '"></i></div><div class="bp" style="color:' + cor + '">' + (b ? Math.round(pct) + "%" : "—") + "</div></div>";
    }).join(""), "");
  const natu = { fixo: 0, variavel: 0, investimento: 0 };
  sai.forEach(f => natu[catNature(f.cat)] = (natu[catNature(f.cat)] || 0) + myPart(f));
  const totN = natu.fixo + natu.variavel + natu.investimento || 1;
  h += card("🧱 Composição das saídas", "", NATUREZA.map(n =>
    '<div class="catrow"><div class="nm">' + n[1] + '</div><div class="bb"><i style="width:' + ((natu[n[0]] || 0) / totN * 100).toFixed(1) + "%;background:" + NAT_COLOR[n[0]] + '"></i></div>' +
    '<div class="vv">' + money(natu[n[0]] || 0) + '</div><div class="hint" style="width:38px;text-align:right">' + Math.round((natu[n[0]] || 0) / totN * 100) + "%</div></div>").join("") +
    '<div class="hint" style="margin-top:8px">Pendências no mês: <b>' + itens.filter(f => f.kind !== "transf" && finStatus(f) !== "realizado").length + "</b> · " +
    "baixados: <b>" + (pagos(ent).length + pagos(sai).length) + "</b> de " + (ent.length + sai.length) + "</div>", "");
  h += "</div>";

  if (fat.length) h += '<div style="margin-top:12px">' + card("💳 Faturas no período", fat.length, fat.map(rowInvoice).join(""), "") + "</div>";
  h += '<div style="margin-top:12px">' + card("📋 Lançamentos do mês", itens.length, itens.length ? itens.map(rowFn).join("") : empty("Nenhum lançamento."), "") + "</div>";
  return h;
}
