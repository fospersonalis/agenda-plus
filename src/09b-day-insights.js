/* Agenda+ — "Livre para gastar hoje", frases sobre o gasto e vencimentos na agenda do celular
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
/* ================= 9b. Painel do dia e agenda externa ================= */

const fimDoMes = d => { const x = pd(d); return iso(new Date(x.getFullYear(), x.getMonth() + 1, 0)); };

/* Quanto dá para gastar por dia até o fim do mês.
   Com orçamento: (orçado em categorias variáveis − já gasto nelas) ÷ dias que faltam.
   Sem orçamento: sobra prevista do caixa no último dia do mês ÷ dias que faltam. */
function livreParaGastar() {
  const hoje = TODAY(), mes = monthKey(hoje), fim = fimDoMes(hoje);
  const d0 = pd(hoje), diasMes = pd(fim).getDate(), dia = d0.getDate(), restam = diasMes - dia + 1;
  const variaveis = S.data.cats.filter(c => c.kind === "despesa" && !c.archived && catNature(c.name) === "variavel").map(c => c.name);
  let orc = 0, gasto = 0, gastoHoje = 0;
  variaveis.forEach(c => { orc += budgetFor(c, mes); });
  S.data.finance.forEach(f => {
    if (f.kind !== "despesa" || monthKey(f.due) !== mes || f.due > hoje || !variaveis.includes(f.cat)) return;
    gasto += myPart(f);
    if (f.due === hoje) gastoHoje += myPart(f);
  });
  if (orc > 0) {
    const sobra = orc - (gasto - gastoHoje);
    return { modo: "orc", porDia: sobra / restam, livreHoje: sobra / restam - gastoHoje, gasto, orc, gastoHoje, restam,
      pctGasto: gasto / orc * 100, pctMes: (dia - 1 + 0.5) / diasMes * 100 };
  }
  const sobraFim = balanceAt(fim);
  return { modo: "caixa", porDia: sobraFim / restam, livreHoje: sobraFim / restam, sobraFim, restam, gasto, gastoHoje, pctMes: (dia - 1 + 0.5) / diasMes * 100 };
}

/* Categorias que estão bem acima do ritmo dos 3 meses anteriores. */
function frasesGasto(max) {
  const hoje = TODAY(), mes = monthKey(hoje), d0 = pd(hoje), diasMes = pd(fimDoMes(hoje)).getDate();
  const fr = d0.getDate() / diasMes;
  const base = mes + "-01";
  const media = c => { let t = 0; for (let i = 1; i <= 3; i++) t += realizadoCat(c, addMonths(base, -i).slice(0, 7), true); return t / 3; };
  const out = [];
  catRoots("despesa").forEach(c => {
    const real = realizadoCat(c, mes, true), m = media(c);
    if (m < 50) return;
    const esperado = m * fr, dif = real - esperado;
    if (dif > 50 && real > esperado * 1.2) out.push({ c, real, m, pct: (real / esperado - 1) * 100, dif });
  });
  return out.sort((a, b) => b.dif - a.dif).slice(0, max || 2)
    .map(x => "<b>" + esc(x.c) + "</b>: " + money(x.real) + " até hoje, " + Math.round(x.pct) + "% acima do ritmo dos últimos 3 meses (média " + money(x.m) + "/mês).");
}

function cardLivre() {
  if (monthKey(S.sel) !== monthKey(TODAY())) return "";
  const L = livreParaGastar(), frases = frasesGasto(2);
  const cls = L.livreHoje >= 0 ? "pos" : "neg";
  let corpo = '<div class="livre"><div><div class="lvv ' + cls + '">' + vOcult(money(Math.max(L.livreHoje, -9e9)), "all") + "</div>" +
    '<div class="hint">' + (L.modo === "orc"
      ? "livres hoje · " + money(L.porDia) + "/dia nos " + L.restam + " dia(s) que faltam" + (L.gastoHoje ? " · já gastou " + money(L.gastoHoje) + " hoje" : "")
      : "por dia até o fim do mês, pela sobra prevista no caixa (" + money(L.sobraFim) + ")") + "</div></div></div>";
  if (L.modo === "orc") {
    const pg = Math.min(100, L.pctGasto), acima = L.pctGasto > L.pctMes + 5;
    corpo += '<div class="ritmo" title="Gasto do orçamento variável x mês decorrido"><i class="' + (acima ? "neg" : "") + '" style="width:' + pg.toFixed(1) + '%"></i><b style="left:' + Math.min(100, L.pctMes).toFixed(1) + '%"></b></div>' +
      '<div class="hint">' + Math.round(L.pctGasto) + "% do orçamento variável usado · " + Math.round(L.pctMes) + "% do mês passou" +
      (acima ? ' — <b class="neg">acima do ritmo</b>' : L.pctGasto < L.pctMes - 5 ? ' — <b class="pos">abaixo do ritmo</b>' : " — no ritmo") + "</div>";
  } else corpo += '<div class="hint">Defina orçamentos nas categorias variáveis (Finanças → Orçamento → "Preencher pela média de 3 meses") para um número mais preciso.</div>';
  if (frases.length) corpo += '<div class="insights">' + frases.map(f => "<div>📈 " + f + "</div>").join("") + "</div>";
  return card("🎯 Livre para gastar hoje", "", corpo, "") + "<div style='height:12px'></div>";
}

/* ---- vencimentos para a agenda do celular (.ics) ----
   Cada conta a pagar/receber vira um evento de dia inteiro com dois alarmes
   (véspera às 9h e no dia às 9h). UID estável: reimportar atualiza em vez de
   duplicar nos calendários que respeitam UID. */
async function exportVencimentosICS() {
  const hoje = TODAY(), ate = addMonths(hoje, 12);
  const pend = S.data.finance.filter(f => f.kind !== "transf" && f.due >= hoje && f.due <= ate && finStatus(f) !== "realizado" && !isCard(accById(f.accountId)));
  const fat = allInvoices().filter(i => i.dueDate >= hoje && i.dueDate <= ate && i.total > 0 && !(i.pay && i.pay.paidAt));
  if (!pend.length && !fat.length) return toast("Nenhum vencimento pendente nos próximos 12 meses.");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Agenda+//Vencimentos//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Agenda+ vencimentos"];
  const ev = (uidv, data, titulo, desc) => out.push("BEGIN:VEVENT", "UID:" + uidv + "@agendaplus-venc", "DTSTAMP:" + stamp,
    "DTSTART;VALUE=DATE:" + icsDT(data, ""), "DTEND;VALUE=DATE:" + icsDT(addDays(data, 1), ""), "SUMMARY:" + icsEsc(titulo),
    "DESCRIPTION:" + icsEsc(desc), "TRANSP:TRANSPARENT",
    "BEGIN:VALARM", "TRIGGER:-PT15H", "ACTION:DISPLAY", "DESCRIPTION:" + icsEsc("Amanhã: " + titulo), "END:VALARM",
    "BEGIN:VALARM", "TRIGGER:PT9H", "ACTION:DISPLAY", "DESCRIPTION:" + icsEsc(titulo), "END:VALARM", "END:VEVENT");
  pend.forEach(f => ev(f.id, f.due, (f.kind === "receita" ? "Receber: " : "Pagar: ") + f.desc + " " + money(f.amount),
    [f.cat, accName(f.accountId), f.metodo ? metodoNome(f.metodo) : ""].filter(Boolean).join(" · ") + "\nLançado no Agenda+"));
  fat.forEach(i => ev("fat-" + i.card.id + "-" + i.dueDate, i.dueDate, "Pagar fatura " + i.card.name + " " + money(i.total), "Fatura do cartão · Agenda+"));
  out.push("END:VCALENDAR");
  const txt = out.join("\r\n"), nome = "agenda-vencimentos-" + hoje + ".ics";
  const arq = typeof File === "function" ? new File([txt], nome, { type: "text/calendar" }) : null;
  const n = pend.length + fat.length;
  if (arq && navigator.canShare && navigator.canShare({ files: [arq] })) {
    try { await navigator.share({ files: [arq], title: "Vencimentos do Agenda+" }); toast(n + " vencimento(s) enviados. Escolha o app de agenda para importar."); return; }
    catch (e) { if (e && e.name === "AbortError") return; }
  }
  download(nome, txt, "text/calendar;charset=utf-8");
  toast(n + " vencimento(s) exportados. Abra o arquivo com o app de agenda para importar.");
}
