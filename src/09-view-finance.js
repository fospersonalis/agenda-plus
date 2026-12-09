/* Agenda+ — Financeiro: abas e listagem de lançamentos
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
function finRange() {
  const p = S.fin.period, a = S.anchor;
  if (p === "mes") { const d = pd(a); return [iso(new Date(d.getFullYear(), d.getMonth(), 1)), iso(new Date(d.getFullYear(), d.getMonth() + 1, 0))]; }
  if (p === "ano") { const y = pd(a).getFullYear(); return [y + "-01-01", y + "-12-31"]; }
  if (p === "30") return [TODAY(), addDays(TODAY(), 30)];
  if (p === "90") return [TODAY(), addDays(TODAY(), 90)];
  return ["0000-01-01", "9999-12-31"];
}
function finFiltered() {
  const [from, to] = finRange(), F = S.fin, q = norm(F.text);
  return S.data.finance.filter(f => {
    if (f.due < from || f.due > to) return false;
    if (F.kind !== "todos" && f.kind !== F.kind) return false;
    if (F.status !== "todos" && finStatus(f) !== F.status) return false;
    if (F.cat && f.cat !== F.cat) return false;
    if (F.trip && f.tripId !== F.trip) return false;
    if (F.acc && f.accountId !== F.acc) return false;
    if (q && !(norm(f.desc).includes(q) || norm(f.cat).includes(q) || norm(f.notes).includes(q) || norm(f.account).includes(q))) return false;
    return true;
  }).sort((a, b) => a.due.localeCompare(b.due));
}
function viewFinance() {
  const tabs = [["lanc", "📋 Lançamentos"], ["orcamento", "🎯 Orçamento"], ["recorrentes", "🔁 Recorrentes"], ["metas", "🐷 Metas"], ["contas", "🏦 Contas e cartões"], ["invest", "📈 Investimentos"]];
  let h = '<div class="subtabs">' + tabs.map(t => '<button class="' + (S.fin.tab === t[0] ? "on" : "") + '" data-ftab="' + t[0] + '">' + t[1] + "</button>").join("") + "</div>";
  const map = { lanc: viewLancamentos, orcamento: viewBudget, recorrentes: viewRecur, metas: viewGoals, contas: viewAccounts, invest: viewInvest };
  return h + (map[S.fin.tab] || viewLancamentos)();
}
function viewLancamentos() {
  const [from, to] = finRange();
  const list = finFiltered();
  let inn = 0, out = 0, innR = 0, outR = 0, lateV = 0, lateN = 0;
  list.forEach(f => {
    if (f.kind === "transf") return;
    const v = +f.amount, st = finStatus(f);
    if (f.kind === "receita") { inn += v; if (st === "realizado") innR += v; } else { out += v; if (st === "realizado") outR += v; }
    if (st === "atrasado") { lateN++; lateV += f.kind === "despesa" ? v : 0; }
  });
  const prev = inn - out, real = innR - outR;
  const saldoHoje = balanceAt(TODAY());
  const mesAtualF = monthKey(S.anchor), fechado = isClosed(mesAtualF + "-01");
  const juros = list.reduce((a, f) => a + Math.max(0, extraCost(f)), 0);
  let h = alertBar() + backupBar() + '<div class="stats">' +
    stat("Saldo em caixa hoje", money(saldoHoje), saldoHoje >= 0 ? "pos" : "neg", "◎") + statPatrimonio() +
    stat("Entradas previstas", money(inn), "pos", "↑") +
    stat("Saídas previstas", money(out), "neg", "↓") +
    stat("Saldo previsto", money(prev), prev >= 0 ? "pos" : "neg", "Σ") +
    stat("Saldo realizado", money(real), real >= 0 ? "pos" : "neg", "✓") +
    stat("Em atraso", money(lateV), lateN ? "neg" : "", "!") +
    stat("Juros/multas pagos", money(juros), juros ? "wrn" : "", "%") +
    "</div>";

  h += '<div class="filters">';
  h += sel("finperiod", S.fin.period, [["mes", "Mês do calendário"], ["30", "Próximos 30 dias"], ["90", "Próximos 90 dias"], ["ano", "Ano todo"], ["tudo", "Todo o histórico"]]);
  h += sel("finkind", S.fin.kind, [["todos", "Entradas e saídas"], ["receita", "Só entradas"], ["despesa", "Só saídas"]]);
  h += sel("finstatus", S.fin.status, [["todos", "Qualquer situação"], ["pendente", "Pendentes"], ["atrasado", "Atrasados"], ["realizado", "Realizados"]]);
  h += sel("fincat", S.fin.cat, [["", "Todas as categorias"]].concat([...new Set([...CAT_OUT, ...CAT_IN, ...S.data.finance.map(f => f.cat)])].filter(Boolean).sort().map(c => [c, c])));
  h += sel("finacc", S.fin.acc, [["", "Todas as contas"]].concat(S.data.accounts.map(a => [a.id, (isCard(a) ? "💳 " : "🏦 ") + a.name])));
  h += sel("fintrip", S.fin.trip, [["", "Todas as viagens"]].concat(S.data.trips.map(t => [t.id, "✈️ " + t.name])));
  h += '<input id="fintext" placeholder="Filtrar por texto…" value="' + esc(S.fin.text) + '" style="min-width:150px">';
  h += '<div class="spacer"></div><div class="finacts">' +
    '<span class="lockbar">' + (fechado ? "🔒 " + MES[+mesAtualF.slice(5, 7) - 1] + " fechado" : "🔓 " + MES[+mesAtualF.slice(5, 7) - 1] + " aberto") +
    '<button class="btn sm ghost" id="lockmes">' + (fechado ? "Reabrir" : "Fechar mês") + "</button></span>" +
    '<button class="btn sm ghost" id="pickbtn">' + (S.pickMode ? "✕ Sair da seleção" : "☑ Selecionar") + "</button>" +
    '<button class="btn sm ghost" id="imp2">⤒ Importar extrato</button>' +
    '<button class="btn sm ghost" id="csv">⤓ CSV</button><button class="btn sm" data-newtype="fin">+ Lançamento</button></div></div>';

  h += '<div class="card chartcard" style="margin-bottom:12px"><div class="ch" style="padding:0 0 8px;border:none"><h3>📈 Projeção de caixa</h3>' +
    sel("finproj", S.fin.proj, [[30, "30 dias"], [90, "90 dias"], [180, "180 dias"], [365, "12 meses"]]) +
    '<button class="btn sm ' + (S.sim.on ? "" : "ghost") + '" id="simtoggle" style="margin-left:7px">🔮 Simulador</button></div>' +
    lineChart(projection(+S.fin.proj || 90), S.sim.on && S.sim.itens.length ? projection(+S.fin.proj || 90, true) : null) +
    (S.sim.on ? painelSim() : "") + "</div>";
  const invPer = allInvoices().filter(i => i.dueDate >= from && i.dueDate <= to && i.total > 0);
  if (invPer.length) h += '<div style="margin-bottom:12px">' + card("💳 Faturas de cartão no período", invPer.length, invPer.map(rowInvoice).join(""), "") + "</div>";
  h += '<div class="hint" style="margin:-4px 0 8px">Período: ' + fmtBR(from) + " → " + fmtBR(to) + " · " + list.length + " lançamento(s) · compras no cartão aparecem pela competência; o caixa é afetado no vencimento da fatura</div>";
  const devem = S.fin.text ? [] : S.data.finance.filter(f => f.kind === "receita" && !f.paidAt && (f.refId || f.cat === "Reembolso"));
  if (devem.length) h += '<div style="margin-bottom:12px">' + card("🤝 Quem me deve", money(devem.reduce((a, f) => a + (+f.amount || 0), 0)), devem.sort((a, b) => a.due.localeCompare(b.due)).map(rowFn).join(""), "") + "</div>";
  h += '<div class="card"><div class="cb">';
  if (!list.length) h += empty("Nenhum lançamento encontrado com esses filtros.");
  /* listas longas são cortadas: renderizar 3.000 linhas de uma vez trava a tela */
  const limite = S.limites.lanc || 150;
  const cortada = list.length > limite;
  const visiveis = cortada ? list.slice(0, limite) : list;
  const grp = {};
  visiveis.forEach(f => { const k = monthKey(f.due); (grp[k] = grp[k] || []).push(f); });
  Object.keys(grp).sort().forEach(k => {
    const sub = grp[k].reduce((a, f) => a + (f.kind === "transf" ? 0 : f.kind === "receita" ? +f.amount : -f.amount), 0);
    h += '<div class="glabel"><span>' + MES[+k.slice(5, 7) - 1] + " " + k.slice(0, 4) + '</span><span class="' + (sub >= 0 ? "pos" : "neg") + '">' + money(sub) + "</span></div>";
    h += grp[k].map(f => S.pickMode
      ? '<div class="pickrow"><input type="checkbox" data-pick="' + f.id + '"' + (S.pick.includes(f.id) ? " checked" : "") + ">" + rowFn(f) + "</div>"
      : rowFn(f)).join("");
  });
  if (cortada) h += '<div style="text-align:center;padding:10px"><button class="btn ghost" id="maislanc">Mostrar mais ' +
    Math.min(150, list.length - limite) + " de " + (list.length - limite) + " restantes</button></div>";
  h += "</div></div>";
  if (S.pickMode) h += pickBar();
  return h;
}
function pickBar() {
  const its = S.data.finance.filter(f => S.pick.includes(f.id));
  const soma = its.reduce((a, f) => a + (f.kind === "transf" ? 0 : f.kind === "receita" ? +f.amount : -f.amount), 0);
  return '<div class="pickbar"><b>' + its.length + " selecionado(s)</b><span class=\"" + (soma >= 0 ? "pos" : "neg") + '">' + money(soma) + "</span>" +
    '<div class="spacer"></div>' +
    '<button class="btn sm ghost" id="pkall">Selecionar tudo</button>' +
    '<button class="btn sm ghost" id="pkcat">Categorizar</button>' +
    '<button class="btn sm ghost" id="pktrip">Viagem</button>' +
    '<button class="btn sm ghost" id="pkpay">Marcar pago</button>' +
    '<button class="btn sm danger" id="pkdel">Excluir</button></div>';
}
function painelSim() {
  const dias = +S.fin.proj || 90;
  const base = projection(dias), comSim = projection(dias, true);
  const dif = comSim[comSim.length - 1].bal - base[base.length - 1].bal;
  const negBase = base.find(p => p.bal < 0), negSim = comSim.find(p => p.bal < 0);
  let h = '<div class="simbox"><div class="simhead"><b>🔮 E se…</b>' +
    '<span class="hint">Gastos hipotéticos, não gravados. Servem para decidir antes de assumir.</span></div>';
  h += '<div class="simform">' +
    '<input id="simdesc" placeholder="Ex.: financiamento do carro">' +
    '<input id="simval" type="number" step="0.01" placeholder="Valor">' +
    '<select id="simkind"><option value="despesa">Saída</option><option value="receita">Entrada</option></select>' +
    '<input id="simdue" type="date" value="' + addDays(TODAY(), 30) + '">' +
    '<input id="simmeses" type="number" min="1" max="120" value="1" title="Repetir por N meses">' +
    '<button class="btn sm" id="simadd">Adicionar</button></div>';
  if (S.sim.itens.length) {
    h += '<div class="list" style="margin-top:8px">' + S.sim.itens.map(it =>
      '<div class="row" style="border-left-color:var(--warn)"><div class="grow"><div class="t1">' + esc(it.desc) + '</div>' +
      '<div class="t2"><span>' + (it.kind === "receita" ? "entrada" : "saída") + "</span><span>· a partir de " + fmtBR(it.due) + "</span>" +
      (it.meses > 1 ? "<span>· " + it.meses + "× mensal</span>" : "") + "</div></div>" +
      '<div class="val ' + (it.kind === "receita" ? "pos" : "neg") + '">' + money(it.amount) + "</div>" +
      '<button class="mini-btn" data-simdel="' + it.id + '" aria-label="Remover da simulação">✕</button></div>').join("") + "</div>";
    h += '<div class="stats" style="margin-top:10px">' +
      stat("Impacto no fim do período", money(dif), dif >= 0 ? "pos" : "neg", "Δ") +
      stat("Saldo simulado", money(comSim[comSim.length - 1].bal), comSim[comSim.length - 1].bal >= 0 ? "pos" : "neg", "→") +
      stat("Fica negativo em", negSim ? fmtBR(negSim.date) : "não fica", negSim ? "neg" : "pos", "!") + "</div>";
    if (negSim && !negBase) h += '<div class="hint" style="color:var(--out);font-weight:650">⚠️ Sem a simulação o caixa não ficava negativo. Com ela, fica em ' + fmtBR(negSim.date) + ".</div>";
  }
  return h + "</div>";
}
function sel(id, val, opts) {
  return '<select id="' + id + '">' + opts.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(val) ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("") + "</select>";
}

/* ------------------------------ 10. Visão Viagens ------------------------------ */
