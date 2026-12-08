/* Agenda+ — Categorias, orçamento, recorrências e metas
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
/* ================= 10c. Categorias, orçamento, recorrências e metas ================= */
const NATUREZA = [["fixo", "Fixo"], ["variavel", "Variável"], ["investimento", "Investimento"]];
const NAT_LABEL = n => (NATUREZA.find(x => x[0] === n) || ["", "Variável"])[1];
const NAT_COLOR = { fixo: "var(--out)", variavel: "var(--warn)", investimento: "var(--in)" };
const catByName = n => S.data.cats.find(c => c.name === n);
const catParent = n => (catByName(n) || {}).parent || "";
const catNature = n => (catByName(n) || {}).nature || "variavel";
const catPath = n => { const p = catParent(n); return p ? p + " › " + n : n; };
const catsOf = kind => S.data.cats.filter(c => c.kind === kind && !c.archived);
const catChildren = n => S.data.cats.filter(c => c.parent === n && !c.archived).map(c => c.name).sort();
const catRoots = kind => catsOf(kind).filter(c => !c.parent).map(c => c.name).sort();
/* minha parte: em despesas divididas, o que de fato é meu custo */
const myPart = f => (+f.amount || 0) * ((f.myShare == null || f.myShare === "" ? 100 : +f.myShare) / 100);

const CAT_SEED = [
  ["Moradia", "", "fixo", ["Aluguel / prestação:fixo", "Condomínio:fixo", "Energia:fixo", "Água:fixo", "Gás:fixo", "IPTU:fixo", "Manutenção da casa:variavel"]],
  ["Alimentação", "", "variavel", ["Supermercado:variavel", "Restaurantes:variavel", "Delivery:variavel", "Feira e padaria:variavel"]],
  ["Transporte", "", "variavel", ["Combustível:variavel", "Aplicativos e táxi:variavel", "Transporte público:variavel", "Manutenção do carro:variavel", "IPVA e seguro:fixo"]],
  ["Saúde", "", "fixo", ["Plano de saúde:fixo", "Consultas e exames:variavel", "Farmácia:variavel"]],
  ["Educação", "", "fixo", ["Mensalidade escolar:fixo", "Cursos:variavel", "Livros:variavel"]],
  ["Lazer", "", "variavel", ["Streaming e cinema:variavel", "Bares e eventos:variavel", "Hobbies:variavel"]],
  ["Assinaturas", "", "fixo", []],
  ["Impostos e taxas", "", "fixo", []],
  ["Cartão de crédito", "", "variavel", []],
  ["Viagem", "", "variavel", ["Passagens:variavel", "Hospedagem:variavel", "Alimentação em viagem:variavel", "Passeios:variavel"]],
  ["Família", "", "variavel", []],
  ["Investimentos", "", "investimento", ["Aportes:investimento", "Reserva de emergência:investimento", "Previdência:investimento"]],
  ["Outros", "", "variavel", []]
];
async function migrateCats() {
  const now = new Date().toISOString();
  if (!S.data.cats.length) {
    for (const [nome, pai, nat, filhos] of CAT_SEED) {
      await dbPut("cats", { id: uid(), name: nome, parent: pai, kind: "despesa", nature: nat, archived: false, createdAt: now });
      for (const f of filhos) {
        const [fn, fnat] = f.split(":");
        await dbPut("cats", { id: uid(), name: fn, parent: nome, kind: "despesa", nature: fnat, archived: false, createdAt: now });
      }
    }
    for (const n of CAT_IN) await dbPut("cats", { id: uid(), name: n, parent: "", kind: "receita", nature: "variavel", archived: false, createdAt: now });
    await loadAll();
  }
  const existentes = new Set(S.data.cats.map(c => c.name));
  let novo = false;
  for (const f of S.data.finance) {
    if (!f.cat || existentes.has(f.cat)) continue;
    existentes.add(f.cat); novo = true;
    await dbPut("cats", { id: uid(), name: f.cat, parent: "", kind: f.kind === "receita" ? "receita" : "despesa", nature: "variavel", archived: false, createdAt: now });
  }
  if (novo) await loadAll();
}
function catOptions(v, kind) {
  const roots = catRoots(kind);
  let h = "";
  roots.forEach(r => {
    const ch = catChildren(r);
    if (!ch.length) { h += '<option value="' + esc(r) + '"' + (r === v ? " selected" : "") + ">" + esc(r) + "</option>"; return; }
    h += '<optgroup label="' + esc(r) + '"><option value="' + esc(r) + '"' + (r === v ? " selected" : "") + ">" + esc(r) + " (geral)</option>" +
      ch.map(c => '<option value="' + esc(c) + '"' + (c === v ? " selected" : "") + ">" + esc(c) + "</option>").join("") + "</optgroup>";
  });
  if (v && !S.data.cats.some(c => c.name === v)) h = '<option value="' + esc(v) + '" selected>' + esc(v) + "</option>" + h;
  return h;
}

/* ---------------- Orçamento ---------------- */
const budKey = (cat, month) => cat + "|" + (month || "padrao");
function budgetFor(cat, month) {
  const o = S.data.budgets.find(b => b.id === budKey(cat, month));
  if (o) return +o.amount || 0;
  const d = S.data.budgets.find(b => b.id === budKey(cat, ""));
  return d ? (+d.amount || 0) : 0;
}
const budgetIsOverride = (cat, month) => !!S.data.budgets.find(b => b.id === budKey(cat, month));
function realizadoCat(cat, month, incluirFilhos) {
  const alvo = incluirFilhos ? [cat].concat(catChildren(cat)) : [cat];
  return S.data.finance.filter(f => f.kind === "despesa" && monthKey(f.due) === month && alvo.includes(f.cat))
    .reduce((a, f) => a + myPart(f), 0);
}
function mediaCat(cat, meses) {
  const base = monthKey(S.anchor);
  let t = 0;
  for (let i = 1; i <= meses; i++) t += realizadoCat(cat, addMonths(base + "-01", -i).slice(0, 7), true);
  return t / meses;
}
function viewBudget() {
  const mes = monthKey(S.anchor), ano = mes.slice(0, 4);
  const roots = catRoots("despesa");
  let orc = 0, real = 0;
  roots.forEach(r => { orc += budgetFor(r, mes) + catChildren(r).reduce((a, c) => a + budgetFor(c, mes), 0); real += realizadoCat(r, mes, true); });
  const hoje = TODAY(), d = pd(S.anchor);
  const diasMes = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const diaAtual = monthKey(hoje) === mes ? pd(hoje).getDate() : (mes < monthKey(hoje) ? diasMes : 0);
  const pctMes = (diaAtual / diasMes) * 100, pctOrc = orc ? (real / orc) * 100 : 0;
  let orcAno = 0, realAno = 0;
  for (let i = 0; i < 12; i++) {
    const m = ano + "-" + pad(i + 1);
    roots.forEach(r => { orcAno += budgetFor(r, m) + catChildren(r).reduce((a, c) => a + budgetFor(c, m), 0); realAno += realizadoCat(r, m, true); });
  }
  let h = '<div class="stats">' +
    stat("Orçado no mês", money(orc), "bra", "◎") +
    stat("Realizado", money(real), real > orc && orc ? "neg" : "", "✓") +
    stat("Disponível", money(orc - real), orc - real >= 0 ? "pos" : "neg", "Δ") +
    stat("Ritmo", (orc ? Math.round(pctOrc) : 0) + "% do orçamento", pctOrc > pctMes + 5 ? "neg" : pctOrc > 0 ? "pos" : "", "⏱") +
    stat("Ano " + ano + " (real/orç)", money(realAno) + " / " + money(orcAno), realAno > orcAno && orcAno ? "neg" : "", "Σ") + "</div>";
  if (orc) h += '<div class="hint" style="margin:-4px 0 10px">' + Math.round(pctMes) + "% do mês decorrido · " + Math.round(pctOrc) + "% do orçamento consumido" +
    (pctOrc > pctMes + 5 ? ' — <b class="neg">gastando acima do ritmo</b>' : pctOrc < pctMes - 5 ? ' — <b class="pos">abaixo do ritmo</b>' : " — no ritmo") + "</div>";
  h += '<div class="filters"><button class="btn sm ghost" id="budcopy">⟲ Copiar do mês anterior</button>' +
    '<button class="btn sm ghost" id="budmedia">x̄ Preencher pela média de 3 meses</button>' +
    '<button class="btn sm ghost" id="budclear">Limpar mês</button><div class="spacer"></div>' +
    '<button class="btn sm ghost" id="catman">⚙ Categorias</button></div>';

  const linha = (cat, filho) => {
    const b = budgetFor(cat, mes), r = realizadoCat(cat, mes, !filho);
    const pct = b ? (r / b) * 100 : 0;
    const cor = !b ? "var(--soft)" : pct > 100 ? "var(--out)" : pct > 85 ? "var(--warn)" : "var(--in)";
    const dif = b - r;
    return '<div class="budrow' + (filho ? " child" : "") + '">' +
      '<div class="bn">' + (filho ? "↳ " : "") + esc(cat) + '<span class="natchip" style="color:' + NAT_COLOR[catNature(cat)] + '">' + NAT_LABEL(catNature(cat)) + "</span></div>" +
      '<div class="bi"><input type="number" step="0.01" min="0" placeholder="0,00" value="' + (b || "") + '" data-budget="' + esc(cat) + '"' + (budgetIsOverride(cat, mes) ? ' class="ovr"' : "") + "></div>" +
      '<div class="br">' + money(r) + "</div>" +
      '<div class="bd ' + (dif >= 0 ? "pos" : "neg") + '">' + (b ? money(dif) : "—") + "</div>" +
      '<div class="bb"><i style="width:' + Math.min(100, pct) + "%;background:" + cor + '"></i></div>' +
      '<div class="bp" style="color:' + cor + '">' + (b ? Math.round(pct) + "%" : "—") + "</div></div>";
  };
  h += '<div class="card"><div class="cb">' +
    '<div class="budrow head"><div class="bn">Categoria</div><div class="bi">Orçado</div><div class="br">Realizado</div><div class="bd">Saldo</div><div class="bb"></div><div class="bp">%</div></div>';
  roots.forEach(r => {
    h += linha(r, false);
    catChildren(r).forEach(c => { if (budgetFor(c, mes) || realizadoCat(c, mes, false)) h += linha(c, true); });
  });
  h += "</div></div>";
  const semCat = S.data.finance.filter(f => f.kind === "despesa" && monthKey(f.due) === mes && !catByName(f.cat));
  if (semCat.length) h += '<div style="height:12px"></div>' + card("⚠️ Fora do plano de categorias", semCat.length, semCat.map(rowFn).join(""), "");
  return h;
}

/* ---------------- Recorrências ---------------- */
function estimateRecur(r, mesAlvo) {
  const pagos = S.data.finance.filter(f => f.recurId === r.id && f.paidAt);
  if (r.mode === "sazonal" && mesAlvo) {
    /* mesmo mês do ano anterior: pega sazonalidade de energia, água, escola */
    const anoPassado = (+mesAlvo.slice(0, 4) - 1) + mesAlvo.slice(4);
    const ref = pagos.filter(f => monthKey(f.due) === anoPassado);
    if (ref.length) return Math.round((ref.reduce((a, f) => a + Math.abs(cashValue(f)), 0) / ref.length) * 100) / 100;
  }
  if ((r.mode === "estimada" || r.mode === "sazonal") && pagos.length) {
    const ls = pagos.sort((a, b) => b.due.localeCompare(a.due)).slice(0, 3);
    return Math.round((ls.reduce((a, f) => a + Math.abs(cashValue(f)), 0) / ls.length) * 100) / 100;
  }
  return +r.amount || 0;
}
function nextRecur(r) {
  const fut = S.data.finance.filter(f => f.recurId === r.id && f.due >= TODAY()).sort((a, b) => a.due.localeCompare(b.due));
  return fut[0] || null;
}
/* Datas em que um modelo deve gerar lançamento, até o horizonte. */
function ocorrenciasRecur(r, ate) {
  const out = [], freq = r.freq || "mensal", passoM = Math.max(1, +r.every || 1);
  const inicio = r.startMonth ? r.startMonth + "-01" : TODAY();
  if (freq === "semanal" || freq === "quinzenal") {
    const passo = freq === "semanal" ? 7 : 14;
    let d = r.startDate || dataPorRegra(monthKey(inicio), r.regra || { tipo: "dia", dia: r.day || 5 });
    let guarda = 0;
    while (d <= ate && guarda++ < 500) { if (d >= inicio) out.push(d); d = addDays(d, passo); }
  } else if (freq === "anual") {
    let m = monthKey(inicio), guarda = 0;
    while (m <= monthKey(ate) && guarda++ < 60) { out.push(dataPorRegra(m, r.regra || { tipo: "dia", dia: r.day || 5 })); m = addMonths(m + "-01", 12).slice(0, 7); }
  } else {
    let m = monthKey(inicio), guarda = 0;
    while (m <= monthKey(ate) && guarda++ < 240) { out.push(dataPorRegra(m, r.regra || { tipo: "dia", dia: r.day || 5 })); m = addMonths(m + "-01", passoM).slice(0, 7); }
  }
  return out.filter(d => !r.endMonth || monthKey(d) <= r.endMonth);
}
async function runRecurrences() {
  const hoje = TODAY(), limite = addMonths(monthKey(hoje) + "-01", 2).slice(0, 7) + "-28";
  let criou = 0;
  for (const r of S.data.recur) {
    if (r.active === false) continue;
    for (const data of ocorrenciasRecur(r, limite)) {
      if (data < monthKey(hoje) + "-01") continue;
      const chave = r.id + "|" + data;
      const existe = S.data.finance.some(f => f.recurId === r.id &&
        (f.occKey ? f.occKey === chave : monthKey(f.due) === monthKey(data)));
      if (existe) continue;
      await dbPut("finance", {
        id: uid(), kind: r.kind || "despesa", desc: r.desc, amount: estimateRecur(r, monthKey(data)), due: data,
        cat: r.cat, accountId: r.accountId, account: accName(r.accountId), tripId: r.tripId || "",
        paidAt: "", paidAmount: "", interest: 0, discount: 0, myShare: r.myShare || 100, sharedWith: r.sharedWith || "",
        seq: 1, total: 1, groupId: "", recurId: r.id, occKey: chave, estimated: r.mode !== "fixa",
        notes: r.notes || "", createdAt: new Date().toISOString()
      });
      criou++;
    }
  }
  if (criou) await loadAll();
  return criou;
}
const FREQ_TXT = { mensal: "mensal", quinzenal: "quinzenal", semanal: "semanal", anual: "anual" };
function viewRecur() {
  const list = S.data.recur.slice().sort((a, b) => (b.active !== false) - (a.active !== false) || a.desc.localeCompare(b.desc));
  const mensalFixo = list.filter(r => r.active !== false && r.kind !== "receita").reduce((a, r) => a + estimateRecur(r), 0);
  const rendaFixa = list.filter(r => r.active !== false && r.kind === "receita").reduce((a, r) => a + estimateRecur(r), 0);
  let h = '<div class="stats">' +
    stat("Modelos ativos", list.filter(r => r.active !== false).length, "bra", "🔁") +
    stat("Compromisso mensal", money(mensalFixo), "neg", "↓") +
    stat("Renda recorrente", money(rendaFixa), "pos", "↑") +
    stat("Sobra recorrente", money(rendaFixa - mensalFixo), rendaFixa - mensalFixo >= 0 ? "pos" : "neg", "=") + "</div>";
  h += '<div class="filters"><div class="hint">Modelos geram os lançamentos dos próximos 3 meses automaticamente. "Estimada" usa a média das 3 últimas baixas.</div>' +
    '<div class="spacer"></div><button class="btn sm ghost" id="recrun">▷ Gerar agora</button><button class="btn sm" data-newtype="rec">+ Recorrente</button></div>';
  if (!list.length) return h + '<div class="card"><div class="cb">' + empty("Nenhuma conta recorrente. Cadastre aluguel, energia, assinaturas e o salário para o app projetar o caixa sozinho.") + "</div></div>";
  h += '<div class="card"><div class="cb">' + list.map(r => {
    const prox = nextRecur(r), val = estimateRecur(r, monthKey(TODAY())), rec = r.kind === "receita";
    return '<div class="row" style="border-left-color:' + (rec ? "var(--in)" : "var(--out)") + (r.active === false ? ";opacity:.5" : "") + '">' +
      '<button class="chk ' + (r.active !== false ? "on" : "") + '" data-rectoggle="' + r.id + '" title="Ativar/pausar">' + (r.active !== false ? "✓" : "") + "</button>" +
      '<div class="grow" data-open="recur:' + r.id + '"><div class="t1">' + esc(r.desc) + (r.mode === "estimada" ? ' <span class="badge">estimada</span>' : r.mode === "sazonal" ? ' <span class="badge">sazonal</span>' : "") + "</div>" +
      '<div class="t2"><span>' + esc(catPath(r.cat)) + "</span><span>· " + (FREQ_TXT[r.freq || "mensal"]) + (r.every > 1 ? " a cada " + r.every : "") +
      " · " + regraTexto(r.regra || { tipo: "dia", dia: r.day || 5 }) + "</span><span>· " + esc(accName(r.accountId)) + "</span>" +
      (r.endMonth ? "<span>· até " + MES[+r.endMonth.slice(5, 7) - 1].slice(0, 3) + "/" + r.endMonth.slice(0, 4) + "</span>" : "<span>· sem prazo</span>") +
      (prox ? "<span>· próximo " + fmtBR(prox.due) + "</span>" : "") + "</div></div>" +
      '<div class="val ' + (rec ? "pos" : "neg") + '">' + (rec ? "+" : "−") + money(val) + "</div></div>";
  }).join("") + "</div></div>";
  return h;
}

/* ---------------- Metas / reservas ---------------- */
function goalMonths(g) {
  if (!g.dueDate) return 0;
  const a = pd(TODAY()), b = pd(g.dueDate);
  return Math.max(0, (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()));
}
function viewGoals() {
  const gs = S.data.goals.slice().sort((a, b) => String(a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  const alvo = gs.reduce((a, g) => a + (+g.target || 0), 0), guardado = gs.reduce((a, g) => a + (+g.saved || 0), 0);
  const aporte = gs.reduce((a, g) => { const m = goalMonths(g); return a + (m ? Math.max(0, (+g.target - +g.saved) / m) : 0); }, 0);
  let h = '<div class="stats">' +
    stat("Metas ativas", gs.length, "tri", "🐷") +
    stat("Total das metas", money(alvo), "bra", "◎") +
    stat("Já reservado", money(guardado), "pos", "✓") +
    stat("Aporte mensal necessário", money(aporte), aporte ? "wrn" : "", "→") + "</div>";
  h += '<div class="filters"><div class="hint">Provisione com antecedência o que é sazonal: IPVA, IPTU, matrícula, viagem.</div><div class="spacer"></div><button class="btn sm" data-newtype="goal">+ Nova meta</button></div>';
  if (!gs.length) return h + '<div class="card"><div class="cb">' + empty("Nenhuma meta cadastrada.") + "</div></div>";
  h += '<div class="tripgrid">' + gs.map(g => {
    const t = +g.target || 0, sv = +g.saved || 0, falta = Math.max(0, t - sv), m = goalMonths(g);
    const pct = t ? Math.min(100, (sv / t) * 100) : 0;
    const tr = g.tripId ? tripById(g.tripId) : null;
    return '<div class="card" style="border-left:4px solid var(--in)"><div class="ch"><h3>🐷 ' + esc(g.name) + '</h3><button class="mini-btn" data-open="goals:' + g.id + '">✎</button></div><div class="cb">' +
      (g.dueDate ? '<div class="hint">Prazo ' + fmtBR(g.dueDate) + " · " + (m ? m + " mês(es) restante(s)" : "prazo vencido ou neste mês") + "</div>" : '<div class="hint">Sem prazo definido</div>') +
      (tr ? '<div class="hint tri">✈️ ' + esc(tr.name) + "</div>" : "") +
      '<div style="display:flex;justify-content:space-between;font-size:12.5px"><span>Alvo</span><b>' + money(t) + "</b></div>" +
      '<div style="display:flex;justify-content:space-between;font-size:12.5px"><span>Reservado</span><b class="pos">' + money(sv) + "</b></div>" +
      '<div class="bar"><i style="width:' + pct + '%;background:var(--in)"></i></div>' +
      '<div class="hint">' + Math.round(pct) + "% · falta " + money(falta) + (m ? " · aporte de <b>" + money(falta / m) + "</b>/mês" : "") + "</div>" +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px"><button class="btn sm ghost" data-addgoal="' + g.id + '">+ Aporte</button>' +
      '<button class="btn sm ghost" data-goalrec="' + g.id + '">Criar recorrência do aporte</button></div></div></div>';
  }).join("") + "</div>";
  return h;
}
