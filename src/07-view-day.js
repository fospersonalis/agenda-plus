/* Agenda+ — Visão do dia e componentes de linha
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
function rowEv(e) {
  const tr = e.tripId ? tripById(e.tripId) : null;
  return '<div class="row" style="border-left-color:var(--brand)" data-open="events:' + e.id + '">' +
    '<div style="font-size:16px">📅</div><div class="grow"><div class="t1">' + esc(e.title) + '</div><div class="t2">' +
    (e.allDay ? "<span>Dia inteiro</span>" : "<span>" + (e.start || "") + (e.end ? " – " + e.end : "") + "</span>") +
    (e.cat ? "<span>· " + esc(e.cat) + "</span>" : "") + (e.local ? "<span>· 📍 " + esc(e.local) + "</span>" : "") +
    (tr ? '<span class="tri">· ✈️ ' + esc(tr.name) + "</span>" : "") + "</div></div></div>";
}
function rowTk(t) {
  const p = PRIO[t.prio] || PRIO[1];
  return '<div class="row ' + (t.done ? "done" : "") + '" style="border-left-color:' + p.c + '">' +
    '<button class="chk ' + (t.done ? "on" : "") + '" data-toggle="' + t.id + '">' + (t.done ? "✓" : "") + "</button>" +
    '<div class="grow" data-open="tasks:' + t.id + '"><div class="t1">' + esc(t.title) + '</div><div class="t2"><span style="color:' + p.c + '">' + p.l + "</span>" +
    (t.cat ? "<span>· " + esc(t.cat) + "</span>" : "") + (t.date ? "<span>· " + fmtBR(t.date) + "</span>" : "") +
    (t.subs && t.subs.length ? "<span>· ☑ " + t.subs.filter(x => x.done).length + "/" + t.subs.length + "</span>" : "") +
    (t.finId && S.data.finance.find(f => f.id === t.finId) ? '<span class="bra">· 💰 ' + esc((S.data.finance.find(f => f.id === t.finId) || {}).desc || "") + "</span>" : "") + "</div></div></div>";
}
function rowFn(f) {
  if (f.kind === "transf") {
    const done = !!f.paidAt;
    return '<div class="row" style="border-left-color:var(--brand)">' +
      '<button class="chk ' + (done ? "on" : "") + '" data-pay="' + f.id + '" title="Confirmar transferência">' + (done ? "✓" : "") + "</button>" +
      '<div class="grow" data-open="finance:' + f.id + '"><div class="t1">⇄ ' + esc(f.desc || "Transferência") + '</div><div class="t2">' +
      '<span style="color:var(--brand);font-weight:650">' + (done ? "Transferido" : "Programada") + "</span>" +
      "<span>· " + esc(accName(f.accountId)) + " → " + esc(accName(f.toAccountId)) + "</span><span>· " + fmtBR(f.due) + "</span></div></div>" +
      '<div class="val bra">' + moneyC(f.amount, accCur(accById(f.accountId))) + "</div></div>";
  }
  const st = finStatus(f), rec = f.kind === "receita";
  const col = rec ? "var(--in)" : "var(--out)";
  const tr = f.tripId ? tripById(f.tripId) : null;
  const acc = accById(f.accountId), card = isCard(acc);
  const inv = card ? invoiceFor(acc, f.due) : null;
  let stTxt = st === "realizado" ? (rec ? "Recebido" : "Pago") : st === "atrasado" ? "Atrasado" : (rec ? "A receber" : "A pagar");
  if (card) stTxt = (st === "realizado" ? "Na fatura paga de " : "Na fatura de ") + fmtBR(inv.dueDate);
  const stCol = st === "realizado" ? "var(--in)" : st === "atrasado" ? "var(--out)" : "var(--warn)";
  const pgo = extraCost(f);
  return '<div class="row" style="border-left-color:' + col + '">' +
    (card ? '<div class="chk" style="border:none;background:var(--out-soft);color:var(--out);font-size:11px" title="Baixa pelo pagamento da fatura">💳</div>'
      : '<button class="chk ' + (f.paidAt ? "on" : "") + '" data-pay="' + f.id + '" title="Marcar como ' + (rec ? "recebido" : "pago") + '">' + (f.paidAt ? "✓" : "") + "</button>") +
    '<div class="grow" data-open="finance:' + f.id + '"><div class="t1">' + esc(f.desc) + (f.total > 1 ? ' <span class="badge">' + f.seq + "/" + f.total + "</span>" : "") + "</div>" +
    '<div class="t2"><span style="color:' + stCol + ';font-weight:650">' + stTxt + "</span>" +
    (f.cat ? "<span>· " + esc(f.cat) + "</span>" : "") + (f.account ? "<span>· " + esc(f.account) + "</span>" : "") +
    "<span>· vence " + fmtBR(f.due) + "</span>" + (tr ? '<span class="tri">· ✈️ ' + esc(tr.name) + "</span>" : "") +
    (pgo ? '<span class="' + (pgo > 0 ? "neg" : "pos") + '">· ' + (pgo > 0 ? "juros " : "desconto ") + money(Math.abs(pgo)) + "</span>" : "") +
    (f.fxAmount ? "<span>· " + esc(f.fxCurrency) + " " + (+f.fxAmount).toFixed(2).replace(".", ",") + "</span>" : "") +
    (filesOf(f.id).length ? "<span>· 📎 " + filesOf(f.id).length + "</span>" : "") + "</div></div>" +
    '<div class="val" style="color:' + col + '">' + (rec ? "+" : "−") + moneyC(f.amount, accCur(acc)) + "</div></div>";
}
function rowInvoice(inv) {
  const paid = inv.pay && inv.pay.paidAt;
  const val = invoiceCash(inv);
  const late = !paid && inv.dueDate < TODAY();
  return '<div class="row" style="border-left-color:var(--out)">' +
    '<button class="chk ' + (paid ? "on" : "") + '" data-payinv="' + inv.key + '" title="Pagar fatura">' + (paid ? "✓" : "") + "</button>" +
    '<div class="grow" data-invoice="' + inv.key + '"><div class="t1">💳 Fatura ' + esc(inv.card.name) + '</div><div class="t2">' +
    '<span style="color:' + (paid ? "var(--in)" : late ? "var(--out)" : "var(--warn)") + ';font-weight:650">' + (paid ? "Paga em " + fmtBR(inv.pay.paidAt) : late ? "Atrasada" : "A pagar") + "</span>" +
    "<span>· fecha " + fmtBR(inv.closeDate) + "</span><span>· vence " + fmtBR(inv.dueDate) + "</span><span>· " + inv.items.length + " lançamento(s)</span>" +
    (inv.card.payAccountId ? "<span>· debita em " + esc(accName(inv.card.payAccountId)) + "</span>" : "") +
    '</div></div><div class="val neg">' + money(val) + "</div></div>";
}
function viewDay() {
  const s = S.sel, ev = evOn(s), tk = tkOn(s), fn = fnOn(s), tr = tripsOn(s);
  const b = dayBalance(s);
  const pend = fn.filter(f => finStatus(f) !== "realizado");
  let h = "";
  if (tr.length) h += '<div style="margin-bottom:11px;display:flex;gap:8px;flex-wrap:wrap">' + tr.map(t =>
    '<div class="card" style="padding:9px 13px;border-left:4px solid var(--trip);cursor:pointer" data-open="trips:' + t.id + '">' +
    '<b class="tri">✈️ ' + esc(t.name) + '</b> <span class="hint">· ' + esc(t.dest || "") + " · " + fmtBR(t.start) + " → " + fmtBR(t.end) + " · dia " +
    (Math.round((pd(s) - pd(t.start)) / 86400000) + 1) + " de " + (Math.round((pd(t.end) - pd(t.start)) / 86400000) + 1) + "</span></div>").join("") + "</div>";

  const saldoDia = balanceAt(s), invDia = invoicesOn(s);
  h += alertBar() + backupBar();
  h += '<div class="stats">' +
    stat("Saldo em caixa no dia", money(saldoDia), saldoDia >= 0 ? "pos" : "neg", "◎") +
    stat("Entra no caixa", money(b.inn), "pos", "↑") +
    stat("Sai do caixa", money(b.out), "neg", "↓") +
    stat("Movimento líquido", money(b.net), b.net >= 0 ? "pos" : "neg", "=") +
    stat("Pendências", pend.length + (pend.length === 1 ? " conta" : " contas"), pend.length ? "wrn" : "", "!") +
    "</div>";

  h += cardLivre() + cardRevisar();
  h += '<div class="daywrap"><div style="display:flex;flex-direction:column;gap:12px">';
  h += card("📅 Compromissos", ev.length, ev.map(rowEv).join("") || empty("Nenhum compromisso neste dia."), '<button class="btn sm ghost" data-newtype="event">+ Compromisso</button>');
  h += card("✅ Tarefas", tk.length ? tk.filter(t => !t.done).length + "/" + tk.length : 0, tk.map(rowTk).join("") || empty("Nenhuma tarefa para hoje."), '<button class="btn sm ghost" data-newtype="task">+ Tarefa</button>');
  h += "</div><div style='display:flex;flex-direction:column;gap:12px'>";
  h += card("💰 Financeiro do dia", fn.length, fn.map(rowFn).join("") || empty("Nada a pagar ou receber neste dia."), '<button class="btn sm ghost" data-newtype="fin">+ Lançamento</button>');
  if (invDia.length) h += card("💳 Faturas de cartão", invDia.length, invDia.map(rowInvoice).join(""), "");
  const noCartao = fn.filter(f => isCard(accById(f.accountId)));
  if (noCartao.length) h += '<div class="hint" style="padding:2px 4px">' + noCartao.length + " lançamento(s) deste dia são no cartão — não saem do caixa hoje, entram na fatura correspondente.</div>";

  const t0 = TODAY();
  const late = S.data.finance.filter(f => !f.paidAt && f.due < t0).sort((a, c) => a.due.localeCompare(c.due)).slice(0, 8);
  if (late.length) h += card("⚠️ Em atraso", late.length, late.map(rowFn).join(""), "");
  const next = S.data.finance.filter(f => !f.paidAt && f.due > s && f.due <= addDays(s, 7)).sort((a, c) => a.due.localeCompare(c.due)).slice(0, 8);
  if (next.length) h += card("🔜 Próximos 7 dias", next.length, next.map(rowFn).join(""), "");
  h += "</div></div>";
  return h;
}
function stat(lb, vl, cls, em) {
  return '<div class="stat"><div class="lb">' + (em ? "<span>" + em + "</span>" : "") + esc(lb) + '</div><div class="vl ' + (cls || "") + '">' + vl + "</div></div>";
}
function card(title, badge, body, action) {
  return '<div class="card"><div class="ch"><h3>' + title + (badge !== "" && badge !== 0 && badge != null ? ' <span class="badge">' + badge + "</span>" : "") + "</h3>" + (action || "") + '</div><div class="cb">' + body + "</div></div>";
}
function empty(t) { return '<div class="empty">' + esc(t) + "</div>"; }

/* ------------------------------ 8. Visão Tarefas ------------------------------ */
