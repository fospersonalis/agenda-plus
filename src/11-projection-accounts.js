/* Agenda+ — Projeção de caixa e tela de contas
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
/* ================= 10b. Projeção de caixa e Contas ================= */
/* Simulador "e se": gastos hipotéticos que não são gravados no banco. */
function simMoves(from, to) {
  const out = [];
  (S.sim.itens || []).forEach(it => {
    const n = Math.max(1, +it.meses || 1);
    for (let i = 0; i < n; i++) {
      const d = addMonths(it.due, i);
      if (d < from || d > to) continue;
      out.push({ date: d, value: (it.kind === "receita" ? 1 : -1) * (+it.amount || 0) });
    }
  });
  return out;
}
function lineChart(pts, pts2) {
  const W = 600, H = 160, PADT = 10, PADB = 10;
  const vals = pts.map(p => p.bal).concat((pts2 || []).map(p => p.bal));
  let mn = Math.min(...vals), mx = Math.max(...vals);
  const span = (mx - mn) || Math.abs(mx) || 1;
  mn -= span * 0.15; mx += span * 0.15;
  if (vals.some(v => v < 0)) mn = Math.min(mn, -span * 0.05);
  const x = i => (i / Math.max(1, pts.length - 1)) * W;
  const y = v => PADT + (1 - (v - mn) / (mx - mn)) * (H - PADT - PADB);
  const line = pts.map((p, i) => x(i).toFixed(1) + "," + y(p.bal).toFixed(1)).join(" ");
  const area = "0," + (H - 2) + " " + line + " " + W + "," + (H - 2);
  const zero = y(0), showZero = mn < 0 && mx > 0;
  const neg = pts.find(p => p.bal < 0);
  const mnP = pts.reduce((a, p) => p.bal < a.bal ? p : a, pts[0]);
  return '<div style="position:relative">' +
    '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" style="width:100%;height:170px;display:block;overflow:visible">' +
    '<polygon points="' + area + '" fill="var(--brand)" opacity=".13"></polygon>' +
    (showZero ? '<line x1="0" y1="' + zero + '" x2="' + W + '" y2="' + zero + '" stroke="var(--out)" stroke-dasharray="4 4" stroke-width="1" vector-effect="non-scaling-stroke"></line>' : "") +
    '<polyline points="' + line + '" fill="none" stroke="var(--brand)" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"></polyline>' +
    (pts2 && pts2.length ? '<polyline points="' + pts2.map((p, i) => x(i).toFixed(1) + "," + y(p.bal).toFixed(1)).join(" ") + '" fill="none" stroke="var(--warn)" stroke-width="2" stroke-dasharray="5 3" vector-effect="non-scaling-stroke" stroke-linejoin="round"></polyline>' : "") +
    (neg ? '<line x1="' + x(pts.indexOf(neg)) + '" y1="0" x2="' + x(pts.indexOf(neg)) + '" y2="' + H + '" stroke="var(--out)" stroke-width="1.5" vector-effect="non-scaling-stroke"></line>' : "") +
    "</svg>" +
    '<div style="display:flex;justify-content:space-between;font-size:11px;color:var(--soft);margin-top:4px">' +
    "<span>" + fmtBR(pts[0].date) + " · " + money(pts[0].bal) + "</span>" +
    "<span>menor saldo: <b class='" + (mnP.bal < 0 ? "neg" : "") + "'>" + money(mnP.bal) + "</b> em " + fmtBR(mnP.date) + "</span>" +
    "<span>" + fmtBR(pts[pts.length - 1].date) + " · <b class='" + (pts[pts.length - 1].bal >= 0 ? "pos" : "neg") + "'>" + money(pts[pts.length - 1].bal) + "</b></span></div>" +
    (pts2 && pts2.length ? '<div class="legend2"><span><i class="dot" style="background:var(--brand)"></i>Hoje</span><span><i class="dot" style="background:var(--warn)"></i>Com a simulação</span></div>' : "") +
    (neg ? '<div class="hint" style="color:var(--out);font-weight:650;margin-top:4px">⚠️ O caixa fica negativo em ' + fmtBR(neg.date) + " (" + money(neg.bal) + ").</div>"
      : '<div class="hint" style="color:var(--in);font-weight:650;margin-top:4px">✓ Sem saldo negativo no horizonte projetado.</div>') +
    "</div>";
}

/* ================= Tela "Contas e cartões" ================= */
/* Linha de resumo das moedas estrangeiras de uma conta. */
function linhaMoeda(a) {
  const c = accCur(a);
  if (c === "BRL") return "";
  const r = accRate(a);
  if (!r) return '<div class="hint" style="color:var(--warn)">⚠️ Sem cotação de ' + esc(c) + " — atualize em ⚙️ Configurações › Moedas.</div>";
  const quando = fxManual(a) ? "taxa fixa que você definiu"
    : (FX.at ? "cotação de " + fmtBR(FX.at.slice(0, 10)) : "cotação guardada");
  return '<div class="hint">1 ' + esc(c) + " = " + money(r) + " · " + quando + "</div>";
}
function cartaoResumo(c) {
  const t0 = TODAY();
  const invs = cardInvoices(c);
  const iAtual = invs.findIndex(i => i.dueDate >= t0);
  const atual = iAtual >= 0 ? invs[iAtual] : (invs.length ? invs[invs.length - 1] : null);
  const anterior = iAtual > 0 ? invs[iAtual - 1] : (iAtual < 0 && invs.length > 1 ? invs[invs.length - 2] : null);
  const proxima = iAtual >= 0 ? (invs[iAtual + 1] || null) : null;
  const futuras = iAtual >= 0 ? invs.slice(iAtual + 2) : [];
  const futurasTot = futuras.reduce((a, i) => a + i.total, 0);
  const lim = +c.limit || 0, used = cardUsed(c);
  return {
    invs: invs, atual: atual, anterior: anterior, proxima: proxima,
    futuras: futuras, futurasTot: futurasTot,
    lim: lim, used: used, livre: lim ? Math.max(0, lim - used) : 0,
    pct: lim ? Math.min(100, (used / lim) * 100) : 0
  };
}
function cardConta(a, saldo) {
  const cor = accColor(a), c = accCur(a);
  const f = monthFlow(a.id);
  const brl = toBRL(saldo, a);
  return '<div class="acccard" style="--ac:' + cor + '">' +
    '<div class="acch"><span class="accic">' + accIconH(a) + "</span>" +
    '<div class="grow"><div class="accn">' + esc(a.name) + '</div>' +
    '<div class="hint">' + ACC_LABEL(a.type) + (c !== "BRL" ? " · " + esc(c) : "") + "</div></div>" +
    eyeBtn(a.id) + '<button class="mini-btn" data-open="accounts:' + a.id + '" title="Editar conta" aria-label="Editar conta">✎</button></div>' +
    '<div class="accv ' + (saldo >= 0 ? "pos" : "neg") + '">' + vOcult(moneyC(saldo, c), a.id) + "</div>" +
    (c !== "BRL" && brl != null ? '<div class="accsub">≈ ' + vOcult(money(brl), a.id) + " em reais</div>" : "") +
    linhaMoeda(a) +
    '<div class="accflow">' +
    '<div><span>A sair ainda neste mês</span><b class="' + (f.pendOut ? "neg" : "") + '">' + vOcult(moneyC(f.pendOut, c), a.id) + "</b></div>" +
    '<div><span>A entrar ainda neste mês</span><b class="' + (f.pendIn ? "pos" : "") + '">' + vOcult(moneyC(f.pendIn, c), a.id) + "</b></div>" +
    "</div>" +
    '<div class="accbtns"><button class="btn sm ghost" data-transf="' + a.id + '">⇄ Transferir</button>' +
    '<button class="btn sm ghost" data-accdet="' + a.id + '">Ver extrato</button>' +
    '<button class="btn sm ghost" data-accnew="' + a.id + '">+ Lançamento</button></div></div>';
}
function cardCartao(c) {
  const r = cartaoResumo(c), cor = accColor(c);
  const paga = r.atual && r.atual.pay && r.atual.pay.paidAt;
  return '<div class="acccard" style="--ac:' + cor + '">' +
    '<div class="acch"><span class="accic">' + accIconH(c) + "</span>" +
    '<div class="grow"><div class="accn">' + esc(c.name) + '</div>' +
    '<div class="hint">Fecha dia ' + (c.closeDay || 28) + " · vence dia " + (c.dueDay || 5) + "</div></div>" +
    eyeBtn(c.id) + '<button class="mini-btn" data-open="accounts:' + c.id + '" title="Editar cartão" aria-label="Editar cartão">✎</button></div>' +
    '<div class="accrow2" data-carddet="' + c.id + '">' +
    '<div><span class="accl">Fatura atual</span><b class="' + (paga ? "pos" : "neg") + '">' + vOcult(money(r.atual ? r.atual.total : 0), c.id) + "</b>" +
    '<span class="accl">' + (r.atual ? (paga ? "paga em " + fmtBR(r.atual.pay.paidAt) : "vence " + fmtBR(r.atual.dueDate)) : "sem lançamentos") + "</span></div>" +
    '<div><span class="accl">Limite disponível</span><b class="' + (r.lim && r.livre <= 0 ? "neg" : "bra") + '">' + vOcult(r.lim ? money(r.livre) : "—", c.id) + "</b>" +
    '<span class="accl">' + (r.lim ? "de " + money(r.lim) : "limite não informado") + "</span></div></div>" +
    (r.lim ? '<div class="bar"><i class="' + (r.used > r.lim ? "over" : "") + '" style="width:' + r.pct + "%;background:" + (r.used > r.lim ? "var(--out)" : cor) + '"></i></div>' +
      '<div class="hint">Usado ' + vOcult(money(r.used), c.id) + " · " + r.pct.toFixed(0) + "% do limite</div>" : "") +
    '<div class="accbtns"><button class="btn sm ghost" data-carddet="' + c.id + '">🔍 Detalhes do cartão</button>' +
    (r.atual && !paga && r.atual.total > 0 ? '<button class="btn sm" data-payinv="' + r.atual.key + '">Pagar fatura</button>' : "") +
    '<button class="btn sm ghost" data-accnew="' + c.id + '">+ Compra</button></div></div>';
}
function viewAccounts() {
  const t0 = TODAY();
  const bal = balanceByAccount(t0);
  const total = balanceAt(t0);
  const proj = projection(30);
  const invAbertas = allInvoices().filter(i => !(i.pay && i.pay.paidAt) && i.total > 0);
  const totalFat = invAbertas.reduce((a, i) => a + i.total, 0);
  const limite = cards().reduce((a, c) => a + (+c.limit || 0), 0);
  const usado = cards().reduce((a, c) => a + cardUsed(c), 0);
  const falta = fxFaltando();
  const tudoOculto = !!(S.hide && S.hide.all);

  let h = '<div class="stats">' +
    stat("Saldo em caixa hoje", vOcult(money(total), "all"), total >= 0 ? "pos" : "neg", "◎") + statPatrimonio() +
    stat("Projeção em 30 dias", vOcult(money(proj[proj.length - 1].bal), "all"), proj[proj.length - 1].bal >= 0 ? "pos" : "neg", "→") +
    stat("Faturas em aberto", vOcult(money(totalFat), "all"), totalFat ? "neg" : "", "💳") +
    stat("Limite disponível", vOcult(money(Math.max(0, limite - usado)), "all"), limite ? "bra" : "", "≡") + "</div>";

  if (falta.length) h += '<div class="alertbar" style="margin-bottom:11px">⚠️ Sem cotação de ' + falta.map(esc).join(", ") +
    '. Essas contas ficam fora do saldo total em reais. <button class="btn sm ghost" id="fxnow">Atualizar cotações</button></div>';

  h += '<div class="filters"><div class="spacer"></div><div style="display:flex;gap:7px;flex-wrap:wrap">' +
    '<button class="btn sm ghost" id="hideall">' + (tudoOculto ? "👁 Mostrar valores" : "🙈 Ocultar valores") + "</button>" +
    '<button class="btn sm ghost" id="gotoconfig">⚙️ Configurações</button>' +
    '<button class="btn sm ghost" id="transfnew">⇄ Transferir</button>' +
    '<button class="btn sm ghost" data-newtype="acc">+ Conta</button><button class="btn sm" data-newcard="1">+ Cartão</button></div></div>';

  const ca = cashAccounts(), noCx = ca.filter(naCaixa), foraCx = ca.filter(a => !naCaixa(a));
  const totFora = foraCx.reduce((s, a) => s + (toBRL(bal[a.id] || 0, a) || 0), 0);
  h += '<div class="glabel"><span>🏦 Contas no caixa · ' + noCx.length + "</span><span>" + vOcult(money(total), "all") + "</span></div>";
  h += noCx.length ? '<div class="accgrid">' + noCx.map(a => cardConta(a, bal[a.id] || 0)).join("") + "</div>"
    : card("", "", empty(ca.length ? "Nenhuma conta conta como caixa. Ajuste em \"Entra no saldo em caixa?\" no cadastro da conta." : "Cadastre sua primeira conta para o app calcular o saldo."), "");
  if (foraCx.length) {
    h += '<div class="glabel" style="margin-top:14px"><span>🎒 Fora do caixa · reservas, espécie e moedas · ' + foraCx.length + "</span><span>" + vOcult(money(totFora), "all") + "</span></div>";
    h += '<div class="accgrid">' + foraCx.map(a => cardConta(a, bal[a.id] || 0)).join("") + "</div>";
  }

  const cs = cards();
  h += '<div class="glabel" style="margin-top:14px"><span>💳 Cartões de crédito · ' + cs.length + "</span><span>" + vOcult(money(usado), "all") + " em uso</span></div>";
  h += cs.length ? '<div class="accgrid">' + cs.map(cardCartao).join("") + "</div>"
    : card("", "", empty("Nenhum cartão cadastrado. Ao cadastrar, informe o dia de fechamento e o de vencimento — as compras passam a ser agrupadas em faturas."), "");

  h += '<div style="height:14px"></div>' + card("📈 Projeção de caixa — 90 dias", "", lineChart(projection(90)), "");
  return h;
}
